import path from 'node:path';
import sqlite3 from 'sqlite3';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/base-3/raw');
const lamp = 'mushroom_lantern';
const house = 'mushroom_house';
const endpoint = '/api/home-base';
test.skip(process.env.HOME_BASE_PILOT !== '1' || process.env.HOME_FIELD_ENABLED !== 'true', 'Requires both pilot flags');
test.use({ hasTouch: true });

async function open(page, request, earned = true) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, { telegramId: 63806, username: 'gardener', name: 'Gardener' });
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  if (earned) {
    // Match playwright.config.js exactly. Never create or open a development DB.
    const port = Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 3321);
    const file = path.join(repoRoot, 'tmp', 'playwright-e2e-' + port + '.sqlite');
    const { player } = await api(request, sessionKey, '/api/bootstrap');
    await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(file, sqlite3.OPEN_READWRITE, err => {
        if (err) return reject(err);
        db.run("UPDATE player_mushrooms SET mycelium=1 WHERE mushroom_id='thalla' AND player_id=?", [player.id],
          error => db.close(() => error ? reject(error) : resolve()));
      });
    });
    expect((await api(request, sessionKey, endpoint)).level).toBe(1);
  }
  await page.addInitScript(key => {
    localStorage.sessionKey = key;
    window.battles = 0;
    window.fieldMock = () => window.battles++;
    const callbacks = new Set();
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { callbacks.add(fn); }, offClick(fn) { callbacks.delete(fn); }, show() {}, hide() {}
    } } };
    window.nativeBack = () => callbacks.forEach(fn => fn());
  }, sessionKey);
  await page.goto('/home');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const ui = name => page.getByTestId('base-' + name);
  const frame = () => stage.evaluate(el => {
    const scene = el.fieldGame.scene.scenes[0];
    const { walk, view, children } = scene;
    return { foot: walk.foot, target: walk.target, origin: view.origin, scale: children.getByName('player').displayWidth * view.zoom,
      walls: scene.game.fieldAssets.map.collision.map(r => r.id), paused: el.fieldGame.isPaused };
  });
  const read = () => api(request, sessionKey, endpoint);
  return { ui, frame, stage, sessionKey, read };
}

async function visibleGrid(page, ui) {
  for (const name of [...Array.from({ length: 8 }, (_, i) => 'cell-' + i), 'place', 'back']) {
    const button = ui(name);
    await expect(button).toBeInViewport({ ratio: 0.99 });
    expect(await button.evaluate(el => {
      const b = el.getBoundingClientRect();
      return b.width >= 44 && b.height >= 44 && el.scrollWidth <= el.clientWidth &&
        document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === el;
    }), name).toBe(true);
  }
}

