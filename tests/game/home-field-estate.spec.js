import path from 'node:path';
import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/base-8b/raw/estate');
test.use({ hasTouch: true });

async function open(page, request, expanded) {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6571, username: 'estate', name: 'Estate' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(({ key, expanded }) => {
    localStorage.sessionKey = key;
    window.fieldEstate = expanded;
    window.battles = 0;
    window.fieldMock = () => window.battles++;
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { window.back = fn; }, offClick() {}, show() {}, hide() {}
    } } };
  }, { key: user.sessionKey, expanded });
  await page.goto('/home?field=1');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  return stage;
}

async function sample(stage) {
  return stage.evaluate(async el => {
    const scene = el.fieldGame.scene.scenes[0];
    await new Promise(resolve => scene.game.events.once('postrender', resolve));
    const { view, children, walk, scale } = scene;
    const frame = id => view.bounds(children.getByName(id).getBounds());
    const shade = frame('clearing');
    const grass = children.list.filter(c => c.texture?.key.startsWith('grass_')).map(c => view.bounds(c.getBounds()));
    const covered = [0, scale.width - 1].every(x => [0, scale.height - 1].every(y =>
      [grass, [shade]].every(layer => layer.some(b => b.x <= x + 0.01 && b.y <= y + 0.01 &&
        b.x + b.width > x && b.y + b.height > y))));
    const gates = [...document.querySelectorAll('.field-gate')].map(button => {
      const sprite = children.getByName(button.dataset.gate);
      const camera = scene.cameras.main;
      const p = camera.matrix.transformPoint(sprite.x - camera.scrollX, sprite.y - camera.scrollY);
      const b = button.getBoundingClientRect();
      return { id: button.dataset.gate, error: Math.hypot(p.x - b.x - b.width / 2, p.y - b.y - b.height / 2) };
    });
    const entrance = view.project({ x: 1460, y: 755 });
    const texture = children.getByName('clearing').texture;
    const [red, green] = texture.getContext().getImageData(
      (entrance.x - shade.x) * texture.width / shade.width, (entrance.y - shade.y) * texture.height / shade.height, 1, 1
    ).data;
    const arena = frame('arena');
    const light = frame('arena-light');
    return { warmth: red - green, lightOffset: light.x + light.width / 2 - arena.x - arena.width / 2,
      player: frame('player'), foot: walk.foot, gates, covered, shade, refreshes: el.refreshes,
      worldRight: view.project({ x: 2560, y: 704 }).x, origin: view.origin, zoom: view.zoom };
  });
}

