import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { verifiedArt } from '../../../tests/game/home-base-art.js';

const hash = data => createHash('sha256').update(data).digest('hex');
const assets = verifiedArt(true, true);
if (assets.size !== 10) throw Error('Expected three props, Thalla and six trees');
const denied = new Set();
for (const [file, bytes] of assets) {
  console.log(file, hash(bytes));
  denied.add(hash(bytes));
}
for (const root of ['tmp/base8b-normal/dist/', 'tmp/closed-pilot/dist/']) {
  let png = 0;
  let js = 0;
  for (const file of readdirSync(root, { recursive:true })) {
    if (file.endsWith('.png')) {
      png++;
      if (denied.has(hash(readFileSync(root + file)))) throw Error(file);
    }
    if (!/\.(js|css|html|json)$/.test(file)) continue;
    if (file.endsWith('.js')) js++;
    const code = readFileSync(root + file, 'utf8');
    if (/__estate__|estateArt|estateDensity|estateForest|spruce_0|willow_0|birch_0|firefly|oyster_bench|Скамья-вешенка|Oyster Bench|Имитация покупки|Simulated purchase|estateShopFixture|local-tests\/estate|estate-fit/.test(code) ||
        [...assets.values()].some(bytes => code.includes(bytes.toString('base64')))) throw Error(file);
  }
  if (!png || !js) throw Error(root);
  for (const { file, sha256 } of Object.values(JSON.parse(readFileSync('.agent/tasks/art-0/control.json')).rows)) {
    if (file.includes('/terrain/') && hash(readFileSync(root + file.replace('web/public/', ''))) !== sha256) throw Error(file);
  }
  console.log(root, { png, js }, 'No study PNGs, local shop or test routes');
}
