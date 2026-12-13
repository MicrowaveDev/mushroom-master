import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';

async function seed(page, request) {
  await resetDevDb(request);
  await page.route('https://**', r => r.abort());
  const { sessionKey } = await createSession(request, { telegramId: 7301 });
  const call = (...args) => api(request, sessionKey, ...args);
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  const bootstrap = await call('/api/bootstrap');
  await page.goto('/');
  await page.evaluate(({ sessionKey, bootstrap }) => {
    localStorage.setItem('sessionKey', sessionKey);
    sessionStorage.setItem('mushroomBootstrapCache', JSON.stringify({ sessionKey, bootstrap }));
  }, { sessionKey, bootstrap });
  return { call, sessionKey, run, url: '/game-run/' + run.id };
}

test('[Req 12-A, 12-D] failed and aborted reads require explicit retry and never repeat a start', async ({ page, request }) => {
  const { call, run, url } = await seed(page, request);
  let reads = 0, starts = 0;
  page.on('request', r => {
    if (r.url().endsWith('/api/bootstrap')) reads++;
    if (r.url().endsWith('/api/game-run/start')) starts++;
  });
  await page.route('**/api/bootstrap', async r => {
    if (reads === 1) return r.abort('connectionreset');
    if (reads === 2) return r.abort('aborted');
    return r.fulfill({ status: 503, json: { success: false, error: 'Authentication required' } });
  }, { times: 3 });
  await page.goto(url);
  for (let n = 1; n <= 3; n++) {
    const retry = page.getByTestId('bootstrap-retry');
    await expect(retry).toBeFocused();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.prep-screen, .auth-screen, canvas')).toHaveCount(0);
    expect(reads).toBe(n);
    expect(new URL(page.url()).pathname).toBe(url);
    await retry.click();
  }
  await waitForPrepReady(page);
  expect(reads).toBe(4);
  expect(starts).toBe(0);
  const restored = (await call('/api/bootstrap')).activeGameRun;
  expect(restored.id).toBe(run.id);
  expect(restored.currentRound).toBe(1);
  await expect(page.locator('.prep-screen .shop-item')).toHaveCount(restored.shopOffer.length);
});

test('[Req 12-A] revoked session cannot expose a cached private screen while waiting for 401', async ({ page, request }) => {
  const { call } = await seed(page, request);
  await call('/api/auth/logout', 'POST', {});
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**/api/bootstrap', async r => { await held; await r.continue(); });
  const response = page.waitForResponse('**/api/bootstrap');
  const pending = page.waitForRequest('**/api/bootstrap');
  await page.goto('/profile');
  await pending;
  try {
    await expect(page.getByTestId('app-loading')).toBeVisible();
    await expect(page.locator('.profile-header, .app-header, .prep-screen, canvas')).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('mushroomBootstrapCache') === null)).toBe(true);
  } finally {
    release();
  }
  expect((await response).status()).toBe(401);
  await expect(page.locator('.auth-screen')).toBeVisible();
  await expect(page.getByTestId('bootstrap-retry')).toHaveCount(0);
  expect(await page.evaluate(() => !localStorage.getItem('sessionKey'))).toBe(true);
});

test('[Req 12-A] logout during an outage revokes the original server session', async ({ page, request }) => {
  const { url, sessionKey } = await seed(page, request);
  await page.route('**/api/bootstrap', r => r.abort(), { times: 1 });
  await page.goto(url);
  await page.getByTestId('bootstrap-logout').click();
  await expect(page.locator('.auth-screen')).toBeVisible();
  await expect(page).toHaveURL(/\/auth$/);
  expect(await page.evaluate(() => !localStorage.getItem('sessionKey'))).toBe(true);
  expect((await request.get('/api/bootstrap', { headers: { 'X-Session-Key': sessionKey } })).status()).toBe(401);
});

test('[Req 12-A] another tab changes account while a private bootstrap is pending', async ({ page, request }) => {
  const { url } = await seed(page, request);
  const other = await createSession(request, { telegramId: 7302 });
  const tab = await page.context().newPage();
  await tab.goto('/profile');
  await tab.locator('.profile-header').waitFor();
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**/api/bootstrap', async r => {
    await held;
    await r.fulfill({ status: 401, json: { error: 'Expired' } }).catch(() => {});
  }, { times: 1 });
  const pending = page.waitForRequest('**/api/bootstrap');
  await page.goto(url);
  await pending;
  await tab.evaluate(key => localStorage.setItem('sessionKey',key), other.sessionKey);
  release();
  await expect(page.locator('.onboarding-screen')).toBeVisible();
  await expect(page.locator('.prep-screen, .profile-header, .auth-screen')).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem('sessionKey') === key, other.sessionKey)).toBe(true);
  await tab.close();
});
