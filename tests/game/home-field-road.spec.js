import { overrideField } from './qa-conditions.js';
import { captureScreenshot } from './screenshot-capture.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';

async function openHome(page, request, { empty, active, still } = {}) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, {});
  if (!empty) await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = active && await api(request, sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey', key);
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { window.telegramBack = fn; },
      offClick(fn) { if (fn === window.telegramBack) window.telegramBack = null; },
      show() { window.backVisible = true; },
      hide() { window.backVisible = false; }
    } } };
  }, sessionKey);
  const starts = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req);
  });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { enabled: !still });
    await route.fulfill({ response, json });
  });
  await page.goto('/home');
  const id = name => page.getByTestId(name);
  if (still) await expect(id('field-static')).toBeVisible();
  else await expect(id('home-field-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 12000 });
  return { id, starts, run, action: id('field-action'), road: id('arena-road'), gate: id('gate-arena') };
}

test('[Req 15-C/G/K/M] walk, back stack and keyboard entry require a separate confirmation', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { id, starts, gate, road, action } = await openHome(page, request);
  await gate.click();
  await expect(road).toBeVisible({ timeout: 10000 });
  await expect(action).toBeFocused();
  await expect(action).toHaveText('Войти на арену');
  for (const name of ['gate-journey', 'gate-arena', 'base-open', 'field-retry', 'home-field-stage']) {
    await expect(id(name)).toBeHidden();
  }
  for (const name of ['field-menu', 'field-wallet', 'field-squad', 'field-notifications']) {
    await expect(id(name)).toBeVisible();
  }
  const back = id('arena-road-back');
  await expect(back).toHaveAccessibleName('На поляну');
  expect((await back.boundingBox()).x).toBeLessThan(40);
  await captureScreenshot(page, null, 'road-mobile.png', { fullPage: false, preserveScroll: true });
  await id('field-menu').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(id('field-menu')).toBeFocused();
  await expect(road).toBeVisible();
  expect(await page.evaluate(() => window.backVisible)).toBe(true);
  await page.evaluate(() => window.telegramBack());
  await expect(gate).toBeFocused();
  await gate.click();
  await expect(road).toBeVisible();
  await back.click();
  await expect(gate).toBeFocused();
  await gate.press('Enter');
  await expect(road).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(gate).toBeFocused();
  await action.click();
  await back.click();
  await expect(action).toBeFocused();
  await expect(road).toBeHidden();
  await action.click();
  await expect(road).toBeVisible();
  expect(starts).toHaveLength(0);
  await action.dblclick();
  await waitForPrepReady(page);
  expect(starts).toHaveLength(1);
});

test('[Req 15-C/L] static Home preserves the active run across system Back', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { id, starts, action, road, run } = await openHome(page, request, { still: true, active: true });
  await action.click();
  await expect(action).toHaveText('Продолжить забег');
  await expect(id('field-retry')).toBeHidden();
  await expect(id('gate-journey')).toBeHidden();
  await captureScreenshot(page, null, 'road-desktop.png', { fullPage: false, preserveScroll: true });
  await page.goBack();
  await expect(road).toBeHidden();
  await expect(id('field-retry')).toBeVisible();
  await action.click();
  await expect(road).toBeVisible();
  await action.click();
  await waitForPrepReady(page);
  await expect(page).toHaveURL('/game-run/' + run.id);
  expect(starts).toHaveLength(0);
});

test('[Req 15-E] picking a fighter from the gate opens the road without starting a run', async ({ page, request }) => {
  const { id, starts, action, gate, road } = await openHome(page, request, { empty: true });
  await gate.press('Enter');
  await id('squad-thalla').click();
  await id('squad-confirm').click();
  await expect(road).toBeVisible();
  await expect(action).toBeFocused();
  await expect(action).toHaveText('Войти на арену');
  await page.goBack();
  await expect(gate).toBeVisible();
  await expect(action).toHaveText('К арене');
  expect(starts).toHaveLength(0);
});

test('[Req 15-K] recover a lost start response without spending a second attempt', async ({ page, request }) => {
  const { action, starts, road } = await openHome(page, request);
  let committed;
  await page.route('**/api/game-run/start', async route => {
    const response = await route.fetch();
    committed = (await response.json()).data.id;
    await route.abort();
  });
  await page.route('**/api/bootstrap', route => route.abort(), { times: 1 });
  await action.click();
  await expect(road).toBeVisible();
  await action.click();
  await expect(action).toHaveText('Проверить забег');
  await expect(action).toBeFocused();
  await action.press('Enter');
  await waitForPrepReady(page);
  await expect(page).toHaveURL('/game-run/' + committed);
  expect(starts).toHaveLength(1);
});

test('[Req 15-A/M] switching fighters on the road preserves the road until Back', async ({ page, request }) => {
  const { action, starts, id, road } = await openHome(page, request, { active: true });
  await action.click();
  await expect(action).toHaveText('Продолжить забег');
  await id('field-squad').click();
  await id('squad-kirt').click();
  await id('squad-confirm').click();
  await expect(id('field-squad')).toBeFocused();
  await expect(road).toBeVisible();
  await expect(action).toHaveText('Войти на арену');
  await page.keyboard.press('Escape');
  await expect(road).toBeHidden();
  await expect(action).toBeFocused();
  await expect(id('field-squad')).toContainText('Кирт');
  expect(starts).toHaveLength(0);
});

test('[Req 15-B/C/K/M] Workshop menu returns to the meadow without abandoning the run', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { id, action, starts, road } = await openHome(page, request);
  await expect(id('field-squad')).toHaveAccessibleName(/Герои/);
  await expect(id('field-wallet')).toHaveAccessibleName(/Кошелёк/);
  await action.click();
  await expect(road).toBeVisible();
  const sprite = road.locator('.road-hero img');
  await sprite.evaluate(img => img.decode());
  const hero = await road.locator('.road-hero').boundingBox();
  expect(hero.y + hero.height)
    .toBeLessThan((await page.locator('.field-dock').boundingBox()).y);
  await action.press('Enter');
  await waitForPrepReady(page);
  const url = page.url();
  await id('workshop-menu').click();
  await expect(id('workshop-abandon')).toBeVisible();
  await id('workshop-home').click();
  await expect(road).toBeHidden();
  await action.click();
  await expect(action).toHaveText('Продолжить забег');
  await action.press('Enter');
  await waitForPrepReady(page);
  await expect(page).toHaveURL(url);
  expect(starts).toHaveLength(1);
});
