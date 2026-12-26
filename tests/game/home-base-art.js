import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

const read = file => readFileSync(path.join(repoRoot, file));
const json = file => JSON.parse(read('.agent/tasks/' + file));

export function verifiedArt(bench = false, forest = false) {
  const { root, assets } = json('art-q/evidence.json');
  const batch = json('art-p/raw/batch.json');
  const files = new Map();
  function verify(id, file, hash) {
    const bytes = read(file);
    if (createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('Unexpected SHA-256 for ' + id);
    return bytes;
  }
  for (const [id, item] of Object.entries(batch)) {
    if (id.startsWith('grass_')) verify(id, item.file, item.sha256);
  }
  for (const stage of [4, 7]) {
    for (const { id, candidateOutput: item } of json('art-p/raw/base-' + stage + '.json').entries) {
      const key = { mushroom_house: 'house', mushroom_lantern: 'lamp' }[id];
      if (item.sha256 !== batch[id].sha256 || (key && assets[key].sha256 !== item.sha256)) throw Error(id);
      const bytes = verify(id, item.path, item.sha256);
      if (stage === 4 || bench) files.set(id + '.png', bytes);
    }
  }
  files.set('C.png', verify('C', root + '/C.png', assets.C.sha256));
  if (forest) {
    const hashes = read('.agent/tasks/base-8b/trees.sha256').toString().trim().split('\n');
    if (hashes.length !== 6) throw Error('Expected the six edge trees');
    for (const line of hashes) {
      const [hash, file] = line.split('  ');
      files.set(path.basename(file), verify(file, file, hash));
    }
  }
  return files;
}

// No files in dist or public. Only serve the checked bytes in this page.
export async function useEstateArt(page, bench = false) {
  const forest = process.env.HOME_BASE_FOREST === '1';
  const files = verifiedArt(bench, forest);
  if (forest) await page.addInitScript(() => { window.estateForest = true; });
  if (bench) await page.addInitScript(() => { window.estateShop = true; });
  await page.route('**/__estate__/*', route => {
    const url = new URL(route.request().url());
    const body = files.get(url.pathname.split('/').pop());
    return body && url.hostname === '127.0.0.1' ? route.fulfill({ contentType: 'image/png', body }) : route.abort();
  });
  await page.addInitScript(() => { window.estateArt = true; });
}
