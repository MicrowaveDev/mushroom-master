import { spawn } from 'node:child_process';
import { scratch } from '../lib/evidence-run.js';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../../shared/repo-root.js';

export const HOME_FIELD_PREVIEW_SCOPES = Object.freeze({
  grass: {
    root: '.agent/home-field-workspace/candidates/grass-family/latest',
    ids: 'grass_base_01,grass_base_02,grass_flowers_01'
  },
  terrain: {
    root: '.agent/home-field-workspace/candidates/terrain-family/latest',
    ids: 'path_h_end_w,path_dirt_straight,path_spore_glow,path_h_end_e,path_destination_row'
  },
  objects: {
    root: '.agent/home-field-workspace/candidates/object-layer/latest',
    ids: 'bush_cluster_dark_01,bush_cluster_light_01,leaf_sprout_01'
  },
  chibi: {
    root: '.agent/home-field-workspace/candidates/chibi-active-roster/latest',
    ids: 'thalla'
  },
  combined: {
    roots: [
      '.agent/home-field-workspace/candidates/grass-family/latest',
      '.agent/home-field-workspace/candidates/terrain-family/latest',
      '.agent/home-field-workspace/candidates/object-layer/latest',
      '.agent/home-field-workspace/candidates/chibi-active-roster/latest'
    ],
    ids: 'grass_base_01,grass_base_02,grass_flowers_01,path_h_end_w,path_dirt_straight,path_spore_glow,path_h_end_e,path_destination_row,bush_cluster_dark_01,bush_cluster_light_01,leaf_sprout_01,mushroom_cluster_small_amber,mushroom_cluster_small_violet,mushroom_cap_red_spotted,fallen_branch_mycelium,arena_mushroom_arch,journey_gate_under_construction,thalla'
  }
});

export const HOME_FIELD_PREVIEW_USAGE = `Usage: npm run game:home-field:preview -- [options]

  --scope=grass|terrain|objects|chibi|combined
      Review candidate assets in the layout lab (default: grass).
  --estate
      Combined BASE-0 fixture (isolated test ports only).
  --scope=forest-edge
      Open playable /home with local Thalla C, C1 and yard A.
      Walk with arrows or clicks. Close the tab to finish.
  --check
      Forest Edge only. Verify the walk headlessly and exit.
      PNGs and manifest: .agent/cache/runs/<run>/raw/forest-edge/
  --help, -h
      Show this help.`;

export function previewConfig(argv, env = process.env) {
  const scopes = argv.filter(arg => arg.startsWith('--scope='));
  if (scopes.length > 1) throw new Error('Choose a single --scope');
  const scope = scopes[0]?.slice('--scope='.length) ?? 'grass';
  const estate = argv.includes('--estate');
  const check = argv.includes('--check');
  const help = argv.includes('--help') || argv.includes('-h');
  const unknown = argv.find(arg => ![scopes[0], '--estate', '--check', '--help', '-h'].includes(arg));
  if (unknown) throw new Error(`Unknown preview option "${unknown}". See --help`);
  if (estate && scope !== 'combined') throw new Error('--estate requires --scope=combined');
  if (check && scope !== 'forest-edge') throw new Error('--check requires --scope=forest-edge');
  if (scope === 'forest-edge') {
    // Don't inherit deployment credentials, database URLs, ports or lab overrides.
    const host = ['PATH', 'HOME', 'USER', 'LANG', 'DISPLAY', 'XAUTHORITY', 'PUPPETEER_EXECUTABLE_PATH', 'PUPPETEER_CACHE_DIR'];
    return {
      scope, help, estate, check,
      env: {
        ...Object.fromEntries(host.filter(k => env[k]).map(k => [k, env[k]])),
        DOTENV_CONFIG_PATH: devNull, DATABASE_URL: '', MUSHROOM_MASTER_ASSET_OFFLINE: 'true',
        HOME_FIELD_ENABLED: 'true', HOME_BASE_PILOT: '1', FOREST_EDGE_MODE: check ? 'check' : 'interactive',
        PLAYWRIGHT_TEST_BACKEND_PORT: '23814', PLAYWRIGHT_TEST_FRONTEND_PORT: '23914',
        LOG_SILENT: '1', npm_config_offline: 'true', npm_config_update_notifier: 'false'
      }
    };
  }
  if (!Object.hasOwn(HOME_FIELD_PREVIEW_SCOPES, scope)) {
    throw new Error(`Unknown preview scope "${scope}". Expected: ${Object.keys(HOME_FIELD_PREVIEW_SCOPES).join(', ')}, forest-edge`);
  }
  const defaults = HOME_FIELD_PREVIEW_SCOPES[scope];
  return {
    estate,
    scope,
    help,
    env: {
      ...env,
      HOME_FIELD_CANDIDATE_PREVIEW: '1',
      HOME_FIELD_CANDIDATE_IDS: env.HOME_FIELD_CANDIDATE_IDS || defaults.ids,
      ...(defaults.roots
        ? { HOME_FIELD_CANDIDATE_ROOTS: env.HOME_FIELD_CANDIDATE_ROOTS || defaults.roots.join(',') }
        : { HOME_FIELD_CANDIDATE_ROOT: env.HOME_FIELD_CANDIDATE_ROOT || defaults.root })
    }
  };
}

export async function runHomeFieldPreview(argv = process.argv.slice(2)) {
  const config = previewConfig(argv);
  if (config.help) {
    console.log(HOME_FIELD_PREVIEW_USAGE);
    return;
  }
  console.log(`[game:home-field:preview] scope=${config.scope}`);
  if (config.scope === 'forest-edge') {
    const { forestEdgeArt } = await import('../../../tests/game/home-base-art.js');
    forestEdgeArt(); // Fail before launching Chromium, Vite or SQLite.
    const run = scratch('forest-edge');
    const output = path.join(run.raw, 'forest-edge');
    mkdirSync(output);
    console.log(`Forest Edge · ${config.env.FOREST_EDGE_MODE} · ${output}`);
    const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
    const temp = mkdtempSync(path.join(tmpdir(), 'forest-edge-'));
    const child = spawn(process.execPath, [cli, 'test', '--config=tests/game/forest-edge.config.js'], {
      // Let Playwright handle one interrupt and tear down its Vite process group.
      detached: process.platform !== 'win32', cwd: repoRoot, stdio: 'inherit',
      env: {
        ...config.env, FOREST_EDGE_OUTPUT: output, SQLITE_STORAGE: path.join(output, 'field.sqlite'),
        TMPDIR: temp, npm_config_cache: path.join(temp, 'npm')
      }
    });
    writeFileSync(path.join(run.raw, '../child.json'), JSON.stringify(child.pid), { flag: 'wx' });
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill('SIGINT'));
    child.on('exit', code => {
      process.exitCode = code ?? 1;
      rmSync(temp, { recursive: true, force: true });
      run.finish(code === 0);
    });
    return;
  }
  const child = spawn('npx', [
    'playwright',
    'test',
    ...(config.estate
      ? ['--config=.agent/tasks/art-0/playwright.config.js']
      : ['--config=tests/game/playwright.config.js', 'tests/game/home-field-candidate-preview.spec.js']),
  ], { cwd: repoRoot, stdio: 'inherit', env: config.env });
  child.on('exit', (code, signal) => {
    if (signal) return process.kill(process.pid, signal);
    process.exit(code ?? 1);
  });
}

if (process.argv[1]?.endsWith('run-home-field-preview.js')) {
  try {
    await runHomeFieldPreview();
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