for (const [width, height] of [[348, 620], [390, 844], [1440, 900]]) {
  test('[Req 15-B/H/I/R2] walk to the estate and back at ' + width, async ({ page, request }) => {
    const instant = width === 348;
    await page.emulateMedia({ reducedMotion: instant ? 'reduce' : 'no-preference' });
    await page.setViewportSize({ width, height });
    const stage = await open(page, request, true);
    if (instant) await page.addStyleTag({ content: 'html { font-size: 125% !important }' });
    const action = page.getByTestId('field-action');
    await action.click({ trial: true });
    const states = {};
    async function record(name) {
      const state = states[name] = await sample(stage);
      expect(state.covered).toBe(true);
      expect(state.lightOffset).toBeCloseTo(0);
      expect(state.warmth).toBeGreaterThan(0);
      for (const gate of state.gates) expect(gate.error).toBeLessThan(0.05);
      expect(state.player.x).toBeGreaterThanOrEqual(0);
      expect(state.player.x + state.player.width).toBeLessThanOrEqual(page.viewportSize().width);
      expect(state.player.y + state.player.height).toBeLessThan((await action.boundingBox()).y);
      await action.click({ trial: true });
      await captureScreenshot(page, raw, width + '-' + name + '.png', { description: 'Estate walk ' + name });
      return state;
    }
    // The arrival animation briefly squashes the player after the veil fades.
    await expect.poll(() => stage.evaluate(el => {
      const children = el.fieldGame.scene.scenes[0].children;
      const player = children.getByName('player');
      return children.getByName('veil').alpha === 0 && player.scaleY === player.scaleX;
    })).toBe(true);
    const start = await record('start');
    expect(start.gates).toHaveLength(2);
    await stage.evaluate(el => {
      const texture = el.fieldGame.scene.scenes[0].children.getByName('clearing').texture;
      const refresh = texture.refresh.bind(texture);
      el.refreshes = 0;
      texture.refresh = () => { el.refreshes++; return refresh(); };
    });
    const x = () => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x);
    await page.keyboard.down('ArrowRight');
    await expect.poll(x, { timeout: 20000 }).toBe(2408);
    await page.keyboard.up('ArrowRight');
    const edge = await record('edge');
    expect(edge.refreshes).toBe(0);
    if (width === 1440) await expect(page.getByTestId('gate-arena').locator('span')).toBeInViewport({ ratio: 1 });
    else await expect(page.getByTestId('gate-arena')).toHaveCount(0);
    expect(edge.shade.x - start.shade.x).toBeCloseTo(edge.origin.x - start.origin.x);
    expect(edge.zoom).toBe(start.zoom);
    expect(edge.player.height).toBeCloseTo(start.player.height);
    if (width === 1440) expect(edge.worldRight).toBeCloseTo(width);
    else await expect(page.getByTestId('gate-journey')).toHaveCount(0);
    await action.tap();
    await expect(page.getByTestId('arena-road')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('field-action').press('Enter');
    await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
    await page.getByTestId('arena-road-back').click();
    await expect(page.getByTestId('arena-road')).toBeHidden();
    if (width === 390) {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.addStyleTag({ content: '.game-application { --tg-safe-area-inset-left: 32px }' });
      await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(844);
      const turned = await record('turned');
      expect(turned.foot.x).toBe(2408);
    }
    // Come back through the old right edge. The gate must be actionable
    // again when the caption re-enters the safe area.
    const via = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1840, y: 760 }));
    await page.touchscreen.tap(via.x, via.y);
    await expect.poll(async () => Math.abs(await x() - 1840)).toBeLessThan(1);
    await expect(page.getByTestId('gate-arena').locator('span')).toBeInViewport({ ratio: 1 });
    const target = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1662, y: 704 }));
    await page.touchscreen.tap(target.x, target.y);
    await expect.poll(async () => Math.abs(await x() - 1662)).toBeLessThan(1);
    const yard = await record('yard');
    expect(yard.foot.y).toBeCloseTo(704, 1);
    await page.keyboard.down('ArrowLeft');
    await expect.poll(x, { timeout: 20000 }).toBe(480);
    await page.keyboard.up('ArrowLeft');
    if (width === 390) await page.setViewportSize({ width, height });
    await expect(page.getByTestId('gate-journey')).toBeInViewport({ ratio: 1 });
    await page.getByTestId('gate-journey').tap();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
    await page.evaluate(() => window.back());
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByTestId('gate-arena').tap();
    await expect(page.getByTestId('arena-road')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('field-action').press('Enter');
    await expect.poll(() => page.evaluate(() => window.battles), { timeout: 15000 }).toBe(2);
    await page.getByTestId('arena-road-back').click();
    await expect(page.getByTestId('arena-road')).toBeHidden();
    await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.target)).toBeNull();
    expect(await page.evaluate(() => window.battles)).toBe(2);
    await fs.writeFile(path.join(raw, width + '-walk.json'), JSON.stringify(states, null, 2));
  });
}

