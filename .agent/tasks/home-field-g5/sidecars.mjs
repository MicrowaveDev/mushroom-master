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
