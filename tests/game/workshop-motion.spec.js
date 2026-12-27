import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true });

for (const [width, height, lang, reduced, tutorialEnabled] of [
  [375, 667, 'ru', false, true],
  [320, 568, 'ru', false, true],
  [348, 620, 'en', 'system', true],
  [390, 844, 'ru', 'app', false],
  [430, 932, 'en', false, false],
  [1280, 800, 'ru', false, false]
]) {
  test('[Req 2-A, 4-D/E/F, 15-K] Confirm purchase and placement without moving the board at ' + width, async ({ page, request }) => {
    await resetDevDb(request);
    page.setDefaultTimeout(5000);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: reduced === 'system' ? 'reduce' : 'no-preference' });
    const { sessionKey } = await createSession(request, { telegramId: 51038, tutorialEnabled });
    const call = (path, method, data) => api(request, sessionKey, path, method, data);
    await call('/api/settings', 'POST', { lang, reducedMotion: reduced === 'app' });
    await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
    const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
    await call('/api/dev/game-run/' + run.id + '/force-shop', 'POST', { artifactIds: ['spore_needle', 'trefoil_sack'] });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
      window.confirmations = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (options?.id === 'workshop-confirm') {
          window.confirmations.push(this.matches('.run-hud-coins') ? 'coins' :
            this.matches('.container-item[aria-pressed=true]') ? 'stock' : this.textContent.trim());
        }
        return animate.call(this, frames, options);
      };
    }, { sessionKey, lang });
    await page.goto('/prep');
    await waitForPrepReady(page);
    if (tutorialEnabled) await page.locator('#tutorial-title-buy_first_item').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const cells = page.locator('.artifact-inventory-grid .cell');
    const coins = page.locator('.run-hud-coins');
    const offer = page.locator('[data-backpack-shop-id=spore_needle]');
    const auto = page.getByTestId('workshop-auto');
    const check = async phase => {
      await expect(cells).toHaveCount(36);
      await assertNoHorizontalOverflow(page);
      const box = await cells.first().boundingBox();
      const ready = page.locator('.prep-ready-btn');
      await expect(ready).toBeInViewport({ ratio: 1 });
      expect((await ready.boundingBox()).y).toBeGreaterThan((await cells.last().boundingBox()).y + box.height);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      if (process.env.WORKSHOP_OUTPUT) {
        console.log(width, phase, box.y, await page.evaluate(() => window.confirmations));
        await captureScreenshot(page, process.env.WORKSHOP_OUTPUT, 'motion-' + width + '-' + phase + '.png',
          { fullPage: false, preserveScroll: true, description: phase });
      }
      return box.y;
    };
    await expect(coins).toHaveText(/^5 /);
    const start = await check('start');
    if (!tutorialEnabled) {
      await page.route('**/buy', route => route.abort(), { times: 1 });
      await offer.press('Enter');
      await expect(page.getByTestId('error-notification')).toBeVisible();
      await expect(coins).toHaveText(/^5 /);
      expect(await page.evaluate(() => window.confirmations)).toEqual([]);
    }
    await offer.tap();
    await expect(auto).toBeFocused();
    await expect(coins).toHaveText(/^4 /);
    await expect(page.locator('.container-item[aria-pressed=true]')).toBeVisible();
    const bought = await check('bought');
    const dock = page.locator('.workshop-actions');
    const controls = dock.locator('button:visible');
    await expect(controls).toHaveCount(4);
    const boxes = await controls.evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect()));
    for (const [i, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.top).toBe(boxes[0].top);
      if (i) expect(box.left).toBeGreaterThanOrEqual(boxes[i - 1].right);
    }
    const itemName = page.locator(width > 860 ? '.container-item-copy strong' : '.placement-item strong');
    await expect(itemName).toBeVisible();
    await expect(itemName).toHaveText(/Spore Needle|Споровая Игла/i);
    if (width === 375) {
      await page.locator('.hint-options').press('Enter');
      await expect(page.locator('.tutorial-popup-close')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.locator('#workshop-hints')).toBeHidden();
      await expect(auto).toBeVisible();
    }
    if (width === 430) {
      await page.route('**/api/artifact-loadout', route => route.abort(), { times: 1 });
      const failed = page.waitForEvent('requestfailed', req => req.url().endsWith('/api/artifact-loadout'));
      await auto.press('Enter');
      await failed;
      await expect(page.locator('.artifact-inventory-footer')).toContainText('+3');
      await expect(page.getByTestId('backpack-auto-place')).toBeVisible();
      expect(await page.evaluate(() => window.confirmations)).toEqual(['coins', 'stock']);
      await page.getByTestId('backpack-auto-place').press('Enter');
    } else if (reduced === 'app') await page.locator('.artifact-inventory-grid .artifact-grid-cell--preview-valid').first().tap();
    else await auto.tap();
    await expect(auto).toHaveCount(0);
    await expect(page.locator('.artifact-inventory-footer')).toContainText('+5');
    await expect(page.locator('.offer-toggle')).toBeVisible();
    const placed = await check('placed');
    expect([bought, placed]).toEqual([start, start]);
    await page.locator('.offer-toggle').click();
    expect(await page.evaluate(() => window.confirmations)).toEqual(reduced ? [] : ['coins', 'stock', expect.stringContaining('+5')]);
  });
}
