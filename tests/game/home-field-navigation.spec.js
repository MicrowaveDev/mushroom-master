import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

async function openPilot(page) {
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
  await page.goto('/home');
  await expect(page).toHaveURL(/\/home$/);
}

const folder = process.env.FIELD_NAV_OUTPUT || path.join(repoRoot, '.agent/tasks/home-field-h3/raw/navigation');
const paths = {
  squad: ['.squad-face', 'Герои', 'Heroes'],
  wallet: ['.home-wallet-bundle', 'Кошелёк', 'Wallet'],
  notifications: ['.home-activity-feed', 'Уведомления', 'Notifications'],
  profile: ['.profile-header', 'Журнал', 'Journal'],
  friends: ['.friends-code-value', 'Друзья', 'Friends'],
  leaderboard: ['.leaderboard-row', 'Рейтинг', 'Leaderboard'],
  shop: ['.catalog article', 'Магазин', 'Shop'],
  wiki: ['.book-column:visible .book-row', 'Библиотека', 'Library'],
  recipes: ['.book-column:visible .book-row', 'Рецепты', 'Recipes'],
  settings: ['.setting-save', 'Настройки', 'Settings']
};

async function capture(page, name, description) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  const metrics = await dialog.evaluate(el => {
    const box = el.getBoundingClientRect();
    const visible = node => node.getClientRects().length;
    const panel = [...el.querySelectorAll('.field-panel')].find(visible);
    const controls = [...el.querySelectorAll('button, select, a[href], input:not([type=checkbox])')].filter(visible);
    const blocked = controls.filter(b => {
      const r = b.getBoundingClientRect();
      if (r.bottom > box.bottom || r.top < box.top) return false;
      return !b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
    }).map(b => b.className);
    return { edges: [box.top, innerWidth - box.right, innerHeight - box.bottom, box.left],
      overflow: panel.scrollWidth - panel.clientWidth, blocked, scrollY };
  });
  console.log(name, metrics);
  await captureScreenshot(page, folder, name + '.png', { description, fullPage: false });
  expect(metrics.edges[0]).toBeGreaterThanOrEqual(34);
  expect(Math.min(...metrics.edges.slice(1))).toBeGreaterThanOrEqual(14);
  expect(metrics.scrollY).toBe(0);
  expect(metrics.overflow).toBeLessThanOrEqual(1);
  expect(metrics.blocked).toEqual([]);
}

