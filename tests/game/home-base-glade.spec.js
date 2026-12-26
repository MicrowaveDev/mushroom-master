import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { contact, radius } from '../../app/shared/home-field/geometry.js';
import { open } from './home-base-fixture.js';
import { useEstateArt } from './home-base-art.js';
import { api } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/base-8b/raw/walk');
test.skip(process.env.HOME_BASE_FOREST !== '1' || process.env.HOME_BASE_PILOT !== '1', 'Needs isolated tree studies');
test.use({ hasTouch: true, video: { mode: 'on', size: { width: 1440, height: 900 } } });

async function furnish(page, request) {
  await useEstateArt(page);
  const fixture = await open(page, request);
  const { sessionKey, stage } = fixture;
  const placements = [
    { objectId: 'mushroom_house', col: 7, row: 0 },
    { objectId: 'mushroom_lantern', col: 6, row: 1 }
  ];
  await api(request, sessionKey, '/api/home-base', 'PUT', {
    expectedRevision: 0, introduced: true, mapVersion: 2, placements
  });
  await page.reload();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  expect((await fixture.read()).placements).toEqual(placements);
  await expect.poll(() => stage.evaluate(el => {
    const { children } = el.fieldGame.scene.scenes[0];
    const hero = children.getByName('player');
    return children.getByName('veil').alpha === 0 && hero.scaleX === hero.scaleY;
  })).toBe(true);
  return fixture;
}

