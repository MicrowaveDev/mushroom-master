#!/usr/bin/env node
/**
 * Read-only preflight for the Thalla Home Field chibi proof.
 *
 * The proof pipeline must produce real PNG files under .agent/home-field-workspace.
 * The proof cannot continue from chat-visible images alone. It needs a real
 * PNG that the filesystem pipeline can hash, split, validate, and preview.
 * Portrait-guided creation happens before local preflight.
 */

import { readPngAsRgba } from '../lib/bitmap-image-toolkit.js';
import { assertChibiSheetAlpha } from '../lib/chibi-sheet-alpha.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { repoRoot } from '../../shared/repo-root.js';
import { readPngHeader } from '../lib/bitmap-image-toolkit.js';
import { createFrameGridFromDimensions } from '@microwavedev/backpack-game-core/tooling/raster';

const requiredReferencePath = '.agent/home-field-workspace/reference/thalla_chibi_turnaround.reference.png';
const requiredStateSheetPath = '.agent/home-field-workspace/raw/thalla_chibi.states.source.png';
const generationQueuePath = 'app/shared/home-field/home-field-generation-queue.json';
const generationQueueItemId = 'thalla-stage1-chibi-proof';
const requiredFramePaths = ['down', 'up', 'left', 'right'].flatMap((dir) => [
  `.agent/home-field-workspace/raw/thalla_chibi.frame_idle_${dir}_0.source.png`,
  `.agent/home-field-workspace/raw/thalla_chibi.frame_idle_${dir}_1.source.png`,
  ...Array.from({ length: 6 }, (_, idx) => `.agent/home-field-workspace/raw/thalla_chibi.frame_walk_${dir}_${idx}.source.png`)
]);

function usage() {
  return [
    'Usage: npm run game:home-field:preflight-chibi-proof -- [--env-file=<path>] [--source=<png>]',
    '',
    'Checks whether the current Thalla chibi proof run has an allowed way to produce real PNG files.',
    '',
    'Options:',
    '  --env-file=<path>  Legacy diagnostic only. Paid API disabled.',
    '  --source=<png>     Check one supplied complete local 8x4 state-sheet PNG from portrait-guided capture or an authored source.'
  ].join('\n');
}

function parseArgs(argv) {
  const opts = {
    envFile: '',
    source: ''
  };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      process.exit(0);
    } else if (arg.startsWith('--env-file=')) {
      opts.envFile = arg.slice('--env-file='.length);
    } else if (arg.startsWith('--source=')) {
      opts.source = arg.slice('--source='.length);
    } else {
      throw new Error(`Unexpected argument: ${arg}\n\n${usage()}`);
    }
  }
  return opts;
}

function fileExists(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function localInputsFromOptions(opts) {
  if (opts.source) {
    return {
      sourceLabel: '--source',
      inputs: [opts.source]
    };
  }
  return {
    sourceLabel: 'not supplied',
    inputs: []
  };
}

function normalizeRepoRelative(inputPath) {
  const resolved = path.resolve(repoRoot, inputPath);
  return path.relative(repoRoot, resolved).split(path.sep).join('/');
}

function resolveInputPath(inputPath) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(repoRoot, inputPath);
}

function completeStateSheetInfo(inputPath) {
  try {
    const abs = resolveInputPath(inputPath);
    const header = readPngHeader(abs);
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    let grid = null;
    try {
      grid = createFrameGridFromDimensions(header, { columns: 8, rows: 4 });
    } catch {
      // Product completeness below includes additional square/minimum-size policy.
    }
    const cellWidth = grid?.frameWidth ?? header.width / 8;
    const cellHeight = grid?.frameHeight ?? header.height / 4;
    const validGrid = Boolean(grid) && cellWidth === cellHeight && cellWidth >= 64;
    let alphaError;
    if (validGrid) {
      try {
        assertChibiSheetAlpha(readPngAsRgba(abs));
      } catch (err) {
        alphaError = err.message;
      }
    }
    return {
      path: inputPath,
      alphaError,
      width: header.width,
      height: header.height,
      cellWidth,
      cellHeight,
      sha256,
      complete: validGrid && !alphaError
    };
  } catch (err) {
    return {
      path: inputPath,
      error: err.message,
      complete: false
    };
  }
}

