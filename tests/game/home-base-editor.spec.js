import { useEstateArt } from './home-base-art.js';
import path from 'node:path';
import { open } from './home-base-fixture.js';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/base-9/raw', process.env.HOME_BASE_ART === '1' ? '' : 'pilot');
const lamp = 'mushroom_lantern';
const house = 'mushroom_house';
const endpoint = '/api/home-base';
test.skip(process.env.HOME_BASE_PILOT !== '1' || process.env.HOME_FIELD_ENABLED !== 'true', 'Requires both pilot flags');
test.use({ hasTouch: true });
test.beforeEach(async ({ page }) => {
  if (process.env.HOME_BASE_ART === '1') await useEstateArt(page);
});

async function visibleGrid(page, ui, target, actions = ['place']) {
  const geometry = await page.getByTestId(/^base-cell-/).evaluateAll(buttons => {
    const view = document.querySelector('[data-testid="home-field-stage"]').fieldGame.scene.scenes[0].view;
    const frame = document.querySelector('[data-testid="base-frame"]').getBoundingClientRect();
    const visible = [];
    const errors = [];
    for (const el of buttons) {
      const rect = el.getBoundingClientRect();
      const col = Number(el.style.gridColumnStart) - 1;
      const row = Number(el.style.gridRowStart) - 1;
      const center = view.project({ x: 608 + (col + 0.5) * 144, y: 400 + (row + 0.5) * 144 });
      if (rect.width < 44 || rect.height < 44 || Math.abs(rect.width - rect.height) > 1 ||
          Math.hypot(center.x - rect.x - rect.width / 2, center.y - rect.y - rect.height / 2) > 1 ||
          !(row !== 2 && (row >= 7 || col >= 6))) errors.push(el.dataset.testid);
      if (rect.left >= frame.left && rect.right <= frame.right && rect.top >= frame.top && rect.bottom <= frame.bottom) {
        if (document.elementFromPoint(center.x, center.y) !== el) errors.push(el.dataset.testid);
        visible.push(el.dataset.testid);
      }
    }
    return { count: buttons.length, visible, errors };
  });
  expect(geometry.count).toBe(72);
  expect(geometry.errors).toEqual([]);
  expect(geometry.visible.length).toBeGreaterThanOrEqual(8);
  expect(geometry.visible).toContain('base-cell-' + target);
  expect((await ui('frame').boundingBox()).height).toBeGreaterThan(88);
  for (const name of ['cell-' + target, ...actions, 'back']) {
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
    await ui('cell-9').tap();
    await expect(ui('place')).toHaveText('Поставить');
    await expect(ui('back')).toHaveText('Отмена');
    await visibleGrid(page, ui, 9);
    await shot('plot', 'Lantern preview on the northern wing, Place and Cancel');
    expect((await frame()).paused).toBe(false);
    expect((await frame()).scale).toBeCloseTo(start.scale, 1);
    expect((await frame()).foot).toEqual(start.foot);
    expect((await frame()).walls).not.toContain(lamp);
    if (width === 348) {
      await page.setViewportSize({ width: 620, height: 348 });
      await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:54px;--tg-safe-area-inset-right:20px}' });
      await expect.poll(async () => (await ui('frame').boundingBox()).x).toBe(60);
      await expect(ui('cell-9')).toBeInViewport({ ratio: 0.99 });
      await visibleGrid(page, ui, 9);
      await shot('turn', 'Rotated placement with asymmetric insets');
      await page.setViewportSize({ width, height });
      await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:0px;--tg-safe-area-inset-right:0px}' });
    }
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
    await ui(house).tap();
    await ui('cell-2').tap();
    await expect(ui('place')).toBeDisabled();
    await expect(ui('status')).toHaveText('Место занято');
    await ui('cell-6').tap();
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
    await ui('cell-9').click();
    await ui('move').click();
    await ui('cell-3').click();
    expect((await read()).placements[0].row).toBe(1);
    await expect(ui('place')).toHaveText('Place');
    await expect(ui('back')).toHaveText('Cancel');
    await visibleGrid(page, ui, 3);
    for (const [index, horizontal, vertical] of [[0, 'right', 'bottom'], [1, 'left', 'bottom'], [6, 'right', 'top'], [7, 'left', 'top']]) {
      await expect(ui('cell-' + index)).toHaveAccessibleName(/House/);
      await expect(ui('cell-' + index)).toHaveCSS('border-' + horizontal + '-width', '0px');
      await expect(ui('cell-' + index)).toHaveCSS('border-' + vertical + '-width', '0px');
    }
    await shot('move', 'Move the lantern beside the saved house in English');
    await page.goBack();
    await expect(ui('back')).toHaveText('Done');
    await page.evaluate(() => window.nativeBack());
    await expect(ui('open')).toBeFocused();
    expect((await read()).revision).toBe(2);
    expect(errors).toEqual([]);
  });
}

