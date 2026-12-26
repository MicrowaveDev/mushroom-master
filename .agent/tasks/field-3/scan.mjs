import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bufferSha256 } from '@microwavedev/backpack-game-core/tooling/image';
import { forestEdgeArt } from '../../../tests/game/home-base-art.js';

const files = [...forestEdgeArt().values()];
const local = files.map(bufferSha256);
const forbidden = /__estate__|estateArt|estateLayout|forest-board|forest-trails|forest-edge|grove-front|fork-shade|grass-c1|estateMoss|oyster_bench/i;
for (const root of ['tmp/field-3/dist/', 'tmp/closed-pilot/dist/']) {
  let count = 0;
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = entry.parentPath + '/' + entry.name;
    const bytes = readFileSync(file);
    assert.ok(!forbidden.test(file) && !local.includes(bufferSha256(bytes)), file);
    if (/\.(css|js|json|map|html)$/.test(file)) {
      const code = bytes.toString();
      assert.ok(!forbidden.test(code), file);
      assert.ok(files.every(b => !code.includes(b.toString('base64').slice(100, 300))), file);
    }
    count++;
  }
  assert.ok(count > 0);
  console.log(root, count, 'files checked against', files.length, 'local PNGs and test scene markers');
}
