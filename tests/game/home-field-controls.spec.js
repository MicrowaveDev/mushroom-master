import { overrideField } from './qa-conditions.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, captureScreenshot } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-g3/raw/controls');
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

async function open(page, request, { size = 'mobile', active, empty } = {}) {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6404, username: 'controls', name: 'Controls' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = active && await api(request, user.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { roots: false });
    const b = json.data;
    if (empty) b.activeCharacterId = b.activeMushroomId = null;
    // A cached response from before the cap was removed must not lock field actions.
    b.battleLimit = { used: 10, limit: 10 };
    b.wallet = { ...b.wallet, balances: { soft_coin: 29 } };
    Object.assign(b.progression.thalla, { level: 4, mycelium: 17, progressionCurrency: 17, wins: 6 });
    b.activeGameRuns.unshift({ id: 13, mushroomId: 'another' });
    await route.fulfill({ response, json });
  });
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey', key);
    window.calls = [];
    window.fieldMock = intent => new Promise((resolve, reject) => {
      window.calls.push(intent);
      window.finish = resolve;
      window.fail = () => reject(new Error('mock rejection'));
    });
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { window.back = fn; },
      offClick(fn) { if (window.back === fn) window.back = null; },
      show() { window.shown = true; },
      hide() { window.shown = false; }
    } } };
  }, user.sessionKey);
  await page.setViewportSize(sizes[size]);
  await page.goto('/home?field=1');
  if (empty) {
    // Initial auth sends unselected accounts to selection. Exercise Home via history.
    await expect(page.getByRole('heading', { name: 'Выбери бойца' })).toBeVisible();
    await page.evaluate(() => {
      history.pushState({}, '', '/home?field=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  }
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 12000 });
  const requests = [];
  page.on('request', r => {
    const path = new URL(r.url()).pathname;
    if (r.method() === 'GET' && path === '/api/friends/challenges') return; // Bell refresh.
    if (path.startsWith('/api/')) requests.push(path);
  });
  return {
    stage, requests, run, action: page.getByTestId('field-action'), gate: page.getByTestId('gate-arena'),
    calls: () => page.evaluate(() => window.calls),
    entry: (heroId = 'thalla') => stage.evaluate((el, heroId) =>
      el.fieldGame.events.emit('field-entry', { gate: 'arena', heroId, requestId: 1 }), heroId)
  };
}

// A native Enter click and the gate event run synchronously in one turn.
async function simultaneous(stage, button) {
  await stage.evaluate(el => document.addEventListener('click', () => {
    el.fieldGame.events.emit('field-entry', { gate: 'arena', requestId: 2, heroId: 'thalla' });
  }, { once: true }));
  await button.press('Enter');
}

async function capture(page, name, description) {
  await captureScreenshot(page, shots, name + '.png', { description });
}

for (const size of Object.keys(sizes)) {
  test('[Req 15-B] [Req 15-C] [Req 15-G] [Req 15-K] HUD and simultaneous Arena actions ' + size, async ({ page, request }) => {
    const active = size === 'desktop';
    const { stage, action, gate, calls, requests, entry, run } = await open(page, request, { size, active });
    await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 18px; --tg-safe-area-inset-bottom: 20px; }' });
    await expect(page.locator('.field-hero')).toContainText('Тхалла');
    await expect(page.locator('.field-hero small')).toHaveText('Уровень 4');
    await expect(page.locator('.field-info b')).toHaveText(['17', '29']);
    await expect(action).toHaveAccessibleName('К арене');
    await expect(gate).toHaveAccessibleName(await action.locator('#field-command').innerText());
    const boxes = [];
    for (const node of [page.getByTestId('gate-arena'), page.getByTestId('gate-journey'), page.locator('.field-hero'), page.locator('.field-info .field-values'), page.getByTestId('field-notifications'), page.getByTestId('field-menu'),
      ...await page.locator('.field-actions button').all()]) {
      await expect(node).toBeInViewport({ ratio: 1 });
      await node.click({ trial: true });
      const b = await node.boundingBox();
      expect(b.height).toBeGreaterThanOrEqual(44);
      for (const a of boxes) expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      boxes.push(b);
    }
    expect(await page.evaluate(() => [scrollY, document.documentElement.scrollWidth > innerWidth])).toEqual([0, false]);
    await capture(page, 'hud-' + size, 'Selected Thalla, level and balances with Telegram insets and the direct Arena action.');
    await entry('another');
    expect(await calls()).toEqual([]);
    await simultaneous(stage, active ? gate : action);
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await expect(action).toBeDisabled();
    await expect(action).toHaveAccessibleName('Запуск…');
    await page.keyboard.press('Space');
    await entry();
    const expected = active ? { type: 'resume-run', heroId: 'thalla', run: expect.objectContaining({ id: run.id }) }
      : { type: 'start-run', heroId: 'thalla', mode: 'solo' };
    expect(await calls()).toEqual([expected]);
    await page.evaluate(() => window.fail());
    await expect(action).toHaveAccessibleName(/Попробовать снова/);
    await expect(action).toBeInViewport({ ratio: 1 });
    await capture(page, 'retry-' + size, 'Retry after a rejected Arena request.');
    if (size === 'mobile') {
      await page.setViewportSize({ width: 568, height: 320 });
      const inset = await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 54px; }' });
      await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(568);
      await expect(action).toBeInViewport({ ratio: 1 });
      expect((await action.boundingBox()).height).toBeLessThanOrEqual(44);
      for (const id of ['arena-road-back', 'field-menu']) {
        const target = page.getByTestId(id);
        await target.click({ trial: true });
        expect((await target.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
      await capture(page, 'retry-short', 'Landscape retry and road controls inside Telegram insets.');
      await inset.evaluate(node => node.remove());
      await page.setViewportSize(sizes[size]);
    }
    await action.click();
    expect(await calls()).toEqual([expected, expected]);
    await page.evaluate(() => window.finish());
    await expect(action).toBeEnabled();
    await action.click();
    await expect.poll(calls).toEqual([expected, expected, expected]);
    await page.evaluate(() => window.finish());
    expect(requests).toEqual([]);
  });

  test('[Req 15-F] [Req 15-J] [Req 15-M] localized drawer, Journey and Telegram Back ' + size, async ({ page, request }) => {
    const { stage, requests, calls } = await open(page, request, { size });
    const canvas = await stage.locator('canvas').elementHandle();
    const foot = () => stage.evaluate(el => ({ ...el.fieldGame.scene.scenes[0].walk.foot }));
    const start = await foot();
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await foot()).x).toBeLessThan(start.x - 12);
    await page.keyboard.up('ArrowLeft');
    const moved = await foot();
    const toggle = page.getByTestId('field-menu');
    async function openStats() {
      await toggle.press('Space');
      await page.getByTestId('field-profile').click();
      await expect(page.getByTestId('journal-Overview')).toHaveAttribute('aria-pressed', 'true');
    }
    await openStats();
    await expect(page.locator('#field-stats b')).toHaveText(['6','0','0']);
    await expect(page.locator('#field-stats .journal-path')).toBeInViewport({ ratio: 1 });
    await capture(page, 'stats-' + size, 'Expanded statistics drawer above the action buttons.');
    await expect(page.locator('#field-stats')).toContainText('Нет активного забега');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-profile')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    const menu = page.getByTestId('field-menu');
    await menu.press('Enter');
    await capture(page, 'menu-' + size, 'Menu with language, logout and close.');
    const saved = page.waitForResponse('**/api/settings');
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await saved;
    expect(await canvas.evaluate(c => c.isConnected)).toBe(true);
    expect(await foot()).toEqual(moved);
    await expect(menu).toHaveAccessibleName('Menu');
    await page.evaluate(() => window.back());
    await expect(menu).toBeFocused();
    await expect(page.locator('.app-header')).toBeHidden();
    await expect(page.locator('.field-hero')).toContainText('Thalla');
    await expect(page.getByTestId('field-action')).toHaveText('To the arena');
    await expect(page.getByTestId('field-action')).toHaveAccessibleName('To the arena');
    await expect(page.getByTestId('gate-journey')).toHaveText('Journey · Soon');
    requests.length = 0;
    await openStats();
    await expect(page.locator('#field-stats')).toContainText('Stats');
    await page.locator('#field-stats .journal-path').click();
    const modal = page.locator('dialog:has(#field-message)');
    await expect(modal).toContainText('Journey is under construction');
    await modal.getByRole('button', { name: 'Back to journal' }).click({ trial: true });
    await capture(page, 'journey-' + size, 'Journey detail inside the statistics window.');
    await page.evaluate(() => window.back());
    await expect(modal).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => window.shown)).toBe(true);
    await page.evaluate(() => window.back());
    await expect(page.getByTestId('field-profile')).toBeFocused();
    await page.evaluate(() => window.back());
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => window.shown)).toBe(false);
    await page.getByTestId('gate-journey').press('Space');
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(page.getByTestId('gate-journey')).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(await calls()).toEqual([]);
    expect(requests).toEqual([]);
    await page.getByTestId('field-menu').click();
    await expect(page.getByTestId('home-field-classic')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    expect(await page.evaluate(() => window.shown)).toBe(false);
  });
}

