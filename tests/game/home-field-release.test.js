import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { repoRoot } from '../../app/shared/repo-root.js';
import registry from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import reviews from '../../docs/home-field-asset-review.json' with { type: 'json' };
import { encodeDeterministicPng } from '../../app/scripts/lib/bitmap-image-toolkit.js';
import { releaseSheets } from '../../app/scripts/lib/home-field-release.js';
import { fieldMode, presentation } from '../../web/src/home-field/eligibility.js';
import { arenaState } from '../../web/src/home-field/ui/arena.js';

const ids = ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar'];
const homeField = { enabled: true, renderer: 'phaser' };
const bootstrap = {
  player: { id: 1 }, homeField, characters: ids.map(id => ({ id })), activeCharacterId: null,
  activeGameRuns: [], progression: Object.fromEntries(ids.map(id => [id, { activePortrait: 'default' }]))
};

test('[Req 15-A/L] ordinary build at 0/6 opens only without a selection and respects rollback', () => {
  const sheets = releaseSheets([], [], repoRoot);
  assert.deepEqual(sheets, []);
  assert.equal(presentation({ sessionKey: 'test', bootstrapReady: true, bootstrap }).immersive, true);
  assert.equal(arenaState(bootstrap).label, 'homeArenaPickMushroom');
  for (const activeCharacterId of [...ids, 'corven', 'unknown', ['thalla'], '']) {
    assert.equal(fieldMode({ ...bootstrap, activeCharacterId }), 'classic');
  }
  for (const patch of [{ enabled: false }, { renderer: 'unknown' }]) {
    assert.equal(fieldMode({ ...bootstrap, homeField: { ...homeField, ...patch } }), 'classic');
  }
  assert.equal(fieldMode({ ...bootstrap, homeField: { enabled: false, forceFallback: true } }), 'forced');
});

test('[Req 15-V] release CLI covers all reviewed heroes and rejects an incomplete registry', t => {
  const sheets = releaseSheets(registry.characters, reviews.assets, repoRoot, true);
  assert.deepEqual(sheets.map(s => s.id).sort(), [...ids].sort());
  const run = (env = {}) => spawnSync('npm', ['run', 'game:home-field:validate', '--', '--release'],
    { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, ...env } });
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /complete field roster/);
  const dir = mkdtempSync(path.join(repoRoot, '.partial-roster-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const partial = path.join(dir, 'assets.json');
  writeFileSync(partial, JSON.stringify({ ...registry, characters: registry.characters.filter(x => x.id !== 'morra') }));
  const result = run({ HOME_FIELD_ASSETS_PATH: partial });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Missing approved field sheets: morra/);
});

