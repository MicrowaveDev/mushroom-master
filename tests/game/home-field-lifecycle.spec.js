import { overrideField } from './qa-conditions.js';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { test, expect } from './previous-meadow.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const screenshots = path.join(repoRoot, '.agent/tasks/home-field-a2/raw/screenshots');
const engine = /\/assets\/mountField-[\w-]+\.js/;
const field = '/home?field=1';
const sizes = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 }
};

async function authenticate(page, request) {
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 6401, username: 'meadow', name: 'Meadow' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), player.sessionKey);
}

// Switching the pilot hero keeps the same document, so stale renderer
// handles and listeners remain observable across each teardown.
async function switchHero(page, id) {
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-' + id).click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId(id === 'thalla' ? 'home-field-stage' : 'field-static')).toBeVisible();
}

test('[Req 15-L] anonymous Home, static field and public preview request no field engine', async ({ page, request }) => {
  const loaded = [];
  page.on('request', req => { if (engine.test(req.url())) loaded.push(req.url()); });
  await page.goto(field, { waitUntil: 'networkidle' });
  await expect(page.getByTestId('home-field')).toHaveCount(0);
  await authenticate(page, request);
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { enabled: false, roots: false });
    await route.fulfill({ response, json });
  });
  await page.goto('/home');
  await expect(page.getByTestId('field-static')).toBeVisible();
  await page.goto('/home-field-preview?field=1', { waitUntil: 'networkidle' });
  await expect(page.getByTestId('home-field-preview')).toBeVisible();
  expect(loaded).toEqual([]);
});

test('[Req 15-L] leaving before lazy import resolves cannot mount a stale canvas', async ({ page, request }) => {
  await authenticate(page, request);
  const pending = Promise.withResolvers();
  const release = Promise.withResolvers();
  await page.route(engine, async route => {
    pending.resolve();
    await release.promise;
    await route.continue();
  });
  await page.goto(field, { waitUntil: 'domcontentloaded' });
  await pending.promise;
  const oldHost = await page.getByTestId('home-field-stage').elementHandle();
  await switchHero(page, 'lomie');
  const loaded = page.waitForResponse(engine);
  release.resolve();
  const response = await loaded;
  await response.finished();
  await page.evaluate(async url => {
    await import(url);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, response.url());
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await oldHost.evaluate(el => !el.fieldGame && !el.querySelector('canvas'))).toBe(true);
  await switchHero(page, 'thalla');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('canvas')).toHaveCount(1);
});

for (const [name, viewport] of Object.entries(sizes)) {
  for (const fallback of [false, true]) {
    test(`[Req 15-B] field lifecycle ${name} ${fallback ? 'without WebGL' : 'auto'}`, async ({ page, request }) => {
      await page.setViewportSize(viewport);
      await authenticate(page, request);
      if (fallback) await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type.includes('webgl') ? null : original.call(this, type, ...rest);
        };
      });
      await page.addInitScript(() => {
        window.originalFocus = window.onfocus = () => {};
        window.originalBlur = window.onblur = () => {};
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const stage = page.getByTestId('home-field-stage');
      const canvas = stage.locator('canvas');
      const exit = page.getByTestId('field-menu');
      const loaded = page.waitForResponse(engine);
      await page.goto(field, { waitUntil: 'domcontentloaded' });
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      const gzip = gzipSync(await (await loaded).body()).length;
      const readyMs = await page.evaluate(() => performance.now());
      await expect(canvas).toHaveCount(1);
      await expect(canvas).toBeInViewport({ ratio: 1 });
      await expect(exit).toBeInViewport({ ratio: 1 });
      await exit.click({ trial: true });
      const bounds = await canvas.boundingBox();
      expect(bounds).toEqual({ x: 0, y: 0, ...viewport });
      if (!fallback) {
        await assertImagesLoaded(page);
        await assertNoHorizontalOverflow(page);
        await captureScreenshot(page, screenshots, `lifecycle-${name}.png`, {
          description: 'Authenticated Phaser lifecycle meadow with both entrances, development mushroom and accessible menu.'
        });
      }
      const stats = await stage.evaluate(async el => {
        const game = el.fieldGame;
        const scene = game.scene.scenes[0];
        const frames = [];
        await new Promise(resolve => {
          function tick(time) {
            frames.push(time);
            if (frames.length === 21) {
              scene.events.off('update', tick);
              resolve();
            }
          }
          scene.events.on('update', tick);
        });
        return { renderer: game.renderer.gl ? 'WebGL' : 'Canvas', meanFrameMs: (frames.at(-1) - frames[0]) / 20 };
      });
      if (fallback) expect(stats.renderer).toBe('Canvas');

      const first = await canvas.elementHandle();
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width === el.clientWidth
        && el.querySelector('canvas').height === el.clientHeight)).toBe(true);
      expect(await first.evaluate(node => node.isConnected)).toBe(true);
      await page.setViewportSize(viewport);

      const paused = await stage.evaluate(async el => {
        const game = el.fieldGame;
        const scene = game.scene.scenes[0];
        let count = 0;
        const tick = () => count++;
        scene.events.on('update', tick);
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const stopped = game.isPaused && count === 0;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(resolve => scene.events.once('update', resolve));
        scene.events.off('update', tick);
        return stopped && !game.isPaused && count > 0;
      });
      expect(paused).toBe(true);

      const teardownMs = [];
      for (let i = 0; i < 3; i++) {
        if (i) await switchHero(page, 'thalla');
        await expect(stage).toHaveAttribute('aria-busy', 'false');
        await expect(canvas).toHaveCount(1);
        const probe = await stage.evaluateHandle((el, cycle) => {
          const game = el.fieldGame;
          const scene = game.scene.scenes[0];
          const emit = game.events.emit.bind(game.events);
          const signals = [];
          game.events.emit = (event, ...args) => {
            if (['hidden', 'visible', 'focus', 'blur'].includes(event)) signals.push(event);
            return emit(event, ...args);
          };
          const dispatch = () => {
            window.dispatchEvent(new Event('blur'));
            const blurred = !game.hasFocus;
            window.dispatchEvent(new Event('focus'));
            document.dispatchEvent(new Event('visibilitychange'));
            return blurred && game.hasFocus;
          };
          const focused = dispatch();
          const live = signals.splice(0);
          if (cycle === 2) {
            window.originalBlur = window.onblur = () => {};
            window.originalFocus = window.onfocus = () => {};
          }
          let ticks = 0;
          scene.events.on('update', () => ticks++);
          const destroyed = new Promise(resolve => game.events.once('destroy', () => resolve(performance.now())));
          return async () => {
            const end = await destroyed;
            const final = ticks;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            signals.length = 0;
            dispatch();
            return { end, focused, live, stale: signals,
              preserved: window.onfocus === window.originalFocus && window.onblur === window.originalBlur,
              stopped: final === ticks && !game.loop.running && game.events.listenerCount('step') === 0 };
          };
        }, i);
        const start = await page.evaluate(() => performance.now());
        await switchHero(page, 'lomie');
        await expect(page.locator('canvas')).toHaveCount(0);
        const result = await probe.evaluate(read => read());
        expect(result).toMatchObject({
          stopped: true, focused: true, live: ['blur', 'focus', 'visible'], stale: [], preserved: true
        });
        teardownMs.push(result.end - start);
        await probe.dispose();
      }
      expect(errors).toEqual([]);
      console.log('A1', JSON.stringify({ name, fallback, gzip, readyMs, ...stats, teardownMs }));
    });
  }
}
