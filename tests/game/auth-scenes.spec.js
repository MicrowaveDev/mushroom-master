import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = path.join(repoRoot, '.agent/tasks/auth-ui/raw');

test('[Flow A] opening sign-in alternates scenes while controls stay still', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.route('**/api/app-config', route => route.fulfill({
    json: { success: true, data: { localDevAuthEnabled: false, googleAuthEnabled: false } }
  }));
  await page.goto('/');
  const background = page.locator('.drifting-background');
  const img = background.locator('img');
  const login = page.getByRole('button', { name: /Telegram/ });
  for (const scene of ['a', 'c']) {
    await expect(background).toHaveAttribute('data-scene', scene);
    await img.evaluate(el => el.decode());
    await assertImagesLoaded(page);
    for (const [width, height] of [[320,568], [375,667], [390,844], [430,932], [1280,800], [1440,900]]) {
      await page.setViewportSize({ width, height });
      await assertNoHorizontalOverflow(page);
      await expect(login).toBeInViewport({ ratio: 1 });
      await login.click({ trial: true, timeout: 5000 });
      await page.mouse.move(0, 0);
      const domain = page.locator('.auth-title .auth-domain text');
      await expect(domain).toHaveText('mushroombattles.com');
      await expect(domain).toBeInViewport({ ratio: 1 });
      const controls = page.locator('.auth-lang-row, .auth-title, .auth-cta');
      const boxes = () => controls.evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
      const before = await boxes();
      expect(before[2].bottom).toBeGreaterThan(height * 0.94);
      expect(before[0].bottom).toBeLessThan(before[2].top);
      expect(before[1].bottom).toBeLessThan(before[2].top);
      await expect(img).toHaveCSS('animation-name', 'background-drift');
      const travel = await img.evaluate(el => {
        const [animation] = el.getAnimations();
        animation.pause();
        const frame = el.parentElement.getBoundingClientRect();
        return [0, 1, 2].map(step => {
          animation.currentTime = animation.effect.getTiming().duration * step;
          const rect = el.getBoundingClientRect();
          return { y: rect.y, covered: rect.top <= frame.top && rect.bottom >= frame.bottom };
        });
      });
      expect(travel.every(step => step.covered)).toBe(true);
      expect(travel[0].y).toBeGreaterThan(travel[1].y);
      expect(travel[0].y).toEqual(travel[2].y);
      expect(await boxes()).toEqual(before);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(img).toHaveCSS('animation-name', 'none');
      await captureScreenshot(page, folder, scene + '-' + width + '.png', {
        fullPage: false, description: 'Flow A, scene ' + scene + ', reduced motion, Russian title, languages and Telegram only.'
      });
      const logo = page.locator('.auth-title img');
      await expect(logo).toHaveAttribute('alt', 'Мицелиум');
      const russian = await logo.getAttribute('src');
      if (width <= 430) expect(before[0].bottom).toBeLessThan(before[1].top);
      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await expect(logo).toHaveAttribute('alt', 'Mycelium');
      await expect(logo).not.toHaveAttribute('src', russian);
      await page.mouse.move(0, 0);
      await logo.evaluate(el => el.decode());
      expect((await boxes())[1]).toEqual(before[1]);
      await captureScreenshot(page, folder, scene + '-' + width + '-en.png', {
        fullPage: false, description: 'Flow A, English wordmark after language switch.'
      });
      await page.getByRole('button', { name: 'RU', exact: true }).click();
      await expect(logo).toHaveAttribute('src', russian);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mycelium' })).toBeVisible();
    await expect(background).toHaveAttribute('data-scene', scene);
    await page.getByRole('button', { name: 'RU', exact: true }).click();
    await page.reload();
  }
  await expect(background).toHaveAttribute('data-scene', 'a');
});

test('[Flow A] development actions fit below Telegram without browser instructions', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const more = page.getByRole('button', { name: 'Другие способы входа' });
  await expect(more).toBeVisible();
  await assertImagesLoaded(page);
  for (const [width, height] of [[320,568], [375,667], [390,844], [1280,800]]) {
    await page.setViewportSize({ width, height });
    await assertNoHorizontalOverflow(page);
    await expect(page.locator('.auth-actions p')).toHaveCount(0);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.auth-actions .ghost')).toBeHidden();
    await page.mouse.move(0, 0);
    await captureScreenshot(page, folder, 'dev-' + width + '.png', {
      fullPage: false, description: 'Flow A, Russian Telegram login with a collapsed link to other sign-in options.'
    });
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    for (const button of await page.locator('.auth-actions button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
      await button.click({ trial: true, timeout: 5000 });
    }
    await page.mouse.move(0, 0);
    await captureScreenshot(page, folder, 'expanded-' + width + '.png', {
      fullPage: false, description: 'Flow A, Russian development sign-in with Telegram, browser and local session buttons.'
    });
    await more.click();
  }
});
