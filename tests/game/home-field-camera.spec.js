import path from 'node:path';
import { test, expect } from './previous-meadow.js';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { firstHit, clampPoint } from '../../web/src/home-field/navigation/routes.js';
import { contact } from '../../app/shared/home-field/geometry.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const screenshots = path.join(repoRoot, '.agent/tasks/home-field-g5/raw/screenshots');
const { initialTarget, mobileSafeFrame: safe } = map.camera;
const gates = map.layers.find(layer => layer.id === 'objects').objects.filter(o => o.hotspotId);
const points = [...gates, { ...map.spawn, id: 'player' }];

test('[Req 15-B] historical cover zoom loses both entrances in portrait', () => {
  const zoom = Math.min(2, Math.max(0.5, 390 / safe.w, 844 / safe.h));
  const centers = gates.map(({ x }) => 195 + (x - initialTarget.x) * zoom);
  expect(centers.every(x => x < 0 || x > 390)).toBe(true);
  console.log('cover', { zoom, centers });
});

async function checkLayout(page, stage, height = page.viewportSize().height) {
  const canvas = stage.locator('canvas');
  await expect.poll(() => stage.evaluate(el => {
    const c = el.querySelector('canvas');
    return c.width === el.clientWidth && c.height === el.clientHeight;
  })).toBe(true);
  await expect(canvas).toBeInViewport({ ratio: 1 });
  const exit = page.getByTestId('field-menu');
  await expect(exit).toBeInViewport({ ratio: 1 });
  await exit.click({ trial: true });
  const box = await canvas.boundingBox();
  expect(box).toEqual({ x: 0, y: 0, ...page.viewportSize(), height });
  const play = await page.getByTestId('field-play').boundingBox();
  const coverage = await stage.evaluate((el, approaches) => {
    const scene = el.fieldGame.scene.scenes[0];
    const { view } = scene;
    const tiles = scene.children.list.filter(c => c.texture?.key.startsWith('grass_'))
      .map(c => view.bounds(c.getBounds()));
    const bounds = scene.walk.foot;
    const top = view.project({ x: bounds.x, y: 310 });
    const bottom = view.project({ x: bounds.x, y: 884 });
    const shade = scene.children.getByName('clearing');
    const { texture } = shade;
    const tracks = approaches.map(({ approach }) => {
      const p = view.project(approach);
      const { width, height } = scene.scale;
      const [red, green] = texture.getContext().getImageData(
        Math.floor(p.x * texture.width / width), Math.floor(p.y * texture.height / height), 1, 1
      ).data;
      return red - green;
    });
    return { tracks, shade: view.bounds(shade.getBounds()), passive: !shade.input &&
      shade.depth < scene.children.getByName('player').depth && texture.width * texture.height <= 896 ** 2,
      tiles, depth: bottom.y - top.y, area: view.area };
  }, map.hotspots);
  expect(coverage.passive).toBe(true);
  for (const key of ['x', 'y', 'width', 'height']) expect(coverage.shade[key]).toBeCloseTo(box[key]);
  expect(coverage.tracks).toHaveLength(2);
  // Sand at both approaches stays warmer than green shade after projection.
  for (const warmth of coverage.tracks) expect(warmth).toBeGreaterThan(0);
  expect(coverage.area).toEqual(play);
  expect(coverage.depth).toBeGreaterThan(play.height * 0.58);
  for (const tile of coverage.tiles) expect(tile.width).toBeCloseTo(tile.height);
  for (const x of [0, box.width - 1]) {
    for (const y of [0, box.height - 1]) {
      expect(coverage.tiles.some(t => t.x <= x + 0.01 && t.y <= y + 0.01 &&
        t.x + t.width >= x && t.y + t.height >= y)).toBe(true);
    }
  }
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
        id: point.id, frame: scene.view.bounds(bounds), worldBounds: { ...bounds, y: bounds.y + point.y - sprite.y },
        visible: sprite.visible && sprite.texture.key !== '__MISSING',
        error: Math.max(error(world), Math.hypot(native.x - sprite.x, native.y - sprite.y), error(scene.view.invert(screen)))
      };
    });
  }, points);
  console.log('camera', JSON.stringify({ size: page.viewportSize(), measured }));
  const boxes = [];
  for (const { id, frame, worldBounds, error, visible } of measured) {
    expect(visible).toBe(true);
    expect(error).toBeLessThanOrEqual(1);
    for (const [rect, area] of [[worldBounds, safe], [frame, { x: play.x, y: play.y, w: play.width, h: play.height }]]) {
      expect(rect.x).toBeGreaterThanOrEqual(area.x);
      expect(rect.y).toBeGreaterThanOrEqual(area.y);
      expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.w);
      expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.h);
    }
    boxes.push({ ...frame, x: box.x + frame.x, y: box.y + frame.y });
    if (id === 'player') {
      expect(frame.height * 56 / 64).toBeGreaterThanOrEqual(32);
      continue;
    }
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
    expect(Math.min(Math.abs(caption.y - hit.y - hit.height), Math.abs(caption.y + caption.height - hit.y))).toBeLessThan(1);
    expect(caption.x).toBeGreaterThanOrEqual(box.x);
    expect(caption.x + caption.width).toBeLessThanOrEqual(box.x + box.width);
    boxes.push(caption);
  }
  for (const node of [...await page.locator('.field-info > *, .field-utilities > *').all(), ...await page.locator('.field-actions button').all()]) {
    await expect(node).toBeInViewport({ ratio: 1 });
    if (await node.evaluate(el => el.matches('button'))) await node.click({ trial: true });
    boxes.push(await node.boundingBox());
  }
  for (const id of ['field-hint', 'field-ring']) {
    const cue = page.getByTestId(id);
    // Chromium can report 0.99999928 for a fully visible fractional ring.
    await expect(cue).toBeInViewport({ ratio: 0.99999 });
    await expect(cue).toHaveCSS('pointer-events', 'none');
    const bounds = await cue.boundingBox();
    if (id === 'field-ring') {
      const point = await stage.evaluate((el, b) => {
        const x = b.x + b.width / 2;
        const y = b.y + b.height / 2;
        if (document.elementFromPoint(x, y) !== el.fieldGame.canvas) return null;
        return el.fieldGame.scene.scenes[0].view.invert({ x, y });
      }, bounds);
      expect(point).toEqual(clampPoint(point, map.walkBounds));
      expect(firstHit(map, map.spawn, point)).toBeGreaterThan(1);
      for (const gate of map.hotspots) expect(contact(map.spawn, point, gate.rect, 0)).toBeGreaterThan(1);
    }
    boxes.push(bounds);
  }
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y + 0.1 || b.y + b.height <= a.y + 0.1, JSON.stringify({a,b})).toBe(true);
    }
  }
  expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight]))
    .toEqual([0, 0, false]);
}

