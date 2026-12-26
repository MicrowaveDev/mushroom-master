import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertNoHorizontalOverflow } from './screenshot-capture.js';

test.use({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce', hasTouch: true });

async function player(request, telegramId, username) {
  const session = await createSession(request, { telegramId, username, name: username });
  const call = (...args) => api(request, session.sessionKey, ...args);
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  return { ...session, call };
}

async function login(page, session, pilot) {
  await page.addInitScript(key => {
    if (!sessionStorage.getItem('signedIn')) {
      localStorage.setItem('sessionKey', key);
      sessionStorage.setItem('signedIn', '1');
    }
  }, session.sessionKey);
  if (pilot) await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    if (json.data?.homeField) json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
}

for (const pilot of [false, true]) {
  const mode = pilot ? 'pilot' : 'Classic';
  const home = '/home';
  const homeView = page => pilot ? page.getByTestId('home-field-stage') : page.locator('.home');

  test.describe('MIGRATION-2 ' + mode, () => {
    test.beforeEach(async ({ request }) => resetDevDb(request));

    test('[Flow A, Req 15-B] logout clears local and server sessions', async ({ page, request }) => {
      const me = await player(request, 9701, 'cedar');
      await login(page, me, pilot);
      const posts = [];
      page.on('request', r => { if (r.url().endsWith('/api/auth/logout')) posts.push(r.method()); });
      await page.goto(home);
      await expect(homeView(page)).toBeVisible();
      await (pilot ? page.getByTestId('field-menu') : page.locator('.menu-toggle')).tap();
      const logout = page.getByTestId(pilot ? 'field-logout' : 'menu-logout');
      await expect(logout).toHaveAccessibleName(/выйти|log out/i);
      await expect(logout).toBeInViewport({ ratio: 1 });
      if (pilot) {
        await assertNoHorizontalOverflow(page);
        await captureScreenshot(page, 'tmp/port-menu', 'logout.png', { fullPage: false, description: 'Field logout' });
      }
      await logout.tap();
      await expect(page.locator('.auth-screen')).toBeVisible();
      await expect(page).toHaveURL('/auth');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('sessionKey'))).toBeNull();
      expect(posts).toEqual(['POST']);
      expect((await request.get('/api/bootstrap', { headers: { 'X-Session-Key': me.sessionKey } })).status()).toBe(401);
      if (pilot) {
        await page.goBack();
        await expect(page.locator('.auth-screen')).toBeVisible();
        await expect(homeView(page)).toHaveCount(0);
      }
    });

    test('[Req 2-F, 13-B, 15-C] run, refresh, result, summary and replay links return Home', async ({ page, request }) => {
      const me = await player(request, 9702, 'oak');
      await login(page, me, pilot);
      const run = await me.call('/api/game-run/start', 'POST', { mode: 'solo' });
      const path = '/game-run/' + run.id;
      const writes = [];
      page.on('request', r => {
        const url = new URL(r.url()).pathname;
        if (url.startsWith('/api/game-run/') && r.method() !== 'GET') writes.push(url);
      });
      const back = async () => {
        await page.goBack();
        await expect(page).toHaveURL(home);
        await expect(homeView(page)).toBeVisible();
      };
      await page.goto(home);
      await expect(homeView(page)).toBeVisible();
      await page.goto(path);
      await waitForPrepReady(page);
      await expect(page).toHaveURL(path);
      await expect(page.locator('.workshop')).toHaveCount(pilot ? 1 : 0);
      const current = async () => (await me.call('/api/bootstrap')).activeGameRun;
      const coins = (await current()).player.coins;
      const refresh = page.locator('.artifact-shop-header button');
      await page.route('**/refresh-shop', route => route.abort(), { times: 1 });
      await refresh.tap();
      await expect(page.getByTestId('error-notification')).toBeVisible();
      expect((await current()).player.coins).toBe(coins);
      await refresh.tap();
      await expect.poll(async () => (await current()).player.coins).toBe(coins - 1);
      await expect(page.locator('.shop-item')).toHaveCount(5);
      await back();
      expect((await current()).id).toBe(run.id);

      const { lastRound } = await me.call('/api' + path + '/ready', 'POST', {});
      await me.call('/api' + path + '/abandon', 'POST', {});
      for (const [url, view] of [
        ['/run-complete/' + run.id, page.getByTestId('run-complete')],
        ['/run-summary/' + run.id, page.getByTestId('run-summary')],
        ['/replay/' + lastRound.battleId, page.locator(pilot ? '.arena .fighter-hp' : '.replay-layout').first()]
      ]) {
        await page.goto(url);
        await expect(view).toBeVisible();
        await expect(page).toHaveURL(url);
        await back();
      }
      expect(writes).toEqual(Array(2).fill('/api' + path + '/refresh-shop'));
    });

    test('[Req 8-A, 15-B] unavailable shared profile preserves the recipient’s active run', async ({ page, request }) => {
      const sender = await player(request, 9706, 'pine');
      const receiver = await player(request, 9707, 'birch');
      const link = '/profile/' + (await sender.call('/api/bootstrap')).player.friendCode;
      const run = await receiver.call('/api/game-run/start', 'POST', { mode: 'solo' });
      const { player: recipient, activeGameRun } = await receiver.call('/api/bootstrap');
      if (pilot) await receiver.call('/api/settings', 'POST', { lang: 'en' });
      await login(page, receiver, pilot);
      const path = '/game-run/' + run.id;
      await page.goto(path);
      await waitForPrepReady(page);
      const reads = [];
      page.on('request', r => {
        const url = new URL(r.url());
        if (/^\/api\/(bootstrap|profile)/.test(url.pathname)) {
          reads.push([url.pathname + url.search, r.headers()['x-session-key'] === receiver.sessionKey]);
        }
      });
      const notice = page.getByTestId('profile-unavailable');
      const exit = page.getByTestId('profile-home');
      await page.goto(link);
      for (const [size, width, height] of [['mobile', 375, 667], ['desktop', 1280, 800]]) {
        await page.setViewportSize({ width, height });
        if (size === 'desktop') await page.reload();
        await expect(notice.getByRole('status')).toHaveText(pilot
          ? 'Other players’ profiles are currently unavailable' : 'Профили других игроков пока недоступны');
        await expect(page).toHaveURL(link);
        await expect(page.locator('.profile-header, .profile-share-btn')).toHaveCount(0);
        await expect(exit).toHaveText(pilot ? 'Home' : 'Домой');
        await expect(exit).toBeInViewport({ ratio: 1 });
        await assertNoHorizontalOverflow(page);
        await captureScreenshot(page, 'tmp/port-profile', mode + '-' + size + '.png', {
          fullPage: false, description: mode + ' shared profile unavailable, return Home'
        });
      }
      expect(reads).toEqual([['/api/bootstrap', true], ['/api/bootstrap', true]]);
      await page.goBack();
      await expect(page).toHaveURL(path);
      await waitForPrepReady(page);
      await page.goForward();
      await expect(notice).toBeVisible();
      await exit.press('Enter');
      await expect(homeView(page)).toBeVisible();
      await expect(page).toHaveURL(home);
      await page.goBack();
      await expect(notice).toBeVisible();
      await expect(page).toHaveURL(link);
      await exit.tap();
      await expect(homeView(page)).toBeVisible();
      await page.goto('/profile');
      await expect(page.locator('.profile-header')).toContainText('#' + recipient.friendCode);
      await expect(page).toHaveURL('/profile/' + recipient.friendCode);
      const current = (await receiver.call('/api/bootstrap')).activeGameRun;
      expect(current.id).toBe(run.id);
      expect(current.player.coins).toBe(activeGameRun.player.coins);
    });

    test('[Req 8-A, 15-B] profile share and incoming challenge links', async ({ page, request, browser, baseURL }) => {
      const sender = await player(request, 9703, 'pine');
      const receiver = await player(request, 9704, 'birch');
      const owner = (await sender.call('/api/bootstrap')).player;
      const profile = '/profile/' + owner.friendCode;
      await login(page, sender, pilot);
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: async ({ url }) => { window.shared = url; } });
      });
      await page.goto(home);
      await expect(homeView(page)).toBeVisible();
      if (pilot) {
        await page.getByTestId('field-menu').tap();
        await page.getByTestId('field-profile').tap();
        await page.locator('.profile-header button').tap();
      } else {
        await page.goto(profile);
        await page.locator('.profile-share-btn').tap();
      }
      const shared = await page.evaluate(() => window.shared);
      expect(shared).toBe(new URL(profile, baseURL).href);
      await page.goBack();
      await expect(page).toHaveURL(home);
      await expect(homeView(page)).toBeVisible();
      if (pilot) await expect(page.getByTestId('field-profile')).toBeFocused();

      const peer = await browser.newPage({ baseURL });
      try {
        await login(peer, receiver, pilot);
        await peer.goto(home);
        await expect(homeView(peer)).toBeVisible();
        await peer.goto(shared);
        await expect(peer.getByTestId('profile-unavailable')).toBeVisible();
        await expect(peer).toHaveURL(shared);
        await peer.goBack();
        await expect(peer).toHaveURL(home);
        await expect(homeView(peer)).toBeVisible();

        for (const [a, b] of [[sender, receiver], [receiver, sender]]) {
          const { player } = await b.call('/api/bootstrap');
          await a.call('/api/friends/add-by-code', 'POST', { friendCode: player.friendCode });
        }
        const challenge = await sender.call('/api/game-run/challenge', 'POST', { friendPlayerId: receiver.player.id });
        const link = '/friends/' + challenge.id;
        await peer.goto(link);
        await expect(peer.getByRole('button', { name: /принять вызов|accept challenge/i })).toBeVisible();
        await expect(peer).toHaveURL(link);
        await peer.goBack();
        await expect(peer).toHaveURL(home);
        await expect(homeView(peer)).toBeVisible();
        expect((await receiver.call('/api/friends/challenges/' + challenge.id)).status).toBe('pending');
      } finally {
        await peer.close();
      }
    });
  });
}

test('MIGRATION-2 [Flow A, Req 15-J] offline logout clears the device on a narrow phone', async ({ page, request }) => {
  await resetDevDb(request);
  await page.setViewportSize({ width: 320, height: 568 });
  const me = await player(request, 9705, 'maple');
  await login(page, me, true);
  await page.route('**/api/auth/logout', route => route.abort());
  await page.goto('/home');
  await page.getByTestId('field-menu').tap();
  const saved = page.waitForResponse('**/api/settings');
  await page.getByRole('button', { name: 'EN', exact: true }).tap();
  await saved;
  const logout = page.getByTestId('field-logout');
  await expect(logout).toHaveAccessibleName('Log out');
  await expect(logout).toBeInViewport({ ratio: 1 });
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, 'tmp/port-menu', 'logout-en.png', { fullPage: false, description: 'Narrow field menu' });
  await logout.tap();
  await expect(page.locator('.auth-screen')).toBeVisible();
  await page.reload();
  await expect(page.locator('.auth-screen')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sessionKey'))).toBeNull();
});
