import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { alphaBounds } from '@microwavedev/backpack-game-core/tooling/image-analysis';
import { readPngRgba } from '@microwavedev/backpack-game-core/tooling/image';

// Independent of the registry so deleting a row cannot shrink the release.
export const releaseHeroes = ['thalla', 'lomie', 'axilin', 'kirt', 'dalamar', 'morra', 'corven'];
const geometry = {
  width: 512, height: 256, frameWidth: 64, frameHeight: 64, cols: 8, rows: 4,
  rowOrder: ['down', 'up', 'left', 'right'],
  framesPerRow: { idle: [0, 1], walk: [2, 3, 4, 5, 6, 7] }
};

function accepted(review) {
  const evidence = ['candidateSha256', 'rawSourceSha256', 'mobileScreenshotSha256', 'desktopScreenshotSha256'];
  return review.verdict === 'approved' && review.accepted === true && review.portraitId === 'default' &&
    review.candidateRoot && evidence.every(key => /^[0-9a-f]{64}$/.test(review[key])) &&
    review.identityCheck === 'pass' && review.stageContractCheck === 'pass' &&
    Object.entries(review).every(([key, value]) => !key.endsWith('Check') || ['pass', 'not_applicable'].includes(value));
}

export function releaseSheets(characters, reviews, root, complete = false) {
  const sheets = [];
  const missing = [];
  if (complete) {
    for (const { id } of characters) {
      if (id !== '_placeholder' && !releaseHeroes.includes(id)) throw new Error('Unexpected field hero ' + id);
    }
  }
  for (const id of releaseHeroes) {
    const rows = characters.filter(row => row.id === id);
    if (rows.length > 1) throw new Error('Duplicate field hero ' + id);
    const hero = rows[0];
    if (hero?.status !== 'approved') {
      missing.push(id);
      continue;
    }
    const matches = reviews.filter(row => row.id === id);
    const review = matches[0];
    const url = '/home-field/characters/' + id + '/spritesheet.png';
    if (matches.length !== 1 || !accepted(review) ||
        hero.publicPath !== url || hero.outputPath !== 'web/public' + url ||
        !isDeepStrictEqual(hero.spritesheet, geometry)) {
      throw new Error('Missing default look approval or invalid field sheet for ' + id);
    }
    const file = path.join(root, hero.outputPath);
    const source = readFileSync(file);
    const hash = createHash('sha256').update(source).digest('hex');
    if (hash !== review.candidateSha256) throw new Error('Field sheet hash mismatch for ' + id);
    const image = readPngRgba(file);
    if (image.width !== geometry.width || image.height !== geometry.height) {
      throw new Error('Invalid field sheet size for ' + id);
    }
    sheets.push({ id, portraitId: review.portraitId, url, hash, source, ...fieldMetrics(image, id) });
  }
  if (complete && missing.length) throw new Error('Missing approved field sheets: ' + missing.join(', '));
  return sheets;
}

// Measure all poses about their fixed centre. Transparent padding in a 64px
// texture should not shrink a 38px character on a narrow phone.
export function fieldMetrics(image, id) {
  const cells = Array.from({ length: 32 }, (_, i) => alphaBounds(image, {
    rect: { x: i % 8 * 64, y: Math.floor(i / 8) * 64, width: 64, height: 64 }, threshold: 32
  }));
  if (cells.some(cell => !cell?.visiblePixels)) throw new Error('Empty field frame for ' + id);
  const visibleWidth = 2 * Math.max(...cells.map((cell, index) => {
    const centre = index % 8 * 64 + 32;
    return Math.max(centre - cell.minX, cell.maxX + 1 - centre);
  }));
  return { visibleWidth, visibleHeight: cells[0].height, footY: cells[0].maxY + 1 };
}
