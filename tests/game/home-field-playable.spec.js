import path from 'node:path';
import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/home-field-e1/raw');
const start = '/api/game-run/start';
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

async function open(page, request) {
  await resetDevDb(request);
  const user = await createSession(request, {});
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const mutations = [];
  page.on('request', r => {
    const url = new URL(r.url()).pathname;
    if (url.startsWith('/api/game-run') && r.method() !== 'GET') mutations.push(url);
  });
  await page.goto('/home?field=1');
  await page.locator('.auth-more').click();
  await page.getByRole('button', { name: 'Локальная сессия' }).click();
  await expect(page).toHaveURL(/\/home\?field=1$/);
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
  const foot = () => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot);
  return { stage, foot, mutations, action: page.getByTestId('field-action'), gate: page.getByTestId('gate-arena') };
}

async function geometry(page) {
  const boxes = [];
  for (const node of [page.getByTestId('gate-arena'), page.getByTestId('gate-journey'),
    page.locator('.field-hero'), page.locator('.field-info .field-values'), page.getByTestId('field-notifications'), page.getByTestId('field-menu'), ...await page.locator('.field-actions button').all()]) {
    await expect(node).toBeInViewport({ ratio: 1 });
    await node.click({ trial: true });
    const b = await node.boundingBox();
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    for (const a of boxes) expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
      a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    boxes.push(b);
  }
  expect(await page.evaluate(() => [scrollY, document.documentElement.scrollWidth > innerWidth])).toEqual([0, false]);
}

for (const [size, viewport] of Object.entries(sizes)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch: size === 'mobile' });
    test('[Req 15-K] [Req 15-N] walk, start solo, resume and abandon', async ({ page, request }) => {
      const { stage, foot, mutations, action, gate } = await open(page, request);
      const shot = name => captureScreenshot(page, path.join(raw, 'screenshots'), size + '-' + name + '.png',
        { description: 'Authenticated field · ' + size + ' · ' + name });
      await geometry(page);
      expect(await foot()).toMatchObject(map.spawn);
      await shot('clean');
      const started = page.waitForResponse('**' + start);
      if (size === 'mobile') await gate.tap();
      else await gate.click();
      await expect.poll(async () => (await foot()).x).toBeGreaterThan(950);
      await shot('walk');
      await expect(page.getByTestId('arena-road')).toBeVisible();
      await page.getByTestId('field-action').press('Enter');
      const response = await started;
      expect(response.ok()).toBe(true);
      expect(response.request().postDataJSON()).toMatchObject({ mode: 'solo' });
      const { data: run } = await response.json();
      expect(run.mushroomId).toBe('thalla');
      await waitForPrepReady(page);
      const prep = '/game-run/' + run.id + '?field=1';
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(prep);
      await page.goBack();
      await expect(action).toHaveAccessibleName('К арене');
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await page.reload();
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await expect(action).toHaveAccessibleName('К арене');
      await shot('resume');
      await action.click();
      await expect(page.getByTestId('arena-road')).toBeVisible();
      await page.getByTestId('field-action').press('Enter');
      await waitForPrepReady(page);
      expect(page.url()).toContain(prep);
      const resumed = new URL(page.url()).pathname;
      expect(mutations).toEqual([start]);
      await page.getByTestId('workshop-menu').click();
      await page.getByTestId('workshop-abandon').click();
      await page.getByRole('button', { name: /abandon with penalty|покинуть со штрафом/i }).click();
      await expect(page.locator('.run-complete-card')).toBeVisible();
      // Hold the first public request so the previous bootstrap cannot
      // silently mount the field while Home is waiting for fresh data.
      const catalog = Promise.withResolvers();
      await page.route('**/api/app-config', route => catalog.resolve(route), { times: 1 });
      const refreshed = page.waitForResponse('**/api/bootstrap');
      // Measure the return to Home. The recap itself renders a mushroom
      // from /home-field/props (rewards.css) before the user presses Home.
      const assets = [];
      page.on('request', req => {
        const path = new URL(req.url()).pathname;
        if (path.startsWith('/home-field/')) assets.push(path);
      });
      await page.locator('.run-complete-card').getByRole('button', { name: /home|домой/i }).click();
      const route = await catalog.promise;
      await expect(page).toHaveURL(/\/home\?field=1$/);
      await expect(stage).toHaveCount(0);
      expect(assets).toEqual([]);
      await route.continue();
      const { data: b } = await (await refreshed).json();
      await expect(page).toHaveURL(/\/home\?field=1$/);
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      expect(assets).toHaveLength(14);
      expect(new Set(assets).size).toBe(14);
      expect(b.activeGameRuns).toEqual([]);
      expect(b.activeMushroomId).toBe('thalla');
      const stats = b.progression.thalla;
      const balances = [String(stats.progressionCurrency ?? stats.mycelium),
        String(b.wallet.balances.soft_coin)];
      await expect(page.locator('.field-info b')).toHaveText(balances);
      await expect(action).toHaveAccessibleName('К арене');
      const spawn = await foot();
      expect(spawn).toMatchObject(map.spawn);
      await geometry(page);
      await shot('return');
      expect(mutations).toEqual([start, '/api/game-run/' + run.id + '/abandon']);
      await fs.writeFile(path.join(raw, size + '.json'), JSON.stringify({ mutations, prep, resumed, balances, spawn }, null, 2));
    });
  });
}

