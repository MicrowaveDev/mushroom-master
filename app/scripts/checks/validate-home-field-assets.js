#!/usr/bin/env node
/**
 * CLI wrapper around app/shared/home-field/home-field-validator.js.
 *
 * Run:
 *   npm run game:home-field:validate
 *   npm run game:home-field:validate -- --preview-thalla[=path/to/copy.png]
 *   npm run game:home-field:validate -- --check-files
 *   npm run game:home-field:validate -- --check-connectors
 *   npm run game:home-field:validate -- --check-review
 *   npm run game:home-field:validate -- --check-alpha-halo
 *   npm run game:home-field:validate -- --check-readability
 *   npm run game:home-field:validate -- --check-runtime-readiness
 *   npm run game:home-field:validate -- --check-edge-profiles
 *   npm run game:home-field:validate -- --check-family-cohesion
 *   npm run game:home-field:validate -- --check-chibi-animation
 *   npm run game:home-field:validate -- --check-chibi-quality
 *   npm run game:home-field:validate -- --production
 *   npm run game:home-field:validate -- --release
 *   npm run game:home-field:validate -- --production --closed-pilot
 *   npm run game:home-field:validate -- --production --full-registry-production
 *
 * Default behavior validates schema only (does not require any PNGs to exist yet),
 * so Phase 0 can land before imagegen runs. Pass --check-files to also assert that
 * each asset's outputPath exists with the expected dimensions. Pass --check-connectors
 * to assert that neighboring tile-layer edge connector tokens match.
 */

import { previewThalla } from '../lib/home-field-preview-atlas.js';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseSheets } from '../lib/home-field-release.js';
import { validateAll, validateTileConnectors } from '../../shared/home-field/home-field-validator.js';
import { buildHomeFieldStatus, formatHomeFieldStatus } from '../../shared/home-field/home-field-status.js';
import { alphaStats, readPngHeader, readPngRgba } from '../lib/bitmap-image-toolkit.js';
import {
  alphaBounds as coreAlphaBounds,
  averageEdgeRgb as coreAverageEdgeRgb,
  averageRegionRgb,
  clusterFramesByDifference,
  connectedComponents,
  frameHash as coreFrameHash,
  luminance,
  rgbDistance
} from '@microwavedev/backpack-game-core/tooling/image-analysis';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '..', '..', '..');
const sharedDir = path.join(repoRoot, 'app', 'shared', 'home-field');
const ASSETS_PATH = process.env.HOME_FIELD_ASSETS_PATH
  ? path.resolve(process.env.HOME_FIELD_ASSETS_PATH)
  : path.join(sharedDir, 'home-field-assets.json');
const MAP_PATH = process.env.HOME_FIELD_MAP_PATH
  ? path.resolve(process.env.HOME_FIELD_MAP_PATH)
  : path.join(sharedDir, 'home-field-map.json');
const REVIEW_PATH = path.join(repoRoot, 'docs', 'home-field-asset-review.json');
const QUEUE_PATH = path.join(sharedDir, 'home-field-generation-queue.json');
const ASSET_ROOT = process.env.HOME_FIELD_ASSET_ROOT
  ? path.resolve(repoRoot, process.env.HOME_FIELD_ASSET_ROOT)
  : repoRoot;
const REVIEW_VERDICTS = new Set(['pending', 'needs_review', 'needs_regen', 'rejected', 'approved', 'placeholder']);
const REVIEW_CHECKS = [
  'repeatCheck',
  'connectorCheck',
  'cleanPreviewCheck',
  'sceneFitCheck',
  'familyCohesionCheck',
  'styleCohesionCheck',
  'alphaCheck',
  'scaleCheck'
];
const REVIEW_CHECK_VALUES = new Set(['pass', 'fail', 'pending', 'placeholder', 'not_applicable']);
const DEFAULT_ALPHA_HALO_THRESHOLD = 0;

// Apply the exception only to the closed build, never to the general registry.
const pilot = process.argv.includes('--closed-pilot') && loadJson(path.join(repoRoot, 'docs/home-field-closed-pilot.json'));
function assetFile(outputPath) {
  if (!pilot) return path.join(ASSET_ROOT, outputPath);
  return path.join(process.env.HOME_FIELD_PILOT_DIR || path.join(repoRoot, 'tmp/closed-pilot/dist'),
    path.relative('web/public', outputPath));
}

function applyPilot(assetsDoc) {
  const hero = assetsDoc.characters.find(c => c.id === 'thalla');
  if (!hero || pilot.scope !== 'closed-pilot' || pilot.hero !== hero.id || pilot.status !== 'approved' ||
      pilot.review.id !== hero.id || pilot.review.candidateSha256 !==
      '4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5') {
    throw new Error('Missing closed pilot approval');
  }
  hero.status = pilot.status;
  const atlas = loadJson(assetFile('web/public/home-field/atlases/main.json'));
  const texture = atlas.textures[0];
  if (atlas.textures.length !== 1 || path.posix.join('/home-field/atlases', texture.image) !== hero.publicPath ||
      hero.outputPath !== 'web/public' + hero.publicPath || texture.frames.length !== 32 ||
      texture.frames.some(({ filename, frame, rotated, trimmed }, i) =>
        filename !== i || rotated || trimmed || frame.x !== i % 8 * 64 + 8 ||
        frame.y !== Math.floor(i / 8) * 64 || frame.w !== 48 || frame.h !== 64)) {
    throw new Error('Invalid closed pilot Thalla MultiAtlas');
  }
  const hash = createHash('sha256').update(fs.readFileSync(assetFile(hero.outputPath))).digest('hex');
  if (hash !== pilot.review.candidateSha256) throw new Error('Closed pilot sheet hash mismatch');
}

function loadJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function hasFlag(argv, name) {
  return argv.includes(`--${name}`);
}

