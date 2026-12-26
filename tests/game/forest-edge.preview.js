import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { bufferSha256 } from '@microwavedev/backpack-game-core/tooling/image';
import { checkLayout, tapBoard, tapGround } from './forest-edge-checks.js';
import { forestEdgeEnv } from './forest-edge-env.js';
import { createApp } from '../../app/server/create-app.js';
import { getDb, query } from '../../app/server/db.js';
import { api, createSession, waitForPrepReady } from './e2e-helpers.js';
import { useForestEdgeArt } from './home-base-art.js';
import { benchId, moss, yard } from './home-base-yard.js';
import { captureScreenshot } from './screenshot-capture.js';

const { output, mode, baseURL: expectedURL } = forestEdgeEnv();
let server;

test.beforeAll(async ({ baseURL }) => {
  expect(baseURL).toBe(expectedURL);
  process.env.NODE_ENV = 'test-sqlite';
  const app = await createApp({ testHomeShop: {
    mount() {},
    inventory: () => ({ owned: [benchId, moss] })
  } });
  // Only enable mutations needed to seed, edit and enter the Arena.
  const allowed = new Set([
    'POST /api/dev/session', 'POST /api/settings', 'PUT /api/active-character',
    'PUT /api/home-base', 'POST /api/game-run/start'
  ]);
  server = createServer((req, res) => {
    if (req.method === 'GET' || allowed.has(req.method + ' ' + req.url)) return app(req, res);
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'preview_read_only' }));
  }).listen(Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT), '127.0.0.1');
  await once(server, 'listening');
});

test.afterAll(async () => {
  if (!server) return;
  if (server.listening) await new Promise(resolve => server.close(resolve));
  await (await getDb()).sequelize.close();
});

async function seedYard(request) {
  const { sessionKey } = await createSession(request, { telegramId: 63814, username: 'gardener', name: 'Gardener' });
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const { player } = await api(request, sessionKey, '/api/bootstrap');
  await query("UPDATE player_mushrooms SET mycelium=1 WHERE mushroom_id='thalla' AND player_id=$1", [player.id]);
  const home = await api(request, sessionKey, '/api/home-base', 'PUT', {
    expectedRevision: 0, introduced: true, mapVersion: 2, placements: yard
  });
  expect(home).toMatchObject({ level: 1, mapVersion: 2, placements: yard });
  expect(home).not.toHaveProperty('offer');
  return { sessionKey, home };
}

async function inspectScene(stage) {
  const state = await stage.evaluate(el => {
    const { children, view, walk, game, textures } = el.fieldGame.scene.scenes[0];
    const player = children.getByName('player');
    const lids = children.getByName('blink');
    const frames = Array.from({ length: 32 }, (_, i) => {
      const f = player.texture.get(i);
      return [f.cutX, f.cutY, f.cutWidth, f.cutHeight];
    });
    const visible = ['player', 'arena', 'journey'].map(id => {
      const node = children.getByName(id);
      const b = view.bounds(node.getBounds());
      const a = view.area;
      return node.visible && b.x >= a.x && b.y >= a.y &&
        b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
    });
    return {
      hero: game.hero(), frames, originY: player.originY, playerY: player.y, shadow: children.getByName('shadow').y,
      foot: view.worldY(walk.foot.y), eyelids: [lids.scaleX / player.scaleX, lids.scaleY / player.scaleY],
      grass: game.fieldAssets.grass?.key, tiled: children.list.some(c => c.depth === -1),
      texture: textures.exists('grass-c1'), visible, mock: 'fieldMock' in window
    };
  });
  expect(state).toMatchObject({
    hero: 'thalla', originY: 62 / 64, eyelids: [2, 2], grass: 'grass-c1', tiled: false,
    texture: true, visible: [true, true, true], mock: false
  });
  expect(state.playerY).toBeCloseTo(state.foot);
  expect(state.shadow).toBeCloseTo(state.foot);
  expect(state.frames).toEqual(Array.from({ length: 32 }, (_, i) => [i % 8 * 128, Math.floor(i / 8) * 128, 128, 128]));
  return state;
}

