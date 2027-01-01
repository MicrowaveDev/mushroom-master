import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

const a = 'a'.repeat(32), b = 'b'.repeat(32);
const red = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAE0lEQVR4nGP4z8DwnwGM/zMwAAAf7gP9NRsAMwAAAABJRU5ErkJggg==', 'base64');
const blue = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVR4nGNgYPgPRmAKABf2A/1+6zfzAAAAAElFTkSuQmCC', 'base64');
const hash = data => createHash('sha256').update(data).digest('hex');
const runner = 'app/scripts/runners/compare-evidence.js';

test('sealed Playwright comparisons are read-only and fail closed', t => {
  const temp = mkdtempSync(path.join(tmpdir(), 'scene-test-'));
  t.after(() => rmSync(temp, { recursive: true }));
  const cwd = path.join(temp, 'game');
  const file = name => path.join(cwd, name);
  for (const name of [runner, 'app/scripts/lib/scene-pair.js', 'app/scripts/lib/scenes.js', 'app/scripts/lib/scene-review.js', 'tests/game/qa-matrix.js', 'app/scripts/operations/evidence.py', 'app/scripts/lib/evidence', 'app/shared/repo-root.js'])
    cpSync(path.join(repoRoot, name), file(name), { recursive: true });
  const scene = 'step.png';
  function run(status, ...args) {
    const result = spawnSync(process.execPath, [runner, ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, status, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  }
  const args = [a, b, scene];
  assert.match(run(2, ...args).reason, /app-master/);
  symlinkSync(path.join(repoRoot, 'node_modules'), path.join(temp,'node_modules'));
  assert.deepEqual(run(0,'latest').rows, []);
  assert.match(run(0,'latest','--review').message,/No successful/);
  assert.equal(existsSync(file('.agent')),false);
  const sibling = path.resolve(repoRoot, '../app-master');
  if (!existsSync(path.join(sibling,'compare.js'))) return t.skip('Requires the hub sibling');
  symlinkSync(sibling, path.join(temp,'app-master'));
  const root = id => '.agent/cache/runs/' + id;
  function seed(id, { png = red, meta = {}, change = () => {} } = {}) {
    const dir = root(id) + '/raw/test-0-0';
    mkdirSync(file(dir), { recursive: true });
    const data = JSON.stringify({ screenshot: scene, description: 'Step', viewport: { width: 2, height: 2 },
      overflowX: false, rawStatusTokens: [], brokenImages: [], document: { scrollY: 0 }, ...meta });
    const files = { [dir + '/step.json']: hash(data), [dir + '/step.png']: hash(png) };
    writeFileSync(file(dir + '/step.json'), data);
    writeFileSync(file(dir + '/step.png'), png);
    const m = { files, revision: 'f'.repeat(40), purpose: 'temporary', result: 'passed', run: id };
    change(m);
    writeFileSync(file(root(id) + '/manifest.json'), JSON.stringify(m));
    writeFileSync(file(root(id) + '/closed.json'), JSON.stringify({ at: Date.now() / 1000, seal: hash(JSON.stringify(m)), reason: 'expired run', suite: true }));
    return file(dir + '/step.png');
  }
  seed(a);
  const image = seed(b);
  symlinkSync(file('.agent'), file('linked'));
  const snapshot = () => readdirSync(cwd, { recursive: true, withFileTypes: true })
    .map(entry => [entry.name, entry.isFile() && hash(readFileSync(path.join(entry.parentPath, entry.name)))]);
  for (const dir of ['public','dist']) {
    mkdirSync(file('web/'+dir),{recursive:true});
    symlinkSync(file('web/'+dir),file(dir));
    for (const target of ['web/'+dir+'/out',dir+'/out']) {
      assert.match(run(2,'latest','--export',hash(red),target).reason,/outside game/);
      assert.match(run(2,...args,'--export',target).reason,/outside game/);
    }
  }
  const before = snapshot();
  for (let i = 0; i < 2; i++) assert.equal(run(0, ...args).changed, 0);
  for (const dest of ['--review', '.AGENT', '.AGENT/sub', 'linked/out', '.agent/cache/new'])
    run(2, ...args, '--export', dest);
  assert.deepEqual(snapshot(), before);
  for (const invalid of [[a, a, scene], ['../bad', b, scene], [a, b, '../step.png'], [a, b, 'other.png']])
    run(2, ...invalid);
  seed(b, { png: blue, meta: { document: { scrollY: 1 } } });
  const result = run(1, ...args, '--export', 'pair');
  assert.equal(result.changed, 4);
  assert.equal(result.scrollMismatch, true);
  assert.deepEqual(readFileSync(file('pair/actual.png')), blue);
  assert.equal(run(2, ...args, '--export', 'pair').reason, 'destination-exists');
  for (const meta of [{ screenshot: 'x' }, { description: '' }, { description: 'different' },
    { viewport: { width: 1, height: 2 } }]) {
    seed(b, { meta });
    run(2, ...args);
  }
  for (const change of [m => m.result = 'failed', m => m.run = a,
    m => m.files[root(b) + '/raw/test-1-0/step.png'] = hash(red),
    m => m.files[root(b) + '/raw/../escape.png'] = hash(red),
    m => delete m.files[root(b) + '/raw/test-0-0/step.json']]) {
    seed(b, { change });
    run(2, ...args);
  }
  seed(b);
  writeFileSync(file(root(b) + '/manifest.json'), '{}');
  assert.equal(run(2, ...args).reason, 'hash mismatch');
  seed(b);
  rmSync(file(root(b) + '/closed.json'));
  run(2, ...args);
  seed(b);
  writeFileSync(image.replace('.png', '.json'), '{}');
  assert.equal(run(2, ...args).reason, 'hash mismatch');
  seed(b);
  writeFileSync(image, blue);
  assert.equal(run(2, ...args).reason, 'hash mismatch');
  rmSync(image);
  run(2, ...args);
  for (const link of [linkSync, symlinkSync]) {
    link(file('pair/reference.png'), image);
    run(2, ...args);
    rmSync(image);
  }
  seed(b);
  mkdirSync(file('.agent/cache/expiry'));
  writeFileSync(file('.agent/cache/expiry/test.json'), JSON.stringify({ id: 'test',
    files: [{ path: root(b) + '/raw/test-0-0/step.png', sha256: hash(red) }] }));
  assert.equal(run(2, ...args).reason, 'expired scene');
});