function parseIds(argv) {
  const arg = argv.find((item) => item.startsWith('--ids='));
  if (!arg) return null;
  return new Set(arg.slice('--ids='.length).split(',').map((id) => id.trim()).filter(Boolean));
}

function activeProductionIds(assetsDoc, mapDoc) {
  const ids = new Set();
  for (const layer of mapDoc.layers || []) {
    const items = layer.type === 'tileLayer'
      ? layer.tiles || []
      : layer.type === 'objectLayer'
        ? layer.objects || []
        : layer.type === 'effectLayer'
          ? layer.effects || []
          : [];
    for (const item of items) {
      if (item.assetId) ids.add(item.assetId);
    }
  }
  for (const character of assetsDoc.characters || []) {
    if (character.status === 'approved' && !character.id.startsWith('_') && (!pilot || character.id === pilot.hero)) {
      ids.add(character.id);
    }
  }
  return ids;
}

function scopedEntries(entries, ids) {
  return ids ? entries.filter((entry) => ids.has(entry.id)) : entries;
}

function checkFiles(assetsDoc, errors, { ids = null } = {}) {
  const allEntries = scopedEntries([
    ...assetsDoc.assets,
    ...(assetsDoc.characters || []).map((c) => ({
      id: c.id,
      outputPath: c.outputPath,
      width: c.spritesheet.width,
      height: c.spritesheet.height,
      isCharacter: true
    }))
  ], ids);
  for (const a of allEntries) {
    const abs = assetFile(a.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'files', code: 'missing', message: `asset "${a.id}" output missing: ${a.outputPath}` });
      continue;
    }
    try {
      const header = readPngHeader(abs);
      if (header.width !== a.width || header.height !== a.height) {
        errors.push({
          scope: 'files',
          code: 'dimensions',
          message: `asset "${a.id}" dimensions mismatch: file ${header.width}x${header.height}, expected ${a.width}x${a.height}`
        });
      }
    } catch (err) {
      errors.push({ scope: 'files', code: 'png_header', message: `asset "${a.id}" cannot read PNG header: ${err.message}` });
    }
  }
}

function isVisibleChromaFringe(r, g, b, a) {
  if (a <= 16) return false;
  const magentaKey = r > 180 && b > 140 && g < 100;
  const saturatedPink = r > 150 && b > 110 && r - g > 80 && b - g > 55;
  return magentaKey || saturatedPink;
}

// Violet pigments inside a sprite can match the broad pink heuristic.
// Keep the exact key test and any sample on or next to a translucent edge.
function interiorPigment(image, offset, sheet) {
  const { rgba, width } = image;
  if (!sheet || (rgba[offset] >= 224 && rgba[offset + 1] < 32 && rgba[offset + 2] >= 224)) return false;
  const x = (offset / 4 % width) % sheet.frameWidth;
  const y = Math.floor(offset / 4 / width) % sheet.frameHeight;
  if (!x || !y || x === sheet.frameWidth - 1 || y === sheet.frameHeight - 1) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (rgba[offset + 4 * (dy * width + dx) + 3] < 240) return false;
    }
  }
  return true;
}

function checkAlphaHalo(assetsDoc, errors, { ids = null, threshold = DEFAULT_ALPHA_HALO_THRESHOLD } = {}) {
  for (const asset of scopedEntries(allEntries(assetsDoc), ids)) {
    if (asset.type === 'terrain') continue;
    const abs = assetFile(asset.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'alpha_halo', code: 'missing', message: `asset "${asset.id}" output missing: ${asset.outputPath}` });
      continue;
    }
    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'alpha_halo', code: 'png_read', message: `asset "${asset.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }

    let fringePixels = 0;
    for (let offset = 0; offset < image.rgba.length; offset += 4) {
      if (isVisibleChromaFringe(
        image.rgba[offset + 0],
        image.rgba[offset + 1],
        image.rgba[offset + 2],
        image.rgba[offset + 3]
      ) && !interiorPigment(image, offset, asset.spritesheet)) {
        fringePixels += 1;
      }
    }

    if (fringePixels > threshold) {
      errors.push({
        scope: 'alpha_halo',
        code: 'visible_chroma_fringe',
        message: `asset "${asset.id}" has ${fringePixels} visible magenta/pink fringe pixel${fringePixels === 1 ? '' : 's'} after alpha processing; rerun chroma-key cleanup or regenerate with cleaner transparency`
      });
    }
  }
}

function checkObjectReadabilityBounds(assetsDoc, errors, { ids = null } = {}) {
  for (const asset of scopedEntries(allEntries(assetsDoc), ids)) {
    const rule = asset.readability;
    if (!rule || asset.type === 'terrain') continue;
    const abs = assetFile(asset.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'readability', code: 'missing', message: `asset "${asset.id}" output missing: ${asset.outputPath}` });
      continue;
    }

    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'readability', code: 'png_read', message: `asset "${asset.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }

    const stats = alphaStats(image, { x: 0, y: 0, width: image.width, height: image.height });
    if (rule.minBboxWidth && stats.bboxWidth < rule.minBboxWidth) {
      errors.push({
        scope: 'readability',
        code: 'bbox_too_narrow',
        message: `asset "${asset.id}" visible bbox width ${stats.bboxWidth}px is below readability.minBboxWidth ${rule.minBboxWidth}px; regenerate larger or crop/fit the object inside the canvas`
      });
    }
    if (rule.minBboxHeight && stats.bboxHeight < rule.minBboxHeight) {
      errors.push({
        scope: 'readability',
        code: 'bbox_too_short',
        message: `asset "${asset.id}" visible bbox height ${stats.bboxHeight}px is below readability.minBboxHeight ${rule.minBboxHeight}px; regenerate larger or crop/fit the object inside the canvas`
      });
    }
  }
}

