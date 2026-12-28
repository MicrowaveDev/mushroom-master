import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifactCanvas } from '../lib/artifact-native-alpha.js';
import { artifacts } from '../../server/game-data.js';
import { getBagShape } from '../../shared/bag-shape.js';
import { artifactVisualClassification } from '../../shared/artifact-visual-classification.js';
import { parseMarkdownMatches, parsePositiveLimit, selectPendingWork } from '@microwavedev/backpack-game-core/tooling/work-queue';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '..', '..', '..');
const artifactDir = path.join(repoRoot, 'web', 'public', 'artifacts');
const todoPath = path.join(repoRoot, 'docs', 'artifact-bitmap-todolist.md');
const references = parseMarkdownMatches(
  fs.readFileSync(path.join(repoRoot, 'docs', 'artifact-image-reference.md'), 'utf8'),
  /^\| `([^`]+)` \|[^|]+\|([^|]+)\|([^|]+)\|/gm,
  ([, id, motivation, target]) => [id, { motivation: motivation.trim(), target: target.trim() }]
);
const styleGuidePath = 'docs/artifact-image-style-prompt.md';

export function parseLimit(argv) {
  return parsePositiveLimit(argv);
}

export function parseArtifactDescriptions(markdown) {
  const itemRe = /^- \[[ x]\] `([^`]+)\.png` - `([^`]+)`, ([^.]+)\. (.+)$/gm;
  return parseMarkdownMatches(markdown, itemRe, (match) => [match[2], {
      imageName: `${match[1]}.png`,
      footprint: match[3].trim(),
      description: match[4].trim()
    }]);
}

export function footprintForArtifact(artifact) {
  if (artifact.family === 'bag') {
    const shape = getBagShape(artifact, 0);
    const mask = shape.map((row) => row.map((cell) => (cell ? 'X' : '.')).join(' ')).join('\n');
    const hasMaskGaps = shape.flat().some((cell) => !cell);
    const label = `${shape[0]?.length || artifact.width}x${shape.length}`;
    return hasMaskGaps ? `${label} mask:\n${mask}` : label;
  }
  return `${artifact.width}x${artifact.height}`;
}

export function familyLanguage(family) {
  switch (family) {
    case 'damage':
      return 'amber, orange, red, burnt sienna, dark contour, compact cap/head/guard mass, simple sharp silhouette';
    case 'armor':
      return 'moss green, bark green, muted stone, cream, rounded protective mass, broad layered forms with contours following the material';
    case 'stun':
      return 'yellow-green, pale gold, electric olive, smoky cream, contained glow marks, simple spore beads';
    case 'bag':
      return 'stitched textile, bark, leather, moss cloth, mycelium fiber, clean container silhouette, simple patch/stitch accents';
    default:
      return 'mushroom-fantasy charm language with warm parchment colors';
  }
}

export function shapeRule(artifact) {
  const shape = artifact.family === 'bag' ? getBagShape(artifact, 0) : null;
  const width = shape ? (shape[0]?.length || 1) : (Number(artifact.width) || 1);
  const height = shape ? shape.length : (Number(artifact.height) || 1);
  const hasMaskGaps = Boolean(shape?.flat().some((cell) => !cell));
  if (artifact.family === 'bag' && hasMaskGaps) {
    return 'irregular bag mask: design one continuous container whose main mass follows the occupied cells; mild organic visual overhang across empty mask cells is acceptable, but no straight rectangular cutouts';
  }
  if (width === 1 && height === 1) {
    return '1x1: one centered compact object filling about 72-88% of the cell on both axes; visible silhouette should cover at least 28% of the canvas; no skinny diagonal line or tiny centered prop';
  }
  if (width > height && height === 1) {
    return `${width}x1 horizontal: strictly left-to-right object, filling 82-94% of the canvas width; every cell contains a connected part of the same object; no tall central blob, no strong diagonal`;
  }
  if (height > width && width === 1) {
    return `1x${height} vertical: strictly top-to-bottom object, filling 82-94% of the canvas height and 70-88% of the canvas width; every cell contains a visible continuation of the same object`;
  }
  return `${width}x${height} block: one centered blocky object filling all quadrants evenly, with meaningful content in every occupied cell`;
}

export function promptForArtifact(artifact, spec) {
  const outputPath = `.agent/artifact-image-workspace/raw/${artifact.id}.source.png`;
  const reference = references.get(artifact.id);
  if (!reference) throw new Error(`Missing artifact-image-reference.md row for ${artifact.id}`);
  const size = footprintForArtifact(artifact);
  const { width, height } = artifactCanvas(artifact);
  const scale = 32 / Math.max(width, height);
  const description = spec?.description || `${artifact.name.en} artifact, ${size}.`;
  const imageName = spec?.imageName || `${artifact.id}.png`;
  const visual = artifactVisualClassification(artifact);
  return `### ${artifact.name.en} / ${artifact.name.ru}