test('[Req 15-A] [Req 15-E] no selection opens Squad', async ({ page, request }) => {
  const { action, calls, entry } = await open(page, request, { empty: true });
  await expect(page.getByTestId('field-hint')).toHaveCount(0);
  await expect(page.getByTestId('field-ring')).toHaveCount(0);
  await expect(action).toHaveAccessibleName('Выбери гриб');
  await entry(null);
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await action.press('Enter');
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  expect(await calls()).toEqual([]);
});

for (const active of [false, true]) {
  test('[Req 1-H] [Req 15-D] stale usage allows Arena and static field, active=' + active, async ({ page, request }) => {
    const { stage, action, gate, calls, requests, run } = await open(page, request, { active });
    const size = active ? 'desktop' : 'mobile';
    await page.setViewportSize(active ? { width: 1280, height: 800 } : { width: 375, height: 667 });
    await expect(action).toHaveText('К арене');
    await expect(action).toBeEnabled();
    await expect(gate).toBeEnabled();
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    await capture(page, 'arena-' + size, 'Arena without a quota after ten starts.');
    await page.route(/arena_mushroom_arch\.png\?/, route => route.abort());
    await page.reload();
    await expect(page.getByTestId('field-static')).toBeVisible();
    await expect(action).toBeEnabled();
    await expect(action).toHaveText('К арене');
    await expect(page.getByTestId('field-wallet')).toBeVisible();
    await expect(page.locator('.home-limit-hint')).toHaveCount(0);
    await expect(action).toBeInViewport({ ratio: 1 });
    await assertImagesLoaded(page);
    await capture(page, 'static-' + size, 'Static field with wallet and no daily quota.');
    await page.evaluate(() => { delete window.fieldMock; });
    await action.click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    if (active) expect(new URL(page.url()).pathname).toBe('/game-run/' + run.id);
    expect(requests.filter(path => path === '/api/game-run/start')).toHaveLength(active ? 0 : 1);
    expect(await calls()).toEqual([]);
  });
}