test('[Req 15-S] opaque violet inside a sprite is not a halo, but key colours and edges fail', t => {
  const dir = mkdtempSync(path.join(repoRoot, '.alpha-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, registry.characters.find(c => c.id === 'kirt').outputPath);
  mkdirSync(path.dirname(file), { recursive: true });
  const run = (x, y, colour) => {
    const rgba = Buffer.alloc(512 * 256 * 4);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    rgba.set(colour, (y * 512 + x) * 4);
    writeFileSync(file, encodeDeterministicPng({ width: 512, height: 256, rgba }));
    return spawnSync(process.execPath, ['app/scripts/checks/validate-home-field-assets.js', '--ids=kirt', '--check-alpha-halo'],
      { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, HOME_FIELD_ASSET_ROOT: dir } });
  };
  const pigment = [173, 88, 186, 253];
  assert.equal(run(26, 19, pigment).status, 0);
  for (const result of [run(63, 19, pigment), run(26, 19, [173, 88, 186, 144]), run(26, 19, [255, 0, 255, 255])]) {
    assert.equal(result.status, 1);
    assert.match(result.stderr, /visible_chroma_fringe/);
  }
});

// Private test tree only. The PNG supplies 32 occupied cells, never production identity.
test('[Req 15-S/V/X] release requires all six exact default sheets, even if a registry row disappears', t => {
  mkdirSync(path.join(repoRoot, 'tmp'), { recursive: true });
  const root = mkdtempSync(path.join(repoRoot, 'tmp/field-check-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const png = readFileSync(path.join(repoRoot, 'web/src/home-field/dev/thalla-draft.png'));
  const hash = createHash('sha256').update(png).digest('hex');
  const heroes = ids.map(id => {
    const row = registry.characters.find(c => c.id === id);
    const file = path.join(root, row.outputPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, png);
    return { ...row, status: 'approved' };
  });
  const evidence = ids.map(id => ({
    id, accepted: true, verdict: 'approved', portraitId: 'default', candidateRoot: root,
    identityCheck: 'pass', stageContractCheck: 'pass', candidateSha256: hash,
    rawSourceSha256: hash, mobileScreenshotSha256: hash, desktopScreenshotSha256: hash
  }));
  const sheets = releaseSheets(heroes, evidence, root, true);
  assert.equal(sheets.length, 6);
  assert.ok(sheets.every(s => s.visibleWidth > 0 && s.visibleWidth < 64));
  assert.throws(() => releaseSheets(heroes.filter(h => h.id !== 'kirt'), evidence, root, true),
    /Missing approved field sheets: kirt$/);
  for (const patch of [{ accepted: false }, { identityCheck: 'fail' }, { portraitId: 'alt' },
    { candidateSha256: '0'.repeat(64) }]) {
    assert.throws(() => releaseSheets(heroes, [{ ...evidence[0], ...patch }, ...evidence.slice(1)], root), /thalla/);
  }
});

async function productionModule(name) {
  const [bundle] = await build({
    configFile: false, publicDir: false, mode: 'production', logLevel: 'error',
    define: { 'import.meta.env.FIELD_SHEETS': JSON.stringify([{ id: 'kirt', portraitId: 'default' }]) },
    build: { write: false, lib: { entry: path.join(repoRoot, 'web/src/home-field', name + '.js'), formats: ['es'] } }
  });
  const code = bundle.output[0].code;
  assert.doesNotMatch(code, /thalla-draft/);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}

test('[Req 15-A] a production bundle matches hero and equipped portrait without inheriting pilot access', async () => {
  const production = await productionModule('eligibility');
  const overrides = { playground: true, pilot: true };
  assert.equal(production.fieldMode({ ...bootstrap, homeField: { ...homeField, enabled: false } }, overrides), 'classic');
  assert.equal(production.fieldMode({ ...bootstrap, activeCharacterId: 'thalla' }, overrides), 'classic');
  const selected = { ...bootstrap, activeCharacterId: 'kirt' };
  assert.equal(production.fieldMode(selected), 'field');
  assert.equal(production.fieldSheet(selected).key, 'field-kirt-default');
  for (const patch of [{ activeCharacterId: 'thalla' }, { activeMushroomId: 'thalla' }, { characters: [] },
    { progression: {} }, { progression: { kirt: { characterId: 'thalla', activePortrait: 'default' } } }, { progression: { kirt: { activePortrait: 'alt' } } },
    { progression: { kirt: { activePortrait: 'default', portraitId: 'alt' } } }]) {
    assert.equal(production.fieldMode({ ...selected, ...patch }), 'classic');
  }
});

test('[Req 15-A/L] Squad warns before equipping alt and clears the warning on return to default', async () => {
  const { FieldSquad } = await productionModule('FieldSquad');
  const portraits = ['default', 'alt'].map(id => ({ id, name: id, unlocked: true, path: '/' + id }));
  const progress = { activePortrait: 'default', portraitId: 'default', portraits };
  const state = { lang: 'ru', bootstrap: {
    ...bootstrap, activeCharacterId: 'kirt', characters: [{ id: 'kirt', name: { ru: 'Кирт', en: 'Kirt' } }],
    progression: { kirt: progress }
  } };
  const render = skin => renderToString(createSSRApp({
    ...FieldSquad, data() { return { ...FieldSquad.data.call(this), skin }; }
  }, { state, page: { name: 'skins' }, t: {} }));
  assert.match(await render('alt'), /откроется Классика[\s\S]*data-testid="skin-equip"/);
  assert.doesNotMatch(await render('default'), /Классика/);
  assert.equal(progress.activePortrait, 'default');
  state.lang = 'en';
  assert.match(await render('alt'), /will open Classic/);
  progress.activePortrait = progress.portraitId = 'alt';
  assert.doesNotMatch(await render('default'), /Classic/);
  assert.equal(progress.activePortrait, 'alt');
});
