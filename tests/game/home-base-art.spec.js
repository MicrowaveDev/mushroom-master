import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { captureScreenshot } from './screenshot-capture.js';
import { open } from './home-base-fixture.js';
import { useEstateArt } from './home-base-art.js';

const raw = path.join(repoRoot, '.agent/tasks/base-8b/raw/art');
const lamp = 'mushroom_lantern';
const house = 'mushroom_house';
test.skip(process.env.HOME_BASE_ART !== '1', 'Local ART-P and ART-Q files required');
test.use({ hasTouch: true });

async function visit(page, request, width, height) {
  await page.setViewportSize({ width, height });
  await useEstateArt(page);
  const home = await open(page, request);
  if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
  return home;
}

async function furnish(ui) {
  await ui('open').tap();
  for (const [id, cell] of [[lamp, 6], [house, 1]]) {
    await ui(id).tap();
    await ui('cell-' + cell).tap();
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
  }
}

async function pose(stage, x, y) {
  return stage.evaluate(async (el, pos) => {
    const game = el.fieldGame;
    const scene = game.scene.scenes[0];
    const { children, view, walk } = scene;
    Object.assign(walk.foot, pos, { facing: 'down' });
    game.events.emit('field-walked');
    await new Promise(resolve => game.events.once('postrender', resolve));
    const player = children.getByName('player');
    const props = [children.getByName('mushroom_house'), children.getByName('mushroom_lantern')];
    return { zoom: view.zoom, frame: player.frame.height, origin: player.originY, depth: player.depth,
      shadow: children.getByName('shadow').y, foot: view.worldY(pos.y),
      props: props.map(p => ({ anchor: view.bounds({ x: p.x, y: p.y, width: 0, height: 0 }),
        depth: p.depth, height: p.displayHeight * view.zoom, light: p.list.at(-1).alpha })) };
  }, { x, y });
}

for (const [width, height] of [[348,620],[390,844],[1440,900]]) {
  test('[Req 15-B4] local art, depth and Journal at ' + width, async ({ page, request }) => {
    const { ui, frame, stage, read } = await visit(page, request, width, height);
    expect(await stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      const player = scene.children.getByName('player');
      const lids = scene.children.getByName('blink');
      return Array.from({ length: 32 }, (_, i) => player.texture.get(i)).every((frame, i) =>
        frame.cutWidth === 128 && frame.cutHeight === 128 && frame.cutX === i % 8 * 128 &&
        frame.cutY === Math.floor(i / 8) * 128) && lids.scaleX === player.scaleX * 2 && lids.scaleY === player.scaleY * 2;
    })).toBe(true);
    const shot = name => captureScreenshot(page, raw, width + '-' + name + '.png', { description: 'Estate ' + name });
    await furnish(ui);
    await shot('editor');
    await ui('back').tap();
    const results = {};
    for (const [i, x] of [1760,1544].entries()) {
      for (const [side, y] of [['behind', i ? 504 : 366], ['front', 720]]) {
        const name = (i ? 'lamp-' : 'house-') + side;
        const state = results[name] = await pose(stage, x, y);
        expect(state.frame).toBe(128);
        expect(state.origin).toBe(62 / 64);
        expect(state.shadow).toBeCloseTo(state.foot);
        expect(state.depth > state.props[i].depth).toBe(side === 'front');
        expect(state.props[i].height).toBeCloseTo(Math.max(i ? 56 : 100, (i ? 107 * 226 / 184 : 276 * 444 / 482) * state.zoom));
        expect(state.props[i].light).toBeGreaterThan(0);
        await shot(name);
        if (width === 390 && name === 'house-front') {
          const before = await frame();
          const [window, hair] = await stage.evaluate(el => {
            const { children, view, textures } = el.fieldGame.scene.scenes[0];
            const hero = children.getByName('player');
            const building = children.getByName('mushroom_house');
            const { x, y, width, height } = view.bounds(hero.getBounds());
            const left = Math.ceil(x);
            const top = Math.ceil(y);
            const samples = [[], []];
            // Choose actual transparent padding and opaque hair over
            // solid pixels of the house, away from antialiased edges.
            for (let j = top + 16; j < top + height / 2; j++) {
              for (let i = left + 4; i < left + width / 2; i++) {
                const px = (i - view.origin.x) / view.zoom;
                const py = (j - view.origin.y) / view.zoom;
                const u = Math.floor((px - hero.x) / hero.scaleX + hero.displayOriginX);
                const v = Math.floor((py - hero.y) / hero.scaleY + hero.displayOriginY);
                const a = textures.getPixelAlpha(u, v, hero.texture.key, hero.frame.name);
                const b = textures.getPixelAlpha(Math.floor((px - building.x) / building.scaleX + 241),
                  Math.floor((py - building.y) / building.scaleY + 444), 'mushroom_house', 'visible');
                if (b > 200 && (a === 0 || a > 240)) samples[Number(a > 0)].push([i, j]);
              }
            }
            return samples.map(points => points[Math.floor(points.length / 2)]);
          });
          expect(window).toBeDefined();
          expect(hair).toBeDefined();
          await page.touchscreen.tap(...window);
          await expect(page.getByTestId('journal-Overview')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.locator('dialog')).not.toBeVisible();
          expect(await frame()).toEqual(before);
          await page.touchscreen.tap(...hair);
          await expect(page.getByTestId('journal-Overview')).toHaveCount(0);
          expect((await frame()).paused).toBe(false);
          await stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.cancel('test'));
        }
      }
    }
    results.approach = await pose(stage, 1620, 760);
    await shot('approach');
    const state = results.plot = await pose(stage, 1950, 754);
    await shot('plot');
    await writeFile(path.join(raw, width + '-state.json'), JSON.stringify(results, null, 2));
    const before = await frame();
    const { anchor, height: size } = state.props[0];
    await page.touchscreen.tap(anchor.x, anchor.y - size / 2);
    await expect(page.getByTestId('journal-Overview')).toBeVisible();
    await shot('journal');
    await page.evaluate(() => window.nativeBack());
    await expect(page.locator('dialog')).not.toBeVisible();
    expect(await frame()).toEqual(before);
    await page.getByTestId('field-menu').click();
    await page.getByTestId('field-profile').click();
    await expect(page.getByTestId('journal-Overview')).toBeVisible();
    expect((await read()).placements).toHaveLength(2);
  });
}

