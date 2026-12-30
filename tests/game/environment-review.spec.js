import { evidencePath } from './evidence-path.js';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';

test('Environment review · compare local originals, crops and arena guides offline', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  const image = name => path.join(repoRoot, 'web/src/home-field/woodland', name);
  await page.goto(pathToFileURL(path.join(repoRoot, 'docs/environment-review.html')).href);
  const guides = page.getByLabel('Разметка колизея');
  const keep = page.getByLabel('Образец целиком');
  const mode = page.getByRole('combobox');
  await expect(guides).toBeDisabled();
  await page.locator('#source').setInputFiles(image('arena-cavern.png'));
  await page.locator('#variants').setInputFiles([image('arena-cavern.png'), image('friends.png')]);
  await expect(page.locator('figcaption').filter({ hasText: '×' })).toHaveCount(3);
  const first = page.locator('.frame').first();
  for (const [width, height] of [[1280, 800], [375, 667]]) {
    await page.setViewportSize({ width, height });
    for (const [value, ratio] of [['wide', 16 / 9], ['phone', 390 / 844]]) {
      await mode.selectOption(value);
      await guides.check();
      const bounds = await first.boundingBox();
      expect(bounds.width / bounds.height).toBeCloseTo(ratio, 2);
      expect(await first.evaluate(el => getComputedStyle(el.querySelector('img')).objectFit)).toBe('cover');
      for (const [pseudo, fraction] of [['::before', 0.63], ['::after', 0.83]]) {
        const top = await first.evaluate((el, name) => parseFloat(getComputedStyle(el, name).top), pseudo);
        expect(Math.abs(top - fraction * bounds.height)).toBeLessThan(1);
        expect(await first.evaluate((el, name) => getComputedStyle(el, name).zIndex, pseudo)).toBe('1');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await keep.check();
      await expect(first.locator('img')).toHaveCSS('object-fit', 'contain');
      expect(await first.evaluate(el => getComputedStyle(el, '::before').display)).toBe('none');
      await expect(page.locator('.frame img').last()).toHaveCSS('object-fit', 'cover');
      if (process.env.ENVIRONMENT_REVIEW_PROOF && ((width === 375) === (value === 'phone'))) {
        await writeFile(evidencePath(value + '.jpg'), await page.locator('main').screenshot({ type: 'jpeg', quality: 80 }), { flag: 'wx' });
      }
      await keep.uncheck();
    }
    await mode.selectOption('original');
    await expect(guides).toBeDisabled();
    await expect(page.locator('main')).not.toHaveClass(/guides/);
  }
  await page.locator('#variants').setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('broken') });
  await expect(page.getByText(/не удалось открыть/)).toBeVisible();
  await page.locator('#variants').setInputFiles(image('friends.png'));
  await expect(page.locator('figcaption').filter({ hasText: '×' })).toHaveCount(2);
  await expect(page.getByText(/не удалось открыть/)).toHaveCount(0);
  expect(requests).toEqual([]);
});