test('[Req 15-K] rejected shortcut releases lock and retries once', async ({ page, request }) => {
  const { action, gate, mutations } = await open(page, request);
  // Keep interception active while the failed POST hands off to the real
  // bootstrap read, as in home-field-start-recovery.spec.js.
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    await route.fulfill({ response });
  });
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**' + start, async route => {
    await hold;
    await route.fulfill({ status: 409, json: { error: 'Rejected' } });
  }, { times: 1 });
  await action.click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await expect.poll(() => mutations.length).toBe(1);
  await expect(action).toBeDisabled();
  await page.keyboard.press('Enter');
  // A rejected start must reconcile with the server before retry becomes safe.
  const rejected = page.waitForResponse('**' + start);
  const reconcile = page.waitForResponse('**/api/bootstrap');
  release();
  expect((await rejected).status()).toBe(409);
  const refreshed = await reconcile;
  expect(refreshed.ok()).toBe(true);
  expect((await refreshed.json()).data.activeGameRun).toBeNull();
  await expect(action).toHaveAccessibleName(/Попробовать снова/);
  await expect(action).toBeEnabled();
  expect(mutations).toEqual([start]);
  await action.click();
  await waitForPrepReady(page);
  expect(mutations).toEqual([start, start]);
  console.log('Shortcut requests', mutations, 'first rejected with 409, retry reached prep');
});

test('[Req 15-F] [Req 15-K] switch mid-walk, Journey and public preview stay inert', async ({ page, request }) => {
  const { stage, foot, gate, mutations } = await open(page, request);
  await stage.evaluate(el => el.fieldGame.events.emit('field-entry', { gate: 'arena', heroId: 'another' }));
  await page.getByTestId('gate-journey').press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await gate.click();
  await expect.poll(async () => (await foot()).x).toBeGreaterThan(930);
  expect(await stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.target)).toBeTruthy();
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-lomie').click();
  const refresh = page.waitForResponse('**/api/bootstrap');
  await page.getByTestId('squad-confirm').click();
  const { data } = await (await refresh).json();
  expect(data.activeMushroomId).not.toBe('thalla');
  await expect(page.getByTestId('field-squad')).toContainText('Ломиэ');
  await expect(stage).toHaveCount(0);
  await expect(page.getByTestId('field-static')).toBeVisible();
  await page.goto('/home-field-preview?field=1');
  await page.getByTestId('home-field-preview-arena').click();
  await expect(stage).toHaveCount(0);
  await expect(page.getByTestId('field-action')).toHaveCount(0);
  expect(mutations).toEqual([]);
  console.log('Switch, stale event, Journey and preview mutations', mutations);
});