function parseEnvFile(filePath) {
  const env = {};
  const text = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value;
  }
  return env;
}

function readQueueGate() {
  const queueFile = path.join(repoRoot, generationQueuePath);
  try {
    const queue = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
    const item = (queue.items || []).find((entry) => entry.id === generationQueueItemId);
    if (!item) throw new Error('Missing Thalla queue item');
    const inactiveBuiltin = (item?.inactiveMethods || []).find((method) => method.methodGate || method.id === 'builtin_same_context_reference_staging');
    return {
      queuePath: generationQueuePath,
      itemStatus: item?.status || '',
      methodGate: item?.methodGate || inactiveBuiltin?.methodGate || null,
      sourceGate: item?.sourceGate || null,
      sourceGateRecovery: item?.sourceGateRecovery || null
    };
  } catch (err) {
    return {
      queuePath: generationQueuePath,
      itemStatus: '',
      methodGate: null,
      sourceGate: null,
      sourceGateRecovery: null,
      error: err.message
    };
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const envFromFile = opts.envFile ? parseEnvFile(resolveInputPath(opts.envFile)) : {};
  const effectiveEnv = { ...process.env, ...envFromFile };
  const queueGate = readQueueGate();
  const methodGateStatus = queueGate.methodGate?.status || '';
  const builtinMethodGateBlocked = /blocked|exhausted/i.test(methodGateStatus);
  const sourceGateStatus = queueGate.sourceGate?.status || '';
  const localSourceGateBlocked = /blocked|exhausted|failed/i.test(sourceGateStatus);
  const codexHome = effectiveEnv.CODEX_HOME || path.join(effectiveEnv.HOME || '', '.codex');
  const cliPath = path.join(codexHome, 'skills/.system/imagegen/scripts/image_gen.py');
  const hasCli = fileExists(cliPath);
  const hasImagegenApiKey = Boolean(effectiveEnv.OPENAI_IMAGEGEN_API_KEY);
  const hasImagegenApiKeyFromEnvFile = Boolean(envFromFile.OPENAI_IMAGEGEN_API_KEY);
  const hasPlainOpenAiApiKey = Boolean(effectiveEnv.OPENAI_API_KEY);
  const apiFallbackUnavailableConfirmed = effectiveEnv.HOME_FIELD_IMAGEGEN_SKILL_UNAVAILABLE === '1';
  const builtinDisabled = effectiveEnv.HOME_FIELD_DISABLE_BUILTIN_IMAGEGEN === '1';
  const builtinDiskConfirmed = effectiveEnv.HOME_FIELD_BUILTIN_IMAGEGEN_CAN_SAVE === '1';
  const builtinReferencesConfirmed = effectiveEnv.HOME_FIELD_BUILTIN_IMAGEGEN_CAN_USE_REFERENCES === '1';
  const builtinReady = builtinDiskConfirmed && builtinReferencesConfirmed && !builtinDisabled && !builtinMethodGateBlocked;
  const localInputSelection = localInputsFromOptions(opts);
  const localInputs = localInputSelection.inputs;
  const missingLocalInputs = localInputs.filter((inputPath) => !fileExists(path.resolve(repoRoot, inputPath)));
  const rejectedLocalInputs = localInputs.filter((inputPath) => normalizeRepoRelative(inputPath).startsWith('docs/reference/home-field/'));
  const localInputsReady = localInputs.length > 0 && missingLocalInputs.length === 0 && rejectedLocalInputs.length === 0;
  const localInputInfos = localInputs
    .filter((inputPath) => !missingLocalInputs.includes(inputPath) && !rejectedLocalInputs.includes(inputPath))
    .map(completeStateSheetInfo);
  const exhaustedRepairSources = Array.isArray(queueGate.sourceGateRecovery?.exhaustedRepairSources)
    ? queueGate.sourceGateRecovery.exhaustedRepairSources
    : [];
  const exhaustedRepairSourceSha256s = new Set(exhaustedRepairSources
    .flatMap((source) => [source.sourceSha256, source.candidateSha256])
    .filter(Boolean));
  const blockedLocalSourceInputs = localInputInfos.filter((info) => (
    localSourceGateBlocked &&
    info.sha256 &&
    queueGate.sourceGate?.sourceSha256 &&
    info.sha256 === queueGate.sourceGate.sourceSha256
  ));
  const exhaustedRepairLocalSourceInputs = localInputInfos.filter((info) => (
    info.sha256 &&
    exhaustedRepairSourceSha256s.has(info.sha256)
  ));
  const completeLocalStateSheetInputs = localInputInfos.filter((info) => info.complete);
  const localSourceGateBlocksInput = blockedLocalSourceInputs.length > 0;
  const localSourceGateBlocksExhaustedRepair = exhaustedRepairLocalSourceInputs.length > 0;
  const ok = (localSourceGateBlocksInput || localSourceGateBlocksExhaustedRepair)
    ? false
    : !queueGate.error && localInputsReady && completeLocalStateSheetInputs.length === 1;

  console.log('# Home Field Chibi Proof Preflight');
  console.log('');
  console.log(`Repository: ${repoRoot}`);
  console.log(`Reference output path: ${requiredReferencePath}`);
  console.log(`State sheet output path: ${requiredStateSheetPath}`);
  console.log(`Raw frame output slots: ${requiredFramePaths.length}`);
  console.log(`Explicit env file: ${opts.envFile ? path.relative(repoRoot, resolveInputPath(opts.envFile)) : 'not used'}`);
  console.log(`Explicit local source: ${opts.source || 'not used'}`);
  console.log('');
  console.log('Local source input:');
  console.log(`- local image inputs supplied: ${localInputs.length}`);
  console.log(`- local image input source: ${localInputSelection.sourceLabel}`);
  for (const info of localInputInfos) {
    if (info.alphaError) console.error(info.alphaError);
    if (info.error) {
      console.log(`  - ${info.path}: unreadable PNG (${info.error})`);
    } else {
      console.log(`  - ${info.path}: ${info.width}x${info.height}, sha256 ${info.sha256}, complete 8x4 state sheet: ${info.complete ? `yes (${info.cellWidth}x${info.cellHeight} cells)` : 'no'}`);
    }
  }
  if (completeLocalStateSheetInputs.length === 1 && localInputs.length === 1) {
    if (localSourceGateBlocksInput) {
      console.log('- local complete state-sheet staging command: blocked for this source hash; replace the source with a new authored source or explicitly adopt a documented secondary repair method first');
    } else if (localSourceGateBlocksExhaustedRepair) {
      console.log('- local complete state-sheet staging command: blocked because this source hash is listed as an exhausted repair source; use a fresh authored source or a stronger explicit repair method with a new hash');
    } else {
      console.log(`- local complete state-sheet staging command: npm run game:home-field:stage-chibi-local-source -- --source=${localInputs[0]}`);
    }
  }
  if (missingLocalInputs.length > 0) {
    console.log(`- missing local image inputs: ${missingLocalInputs.join(', ')}`);
  }
  if (rejectedLocalInputs.length > 0) {
    console.log(`- rejected local image inputs: ${rejectedLocalInputs.join(', ')}`);
  }
  console.log('');
  if (localSourceGateBlocksInput || localSourceGateBlocksExhaustedRepair) {
    console.log(localSourceGateBlocksExhaustedRepair
      ? 'Output capability: skipped because the current --source hash is listed as an exhausted repair source by the queue local-source gate.'
      : 'Output capability: skipped because the current --source hash is blocked by the queue local-source gate.');
  } else {
    console.log('Output capability:');
    console.log(`- imagegen CLI helper: ${hasCli ? cliPath : 'missing'}`);
    console.log(`- OPENAI_IMAGEGEN_API_KEY: ${hasImagegenApiKey ? (hasImagegenApiKeyFromEnvFile ? 'set from explicit env file' : 'set') : 'missing'}`);
    console.log(`- OPENAI_API_KEY: ${hasPlainOpenAiApiKey ? 'present but ignored for Home Field image generation' : 'not used'}`);
    console.log(`- imagegen skill unavailable explicitly confirmed: ${apiFallbackUnavailableConfirmed ? 'yes' : 'no'}`);
    console.log('- API fallback ready: no (paid API disabled)');
    console.log(`- built-in Codex Desktop imagegen proof-art ready: ${builtinReady ? 'yes' : `no${builtinMethodGateBlocked ? ' (blocked by queue method gate)' : ''}`}`);
    console.log(`- built-in imagegen disk save explicitly confirmed: ${builtinDiskConfirmed ? 'yes' : 'no'}`);
    console.log(`- built-in imagegen reference-input explicitly confirmed: ${builtinReferencesConfirmed ? 'yes' : 'no'}`);
  }
  if (!localSourceGateBlocksInput && (queueGate.methodGate || queueGate.error)) {
    console.log('');
    console.log('Queue method gate:');
    console.log(`- source: ${queueGate.queuePath}`);
    if (queueGate.error) {
      console.log(`- read error: ${queueGate.error}`);
    } else {
      console.log(`- queue status: ${queueGate.itemStatus || 'not set'}`);
      console.log(`- rollout: ${queueGate.methodGate.rollout || 'not set'}`);
      console.log(`- status: ${methodGateStatus || 'not set'}`);
      console.log(`- built-in same-context path blocked: ${builtinMethodGateBlocked ? 'yes' : 'no'}`);
      if (queueGate.methodGate.reason) console.log(`- reason: ${queueGate.methodGate.reason}`);
      if (queueGate.sourceGateRecovery?.authorization) console.log(queueGate.sourceGateRecovery.authorization);
      if (queueGate.methodGate.stopIf) console.log(`- stop if: ${queueGate.methodGate.stopIf}`);
    }
  }
  if (queueGate.sourceGate || queueGate.error) {
    console.log('');
    console.log('Queue local-source gate:');
    console.log(`- source: ${queueGate.queuePath}`);
    if (queueGate.error) {
      console.log(`- read error: ${queueGate.error}`);
    } else {
      console.log(`- queue status: ${queueGate.itemStatus || 'not set'}`);
      console.log(`- rollout: ${queueGate.sourceGate?.rollout || 'not set'}`);
      console.log(`- status: ${sourceGateStatus || 'not set'}`);
      console.log(`- current --source hash blocked: ${localSourceGateBlocksInput ? 'yes' : 'no'}`);
      console.log(`- current --source exhausted repair: ${localSourceGateBlocksExhaustedRepair ? 'yes' : 'no'}`);
      if (queueGate.sourceGate?.sourceSha256) console.log(`- blocked source sha256: ${queueGate.sourceGate.sourceSha256}`);
      if (queueGate.sourceGate?.referenceProxySha256) console.log(`- failed reference proxy sha256: ${queueGate.sourceGate.referenceProxySha256}`);
      if (queueGate.sourceGate?.failedCommand) console.log(`- failed command: ${queueGate.sourceGate.failedCommand}`);
      if (queueGate.sourceGate?.action) console.log(`- action: ${queueGate.sourceGate.action}`);
      if (exhaustedRepairSources.length > 0) {
        console.log('- exhausted repair sources:');
        for (const source of exhaustedRepairSources) {
          console.log(`  - ${source.path || '<missing>'}`);
          if (source.sourceSha256) console.log(`    source sha256: ${source.sourceSha256}`);
          if (source.candidateSha256) console.log(`    candidate sha256: ${source.candidateSha256}`);
          if (source.verdict) console.log(`    verdict: ${source.verdict}`);
          if (source.reason) console.log(`    reason: ${source.reason}`);
        }
      }
    }
  }

  if (!ok) {
    console.error('');
    if (localSourceGateBlocksInput || localSourceGateBlocksExhaustedRepair) {
      console.error(localSourceGateBlocksExhaustedRepair
        ? 'Preflight failed: supplied --source PNG matches a queue-recorded exhausted repair source.'
        : 'Preflight failed: supplied --source PNG matches a queue-recorded failed local-source hash.');
      console.error('');
      console.error('Do not archive, stage, split, produce, validate, evidence, preview, record a verdict, run imagegen, or overwrite app-facing PNGs for this source hash.');
      if (queueGate.sourceGate?.sourceSha256) {
        console.error(`Blocked source sha256: ${queueGate.sourceGate.sourceSha256}`);
      }
      if (queueGate.sourceGate?.referenceProxySha256) {
        console.error(`Failed reference proxy sha256: ${queueGate.sourceGate.referenceProxySha256}`);
      }
      if (localSourceGateBlocksExhaustedRepair) {
        for (const source of exhaustedRepairLocalSourceInputs) {
          console.error(`Exhausted repair source sha256: ${source.sha256}`);
        }
        for (const source of exhaustedRepairSources) {
          if (source.candidateSha256) console.error(`Exhausted repair candidate sha256: ${source.candidateSha256}`);
        }
      }
      console.error('Use --source with a different authored complete 8x4 local source PNG whose sha256 does not match the sourceGate failure or any exhausted repair source, or after explicitly adopting a stronger documented repair method with evidence whose source/candidate hashes are not listed as exhausted.');
      console.error(localSourceGateBlocksExhaustedRepair
        ? 'The supplied --source PNG matches a queue-recorded exhausted repair source. Do not archive or stage it again unchanged; use a new authored source or a stronger explicit repair method first.'
        : 'The supplied --source PNG matches a queue-recorded failed local-source hash. Do not archive or stage it again unchanged; replace the source with a new authored source or explicitly adopt a documented secondary repair method first.');
      process.exit(1);
    }
    console.error('Preflight failed. Paid API disabled. Plain OPENAI_API_KEY is intentionally ignored.');
    console.error('Require a complete 8x4 PNG with square cells of at least 64px. Use built-in image_gen with both inspected inputs via referenced_image_paths without asking again or provide a fresh authored sheet. Pass --source=<png> with a supplied local proof source PNG path outside docs/reference.');
    console.error('Do not archive stale files before preflight passes. Do not rerun this preflight with only HOME_FIELD_BUILTIN_IMAGEGEN_CAN_SAVE=1 HOME_FIELD_BUILTIN_IMAGEGEN_CAN_USE_REFERENCES=1.');
    console.error('Do not run the built-in output diagnostic or built-in imagegen retry with the retired three-reference method. The queue method gate blocks this unchanged built-in path.');
    console.error('Checked-in docs/reference style images are style/reference material only. Never use them as proof sources. Thalla requires the game portrait first and selected B.png with handheld lantern second.');
    process.exit(1);
  }

  console.log('');
  let archiveCommand = 'npm run game:home-field:archive-stale-chibi-proof -- thalla';
  if (opts.source) {
    archiveCommand = `npm run game:home-field:archive-stale-chibi-proof -- thalla --source=${opts.source}`;
  } else if (opts.envFile) {
    archiveCommand = `npm run game:home-field:archive-stale-chibi-proof -- thalla --env-file=${opts.envFile}`;
  }
  console.log(`Preflight passed: an image output path is available. It is safe to run \`${archiveCommand}\` and start the documented regeneration flow.`);
  if (builtinReady) {
    console.log('Note: using Codex Desktop built-in image_gen only because disk save and reference-image input binding were explicitly confirmed; save and verify each generated PNG at the documented repo path before producer/validation steps.');
  } else if (completeLocalStateSheetInputs.length === 1 && localInputs.length === 1) {
    console.log('Note: supplied local complete 8x4 state sheet can be staged with game:home-field:stage-chibi-local-source; skip reference imagegen and the exhausted built-in reference-staging path.');
  } else if (builtinMethodGateBlocked) {
    console.log('Note: the queue method gate still blocks the exhausted built-in same-context path; this preflight passed through a non-built-in path.');
  }
}

try {
  main();
} catch (err) {
  console.error(`Preflight failed: ${err.message}`);
  process.exit(1);
}
