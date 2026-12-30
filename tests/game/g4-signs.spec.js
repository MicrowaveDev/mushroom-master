import { test, expect } from '@playwright/test';
import { open } from './home-base-fixture.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.skip(process.env.HOME_FIELD_G2 !== 'true' || process.env.HOME_FIELD_ENABLED !== 'true' ||
  process.env.HOME_BASE_PILOT !== '0', 'Short Roots clearing');

for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) test.describe(width + '×' + height, () => {
  const mobile = width < 400;
  test.use({ hasTouch: mobile, viewport: { width, height } });

  test('[Req 15-Y1] read the board, interrupt the gesture, retry the mushroom and take the Arena sign', async ({ page, request }) => {
    await page.addInitScript(() => { localStorage.mushroomPreferredLang = 'ru'; });
    const { stage } = await open(page, request, false);
    const id = name => page.getByTestId(name);
    const activate = el => mobile ? el.tap() : el.click();
    const cap = id('wake-mushroom');
    const title = cap.locator('.wake-title');
    const arrow = cap.locator('.wake-arrow');
    const hand = cap.locator('.wake-hand');
    const arena = id('gate-arena');
    const board = arena.locator('.gate-sign');
    async function shot(name) {
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, '', 'signs-' + width + '-' + name + '.png', { description: 'G4-S ' + name });
    }
    async function anchored() {
      const expected = await stage.evaluate(el => {
        const { view, children } = el.fieldGame.scene.scenes[0];
        const gate = view.bounds(children.getByName('arena').getBounds());
        return gate.x + 36 * view.scale;
      });
      const b = await board.boundingBox();
      expect(Math.abs(b.x + b.width / 2 - expected)).toBeLessThan(1);
    }
    await expect(title).toHaveText('Разбуди гриб');
    await expect(title).toBeInViewport({ ratio: .9999 });
    await expect(arrow).toBeVisible();
    await expect(hand).toBeHidden();
    await expect(board.locator('text')).toHaveText('Арена');
    await expect(board).toBeInViewport({ ratio: .9999 });
    await expect(arena).toHaveAccessibleName('К арене');
    await anchored();
    await shot('light');
    // Observe the short gesture on a rendered frame, without skipping the idle delay.
    await page.waitForFunction(() => {
      const hand = document.querySelector('.wake-hand');
      return hand && getComputedStyle(hand).visibility === 'visible' && getComputedStyle(hand).opacity === '1';
    }, null, { timeout: 6500 });
    await expect(arrow).toBeHidden();
    const t = await title.boundingBox(), h = await hand.boundingBox(), c = await cap.locator('.wake-crown').boundingBox();
    expect(t.y + t.height).toBeLessThan(h.y);
    expect(h.y + h.height).toBeLessThan(c.y);
    await shot('hand');
    // The title is raised outside the original SVG during the demonstration.
    await activate(title);
    await expect(cap).toHaveAttribute('aria-busy', 'true');
    await expect(title).toHaveCount(0);
    await activate(id('field-menu'));
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(cap).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(title).toBeVisible();
    await expect(arrow).toBeVisible();
    await expect(hand).toBeHidden();
    await expect(id('field-hint')).toHaveCount(0);
    await activate(arrow);
    await expect(cap).toHaveAccessibleName('Гриб проснулся!');
    await expect(cap.locator('.wake-guide')).toHaveCount(0);
    await expect.poll(() => stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      return !scene.walk.target && !scene.arriving;
    })).toBe(true);
    const walked = () => page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('mushroom-field-walked:')));
    expect(await walked()).toBe(false);
    await activate(board.locator('text'));
    await expect(id('arena-road')).toBeVisible();
    await activate(id('arena-road-back'));
    await expect(id('arena-road')).toBeHidden();
    expect(await walked()).toBe(false);
    await expect(id('field-ring')).toHaveCount(0);
    expect(await page.evaluate(() => window.battles)).toBe(0);
  });
});
