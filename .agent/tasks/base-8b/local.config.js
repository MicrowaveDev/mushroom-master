import path from 'node:path';
import base from '../../../tests/game/playwright.config.js';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23818' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23918' ||
    process.env.DATABASE_URL !== '' || process.env.SQLITE_STORAGE !== 'tmp/playwright-e2e-23818.sqlite' ||
    process.env.HOME_FIELD_ENABLED !== 'true' || process.env.HOME_BASE_PILOT !== '1' ||
    process.env.HOME_BASE_ART !== '1' || process.env.HOME_BASE_FOREST !== '1') throw Error('Source base-8b/env.sh');

export default {
  ...base, testDir: path.dirname(import.meta.dirname),
  projects: [
    { name: 'recovery', testMatch: '**/base-6/acceptance.spec.js' },
    { name: 'store', testMatch: '**/base-7/shop.spec.js' }
  ],
  webServer: [base.webServer[1]], // Each isolated worker owns its Express app and access flags.
  use: { ...base.use, viewport: { width: 390, height: 844 }, hasTouch: true, video: 'on' },
  outputDir: path.join(import.meta.dirname, 'raw/local-results'), retries: 0, reporter: 'list'
};