function checkRuntimeReadiness(assetsDoc, errors, {
  ids = null,
  minEdgePadding = 2,
  maxBottomAnchorGapRatio = 0.35
} = {}) {
  for (const asset of scopedEntries(allEntries(assetsDoc), ids)) {
    if (asset.type === 'terrain') continue;
    if (asset.status === 'missing') continue;
    const abs = assetFile(asset.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'runtime_readiness', code: 'missing', message: `asset "${asset.id}" output missing: ${asset.outputPath}` });
      continue;
    }

    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'runtime_readiness', code: 'png_read', message: `asset "${asset.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }

    const stats = alphaStats(image, { x: 0, y: 0, width: image.width, height: image.height });
    if (stats.bboxWidth === 0 || stats.bboxHeight === 0) {
      errors.push({
        scope: 'runtime_readiness',
        code: 'empty_alpha',
        message: `asset "${asset.id}" has no visible alpha; runtime asset cannot be placed or reviewed`
      });
      continue;
    }

    const minMargin = Math.min(stats.marginLeft, stats.marginRight, stats.marginTop, stats.marginBottom);
    if (minMargin < minEdgePadding) {
      errors.push({
        scope: 'runtime_readiness',
        code: 'unsafe_edge_padding',
        message: `asset "${asset.id}" visible alpha margin is too small for runtime filtering: left=${stats.marginLeft}px right=${stats.marginRight}px top=${stats.marginTop}px bottom=${stats.marginBottom}px, required >= ${minEdgePadding}px; regenerate or refit from an unclipped source`
      });
    }

    if (['prop', 'exit', 'character'].includes(asset.type) && asset.anchor?.y != null) {
      const anchorY = Math.round(asset.anchor.y * image.height);
      const bottomGap = anchorY - stats.maxY;
      const maxBottomGap = Math.max(12, Math.round(image.height * maxBottomAnchorGapRatio));
      if (bottomGap < -minEdgePadding) {
        errors.push({
          scope: 'runtime_readiness',
          code: 'anchor_below_visible_asset',
          message: `asset "${asset.id}" visible alpha extends ${Math.abs(bottomGap)}px below its y=${asset.anchor.y} anchor; refit so the feet/base sit on the declared bottom anchor`
        });
      } else if (bottomGap > maxBottomGap) {
        errors.push({
          scope: 'runtime_readiness',
          code: 'floating_anchor_gap',
          message: `asset "${asset.id}" visible bottom is ${bottomGap}px above its y=${asset.anchor.y} anchor, max ${maxBottomGap}px; likely floats or has excessive bottom padding for in-game placement`
        });
      }
    }
  }
}

function frameHash(image, frameWidth, frameHeight, row, col) {
  return coreFrameHash(image, {
    x: col * frameWidth,
    y: row * frameHeight,
    width: frameWidth,
    height: frameHeight
  });
}

function meaningfullyUniqueFrameCount(image, frameWidth, frameHeight, frames, minDifferentPixels = 28) {
  return clusterFramesByDifference(
    image,
    frames.map((frame) => ({
      x: frame.col * frameWidth,
      y: frame.row * frameHeight,
      width: frameWidth,
      height: frameHeight
    })),
    {
      minimumDifferentPixels: minDifferentPixels,
      alphaThreshold: 24,
      colorThreshold: 48,
      visibleAlphaThreshold: 32
    }
  ).distinctCount;
}

function frameStats(image, frameWidth, frameHeight, row, col) {
  let minLum = Infinity;
  let maxLum = -Infinity;
  let visiblePixels = 0;
  let silhouetteEdgePixels = 0;
  let darkSilhouetteEdgePixels = 0;
  const bounds = frameAlphaBounds(image, frameWidth, frameHeight, row, col);
  const alphaAt = (x, y) => {
    if (x < 0 || y < 0 || x >= frameWidth || y >= frameHeight) return 0;
    const offset = ((row * frameHeight + y) * image.width + (col * frameWidth + x)) * 4;
    return image.rgba[offset + 3];
  };

  for (let y = 0; y < frameHeight; y += 1) {
    for (let x = 0; x < frameWidth; x += 1) {
      const offset = ((row * frameHeight + y) * image.width + (col * frameWidth + x)) * 4;
      const a = image.rgba[offset + 3];
      if (a <= 32) continue;
      visiblePixels += 1;
      const lum = luminance([image.rgba[offset + 0], image.rgba[offset + 1], image.rgba[offset + 2]]);
      minLum = Math.min(minLum, lum);
      maxLum = Math.max(maxLum, lum);
      const touchesTransparent = (
        alphaAt(x - 1, y) <= 32 ||
        alphaAt(x + 1, y) <= 32 ||
        alphaAt(x, y - 1) <= 32 ||
        alphaAt(x, y + 1) <= 32
      );
      if (touchesTransparent) {
        silhouetteEdgePixels += 1;
        if (lum <= 120) darkSilhouetteEdgePixels += 1;
      }
    }
  }

  return {
    visiblePixels,
    bboxWidth: bounds.width,
    bboxHeight: bounds.height,
    valueRange: Number.isFinite(minLum) ? maxLum - minLum : 0,
    darkEdgeRatio: silhouetteEdgePixels > 0 ? darkSilhouetteEdgePixels / silhouetteEdgePixels : 0
  };
}

function frameAlphaBounds(image, frameWidth, frameHeight, row, col) {
  const originX = col * frameWidth;
  const originY = row * frameHeight;
  const bounds = coreAlphaBounds(image, {
    rect: { x: originX, y: originY, width: frameWidth, height: frameHeight },
    threshold: 32
  });
  if (!bounds) {
    return { visiblePixels: 0, width: 0, height: 0, centerY: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  return {
    visiblePixels: bounds.visiblePixels,
    width: bounds.width,
    height: bounds.height,
    centerY: bounds.centerY - originY,
    minX: bounds.minX - originX,
    maxX: bounds.maxX - originX,
    minY: bounds.minY - originY,
    maxY: bounds.maxY - originY
  };
}

function frameVisibleComponents(image, frameWidth, frameHeight, row, col) {
  const originX = col * frameWidth;
  const originY = row * frameHeight;
  return connectedComponents(image, {
    rect: { x: originX, y: originY, width: frameWidth, height: frameHeight },
    threshold: 32
  }).map((component) => ({
    pixels: component.pixels,
    minX: component.minX - originX,
    maxX: component.maxX - originX,
    minY: component.minY - originY,
    maxY: component.maxY - originY,
    width: component.width,
    height: component.height,
    touchesFrameEdge: component.touchesRectEdge
  }));
}

function detachedFrameMarkComponents(image, frameWidth, frameHeight, row, col) {
  const components = frameVisibleComponents(image, frameWidth, frameHeight, row, col);
  if (components.length <= 1) return [];
  const marks = components.slice(1).filter((component) => (
    !component.touchesFrameEdge &&
    component.pixels <= 48 &&
    component.width <= 16 &&
    component.height <= 16
  ));
  const detachedPixels = marks.reduce((sum, component) => sum + component.pixels, 0);
  if (detachedPixels >= 3 || marks.some((component) => component.pixels >= 6)) {
    return marks;
  }
  return [];
}

function checkChibiQuality(assetsDoc, errors, {
  ids = null,
  minValueRange = 42,
  minDarkEdgeRatio = 0.26,
  minFrameBboxWidth = 22,
  minFrameBboxHeight = 28,
  minAverageVisiblePixels = 520,
  minUniqueDirectionRows = 3
} = {}) {
  for (const character of scopedEntries(assetsDoc.characters || [], ids)) {
    if (!character.spritesheet) continue;
    if (character.status === 'missing') continue;
    const s = character.spritesheet;
    const abs = assetFile(character.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'chibi_quality', code: 'missing', message: `character "${character.id}" output missing: ${character.outputPath}` });
      continue;
    }
    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'chibi_quality', code: 'png_read', message: `character "${character.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }

    const cols = [...(s.framesPerRow?.idle || []), ...(s.framesPerRow?.walk || [])];
    const stats = [];
    for (let row = 0; row < (s.rowOrder || []).length; row += 1) {
      const facing = s.rowOrder[row] || `row ${row}`;
      for (const col of cols) {
        stats.push(frameStats(image, s.frameWidth, s.frameHeight, row, col));
        const detachedMarks = detachedFrameMarkComponents(image, s.frameWidth, s.frameHeight, row, col);
        if (detachedMarks.length > 0) {
          const pixels = detachedMarks.reduce((sum, component) => sum + component.pixels, 0);
          errors.push({
            scope: 'chibi_quality',
            code: 'detached_non_character_marks',
            message: `character "${character.id}" ${facing} frame ${col} contains ${pixels} detached non-character mark pixel${pixels === 1 ? '' : 's'} outside the main sprite body; chibi frames must be character-only with no motion/action lines, squiggle marks, speed lines, text, or stray specks`
          });
        }
      }
    }
    if (stats.length === 0) continue;
    const avgValueRange = stats.reduce((sum, item) => sum + item.valueRange, 0) / stats.length;
    const avgDarkEdgeRatio = stats.reduce((sum, item) => sum + item.darkEdgeRatio, 0) / stats.length;
    const avgVisiblePixels = stats.reduce((sum, item) => sum + item.visiblePixels, 0) / stats.length;
    const minBboxWidth = Math.min(...stats.map((item) => item.bboxWidth));
    const minBboxHeight = Math.min(...stats.map((item) => item.bboxHeight));
    if (avgValueRange < minValueRange) {
      errors.push({
        scope: 'chibi_quality',
        code: 'low_value_range',
        message: `character "${character.id}" average visible value range ${avgValueRange.toFixed(1)} < ${minValueRange}; chibi likely reads soft/flat next to approved props and needs stronger face/cap/robe contrast`
      });
    }
    if (avgDarkEdgeRatio < minDarkEdgeRatio) {
      errors.push({
        scope: 'chibi_quality',
        code: 'weak_dark_outline',
        message: `character "${character.id}" dark silhouette-edge ratio ${avgDarkEdgeRatio.toFixed(2)} < ${minDarkEdgeRatio}; chibi needs a thicker warm dark outline to match approved Home Field props`
      });
    }
    if (avgVisiblePixels < minAverageVisiblePixels || minBboxWidth < minFrameBboxWidth || minBboxHeight < minFrameBboxHeight) {
      errors.push({
        scope: 'chibi_quality',
        code: 'chibi_footprint_too_small',
        message: `character "${character.id}" visible footprint is too small for scene-scale review: average visible pixels ${avgVisiblePixels.toFixed(0)} < ${minAverageVisiblePixels} or minimum bbox ${minBboxWidth}x${minBboxHeight}px below ${minFrameBboxWidth}x${minFrameBboxHeight}px; regenerate larger, chunkier chibi frames`
      });
    }

    const baseIdleCol = s.framesPerRow?.idle?.[0];
    if (baseIdleCol != null && (s.rowOrder || []).length > 1) {
      const uniqueDirectionRows = meaningfullyUniqueFrameCount(
        image,
        s.frameWidth,
        s.frameHeight,
        (s.rowOrder || []).map((_, row) => ({ row, col: baseIdleCol })),
        48
      );
      if (uniqueDirectionRows < Math.min(minUniqueDirectionRows, (s.rowOrder || []).length)) {
        errors.push({
          scope: 'chibi_quality',
          code: 'direction_rows_too_similar',
          message: `character "${character.id}" has only ${uniqueDirectionRows} meaningfully different base direction row${uniqueDirectionRows === 1 ? '' : 's'}; down/up/side views must not be the same tiny sprite repeated`
        });
      }
    }
  }
}