test('[Req 15-B] [Req 15-B2] [Req 15-B3] [Req 15-B4] [Req 15-C] [Req 15-D] [Req 15-F] [Req 15-G] [Req 15-I] [Req 15-J] [Req 15-K] Forest Edge · visit yard A, edit and enter Arena', async ({ page, request, baseURL }) => {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const { sessionKey, home } = await seedYard(request);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.context().route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  const files = await useForestEdgeArt(page);
  await page.addInitScript(key => { window.estateLayout = 'forest-edge'; localStorage.sessionKey = key; }, sessionKey);
  const responses = [];
  const collect = r => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/__estate__/')) responses.push(r);
  };
  page.on('response', collect);

  const ui = id => page.getByTestId(id);
  const stage = ui('home-field-stage');
  const ready = async (locked = false) => {
    await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    if (locked) await expect(ui('field-action')).toBeDisabled();
    else await expect(ui('field-action')).toBeEnabled();
  };
  await page.goto('/home');
  await ready();
  await expect(page).toHaveURL('/home');
  const scene = await inspectScene(stage);
  page.off('response', collect);
  const loaded = {};
  for (const response of responses) {
    const name = path.basename(response.url());
    expect(response.ok(), name).toBe(true);
    loaded[name] = bufferSha256(await response.body());
    expect(loaded[name], name).toBe(bufferSha256(files.get(name)));
  }
  expect(Object.keys(loaded).sort()).toEqual([...files.keys()].sort());

  for (const id of ['field-menu', 'field-notifications', 'gate-journey', 'gate-arena', 'base-open', 'field-action']) {
    await expect(ui(id)).toBeInViewport({ ratio: 0.99 });
    await ui(id).click({ trial: true });
  }
  await expect(ui('gate-journey')).toHaveAccessibleName('Путешествие · Скоро');
  await expect(ui('gate-arena')).toHaveText('Арена');
  const screenshots = {};
  async function shot(name) {
    await page.mouse.move(0, 0);
    const description = {
      start: 'First visit with both wooden signs, movement hint, ring and Arena shortcut',
      insets: 'First visit with 54px top and 20px bottom insets',
      yard: 'After walking east and south, the trail ends at the lantern beside the house',
      editor: 'Yard A editor with the installed house, lantern, bench and moss',
      return: 'Back at the fork after visiting the yard, first movement hint dismissed',
      'arena-message': 'Arena at the daily limit, with a way back to the meadow',
      'journey-message': 'Closed Journey and a way back to the meadow',
      'daily-limit': 'Simulated daily limit, locked Arena and 10/10 battles'
    }[name] || 'First visit, both signs and movement hint at ' + name;
    await captureScreenshot(page, output, name + '.png', { description });
    expect(JSON.parse(await readFile(path.join(output, name + '.json')))).toMatchObject({
      brokenImages: [], overflowX: false, rawStatusTokens: [], document: { scrollY: 0 }
    });
    screenshots[name + '.png'] = bufferSha256(await readFile(path.join(output, name + '.png')));
  }
  await shot('start');

  if (mode === 'check') {
    const starts = [];
    page.on('request', req => {
      if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req.postDataJSON().mode);
    });
    const hero = () => stage.evaluate(el => {
      const { view, walk } = el.fieldGame.scene.scenes[0];
      return { foot: { ...walk.foot }, origin: { ...view.origin } };
    });
    const lang = async name => {
      const before = await hero();
      const canvas = await stage.locator('canvas').elementHandle();
      await ui('field-menu').tap();
      const language = page.getByRole('button', { name, exact: true });
      await language.tap();
      await expect(language).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(ui('field-menu')).toBeFocused();
      expect(await canvas.evaluate(node => node.isConnected)).toBe(true);
      expect(await hero()).toEqual(before);
    };
    const closeJourney = async (english = false) => {
      await expect(page.locator('#field-message')).toContainText(
        english ? 'Journey is under construction' : 'Путешествие в разработке');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      expect(starts).toEqual([]);
    };
    await expect(ui('field-hint')).toHaveText('Коснись травы, чтобы идти');
    await expect(ui('field-action')).toContainText('0 / 10');
    const initial = await hero();
    const style = await page.addStyleTag({ content: 'html { font-size: 125% !important }' });
    const enlargedSizes = [[348, 620], [620, 348], [480, 320], [320, 480]];
    for (const [width, height] of enlargedSizes) {
      await page.setViewportSize({ width, height });
      await checkLayout(page, shot, width + '-ru-125');
    }
    await style.evaluate(el => el.remove());
    for (const [width, height] of [[568, 320], [844, 390], [375, 667], [1280, 800], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await checkLayout(page, shot, width + '-ru');
      if (width === 568) {
        const inset = await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 54px; --tg-safe-area-inset-bottom: 20px; }' });
        await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].view.area.y)).toBeGreaterThan(95);
        await checkLayout(page, shot, 'insets');
        await inset.evaluate(el => el.remove());
      }
    }
    await ui('gate-journey').press('Enter');
    await closeJourney();
    expect(await hero()).toEqual(initial);
    await lang('EN');
    await expect(ui('gate-journey')).toHaveAccessibleName('Journey · Soon');
    await expect(ui('gate-arena')).toHaveText('Arena');
    await expect(ui('field-hint')).toHaveText('Tap the grass to move');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(ui('field-ring')).toHaveCSS('animation-name', 'none');
    await checkLayout(page, shot, '390-en');
    const ring = await ui('field-ring').boundingBox();
    await page.touchscreen.tap(ring.x + ring.width / 2, ring.y + ring.height / 2);
    await expect(ui('field-hint')).toHaveCount(0);
    expect((await hero()).foot.y).toBeGreaterThan(initial.foot.y + 100);
    const enlarged = await page.addStyleTag({ content: 'html { font-size: 125% !important }' });
    await page.setViewportSize({ width: 348, height: 620 });
    await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(348);
    console.log('Journey left sign edge, arch after rotation, right sign edge');
    await tapBoard(ui('gate-journey'), false);
    await closeJourney(true);
    const threshold = (await hero()).foot;
    await page.setViewportSize({ width: 620, height: 348 });
    await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(620);
    expect((await hero()).foot).toEqual(threshold);
    await ui('gate-journey').tap();
    await closeJourney(true);
    await enlarged.evaluate(el => el.remove());
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(390);
    await lang('RU');
    await tapBoard(ui('gate-journey'), true);
    await closeJourney();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await ready();
    await expect(ui('field-ring')).toHaveCount(0);
    expect(await hero()).toEqual(initial);

    // Follow the open lane past the bushes, then approach the house from below.
    async function walk(key, axis, destination) {
      await page.keyboard.down(key);
      try {
        await expect.poll(() => stage.evaluate((el, axis) => el.fieldGame.scene.scenes[0].walk.foot[axis], axis),
          { intervals: [40], timeout: 12000 }).toBeGreaterThan(destination);
      } finally {
        await page.keyboard.up(key);
      }
    }
    await walk('ArrowRight', 'x', 1320);
    await walk('ArrowDown', 'y', 1500);
    await walk('ArrowRight', 'x', 2140);
    const house = await stage.evaluate(el => {
      const { view, children } = el.fieldGame.scene.scenes[0];
      const h = children.getByName('mushroom_house');
      return { visible: h.visible, alpha: h.alpha, ...view.bounds({
        x: h.x - h.displayWidth / 2, y: h.y - h.displayHeight, width: h.displayWidth, height: h.displayHeight
      }) };
    });
    expect(house.visible).toBe(true);
    expect(house.alpha).toBeGreaterThan(0);
    expect(house.x).toBeGreaterThan(0);
    expect(house.y).toBeGreaterThan(0);
    expect(house.x + house.width).toBeLessThan(page.viewportSize().width);
    expect(house.y + house.height).toBeLessThan(page.viewportSize().height);
    const inYard = await hero();
    console.log('Yard A', inYard);
    await expect(ui('gate-journey')).toHaveCount(0);
    await expect(ui('gate-arena')).toHaveCount(0);
    await expect(page.locator('.house-journal')).toBeInViewport();
    await shot('yard');
    await page.touchscreen.tap(house.x + house.width / 2, house.y + house.height * 0.65);
    await expect(ui('journal-Overview')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(ui('journal-Overview')).toBeHidden();
    expect(await hero()).toEqual(inYard);
    await ui('base-open').tap();
    await expect(ui('base-editor')).toBeVisible();
    await expect(ui(/^base-cell-/)).toHaveCount(72);
    await expect(page.locator('.base-card')).toHaveCount(4);
    for (const { objectId } of yard) await expect(ui('base-installed-' + objectId)).toBeInViewport();
    await shot('editor');
    await ui('base-back').tap();
    await expect(ui('base-open')).toBeFocused();
    expect(await api(request, sessionKey, '/api/home-base')).toEqual(home);

    expect(await hero()).toEqual(inYard);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await tapGround(page, stage, 1350, 1260);
    await tapGround(page, stage, 1350, 760);
    await tapGround(page, stage, 896, 760);
    await shot('return');
    await tapGround(page, stage, 810, 673);
    await tapGround(page, stage, 1300, 760);
    await tapGround(page, stage, 896, 760);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await ready();
    console.log('Arena right sign edge, arch on resume, left sign edge at daily limit');
    const started = page.waitForResponse('**/api/game-run/start');
    await tapBoard(ui('gate-arena'), true);
    const response = await started;
    expect(response.ok()).toBe(true);
    expect((await response.json()).data.mushroomId).toBe('thalla');
    await waitForPrepReady(page);
    await page.goBack();
    await ready();
    await expect(ui('gate-arena')).toHaveAccessibleName('Продолжить');
    await ui('gate-arena').tap();
    await waitForPrepReady(page);
    // A touch can teleport to the gate and synthesize a click on the new
    // backdrop. Alternate sign and arch on both sides of the motion setting.
    for (const reduced of [true, false]) {
      await page.route('**/api/bootstrap', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.data.battleLimit = { used: 10, limit: 10 };
        json.data.settings.reducedMotion = reduced;
        await route.fulfill({ response, json });
      }, { times: 1 });
      await page.goto('/home');
      await ready(true);
      await expect(ui('gate-arena')).toHaveAccessibleName('Дневной лимит исчерпан');
      await expect(ui('field-action')).toContainText('10 / 10');
      await expect.poll(() => page.locator('html').evaluate(el => el.classList.contains('reduced-motion'))).toBe(reduced);
      if (reduced) await shot('daily-limit');
      // Browser touch on aria-disabled explains the limit. Playwright's
      // locator.tap would wait for the control to become enabled.
      const board = await ui('gate-arena').locator('.forest-board').boundingBox();
      await page.touchscreen.tap(board.x + 4, board.y + board.height / 2);
      await expect(page.locator('#field-message')).toContainText('Сегодня нельзя');
      await page.keyboard.press('Escape');
      await expect(ui('gate-arena')).toBeFocused();
      for (const id of ['arena', 'journey']) {
        const gate = ui('gate-' + id);
        for (let i = 0; i < 8; i++) {
          const rect = await (i % 2 ? gate : gate.locator('.forest-board')).boundingBox();
          await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
          await expect(page.locator('#field-message')).toContainText(id === 'arena' ? 'Сегодня нельзя' : 'в разработке');
          if (i === 0 && reduced) await shot(id + '-message');
          if (i === 0) await page.touchscreen.tap(4, 4);
          else if (i === 1) await page.goBack();
          else await page.keyboard.press('Escape');
          await expect(gate).toBeFocused();
        }
      }
      await ui('field-action').press('Enter');
      await expect(page.locator('#field-message')).toContainText('Сегодня нельзя');
      await page.keyboard.press('Escape');
      await expect(ui('field-action')).toBeFocused();
    }
    expect(starts).toEqual(['solo']);
  }
  expect(errors).toEqual([]);
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify({
    revision, mode, landscape: '1B + 1V', chromium: page.context().browser().version(), viewport: page.viewportSize(),
    home, scene, loaded, screenshots
  }, null, 2) + '\n');

  if (mode === 'interactive') {
    console.log('Forest Edge ready. Walk with clicks or arrows. Close the tab to finish.');
    test.setTimeout(0);
    await page.waitForEvent('close', { timeout: 0 });
  }
});