- id: \`${artifact.id}\`
- image: \`${imageName}\`
- output: \`${outputPath}\`
- footprint: ${spec?.footprint || size}
- family: ${artifact.family}
- visual class: ${visual.role.label} / ${visual.role.hue}
- shine tier: ${visual.shine.label} (${visual.shine.id})
- description: ${description}

\`\`\`text
Use the imagegen skill to create a production game artifact bitmap.
Use ${styleGuidePath} for style and web/public/artifacts/spore_needle.png for contour and readability. Follow docs/design-requirements.md and docs/artifact-image-reference.md for lore and identity. Generate a candidate with transparent_background: true.

Asset: ${artifact.name.en} / ${artifact.name.ru} (${artifact.id})
World: Mycelium, a living fungal civilization around YGG-MYCEL. Show function through organic materials, growth, decay and reuse.
Lore: ${artifact.loreSource || 'Mycelium'} — ${artifact.description?.en || reference.motivation}
Purpose: ${reference.motivation}
Visual target: ${reference.target}
Footprint: ${size}
Shape rule: ${shapeRule(artifact)}

Style: readable fantasy inventory object for tiny UI cells. Use broad cel shading to separate overlapping parts. Use a thick dark brown/black contour, 2-4 main colors, broad color blocks, sparse dark internal lines, and restrained pale highlights. Show how the material works through the silhouette, such as a taut loop or a bending layer. Follow the growth of bark with flowing curves. Keep any chip or exposed cut local to the edge. Avoid low-poly facets on organic forms. Avoid molded plastic gloss and fine surface noise. Family visual language: ${familyLanguage(artifact.family)}.

Visual classification: ${visual.prompt} The class color must be obvious at a glance, while the shine tier communicates coolness/specialness. Keep shine inside the object silhouette; do not use loose particles or a baked cast shadow.

Composition: one complete connected placement image across the whole footprint, rendered once above the inventory grid cells like Backpack Battles. Multi-cell artifacts must fill 82-94% of the main axis and each occupied cell must contain a meaningful continuation of the same object. For 1x1 artifacts, fill 72-88% of both axes and keep visible silhouette coverage above 28% of the canvas. Do not draw separate repeated icons per cell, do not leave a mostly empty cell, and do not make skinny diagonal-stick props floating in empty space.

Functional check: show how parts connect. For vessels, trace fluid through an open inlet into the receiver. For fasteners, show both anchors and the catch at thumbnail size. Show which lip overlaps, how it releases and which edges would separate. Reject impossible contact and occlusion. Preserve the defining gap or material cue at ${Math.round(width * scale)}×${Math.round(height * scale)} px before padding in a 32 px box for the whole item.

Small icon requirement: recognizable at 32/38/48/64px in the shop, backpack, arena and battle chronicle on light and dark backgrounds. Clear outside contour first, internal decoration second. No generic RPG item icon style, no glossy loot-icon rendering, no shiny gold bevels, no photorealism, no airbrushed material, no realistic bark/soil/stone/leather texture, no grit, no scratchy edge noise, no dense bubbles, no fine cracks or fibers, no noisy halo, no construction lines, no paper texture.

Background: native alpha, RGBA PNG with fully transparent margins and open gaps. Keep the entire outline clear of every edge. No matte, checkerboard, shadows, gradients, texture, floor plane, frames, grid lines, cell borders, text, letters, watermark or outer glow.

For irregular bag masks, the shape mask is a placement rule, not a clipping stencil. Keep the object visually continuous and organic; do not carve rectangular transparent holes into the art. Empty mask cells may stay transparent when the generated silhouette naturally leaves them empty, but small curved overhang is preferred over broken cutouts.
\`\`\``;
}

export function artifactTodoDescriptions() {
  return parseArtifactDescriptions(fs.readFileSync(todoPath, 'utf8'));
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) return console.log('npm run game:artifacts:next -- [--limit=N | --ids=id,id,...]');
  const explicit = args.find(arg => arg.startsWith('--ids='));
  if (args.some(arg => !/^--(ids=|limit=[1-9]\d*$)/.test(arg)) || args.length > 1) {
    throw new Error('Use --limit=N or --ids=id,id,...');
  }
  const catalog = artifacts.filter(artifact => !artifact.isCharacter);
  const limit = parseLimit(args);
  const descriptions = artifactTodoDescriptions();

  const selected = explicit ? explicit.slice(6).split(',').map(id => {
    const item = catalog.find(artifact => artifact.id === id);
    if (!item) throw new Error(`Unknown artifact id: ${id}`);
    return item;
  }) : selectPendingWork(catalog, {
    isPending: artifact => !fs.existsSync(path.join(artifactDir, `${artifact.id}.png`)), limit
  });
  if (new Set(selected).size !== selected.length) throw new Error('Duplicate artifact id');

  if (!selected.length) {
    console.log('All artifact production PNGs exist in web/public/artifacts/.');
    process.exit(0);
  }

  console.log(`# Next ${selected.length} Artifact Images To Generate\n`);
  console.log(`Source list: docs/artifact-bitmap-todolist.md`);
  console.log(`Style guide: ${styleGuidePath}`);
  if (!explicit) console.log(`Skip rule: an artifact is skipped once web/public/artifacts/{artifact_id}.png exists.\n`);
  console.log(selected.map((artifact) => promptForArtifact(artifact, descriptions.get(artifact.id))).join('\n\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
