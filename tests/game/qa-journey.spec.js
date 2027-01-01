import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';
import { steps, matrix } from './qa-matrix.js';

for (const { lang, width, height, prefix } of matrix) {
  test('[Req 15-C/K/M, 13-A] QA journey ' + prefix, async ({ page, request }) => {
    await resetDevDb(request);
    await page.setViewportSize({ width, height });
    const { sessionKey } = await createSession(request, { lang });
    await api(request, sessionKey, '/api/settings', 'POST', { lang });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey, lang });
    const id = name => page.getByTestId(name);
    async function shot(step) {
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, null, prefix + '-' + step + '.png', {
        description: steps[step], scenario: 'solo-journey', fixture: 'thalla-no-tutorial', fullPage: false
      });
    }
    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.homeField.enabled = true;
      await route.fulfill({ response, json });
    });
    await page.goto('/home');
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await id('field-action').click();
    await id('squad-thalla').click();
    await expect(id('squad-confirm')).toBeEnabled();
    await shot('hero');
    await id('squad-confirm').click();
    await expect(id('arena-road')).toBeVisible();
    await id('field-action').press('Enter');
    await waitForPrepReady(page);
    const url = page.url();
    await shot('workshop');
    await page.locator('.prep-ready-btn').click();
    await expect(page.locator('.replay-layout')).toBeVisible();
    await shot('arena');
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
    await shot('meadow');
    await id('field-action').click();
    await expect(id('field-action')).toHaveText(/Продолжить забег|Continue run/i);
    await id('field-action').press('Enter');
    await waitForPrepReady(page);
    await expect(page).toHaveURL(url);
  });
}
