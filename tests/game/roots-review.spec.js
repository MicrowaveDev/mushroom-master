import { test, expect } from '@playwright/test';
import { open } from './home-base-fixture.js';
import { api } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.skip(process.env.HOME_FIELD_G2 !== 'true' || process.env.HOME_FIELD_ENABLED !== 'true' ||
  process.env.HOME_BASE_PILOT !== '1', 'Run the isolated Roots review with the estate enabled');
test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function frame(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, '', name + '.png', { description: 'G2 ' + name });
}

for (const variant of ['A', 'B', 'C']) {
  test('[Req 15-Y/W] compare the empty clearing and the furnished east bank · ' + variant, async ({ page, request }) => {
    await page.addInitScript(v => { window.rootsVariant = v; }, variant);
    const { stage, sessionKey, read } = await open(page, request);
    const id = name => page.getByTestId(name);
    await expect(id('wake-mushroom')).toBeVisible();
    await expect.poll(() => stage.evaluate(el => el.fieldGame.fieldAssets.variant)).toBe(variant);
    const scene = () => stage.evaluate(el => {
      const s = el.fieldGame.scene.scenes[0];
      return { x: s.walk.foot.x, y: s.walk.foot.y, zoom: s.cameras.main.zoom / s.view.zoom };
    });
    await expect.poll(async () => (await scene()).zoom).toBeLessThan(1);
    await frame(page, variant + '-arrival');
    await expect.poll(async () => (await scene()).zoom).toBe(1);
    await frame(page, variant + '-phone');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(id('gate-arena')).toBeInViewport();
    await frame(page, variant + '-desktop');
    const placements = [
      { objectId: 'mushroom_house', col: 10, row: 3 },
      { objectId: 'mushroom_lantern', col: 9, row: 3 }
    ];
    await api(request, sessionKey, '/api/home-base', 'PUT', {
      expectedRevision: 0, introduced: true, mapVersion: 2, placements
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy','false');
    async function walk(x, y, expected = x) {
      const p = await stage.evaluate((el, point) => el.fieldGame.scene.scenes[0].view.project(point), { x, y });
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1440);
      await page.touchscreen.tap(p.x, p.y);
      await expect.poll(async () => (await scene()).x).toBeCloseTo(expected, -1);
      await expect(id('arena-road')).toBeHidden();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await walk(1550, 760);
    await walk(2050, 760);
    await walk(2490, 760);
    await walk(2640, 1120, 2524);
    await expect.poll(async () => (await scene()).y).toBe(1120);
    await frame(page, variant + '-shore');
    await page.setViewportSize({ width: 390, height: 844 });
    await frame(page, variant + '-yard');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(() => stage.evaluate(el => el.fieldGame.scale.width)).toBe(1440);
    await walk(2480,760);
    await walk(1900,760);
    await walk(1350,760);
    await walk(896,760);
    expect((await read()).placements).toEqual(placements);
  });
}