for (const [width, height] of [[348, 620], [390, 844], [1440, 900]]) {
  test('[Req 15-B3/I/M] pan to the far corner, place, move by keyboard and cancel at ' + width, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    const { ui, frame, read, stage } = await open(page, request);
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    const start = await frame();
    await ui('open').tap();
    await ui(lamp).tap();
    await expect(ui('cell-0')).toBeFocused();
    const area = await ui('frame').boundingBox();
    const from = { x: area.x + area.width * 0.9, y: area.y + area.height * 0.9 };
    const to = { x: area.x + area.width * 0.1, y: area.y + area.height * 0.1 };
    if (width === 1440) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
    } else {
      const session = await page.context().newCDPSession(page);
      const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
      await touch('touchStart', from);
      await touch('touchMove', { x: area.x + area.width / 2, y: area.y + area.height / 2 });
      await touch('touchMove', to);
      await touch('touchEnd');
      await session.detach();
    }
    await expect(ui('place')).toBeDisabled();
    await visibleGrid(page, ui, 71);
    await ui('cell-71').tap();
    await expect(ui('place')).toBeEnabled();
    await expect(ui('cell-71')).toHaveClass(/mark/);
    await captureScreenshot(page, raw, width + '-corner.png', { description: 'Far southeastern cell reached by panning' });
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
    const saved = await read();
    expect(saved.placements).toEqual([{ objectId: lamp, col: 11, row: 9 }]);
    await ui('cell-71').tap();
    await ui('move').tap();
    for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowLeft');
    await expect(ui('cell-60')).toBeFocused();
    await visibleGrid(page, ui, 60);
    await captureScreenshot(page, raw, width + '-garden.png', { description: 'Move to the far southwestern cell with arrows' });
    await page.keyboard.press('Escape');
    await expect(ui('back')).toHaveText('Готово');
    await page.keyboard.press('Escape');
    await expect(ui('open')).toBeFocused();
    expect((await frame()).foot).toEqual(start.foot);
    expect((await frame()).origin).toEqual(start.origin);
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    expect(await read()).toEqual(saved);
    expect((await frame()).walls).toContain(lamp);
  });
}