test.describe('floating controls', () => {
  test.use({ hasTouch: true });
  test('[Req 15-G] [Req 15-M] controls isolate touch, captured drag, held keys and stale entries', async ({ page, request }) => {
    const { stage, entry, calls, gate, action } = await open(page, request);
    const menu = page.getByTestId('field-menu');
    const profile = page.locator('.field-hero');
    const snapshot = () => stage.evaluate(async el => {
      const scene = el.fieldGame.scene.scenes[0];
      for (let i = 0; i < 4; i++) await new Promise(resolve => requestAnimationFrame(resolve));
      return { ...scene.walk.foot, target: scene.walk.target, next: scene.walk.nextId };
    });
    await expect(page.getByTestId('gate-journey')).toHaveText('Путешествие · Скоро');
    await gate.tap();
    await menu.tap();
    const stopped = await snapshot();
    expect(stopped.target).toBeNull();
    await entry();
    await page.keyboard.press('Tab');
    await page.keyboard.down('ArrowRight');
    expect(await snapshot()).toEqual(stopped);
    await page.keyboard.up('ArrowRight');
    await page.touchscreen.tap(30, 200);
    await expect(menu).toBeFocused();
    for (const control of [menu, profile, action]) {
      await control.focus();
      await page.keyboard.down('w');
      expect(await snapshot()).toEqual(stopped);
      await page.keyboard.up('w');
    }
    const wallet = page.getByTestId('field-wallet');
    await wallet.tap();
    await expect(wallet).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(wallet).toBeFocused();
    await profile.tap();
    await entry();
    await page.keyboard.press('Escape');
    await expect(profile).toBeFocused();
    expect(await snapshot()).toEqual(stopped);
    await page.mouse.move(200, 530);
    await page.mouse.down();
    const box = await menu.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.move(120, 440);
    await page.mouse.up();
    const drag = await snapshot();
    expect(drag.target).toBeNull();
    expect(drag.next).toBe(stopped.next + 1);
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await snapshot()).x).toBeLessThan(drag.x);
    await menu.tap();
    const held = await snapshot();
    await page.keyboard.press('Escape');
    await page.keyboard.up('ArrowLeft');
    expect(await snapshot()).toEqual(held);
    expect(await calls()).toEqual([]);
    console.log('Control isolation', { stopped, drag, held });
  });
});