test('[Req 15-C/J/M] Arena shortcut and menu preserve yard position', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const stage = await open(page, request, true);
  const mid = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1306, y: 760 }));
  await page.touchscreen.tap(mid.x, mid.y);
  await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x)).toBeCloseTo(1306, 1);
  const journey = page.getByTestId('gate-journey');
  await expect(journey.locator('span')).toBeInViewport({ ratio: 1 });
  const crossing = await sample(stage);
  expect(crossing.gates).toHaveLength(2);
  for (const gate of crossing.gates) expect(gate.error).toBeLessThan(0.05);
  await captureScreenshot(page, raw, '390-crossing.png', { description: 'Both gates at the previous right boundary' });
  await fs.writeFile(path.join(raw, 'crossing.json'), JSON.stringify(crossing, null, 2));

  const entry = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1464, y: 704 }));
  await page.touchscreen.tap(entry.x, entry.y);
  await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x)).toBeCloseTo(1464, 1);
  await expect(journey).toHaveAccessibleName('Путешествие · Скоро');
  await expect(journey.locator('span')).toBeInViewport({ ratio: 1 });
  const entrance = await sample(stage);
  const archBox = await journey.boundingBox();
  const caption = await journey.locator('span').boundingBox();
  expect(archBox.x).toBeLessThan(0);
  expect(caption.x).toBeGreaterThanOrEqual(0);
  expect(entrance.gates.find(g => g.id === 'journey').error).toBeLessThan(0.05);
  expect(await page.evaluate(({ x, y, width, height }) =>
    document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.field-gate')?.dataset.gate,
  archBox)).toBe('journey');
  await captureScreenshot(page, raw, '390-entrance.png', { description: 'Journey caption at the estate entrance' });
  await fs.writeFile(path.join(raw, 'entrance.json'), JSON.stringify({ ...entrance, archBox, caption }, null, 2));
  await journey.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(journey).toBeFocused();
  expect((await sample(stage)).foot).toEqual(entrance.foot);

  await page.keyboard.down('ArrowRight');
  await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x)).toBe(2408);
  await page.keyboard.up('ArrowRight');
  const before = await sample(stage);
  expect(before.foot.x).toBe(2408);
  const button = await page.getByTestId('field-action').boundingBox();
  await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
  await expect(page.getByTestId('arena-road')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('field-action').press('Enter');
  await expect.poll(() => page.evaluate(() => window.battles)).toBe(1);
  await page.getByTestId('arena-road-back').click();
  await expect(page.getByTestId('arena-road')).toBeHidden();
  await page.getByTestId('field-menu').tap();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-action')).toHaveText('To the arena');
  expect(await page.evaluate(() => window.battles)).toBe(1);
  expect((await sample(stage)).foot).toEqual(before.foot);
  await captureScreenshot(page, raw, '390-en.png', { description: 'Arena after closing the menu in the yard' });
  await expect(page.getByTestId('gate-arena')).toHaveCount(0);
  const via = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 1840, y: 760 }));
  await page.touchscreen.tap(via.x, via.y);
  await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x)).toBeCloseTo(1840, 1);
  const arena = page.getByTestId('gate-arena');
  await expect(arena).toBeEnabled();
  const arch = await arena.boundingBox();
  await page.touchscreen.tap(arch.x + arch.width / 2, arch.y + arch.height / 2);
  await expect(page.getByTestId('arena-road')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('field-action').press('Enter');
  await expect.poll(() => page.evaluate(() => window.battles), { timeout: 15000 }).toBe(2);
  await page.getByTestId('arena-road-back').click();
  await expect(page.getByTestId('arena-road')).toBeHidden();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('[Req 15-B] compare first render and walking frames with and without the path', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
  for (const expanded of [false, true]) {
    const stage = await open(page, request, expanded);
    await page.waitForFunction(() => window.renderedAt);
    const ready = await page.evaluate(() => window.renderedAt);
    await page.keyboard.down('ArrowRight');
    const timings = await stage.evaluate(el => new Promise(resolve => {
      const scene = el.fieldGame.scene.scenes[0];
      const samples = [];
      let previous = performance.now();
      function tick() {
        const now = performance.now();
        if (scene.walk.foot.x > 1268) samples.push(now - previous);
        previous = now;
        if (samples.length < 20) return;
        scene.game.events.off('postrender', tick);
        samples.sort((a, b) => a - b);
        resolve({ median: samples[10], p95: samples[18], x: scene.walk.foot.x });
      }
      scene.game.events.on('postrender', tick);
    }));
    await page.keyboard.up('ArrowRight');
    expect(timings.x).toBeGreaterThan(896);
    results.push({ expanded, ready, ...timings });
  }
  await fs.mkdir(raw, { recursive: true });
  await fs.writeFile(path.join(raw, 'timing.json'), JSON.stringify(results, null, 2));
});
