import path from 'node:path';
import base from '../../../tests/game/playwright.config.js';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23808' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23908') throw Error('Use isolated ports');
export default {
  ...base, testMatch: 'home-base-return.spec.js',
  use: { ...base.use, video: 'on' },
  outputDir: path.join(import.meta.dirname, 'raw/recordings'), retries: 0, reporter: 'list'
};
