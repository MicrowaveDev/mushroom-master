import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true });

for (const [lang, width, height, reducedMotion] of [
  ['ru', 375, 667, 'no-preference'],
  ['en', 320, 568, 'reduce']
]) {
  test(`[Req 3-F, 15-C/K] interrupted preview, first start and road Back · ${lang}`, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    await api(request, sessionKey, '/api/settings', 'POST', { lang });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion });
    await page.route('https://**', route => route.abort());
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
      window.sceneFades = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const animation = animate.call(this, frames, options);
        if (this.matches('.field-window')) window.sceneFades.push(animation);
        return animation;
      };
    }, { sessionKey, lang });

    const id = name => page.getByTestId(name);
    async function shot(name) {
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, process.env.MOTION_FRAMES || test.info().outputDir,
        lang + '-' + name + '.png', { fullPage: false, description: name });
    }

    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.homeField.enabled = true;
      await route.fulfill({ response, json });
    });
    await page.goto('/characters');
    const pose = page.locator('.pick-stage img');
    await pose.evaluate(img => img.decode());
    const initial = await pose.getAttribute('src');
    const delayed = Promise.withResolvers();
    await page.route(/\/assets\/kirt-[^/]+\.png$/, route => delayed.resolve(route), { times: 1 });
    await id('squad-thalla').press('ArrowDown');
    const late = await delayed.promise;
    await expect(id('squad-kirt')).toBeFocused();
    await expect(pose).toHaveAttribute('src', initial);
    if (lang === 'en') {
      // Start before Kirt's pose arrives. A rejected save restores his selection.
      const save = Promise.withResolvers();
      await page.route('**/api/active-character', route => save.resolve(route), { times: 1 });
      await id('squad-confirm').tap();
      const write = await save.promise;
      await expect(pose).toHaveAttribute('src', /portraits\/kirt\//);
      await shot('slow-pose');
      await write.fulfill({ status: 503, json: { success: false, error: 'Try again' } });
      await expect(id('squad-kirt')).toBeFocused();
      await expect(page.getByRole('alert')).toContainText('Try again');
    }
    await id('squad-morra').tap();
    await expect(pose).toHaveAttribute('alt', await id('squad-morra').getAttribute('aria-label'));
    // The test bundle has an animated field for Thalla and a static one for Morra.
    const fighter = lang === 'ru' ? 'squad-thalla' : 'squad-morra';
    if (lang === 'ru') await id(fighter).tap();
    const name = await id(fighter).getAttribute('aria-label');
    await expect(pose).toHaveAttribute('alt', name);
    await late.continue();
    await shot('selected');
    const chosen = await pose.elementHandle();
    const before = await pose.boundingBox();
    const start = Promise.withResolvers();
    await page.route('**/api/game-run/start', route => start.resolve(route), { times: 1 });
    await id('squad-confirm').press('Enter');
    const pending = await start.promise;
    const starting = id('first-run-starting');
    await expect(starting).toContainText(lang === 'ru' ? 'Готовим первый раунд' : 'Preparing round one');
    await expect(starting.locator('h3')).toHaveText(name);
    await expect(starting.locator('button, .route-loading-spinner')).toHaveCount(0);
    expect(await chosen.evaluate(img => img.isConnected && img.naturalWidth > 0)).toBe(true);
    await expect(pose).toHaveAttribute('alt', name);
    expect(Math.abs((await pose.boundingBox()).y - before.y)).toBeLessThan(5);
    await page.keyboard.press('Escape');
    await shot('starting');
    await pending.continue();
    await expect(id('prep-ready')).toBeInViewport();
    await shot('workshop');
    await id('workshop-menu').tap();
    await id('workshop-home').tap();
    const action = id('field-action');
    await expect(action).toBeInViewport({ ratio: 1 });
    if (lang === 'ru') await expect(id('home-field-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 12000 });
    else await expect(id('field-static')).toBeVisible();
    await shot('meadow');
    await action.press('Enter');
    await expect(action).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(id('arena-road')).toHaveCount(0);
    await expect(action).toBeFocused();
    await action.tap();
    await expect(id('arena-road-back')).toBeInViewport({ ratio: 1 });
    await shot('road');
    await page.goBack();
    await expect(action).toBeFocused();
    await expect(id('arena-road')).toHaveCount(0);
    const durations = await page.evaluate(() => window.sceneFades.map(a => a.effect.getTiming().duration));
    expect(durations).toEqual(reducedMotion === 'reduce' ? [] : [180, 180, 180, 180]);
    await shot('returned');
  });
}