for (const [width, height] of [[348,620],[390,844],[1440,900]]) test.describe(String(width), () => {
  test('[Req 15-B2/B3/B4/H/I] walk around the glade to both southern corners and back at ' + width,
    async ({ page, request }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: width === 390 ? 'no-preference' : 'reduce' });
      const { stage, frame, ui } = await furnish(page, request);
      if (width === 348) await page.addStyleTag({ content: 'html {font-size:125%!important}' });
      const action = page.getByTestId('field-action');
      const gate = id => page.getByTestId('gate-' + id);
      const data = await stage.evaluate(el => {
        const game = el.fieldGame;
        const { textures, walk, children } = game.scene.scenes[0];
        const map = game.fieldAssets.map;
        el.path = [];
        el.entries = [];
        game.events.on('field-walked', () => el.path.push({ ...walk.foot }));
        game.events.on('field-entry', e => el.entries.push(e.gate));
        const trees = textures.getTextureKeys().filter(k => /^(spruce|birch|willow)_0[12]$/.test(k)).sort();
        return { world: map.world, walls: map.collision, trees,
          frame: children.getByName('player').frame.height, map: map.walkBounds };
      });
      expect(data.frame).toBe(128);
      expect(data.trees).toEqual(['birch_01','birch_02','spruce_01','spruce_02','willow_01','willow_02']);
      expect(data.world).toMatchObject({ width: 2560, height: 2560 });
      const states = {};
      async function record(name) {
        await action.tap({ trial: true });
        await ui('open').tap({ trial: true });
        await expect(page.getByTestId(/^base-cell-/)).toHaveCount(0);
        const snapshot = await stage.evaluate(async el => {
          const game = el.fieldGame;
          await new Promise(resolve => game.events.once('postrender', resolve));
          const { children, view, walk, cameras } = game.scene.scenes[0];
          const hero = children.getByName('player');
          const camera = cameras.main;
          const p = camera.matrix.transformPoint(hero.x - camera.scrollX, hero.y - camera.scrollY);
          const expected = view.project(walk.foot);
          const rect = game.canvas.getBoundingClientRect();
          const hit = view.fromClient({ clientX: rect.x + p.x, clientY: rect.y + p.y }, rect);
          const shade = view.bounds(children.getByName('clearing').getBounds());
          return { origin: view.origin, zoom: view.zoom, foot: walk.foot, hero: view.bounds(hero.getBounds()),
            error: Math.hypot(p.x - expected.x, p.y - expected.y), hit: Math.hypot(hit.x - walk.foot.x, hit.y - walk.foot.y),
            covered: shade.x <= 0.01 && shade.y <= 0.01 &&
              shade.x + shade.width >= rect.width - 0.01 && shade.y + shade.height >= rect.height - 0.01 };
        });
        expect(snapshot.error).toBeLessThan(0.05);
        expect(snapshot.hit).toBeLessThan(0.1);
        expect(snapshot.covered).toBe(true);
        const b = snapshot.hero;
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.height).toBeLessThan((await action.boundingBox()).y);
        await captureScreenshot(page, raw, width + '-' + name + '.png', { description: 'Forest edge · ' + name });
        states[name] = snapshot;
        return snapshot;
      }
      async function key(code, axis, limit) {
        await page.keyboard.down(code);
        await expect.poll(async () => (await frame()).foot[axis], { timeout: 24000 }).toBe(limit);
        await page.keyboard.up(code);
      }
      async function walk(x, y) {
        const p = await stage.evaluate((el, point) => el.fieldGame.scene.scenes[0].view.project(point), { x, y });
        expect(await page.evaluate(p => document.elementFromPoint(p.x, p.y)?.tagName, p)).toBe('CANVAS');
        await page.touchscreen.tap(p.x, p.y);
        await expect.poll(async () => {
          const state = await frame();
          return state.target ? Infinity : Math.hypot(state.foot.x - x, state.foot.y - y);
        }, { timeout: 15000 }).toBeLessThan(2);
      }
      const start = await record('start');
      expect(start.foot).toMatchObject({ x: 896, y: 760 });
      for (const id of ['arena','journey']) await expect(gate(id)).toBeInViewport({ ratio: 1 });
      await key('ArrowRight', 'x', 2408);
      await record('east');
      await key('ArrowDown', 'y', 1912);
      const edge = await record('corner');
      expect(edge.foot.x).toBe(2408);
      expect(edge.hero.height).toBeCloseTo(start.hero.height);
      expect(edge.origin.y).toBeLessThan(start.origin.y);
      for (const id of ['arena','journey']) await expect(gate(id)).toHaveCount(0);
      await action.tap();
      await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
      await ui('open').tap();
      await page.keyboard.press('Escape');
      await expect(ui('open')).toBeFocused();
      expect((await frame()).origin).toEqual(edge.origin);
      if (width < 400) {
        await page.setViewportSize({ width: height, height: width });
        await page.addStyleTag({ content: '.game-application { --tg-safe-area-inset-left:32px }' });
        await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(height);
        expect((await record('turn')).foot).toEqual(edge.foot);
      }
      // A real tap at the center of the last cell, after changing projection.
      await walk(2264, 1768);
      if (width < 400) {
        await page.setViewportSize({ width, height });
        await page.addStyleTag({ content: '.game-application { --tg-safe-area-inset-left:0px }' });
        await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(width);
      }
      await record('last-cell');
      await key('ArrowLeft', 'x', 480);
      await key('ArrowDown', 'y', 1912);
      await record('garden');
      await walk(680, 1768);
      await walk(680, 1330);
      await walk(1000, 1330);
      await record('south');
      await walk(1370, 1320);
      await walk(1390, 965);
      await walk(1400, 760);
      await record('fork');
      await walk(896, 760);
      const returned = await record('return');
      expect(returned.origin.x).toBeCloseTo(start.origin.x, 1);
      expect(returned.origin.y).toBeCloseTo(start.origin.y, 1);
      await stage.evaluate(el => {
        el.gates = [];
        const game = el.fieldGame;
        const { walk } = game.scene.scenes[0];
        const stamp = (event, target) => el.gates.push({ event, target, foot: { ...walk.foot } });
        for (const type of ['pointerdown', 'pointerup', 'click']) {
          document.addEventListener(type, e => stamp(type, e.target.tagName), true);
        }
        for (const type of ['field-target', 'field-entry', 'field-cancel', 'field-covered']) {
          game.events.on(type, e => stamp(type, e?.gate || e?.reason));
        }
      });
      await gate('journey').tap();
      try {
        await expect(page.getByRole('dialog')).toBeVisible({ timeout: 12000 });
      } finally {
        await writeFile(path.join(raw, width + '-journey.json'), JSON.stringify(
          await stage.evaluate(el => ({ entries: el.entries, gates: el.gates })), null, 2));
      }
      await captureScreenshot(page, raw, width + '-gate.png', { description: 'Journey reached after return' });
      if (width === 1440) {
        // Emulate the delayed click even on frames where the browser already dispatched it.
        const dialog = page.getByRole('dialog');
        await dialog.dispatchEvent('click', { detail: 1 });
        await expect(dialog).toBeVisible();
        await page.touchscreen.tap(10, 10);
      } else await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await gate('arena').tap();
      await expect.poll(() => page.evaluate(() => window.battles), { timeout: 12000 }).toBe(2);
      const trace = await stage.evaluate(el => ({ path: el.path, entries: el.entries, gates: el.gates }));
      expect(trace.entries).toEqual(['journey', 'arena']);
      expect(trace.gates.filter(e => e.event === 'field-target').map(e => e.target)).toEqual(trace.entries);
      expect(radius).toBe(28);
      for (const foot of trace.path) {
        if (data.walls.some(r => contact(foot, foot, r) <= 1)) throw Error('Collision at ' + JSON.stringify(foot));
      }
      expect(errors).toEqual([]);
      await writeFile(path.join(raw, width + '-trace.json'), JSON.stringify({ ...data, radius, states, ...trace }, null, 2));
    });
});

// A separate overview for like-for-like review against B, never the player camera.
// The synthetic safe frame fixes zoom = 0.5 and makes the gate-to-spawn scale 1:1.
test('[Req 15-R2/W] inspect the whole glade in the live renderer', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 1280 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { stage } = await furnish(page, request);
  await page.addStyleTag({ content: `
    .field-play {position:fixed; inset:40px auto auto 188px; width:520px; height:500px}
    .field-hud,.field-hint,.field-ring {visibility:hidden}
  ` });
  await expect.poll(() => stage.evaluate(el => {
    const { view } = el.fieldGame.scene.scenes[0];
    return [view.project({ x:0, y:0 }),view.project({ x:2560, y:2560 })];
  })).toEqual([{ x:0, y:0 },{ x:1280, y:1280 }]);
  await captureScreenshot(page, raw, 'world.png', { description:'Phaser overview · review framing, HUD hidden' });
});
