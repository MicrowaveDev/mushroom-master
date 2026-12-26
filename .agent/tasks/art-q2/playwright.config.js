import base from '../../../tests/game/playwright.config.js';
import fs from 'node:fs';
import path from 'node:path';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23802' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23902') throw Error('Use isolated ports 23802/23902');
base.use.launchOptions = {};
const here = import.meta.dirname;
const regression = process.env.BASELINE === '1';
const dir = regression ? path.join(here, 'raw/specs') : here;
if (regression) {
  fs.mkdirSync(dir, {recursive:true});
  for (const name of ['first','camera','movement','thalla','audit','controls']) {
    const file = 'home-field-' + name + '.spec.js';
    // Preserve assertions while redirecting historical capture destinations.
    fs.writeFileSync(path.join(dir, file), fs.readFileSync('tests/game/' + file, 'utf8')
      .replaceAll("from '../../", "from '../../../../../")
      .replaceAll("from './", "from '../../../../../tests/game/")
      .replaceAll('.agent/tasks/home-field-', '.agent/tasks/art-q2/raw/base-'));
  }
} else {
  base.webServer[1].command = base.webServer[1].command.replace('web/vite.config.js', '.agent/tasks/art-q2/vite.config.js');
}
export default { ...base, testDir:dir, testMatch:regression?'*.spec.js':'matrix.spec.js',
  outputDir:path.join(here,'raw/results'), retries:0, reporter:'list' };
