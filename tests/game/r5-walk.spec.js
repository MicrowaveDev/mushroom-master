import { test, expect } from '@playwright/test';
import { open } from './home-base-fixture.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.skip(process.env.HOME_FIELD_G2 !== 'true' || process.env.HOME_FIELD_ENABLED !== 'true' ||
  process.env.HOME_BASE_PILOT !== '0', 'Short Roots clearing');

for (const [width, height] of [[320,568], [375,667], [1280,800]]) test.describe(width + '×' + height, () => {
  const mobile = width < 400;
  test.use({ hasTouch: mobile, viewport: { width, height } });

  test('[Req 15-Y1] first bloom, delayed grass target, interruption and sleeping return', async ({ page, request }) => {
    if (width === 320) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    }
    const { frame, stage } = await open(page, request, false);
    const id = name => page.getByTestId(name);
    const cap = id('wake-mushroom');
    const ring = id('field-ring');
    const activate = el => mobile ? el.tap() : el.click();
    await activate(cap.locator('.wake-title'));
    await expect(cap).toHaveAttribute('aria-disabled', 'true');
    await expect(cap).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(ring).toHaveCount(0);
    await expect(ring).toBeInViewport({ ratio: 1 });
    await expect(id('field-hint')).toHaveCount(0);
    await expect(ring).toHaveCSS('pointer-events', 'none');
    if (width === 320) await expect(ring).toHaveCSS('animation-name', 'none');
    const box = await ring.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const target = await stage.evaluate((el, point) => {
      const scene = el.fieldGame.scene.scenes[0];
      const hero = scene.view.bounds(scene.children.getByName('player').getBounds());
      return { hero, ...scene.view.invert(point), hit: document.elementFromPoint(point.x, point.y).tagName };
    }, { x, y });
    expect(target.hit).toBe('CANVAS');
    expect(target.x).toBeCloseTo(945, -1);
    expect(target.y).toBeCloseTo(610, -1);
    expect(box.y + box.height).toBeLessThan(target.hero.y);
    for (const control of [cap, id('field-action')]) expect(box.y + box.height).toBeLessThan((await control.boundingBox()).y);
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
    await captureScreenshot(page, '', 'r5-grass-' + width + '.png', { description: 'First grass cue' });
    if (width === 375) {
      await page.touchscreen.tap(x, y);
      await expect.poll(async () => (await frame()).foot.y).toBeCloseTo(610, -1);
    } else if (width === 320) {
      await expect(ring).toHaveCount(0, { timeout: 5000 });
      await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
    } else {
      await activate(id('field-menu'));
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
    }
    await expect(ring).toHaveCount(0);
    if (width === 1280) {
      await page.waitForTimeout(2000);
      await expect(ring).toHaveCount(0);
    }
    await page.reload();
    await expect(cap.locator('.wake-sleep text')).toHaveText(['z', 'z', 'Z']);
    await activate(cap.locator('.wake-sleep'));
    await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(ring).toHaveCount(0);
  });
});

test('[Req 15-Y1] steer away during approach, retry without a walking reminder', async ({ page, request }) => {
  const { frame } = await open(page, request, false);
  const cap = page.getByTestId('wake-mushroom');
  await cap.locator('.wake-title').click();
  await expect(cap).toHaveAttribute('aria-busy', 'true');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await frame()).foot.x, { intervals: [20] }).toBeLessThan(890);
  await page.keyboard.up('ArrowLeft');
  await expect(cap).toHaveAttribute('aria-disabled', 'false');
  await cap.click();
  await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('field-ring')).toHaveCount(0);
});

test('[Req 15-Y1] walking on grass first teaches movement even with reduced motion', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { frame, stage } = await open(page, request, false);
  const cap = page.getByTestId('wake-mushroom');
  await expect(cap.locator('.wake-title')).toBeVisible();
  const point = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x: 820, y: 760 }));
  await page.mouse.click(point.x, point.y);
  await expect.poll(async () => (await frame()).foot.x).toBeCloseTo(820, -1);
  await expect(cap).toHaveAttribute('aria-disabled', 'false');
  await cap.click();
  await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('field-ring')).toHaveCount(0);
});
