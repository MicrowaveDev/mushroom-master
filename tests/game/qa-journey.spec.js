import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';
import { steps, matrix } from './qa-matrix.js';

for (const { lang, width, height, prefix } of matrix) {
  test('[Req 15-C/K/M, 13-A] QA journey ' + prefix, async ({ page, request }) => {
    await resetDevDb(request);
    await page.setViewportSize({ width, height });
    const { sessionKey } = await createSession(request, { lang, tutorialEnabled: true });
    await api(request, sessionKey, '/api/settings', 'POST', { lang });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey, lang });
    const id = name => page.getByTestId(name);
    async function shot(step) {
      await expect(page.locator('#entry-splash')).toHaveCount(0);
      if (step === 'hero' || step === 'workshop') {
        // Wait for entry fades without freezing the idle hero or hint loops.
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => !document.getAnimations().some(animation =>
          animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime)));
        await (step === 'hero' ? id('squad-confirm') : id('workshop-menu')).click({ trial: true });
      }
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, null, prefix + '-' + step + '.png', {
        description: steps[step], scenario: 'solo-journey', fixture: 'thalla-tutorial', fullPage: false
      });
    }
    await page.goto('/characters');
    await expect(page.locator('.entry-pick .squad-face')).toHaveCount(7);
    await id('squad-thalla').click();
    await expect(id('squad-confirm')).toBeEnabled();
    await expect(id('squad-thalla')).toHaveAttribute('aria-pressed', 'true');
    await shot('hero');
    await id('squad-confirm').click();
    await waitForPrepReady(page);
    const url = page.url();
    await expect(page.locator('#tutorial-title-buy_first_item')).toBeVisible();
    await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
    await shot('workshop');
    await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first().click();
    await expect(page.locator('#tutorial-title-place_artifact')).toBeVisible();
    await id('workshop-auto').click();
    await expect(page.locator('#tutorial-title-automatic_artifacts')).toBeVisible();
    await page.locator('.prep-ready-btn').click();
    await expect(page.locator('.replay-layout')).toBeVisible();
    await expect(id('hint-battle')).toBeVisible();
    await shot('arena');
    await id('hint-battle').locator('button').click();
    await page.locator('.replay-speed-btn').last().click();
    await id('hint-rewards').locator('button').click({ timeout: 30000 });
    await page.locator('.replay-result-button-full').click({ timeout: 30000 });
    await waitForPrepReady(page);
    await id('workshop-menu').click();
    await id('workshop-home').click();
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect.poll(() => id('home-field-stage').evaluate(el => {
      const children = el.fieldGame.scene.scenes[0].children;
      const hero = children.getByName('player');
      return children.getByName('veil').alpha === 0 && hero.scaleY === hero.scaleX;
    })).toBe(true);
    await expect(id('field-round')).toContainText('2');
    await expect(id('base-open')).toHaveCount(0);
    const cap = id('wake-mushroom');
    await expect(cap.locator('.wake-title')).toBeInViewport({ ratio: 1 });
    await expect(id('field-action')).toBeInViewport({ ratio: 1 });
    await shot('meadow');
    await cap.click();
    await expect(page.locator('.wake-mushroom.awake')).toBeVisible();
    await shot('awake');
    await id('field-action').click();
    await expect(id('field-action')).toHaveText(/Продолжить забег|Continue run/i);
    await id('field-action').press('Enter');
    await waitForPrepReady(page);
    await expect(page).toHaveURL(url);
  });
}