test('[Req 15-B] [Req 15-J] [Req 15-R2] gates, labels and pointer alignment survive rotation and locale', async ({ page, request }) => {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6402, username: 'camera', name: 'Camera' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?field=1');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const first = await stage.locator('canvas').elementHandle();
  for (const [width, height, label] of [[1280, 800], [390, 844], [320, 480], [480, 320], [320, 568], [568, 320], [844, 390], [390, 844, '390-return'], [1440, 900], [900, 1440]]) {
    await page.setViewportSize({ width, height });
    await checkLayout(page, stage);
    if (width === 568) {
      const insets = await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 54px; --tg-safe-area-inset-bottom: 20px; }' });
      await checkLayout(page, stage);
      await captureScreenshot(page, screenshots, 'short-insets.png', { description: 'Landscape with 54px and 20px Telegram insets.' });
      await insets.evaluate(node => node.remove());
      await checkLayout(page, stage);
    }
    if (width !== 1280) {
      await captureScreenshot(page, screenshots, (label ?? (height === 480 ? '320-short' : width)) + '.png', {
        description: 'First movement hint and ring clear of gates, Thalla and floating controls.'
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-left: 12px; --tg-content-safe-area-inset-right: 22px; --tg-safe-area-inset-bottom: 19px; --tg-content-safe-area-inset-top: 20px; }' });
  await page.getByTestId('field-menu').click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('gate-arena')).toHaveText('Arena');
  await expect(page.getByTestId('gate-journey')).toHaveText('Journey · Soon');
  await checkLayout(page, stage);
  const exit = await page.getByTestId('field-action').boundingBox();
  expect(exit.y + exit.height).toBeLessThanOrEqual(844 - 19);
  expect((await page.locator('.field-info').boundingBox()).y).toBeGreaterThanOrEqual(20);
  const play = await page.getByTestId('field-play').boundingBox();
  expect(play.x).toBeGreaterThanOrEqual(12);
  expect(play.x + play.width).toBeLessThanOrEqual(390 - 22);
  await captureScreenshot(page, screenshots, 'insets.png', { description: 'English and asymmetric insets' });
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-left: 22px; --tg-content-safe-area-inset-right: 12px; }' });
  await checkLayout(page, stage);
  await page.addStyleTag({ content: ':root { --tg-viewport-height: 710px; }' });
  await checkLayout(page, stage, 710);
  expect(await first.evaluate(node => node.isConnected)).toBe(true);
});
