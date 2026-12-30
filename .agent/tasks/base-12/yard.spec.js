import { evidenceDir } from '../../../tests/game/evidence-path.js';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { writeFile, readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { createApp } from '../../../app/server/create-app.js';
import { getDb, query } from '../../../app/server/db.js';
import { api } from '../../../tests/game/e2e-helpers.js';
import { open } from '../../../tests/game/home-base-fixture.js';
import { useEstateArt, verifiedArt } from '../../../tests/game/home-base-art.js';
import { benchId, moss, yard } from '../../../tests/game/home-base-yard.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';

// Preserve the reviewed frames on reruns.
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const assets = verifiedArt(true, true, true);
let server;

// No price, sale endpoint or public grant. Read active fixtures after delisting.
const study = {
  mount() {},
  async inventory(id, client) {
    const { rows } = await query(
      "SELECT asset_id FROM player_asset_instances WHERE player_id=$1 AND status='active' " +
      "AND acquisition_source='test' AND asset_id IN ($2,$3) ORDER BY asset_id", [id, benchId, moss], client);
    return { owned: rows.map(r => r.asset_id) };
  }
};
test.beforeAll(async () => {
  process.env.NODE_ENV = 'test-sqlite';
  server = (await createApp({ testHomeShop: study })).listen(23812, '127.0.0.1');
  await once(server, 'listening');
});
test.afterAll(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await (await getDb()).sequelize.close();
});

async function visible(...buttons) {
  for (const button of buttons) {
    await expect(button).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && el.scrollWidth <= el.clientWidth &&
        el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), { message: String(button) }).toBe(true);
  }
}