for (const [width, height] of [[348,620],[390,844],[1440,900],[375,667],[1280,800]]) {
  test('[Req 15-B3/H/I/J/M] edit and restore at ' + width, async ({ page, request }) => {
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    await page.emulateMedia({ reducedMotion: width === 348 ? 'reduce' : 'no-preference' });
    await page.setViewportSize({ width, height });
    const { ui, frame, read, stage } = await open(page, request);
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    const shot = (name, description) => captureScreenshot(page, raw, width + '-' + name + '.png', { description });
    await expect(ui('open')).toHaveText('Обустроить');
    await page.getByTestId('field-action').click({ trial: true });
    await ui('open').click({ trial: true });
    await expect.poll(() => stage.evaluate(el =>
      el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    await shot('home', 'Thalla with both gates, battle shortcut and decoration entry');
    const start = await frame();
    await ui('open').tap();
    await expect(ui(lamp)).toBeFocused();
    await expect(page.getByTestId('gate-arena')).toHaveCount(0);
    await ui(lamp).tap();
    await ui('cell-7').tap();
    await expect(ui('place')).toHaveText('Поставить');
    await expect(ui('back')).toHaveText('Отмена');
    await visibleGrid(page, ui);
    await shot('plot', 'Lantern preview at the far corner, all eight cells, Place and Cancel');
    expect((await frame()).paused).toBe(false);
    expect((await frame()).scale).toBeCloseTo(start.scale, 1);
    expect((await frame()).foot).toEqual(start.foot);
    expect((await frame()).walls).not.toContain(lamp);
    if (width === 348) {
      await page.setViewportSize({ width: 620, height: 348 });
      await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:54px;--tg-safe-area-inset-right:20px}' });
      await expect.poll(async () => (await ui('cell-0').boundingBox()).x).toBeGreaterThanOrEqual(69);
      await visibleGrid(page, ui);
      await shot('turn', 'Rotated placement with asymmetric insets');
      await page.setViewportSize({ width, height });
      await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:0px;--tg-safe-area-inset-right:0px}' });
    }
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
    await ui(house).tap();
    await ui('cell-1').tap();
    await expect(ui('place')).toBeDisabled();
    await expect(ui('status')).toHaveText('Место занято');
    await ui('cell-4').tap();
    await expect(ui('status')).toHaveText('Не хватает места до края');
    await ui('cell-0').tap();
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
    await ui('back').tap();
    await expect(ui('open')).toBeFocused();
    expect((await frame()).origin).toEqual(start.origin);
    expect((await frame()).walls).toEqual([...start.walls, lamp, house]);
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    expect((await frame()).walls.slice(-2)).toEqual([lamp, house]);
    await page.getByTestId('field-menu').click();
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(ui('open')).toHaveText('Decorate');
    await ui('open').click();
    await ui('cell-7').click();
    await ui('move').click();
    await ui('cell-3').click();
    expect((await read()).placements[0].row).toBe(1);
    await expect(ui('place')).toHaveText('Place');
    await expect(ui('back')).toHaveText('Cancel');
    await visibleGrid(page, ui);
    await shot('move', 'Move the lantern beside the saved house in English');
    await page.goBack();
    await expect(ui('back')).toHaveText('Done');
    await page.evaluate(() => window.nativeBack());
    await expect(ui('open')).toBeFocused();
    expect((await read()).revision).toBe(2);
    expect(errors).toEqual([]);
  });
}

test('[Req 15-B3/H/M] keyboard placement, move and return to stock', async ({ page, request }) => {
  const { ui, frame, read } = await open(page, request);
  const press = key => page.keyboard.press(key);
  await ui('open').focus();
  await press('Enter');
  await expect(ui(lamp)).toBeFocused();
  await press('Enter');
  await expect(ui('cell-0')).toBeFocused();
  await press('ArrowRight');
  await press('ArrowDown');
  await expect(ui('cell-5')).toBeFocused();
  await press('Enter');
  await press('Tab');
  await expect(ui('place')).toBeFocused();
  await press('Enter');
  await expect(ui('status')).toHaveText('Сохранено');
  await expect(ui(house)).toBeFocused();
  await press('Shift+Tab');
  await expect(ui('cell-5')).toBeFocused();
  await press('Enter');
  await expect(ui('move')).toBeFocused();
  await press('Enter');
  await press('ArrowUp');
  await press('ArrowLeft');
  await press('Enter');
  await press('Tab');
  await press('Enter');
  await expect(ui('status')).toHaveText('Сохранено');
  expect((await read()).placements).toEqual([{ objectId: lamp, col: 0, row: 0 }]);
  await press('Shift+Tab');
  await press('Enter');
  await press('Tab');
  await expect(ui('store')).toBeFocused();
  await press('Enter');
  await expect(ui(lamp)).toBeVisible();
  expect((await read()).placements).toEqual([]);
  expect((await frame()).walls).not.toContain(lamp);
  await press('Enter');
  await press('Escape');
  await expect(ui('back')).toHaveText('Готово');
  await press('Escape');
  await expect(ui('open')).toBeFocused();
});

