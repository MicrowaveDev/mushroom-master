import base from '../../../tests/game/playwright.config.js';
if (
  process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23801' ||
  process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23901'
)
  throw Error('Use isolated BASE-0 ports');
export default {
  ...base,
  testDir: import.meta.dirname,
  outputDir: import.meta.dirname + '/results',
  use: { ...base.use, launchOptions: { ...base.use.launchOptions, args: ['--disable-gpu'] } },
  testMatch: 'scene.spec.js',
  retries: 0,
  timeout: 90000,
};
