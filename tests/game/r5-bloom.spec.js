import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.skip(process.env.HOME_FIELD_G2 !== 'true' || process.env.HOME_FIELD_ENABLED !== 'true' ||
  process.env.HOME_BASE_PILOT !== '0', 'Short Roots clearing');

for (const [width, height, reduced = false] of [[320, 568, true], [375, 667], [390, 844], [1280, 800], [1440, 900]]) {
  test.describe(width + '×' + height, () => {
    const mobile = width < 400;
    test.use({ hasTouch: mobile, viewport: { width, height } });

    test('[Req 15-Y1] wake once, revisit the flowers after the menu, walk and resume the saved round', async ({ page, request }) => {
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(reduced);
      await resetDevDb(request);
      const { sessionKey } = await createSession(request, {});
      const bootstrap = () => api(request, sessionKey, '/api/bootstrap');
      await api(request, sessionKey, '/api/settings', 'POST', { lang: 'ru' });
      await page.addInitScript(key => {
        localStorage.sessionKey = key;
        localStorage.mushroomPreferredLang = 'ru';
        window.blooms = [];
        document.addEventListener('animationstart', event => {
          if (event.target.closest('.wake-mushroom')) window.blooms.push(event.animationName);
        });
      }, sessionKey);
      const id = name => page.getByTestId(name);
      const activate = el => mobile ? el.tap() : el.click();
      const cap = id('wake-mushroom');
      const flowers = cap.locator('.wake-flowers');
      const stage = id('home-field-stage');
      const foot = () => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x);
      async function shot(name) {
        console.log('R5 bloom', width, name);
        await captureScreenshot(page, '', 'bloom-' + width + '-' + name + '.png', { description: 'R5 ' + name });
      }

      async function revisit() {
        await activate(id('field-menu'));
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(cap).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(flowers).toBeVisible();
      }

      await page.goto('/characters');
      await activate(id('squad-thalla'));
      await activate(id('squad-confirm'));
      await waitForPrepReady(page);
      const saved = await bootstrap();
      await activate(id('workshop-menu'));
      await activate(id('workshop-home'));
      await expect(stage).toHaveAttribute('aria-busy', 'false');
      await expect(id('field-round')).toContainText('1');
      await expect(cap.locator('.wake-title')).toHaveText('Разбуди гриб');
      await expect(flowers).toHaveCount(0);
      await assertImagesLoaded(page);
      await shot('sleep');
      await activate(cap);
      await expect(cap).toHaveAccessibleName('Гриб проснулся!');
      if (!reduced) {
        await page.waitForFunction(() => {
          const wave = document.querySelector('.wake-wave');
          return wave?.getAnimations()[0]?.currentTime >= 380 && Number(getComputedStyle(wave).opacity) > .5;
        }, null, { timeout: 2000 });
        const times = await cap.evaluate(el => el.getAnimations({ subtree: true }).map(a => a.effect.getComputedTiming().endTime));
        expect(times.length).toBeGreaterThan(1);
        expect(Math.max(...times)).toBeLessThanOrEqual(1500);
        await shot('contact');
        if (width === 375) {
          await expect(cap.locator('.wake-spores')).toBeAttached();
          await revisit();
        }
      }
      await expect(cap.locator('.wake-spores, .wake-wave')).toHaveCount(0);
      await expect(flowers).toBeInViewport({ ratio: .99 });
      await expect(id('field-action')).toBeInViewport();
      const box = await flowers.boundingBox();
      expect(box.width).toBeGreaterThan(40);
      expect(box.y + box.height).toBeLessThan((await id('field-action').boundingBox()).y);
      expect(await flowers.evaluate(el => getComputedStyle(el).pointerEvents)).toBe('none');
      await assertNoHorizontalOverflow(page);
      await shot('awake');

      if (width !== 375) await revisit();
      const x = await foot();
      const target = await flowers.boundingBox();
      const point = [target.x + target.width - 6, target.y + target.height / 2];
      if (mobile) await page.touchscreen.tap(...point);
      else await page.mouse.click(...point);
      await expect.poll(foot).toBeGreaterThan(x + 24);
      await expect(flowers).toBeVisible();
      const starts = await page.evaluate(() => window.blooms);
      if (reduced) expect(starts).toEqual([]);
      for (const name of ['wake-wave', 'wake-fade']) {
        expect(starts.filter(n => n === name)).toHaveLength(reduced ? 0 : 1);
      }
      await activate(id('field-action'));
      await expect(id('arena-road')).toBeVisible();
      await expect(id('field-action')).toHaveText('Продолжить забег');
      await id('field-action').press('Enter');
      await waitForPrepReady(page);
      const resumed = await bootstrap();
      expect(resumed.activeGameRun.id).toBe(saved.activeGameRun.id);
      expect(resumed.wallet.balances).toEqual(saved.wallet.balances);
    });
  });
}