test('[Req 15-B4] failed artwork shows a static field and retry restores the plot', async ({ page, request }) => {
  const { ui, stage, read } = await visit(page, request, 390, 844);
  await furnish(ui);
  const saved = await read();
  for (const file of ['C', lamp, house]) {
    const url = '**/__estate__/' + file + '.png';
    await page.route(url, route => route.abort());
    await page.reload();
    await expect(page.getByTestId('field-static')).toBeVisible();
    await expect(page.getByTestId('field-action')).toBeEnabled();
    await page.unroute(url);
    await page.getByTestId('field-retry').tap();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    expect(await read()).toEqual(saved);
    expect(await stage.evaluate(el => !!el.fieldGame.scene.scenes[0].children.getByName('mushroom_house'))).toBe(true);
  }
});

test('[Req 15-B4] no simultaneous effects, reduced motion and fresh pause', async ({ page, request }) => {
  const { ui, stage } = await visit(page, request, 390, 844);
  await furnish(ui);
  await ui('back').tap();
  await pose(stage, 1840, 754);
  const simulate = (duration, target) => stage.evaluate((el, { duration, target }) => {
    const game = el.fieldGame;
    const scene = game.scene.scenes[0];
    const get = name => scene.children.getByName(name);
    const lamp = get('mushroom_lantern').list.at(-1);
    const seen = new Set();
    for (let i = 0; i < duration; i += 50) {
      game.effects.update(50, game.effects.reduced(), i);
      const active = get('firefly').visible ? ['firefly'] : [];
      if (lamp.alpha > 0.26) active.push('lamp');
      if (active.length > 1 || lamp.alpha > 0.36 || lamp.alpha < 0.26) throw Error('Overlapping lights');
      if (active.length) seen.add(active[0]);
      if (active[0] === target && target && get(target).alpha > 0.76) break;
    }
    return [...seen].sort();
  }, { duration, target });
  expect(await simulate(120000)).toEqual(['firefly', 'lamp']);
  expect(await simulate(120000, 'firefly')).toContain('firefly');
  await captureScreenshot(page, raw, 'firefly.png', { description: 'Firefly on the live meadow' });
  await page.getByTestId('field-menu').click();
  await expect(page.getByTestId('field-profile')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toBeVisible();
  expect(await simulate(7000)).toEqual([]);
  await stage.evaluate(el => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    if (!el.fieldGame.isPaused) throw Error('Background rendering');
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await simulate(7000)).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await simulate(120000)).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('reduced-motion'));
  expect(await simulate(120000)).toEqual([]);
  await page.evaluate(() => document.documentElement.classList.remove('reduced-motion'));
  expect(await simulate(7000)).toEqual([]);
  expect((await simulate(35000)).length).toBeGreaterThan(0);
  await ui('open').tap();
  expect(await simulate(120000)).toEqual([]);
});

