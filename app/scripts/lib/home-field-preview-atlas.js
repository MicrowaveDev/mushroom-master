import fs from 'node:fs';
import path from 'node:path';
import { bufferSha256, decodePngBuffer, repoRoot } from './bitmap-image-toolkit.js';

// ART-Q2 is the local preview selection. The closed pilot has its own manifest.
export function previewThalla(file) {
  const { root, assets: { A, C } } = JSON.parse(fs.readFileSync(path.join(repoRoot, '.agent/tasks/art-q/evidence.json'), 'utf8'));
  const selected = root + '/C.png';
  const source = file ?? selected;
  let bytes;
  try {
    bytes = fs.readFileSync(path.resolve(repoRoot, source));
  } catch (cause) {
    throw new Error(`Cannot read ${source} (${cause.code}). Restore ${selected} with SHA-256 ${C.sha256}.`, { cause });
  }
  const sha256 = bufferSha256(bytes);
  if (sha256 !== C.sha256) {
    const hint = sha256 === A.sha256 ? ' (pilot B3 instead of Thalla C)' : '';
    throw new Error(`Unexpected SHA-256 for ${source}: expected ${C.sha256} from ${selected}, got ${sha256}${hint}.`);
  }
  const { width, height } = decodePngBuffer(bytes, { label: source });
  if (C.cell !== 128 || C.frames !== 32 || width !== 8 * C.cell || height !== 4 * C.cell) {
    throw new Error(`Expected ${source} to contain 8×4 frames of 128×128. Got ${width}×${height}, ${C.frames} frames of size ${C.cell}.`);
  }
  return { bytes, source, sha256, width, height, cell: C.cell, frames: C.frames };
}
