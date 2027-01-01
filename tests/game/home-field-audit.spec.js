import { overrideField } from './qa-conditions.js';
import path from 'node:path';
import { test, expect } from './previous-meadow.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-g6/raw/audit');

async function visit(page, request) {
  await resetDevDb(request);
  const user = await createSession(request, {});
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
  const starts = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req.postDataJSON().mode);
  });
  await page.goto('/home?field=1');
  return starts;
}

for (const touch of [true, false]) test.describe(touch ? 'touch' : 'keyboard', () => {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  test.use({ viewport, hasTouch: touch });

  test('[Req 15-B] [Req 15-J] [Req 15-K] first five seconds through Arena return', async ({ page, request }) => {
    const id = name => page.getByTestId(name);
    const stage = id('home-field-stage');
    const hint = id('field-hint');
    const menu = id('field-menu');
    const action = id('field-action');
    const foot = () => stage.evaluate(el => ({ ...el.fieldGame.scene.scenes[0].walk.foot }));
    const activate = button => touch ? button.tap() : button.press('Enter');
    const starts = await visit(page, request);
    await expect(hint).toHaveText(touch ? 'Коснись травы, чтобы идти' : 'Кликни по траве или жми стрелки');
    const t0 = Date.now();
    const shot = async name => {
      const ms = Date.now() - t0;
      await captureScreenshot(page, shots, viewport.width + '-' + name + '.png',
        { description: name + ' · ' + ms + ' ms since prompt observation', preserveScroll: true });
      console.log(viewport.width, name, ms, await foot(), starts);
    };
    const at = ms => page.waitForTimeout(Math.max(0, t0 + ms - Date.now()));
    const origin = await foot();
    await shot('prompt');
    await at(1000);
    await shot('idle');
    expect(await foot()).toEqual(origin);
    await at(1500);
    if (touch) {
      const ring = await id('field-ring').boundingBox();
      await page.touchscreen.tap(ring.x + ring.width / 2, ring.y + ring.height / 2);
    } else await page.keyboard.down('ArrowRight');
    await expect(hint).toHaveCount(0);
    // Measure the first actual step, excluding PNG encoding and disk I/O.
    const axis = touch ? 'y' : 'x';
    await expect.poll(async () => (await foot())[axis]).toBeGreaterThan(origin[axis]);
    expect(Date.now() - t0).toBeLessThan(5000);
    await shot('step');
    if (!touch) await page.keyboard.up('ArrowRight');
    for (const second of [2, 3, 4, 5]) {
      await at(second * 1000);
      await shot(second + 's');
    }
    const moved = await foot();
    expect(starts).toEqual([]);

    if (!touch) {
      // Reach the first HUD control from the stage via native tab order.
      for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
      await expect(id('field-notifications')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(menu).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('.field-hero')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(id('field-wallet')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(action).toBeFocused();
      for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab');
      await expect(menu).toBeFocused();
    }
    await activate(menu);
    const en = page.getByRole('button', { name: 'EN', exact: true });
    await activate(en);
    await expect(en).toHaveAttribute('aria-pressed', 'true');
    await expect(action).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(action).toHaveAccessibleName('To the arena');
    expect(await foot()).toEqual(moved);
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(menu).toHaveAccessibleName('Menu');
    await expect(action).toHaveAccessibleDescription('');
    await expect(action).toHaveText('To the arena');
    await expect(hint).toHaveCount(0);
    await shot('reload');
    await activate(id('gate-journey'));
    await expect(page.getByRole('dialog')).toHaveAccessibleName(/Journey/);
    if (touch) await page.getByRole('button', { name: 'Close' }).tap();
    else await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(starts).toEqual([]);
    await activate(id('gate-arena'));
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    await page.goBack();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await expect(action).toHaveAccessibleName('To the arena');
    await expect(hint).toHaveCount(0);
    expect(starts).toEqual(['solo']);
    await shot('return');
    await activate(menu);
    await expect(id('home-field-classic')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(id('field-wallet')).toBeVisible();
    await expect(action).toHaveText('To the arena');
    await activate(action);
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    expect(starts).toEqual(['solo']);
  });
});

test('[Req 15-B] narrow balances stay legible through rotation', async ({ page, request }) => {
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { roots: false });
    json.data.wallet.balances.soft_coin = 987654321;
    json.data.progression.thalla.progressionCurrency = 123456789;
    await route.fulfill({ response, json });
  });
  await page.setViewportSize({ width: 320, height: 480 });
  const starts = await visit(page, request);
  const balances = page.locator('.field-info b');
  await expect(balances).toHaveText(['123456789', '987654321']);
  for (const [width, height] of [[320, 480], [480, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId('field-hint')).toBeVisible();
    await page.getByTestId('field-menu').click({ trial: true });
    await captureScreenshot(page, shots, width + '-balances.png', { description: 'Nine-digit balances after resize' });
    for (const value of await balances.all()) {
      await expect(value).toBeInViewport({ ratio: 1 });
      expect(await value.evaluate(el => el.getClientRects().length)).toBe(1);
    }
    await page.getByTestId('field-action').click({ trial: true });
  }
  expect(starts).toEqual([]);
});
