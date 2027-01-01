import test from 'node:test';
import assert from 'node:assert/strict';
import config from './playwright.config.js';

test('[e2e-db] Playwright backend uses isolated sqlite storage', () => {
  const backend = Array.isArray(config.webServer) ? config.webServer[0] : null;
  assert.ok(backend?.command, 'backend webServer command must exist');
  assert.match(
    backend.command,
    /SQLITE_STORAGE=\.agent\/cache\/runtime\/([a-f0-9]{32})\/game\.sqlite GACHA_PLAN_PUBLIC_ROOT=\.agent\/cache\/runtime\/\1\/uploads/,
    'Playwright must not reset the live dev sqlite database'
  );
  assert.doesNotMatch(
    backend.command,
    /telegram-autobattler-dev\.sqlite/,
    'Playwright backend must not use the shared dev sqlite file'
  );
});
