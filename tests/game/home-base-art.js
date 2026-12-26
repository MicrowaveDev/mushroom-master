import fs from 'node:fs';
import path from 'node:path';
import { bufferSha256, decodePngBuffer } from '@microwavedev/backpack-game-core/tooling/image';
import { repoRoot } from '../../app/shared/repo-root.js';
import { yard } from './home-base-yard.js';

const read = file => fs.readFileSync(path.join(repoRoot, file));
const json = file => JSON.parse(read('.agent/tasks/' + file));
const ground = '.agent/home-field-workspace/candidates/grass-c1/latest/d.png';
const trees = ['birch_01', 'birch_02', 'spruce_01', 'spruce_02', 'willow_01', 'willow_02'];
const treeList = '.agent/tasks/base-8b/trees.sha256';

function verify(file, hash, b3) {
  let bytes;
  try {
    bytes = read(file);
  } catch (cause) {
    throw new Error(`Cannot read ${file} (${cause.code}). Restore the copy with SHA-256 ${hash}.`, { cause });
  }
  const actual = bufferSha256(bytes);
  if (actual !== hash) {
    const hint = actual === b3 ? ' (B3 instead of Thalla C)' : '';
    throw new Error(`Unexpected SHA-256 for ${file}: expected ${hash}, got ${actual}${hint}.`);
  }
  return bytes;
}

export function verifiedArt(bench = false, forest = false, moss = false) {
  const { root, assets } = json('art-q/evidence.json');
  const batch = json('art-p/raw/batch.json');
  const files = new Map();
  for (const [id, item] of Object.entries(batch)) {
    if (id.startsWith('grass_')) verify(item.file, item.sha256);
  }
  for (const stage of [4, 7]) {
    for (const { id, candidateOutput: item } of json('art-p/raw/base-' + stage + '.json').entries) {
      const key = { mushroom_house: 'house', mushroom_lantern: 'lamp' }[id];
      if (item.sha256 !== batch[id]?.sha256 || (key && assets[key].sha256 !== item.sha256)) {
        throw new Error('ART-P/ART-Q SHA-256 records disagree for ' + item.path);
      }
      const bytes = verify(item.path, item.sha256);
      if (stage === 4 || bench) files.set(id + '.png', bytes);
    }
  }
  files.set('C.png', verify(root + '/C.png', assets.C.sha256, assets.A.sha256));
  if (moss) {
    const [entry] = json('base-12/prep/candidate-evidence.manifest.json').entries;
    const id = 'velvet_spore_mat';
    const file = '.agent/home-field-workspace/candidates/base-12/latest/' + id + '.png';
    if (entry.id !== id || entry.candidateOutput.path !== file || entry.crop.join() !== '23,84,210,93') {
      throw new Error('Unexpected BASE-12 record for ' + file);
    }
    files.set(id + '.png', verify(file, entry.candidateOutput.sha256));
  }
  if (forest) {
    const hashes = new Map();
    for (const line of read(treeList).toString().trim().split(/\r?\n/)) {
      const [hash, file] = line.split('  ');
      if (!file || hashes.has(file) || !/^[a-f0-9]{64}$/.test(hash)) {
        throw new Error(`Invalid or duplicate tree in ${treeList}: ${line}`);
      }
      hashes.set(file, hash);
    }
    for (const id of trees) {
      const file = '.agent/tasks/base-8-trees/originals/' + id + '.png';
      if (!hashes.has(file)) throw new Error(`Missing SHA-256 for ${file} in ${treeList}`);
      files.set(id + '.png', verify(file, hashes.get(file)));
    }
    if (hashes.size !== trees.length) throw new Error('Expected only the six edge trees in ' + treeList);
  }
  return files;
}

// Keep the historical BASE-12 manifest stable. Only the named set requires C1.
function addGround(files, required) {
  const sha = json('grass-c1/evidence.json').sourceAndResponseSha256;
  if (required || fs.existsSync(path.join(repoRoot, ground))) {
    files.set('d.png', verify(ground, sha));
  } else {
    console.warn('Using the original grass tiles. Copy the selected C1 raw/d.png to ' + ground + ' (SHA-256 ' + sha + ') and rerun.');
  }
}

export function forestEdgeArt() {
  const files = verifiedArt(true, true, true);
  addGround(files, true);
  const names = ['C', 'd', ...yard.map(item => item.objectId), ...trees].map(id => id + '.png');
  if (files.size !== 12 || names.some(name => !files.has(name))) {
    throw new Error(`Expected Forest Edge files ${names.join(', ')}. Got ${[...files.keys()].join(', ')}.`);
  }
  const { root, assets: { C } } = json('art-q/evidence.json');
  const { width, height } = decodePngBuffer(files.get('C.png'), { label: root + '/C.png' });
  if (C.cell !== 128 || C.frames !== 32 || width !== 8 * C.cell || height !== 4 * C.cell) {
    throw new Error(`Expected ${root}/C.png to contain 8×4 frames of 128×128. Got ${width}×${height}, ${C.frames} frames of size ${C.cell}.`);
  }
  return files;
}

export async function useForestEdgeArt(page) {
  const files = forestEdgeArt();
  await serveArt(page, files, true, true, true);
  return files;
}

export async function useEstateArt(page, bench = false, moss = false) {
  const forest = process.env.HOME_BASE_FOREST === '1';
  const files = verifiedArt(bench, forest, moss);
  addGround(files, false);
  await serveArt(page, files, bench, forest, moss);
}

// No files in dist or public. Only serve the checked bytes in this page.
async function serveArt(page, files, bench, forest, moss) {
  if (moss) await page.addInitScript(() => { window.estateMoss = true; });
  if (forest) await page.addInitScript(() => { window.estateForest = true; });
  if (bench) await page.addInitScript(() => { window.estateShop = true; });
  await page.route('**/__estate__/*', route => {
    const url = new URL(route.request().url());
    const body = files.get(url.pathname.split('/').pop());
    return body && url.hostname === '127.0.0.1' ? route.fulfill({ contentType: 'image/png', body }) : route.abort();
  });
  await page.addInitScript(names => {
    window.estateArt = true;
    window.estateFiles = names;
  }, [...files.keys()]);
}
