import base from '../../../tests/game/playwright.config.js';
import fs from 'node:fs';
import path from 'node:path';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23807' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23907') throw Error('Use isolated ports');
const dir = path.join(import.meta.dirname, 'raw/specs');
fs.mkdirSync(dir, { recursive: true });
for (const name of ['base-art','field-first','field-camera','field-movement','field-thalla','field-estate','field-effects','base-editor']) {
  const file = 'home-' + name + '.spec.js';
  let code = fs.readFileSync('tests/game/' + file, 'utf8');
  if (name === 'base-editor' && process.env.HOME_BASE_ART === '1') {
    code = "import { useEstateArt } from './home-base-art.js';\n" + code +
      '\ntest.beforeEach(async ({ page }) => useEstateArt(page));\n';
  }
  const destination = process.env.HOME_BASE_ART === '1' ? 'regression' : 'without-art';
  if (name !== 'base-art') code = code.replaceAll('.agent/tasks/', '.agent/tasks/base-4/raw/' + destination + '/');
  fs.writeFileSync(path.join(dir, file), code
    .replaceAll("from '../../", "from '../../../../../")
    .replaceAll("from './", "from '../../../../../tests/game/"));
}
export default { ...base, testDir: dir, testMatch: '*.spec.js',
  outputDir: path.join(import.meta.dirname,'raw/results'), retries: 0, reporter: 'list' };
