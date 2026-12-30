import base from '../../../tests/game/playwright.config.js';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23802' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23902') throw Error('Use isolated ports 23802/23902');
base.use.launchOptions = {};
const here = import.meta.dirname;
const regression = process.env.BASELINE === '1';
if (!regression) {
  base.webServer[1].command = base.webServer[1].command.replace('web/vite.config.js', '.agent/tasks/art-q2/vite.config.js');
}
export default { ...base, testDir: regression ? base.testDir : here,
  testMatch: regression ? 'home-field-{first,camera,movement,thalla,audit,controls}.spec.js' : 'matrix.spec.js',
  retries: 0 };