test('[Req 15-B3/H/M] keyboard placement, move and return to stock', async ({ page, request }) => {
  await page.setViewportSize({ width: 348, height: 620 });
  const { ui, frame, read } = await open(page, request);
  await page.addStyleTag({ content: 'html{font-size:125%!important}' });
  const press = key => page.keyboard.press(key);
  await ui('open').focus();
  await press('Enter');
  await expect(ui(lamp)).toBeFocused();
  await press('Enter');
  await expect(ui('cell-0')).toBeFocused();
  await press('ArrowRight');
  await press('ArrowDown');
  await expect(ui('cell-7')).toBeFocused();
  await press('Enter');
  await press('Tab');
  await expect(ui('place')).toBeFocused();
  await press('Enter');
  await expect(ui('status')).toHaveText('Сохранено');
  await expect(ui(house)).toBeFocused();
  await press('Shift+Tab');
  await expect(ui('cell-7')).toBeFocused();
  await press('Enter');
  await expect(ui('move')).toBeFocused();
  await press('Enter');
  await press('ArrowUp');
  await press('ArrowLeft');
  await press('Enter');
  await press('Tab');
  await press('Enter');
  await expect(ui('status')).toHaveText('Сохранено');
  expect((await read()).placements).toEqual([{ objectId: lamp, col: 6, row: 0 }]);
  await press('Shift+Tab');
  await press('Enter');
  await expect(ui('move')).toBeFocused();
  // Browse away from a selected item without starting a move.
  await press('Shift+Tab');
  await expect(ui('cell-0')).toBeFocused();
  for (const index of [6, 12, 18, 24, 30, 42, 54, 66]) {
    await press('ArrowDown');
    await expect(ui('cell-' + index)).toBeFocused();
    await expect(ui('cell-' + index)).toHaveCSS('outline-style', 'solid');
    await visibleGrid(page, ui, index, ['move', 'store']);
  }
  await captureScreenshot(page, raw, '348-focus.png', { description: 'Keyboard focus on the last row with the saved lantern still selected' });
  for (let i = 0; i < 8; i++) await press('ArrowUp');
  await expect(ui('cell-0')).toBeFocused();
  await visibleGrid(page, ui, 0, ['move', 'store']);
  expect((await read()).placements).toEqual([{ objectId: lamp, col: 6, row: 0 }]);
  await press('Tab');
  await expect(ui('move')).toBeFocused();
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
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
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
  await walk(1320, 760);
  await walk(1450, 760);
  await walk(1580, 760);
  await walk(1616, 520);
  await ui('open').click();
  await ui(house).click();
  await ui('cell-0').click();
  await expect(ui('status')).toHaveText('Здесь стоит Тхалла');
  await expect(ui('place')).toBeDisabled();
  await ui('back').click();
  await ui(lamp).click();
  await ui('cell-9').click();
  const remote = { objectId: house, col: 6, row: 0 };
  await api(request, sessionKey, endpoint, 'PUT', {
    expectedRevision: 0, mapVersion: 2, introduced: false, placements: [remote]
  });
  await ui('place').click();
  await expect(ui('status')).toContainText('Участок изменён');
  await expect(ui(lamp)).toBeEnabled();
  expect((await frame()).foot).toEqual(start.foot);
  expect((await read()).placements).toEqual([remote]);
  await captureScreenshot(page, raw, 'conflict.png', { description: 'Latest house after a concurrent write with an explicit instruction to reselect' });
  await ui(lamp).click();
  await ui('cell-9').click();
  await ui('place').click();
  await expect(ui('status')).toHaveText('Сохранено');
  await ui('back').click();
  await expect(ui('open')).toBeFocused();
  await walk(1320, 760);
  await walk(1450, 760);
  await walk(1580, 760);
  await walk(1616, 760);
  const door = await frame();
  await captureScreenshot(page, raw, 'door.png', { description: 'Thalla at the door with the return lane and battle shortcut' });
  await ui('open').click();
  await page.keyboard.press('Escape');
  await expect(ui('open')).toBeFocused();
  expect((await frame()).origin).toEqual(door.origin);
  expect((await frame()).foot).toEqual(door.foot);
  // The facade now opens Journal. Approach the solid south edge on the
  // strip between the visible base (688) and the foot-center limit (716).
  const facade = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1616, y: 625 }));
  await page.touchscreen.tap(facade.x, facade.y);
  await expect(page.getByTestId('journal-Overview')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await frame()).foot).toEqual(door.foot);
  const inside = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1616, y: 700 }));
  await page.touchscreen.tap(inside.x, inside.y);
  await expect.poll(async () => (await frame()).foot.y).toBeCloseTo(716, 1);
  expect((await frame()).target).toBeNull();
  // A diagonal straight line would hit the west wall. Walk around its corner.
  await walk(1420, 474);
  await walk(1420, 760);
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await frame()).foot.x).toBe(480);
  await page.keyboard.up('ArrowLeft');
  await page.getByTestId('gate-journey').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('gate-arena').tap();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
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
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
  }
});

