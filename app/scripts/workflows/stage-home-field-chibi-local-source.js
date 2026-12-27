#!/usr/bin/env node
/**
 * Stage one supplied complete 8x4 chibi state sheet into the proof workspace.
 *
 * This is for user-supplied proof PNGs, not checked-in style/reference PNGs.
 * It copies the source sheet unchanged, then derives a small non-production
 * reference proxy from the first idle cell of each direction so candidate
 * evidence can bind the same local source chain without running imagegen.
 */

import { assertNotPanelPreview, matchChibiRejection, readThallaQueueItem } from '../lib/chibi-source-gate.js';
import { createHash } from 'node:crypto';
import { prepareChibiSheet, chibiCellSize } from '../lib/chibi-sheet-alpha.js';
import fs from 'node:fs';
import path from 'node:path';
import { writeEvidenceManifest } from '@microwavedev/backpack-game-core/tooling/evidence';
import {
  encodeDeterministicPng,
  fileSha256,
  decodePngBuffer,
  repoRoot
} from '../lib/bitmap-image-toolkit.js';
import {
  createRaster,
  cropRaster,
  resizeRasterBox
} from '@microwavedev/backpack-game-core/tooling/raster';

const DIRECTIONS = ['down', 'up', 'left', 'right'];
const WORKSPACE = '.agent/home-field-workspace';
const STATE_SHEET_PATH = `${WORKSPACE}/raw/thalla_chibi.states.source.png`;
const REFERENCE_PATH = `${WORKSPACE}/reference/thalla_chibi_turnaround.reference.png`;
const PROVENANCE_PATH = `${WORKSPACE}/review/thalla-local-state-sheet-source.manifest.json`;
const MAGENTA = [255, 0, 255, 255];

function usage() {
  return [
    'Usage: npm run game:home-field:stage-chibi-local-source -- [--source=<png>]',
    '',
    'Stages one supplied complete 8x4 Thalla state-sheet PNG from',
    '--source or the queue localSourceMode.sourcePath into the proof workspace.',
    'The source must be outside docs/reference/home-field/.'
  ].join('\n');
}

function optionValue(name) {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) || '';
}

function resolveRepoPath(inputPath) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(repoRoot, inputPath);
}

function repoRel(absPath) {
  return path.relative(repoRoot, absPath).split(path.sep).join('/');
}

function assertNotCheckedInReference(absPath) {
  const rel = repoRel(absPath);
  if (rel.startsWith('docs/reference/home-field/')) {
    throw new Error(`checked-in style/reference PNG is not a local proof source: ${rel}`);
  }
}

function cropFrame(sheet, row, col, cellWidth, cellHeight) {
  return cropRaster(sheet, {
    x: col * cellWidth,
    y: row * cellHeight,
    width: cellWidth,
    height: cellHeight
  });
}

function resizeFrame(srcImage, dstWidth, dstHeight) {
  return resizeRasterBox(srcImage, dstWidth, dstHeight);
}

function makeReferenceProxy(sheet, cellWidth, cellHeight) {
  const width = 512;
  const height = 384;
  const proxy = createRaster(width, height, MAGENTA);
  const { rgba } = proxy;

  DIRECTIONS.forEach((direction, row) => {
    const cropped = cropFrame(sheet, row, 0, cellWidth, cellHeight);
    const frame = resizeFrame(cropped, 64, 64);
    const dstX = 56 + row * 112;
    const dstY = 160;
    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        const srcOff = (y * frame.width + x) * 4;
        const dstOff = ((dstY + y) * width + dstX + x) * 4;
        const alpha = frame.rgba[srcOff + 3];
        if (alpha <= 16) continue;
        rgba[dstOff + 0] = frame.rgba[srcOff + 0];
        rgba[dstOff + 1] = frame.rgba[srcOff + 1];
        rgba[dstOff + 2] = frame.rgba[srcOff + 2];
        rgba[dstOff + 3] = 255;
      }
    }
  });

  return proxy;
}

function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(usage());
    process.exit(0);
  }
  const item = readThallaQueueItem();
  const source = optionValue('source') || item.generationContract?.stateSheet?.localSourceMode?.sourcePath;
  if (!source) throw new Error('expected --source or a queue localSourceMode.sourcePath');
  const sourceAbs = resolveRepoPath(source);
  if (!fs.existsSync(sourceAbs)) throw new Error(`missing local source PNG: ${source}`);
  assertNotCheckedInReference(sourceAbs);
  assertNotPanelPreview(sourceAbs);

  // Validate and stage the same bytes even if the input path changes mid-run.
  const bytes = fs.readFileSync(sourceAbs);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const { blockedGate, exhaustedRepair } = matchChibiRejection(item, sha256);
  if (blockedGate || exhaustedRepair) throw new Error(`Rejected chibi source sha256: ${sha256}`);
  const original = decodePngBuffer(bytes);
  const cellWidth = chibiCellSize(original);
  const sheet = prepareChibiSheet(original);
  const stateAbs = path.resolve(repoRoot, STATE_SHEET_PATH);
  const referenceAbs = path.resolve(repoRoot, REFERENCE_PATH);
  const provenanceAbs = path.resolve(repoRoot, PROVENANCE_PATH);
  fs.mkdirSync(path.dirname(stateAbs), { recursive: true });
  fs.mkdirSync(path.dirname(referenceAbs), { recursive: true });
  fs.mkdirSync(path.dirname(provenanceAbs), { recursive: true });

  if (path.resolve(sourceAbs) !== path.resolve(stateAbs)) {
    fs.writeFileSync(stateAbs, bytes);
  }
  fs.writeFileSync(referenceAbs, encodeDeterministicPng(makeReferenceProxy(sheet, sheet.width / 8, sheet.height / 4)));

  const manifest = {
    schemaVersion: 1,
    stagedAt: new Date().toISOString(),
    mode: 'supplied-complete-8x4-local-state-sheet',
    source: {
      path: path.isAbsolute(source) ? source : repoRel(sourceAbs),
      width: original.width,
      height: original.height,
      cellWidth,
      cellHeight: cellWidth,
      sha256
    },
    stagedStateSheet: {
      path: STATE_SHEET_PATH,
      sha256: fileSha256(stateAbs)
    },
    referenceProxy: {
      path: REFERENCE_PATH,
      derivedFrom: 'first idle cell of each direction from stagedStateSheet',
      productionGeneratedReference: false,
      sha256: fileSha256(referenceAbs)
    }
  };
  writeEvidenceManifest({ manifestPath: provenanceAbs, manifest, generatedAt: null });

  console.log('home-field chibi local source stage: PASS');
  console.log(`  source: ${manifest.source.path}`);
  console.log(`  source sha256: ${manifest.source.sha256}`);
  console.log(`  state sheet: ${STATE_SHEET_PATH}`);
  console.log(`  reference proxy: ${REFERENCE_PATH}`);
  console.log(`  provenance: ${PROVENANCE_PATH}`);
}

try {
  main();
} catch (err) {
  console.error(`home-field chibi local source stage: FAIL - ${err.message}`);
  process.exit(1);
}
