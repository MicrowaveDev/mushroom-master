import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { verifiedArt } from '../../../tests/game/home-base-art.js';

for (const [file, bytes] of verifiedArt(true)) {
  console.log(file, createHash('sha256').update(bytes).digest('hex'));
}
await import('../base-6/check.mjs');
for (const root of ['tmp/base6-normal/dist/', 'tmp/closed-pilot/dist/']) {
  for (const file of readdirSync(root, { recursive:true })) {
    if (!/\.(js|css|html|json)$/.test(file)) continue;
    const code = readFileSync(root + file, 'utf8');
    if (/oyster_bench|Скамья-вешенка|Oyster Bench|Имитация покупки|Simulated purchase|estateShopFixture|local-tests\/estate|estate-fit/.test(code)) throw Error(file);
  }
  console.log(root, 'no test offer, checkout route or product copy');
}