test('[Req 15-B3/J] move a lantern to free the house entrance', async ({ page, request }) => {
  await page.setViewportSize({ width: 348, height: 620 });
  const { ui, read } = await open(page, request);
  await page.addStyleTag({ content: 'html{font-size:125%!important}' });
  await ui('open').click();
  await ui(lamp).click();
  await ui('cell-24').click();
  await ui('place').click();
  await ui(house).click();
  await expect(ui('status')).toContainText('Точка — свободное место');
  await ui('cell-12').click();
  await expect(ui('place')).toBeDisabled();
  await expect(ui('status')).toContainText('Оставьте вход в домик свободным');
  await captureScreenshot(page, raw, 'blocked.png', { description: 'Lantern blocking a doorway with a specific recovery action' });
  await ui('back').click();
  await ui('back').click();
  await page.getByTestId('field-menu').click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.keyboard.press('Escape');
  await ui('open').click();
  await ui(house).click();
  await ui('cell-12').click();
  await expect(ui('place')).toBeDisabled();
  await expect(ui('status')).toHaveText('Keep the doorway clear');
  await ui('back').click();
  await ui('cell-24').click();
  await ui('move').click();
  await ui('cell-26').click();
  await ui('place').click();
  await ui(house).click();
  await ui('cell-12').click();
  await ui('place').click();
  await expect(ui('status')).toHaveText('Saved');
  expect((await read()).placements).toEqual([
    { objectId: lamp, col: 8, row: 5 }, { objectId: house, col: 6, row: 3 }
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
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  await page.goBack();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(ui('open')).toBeEnabled();
  await expect(page.getByTestId('field-action')).toHaveAccessibleName('К арене');
  await page.getByTestId('field-action').tap();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  expect(starts).toEqual(['solo']);
});

for (const [width, height] of [[348, 620], [390, 844], [1440, 900]]) {
  test('[Req 15-B3] drag inventory and move a saved footprint at ' + width, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: width === 348 ? 'reduce' : 'no-preference' });
    const { ui, read, frame } = await open(page, request);
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    const shot = async (name, description) => {
      const icons = page.locator('.base-actions img');
      await expect(icons.first()).toBeVisible();
      expect(await icons.evaluateAll(async imgs => {
        await Promise.all(imgs.map(img => img.decode()));
        return imgs.every(img => img.naturalWidth > 0 && !img.src.startsWith('blob:'));
      })).toBe(true);
      await captureScreenshot(page, raw, width + '-' + name + '.png', { description });
    };
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    const center = async id => {
      const r = await ui(id).boundingBox();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    };
    async function drag(from, to, end = 'drop') {
      const a = await center(from);
      const b = await center(to);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (width === 1440) {
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 8 });
        if (end === 'cancel') {
          await ui('editor').evaluate(el => el.releasePointerCapture(1));
          await page.mouse.move(b.x + 2, b.y);
        }
        await page.mouse.up();
      } else {
        await touch('touchStart', a);
        await touch('touchMove', mid);
        await touch('touchMove', b);
        if (end === 'turn') {
          await page.setViewportSize({ width: height, height: width });
          await expect(ui(house)).toBeFocused();
          await page.setViewportSize({ width, height });
        }
        await touch(end === 'drop' ? 'touchEnd' : 'touchCancel');
      }
    }
    await ui('open').tap();
    await expect(ui(lamp)).toBeFocused();
    await shot('inventory', 'Drag either item or finish decorating with Done');
    await drag(lamp, 'cell-0', 'cancel');
    await expect(ui(lamp)).toBeFocused();
    await expect(ui('back')).toHaveText('Готово');
    await drag(lamp, 'cell-0');
    await expect(ui('place')).toBeEnabled();
    await expect(ui('cell-0')).toHaveClass(/mark/);
    expect((await read()).revision).toBe(0);
    expect((await frame()).walls).not.toContain(lamp);
    await ui('place').tap();
    await expect(page.locator('.base-outline.flash')).toHaveCSS('animation-name', width === 348 ? 'none' : 'base-settle');
    await expect(ui(house)).toBeFocused();
    const saved = await read();
    const depth = await page.evaluate(() => history.length);
    for (const end of width === 348 ? ['cancel', 'outside', 'turn'] : ['cancel', 'outside']) {
      await drag('cell-0', end === 'outside' ? 'back' : 'cell-3', end === 'outside' ? 'drop' : end);
      await expect(ui(house)).toBeFocused();
      await expect(ui('back')).toHaveText('Готово');
      await expect(ui('cell-0')).toHaveAttribute('tabindex', '0');
      expect(await page.evaluate(() => history.length)).toBe(depth);
      expect(await read()).toEqual(saved);
    }
    await drag(house, 'cell-0');
    await expect(ui('place')).toBeDisabled();
    await expect(ui('status')).toHaveText('Место занято');
    await shot('blocked', 'A single blocked house footprint overlaps the lantern, placement disabled');
    await page.goBack();
    await expect(ui(house)).toBeFocused();
    await drag('cell-0', 'cell-3');
    await expect(ui('cell-3')).toHaveClass(/mark/);
    await drag('cell-0', 'cell-2', 'cancel');
    await expect(ui('cell-3')).toBeFocused();
    await expect(ui('cell-3')).toHaveClass(/mark/);
    await shot('drag', 'Lantern dragged to a new cell with the saved position still visible');
    expect(await read()).toEqual(saved);
    await ui('place').tap();
    await expect(ui(house)).toBeFocused();
    expect((await read()).placements).toEqual([{ objectId: lamp, col: 9, row: 0 }]);
    await drag(house, 'cell-0');
    await expect(ui('place')).toBeEnabled();
    await ui('place').tap();
    await expect(ui('back')).toHaveText('Готово');
    await drag('cell-7', 'cell-8');
    await expect(ui('cell-1')).toHaveClass(/mark/);
    await expect(ui('place')).toBeEnabled();
    await shot('house', 'Lower right grab keeps the house anchored to the same corner');
    await page.goBack();
    await expect(ui('back')).toHaveText('Готово');
    await page.goBack();
    await expect(ui('open')).toBeFocused();
    await ui('open').tap();
    await expect(ui('cell-0')).toHaveAccessibleName(/Домик/);
    await shot('reentry', 'Only confirmed placements remain after Back and re-entry');
    await cdp.detach();
  });
}

