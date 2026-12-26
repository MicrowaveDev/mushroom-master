import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { createApp } from '../../../app/server/create-app.js';
import { getDb, query } from '../../../app/server/db.js';
import { api, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { open } from '../../../tests/game/home-base-fixture.js';
import { useEstateArt } from '../../../tests/game/home-base-art.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';

const wide = process.env.PLAYWRIGHT_TEST_BACKEND_PORT === '23818';
const port = wide ? 23818 : 23809;
const raw = wide ? import.meta.dirname + '/../base-8b/raw/recovery'
  : process.env.BASE6_DEMO === '1' ? 'tmp/base6-demo' : import.meta.dirname + '/raw';
const lamp = 'mushroom_lantern';
const house = 'mushroom_house';
const endpoint = '/api/home-base';
let server;

test.beforeAll(async () => {
  if (process.env.SQLITE_STORAGE !== `tmp/playwright-e2e-${port}.sqlite` || process.env.DATABASE_URL !== '' ||
      process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== String(port)) throw Error('Require isolated SQLite');
  process.env.NODE_ENV = 'test-sqlite';
  server = (await createApp()).listen(port, '127.0.0.1');
  await once(server, 'listening');
});
test.afterAll(async () => {
  if (!server?.listening) return;
  await new Promise(resolve => server.close(resolve));
  await (await getDb()).sequelize.close();
});

test('[Req 15-B6/C/I/J/K] re-edit, disable, restore and resume on one account', async ({ page, request }) => {
  await useEstateArt(page);
  const starts = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req.postDataJSON().mode);
  });
  const { ui, frame, stage, sessionKey, read } = await open(page, request);
  const bootstrap = () => api(request, sessionKey, '/api/bootstrap');
  const before = await bootstrap();
  const shot = async (name, description) => {
    await page.mouse.move(0, 0);
    await captureScreenshot(page, raw, name + '.png', { description });
  };
  const reload = async () => {
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await expect.poll(() => stage.evaluate(el =>
      el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    await page.evaluate(() => { delete window.fieldMock; });
  };
  const tap = async (...names) => { for (const name of names) await ui(name).tap(); };
  const save = async (...steps) => {
    await tap(...steps);
    await expect(ui('status')).toHaveText('Сохранено');
  };
  await tap('open');
  await save(lamp, 'cell-6', 'place');
  await save(house, 'cell-1', 'place');
  await tap('back');
  await reload();
  await tap('open');
  await shot('reopen', 'Both items in use. Select an occupied cell.');
  await tap('cell-2', 'move', 'cell-0');
  await expect(ui('place')).toBeDisabled();
  await shot('overlap', 'House would cover the lamp');
  await page.evaluate(() => window.nativeBack());
  expect((await read()).revision).toBe(2);
  await save('cell-6', 'store');
  await save('cell-2', 'move', 'cell-0', 'place');
  await save('cell-0', 'store');
  await tap('back');
  await reload();
  expect((await read()).placements).toEqual([]);
  await tap('open');
  await shot('stock', 'Both items available after reload');
  await save(house, 'cell-0', 'place');
  await save(lamp, 'cell-9', 'place');
  const saved = await read();
  expect(saved).toMatchObject({ revision: 7, introduced: true, placements: [
    { objectId: house, col: 6, row: 0 }, { objectId: lamp, col: 9, row: 1 }
  ] });
  await tap('back');

  const report = [];
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const field = document.querySelector('[data-testid=home-field-stage][aria-busy=false]');
      if (!field?.fieldGame) return;
      observer.disconnect();
      field.fieldGame.events.once('postrender', () => { window.renderedAt = performance.now(); });
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-busy'] });
  });
  async function check(name, status) {
    await reload();
    const data = await bootstrap();
    expect(data.activeMushroomId).toBe('thalla');
    expect(data.wallet.balances).toEqual(before.wallet.balances);
    expect(data.progression.thalla.mycelium).toBe(before.progression.thalla.mycelium);
    if (status) {
      expect(data).not.toHaveProperty('homeBase');
      for (const method of ['GET','PUT']) {
        const response = await request.fetch(endpoint, { method, headers: { 'X-Session-Key': sessionKey },
          data: method === 'PUT' ? { mapVersion: 2, expectedRevision: 7, placements: [], introduced: true } : undefined });
        expect(response.status()).toBe(status);
      }
    } else {
      expect(data.homeBase).toEqual(saved);
      expect((await frame()).walls.slice(-2).sort()).toEqual([house, lamp]);
    }
    await expect(ui('open')).toHaveCount(status ? 0 : 1);
    await page.getByTestId('field-action').tap({ trial: true });
    await expect(page.getByTestId('gate-journey')).toHaveAccessibleName('Путешествие · Скоро');
    await expect(page.getByTestId('gate-arena')).toBeVisible();
    const map = await stage.evaluate(el => el.fieldGame.fieldAssets.map.world.width);
    expect(map).toBe(status ? 1792 : 2560);
    // The arrival animation can compress the frame by 4% for up to 1.6 s.
    await page.waitForFunction(() => performance.now() - window.renderedAt > 1600);
    await expect.poll(() => stage.evaluate(el => {
      const player = el.fieldGame.scene.scenes[0].children.getByName('player');
      return player.scaleX === player.scaleY;
    })).toBe(true);
    await shot(name, name + ' · Thalla, Arena and Journey');
    // A uses a 48×64 crop, C the full 128×128. Compare vertical scale and opaque extent.
    const size = await stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      const player = scene.children.getByName('player');
      const { cutX, cutY, cutWidth, cutHeight, source } = player.frame;
      const canvas = document.createElement('canvas');
      canvas.width = cutWidth;
      canvas.height = cutHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source.image, -cutX, -cutY);
      const data = ctx.getImageData(0, 0, cutWidth, cutHeight).data;
      const rows = [];
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] >= 128) rows.push(Math.floor(i / (4 * cutWidth)));
      }
      const height = player.displayHeight * scene.view.zoom;
      return { cutWidth, cutHeight, height, visible: (rows.at(-1) - rows[0] + 1) * height / cutHeight };
    });
    expect(size.visible).toBeGreaterThanOrEqual(76);
    expect(size.visible).toBeLessThanOrEqual(92);
    report.push({ name, map, status: status || 200, size, ...await frame() });
  }
  await check('enabled', 0);
  process.env.HOME_BASE_PILOT = '0';
  await check('disabled', 403);
  process.env.HOME_BASE_PILOT = '1';
  await query('UPDATE player_home_state SET map_version=3 WHERE player_id=$1', [before.player.id]);
  await check('future', 409);
  await query('UPDATE player_home_state SET map_version=2 WHERE player_id=$1', [before.player.id]);
  await check('restored', 0);
  for (const row of report) {
    expect(row.foot).toEqual(report[0].foot);
    expect(row.size.height).toBeCloseTo(report[0].size.height, 2);
  }
  await writeFile(raw + '/rollback.json', JSON.stringify({ report, saved }, null, 2));
  await tap('open');
  await shot('restored-plot', 'Both objects restored in their new locations');
  await tap('back');
  if (process.env.BASE6_DEMO === '1') {
    test.setTimeout(0);
    await page.pause();
    return;
  }
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.battleLimit = { used: 10, limit: 10 };
    await route.fulfill({ response, json });
  }, { times: 1 });
  await reload();
  const capped = page.getByTestId('field-action');
  await expect(capped).toHaveAttribute('aria-disabled', 'true');
  const lock = await capped.boundingBox();
  await page.touchscreen.tap(lock.x + lock.width / 2, lock.y + lock.height / 2);
  await expect(page.getByRole('dialog')).toContainText('Сегодня нельзя');
  await shot('limit', 'Daily cap, no new run');
  await page.keyboard.press('Escape');
  await tap('open', 'back');
  expect(starts).toEqual([]);

  // Alternate complete reloads, same account, warm cache, real server switch.
  const timings = [];
  for (const pilot of ['0','1','1','0','0','1']) {
    process.env.HOME_BASE_PILOT = pilot;
    await reload();
    await expect(ui('open')).toHaveCount(Number(pilot));
    const metrics = await stage.evaluate(el => new Promise(resolve => {
      const game = el.fieldGame;
      const scene = game.scene.scenes[0];
      const gaps = [];
      let last = performance.now();
      scene.walk.move({ x: 1300, y: 704 });
      function sample() {
        const now = performance.now();
        gaps.push(now - last);
        last = now;
        if (gaps.length < 90) return;
        game.events.off('postrender', sample);
        gaps.sort((a,b) => a - b);
        resolve({ first: window.renderedAt, p50: gaps[45], p95: gaps[85], x: scene.walk.foot.x });
      }
      game.events.on('postrender', sample);
    }));
    expect(metrics.x).toBeGreaterThan(896);
    expect(metrics.first).toBeGreaterThan(0);
    timings.push({ pilot, ...metrics });
  }
  await writeFile(raw + '/timings.json', JSON.stringify(timings, null, 2));
  await reload();
  await page.route('**/api/game-run/start', async route => {
    const response = await route.fetch();
    await new Promise(resolve => setTimeout(resolve, 900));
    await route.fulfill({ response });
  });
  const action = page.getByTestId('field-action');
  const box = await action.boundingBox();
  await action.tap();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await waitForPrepReady(page);
  await page.goBack();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(action).toHaveAccessibleName('Продолжить');
  await action.tap();
  await waitForPrepReady(page);
  expect(starts).toEqual(['solo']);
});
