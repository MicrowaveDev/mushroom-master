import { devNull } from 'node:os';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

// PLAYWRIGHT_SPEC can select the journey under a different config. Check the
// worker independently, before registering hooks that open the database.
export function forestEdgeEnv(env = process.env) {
  const output = env.FOREST_EDGE_OUTPUT;
  const mode = env.FOREST_EDGE_MODE;
  if (!['interactive', 'check'].includes(mode) ||
      !output || path.dirname(output) !== path.join(repoRoot, '.agent/tasks/field-2/raw') ||
      !/^run-[A-Za-z0-9]{6}$/.test(path.basename(output)) ||
      env.SQLITE_STORAGE !== path.join(output, 'field.sqlite') ||
      env.DOTENV_CONFIG_PATH !== devNull || env.DATABASE_URL !== '' ||
      env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23814' || env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23914') {
    throw Error('Use npm run game:home-field:preview -- --scope=forest-edge');
  }
  return { output, mode, baseURL: 'http://127.0.0.1:' + env.PLAYWRIGHT_TEST_FRONTEND_PORT };
}