test('[Req 15-B3] reveal the draft after late rotation bounds, then allow free panning', async ({ page, request }) => {
  await page.setViewportSize({ width:348, height:620 });
  const { ui, stage, read } = await open(page, request);
  await page.addStyleTag({ content:'html{font-size:125%!important}' });
  await ui('open').tap();
  await ui(lamp).tap();
  await ui('cell-9').tap();
  await visibleGrid(page, ui, 9);
  // Deliver the final projection after the editor has already observed its
  // new frame. This ordering is intermittent on a real viewport change.
  await stage.evaluate(el => {
    const events = el.fieldGame.events;
    const emit = events.emit;
    events.emit = function(event, ...args) {
      if (event !== 'base-layout') return emit.call(this, event, ...args);
      el.releaseLayout = () => {
        events.emit = emit;
        events.emit(event, ...args);
      };
      return true;
    };
  });
  await page.setViewportSize({ width:620, height:348 });
  await page.addStyleTag({ content:'html{--tg-safe-area-inset-left:54px;--tg-safe-area-inset-right:20px}' });
  await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].view.area.x)).toBe(60);
  await stage.evaluate(el => new Promise(resolve => requestAnimationFrame(() => {
    el.releaseLayout();
    resolve();
  })));
  await expect(ui('cell-9')).toBeInViewport({ ratio:0.99 });
  await visibleGrid(page, ui, 9);
  const area = await ui('frame').boundingBox();
  await page.mouse.move(area.x + 30, area.y + area.height - 10);
  await page.mouse.down();
  await page.mouse.move(area.x + 30, area.y + 10, { steps:8 });
  await page.mouse.up();
  await expect(ui('cell-9')).not.toBeInViewport();
  await expect(ui('place')).toBeEnabled();
  expect((await read()).revision).toBe(0);
});
