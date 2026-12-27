import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = path.join(repoRoot, '.agent/tasks/intro-auth/raw');
const landmarks = {
  a: [['.camp-lantern', 411, 408], ['.camp-fire', 453, 426]],
  c: [['.valley-gate', 472, 290], ['.valley-light', 82, 286]]
};

test('[Flow A] lights follow both paintings while sign-in stays keyboard accessible', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.route('**/api/app-config', route => route.fulfill({
    json: { success: true, data: { localDevAuthEnabled: false, googleAuthEnabled: false } }
  }));
  await page.route('**/api/auth/telegram/code', route => route.fulfill({
    json: { success: true, data: { publicCode: 'SAMPLE', privateCode: 'stub', botUrl: 'https://t.me/example' } }
  }));
  await page.route('**/api/auth/telegram/verify-code', route => route.fulfill({
    json: { success: true, data: {} }
  }));
  await page.goto('/auth');
  const scene = page.locator('.drifting-background');
  const login = page.getByRole('button', { name: /Telegram/ });
  for (const [id, points] of Object.entries(landmarks)) {
    await expect(scene).toHaveAttribute('data-scene', id);
    await assertImagesLoaded(page);
    await expect(page.locator('.auth-title')).toHaveCSS('animation-name', 'auth-appear');
    await expect(page.locator('.auth-actions')).toHaveCSS('animation-name', 'auth-appear');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'RU' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Mycelium' })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(login).toBeFocused();
    await expect(page.locator('.auth-actions')).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');
    await expect(page.locator('.auth-code-open')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(login).toBeFocused();
    await expect(scene).toHaveAttribute('data-scene', id);
    await page.getByRole('button', { name: 'RU' }).click();
    await page.mouse.move(0, 0);
    await page.locator('.auth-title img').evaluate(img => img.decode());
    await expect(page.locator('.auth-title')).toHaveCSS('opacity', '1');
    for (const [width, height] of [[375,667], [430,932], [1280,800], [1600,800]]) {
      console.log('Auth lights', id, width);
      await page.setViewportSize({ width, height });
      await assertNoHorizontalOverflow(page);
      await expect(login).toBeInViewport({ ratio: 1 });
      await login.click({ trial: true });
      await expect(scene.locator('.scene-lights')).toBeVisible();
      const errors = await scene.evaluate((root, anchors) => {
        const img = root.querySelector('img');
        const position = getComputedStyle(img).objectPosition.split(' ').map(value => parseFloat(value) / 100);
        const drift = root.getAnimations({ subtree: true }).filter(a => a.animationName === 'background-drift');
        if (drift.length !== 2) throw new Error('Expected both artwork and overlay to drift');
        // Check the live frame before seeking to either end of the animation.
        return [null, 0, 12000].flatMap(time => {
          if (time !== null) {
            for (const animation of drift) {
              animation.pause();
              animation.currentTime = time;
            }
          }
          const rect = img.getBoundingClientRect();
          const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
          const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
          return anchors.map(([selector, x, y]) => {
            const light = root.querySelector(selector).getBoundingClientRect();
            const dx = rect.x + (rect.width - w) * position[0] + w * x / 900;
            const dy = rect.y + (rect.height - h) * position[1] + h * y / 720;
            return Math.hypot(light.x + light.width / 2 - dx, light.y + light.height / 2 - dy);
          });
        });
      }, points);
      expect(Math.max(...errors)).toBeLessThan(1);
      await expect(scene.locator('.scene-spore').first()).toHaveCSS('animation-name', 'auth-spore');
      await captureScreenshot(page, folder, id + '-' + width + '.png', { fullPage: false });
      await scene.evaluate(root => root.getAnimations({ subtree: true })
        .filter(a => a.animationName === 'background-drift').forEach(a => a.play()));
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(scene.locator('.scene-lights')).toBeHidden();
    await expect(scene.locator('img')).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.auth-actions')).toHaveCSS('animation-name', 'none');
    await page.evaluate(() => document.documentElement.classList.add('reduced-motion'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(scene.locator('.scene-lights')).toBeHidden();
    await expect(scene.locator('img')).toHaveCSS('animation-name', 'none');
    if (id === 'a') await page.reload();
  }
});
