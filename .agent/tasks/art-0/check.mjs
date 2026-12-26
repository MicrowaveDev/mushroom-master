import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { batch, importControls, json, props, sha, verify } from './batch.js';

const dir = import.meta.dirname;
const inputs = importControls(process.env.ART_Q_REPO ?? '../../..');
const rows = batch();
const queue = execFileSync('npm', ['run', '-s', 'game:home-field:next', '--', '--family=grass'], { encoding: 'utf8' });
assert.equal(queue, fs.readFileSync(dir + '/grass-queue.md', 'utf8').replaceAll(
  '/Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0', process.cwd()
));
const anchor = queue.slice(queue.indexOf('## Style anchor'), queue.indexOf('## Save and report')).trim();
for (const name of ['grass', 'mushroom_house', 'mushroom_lantern', 'oyster_bench'])
  assert.ok(fs.readFileSync(dir + '/' + name + '.txt', 'utf8').includes(anchor));

const lamp = rows.mushroom_lantern;
assert.throws(() => verify(lamp.file, rows.mushroom_house.sha256), /SHA-256 mismatch/);
assert.throws(() => verify(lamp.file + '.missing', lamp.sha256), /ENOENT/);
verify(lamp.file, lamp.sha256);
const builds = {};
for (const root of ['web/dist', 'tmp/closed-pilot/dist']) {
  const files = fs.readdirSync(root, { recursive: true }).filter(file => fs.statSync(path.join(root, file)).isFile());
  assert.ok(files.includes('index.html'));
  const pilot = 'home-field/characters/thalla/spritesheet.png';
  const thalla = sha(fs.readFileSync(root + '/' + pilot));
  verify(root.startsWith('tmp/') ? 'web/src/home-field/dev/thalla-draft.png' : 'web/public/' + pilot, thalla);
  const forbidden = ['__estate_review__', 'home-base/latest', ...Object.values(inputs).map(i => i.sha256)];
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(root, file));
    assert.ok(!forbidden.includes(sha(bytes)), file);
    if (/\.(js|html|json|css)$/.test(file))
      for (const key of forbidden) assert.ok(!bytes.includes(key), key + ' in ' + file);
  }
  builds[root] = { files: files.length, thalla, candidateMatches: 0 };
}
const { zoom, boxes } = json(dir + '/../base-0/raw/348-estate-plot.json');
const { ratio, maxWidth, height } = props.oyster_bench;
const bench = { ratio, maxWidth, height, maxVisibleWidth: height * ratio[1],
  minimumGap: 264 * zoom - (boxes[0].width + maxWidth) / 2 };
assert.ok(bench.maxVisibleWidth <= maxWidth && bench.minimumGap > 3);
const result = { bench, inputs, rows, builds, queue: sha(queue), missingRejected: true, hashMismatchRejected: true };
fs.writeFileSync(dir + '/control.json', JSON.stringify(result, null, 2) + '\n');
console.log(builds);
for (const name of ['grass-family-sheet', 'adjacency-sheet']) {
  const report = json(dir + '/raw/' + name + '.manifest.json');
  assert.equal(report.sourceRoot, '.');
  verify(dir + '/raw/' + name + '.png', report.outputHash);
  for (const entry of report.entries) verify(entry.outputPath, entry.sha256);
}
