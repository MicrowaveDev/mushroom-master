import { randomUUID } from 'node:crypto';
import path from 'path';
import { defineConfig } from '@playwright/test';
import puppeteer from 'puppeteer';
import { repoRoot } from '../../app/shared/repo-root.js';

// Playwright empties outputDir before globalSetup. An arbitrary CLI override
// could erase a sealed directory before a test even starts.
if (process.argv.some(arg => arg === '--output' || arg.startsWith('--output='))) {
  throw Error('Mushroom assigns an isolated output directory. Omit --output.');
}

const testBackendPort = Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 3321);
const testFrontendPort = Number(process.env.PLAYWRIGHT_TEST_FRONTEND_PORT || 4374);
const testBackendOrigin = `http://127.0.0.1:${testBackendPort}`;
const testFrontendOrigin = `http://127.0.0.1:${testFrontendPort}`;
// Keep the test-only playground and its Phaser instrumentation out of web/dist.
const uuid = randomUUID();
// Workers load this file again after globalSetup. Keep their error contexts
// alongside the captures. Only the runner allocates (and clears) outputDir.
const inherited = process.env.MUSHROOM_CAPTURE_RUN;
const worker = process.send && process.env.TEST_WORKER_INDEX !== undefined &&
  process.env.MUSHROOM_CAPTURE_PARENT === String(process.ppid);
const run = worker && /^[a-f0-9]{32}$/.test(inherited) ? inherited : uuid.replaceAll('-', '');
const build = path.join(repoRoot, 'tmp', 'playwright-' + uuid);
const register = 'python3 -B app/scripts/operations/evidence.py build ' + run;
const testDist = `../tmp/${path.basename(build)}/dist`;
const runtime = `.agent/cache/runtime/${run}`;
const replayAutoplayMs = process.env.VITE_REPLAY_AUTOPLAY_MS || '320';
const replayAutoplayFastMs = process.env.VITE_REPLAY_AUTOPLAY_FAST_MS || '180';

export default defineConfig({
  outputDir: path.join(repoRoot, '.agent/cache/runs', run, 'raw/results'),
  metadata: { run },
  globalSetup: path.join(repoRoot, 'tests/game/evidence-setup.js'),
  reporter: [['line'], [path.join(repoRoot, 'tests/game/evidence-reporter.js')]],
  testDir: path.join(repoRoot, 'tests/game'),
  testMatch: process.env.PLAYWRIGHT_SPEC || '*.spec.js',
  timeout: 120000,
  // One retry as a safety net for any residual flake. Root causes are
  // addressed by:
  //   - serving a prebuilt bundle (no cold-Vite compile race)
  //   - deterministic `prep-ready` data-testid (no containerItems projection race)
  //   - dev-only /api/dev/game-run/:id/force-shop (no RNG/pity polling)
  // See docs/flaky-tests.md.
  retries: 1,
  // All workers share a single Express server and SQLite database. Parallel
  // workers cause `resetDb()` races — one worker's DB reset closes the
  // connection while others are mid-test, producing SQLITE_MISUSE errors.
  // Serialize until per-worker DB isolation is implemented.
  //
  // Future: per-worker backends (unique SQLITE_STORAGE + PORT per workerIndex)
  // would allow workers: 4, but requires a frontend proxy or dynamic backend
  // origin — the Vite build bakes in VITE_BACKEND_ORIGIN at compile time.
  workers: 1,
  use: {
    baseURL: testFrontendOrigin,
    browserName: 'chromium',
    headless: true,
    launchOptions: {
      executablePath: puppeteer.executablePath()
    },
    viewport: {
      width: 430,
      height: 932
    }
  },
  webServer: [
    {
      // Keep Playwright isolated from the live dev database. The e2e specs
      // call /api/dev/reset, which deletes/recreates SQLITE_STORAGE; sharing
      // the default dev sqlite file leaves an already-running dev backend
      // holding a stale handle and turns later shop buys into SQLITE_READONLY.
      command: `PAYMENT_SUPPORT_URL=https://support.example/pay PAYMENT_TERMS_URL=https://terms.example/pay SUPPORT_ADMIN_API_TOKEN=e2e-support QA_RUNNER=${process.pid} NODE_ENV=test-sqlite DATABASE_URL= SQLITE_STORAGE=${runtime}/game.sqlite GACHA_PLAN_PUBLIC_ROOT=${runtime}/uploads PORT=${testBackendPort} node tests/game/qa-server.js`,
      env: Object.fromEntries(['HOME_FIELD_G2','HOME_BASE_PILOT','HOME_FIELD_ENABLED',
        'HOME_FIELD_FORCE_FALLBACK','HOME_FIELD_RENDERER'].map(name => [name, process.env[name] || ''])),
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
      port: testBackendPort,
      reuseExistingServer: false,
      cwd: repoRoot
    },
    {
      // Build once, then preview the static bundle. Using `vite dev` for
      // tests causes a cold-start compile race where the first few tests
      // interact with the UI before Vue's reactive state catches up with
      // the server response. A prebuilt bundle has no compile step, so
      // every test sees a warm, deterministic load. See docs/flaky-tests.md.
      command: `${register} ${process.pid} && VITE_BACKEND_ORIGIN=${testBackendOrigin} VITE_DEV_PORT=${testFrontendPort} VITE_REPLAY_AUTOPLAY_MS=${replayAutoplayMs} VITE_REPLAY_AUTOPLAY_FAST_MS=${replayAutoplayFastMs} npx vite build --mode home-field-test --outDir ${testDist} --config web/vite.config.js && ${register} && VITE_BACKEND_ORIGIN=${testBackendOrigin} VITE_DEV_PORT=${testFrontendPort} npx vite preview --outDir ${testDist} --config web/vite.config.js --host 127.0.0.1 --port ${testFrontendPort} --strictPort`,
      port: testFrontendPort,
      reuseExistingServer: false,
      cwd: repoRoot,
      // Build adds ~20-30s to cold start; bump timeout generously.
      timeout: 180000
    }
  ]
});
