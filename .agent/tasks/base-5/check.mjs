import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { verifiedArt } from '../../../tests/game/home-base-art.js';

const hash = data => createHash('sha256').update(data).digest('hex');
const denied = [...verifiedArt().values()].map(hash);
denied.push(hash(readFileSync('.agent/home-field-workspace/candidates/home-base/latest/oyster_bench.png')));
console.log('Verified inputs', denied);
for (const mode of ['production', 'closed-pilot']) {
  const root = mode === 'production' ? 'tmp/base5-normal/dist/' : 'tmp/closed-pilot/dist/';
  let png = 0;
  let js = 0;
  for (const file of readdirSync(root, { recursive: true })) {
    if (file.endsWith('.png')) {
      png++;
      if (denied.includes(hash(readFileSync(root + file)))) throw Error(file);
    }
    if (file.endsWith('.js')) {
      js++;
      if (/__estate__|estateArt|estateDensity|yard-amber|firefly/.test(readFileSync(root + file, 'utf8'))) throw Error(file);
    }
  }
  if (!png || !js) throw Error(mode);
  console.log(mode, { png, js });
}
