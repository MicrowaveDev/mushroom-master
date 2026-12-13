import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-d/raw/screenshots');
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

async function open(page, request, { size = 'mobile', active, locked, empty } = {}) {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6404, username: 'controls', name: 'Controls' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    const b = json.data;
    if (empty) b.activeCharacterId = b.activeMushroomId = null;
    b.battleLimit = { used: locked ? 10 : 3, limit: 10 };
    b.wallet = { ...b.wallet, balances: { soft_coin: 29 } };
    Object.assign(b.progression.thalla, { level: 4, mycelium: 17, progressionCurrency: 17, wins: 6 });
    b.activeGameRuns = [{ id: 13, mushroomId: 'another' }];
    if (active) b.activeGameRuns.push({ id: 42, mushroomId: 'thalla', completedRounds: 2 });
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
    // Initial auth sends unselected accounts to onboarding. Exercise Home via history.
    await expect(page.getByRole('heading', { name: 'Добро пожаловать, боец' })).toBeVisible();
    await page.evaluate(() => {
      history.pushState({}, '', '/home?field=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  }
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 12000 });
  const requests = [];
  page.on('request', r => { if (r.url().includes('/api/')) requests.push(new URL(r.url()).pathname); });
  return {
    stage, requests, action: page.getByTestId('field-action'), gate: page.getByTestId('gate-arena'),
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
    const { stage, action, gate, calls, requests, entry } = await open(page, request, { size, active });
    await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 18px; --tg-safe-area-inset-bottom: 20px; }' });
    await expect(page.locator('.field-hero')).toContainText('Тхалла');
    await expect(page.locator('.field-hero small')).toHaveText('Уровень 4 · ' + (active ? 'Забег начат' : 'Новый забег'));
    await expect(page.locator('.field-info b')).toHaveText(['17', '29', '3 / 10']);
    await expect(action).toHaveText(active ? 'Продолжить' : 'Войти на арену');
    await expect(gate).toHaveAccessibleName(await action.innerText());
    const boxes = [];
    for (const node of [page.getByTestId('gate-arena'), page.getByTestId('gate-journey'), page.locator('.field-hero'), page.locator('.field-info .field-values'),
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
    await expect(action).toBeDisabled();
    await expect(action).toHaveText('Запуск…');
    await gate.press('Space');
    await entry();
    const expected = active ? { type: 'resume-run', heroId: 'thalla', run: expect.objectContaining({ id: 42 }) }
      : { type: 'start-run', heroId: 'thalla', mode: 'solo' };
    expect(await calls()).toEqual([expected]);
    await page.evaluate(() => window.fail());
    await expect(action).toHaveText(/Попробовать снова/);
    await action.click();
    expect(await calls()).toEqual([expected, expected]);
    await page.evaluate(() => window.finish());
    await expect(action).toBeEnabled();
    await gate.click();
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
    const toggle = page.locator('[aria-controls="field-stats"]');
    await toggle.click();
    await expect(page.locator('#field-stats b')).toHaveText(['6','0','0']);
    await expect(page.locator('#field-stats button')).toBeInViewport({ ratio: 1 });
    await capture(page, 'stats-' + size, 'Expanded statistics drawer above the action buttons.');
    const saved = page.waitForResponse('**/api/settings');
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await saved;
    expect(await canvas.evaluate(c => c.isConnected)).toBe(true);
    expect(await foot()).toEqual(moved);
    await expect(toggle).toHaveText('Stats');
    await expect(page.locator('.field-hero')).toContainText('Thalla');
    await expect(page.locator('.field-values').first()).toContainText('Battle limit');
    await expect(page.getByTestId('field-action')).toHaveText('Enter Arena');
    await expect(page.getByTestId('gate-journey')).toHaveText('Journey');
    requests.length = 0;
    await page.getByTestId('gate-journey').press('Space');
    const modal = page.getByRole('dialog');
    await expect(modal).toContainText('Journey is under construction');
    await modal.getByRole('button').click({ trial: true });
    await capture(page, 'journey-' + size, 'Localized Journey dialog above the open drawer.');
    await page.evaluate(() => window.back());
    await expect(modal).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => window.shown)).toBe(true);
    await page.evaluate(() => window.back());
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => window.shown)).toBe(false);
    await toggle.click();
    await page.locator('#field-stats button').click();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(await calls()).toEqual([]);
    expect(requests).toEqual([]);
    await page.getByTestId('home-field-classic').click();
    expect(await page.evaluate(() => window.back)).toBeNull();
  });
}

test('[Req 15-A] [Req 15-E] no selection opens the classic picker', async ({ page, request }) => {
  const { action, calls, entry } = await open(page, request, { empty: true });
  await expect(action).toHaveText('Выбери гриб');
  await entry(null);
  await expect(page.locator('.home-mushroom-row').first()).toBeFocused();
  await page.getByTestId('home-field-reopen').click();
  await action.press('Enter');
  await expect(page.locator('.home-mushroom-row').first()).toBeFocused();
  expect(await calls()).toEqual([]);
});

for (const active of [false, true]) {
  test('[Req 15-D] daily cap suppresses both paths, active=' + active, async ({ page, request }) => {
    const { stage, action, gate, calls, entry, requests } = await open(page, request, { locked: true, active });
    await expect(action).toBeDisabled();
    await expect(gate).toBeDisabled();
    await expect(gate).toHaveAccessibleName('Дневной лимит исчерпан');
    await expect(action).toHaveText('Дневной лимит исчерпан');
    await expect(page.locator('.field-info b').last()).toHaveText('10 / 10');
    await capture(page, 'locked-' + (active ? 'active' : 'new'), 'Daily limit locks the portal and shortcut.');
    await simultaneous(stage, action);
    await expect(page.getByRole('dialog')).toContainText('Сегодня нельзя');
    await page.keyboard.press('Escape');
    await entry();
    await expect(page.getByRole('dialog')).toContainText('Сегодня нельзя');
    await page.keyboard.press('Escape');
    expect(await calls()).toEqual([]);
    expect(requests).toEqual([]);
    await page.getByTestId('home-field-classic').click();
    const classic = page.locator('.home-roster-action-buttons .primary');
    if (active) {
      await expect(classic).toBeEnabled();
      await expect(classic).toHaveText('Продолжить игру');
    } else await expect(classic).toBeDisabled();
  });
}
