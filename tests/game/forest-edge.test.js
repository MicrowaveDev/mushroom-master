import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { previewConfig, runHomeFieldPreview } from '../../app/scripts/runners/run-home-field-preview.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { forestEdgeEnv } from './forest-edge-env.js';

const scope = '--scope=forest-edge';

test('Forest Edge keeps browser selection but drops database, credentials and lab overrides', () => {
  const { env } = previewConfig([scope], {
    DATABASE_URL: 'postgresql://127.0.0.1:1/invalid', SQLITE_STORAGE: 'dev.sqlite',
    TELEGRAM_BOT_TOKEN: 'dummy', HOME_FIELD_CANDIDATE_ROOT: 'lab', HOME_FIELD_CANDIDATE_IDS: 'other',
    PUPPETEER_EXECUTABLE_PATH: 'test-browser', PLAYWRIGHT_TEST_BACKEND_PORT: '3021', PLAYWRIGHT_SPEC: '*'
  });
  assert.equal(env.FOREST_EDGE_MODE, 'interactive');
  assert.equal(env.PUPPETEER_EXECUTABLE_PATH, 'test-browser');
  for (const key of ['TELEGRAM_BOT_TOKEN', 'HOME_FIELD_CANDIDATE_ROOT', 'HOME_FIELD_CANDIDATE_IDS', 'PLAYWRIGHT_SPEC', 'SQLITE_STORAGE']) {
    assert.equal(env[key], undefined);
  }
  const output = path.join(repoRoot, '.agent/cache/runs', 'a'.repeat(32), 'raw/forest-edge');
  const valid = { ...env, FOREST_EDGE_OUTPUT: output, SQLITE_STORAGE: path.join(output, 'field.sqlite') };
  assert.deepEqual(forestEdgeEnv(valid), { mode: 'interactive', output, baseURL: 'http://127.0.0.1:23914' });
  assert.equal(previewConfig([scope, '--check'], {}).env.FOREST_EDGE_MODE, 'check');
  for (const invalid of [
    { DATABASE_URL: 'postgresql://127.0.0.1:1/invalid' }, { SQLITE_STORAGE: 'dev.sqlite' },
    { DOTENV_CONFIG_PATH: '.env' }, { PLAYWRIGHT_TEST_FRONTEND_PORT: '4174' },
    { PLAYWRIGHT_TEST_BACKEND_PORT: '3021' }, { FOREST_EDGE_MODE: '' },
    { FOREST_EDGE_OUTPUT: repoRoot, SQLITE_STORAGE: path.join(repoRoot, 'field.sqlite') }
  ]) assert.throws(() => forestEdgeEnv({ ...valid, ...invalid }), /--scope=forest-edge/);
});

test('preview CLI keeps lab scopes and BASE-0 separate from Forest Edge', () => {
  assert.equal(previewConfig([], {}).scope, 'grass');
  for (const name of ['grass', 'terrain', 'objects', 'chibi', 'combined']) {
    const { env } = previewConfig(['--scope=' + name], {});
    assert.equal(env.HOME_FIELD_CANDIDATE_PREVIEW, '1');
    assert.ok(env.HOME_FIELD_CANDIDATE_IDS);
    assert.ok(env.HOME_FIELD_CANDIDATE_ROOTS || env.HOME_FIELD_CANDIDATE_ROOT);
    assert.throws(() => previewConfig(['--scope=' + name, '--check']), /--check requires/);
  }
  assert.equal(previewConfig(['--scope=combined', '--estate'], {}).estate, true);
  assert.throws(() => previewConfig([scope, '--estate']), /--estate requires/);
  assert.throws(() => previewConfig([scope, '--scope=combined']), /single/);
  assert.throws(() => previewConfig([scope, '--chek']), /Unknown preview option/);
  const help = spawnSync('npm', ['run', '--silent', 'game:home-field:preview', '--', scope, '--help'],
    { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--scope=forest-edge[\s\S]*--check/);
});

test('Forest Edge stops before starting Playwright if local art cannot be read', async t => {
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    if (String(file).endsWith('.png')) throw new Error('test missing PNG');
    return read(file, ...args);
  });
  await assert.rejects(runHomeFieldPreview([scope, '--check']), /Cannot read .*\.png/);
});