for (const [width, height] of [[348,620],[390,844],[1440,900],[375,667],[1280,800]]) {
  test.describe(String(width), () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: width === 390 ? 2 : 1 });
    test('[Req 15-B2/B3/B4/B6/B7] walk, preview, confirm, reopen and visit the house', async ({ page, request }) => {
      const errors = [];
      const loaded = {};
      const responses = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', res => {
        if (res.url().includes('/__estate__/')) {
          const file = res.url().split('/').pop();
          responses.push(res.body().then(bytes => { loaded[file] = hash(bytes); }));
        }
      });
      const reduced = width === 348 || width === 1280;
      await page.emulateMedia({ reducedMotion: width === 348 ? 'reduce' : 'no-preference' });
      await useEstateArt(page, true, true);
      const { ui, frame, stage, sessionKey, read } = await open(page, request);
      const profile = () => api(request, sessionKey, '/api/bootstrap');
      const { player, wallet } = await profile();
      expect((await read()).owned).toEqual([]);
      for (const id of [benchId, moss]) {
        await query("INSERT INTO player_asset_instances (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json) " +
          "VALUES ($1,$2,$3,'test',$3,'active',$4,'{}')", ['yard-' + id, player.id, id, new Date().toISOString()]);
      }
      const put = placements => api(request, sessionKey, '/api/home-base', 'PUT', {
        expectedRevision: 0, introduced: true, mapVersion: 2, placements
      });
      const before = await put(yard.slice(0, 3));
      expect(before.owned).toEqual([benchId, moss]);
      expect(before).not.toHaveProperty('offer');
      const saved = [];
      page.on('request', req => {
        if (req.method() === 'PUT' && req.url().endsWith('/api/home-base')) saved.push(req.postDataJSON());
      });
      async function reload() {
        await page.reload();
        await expect(stage).toHaveAttribute('aria-busy', 'false');
        if (width === 1280) await page.evaluate(() => document.documentElement.classList.add('reduced-motion'));
        if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
        await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
        await expect(page.getByTestId('field-action')).toBeEnabled();
        await visible(ui('open'));
      }
      const shot = async name => {
        await page.mouse.move(0,0);
        const file = width + '-' + name;
        await captureScreenshot(page, null, file + '.png', { description: 'Forest Edge A · ' + name });
        const sidecar = JSON.parse(await readFile(evidenceDir() + '/' + file + '.json'));
        expect(sidecar).toMatchObject({ brokenImages: [], overflowX: false, rawStatusTokens: [], document: { scrollY: 0 } });
      };
      async function walk(x, y) {
        await stage.evaluate((el, point) => {
          const { walk, view } = el.fieldGame.scene.scenes[0];
          walk.move(point);
          walk.update(Infinity, view);
        }, { x, y });
        await expect.poll(frame).toMatchObject({ foot: { x, y }, target: null });
        await stage.evaluate(el => new Promise(resolve => el.fieldGame.events.once('postrender', resolve)));
      }
      const walls = () => stage.evaluate(el => el.fieldGame.fieldAssets.map.collision);
      const checkTray = async () => {
        await expect(page.getByTestId(/^base-cell-/)).toHaveCount(72);
        const cards = page.locator('.base-card');
        await expect(cards).toHaveCount(4);
        await visible(...await cards.all(), ui('back'));
        const gaps = await cards.evaluateAll(elements => elements.map(el => {
          const range = document.createRange();
          range.selectNodeContents(el.lastChild);
          const label = range.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          return Math.min(label.left - rect.left, rect.right - label.right);
        }));
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(3.9);
      };
      await reload();
      await expect(page.locator('.field-gate')).toHaveCount(2);
      await shot('start');
      await walk(2150, 1510);
      await shot('before');
      const baseWalls = await walls();
      await ui('open').tap();
      await checkTray();
      await expect(ui(moss)).toHaveAccessibleName('Мох · В запасе');
      await shot('stock');
      // Move the bench in a draft. Its real wall must not follow the preview.
      await ui('installed-' + benchId).tap();
      await ui('move').tap();
      await page.keyboard.press('ArrowDown');
      await expect(ui('place')).toBeEnabled();
      expect(await walls()).toEqual(baseWalls);
      await ui('back').tap();
      await ui(moss).tap();
      await ui('cell-28').focus();
      await ui('cell-28').tap();
      await expect(ui('status')).toHaveText('Место занято');
      await expect(ui('place')).toBeDisabled();
      await shot('overlap');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowLeft');
      await expect(ui('cell-33')).toBeFocused();
      await visible(ui('cell-33'), ui('place'), ui('back'));
      await expect(ui('place')).toBeEnabled();
      await shot('preview');
      await page.keyboard.press('Escape');
      await expect(ui(moss)).toBeVisible();
      expect(await read()).toEqual(before);
      expect(await walls()).toEqual(baseWalls);
      expect(saved).toEqual([]);
      await ui(moss).tap();
      await ui('cell-33').tap();
      await ui('place').tap();
      await expect(ui('installed-' + moss)).toBeVisible();
      await checkTray();
      await shot('installed');
      const confirmed = await read();
      expect(confirmed).toMatchObject({ placements: yard, revision: 2, mapVersion: 2 });
      expect(saved).toHaveLength(1);
      expect(await walls()).toEqual(baseWalls);
      await ui('back').tap();
      await shot('after');
      await reload();
      expect(await read()).toEqual(confirmed);
      await walk(2150, 1510);
      await shot('yard');
      if (process.env.YARD_DEMO === '1') { test.setTimeout(0); await page.pause(); }
      const scene = await stage.evaluate(el => {
        const { view, children, game } = el.fieldGame.scene.scenes[0];
        const node = id => children.getByName(id);
        const m = node('velvet_spore_mat');
        const target = { x: m.x, y: m.y - m.displayHeight / 2 };
        return { zoom: view.zoom, dpr: devicePixelRatio, buffer: [game.canvas.width, game.canvas.height],
          bounds: ['mushroom_house', 'mushroom_lantern', 'oyster_bench', 'velvet_spore_mat'].map(id => {
            const obj = node(id);
            return view.bounds({ x: obj.x - obj.displayWidth / 2, y: obj.y - obj.displayHeight,
              width: obj.displayWidth, height: obj.displayHeight });
          }),
          anchor: [m.x, m.y], origin: [m.list[0].displayOriginX, m.list[0].displayOriginY],
          depth: m.depth, size: [m.displayWidth, m.displayHeight], layers: m.list.length,
          touch: view.bounds({ ...target, width: 0, height: 0 }), destination: view.invert(view.bounds({ ...target, width: 0, height: 0 })),
          shadow: node('shadow').depth, reduced: game.effects.reduced() };
      });
      expect(scene).toMatchObject({ anchor: [1976, expect.any(Number)], origin: [128,177], layers: 1, reduced });
      for (const b of scene.bounds) {
        expect(b.x).toBeGreaterThan(0);
        expect(b.x + b.width).toBeLessThan(width);
        expect(b.y).toBeGreaterThan(0);
        expect(b.y + b.height).toBeLessThan(height);
      }
      expect(scene.size[0]).toBeCloseTo(136);
      expect(scene.depth).toBeLessThan(scene.shadow);
      await page.touchscreen.tap(scene.touch.x, scene.touch.y);
      await expect.poll(async () => {
        const { foot } = await frame();
        return Math.hypot(foot.x - scene.destination.x, foot.y - scene.destination.y);
      }).toBeLessThan(5);
      await expect.poll(async () => (await frame()).target).toBeNull();
      await shot('moss');
      await walk(1904,1192);
      await shot('door');
      await walk(2150,1510);
      const door = await stage.evaluate(el => {
        const { view, children } = el.fieldGame.scene.scenes[0];
        const h = children.getByName('mushroom_house');
        return view.bounds({ x: h.x, y: h.y - h.displayHeight * 0.35, width: 0, height: 0 });
      });
      await page.touchscreen.tap(door.x, door.y);
      await expect(page.getByTestId('journal-Overview')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(ui('open')).toBeVisible();
      await walk(1750, 1200);
      const rhythm = await stage.evaluate(el => {
        const game = el.fieldGame;
        const { children } = game.scene.scenes[0];
        const lamp = children.getByName('mushroom_lantern').list.at(-1);
        const hits = new Set();
        for (let t = 0; t < 120000; t += 50) {
          game.effects.update(50, game.effects.reduced(), t);
          const insect = children.getByName('firefly').visible;
          if (lamp.alpha < 0.26 || lamp.alpha > 0.36 || (insect && lamp.alpha > 0.26)) throw Error('Overlapping effects');
          if (insect) hits.add('firefly');
          if (lamp.alpha > 0.26) hits.add('lamp');
        }
        return [...hits];
      });
      if (reduced) expect(rhythm).toEqual([]);
      else expect(rhythm).toContain('lamp');
      await walk(2408,1912);
      await walk(896,760);
      expect((await profile()).wallet.balance).toBe(wallet.balance);
      expect(saved).toHaveLength(1);
      await Promise.all(responses);
      for (const [file, bytes] of assets) expect(loaded[file]).toBe(hash(bytes));
      expect(errors).toEqual([]);
      await writeFile(evidenceDir() + '/' + width + '-proof.json', JSON.stringify({ loaded, confirmed, scene, rhythm, saved }, null, 2));
    });
  });
}

