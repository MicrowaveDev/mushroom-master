// Run from the game checkout with the approved release-*/review.json files.
// Keep the original pose and foot anchor, before the 64px walk-sheet resize.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { compositeRaster, createRaster, cropRaster } from '@microwavedev/backpack-game-core/tooling/raster';
import { decodePngBuffer, encodeDeterministicPng, repoRoot } from '../lib/bitmap-image-toolkit.js';
import { resizeChibiCell } from '../lib/chibi-sheet-alpha.js';
import { releaseHeroes } from '../lib/home-field-release.js';

const root = path.join(repoRoot, '.agent/home-field-workspace');
const output = path.join(repoRoot, 'web/src/home-field/road');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
mkdirSync(output, { recursive: true });
for (const id of releaseHeroes) {
  // Corven has an approved full-size export, not a legacy release-*/review.json.
  if (id === 'corven') {
    const bytes = readFileSync(path.join(root, 'corven-graphic-6ac74d02/Corven/field/road/corven.png'));
    if (createHash('sha256').update(bytes).digest('hex') !== '0a7e8d2337a63ece3db36991b63b9fbf3f7c2ddf36033ffb1c3634536867ccf7') {
      throw Error('Unverified road pose for ' + id);
    }
    writeFileSync(path.join(output, id + '.png'), bytes);
    continue;
  }
  const dir = path.join(root, 'release-' + id);
  const review = json(path.join(dir, 'review.json'));
  const evidence = json(path.join(root, 'release-roster', id + '-evidence.json'));
  const row = review.rows.up;
  const pose = row.poses[0];
  const bytes = readFileSync(path.join(dir, row.file));
  if (createHash('sha256').update(bytes).digest('hex') !== evidence.sources.up ||
      row.sha256 !== evidence.sources.up || pose.dy !== 0) {
    throw Error('Unverified road pose for ' + id);
  }
  const cell = createRaster(row.pitch, row.pitch);
  compositeRaster(cell, cropRaster(decodePngBuffer(bytes), pose.rect), { x: pose.x, y: pose.y, mode: 'copy' });
  // Check visible RGBA against the shipped north idle, allowing only the
  // alpha-1 padding cleaned during registration.
  const sheet = decodePngBuffer(readFileSync(path.join(repoRoot, 'web/public/home-field/characters', id, 'spritesheet.png')));
  const shipped = cropRaster(sheet, { x: 0, y: 64, width: 64, height: 64 }).rgba;
  const packed = resizeChibiCell(cell).rgba;
  for (let i = 0; i < packed.length; i++) {
    const alpha = i | 3;
    if (packed[i] !== shipped[i] && Math.max(packed[alpha], shipped[alpha]) > 1) throw Error('Mismatched pose ' + id);
  }
  for (let i = 0; i < cell.rgba.length; i += 4) {
    if (!cell.rgba[i + 3]) cell.rgba.fill(0, i, i + 3);
  }
  writeFileSync(path.join(output, id + '.png'), encodeDeterministicPng(cell));
}