for (const [width, height] of [[390,844], [1440,900], [375,667], [430,932]]) {
  test.describe(String(width), () => {
    const touch = width < 720;
    test.use({ viewport: { width, height }, hasTouch: touch });
    test('[Req 15-B/J/K/M, 14-I] H3 all field paths preserve the active game', async ({ page, request }) => {
      page.setDefaultTimeout(6000);
      if (width === 375) await page.emulateMedia({ reducedMotion: 'reduce' });
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      await resetDevDb(request);
      const { sessionKey } = await createSession(request, { username: 'grove', name: 'Grove' });
      const get = route => api(request, sessionKey, route);
      await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
      const run = await api(request, sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
      const before = await get('/api/game-run/' + run.id);
      const player = (await get('/api/bootstrap')).player;
      await page.addInitScript(key => {
        localStorage.setItem('sessionKey', key);
        window.Telegram = { WebApp: { BackButton: {
          onClick(fn) { window.back = fn; }, offClick() { window.back = null; },
          show() {}, hide() {}
        } } };
      }, sessionKey);
      page.on('request', r => {
        const route = new URL(r.url()).pathname;
        if (r.method() !== 'GET' && route.startsWith('/api/') && route !== '/api/settings') writes.push(route);
      });
      await openPilot(page);
      const stage = page.getByTestId('home-field-stage');
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 24px; --tg-safe-area-inset-bottom: 12px; --tg-content-safe-area-inset-left: 4px; --tg-safe-area-inset-right: 4px; }' });
      const dialog = page.getByRole('dialog');
      const close = dialog.locator(':scope > header button');
      const menu = page.getByTestId('field-menu');
      const activate = node => touch ? node.tap() : node.click();
      const read = () => stage.evaluate(el => {
        const game = el.fieldGame;
        const scene = game.scene.scenes[0];
        return { same: game === window.initialGame, paused: game.isPaused, foot: scene.walk.foot,
          count: game.scene.scenes.length, target: scene.walk.target };
      });
      await stage.evaluate(el => { window.initialGame = el.fieldGame; });
      const initial = await read();
      expect(initial).toMatchObject({ count: 1, same: true, target: null, paused: false });
      for (const lang of width === 375 ? ['ru'] : ['ru','en']) {
        const prefix = width + '-' + lang + '-';
        await activate(menu);
        if (lang === 'en') {
          const saved = page.waitForResponse('**/api/settings');
          await activate(dialog.getByText('EN', { exact: true }));
          expect((await saved).ok()).toBe(true);
        }
        await capture(page, prefix + 'menu', 'Field menu, seven destinations, languages and logout');
        await activate(close);
        await expect(menu).toBeFocused();
        for (const [name, [selector, ru, en]] of Object.entries(paths)) {
          const nested = !['squad','wallet','notifications'].includes(name);
          if (nested) await activate(menu);
          const origin = page.getByTestId('field-' + name);
          await expect(origin).toBeInViewport({ ratio: 1 });
          await activate(origin);
          await expect(dialog).toHaveAccessibleName(lang === 'ru' ? ru : en);
          await expect(close).toBeFocused();
          const content = dialog.locator(selector).first();
          await expect(content).toBeVisible();
          if (name === 'wallet') {
            const balances = dialog.locator('[data-page=wallet] .field-values');
            const widths = await balances.evaluate(row => [...row.children].map(cell =>
              cell.getBoundingClientRect().width / row.getBoundingClientRect().width));
            expect(widths).toHaveLength(2);
            for (const share of widths) expect(share).toBeCloseTo(0.5, 1);
          }
          if (name === 'shop') {
            await expect(dialog.locator('.skin-command .squad-gold')).toContainText(lang === 'ru' ? 'Проверить цену' : 'Check price');
            await activate(page.getByTestId('catalog-frames'));
            await expect(dialog.locator('.catalog .recap-frame')).toHaveCount(3);
            await expect(dialog.locator('.catalog .squad-gold')).toHaveCount(0);
            await activate(content.locator('.catalog-view'));
            const sample = dialog.locator('.catalog-preview .catalog-sample .recap-trim.loaded');
            await expect(sample).toHaveAttribute('data-art', 'C');
            await expect(dialog.locator('.frame-choices button')).toHaveCount(3);
            await activate(dialog.locator('[data-choice=A]'));
            await activate(dialog.locator('[data-result=loss]'));
            await expect(sample).toHaveAttribute('data-art', 'A');
            await expect(dialog.locator('.frame-status')).toContainText(/Только примерка|Preview only/);
            await expect(dialog.locator('.catalog-preview .catalog-win img')).toHaveAttribute('src', /eliminated/);
            await expect(page.getByTestId('frame-action')).toHaveCount(0);
            await capture(page, prefix + 'frame-preview', 'Frame preview');
            await close.click();
            await expect(content.locator('.catalog-view')).toBeFocused();
            await expect(content).toContainText(lang === 'ru' ? 'Грибная кромка' : 'Mushroom Edge');
          }
          if (name === 'friends') await expect(content).toHaveText(player.friendCode);
          if (name === 'notifications') await expect(content).toContainText(/Здесь появятся вызовы друзей|Challenges from friends will appear here/);
          if (name === 'squad') await expect(dialog.locator(selector)).toHaveCount(6);
          await capture(page, prefix + name, en + ' above the paused field with a saved solo game');
          if (name === 'wiki' || name === 'recipes') {
            await activate(content);
            await expect(dialog.locator(name === 'wiki' ? '.wiki-detail' : '.book-paper:visible [data-testid=book-artifact]')).toBeVisible();
            await expect(dialog.locator('.wiki-back-button, .artifact-catalog-detail-close:visible')).toHaveCount(0);
            await capture(page, prefix + name + '-detail', en + ' detail inside the same window');
            if (name === 'recipes') {
              const ingredient = dialog.locator('.book-paper:visible [data-testid=book-ingredients] button').first();
              await expect(ingredient).toHaveAccessibleName(/.+/);
              await activate(ingredient);
              await expect(dialog.locator('[data-page=artifact]:visible')).toHaveCount(1);
              await page.goBack();
              await expect(ingredient).toBeFocused();
            }
            await page.goBack();
            await expect(content).toBeFocused();
          }
          if (name === 'settings') {
            const saved = page.waitForResponse('**/api/settings');
            await activate(content);
            expect((await saved).ok()).toBe(true);
          }
          if (name === 'wallet' && width === 375) {
            await page.setViewportSize({ width: 667, height: 375 });
            await expect(close).toBeInViewport({ ratio: 1 });
            await page.setViewportSize({ width, height });
            await expect(dialog).toHaveCSS('animation-name', 'none');
          }
          await page.keyboard.press('ArrowRight');
          expect(await read()).toEqual({ ...initial, paused: true });
          if (name === 'notifications') {
            await origin.evaluate(el => el.addEventListener('focus', () => {
              const b = el.getBoundingClientRect();
              window.bellVisibleOnFocus = getComputedStyle(el.closest('.field-hud')).opacity === '1' &&
                el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
            }, { once: true }));
          }
          if (lang === 'en') await page.evaluate(() => window.back());
          else if (width === 375) await activate(close);
          else await page.keyboard.press('Escape');
          await expect(origin).toBeFocused();
          if (name === 'notifications') expect(await page.evaluate(() => window.bellVisibleOnFocus)).toBe(true);
          if (nested) await page.goBack();
          await expect(nested ? menu : origin).toBeFocused();
          await expect(dialog).toHaveCount(0);
          expect(await read()).toEqual(initial);
          await expect(page.getByTestId('field-action')).toHaveAccessibleName(/К арене|To the arena/);
          expect(await get('/api/game-run/' + run.id)).toEqual(before);
          expect(writes).toEqual([]);
        }
      }
      await activate(page.getByTestId('field-squad'));
      const role = page.locator('.squad-summary > span').first();
      await expect(role).toBeVisible();
      await expect(role).not.toHaveText(/^(defensive|control|aggressive|balanced)$/);
      await assertImagesLoaded(page);
      await captureScreenshot(page, folder, width + '-squad.png', { description: 'First round in Squad', fullPage: false });
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('field-squad')).toBeFocused();
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await activate(page.getByTestId('field-action'));
      await expect(page.getByTestId('arena-road')).toBeVisible();
      await page.getByTestId('field-action').press('Enter');
      await waitForPrepReady(page);
      expect(new URL(page.url()).pathname).toBe('/game-run/' + run.id);
      expect(writes).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test('[Req 15-J/M] retry a failed list, article and wallet without leaving Home', async ({ page, request }) => {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, {});
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  for (const route of ['**/api/leaderboard', '**/api/wiki/characters/*', '**/api/wallet/bundles*']) {
    await page.route(route, r => r.abort(), { times: 1 });
  }
  await openPilot(page);
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const canvas = await stage.locator('canvas').elementHandle();
  const retry = page.getByRole('button', { name: 'Повторить', exact: true });
  await page.getByTestId('field-wallet').click();
  await retry.click();
  await expect(page.locator('.home-wallet-bundle').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-leaderboard').click();
  await retry.click();
  await expect(page.locator('.leaderboard-row').first()).toBeVisible();
  await page.goBack();
  await page.getByTestId('field-wiki').click();
  await page.locator('.book-column:visible .book-row').first().click();
  await retry.click();
  await expect(page.locator('.wiki-detail')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.goBack();
  await expect(page.getByTestId('field-menu')).toBeFocused();
  expect(await canvas.evaluate(c => c.isConnected)).toBe(true);
});

test('[Req 15-B/J/K] H3a woodland menu focus and narrow touch targets', async ({ browser, request, baseURL }) => {
  await resetDevDb(request);
  const user = await createSession(request, {});
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' });
  try {
    await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
    await openPilot(page);
    await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
    const menu = page.getByTestId('field-menu');
    await menu.tap();
    const dialog = page.getByRole('dialog');
    const close = dialog.locator(':scope > header button');
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS('outline-style', 'none');
    await expect(dialog).toHaveCSS('animation-name', 'none');
    await captureScreenshot(page, folder, 'menu-touch.png', {
      description: 'Menu after tap with focus on Close', fullPage: false
    });
    const menuEntries = Object.keys(paths).slice(3);
    await expect(dialog.locator('img')).toHaveCount(menuEntries.length);
    await expect(page.getByTestId('home-field-classic')).toHaveCount(0);
    for (const viewport of [{ width: 375, height: 667 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      const rects = [];
      for (const control of await dialog.getByRole('button').all()) {
        await expect(control).toBeInViewport({ ratio: 1 });
        const rect = await control.boundingBox();
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
        for (const prev of rects) {
          expect(prev.x + prev.width <= rect.x || rect.x + rect.width <= prev.x ||
            prev.y + prev.height <= rect.y || rect.y + rect.height <= prev.y).toBe(true);
        }
        rects.push(rect);
      }
      await assertNoHorizontalOverflow(page);
    }
    for (const key of [...menuEntries, 'RU', 'EN', 'logout', 'close']) {
      await page.keyboard.press('Tab');
      const item = ['RU','EN'].includes(key) ? dialog.getByText(key, { exact: true })
        : key === 'close' ? close : page.getByTestId('field-' + key);
      await expect(item).toBeFocused();
      await expect(item).toHaveCSS('outline-width', '2px');
    }
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(menu).toHaveCSS('outline-width', '2px');
    await menu.click();
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS('outline-style', 'none');
    await close.click();
    await expect(menu).toBeFocused();
    await expect(menu).toHaveCSS('outline-style', 'none');
  } finally {
    await page.close();
  }
});