test('[Req 15-B2/B3/B6] leave a north exit or return safely on a remote enclosure', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await useEstateArt(page, true, true);
  const { ui, frame, stage, sessionKey, read } = await open(page, request);
  const { player } = await api(request, sessionKey, '/api/bootstrap');
  await query("INSERT INTO player_asset_instances (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json) " +
    "VALUES ($1,$2,$3,'test',$3,'active',$4,'{}')", ['yard-' + benchId, player.id, benchId, new Date().toISOString()]);
  const home = { ...yard[0], col: 6, row: 0 };
  const light = { ...yard[1], col: 9, row: 0 };
  const seat = { ...yard[2], col: 8, row: 1 };
  const save = (expectedRevision, placements) => api(request, sessionKey, '/api/home-base', 'PUT', {
    expectedRevision, introduced: true, mapVersion: 2, placements
  });
  await save(0, [home, light]);
  await page.reload();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const start = await frame();
  await stage.evaluate(el => {
    const game = el.fieldGame;
    const { walk } = game.scene.scenes[0];
    window.entries = [];
    game.events.on('field-entry', entry => window.entries.push(entry.gate));
    walk.move({ x: 1832, y: 472 });
    walk.update(Infinity);
  });
  await expect.poll(frame).toMatchObject({ foot: { x: 1832, y: 472 } });
  await ui('open').tap();
  await ui(benchId).tap();
  await ui('cell-8').tap();
  await expect(ui('place')).toBeDisabled();
  await expect(ui('status')).toHaveText('Оставьте Тхалле выход');
  await captureScreenshot(page, null, 'north.png', { description: 'Trapped foot at the north edge' });
  await ui('cell-9').tap();
  await expect(ui('place')).toBeEnabled();
  const remote = await save(1, [home, light, seat]);
  await ui('place').tap();
  await expect(ui('status')).toContainText('Участок изменён');
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  expect(await read()).toEqual(remote);
  expect(await frame()).toMatchObject({ foot: start.foot, target: null });
  expect(await page.evaluate(() => window.entries)).toEqual([]);
  expect(await page.evaluate(() => window.battles)).toBe(0);
});