test('[Req 15-B3/H/K] lost response, offline read, explicit retry, disabled access', async ({ page, request }) => {
  const { ui, frame, read } = await open(page, request);
  const methods = [];
  let mode = 'offline';
  await page.route('**/api/home-base', async route => {
    const method = route.request().method();
    methods.push(method);
    if (mode === 'offline') return route.abort();
    if (method === 'GET') return route.continue();
    if (mode === 'denied') return route.fulfill({ status: 403, json: { success: false } });
    await route.fetch();
    await route.abort();
  });
  await ui('open').click();
  await ui(lamp).click();
  await ui('cell-2').click();
  await ui('place').click();
  await expect(ui('check')).toBeVisible();
  await captureScreenshot(page, raw, 'offline.png', { description: 'Unconfirmed draft and check action during connection loss' });
  expect(methods).toEqual(['PUT','GET']);
  expect((await frame()).walls).not.toContain(lamp);
  mode = 'lost';
  await ui('check').click();
  await expect(ui('place')).toBeEnabled();
  expect(methods).toEqual(['PUT','GET','GET']);
  await ui('place').evaluate(el => { el.click(); el.click(); });
  await expect(ui('status')).toHaveText('Сохранено');
  expect(methods).toEqual(['PUT','GET','GET','PUT','GET']);
  expect((await read()).revision).toBe(1);
  expect((await frame()).walls).toContain(lamp);
  mode = 'denied';
  await ui('cell-2').click();
  await ui('store').click();
  await expect(ui('status')).toContainText('недоступен');
  await expect(ui(house)).toBeDisabled();
  await ui('back').click();
  await expect(ui('open')).toHaveCount(0);
  await page.getByTestId('field-action').click();
  await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
  expect((await read()).revision).toBe(1);
});

test('[Req 15-B3/H/K] stale tab, blocked foot, door and both gates', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { ui, frame, stage, sessionKey, read } = await open(page, request);
  const start = await frame();
  async function walk(x, y) {
    const point = await stage.evaluate((el, p) => el.fieldGame.scene.scenes[0].view.project(p), { x, y });
    await page.touchscreen.tap(point.x, point.y);
    await expect.poll(async () => Math.hypot((await frame()).foot.x - x, (await frame()).foot.y - y)).toBeLessThan(2);
  }
  await walk(1320, 704);
  await walk(1450, 704);
  await walk(1580, 704);
  await walk(1662, 520);
  await ui('open').click();
  await ui(house).click();
  await ui('cell-0').click();
  await expect(ui('status')).toHaveText('Здесь стоит Тхалла');
  await expect(ui('place')).toBeDisabled();
  await ui('back').click();
  await ui(lamp).click();
  await ui('cell-7').click();
  const remote = { objectId: house, col: 0, row: 0 };
  await api(request, sessionKey, endpoint, 'PUT', {
    expectedRevision: 0, mapVersion: 1, introduced: false, placements: [remote]
  });
  await ui('place').click();
  await expect(ui('status')).toContainText('Участок изменён');
  await expect(ui(lamp)).toBeEnabled();
  expect((await frame()).foot).toEqual(start.foot);
  expect((await read()).placements).toEqual([remote]);
  await captureScreenshot(page, raw, 'conflict.png', { description: 'Latest house after a concurrent write with an explicit instruction to reselect' });
  await ui(lamp).click();
  await ui('cell-7').click();
  await ui('place').click();
  await expect(ui('status')).toHaveText('Сохранено');
  await ui('back').click();
  await expect(ui('open')).toBeFocused();
  await walk(1320, 704);
  await walk(1450, 704);
  await walk(1580, 704);
  await walk(1662, 672);
  const door = await frame();
  await captureScreenshot(page, raw, 'door.png', { description: 'Thalla at the door with the return lane and battle shortcut' });
  await ui('open').click();
  await page.keyboard.press('Escape');
  await expect(ui('open')).toBeFocused();
  expect((await frame()).origin).toEqual(door.origin);
  expect((await frame()).foot).toEqual(door.foot);
  const inside = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1662, y: 500 }));
  await page.touchscreen.tap(inside.x, inside.y);
  await expect.poll(async () => (await frame()).foot.y).toBeCloseTo(620, 1);
  expect((await frame()).target).toBeNull();
  // A diagonal straight line would hit the west wall. Walk around its corner.
  await walk(1420, 474);
  await walk(1420, 704);
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await frame()).foot.x).toBe(480);
  await page.keyboard.up('ArrowLeft');
  await page.getByTestId('gate-journey').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('gate-arena').tap();
  await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
});