function checkChibiIdleAnimation(assetsDoc, errors, {
  ids = null,
  minUniqueIdleFrames = 2,
  minMeaningfulIdleDeltaPixels = 18,
  maxIdleHeightLoss = 4,
  maxIdleCenterShift = 3,
  maxIdleTopDrop = 4
} = {}) {
  for (const character of scopedEntries(assetsDoc.characters || [], ids)) {
    if (!character.spritesheet) continue;
    if (character.status === 'missing') continue;
    const s = character.spritesheet;
    const idleCols = s.framesPerRow?.idle || [];
    if (idleCols.length < 2) continue;
    const abs = assetFile(character.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'chibi_animation', code: 'missing', message: `character "${character.id}" output missing: ${character.outputPath}` });
      continue;
    }
    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'chibi_animation', code: 'png_read', message: `character "${character.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }
    for (let row = 0; row < (s.rowOrder || []).length; row += 1) {
      const facing = s.rowOrder[row];
      const unique = meaningfullyUniqueFrameCount(
        image,
        s.frameWidth,
        s.frameHeight,
        idleCols.map((col) => ({ row, col })),
        minMeaningfulIdleDeltaPixels
      );
      if (unique < Math.min(minUniqueIdleFrames, idleCols.length)) {
        errors.push({
          scope: 'chibi_animation',
          code: 'idle_frames_too_static',
          message: `character "${character.id}" ${facing} idle row has ${unique} meaningfully unique idle frame${unique === 1 ? '' : 's'} across ${idleCols.length} columns; Stage 1 requires a subtle two-frame idle, normal then little 1-3px bob/squish`
        });
      }
      const normalBounds = frameAlphaBounds(image, s.frameWidth, s.frameHeight, row, idleCols[0]);
      const squatBounds = frameAlphaBounds(image, s.frameWidth, s.frameHeight, row, idleCols[1]);
      if (normalBounds.visiblePixels > 0 && squatBounds.visiblePixels > 0) {
        const heightLoss = normalBounds.height - squatBounds.height;
        const centerShift = squatBounds.centerY - normalBounds.centerY;
        const topDrop = squatBounds.minY - normalBounds.minY;
        if (
          heightLoss > maxIdleHeightLoss ||
          Math.abs(centerShift) > maxIdleCenterShift ||
          topDrop > maxIdleTopDrop
        ) {
          errors.push({
            scope: 'chibi_animation',
            code: 'idle_squat_too_deep',
            message: `character "${character.id}" ${facing} idle frame 1 squats too deeply: height loss ${heightLoss}px, center shift ${centerShift.toFixed(1)}px, top drop ${topDrop}px. Idle should be a little 1-3px bob/squish, not a crouch or seated pose`
          });
        }
      }
    }
  }
}

function checkChibiWalkAnimation(assetsDoc, errors, {
  ids = null,
  minUniqueWalkFrames = 3,
  minMeaningfulWalkDeltaPixels = 30
} = {}) {
  for (const character of scopedEntries(assetsDoc.characters || [], ids)) {
    if (!character.spritesheet) continue;
    if (character.status === 'missing') continue;
    const s = character.spritesheet;
    const walkCols = s.framesPerRow?.walk || [];
    if (walkCols.length === 0) continue;
    const abs = assetFile(character.outputPath);
    if (!fs.existsSync(abs)) {
      errors.push({ scope: 'chibi_animation', code: 'missing', message: `character "${character.id}" output missing: ${character.outputPath}` });
      continue;
    }
    let image;
    try {
      image = readPngRgba(abs);
    } catch (err) {
      errors.push({ scope: 'chibi_animation', code: 'png_read', message: `character "${character.id}" cannot read PNG pixels: ${err.message}` });
      continue;
    }
    for (let row = 0; row < (s.rowOrder || []).length; row += 1) {
      const facing = s.rowOrder[row];
      const unique = meaningfullyUniqueFrameCount(
        image,
        s.frameWidth,
        s.frameHeight,
        walkCols.map((col) => ({ row, col })),
        minMeaningfulWalkDeltaPixels
      );
      if (unique < Math.min(minUniqueWalkFrames, walkCols.length)) {
        errors.push({
          scope: 'chibi_animation',
          code: 'walk_frames_too_static',
          message: `character "${character.id}" ${facing} walk row has ${unique} meaningfully unique walk frame${unique === 1 ? '' : 's'} across ${walkCols.length} columns; Stage 1 requires at least ${minUniqueWalkFrames} unique walk frames per direction`
        });
      }
    }
  }
}

function terrainLayer(mapDoc) {
  return (mapDoc.layers || []).find((layer) => layer.type === 'tileLayer' && layer.id === 'terrain');
}

function averageEdgeRgb(image, side, band = null, thickness = 6) {
  const sideNames = { n: 'top', e: 'right', s: 'bottom', w: 'left' };
  return coreAverageEdgeRgb(image, sideNames[side], { band, thickness });
}

function averageRgb(image, region = null) {
  return averageRegionRgb(image, region || undefined);
}

function checkTerrainFamilyCohesion(assetsDoc, errors, { ids = null } = {}) {
  if (!ids) return;
  const terrain = (assetsDoc.assets || []).filter((asset) => asset.type === 'terrain' && ids.has(asset.id));
  if (terrain.length < 2) return;
  const imageCache = new Map();
  const imageFor = (asset) => {
    if (imageCache.has(asset.id)) return imageCache.get(asset.id);
    const abs = assetFile(asset.outputPath);
    if (!fs.existsSync(abs)) return null;
    const image = readPngRgba(abs);
    imageCache.set(asset.id, image);
    return image;
  };

  const grassEdgeSamples = [];
  const pathBandSamples = [];
  for (const asset of terrain) {
    const image = imageFor(asset);
    if (!image) continue;
    const edgeThickness = Math.max(8, Math.round(Math.min(image.width, image.height) * 0.08));
    const connectors = asset.tile?.connectors || {};
    for (const side of ['n', 'e', 's', 'w']) {
      if (connectors[side] !== 'grass') continue;
      const region = side === 'n'
        ? { x: 0, y: 0, width: image.width, height: edgeThickness }
        : side === 's'
          ? { x: 0, y: image.height - edgeThickness, width: image.width, height: edgeThickness }
          : side === 'w'
            ? { x: 0, y: 0, width: edgeThickness, height: image.height }
            : { x: image.width - edgeThickness, y: 0, width: edgeThickness, height: image.height };
      grassEdgeSamples.push({ id: asset.id, side, rgb: averageRgb(image, region) });
    }
    if (asset.tile?.pathBand?.axis === 'horizontal') {
      const half = asset.tile.pathBand.pathWidth / 2;
      const y = Math.max(0, Math.round(asset.tile.pathBand.pathCenterY - half));
      const height = Math.min(image.height - y, Math.round(asset.tile.pathBand.pathWidth));
      pathBandSamples.push({ id: asset.id, rgb: averageRgb(image, { x: 0, y, width: image.width, height }) });
    }
  }

  if (grassEdgeSamples.length >= 2) {
    const avg = grassEdgeSamples.reduce((sum, sample) => {
      sum[0] += sample.rgb[0];
      sum[1] += sample.rgb[1];
      sum[2] += sample.rgb[2];
      return sum;
    }, [0, 0, 0]).map((v) => v / grassEdgeSamples.length);
    for (const sample of grassEdgeSamples) {
      const distance = rgbDistance(sample.rgb, avg);
      if (distance > 34) {
        errors.push({
          scope: 'family_cohesion',
          code: 'grass_edge_outlier',
          message: `terrain "${sample.id}" ${sample.side} grass edge RGB distance from family average is ${distance.toFixed(1)} > 34; likely palette/value drift even if connector metadata passes`
        });
      }
    }
  }

  if (pathBandSamples.length >= 2) {
    const avgLum = pathBandSamples.reduce((sum, sample) => sum + luminance(sample.rgb), 0) / pathBandSamples.length;
    for (const sample of pathBandSamples) {
      const delta = Math.abs(luminance(sample.rgb) - avgLum);
      if (delta > 24) {
        errors.push({
          scope: 'family_cohesion',
          code: 'path_band_value_outlier',
          message: `terrain "${sample.id}" path-band luminance differs from family average by ${delta.toFixed(1)} > 24; likely dirt/glow band mismatch`
        });
      }
    }
  }
}

function pathBandFor(asset, side) {
  const band = asset.tile?.pathBand;
  if (!band) return null;
  if (band.axis === 'horizontal' && ['w', 'e'].includes(side)) {
    const half = band.pathWidth / 2;
    return {
      start: Math.round(band.pathCenterY - half),
      end: Math.round(band.pathCenterY + half)
    };
  }
  if (band.axis === 'vertical' && ['n', 's'].includes(side)) {
    const half = band.pathWidth / 2;
    return {
      start: Math.round(band.pathCenterX - half),
      end: Math.round(band.pathCenterX + half)
    };
  }
  return null;
}

function checkTerrainEdgeProfiles(assetsDoc, mapDoc, errors, { ids = null } = {}) {
  const layer = terrainLayer(mapDoc);
  if (!layer) return;
  const terrainById = new Map((assetsDoc.assets || []).filter((asset) => asset.type === 'terrain').map((asset) => [asset.id, asset]));
  const tileSize = mapDoc.world?.tileSize || mapDoc.tileSize || 256;
  const byCell = new Map();
  for (const tile of layer.tiles || []) {
    byCell.set(`${tile.x / tileSize},${tile.y / tileSize}`, tile.assetId);
  }
  const imageCache = new Map();
  const imageFor = (asset) => {
    if (imageCache.has(asset.id)) return imageCache.get(asset.id);
    const abs = assetFile(asset.outputPath);
    if (!fs.existsSync(abs)) return null;
    const image = readPngRgba(abs);
    imageCache.set(asset.id, image);
    return image;
  };
  const checks = [
    { dx: 1, dy: 0, aSide: 'e', bSide: 'w', dir: 'horizontal' },
    { dx: 0, dy: 1, aSide: 's', bSide: 'n', dir: 'vertical' }
  ];
  for (const tile of layer.tiles || []) {
    const cx = tile.x / tileSize;
    const cy = tile.y / tileSize;
    for (const check of checks) {
      const neighborId = byCell.get(`${cx + check.dx},${cy + check.dy}`);
      if (!neighborId) continue;
      if (ids && !ids.has(tile.assetId) && !ids.has(neighborId)) continue;
      const asset = terrainById.get(tile.assetId);
      const neighbor = terrainById.get(neighborId);
      if (!asset || !neighbor) continue;
      const connector = asset.tile?.connectors?.[check.aSide];
      const neighborConnector = neighbor.tile?.connectors?.[check.bSide];
      if (!connector || connector !== neighborConnector) continue;
      const image = imageFor(asset);
      const neighborImage = imageFor(neighbor);
      if (!image || !neighborImage) continue;
      const band = pathBandFor(asset, check.aSide) || pathBandFor(neighbor, check.bSide);
      const distance = rgbDistance(
        averageEdgeRgb(image, check.aSide, band),
        averageEdgeRgb(neighborImage, check.bSide, band)
      );
      const threshold = connector.startsWith('path') ? 52 : connector.startsWith('edge') ? 62 : 48;
      if (distance > threshold) {
        errors.push({
          scope: 'edge_profiles',
          code: 'edge_profile_mismatch',
          message: `${check.dir} neighbor "${asset.id}" ${check.aSide} -> "${neighbor.id}" ${check.bSide} share connector "${connector}" but edge RGB distance is ${distance.toFixed(1)} > ${threshold}; inspect adjacency sheet and regenerate if the seam is visible`
        });
      }
    }
  }
}

function loadReviewDoc(errors) {
  if (!fs.existsSync(REVIEW_PATH)) {
    errors.push({
      scope: 'review',
      code: 'missing_review_doc',
      message: `review manifest missing: ${path.relative(repoRoot, REVIEW_PATH)}`
    });
    return null;
  }
  try {
    return loadJson(REVIEW_PATH);
  } catch (err) {
    errors.push({
      scope: 'review',
      code: 'invalid_json',
      message: `review manifest is not valid JSON: ${err.message}`
    });
    return null;
  }
}

function allEntries(assetsDoc) {
  return [
    ...assetsDoc.assets,
    ...(assetsDoc.characters || []).map((c) => ({
      ...c,
      type: 'character'
    }))
  ];
}

function checkReview(assetsDoc, errors, { production = false, ids = null } = {}) {
  const reviewDoc = loadReviewDoc(errors);
  if (!reviewDoc) return;
  if (pilot) reviewDoc.assets = reviewDoc.assets.map(row => row.id === pilot.hero ? pilot.review : row);
  const reviews = new Map((reviewDoc.assets || []).map((entry) => [entry.id, entry]));
  const knownIds = new Set(allEntries(assetsDoc).map((asset) => asset.id));
  const approvedIds = [];

  for (const review of reviewDoc.assets || []) {
    if (ids && !ids.has(review.id)) continue;
    if (!knownIds.has(review.id)) {
      errors.push({
        scope: 'review',
        code: 'unknown_asset_review',
        message: `review row references unknown asset "${review.id}"`
      });
    }
    if (!REVIEW_VERDICTS.has(review.verdict)) {
      errors.push({
        scope: 'review',
        code: 'invalid_verdict',
        message: `asset "${review.id}" review verdict must be one of ${[...REVIEW_VERDICTS].join('|')}, got "${review.verdict}"`
      });
    }
    if (typeof review.accepted !== 'boolean') {
      errors.push({
        scope: 'review',
        code: 'invalid_accepted',
        message: `asset "${review.id}" review accepted must be boolean`
      });
    }
    if (typeof review.reason !== 'string' || review.reason.length === 0) {
      errors.push({
        scope: 'review',
        code: 'missing_reason',
        message: `asset "${review.id}" review reason must be a non-empty string`
      });
    }
    for (const check of REVIEW_CHECKS) {
      if (!REVIEW_CHECK_VALUES.has(review[check])) {
        errors.push({
          scope: 'review',
          code: 'invalid_check',
          message: `asset "${review.id}" ${check} must be one of ${[...REVIEW_CHECK_VALUES].join('|')}, got "${review[check]}"`
        });
      }
    }
    if (review.verdict === 'approved') {
      const failed = REVIEW_CHECKS.filter((check) => !['pass', 'not_applicable'].includes(review[check]));
      if (failed.length > 0) {
        errors.push({
          scope: 'review',
          code: 'approved_with_failed_checks',
          message: `asset "${review.id}" is approved but has non-passing checks: ${failed.join(', ')}`
        });
      }
    }
  }

  for (const asset of scopedEntries(allEntries(assetsDoc), ids)) {
    const review = reviews.get(asset.id);
    if (!review) {
      errors.push({
        scope: 'review',
        code: 'missing_asset_review',
        message: `asset "${asset.id}" has no row in docs/home-field-asset-review.json`
      });
      continue;
    }
    if (asset.status === 'approved') {
      approvedIds.push(asset.id);
      if (review.verdict !== 'approved' || review.accepted !== true) {
        errors.push({
          scope: 'review',
          code: 'approved_without_acceptance',
          message: `asset "${asset.id}" is status=approved but review verdict is "${review.verdict}" accepted=${review.accepted}`
        });
      }
    }
    if (review.verdict === 'approved' && review.accepted !== true) {
      errors.push({
        scope: 'review',
        code: 'approved_review_not_accepted',
        message: `asset "${asset.id}" review verdict is approved but accepted is not true`
      });
    }
    if (asset.status === 'placeholder' && production) {
      errors.push({
        scope: 'review',
        code: 'placeholder_in_production',
        message: `asset "${asset.id}" is a placeholder and cannot pass production validation`
      });
    }
    if (production && asset.status !== 'approved') {
      errors.push({
        scope: 'review',
        code: 'not_approved_for_production',
        message: `asset "${asset.id}" status=${asset.status}; production requires status=approved`
      });
    }
  }

  if (production && approvedIds.length === 0) {
    errors.push({
      scope: 'review',
      code: 'no_approved_assets',
      message: 'production validation requires at least one explicitly approved home-field asset'
    });
  }
}

function main() {
  const argv = process.argv.slice(2);
  const preview = argv.find(arg => arg === '--preview-thalla' || arg.startsWith('--preview-thalla='));
  if (preview) {
    if (argv.length !== 1 || preview === '--preview-thalla=') {
      console.error('Use --preview-thalla or --preview-thalla=<file> alone for a local preview.');
      process.exit(2);
    }
    try {
      const file = preview === '--preview-thalla' ? undefined : preview.slice('--preview-thalla='.length);
      const { source, sha256, width, height, cell, frames } = previewThalla(file);
      console.log(JSON.stringify({ source, sha256, width, height, cell, frames }));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    return;
  }
  const wantStatus = hasFlag(argv, 'status');
  const wantJson = hasFlag(argv, 'json');
  const profile = argv.find((item) => item.startsWith('--profile='))?.slice('--profile='.length) || null;
  const wantFileCheck = hasFlag(argv, 'check-files');
  const wantConnectorCheck = hasFlag(argv, 'check-connectors');
  const wantReviewCheck = hasFlag(argv, 'check-review');
  const wantAlphaHaloCheck = hasFlag(argv, 'check-alpha-halo');
  const wantReadabilityCheck = hasFlag(argv, 'check-readability');
  const wantRuntimeReadinessCheck = hasFlag(argv, 'check-runtime-readiness');
  const release = hasFlag(argv, 'release');
  const wantChibiAnimationCheck = release || hasFlag(argv, 'check-chibi-animation');
  const wantChibiQualityCheck = release || hasFlag(argv, 'check-chibi-quality');
  const wantEdgeProfileCheck = hasFlag(argv, 'check-edge-profiles');
  const wantFamilyCohesionCheck = hasFlag(argv, 'check-family-cohesion');
  let ids = parseIds(argv);
  const filtered = !!ids;
  if (release && (pilot || wantStatus || filtered || profile || hasFlag(argv, 'full-registry-production'))) {
    throw new Error('Release requires the complete production scene without pilot or filters');
  }
  const wantProduction = release || hasFlag(argv, 'production') || ['minimal-production', 'full-registry-production'].includes(profile);
  const wantFullRegistryProduction = hasFlag(argv, 'full-registry-production') || profile === 'full-registry-production';

  if (!fs.existsSync(ASSETS_PATH)) {
    console.error(`home-field-assets.json not found at ${ASSETS_PATH}`);
    process.exit(1);
  }
  if (!fs.existsSync(MAP_PATH)) {
    console.error(`home-field-map.json not found at ${MAP_PATH}`);
    process.exit(1);
  }

  const assetsDoc = loadJson(ASSETS_PATH);
  const mapDoc = loadJson(MAP_PATH);
  if (pilot) {
    if (!wantProduction || ids || wantStatus) throw new Error('Closed pilot requires complete active production validation');
    applyPilot(assetsDoc);
  }
  if (profile && !['minimal-production', 'full-registry-production'].includes(profile)) {
    console.error(`unknown validation profile "${profile}"; expected minimal-production or full-registry-production`);
    process.exit(2);
  }
  if (wantStatus) {
    const reviewDoc = fs.existsSync(REVIEW_PATH) ? loadJson(REVIEW_PATH) : { assets: [] };
    const queueDoc = fs.existsSync(QUEUE_PATH) ? loadJson(QUEUE_PATH) : { items: [] };
    const status = buildHomeFieldStatus({ assetsDoc, reviewDoc, queueDoc, assetRoot: ASSET_ROOT });
    console.log(wantJson ? JSON.stringify(status, null, 2) : formatHomeFieldStatus(status));
    return;
  }
  if (wantProduction && !ids && !wantFullRegistryProduction) {
    ids = activeProductionIds(assetsDoc, mapDoc);
  }

  const result = validateAll(assetsDoc, mapDoc);
  const errors = [...result.errors];

  if (wantProduction && !pilot && !filtered) {
    try {
      releaseSheets(assetsDoc.characters, loadJson(REVIEW_PATH).assets, ASSET_ROOT, release);
    } catch (error) {
      errors.push({ scope: 'release', code: 'field_sheets', message: error.message });
    }
  }

  if (wantFileCheck || wantProduction) {
    checkFiles(assetsDoc, errors, { ids });
  }
  if (wantConnectorCheck || wantProduction) {
    const connectorResult = validateTileConnectors(assetsDoc, mapDoc);
    errors.push(...connectorResult.errors.map((e) => ({ scope: 'connectors', ...e })));
  }
  if (wantReviewCheck || wantProduction) {
    checkReview(assetsDoc, errors, { production: wantProduction, ids });
  }
  if (wantAlphaHaloCheck || wantProduction) {
    checkAlphaHalo(assetsDoc, errors, { ids });
  }
  if (wantReadabilityCheck || wantProduction) {
    checkObjectReadabilityBounds(assetsDoc, errors, { ids });
  }
  if (wantRuntimeReadinessCheck) {
    checkRuntimeReadiness(assetsDoc, errors, { ids });
  }
  if (wantChibiAnimationCheck) {
    checkChibiIdleAnimation(assetsDoc, errors, { ids });
    checkChibiWalkAnimation(assetsDoc, errors, { ids });
  }
  if (wantChibiQualityCheck) {
    checkChibiQuality(assetsDoc, errors, { ids });
  }
  if (wantEdgeProfileCheck || wantProduction) {
    checkTerrainEdgeProfiles(assetsDoc, mapDoc, errors, { ids });
  }
  if (wantFamilyCohesionCheck || wantProduction) {
    checkTerrainFamilyCohesion(assetsDoc, errors, { ids });
  }

  if (errors.length === 0) {
    console.log('home-field validation: PASS');
    const modes = [];
    if (wantFileCheck || wantProduction) modes.push('file existence/dimensions');
    if (wantConnectorCheck || wantProduction) modes.push('tile connectors');
    if (wantReviewCheck || wantProduction) modes.push('review manifest');
    if (wantAlphaHaloCheck || wantProduction) modes.push('alpha halo/fringe');
    if (wantReadabilityCheck || wantProduction) modes.push('object readability bounds');
    if (wantRuntimeReadinessCheck) modes.push('runtime asset readiness');
    if (wantChibiAnimationCheck) modes.push('chibi idle/walk animation');
    if (wantChibiQualityCheck) modes.push('chibi crispness/contrast quality');
    if (wantEdgeProfileCheck || wantProduction) modes.push('terrain edge profiles');
    if (wantFamilyCohesionCheck || wantProduction) modes.push('terrain family cohesion');
    if (release) modes.push('complete field roster');
    if (wantProduction) modes.push('production approval');
    const modeText = modes.length > 0
      ? ` + ${modes.join(' + ')}`
      : ' (schema only; pass --check-files to verify PNGs; pass --check-connectors to validate tile adjacency)';
    const productionScopeText = wantProduction && !wantFullRegistryProduction
      ? ' active production scene'
      : '';
    const scopeText = ids ? ` scope=${[...ids].join(',')}` : productionScopeText;
    console.log(`  schema for ${assetsDoc.assets.length} assets + ${(assetsDoc.characters || []).length} characters + ${(mapDoc.layers || []).length} map layers${modeText}${scopeText}`);
    process.exit(0);
  }

  console.error(`home-field validation: FAIL (${errors.length} error${errors.length === 1 ? '' : 's'})`);
  for (const err of errors) {
    console.error(`  [${err.scope}.${err.code}] ${err.message}`);
  }
  process.exit(1);
}

main();
