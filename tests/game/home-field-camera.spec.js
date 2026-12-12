import path from 'node:path';
import { test, expect } from '@playwright/test';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const screenshots = path.join(repoRoot, '.agent/tasks/home-field-a2/raw/screenshots');
const { initialTarget, mobileSafeFrame: safe } = map.camera;
const gates = map.layers.find(layer => layer.id === 'objects').objects.filter(o => o.hotspotId);
const points = [...gates, { ...map.spawn, id: 'player' }];

test('[Req 15-B] historical cover zoom loses both entrances in portrait', () => {
  const zoom = Math.min(2, Math.max(0.5, 390 / safe.w, 844 / safe.h));
  const centers = gates.map(({ x }) => 195 + (x - initialTarget.x) * zoom);
  expect(centers.every(x => x < 0 || x > 390)).toBe(true);
  console.log('cover', { zoom, centers });
});

async function checkLayout(page, stage) {
  const canvas = stage.locator('canvas');
  await expect.poll(() => stage.evaluate(el => {
    const c = el.querySelector('canvas');
    return c.width === el.clientWidth && c.height === el.clientHeight;
  })).toBe(true);
  await expect(canvas).toBeInViewport({ ratio: 1 });
  const exit = page.getByTestId('home-field-classic');
  await expect(exit).toBeInViewport({ ratio: 1 });
  await exit.click({ trial: true });
  const box = await canvas.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual((await exit.boundingBox()).y);
  const measured = await stage.evaluate(async (el, points) => {
    const scene = el.fieldGame.scene.scenes[0];
    await new Promise(resolve => scene.events.once('postupdate', resolve));
    const camera = scene.cameras.main;
    const canvas = el.querySelector('canvas').getBoundingClientRect();
    return points.map(point => {
      const sprite = scene.children.getByName(point.id);
      const bounds = sprite.getBounds();
      const screen = scene.view.project(point);
      const actual = camera.matrix.transformPoint(sprite.x - camera.scrollX, sprite.y - camera.scrollY);
      const client = { clientX: canvas.x + actual.x, clientY: canvas.y + actual.y };
      const world = scene.view.fromClient(client, canvas);
      const native = camera.getWorldPoint(screen.x, screen.y);
      const error = p => Math.hypot(p.x - point.x, p.y - point.y);
      return {
        id: point.id, frame: scene.view.bounds(bounds), worldBounds: { ...bounds },
        visible: sprite.visible && sprite.texture.key !== '__MISSING',
        error: Math.max(error(world), error(native), error(scene.view.invert(screen)))
      };
    });
  }, points);
  console.log('camera', JSON.stringify({ size: page.viewportSize(), measured }));
  const boxes = [];
  for (const { id, frame, worldBounds, error, visible } of measured) {
    expect(visible).toBe(true);
    expect(error).toBeLessThanOrEqual(1);
    for (const [rect, area] of [[worldBounds, safe], [frame, { x: 0, y: 0, w: box.width, h: box.height }]]) {
      expect(rect.x).toBeGreaterThanOrEqual(area.x);
      expect(rect.y).toBeGreaterThanOrEqual(area.y);
      expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.w);
      expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.h);
    }
    boxes.push({ ...frame, x: box.x + frame.x, y: box.y + frame.y });
    if (id === 'player') continue;
    const target = page.getByTestId('gate-' + id);
    const label = target.locator('span');
    for (const node of [target, label]) {
      await expect(node).toBeInViewport({ ratio: 1 });
      await node.click({ trial: true });
    }
    const hit = await target.boundingBox();
    const caption = await label.boundingBox();
    expect(Math.min(hit.width, hit.height)).toBeGreaterThanOrEqual(44);
    for (const key of ['x', 'y', 'width', 'height']) {
      expect(Math.abs(hit[key] - boxes.at(-1)[key])).toBeLessThan(0.1);
    }
    expect(Math.abs(caption.x + caption.width / 2 - hit.x - hit.width / 2)).toBeLessThan(1);
    expect(Math.abs(caption.y - hit.y - hit.height)).toBeLessThan(1);
    expect(caption.x).toBeGreaterThanOrEqual(box.x);
    expect(caption.x + caption.width).toBeLessThanOrEqual(box.x + box.width);
    boxes.push(caption);
  }
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y + 0.1 || b.y + b.height <= a.y + 0.1).toBe(true);
    }
  }
  expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth > innerWidth]))
    .toEqual([0, 0, false]);
}

test('[Req 15-B] [Req 15-J] gates, labels and pointer alignment survive rotation and locale', async ({ page, request }) => {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6402, username: 'camera', name: 'Camera' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?field=1&fieldDebug=1');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const first = await stage.locator('canvas').elementHandle();
  for (const [width, height] of [[1280, 800], [390, 844], [844, 390], [390, 844], [1440, 900], [900, 1440]]) {
    await page.setViewportSize({ width, height });
    await checkLayout(page, stage);
    if (width === 1280) {
      await captureScreenshot(page, screenshots, 'debug-laptop.png', {
        description: 'Camera debug outlines at 1280 × 800 with both projected labels and the development marker.'
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-left: 12px; --tg-content-safe-area-inset-right: 12px; --tg-content-safe-area-inset-top: 20px; }' });
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByTestId('gate-arena')).toHaveText('Mushroom Battles');
  await expect(page.getByTestId('gate-journey')).toHaveText('Journey');
  await checkLayout(page, stage);
  expect(await first.evaluate(node => node.isConnected)).toBe(true);
});