test('[Req 15-B3/K] missing or unreadable data keeps the original arena', async ({ page, request }) => {
  const { ui, stage } = await open(page, request, false);
  await expect(ui('open')).toHaveCount(0);
  for (const mapVersion of [null, 999]) {
    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      if (mapVersion) Object.assign(json.data.homeBase, { level: 1, mapVersion });
      else delete json.data.homeBase;
      await route.fulfill({ response, json });
    }, { times: 1 });
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await expect(ui('open')).toHaveCount(0);
    expect(await stage.evaluate(el => el.fieldGame.fieldAssets.map.world.width)).toBe(1792);
    await page.getByTestId('field-action').click();
    await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
  }
});

test('[Req 15-B3/J] move a central lantern to make room for the house', async ({ page, request }) => {
  await page.setViewportSize({ width: 348, height: 620 });
  const { ui, read } = await open(page, request);
  await page.addStyleTag({ content: 'html{font-size:125%!important}' });
  await ui('open').click();
  await ui(lamp).click();
  await ui('cell-5').click();
  await ui('place').click();
  await ui(house).click();
  await expect(ui('status')).toContainText('перенесите фонарь');
  await ui('cell-0').click();
  await expect(ui('place')).toBeDisabled();
  await expect(ui('status')).toContainText('на левый или правый край');
  await captureScreenshot(page, raw, 'blocked.png', { description: 'Both house sites blocked by the central lantern, with a specific recovery action' });
  await ui('back').click();
  await ui('back').click();
  await page.getByTestId('field-menu').click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.keyboard.press('Escape');
  await ui('open').click();
  await ui(house).click();
  await expect(ui('status')).toContainText('Move the lantern');
  await ui('back').click();
  await ui('cell-5').click();
  await ui('move').click();
  await ui('cell-4').click();
  await ui('place').click();
  await ui(house).click();
  await ui('cell-1').click();
  await ui('place').click();
  await expect(ui('status')).toHaveText('Saved');
  expect((await read()).placements).toEqual([
    { objectId: lamp, col: 0, row: 1 }, { objectId: house, col: 1, row: 0 }
  ]);
});

test('[Req 15-B3/C/K] cancel an active approach, then start and resume in one action', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const starts = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req.postDataJSON().mode);
  });
  const { ui, frame, stage } = await open(page, request);
  await page.evaluate(() => { delete window.fieldMock; });
  await page.getByTestId('gate-arena').tap();
  await expect.poll(async () => (await frame()).target).not.toBeNull();
  await ui('open').tap();
  await expect(ui(lamp)).toBeFocused();
  const stopped = await frame();
  expect(stopped.target).toBeNull();
  await page.keyboard.press('d');
  await page.touchscreen.tap(22, 65);
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  expect((await frame()).foot).toEqual(stopped.foot);
  expect(starts).toEqual([]);
  await page.getByTestId('field-action').tap();
  await waitForPrepReady(page);
  await page.goBack();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(ui('open')).toBeEnabled();
  await expect(page.getByTestId('field-action')).toHaveAccessibleName('Продолжить');
  await page.getByTestId('field-action').tap();
  await waitForPrepReady(page);
  expect(starts).toEqual(['solo']);
});
