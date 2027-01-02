import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { build } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { repoRoot } from '../../app/shared/repo-root.js';
import registry from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import reviews from '../../docs/home-field-asset-review.json' with { type: 'json' };
import { encodeDeterministicPng } from '../../app/scripts/lib/bitmap-image-toolkit.js';
import sources from '../../web/src/home-field/duel/sources.json' with { type: 'json' };
import { releaseHeroes, releaseSheets } from '../../app/scripts/lib/home-field-release.js';
import { mushrooms, PORTRAIT_VARIANTS } from '../../app/server/game-data.js';
import { fieldMode } from '../../web/src/home-field/eligibility.js';
import { arenaState } from '../../web/src/home-field/ui/arena.js';

const ids = mushrooms.map(m => m.id);
const homeField = { enabled: true, renderer: 'phaser' };
const bootstrap = {
  player: { id: 1 }, homeField, characters: ids.map(id => ({ id })), activeCharacterId: null,
  activeGameRuns: [], progression: Object.fromEntries(ids.map(id => [id, { activePortrait: 'default' }]))
};

test('[Req 15-A/L] ordinary build at 0/7 opens only without a selection and respects rollback', () => {
  const sheets = releaseSheets([], [], repoRoot);
  assert.deepEqual(sheets, []);
  assert.equal(fieldMode(bootstrap), 'field');
  assert.equal(arenaState(bootstrap).label, 'homeArenaPickMushroom');
  for (const activeCharacterId of [...ids, 'missing-fighter', 'unknown', ['thalla'], '']) {
    assert.equal(fieldMode({ ...bootstrap, activeCharacterId }), 'static');
  }
  for (const patch of [{ enabled: false }, { renderer: 'unknown' }]) {
    assert.equal(fieldMode({ ...bootstrap, homeField: { ...homeField, ...patch } }), 'static');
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
test('[Req 15-S/V/X] release requires all seven exact default sheets, even if a registry row disappears', t => {
  mkdirSync(path.join(repoRoot, 'tmp'), { recursive: true });
  const root = mkdtempSync(path.join(repoRoot, 'tmp/field-check-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const png = readFileSync(path.join(repoRoot, 'web/src/home-field/dev/thalla-draft.png'));
  const hash = createHash('sha256').update(png).digest('hex');
  const heroes = releaseHeroes.map(id => {
    const row = registry.characters.find(c => c.id === id);
    const file = path.join(root, row.outputPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, png);
    return { ...row, status: 'approved' };
  });
  const evidence = releaseHeroes.map(id => ({
    id, accepted: true, verdict: 'approved', portraitId: 'default', candidateRoot: root,
    identityCheck: 'pass', stageContractCheck: 'pass', candidateSha256: hash,
    rawSourceSha256: hash, mobileScreenshotSha256: hash, desktopScreenshotSha256: hash
  }));
  const sheets = releaseSheets(heroes, evidence, root, true);
  assert.equal(sheets.length, 7);
  assert.throws(() => releaseSheets([...heroes, { id: 'extra' }], evidence, root, true), /Unexpected field hero extra/);
  assert.throws(() => releaseSheets(heroes.slice(0, -1), evidence, root, true), /Missing approved field sheets: corven$/);
  assert.ok(sheets.every(s => s.visibleWidth > 0 && s.visibleWidth < 64));
  assert.throws(() => releaseSheets(heroes.filter(h => h.id !== 'kirt'), evidence, root, true),
    /Missing approved field sheets: kirt$/);
  for (const patch of [{ accepted: false }, { identityCheck: 'fail' }, { portraitId: 'alt' },
    { candidateSha256: '0'.repeat(64) }]) {
    assert.throws(() => releaseSheets(heroes, [{ ...evidence[0], ...patch }, ...evidence.slice(1)], root), /thalla/);
  }
});

async function productionModule(name, sheets = [{ id: 'kirt', portraitId: 'default' }]) {
  const [bundle] = await build({
    configFile: false, publicDir: false, mode: 'production', logLevel: 'error',
    define: { 'import.meta.env.FIELD_SHEETS': JSON.stringify(sheets),
      'import.meta.env.ROAD_POSES': JSON.stringify({ kirt: '/kirt.png' }) },
    build: { write: false, lib: { entry: path.join(repoRoot, 'web/src/home-field', name + '.js'), formats: ['es'] } }
  });
  const code = bundle.output[0].code;
  assert.doesNotMatch(code, /thalla-draft/);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}

test('[Req 15-A] a production bundle matches hero and equipped portrait without inheriting pilot access', async () => {
  const production = await productionModule('eligibility');
  const overrides = { playground: true, pilot: true };
  assert.equal(production.fieldMode({ ...bootstrap, homeField: { ...homeField, enabled: false } }, overrides), 'static');
  assert.equal(production.fieldMode({ ...bootstrap, activeCharacterId: 'thalla' }, overrides), 'static');
  const selected = { ...bootstrap, activeCharacterId: 'kirt' };
  assert.equal(production.fieldMode(selected), 'field');
  assert.equal(production.fieldSheet(selected).key, 'field-kirt-default');
  for (const patch of [{ activeCharacterId: 'thalla' }, { activeMushroomId: 'thalla' }, { characters: [] },
    { progression: {} }, { progression: { kirt: { characterId: 'thalla', activePortrait: 'default' } } }, { progression: { kirt: { activePortrait: 'alt' } } },
    { progression: { kirt: { activePortrait: 'default', portraitId: 'alt' } } }]) {
    assert.equal(production.fieldMode({ ...selected, ...patch }), 'static');
  }
});

test('[Req 15-A/L] known portraits keep the released scene and road hero unless an exact sheet exists', async () => {
  const sheets = releaseSheets(registry.characters, reviews.assets, repoRoot, true);
  const production = await productionModule('eligibility', sheets);
  const selected = (id, activePortrait) => ({
    ...bootstrap, activeCharacterId: id, progression: { [id]: { activePortrait, portraits: PORTRAIT_VARIANTS[id] } }
  });
  for (const [id, portraits] of Object.entries(PORTRAIT_VARIANTS)) {
    const base = selected(id, 'default');
    for (const portrait of portraits) {
      const current = selected(id, portrait.id);
      assert.equal(production.fieldMode(current), 'field');
      assert.deepEqual(production.fieldSheet(current), production.fieldSheet(base));
      assert.equal(production.usesStaticMeadow(base, id, portrait.id), false);
    }
  }
  for (const look of ['2', 'constructor', 1, '', null, undefined]) {
    assert.equal(production.fieldMode(selected('kirt', look)), 'static');
  }
  assert.equal(production.fieldMode(selected('morra', '1')), 'static');
  const kirt = selected('kirt', '1');
  const { ArenaRoad } = await productionModule('ArenaRoad', sheets);
  assert.match(await renderToString(createSSRApp(ArenaRoad, { bootstrap: kirt })), /src="\/kirt.png"/);
  const exact = await productionModule('eligibility', [...sheets, { id: 'kirt', portraitId: '1' }]);
  assert.equal(exact.fieldSheet(kirt).key, 'field-kirt-1');
});

test('[Req 15-A/L] Squad warns only when the meadow will be static', async () => {
  const { FieldSquad } = await productionModule('FieldSquad');
  const portraits = ['default', '1'].map(id => ({ id, name: id, unlocked: true, path: '/' + id }));
  const progress = { activePortrait: 'default', portraitId: 'default', portraits };
  const state = { lang: 'ru', bootstrap: {
    ...bootstrap, activeCharacterId: 'kirt', characters: [{ id: 'kirt', name: { ru: 'Кирт', en: 'Kirt' } }],
    progression: { kirt: progress }
  } };
  const render = skin => renderToString(createSSRApp({
    ...FieldSquad, data() { return { ...FieldSquad.data.call(this), skin }; }
  }, { state, page: { name: 'skins' }, t: {} }));
  assert.doesNotMatch(await render('1'), /поляна будет без анимации/);
  state.bootstrap.homeField = { ...homeField, forceFallback: true };
  assert.match(await render('1'), /поляна будет без анимации[\s\S]*data-testid="skin-equip"/);
  assert.doesNotMatch(await render('default'), /Классика|поляна будет без анимации/);
  assert.equal(progress.activePortrait, 'default');
  state.lang = 'en';
  assert.match(await render('1'), /meadow will be still/);
  state.bootstrap.homeField = homeField;
  assert.doesNotMatch(await render('1'), /meadow will be still/);
  progress.activePortrait = progress.portraitId = '1';
  assert.doesNotMatch(await render('default'), /Classic|meadow will be still/);
  assert.equal(progress.activePortrait, '1');
});

test('[Req 13-E, 14-F/G, 15-V] release covers the catalog and rejects incomplete hero data', async () => {
  const { STARTER_PRESETS, STARTER_PRESET_VARIANTS, getArtifactById } = await import('../../app/server/game-data.js');
  const { default: duel } = await productionModule('duel/sheets');
  assert.deepEqual(ids, ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar', 'corven']);
  assert.deepEqual([...releaseHeroes].sort(), [...ids].sort());
  assert.deepEqual(registry.characters.map(row => row.id).filter(id => id !== '_placeholder').sort(), [...ids].sort());

  function check(roster, { portraits, presets, variants, sheets }) {
    for (const map of [portraits, presets, variants, sheets]) {
      assert.deepEqual(Object.keys(map).sort(), [...roster].sort(), 'roster mismatch');
    }
    for (const id of roster) {
      assert.ok(portraits[id].some(p => p.id === 'default' && p.cost === 0 && p.path), id + ' portrait');
      assert.deepEqual(variants[id][0]?.items, presets[id], id + ' preset mismatch');
      assert.equal(variants[id][0].id, 'default');
      assert.deepEqual(variants[id].map(v => v.requiredLevel), [0, 5, 10]);
      for (const v of variants[id]) {
        assert.deepEqual(v.items.map(item => getArtifactById(item)?.price), [1, 1], id + '/' + v.id);
      }
      for (const side of ['left', 'right']) {
        const view = sheets[id].default?.[side];
        assert.ok(view?.src && view.finals, id + ' ' + side);
      }
    }
  }

  const data = { portraits: PORTRAIT_VARIANTS, presets: STARTER_PRESETS, variants: STARTER_PRESET_VARIANTS, sheets: duel };
  check(ids, data);
  const expanded = [...ids, 'fixtureHero'];
  const fixture = Object.fromEntries(Object.entries(data).map(([key, map]) =>
    [key, { ...map, fixtureHero: structuredClone(map.thalla) }]));
  check(expanded, fixture);
  assert.throws(() => check(ids, fixture), /roster mismatch/);
  assert.throws(() => check(expanded, data), /roster mismatch/);
  fixture.portraits.fixtureHero.shift();
  assert.throws(() => check(expanded, fixture), /fixtureHero portrait/);
  fixture.portraits.fixtureHero = data.portraits.thalla;
  fixture.presets.fixtureHero.reverse();
  assert.throws(() => check(expanded, fixture), /fixtureHero preset mismatch/);
  fixture.presets.fixtureHero.reverse();
  delete fixture.sheets.fixtureHero.default.right;
  assert.throws(() => check(expanded, fixture), /fixtureHero right/);

  const production = await productionModule('eligibility', ids.map(id => ({ id, portraitId: 'default' })));
  assert.equal(production.fieldMode({
    ...bootstrap, activeCharacterId: 'fixtureHero', characters: expanded.map(id => ({ id })),
    progression: { ...bootstrap.progression, fixtureHero: { activePortrait: 'default' } }
  }), 'static');
});

test('[Req 15-V] Corven uses approved field exports and their companion arena poses with fixed ground contact', async () => {
  const plan = readFileSync(path.join(repoRoot, 'docs/corven-plan.md'), 'utf8');
  const approved = new Map([...plan.matchAll(/^([a-f0-9]{64})  (\S+\.png)$/gm)].map(([, hash, name]) => [name, hash]));
  const { default: duel } = await productionModule('duel/sheets');
  assert.deepEqual(Object.keys(duel).sort(), [...releaseHeroes].sort());
  assert.deepEqual(Object.keys(sources).sort(), [...releaseHeroes].sort());

  async function check(name, file, size, cols = 1, rows = 1, foot, expected = approved.get(name)) {
    const asset = path.join(repoRoot, file);
    const bytes = readFileSync(asset);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, file);
    const { data: rgba, info: { width, height, channels } } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    assert.equal(channels, 4, file);
    assert.deepEqual([width, height], [size * cols, size * rows], file);
    for (let frame = 0; frame < cols * rows; frame++) {
      let bottom = -1;
      for (let y = 0; y < size; y++) {
        const offset = (Math.floor(frame / cols) * size + y) * width + frame % cols * size;
        for (let x = 0; x < size; x++) {
          const alpha = rgba[4 * (offset + x) + 3];
          if (alpha >= 127) bottom = y;
          if (!x || !y || x === size - 1 || y === size - 1) assert.equal(alpha, 0, file + '#' + frame);
        }
      }
      assert.ok(bottom >= 0);
      if (foot !== undefined) assert.equal(bottom, foot, file + '#' + frame);
    }
    return 'data:image/' + path.extname(file).slice(1) + ';base64,' + bytes.toString('base64');
  }

  await check('field/spritesheet.png', 'web/public/home-field/characters/corven/spritesheet.png', 64, 8, 4, 61);
  await check('field/pick/corven.png', 'web/src/home-field/pick/corven.png', 532);
  await check('field/road/corven.png', 'web/src/home-field/road/corven.png', 528);
  for (const side of ['left', 'right']) {
    const source = sources.corven[side];
    for (const [group, entry, key, count] of [['duel', source, 'src', 5], ['finals', source.finals, 'finals', 3]]) {
      const name = group + '/' + side + '.png';
      assert.equal(entry.sourceSha256, approved.get(name));
      const url = await check(name, 'web/src/home-field/duel/' + entry.file, 256, count, 1, 247, entry.sha256);
      assert.ok(duel.corven.default[side][key] === url, name);
    }
  }
});
