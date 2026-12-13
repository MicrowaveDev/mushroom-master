import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const dir = fileURLToPath(new URL('raw/', import.meta.url));
const shots = readdirSync(dir, { recursive: true }).filter(p => p.endsWith('.png')).sort();
for (const size of [390, 1440]) assert(shots.includes('screenshots/' + size + '.png'));
for (const path of shots) {
  const json = JSON.parse(readFileSync(join(dir, path.replace(/\.png$/, '.json'))));
  assert.deepEqual(json.brokenImages, [], path);
  assert.deepEqual(json.rawStatusTokens, [], path);
  assert.equal(json.overflowX, false, path);
  assert.equal(json.document.scrollY, 0, path);
  const image = readFileSync(join(dir, path));
  assert.equal(image.readUInt32BE(16), json.viewport.width, path);
  assert.equal(image.readUInt32BE(20), json.viewport.height, path);
  console.log(path, json.viewport, 'PASS');
}
console.log(shots.length, 'pairs verified');

// Validate the sampled timeline against its paired unmodified captures.
for (const width of [390, 1440]) {
  const height = width === 390 ? 844 : 900;
  const times = ['prompt', 'idle', 'step', '2s', '3s', '4s', '5s', 'reload', 'return'].map(label => {
    const stem = 'audit/' + width + '-' + label;
    assert(shots.includes(stem + '.png'));
    const meta = JSON.parse(readFileSync(join(dir, stem + '.json')));
    assert.deepEqual(meta.viewport, { width, height });
    assert.equal(meta.document.scrollHeight, height);
    return Number(meta.description.match(/(\d+) ms since prompt observation/)[1]);
  });
  assert(times.every((t, i) => !i || t > times[i - 1]));
  assert(times[0] < 500 && times[2] < 5000 && times[6] >= 5000);
  console.log(width, 'timeline ms', times.join(', '));
}
