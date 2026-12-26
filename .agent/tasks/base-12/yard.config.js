import base from '../../../tests/game/playwright.config.js';

const env = process.env;
if (env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23812' || env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23912' ||
    env.DATABASE_URL !== '' || env.SQLITE_STORAGE !== 'tmp/playwright-e2e-23812.sqlite' ||
    env.HOME_BASE_ART !== '1' || env.HOME_BASE_FOREST !== '1') throw Error('Use base-12/run.sh');

export default {
  ...base, testDir: import.meta.dirname, projects: [{ name: 'yard', testMatch: '**/yard.spec.js' }],
  webServer: [base.webServer[1]], retries: 0, reporter: 'list',
  use: { ...base.use, hasTouch: true, video: 'off' },
  outputDir: import.meta.dirname + '/raw/results'
};
