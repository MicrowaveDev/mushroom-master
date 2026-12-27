import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { repoRoot } from '../../app/shared/repo-root.js';
import registry from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import reviews from '../../docs/home-field-asset-review.json' with { type: 'json' };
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
  const sheets = releaseSheets(registry.characters, reviews.assets, repoRoot);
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

test('[Req 15-V] release CLI rejects the incomplete roster despite active scene approval', () => {
  const result = spawnSync('npm', ['run', 'game:home-field:validate', '--', '--release'],
    { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Missing approved field sheets/);
  for (const id of ids) assert.ok(result.stderr.includes(id));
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
  assert.equal(releaseSheets(heroes, evidence, root, true).length, 6);
  assert.throws(() => releaseSheets(heroes.filter(h => h.id !== 'kirt'), evidence, root, true),
    /Missing approved field sheets: kirt$/);
  for (const patch of [{ accepted: false }, { identityCheck: 'fail' }, { portraitId: 'alt' },
    { candidateSha256: '0'.repeat(64) }]) {
    assert.throws(() => releaseSheets(heroes, [{ ...evidence[0], ...patch }, ...evidence.slice(1)], root), /thalla/);
  }
});

test('[Req 15-A] a production bundle matches hero and equipped portrait without inheriting pilot access', async () => {
  const [bundle] = await build({
    configFile: false, publicDir: false, mode: 'production', logLevel: 'error',
    define: { 'import.meta.env.FIELD_SHEETS': JSON.stringify([{ id: 'kirt', portraitId: 'default' }]) },
    build: { write: false, lib: { entry: path.join(repoRoot, 'web/src/home-field/eligibility.js'), formats: ['es'] } }
  });
  const code = bundle.output[0].code;
  assert.doesNotMatch(code, /thalla-draft/);
  const production = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const selected = { ...bootstrap, activeCharacterId: 'kirt' };
  assert.equal(production.fieldMode(selected), 'field');
  assert.equal(production.fieldSheet(selected).key, 'field-kirt-default');
  for (const patch of [{ activeCharacterId: 'thalla' }, { activeMushroomId: 'thalla' }, { characters: [] },
    { progression: {} }, { progression: { kirt: { characterId: 'thalla', activePortrait: 'default' } } }, { progression: { kirt: { activePortrait: 'alt' } } },
    { progression: { kirt: { activePortrait: 'default', portraitId: 'alt' } } }]) {
    assert.equal(production.fieldMode({ ...selected, ...patch }), 'classic');
  }
});
