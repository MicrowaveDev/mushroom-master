import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-h2/raw/windows');
async function visit(page, request) {
  await resetDevDb(request);
  const user = await createSession(request, { name: 'Meadow', username: 'meadow' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey', key);
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { window.back = fn; }, offClick() { window.back = null; },
      show() { window.shown = true; }, hide() { window.shown = false; }
    } } };
  }, user.sessionKey);
  await page.goto('/home?field=1');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  return stage;
}

async function shot(page, name) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const metrics = await dialog.evaluate(el => {
    const buttons = [...el.querySelectorAll('button')].filter(b => b.getClientRects().length);
    const box = el.getBoundingClientRect();
    return {
      width: box.width, edges: [box.top, innerWidth - box.right, innerHeight - box.bottom, box.left],
      overflow: [el, ...el.querySelectorAll('.field-panel, .field-scroll, .profile-screen')]
        .filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.className),
      blocked: buttons.filter(b => {
        const r = b.getBoundingClientRect();
        return r.height < 46 || r.width < 46 || !b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
      }).map(b => b.outerHTML.slice(0, 120)),
      scrollY
    };
  });
  console.log(name, metrics);
  expect(metrics.overflow).toEqual([]);
  expect(metrics.blocked).toEqual([]);
  expect(metrics.scrollY).toBe(0);
  expect(metrics.edges[0]).toBeGreaterThanOrEqual(34);
  expect(Math.min(...metrics.edges.slice(1))).toBeGreaterThanOrEqual(14);
  const width = page.viewportSize().width;
  expect(metrics.width).toBe(Math.min(width - 28, name.includes('menu') ? 460 : 520));
  await captureScreenshot(page, shots, name + '.png', { description: 'H2 ' + name, fullPage: false });
}

