import fs from 'node:fs';
import path from 'node:path';
import { readPngHeader, repoRoot } from './bitmap-image-toolkit.js';

const concepts = 'docs/reference/home-field/thalla-young-concepts';
export const thallaConcept = `${concepts}/B.png`;

export function portraitInputs(hero, root = repoRoot) {
  const portrait = path.join(root, 'web/public/portraits', hero, 'default.png');
  const concept = path.join(root, hero === 'corven' ? 'docs/reference/home-field/corven/graphic.png' :
    hero === 'thalla' ? thallaConcept : `${concepts}/A.png`);
  if (!fs.existsSync(portrait)) throw new Error(`Missing canonical game portrait: ${portrait}`);
  if (!fs.existsSync(concept)) throw new Error(`Missing required chibi concept: ${concept}`);
  const referenced_image_paths = [portrait, concept];
  const sha256 = referenced_image_paths.map(file => readPngHeader(file).sha256);
  const manifest = fs.readFileSync(path.join(path.dirname(concept), 'SHA256SUMS'), 'utf8');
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
      ? 'B is selected. Skip three new concepts. B governs Thalla’s drawing and proportions. A is for other heroes. C guides expression only. Check the selected still on the field before the 8x4 sheet.'
      : hero === 'corven'
      ? 'Use the selected graphic variant В for Corven. Keep the approved sheets intact.'
      : 'Use image two (A) for neutral proportions and drawing style only. Never copy Thalla’s identity, hair, colors, costume or lantern. When unlocked compare three concepts on the field before selection.',
    'Artist and independent reviewer open docs/character-motion.html locally. Follow docs/character-motion.md#visual-reference and share the same frame link (source, facing, cycle and step). Keep the viewer out of the image attachments.',
    'Follow docs/home-field-chibi-style-reference.md. Independent review of stills and motion is required. Obtain human approval of the exact sheet before promotion.'
  ];
}

// Both the planning brief and the queue must use the same hero, including
// corrections to details that are ambiguous in the canonical portrait.
export function chibiIdentity(hero, root = repoRoot) {
  if (!/^[a-z][a-z0-9_-]*$/.test(hero)) throw new Error(`Invalid hero ID: ${hero}`);
  const file = path.join(root, 'app/shared/character-styles', hero + '.json');
  const profile = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (profile.id !== hero || [profile.identity, profile.chibi].some(text => typeof text !== 'string' || !text.trim())) {
    throw new Error(`Expected style for ${hero} with identity and chibi details in ${file}`);
  }
  return [
    'Design references (do not render text): docs/design-requirements.md §§10-E, 11, docs/home-field-chibi-style-reference.md#silhouette-review, docs/character-motion.md#field and docs/character-motion.html.',
    `Hero reference: app/shared/character-styles/${hero}.json.`,
    profile.identity.trim(), profile.chibi.trim()
  ].join(' ');
}
