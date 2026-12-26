import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { bufferSha256 } from '@microwavedev/backpack-game-core/tooling/image';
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

test('[Req 15-B] [Req 15-B2] [Req 15-B3] [Req 15-B4] [Req 15-F] [Req 15-G] Forest Edge · visit yard A, edit and enter Arena', async ({ page, request, baseURL }) => {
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
  const ready = async () => {
    await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    await expect(ui('field-action')).toBeEnabled();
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
    await captureScreenshot(page, output, name + '.png', { description: 'Forest Edge A · ' + name });
    expect(JSON.parse(await readFile(path.join(output, name + '.json')))).toMatchObject({
      brokenImages: [], overflowX: false, rawStatusTokens: [], document: { scrollY: 0 }
    });
    screenshots[name + '.png'] = bufferSha256(await readFile(path.join(output, name + '.png')));
  }
  await shot('start');

  if (mode === 'check') {
    await ui('gate-journey').press('Enter');
    await expect(page.locator('#field-message')).toContainText('Путешествие в разработке');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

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
    await shot('yard');
    await page.touchscreen.tap(house.x + house.width / 2, house.y + house.height * 0.65);
    await expect(ui('journal-Overview')).toBeVisible();
    await page.keyboard.press('Escape');
    await ui('base-open').tap();
    await expect(ui('base-editor')).toBeVisible();
    await expect(ui(/^base-cell-/)).toHaveCount(72);
    await expect(page.locator('.base-card')).toHaveCount(4);
    for (const { objectId } of yard) await expect(ui('base-installed-' + objectId)).toBeInViewport();
    await shot('editor');
    await ui('base-back').tap();
    await expect(ui('base-open')).toBeFocused();
    expect(await api(request, sessionKey, '/api/home-base')).toEqual(home);

    await page.reload();
    await ready();
    const started = page.waitForResponse('**/api/game-run/start');
    await ui('gate-arena').tap();
    const response = await started;
    expect(response.ok()).toBe(true);
    expect((await response.json()).data.mushroomId).toBe('thalla');
    await waitForPrepReady(page);
  }
  expect(errors).toEqual([]);
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify({
    revision, mode, chromium: page.context().browser().version(), viewport: page.viewportSize(),
    home, scene, loaded, screenshots
  }, null, 2) + '\n');

  if (mode === 'interactive') {
    console.log('Forest Edge ready. Walk with clicks or arrows. Close the tab to finish.');
    test.setTimeout(0);
    await page.waitForEvent('close', { timeout: 0 });
  }
});