for (const touch of [true, false]) {
  test.describe(touch ? 'sheet' : 'panel', () => {
    test.beforeEach(async ({ page }) => { page.setDefaultTimeout(7000); });
    test.use({ hasTouch: touch, viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    test('[Req 15-B/J/K] profile, statistics and detail return to the same field', async ({ page, request }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const stage = await visit(page, request);
      const menu = page.getByTestId('field-menu');
      const profile = page.getByTestId('field-profile');
      const dialog = page.getByRole('dialog');
      const close = dialog.locator(':scope > header button');
      const activate = node => touch ? node.tap() : node.press('Enter');
      const prefix = touch ? 'mobile' : 'desktop';
      await page.addStyleTag({ content: ':root { --tg-safe-area-inset-top: 8px; --tg-content-safe-area-inset-top: 16px; --tg-safe-area-inset-bottom: 12px; --tg-content-safe-area-inset-left: 4px; --tg-safe-area-inset-right: 4px; }' });
      for (const lang of ['ru', 'en']) {
        await page.waitForFunction(el => el.fieldGame.scene.scenes[0].children.getByName('player').alpha === 1, await stage.elementHandle());
        await activate(menu);
        await expect(close).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByTestId('home-field-classic')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        if (lang === 'en') {
          const saved = page.waitForResponse('**/api/settings');
          await activate(dialog.getByText('EN', { exact: true }));
          await saved;
        }
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await shot(page, prefix + '-' + lang + '-menu');
        await activate(profile);
        await expect(close).toBeFocused();
        await expect(dialog.locator('.profile-header')).toContainText(/meadow/i);
        await expect(dialog.locator('.profile-characters--empty')).toHaveText(lang === 'ru' ? 'Боёв пока нет' : 'No battles yet');
        await expect(dialog.locator('.field-record button[aria-pressed]')).toHaveCount(4);
        await shot(page, prefix + '-' + lang + '-profile');
        const awards = page.getByTestId('journal-Awards');
        await activate(awards);
        const scroll = dialog.locator('.field-scroll:visible');
        await expect(scroll.locator('details').first()).toBeVisible();
        await scroll.locator('details summary').nth(1).click();
        const y = await scroll.evaluate(el => (el.scrollTop = 240, el.scrollTop));
        expect(y).toBeGreaterThan(100);
        const tabs = dialog.locator('.field-record button[aria-pressed]');
        await activate(tabs.first());
        const journey = dialog.locator('#field-stats .journal-path');
        await captureScreenshot(page, shots, prefix + '-' + lang + '-stats.png', { fullPage: false, description: 'Profile Stats tab' });
        await activate(journey);
        await expect(dialog.locator('#field-message')).toBeVisible();
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await captureScreenshot(page, shots, prefix + '-' + lang + '-journey.png', { fullPage: false, description: 'Journey inside the same dialog' });
        await page.goBack();
        await expect(journey).toBeFocused();
        await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
        await activate(awards);
        await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBe(y);
        await page.evaluate(() => window.back());
        await expect(profile).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toBeFocused();
        await expect(dialog).toHaveCount(0);
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await activate(menu);
      await page.setViewportSize(touch ? { width: 375, height: 667 } : { width: 1280, height: 800 });
      await expect(dialog).toHaveCSS('animation-name', 'none');
      await shot(page, prefix + '-small-menu');
      await activate(profile);
      await shot(page, prefix + '-small-profile');
      await page.reload();
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await expect(dialog).toHaveCount(0);
      await page.goto('/profile');
      await expect(page.locator('.profile-header')).toContainText(/meadow/i);
      await expect(stage).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}

test('[Req 15-G/K] ten interrupted journeys cannot trigger a stale portal or duplicate the scene', async ({ page, request }) => {
  const stage = await visit(page, request);
  const starts = [];
  page.on('request', r => { if (r.url().includes('game-run/start')) starts.push(r.method()); });
  const menu = page.getByTestId('field-menu');
  await stage.evaluate(el => {
    window.originalGame = el.fieldGame;
    el.steps = 0;
    el.fieldGame.scene.scenes[0].events.on('postupdate', () => el.steps++);
  });
  const read = () => stage.evaluate(el => {
    const game = el.fieldGame;
    const scene = game.scene.scenes[0];
    return { same: game === window.originalGame, count: game.scene.scenes.length,
      paused: game.isPaused, steps: el.steps, foot: { ...scene.walk.foot }, target: scene.walk.target };
  });
  await page.getByTestId('gate-arena').click();
  await expect.poll(async () => (await read()).target).toBeTruthy();
  for (let i = 0; i < 10; i++) {
    await menu.click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    if (!i) await captureScreenshot(page, shots, 'freeze-1.png', { fullPage: false, description: 'Stopped Arena walk' });
    const stopped = await read();
    expect(stopped).toMatchObject({ same: true, count: 1, paused: true, target: null });
    await stage.evaluate(el => {
      document.dispatchEvent(new Event('visibilitychange'));
      const game = el.fieldGame;
      game.events.emit('field-target', { gate: 'arena', requestId: 100 });
      game.events.emit('field-entry', { heroId: 'thalla', gate: 'arena' });
      el.closest('.field-shell').querySelector('.field-main').focus();
    });
    await page.keyboard.press('ArrowRight');
    if (!i) {
      await page.waitForTimeout(350);
      await captureScreenshot(page, shots, 'freeze-2.png', { fullPage: false, description: 'Same foot and pose after 350 ms' });
    }
    await page.getByTestId('field-profile').click();
    await expect(page.locator('dialog :focus')).toHaveCount(1);
    await expect(page.locator('.profile-header')).toBeVisible();
    expect(await read()).toEqual(stopped);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-profile')).toBeFocused();
    if (i % 3 === 0) await page.goBack();
    else if (i % 3 === 1) await page.evaluate(() => { window.back(); window.back(); });
    else await page.getByRole('dialog').locator('header button').click();
    await expect(menu).toBeFocused();
    await expect.poll(async () => (await read()).steps).toBeGreaterThan(stopped.steps);
    expect(await read()).toMatchObject({ foot: stopped.foot, paused: false, target: null });
    await expect(stage.locator('canvas')).toHaveCount(1);
    console.log('cycle', i + 1, stopped, 'resumed', (await read()).steps);
  }
  expect(starts).toEqual([]);
});

test('[Req 15-L] profile during lazy loading pauses the new scene until dismissal', async ({ page, request }) => {
  const release = Promise.withResolvers();
  await page.route(/\/assets\/mountField-[\w-]+\.js/, async route => {
    await release.promise;
    await route.continue();
  });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    Object.assign(json.data.progression.thalla, { wins: 6, level: 4 });
    await route.fulfill({ response, json });
  });
  const ready = visit(page, request);
  try {
    await page.getByTestId('field-menu').click({ timeout: 4500 });
    await page.getByTestId('field-profile').click();
    await expect(page.locator('dialog .profile-character-name')).toHaveText('Тхалла');
    await expect(page.locator('#field-stats b').first()).toHaveText('6');
  } finally {
    release.resolve();
  }
  const stage = await ready;
  expect(await stage.evaluate(el => el.fieldGame.isPaused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-profile')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-menu')).toBeFocused();
  expect(await stage.evaluate(el => el.fieldGame.isPaused)).toBe(false);
});
