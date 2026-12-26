import path from 'node:path';
import base from '../../../tests/game/playwright.config.js';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23810' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23910' ||
    process.env.DATABASE_URL !== '' || process.env.SQLITE_STORAGE !== 'tmp/playwright-e2e-23810.sqlite' ||
    process.env.HOME_FIELD_ENABLED !== 'true' || process.env.HOME_BASE_PILOT !== '1') throw Error('Source base-7/env.sh');

export default {
  ...base, testDir: import.meta.dirname, testMatch: 'shop.spec.js',
  webServer: [base.webServer[1]], // Run Express with the isolated simulator in the worker.
  use: { ...base.use, viewport: { width: 390, height: 844 }, hasTouch: true, video: 'on' },
  outputDir: path.join(import.meta.dirname, 'raw/shop'), retries: 0, reporter: 'list'
};
