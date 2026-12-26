import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { verifiedArt } from '../../../tests/game/home-base-art.js';

const hash = data => createHash('sha256').update(data).digest('hex');
const inputs = [...verifiedArt().values(), readFileSync('.agent/home-field-workspace/candidates/home-base/latest/oyster_bench.png')];
const denied = inputs.map(hash);
const { rows } = JSON.parse(readFileSync('.agent/tasks/art-0/control.json'));
const grass = Object.values(rows).filter(item => item.file.includes('/terrain/'));
if (grass.length !== 3) throw Error('Expected three control tiles');
console.log('Verified inputs', denied);
for (const mode of ['production', 'closed-pilot']) {
  const root = mode === 'production' ? 'tmp/base6-normal/dist/' : 'tmp/closed-pilot/dist/';
  for (const { file, sha256 } of grass) {
    if (hash(readFileSync(root + file.replace('web/public/', ''))) !== sha256) throw Error(file);
  }
  let png = 0;
  let js = 0;
  for (const file of readdirSync(root, { recursive: true })) {
    if (file.endsWith('.png')) {
      png++;
      if (denied.includes(hash(readFileSync(root + file)))) throw Error(file);
    }
    if (file.endsWith('.js')) {
      js++;
      const code = readFileSync(root + file, 'utf8');
      if (/__estate__|estateArt|estateDensity|yard-amber|firefly/.test(code) ||
          inputs.some(bytes => code.includes(bytes.toString('base64')))) throw Error(file);
    }
  }
  if (!png || !js) throw Error(mode);
  console.log(mode, { png, js, controlTiles: grass.length });
}
