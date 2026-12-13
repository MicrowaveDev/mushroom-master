import fs from 'node:fs';
import path from 'node:path';
import { readPngHeader, repoRoot } from './bitmap-image-toolkit.js';

const concepts = 'docs/reference/home-field/thalla-young-concepts';
export const thallaConcept = `${concepts}/B.png`;

export function portraitInputs(hero, root = repoRoot) {
  const portrait = path.join(root, 'web/public/portraits', hero, 'default.png');
  const concept = path.join(root, hero === 'thalla' ? thallaConcept : `${concepts}/A.png`);
  if (!fs.existsSync(portrait)) throw new Error(`Missing canonical game portrait: ${portrait}`);
  if (!fs.existsSync(concept)) throw new Error(`Missing required chibi concept: ${concept}`);
  const referenced_image_paths = [portrait, concept];
  const sha256 = referenced_image_paths.map(file => readPngHeader(file).sha256);
  const manifest = fs.readFileSync(path.join(root, concepts, 'SHA256SUMS'), 'utf8');
  if (!manifest.split('\n').includes(`${sha256[1]}  ${path.basename(concept)}`)) {
    throw new Error(`Changed chibi concept: ${concept}`);
  }
  return { referenced_image_paths, sha256 };
}

export function portraitInstructions(hero, inputs = portraitInputs(hero)) {
  return [
    'Use built-in image_gen for local candidates without asking again. Open both with view_image, record both paths, SHA-256, visible identity anchors and actual attachment evidence. Stop if either cannot be viewed or attached. No paid APIs or public writes.',
    `Portrait first and mandatory (SHA-256 ${inputs.sha256[0]}), mandatory second image (SHA-256 ${inputs.sha256[1]}).`,
    `referenced_image_paths = ${JSON.stringify(inputs.referenced_image_paths)}`,
    hero === 'thalla'
      ? 'B is selected. Skip three new concepts. A explains neutral proportions and C expression only. Check the selected still on the field before the 8x4 sheet.'
      : 'Use image two (A) for neutral proportions and drawing style only. Never copy Thalla’s identity, hair, colors, costume or lantern. When unlocked compare three concepts on the field before selection.',
    'Follow docs/home-field-chibi-style-reference.md. Independent review of stills and motion is required. Obtain human approval of the exact sheet before promotion.'
  ];
}
