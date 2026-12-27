#!/usr/bin/env node
// Diagnostic by default. A reviewed handoff must still pass queue preflight.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { alphaBounds } from '@microwavedev/backpack-game-core/tooling/image-analysis';
import { composeFrameGrid, compositeRaster, createRaster, cropRaster } from '@microwavedev/backpack-game-core/tooling/raster';
import { decodePngBuffer, encodeDeterministicPng, repoRoot } from '../lib/bitmap-image-toolkit.js';
import { matchChibiRejection, readThallaQueueItem } from '../lib/chibi-source-gate.js';
import { prepareChibiSheet, resizeChibiCell } from '../lib/chibi-sheet-alpha.js';

const views = ['down', 'up', 'left', 'right'];
const slots = [0, 1, 2, 2, 3, 4, 4, 5];
const hash = data => createHash('sha256').update(data).digest('hex');
const queue = readThallaQueueItem();
const seen = new Set();
const [input, name, mode] = process.argv.slice(2);
if (!input || !/^[a-z0-9][a-z0-9_-]*$/i.test(name || '')) {
  throw Error('Usage: pack-thalla-panels.js <manifest.json> <new-review-name> [--handoff]');
}
// A handoff is a derived source, never an approved asset. Bind it to the
// reviewed grid before discarding any padding noise, and keep the raw inputs.
const handoff = mode === '--handoff';
if (mode && !handoff) throw Error('Unknown packing mode');
const manifest = JSON.parse(fs.readFileSync(input));
const issues = [];
function inside(bounds, x, y, side) {
  return bounds.x + x >= 0 && bounds.y + y >= 0 &&
    bounds.x + x + bounds.width <= side && bounds.y + y + bounds.height <= side;
}
const padding = { source: [0, 0, 0, 0], exported: [] };
const rows = {};
const frames = [];
for (const view of views) {
  const panel = manifest[view];
  if (!panel?.file) throw Error('Missing panel: ' + view);
  const bytes = fs.readFileSync(path.resolve(path.dirname(input), panel.file));
  const sha256 = hash(bytes);
  const { blockedGate, exhaustedRepair } = matchChibiRejection(queue, sha256);
  if (sha256 !== panel.sha256 || blockedGate || exhaustedRepair || seen.has(sha256)) {
    throw Error('Changed, rejected or repeated panel: ' + view);
  }
  seen.add(sha256);
  const image = decodePngBuffer(bytes);
  const { width, height } = image;
  if (width < 192 || height < 128) throw Error('Undersized panel: ' + view);
  const poses = Array.from({ length: 6 }, (_, index) => {
    const col = index % 3, row = Math.floor(index / 3);
    const x = Math.round(col * width / 3), y = Math.round(row * height / 2);
    const rect = { x, y, width: Math.round((col + 1) * width / 3) - x, height: Math.round((row + 1) * height / 2) - y };
    const bounds = alphaBounds(image, { rect, threshold: 126 });
    if (!bounds) throw Error(`Empty pose: ${view} ${index}`);
    const ink = alphaBounds(image, { rect, threshold: 0 });
    if (!handoff && (ink.x === x || ink.y === y || ink.x + ink.width === x + rect.width || ink.y + ink.height === y + rect.height)) {
      issues.push(`${view} ${index}: nontransparent boundary`);
    }
    return { rect, bounds, ink };
  });
  // One scale per direction, fixed from the first idle. Never fit a dip independently.
  const pitch = Math.round(poses[0].bounds.height * 64 / 56);
  if (pitch < 64) throw Error('Insufficient drawing resolution: ' + view);
  const cells = poses.map(({ rect, bounds, ink }, index) => {
    const canvas = createRaster(pitch, pitch);
    const x = Math.round((pitch - bounds.width) / 2) - (bounds.x - rect.x);
    const y = Math.round(pitch * 62 / 64) - (bounds.y - rect.y + bounds.height);
    if (bounds.height >= pitch * 62 / 64 || bounds.width >= pitch) throw Error('Pose exceeds canvas: ' + view);
    if (handoff) {
      // Only padding outside the crop or on a panel separator is disposable.
      // Keep every sample inside the drawing, including its soft outline.
      for (let sy = 0; sy < rect.height; sy++) {
        for (let sx = 0; sx < rect.width; sx++) {
          const outside = sx + x < 0 || sx + x >= pitch || sy + y < 0 || sy + y >= pitch;
          if (!outside && sx && sy && sx < rect.width - 1 && sy < rect.height - 1) continue;
          const alpha = image.rgba[((rect.y + sy) * width + rect.x + sx) * 4 + 3];
          if (alpha > 3) throw Error('Nonempty source padding: ' + view + ' ' + index);
          if (alpha) padding.source[alpha]++;
        }
      }
    } else if (!inside(ink, x - rect.x, y - rect.y, pitch)) issues.push(`${view} ${index}: source alpha outside crop`);
    compositeRaster(canvas, cropRaster(image, rect), { x, y, mode: 'copy' });
    const tile = resizeChibiCell(canvas);
    const visible = alphaBounds(tile, { threshold: 126 });
    if (!visible) throw Error('Invisible pose: ' + view);
    const dy = 62 - visible.y - visible.height;
    const anchored = createRaster(64, 64);
    if (!inside(alphaBounds(tile, { threshold: handoff ? 1 : 0 }), 0, dy, 64)) issues.push(`${view} ${index}: alpha outside anchor`);
    compositeRaster(anchored, tile, { y: dy, mode: 'copy' });
    const box = alphaBounds(anchored, { threshold: 126 });
    const actual = alphaBounds(anchored, { threshold: handoff ? 1 : 0 });
    if (box.y + box.height !== 62 || !inside(actual, -1, -1, 62)) issues.push(`${view} ${index}: anchor or edge`);
    if (actual.x < 8 || actual.x + actual.width > 56) issues.push(`${view} ${index}: exceeds pilot crop`);
    Object.assign(poses[index], { x, y, dy, box });
    return anchored;
  });
  const dip = poses[1].box.y - poses[0].box.y;
  if (dip < 1 || dip > 3) issues.push(`${view}: idle dip ${dip}px`);
  // A palette or hidden-RGB change cannot count as a new silhouette.
  const masks = cells.slice(2).map(tile =>
    hash(tile.rgba.filter((_, i) => i % 4 === 3).map(alpha => Number(alpha >= 127))));
  if (new Set(masks).size < 4) issues.push(view + ': repeated walk silhouette');
  rows[view] = { file: panel.file, sha256, pitch, poses, dip };
  frames.push(...slots.map(index => cells[index]));
}
const sheet = composeFrameGrid(frames, { rows: 4, columns: 8, mode: 'copy' });
prepareChibiSheet(sheet);
if (handoff) {
  const reviewed = hash(encodeDeterministicPng(sheet));
  if (manifest.reviewedSha256 !== reviewed) throw Error('Review hash mismatch: ' + reviewed);
  if (issues.length) throw Error(issues.join(', '));
  for (let pixel = 0; pixel < sheet.width * sheet.height; pixel++) {
    const x = pixel % 64, y = Math.floor(pixel / sheet.width) % 64;
    if (x >= 8 && x < 56 && y > 0 && y < 63) continue;
    const alpha = sheet.rgba[pixel * 4 + 3];
    if (alpha > 1) throw Error('Nonempty frame padding: ' + pixel);
    if (alpha) {
      padding.exported.push(pixel);
      sheet.rgba.fill(0, pixel * 4, pixel * 4 + 4);
    }
  }
  prepareChibiSheet(sheet);
}
const bytes = encodeDeterministicPng(sheet);
const out = path.join(repoRoot, '.agent/home-field-workspace', handoff ? 'supplied' : 'directions', name);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.mkdirSync(out);
fs.writeFileSync(path.join(out, handoff ? 'source.png' : 'review.png'), bytes, { flag: 'wx' });
fs.writeFileSync(path.join(out, handoff ? 'source.json' : 'review.json'), JSON.stringify({
  reviewOnly: !handoff, ...(handoff && { reviewedSha256: manifest.reviewedSha256, padding }), sourceManifest: path.basename(input), slots, rows, issues, sha256: hash(bytes)
}, null, 2) + '\n', { flag: 'wx' });
console.log(out, issues);
console.log('Hold study only: slots 2-3 and 5-6 repeat contacts. Check ground motion and wrap 7-2 before retrying artwork.');
if (issues.length) process.exitCode = 1;
