import fs from 'node:fs';
import path from 'node:path';
import { readPngHeader, repoRoot } from './bitmap-image-toolkit.js';

export const thallaStyleSheet = 'docs/reference/home-field/chibi-thalla-previous-best-2026-06-26-state-sheet.png';

// File checks establish which bytes the worker must inspect. Visual review stays independent.
export function portraitInstructions(hero) {
  const portrait = path.join(repoRoot, 'web/public/portraits', hero, 'default.png');
  if (!fs.existsSync(portrait)) throw new Error(`Missing canonical game portrait: ${portrait}`);
  const { sha256 } = readPngHeader(portrait);
  const lines = [
    `Before generation open with view_image and record path, SHA-256 (${sha256}) and visible identity anchors.`,
    `Required first input to built-in image_gen: referenced_image_paths = ${JSON.stringify([portrait])}`,
    'Stop if the portrait cannot be viewed or attached. Never guess or use text alone.'
  ];
  const sheet = path.join(repoRoot, thallaStyleSheet);
  if (hero === 'thalla' && fs.existsSync(sheet)) {
    lines.push(`Optional ordered referenced_image_paths = ${JSON.stringify([portrait, sheet])}`);
    lines.push('Use image two only for large compact chibi proportions and drawing style. Never copy identity, headwear or defects.');
  }
  return lines;
}