test('[Req 15-B4] 60 seconds per density on phone and desktop', async ({ browser, page, request, baseURL }) => {
  test.skip(process.env.ESTATE_VIDEO !== '1', 'Long local review');
  test.setTimeout(180000);
  const { ui, sessionKey } = await visit(page, request, 390, 844);
  await ui('open').tap();
  const recordings = [];
  for (const [density, id, cell] of [['sparse', lamp, 6], ['dense', house, 1]]) {
    await ui(id).tap();
    await ui('cell-' + cell).tap();
    await ui('place').tap();
    await expect(ui('status')).toHaveText('Сохранено');
    for (const [width, height] of [[390,844],[1440,900]]) {
      const size = { width, height };
      const context = await browser.newContext({ baseURL, viewport: size, recordVideo: { dir: raw, size } });
      const view = await context.newPage();
      await useEstateArt(view);
      await view.addInitScript(({ sessionKey, density }) => {
        localStorage.sessionKey = sessionKey;
        window.estateDensity = density;
      }, { sessionKey, density });
      await view.goto('/home');
      const stage = view.getByTestId('home-field-stage');
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.move({ x: 1840, y: 762 }));
      await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x), { timeout: 15000 }).toBe(1840);
      const name = width + '-' + density;
      await captureScreenshot(view, raw, name + '.png', { description: 'Quiet ' + density + ' yard' });
      await stage.evaluate(el => {
        const game = el.fieldGame;
        const { children } = game.scene.scenes[0];
        const lights = children.list.filter(c => c.name === 'mushroom_lantern');
        const start = performance.now();
        el.trace = { lamps: lights.length, events: [], start };
        let previous = '';
        game.events.on('postrender', () => {
          const active = children.getByName('firefly').visible ? ['firefly'] : [];
          lights.forEach((p, i) => { if (p.list.at(-1).alpha > 0.26) active.push('lamp' + i); });
          const now = performance.now() - start;
          if (previous !== active.join(',')) el.trace.events.push({ now, active });
          previous = active.join(',');
          el.trace.duration = now;
        });
      });
      recordings.push({ name, context, stage, view });
    }
  }
  await Promise.all(recordings.map(async ({ name, context, stage, view }) => {
    await view.waitForFunction(() => document.querySelector('[data-testid=home-field-stage]').trace.duration >= 60500,
      null, { timeout: 75000 });
    const trace = await stage.evaluate(el => el.trace);
    await writeFile(path.join(raw, name + '-events.json'), JSON.stringify(trace, null, 2));
    await context.close();
    await view.video().saveAs(path.join(raw, name + '.webm'));
    await view.video().delete();
    expect(trace.events.length).toBeGreaterThan(1);
    expect(trace.events.every(event => event.active.length <= 1)).toBe(true);
    expect(trace.lamps).toBe(name.endsWith('dense') ? 2 : 1);
  }));
});

test('[Req 15-B4] compare first render and walking with the pilot off and on', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await useEstateArt(page);
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const stage = document.querySelector('[data-testid=home-field-stage][aria-busy=false]');
      if (!stage?.fieldGame) return;
      observer.disconnect();
      stage.fieldGame.events.once('postrender', () => { window.renderedAt = performance.now(); });
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-busy'] });
  });
  const results = [];
  for (const enabled of [false, true]) {
    const route = '**/api/bootstrap';
    if (!enabled) await page.route(route, async r => {
      const response = await r.fetch();
      const json = await response.json();
      delete json.data.homeBase;
      await r.fulfill({ response, json });
    });
    const { stage, ui } = await open(page, request);
    if (enabled) {
      await furnish(ui);
      await page.reload();
      await expect(stage).toHaveAttribute('aria-busy', 'false');
    }
    await page.waitForFunction(() => window.renderedAt);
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
        resolve({ frame: scene.children.getByName('player').frame.height, first: window.renderedAt,
          p50: gaps[45], p95: gaps[85], x: scene.walk.foot.x });
      }
      game.events.on('postrender', sample);
    }));
    expect(metrics.frame).toBe(enabled ? 128 : 64);
    expect(metrics.x).toBeGreaterThan(896);
    results.push({ enabled, ...metrics });
    await page.unroute(route);
  }
  await writeFile(path.join(raw, 'timing.json'), JSON.stringify(results, null, 2));
});
