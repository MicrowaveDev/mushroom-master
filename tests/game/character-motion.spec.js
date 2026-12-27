import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

test('Motion review · compare a field stride and step through a guarded hit offline', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  // C is intentionally local. A clean checkout must still support explicit pilot review.
  const url = pathToFileURL(path.join(repoRoot, 'docs/character-motion.html')).href;
  await page.route('**/C.png', route => route.abort());
  await page.goto(url + '#selected/3/walk/4');
  await expect(page.locator('#failure')).toBeVisible();
  await expect(page.locator('#play')).toBeDisabled();
  await expect(page.locator('#source')).toHaveValue('selected');
  await page.route('**/thalla-draft.png', route => route.abort());
  await page.selectOption('#source', 'pilot');
  await expect(page.locator('#error')).toContainText('thalla-draft.png');
  await page.unroute('**/thalla-draft.png');
  await page.click('#retry');
  await expect(page.locator('#frame')).toHaveText('Кадр 30');
  const film = page.locator('#frames button');
  await expect(film).toHaveCount(6);
  await page.check('#compare');
  await expect(page.locator('#idle')).toBeVisible();
  await expect(page.locator('#pose')).toHaveAttribute('width', '64');
  await film.last().click();
  await expect(page.locator('#frame')).toHaveText('Кадр 31');
  await page.click('#next');
  await expect(page.locator('#frame')).toHaveText('Кадр 26');
  await page.click('#prev');
  await expect(film.last()).toHaveAttribute('aria-pressed', 'true');
  await assertNoHorizontalOverflow(page);

  await page.click('#arena');
  await page.selectOption('#cycle', 'guard');
  await expect(film).toHaveCount(4);
  await expect(page.locator('#pose')).toHaveAttribute('width', '128');
  await expect(film).toHaveText(['Стойка', 'Защита', 'Отдача', 'Стойка']);
  await film.nth(1).click();
  await page.click('#next');
  await expect(page.locator('#frame')).toHaveText('Кадр 4');
  // The second wind-up uses the same sprite as the first, but a different step.
  await page.selectOption('#cycle', 'attack');
  await film.nth(2).click();
  await page.click('#link');
  await page.reload();
  await expect(film.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#recap img')).toHaveCount(2);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
});

test('Motion review · compare left heel contacts offline without the local atlas', async ({ page }) => {
  await page.route('**/C.png', route => route.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(pathToFileURL(path.join(repoRoot, 'docs/character-motion.html')).href);
  await page.locator('a[href="#contacts"]').click();
  const pair = page.locator('#contact-pair');
  await pair.evaluate(img => img.decode());
  await expect(pair).toBeInViewport();
  await expect(page.locator('.contact-key')).toBeHidden();
  await expect(page.locator('#contact-size')).toHaveValue('80');
  for (const height of [80, 68, 76, 92]) {
    await page.selectOption('#contact-size', String(height));
    const box = await pair.boundingBox();
    expect(box.height * 80 / 88).toBeCloseTo(height, 0);
  }
  await page.check('#monochrome');
  await expect(pair).toHaveCSS('filter', 'grayscale(1)');
  await page.selectOption('#contact-size', '0');
  await page.locator('#contacts summary').click();
  await expect(page.locator('.contact-key')).toBeVisible();
  await page.locator('.contact-trace').evaluate(img => img.decode());
  await expect(page.locator('.contact-trace')).toHaveAttribute('src', /#depth$/);
  await assertNoHorizontalOverflow(page);
  await page.uncheck('#monochrome');
  await expect(pair).toHaveCSS('filter', 'none');
});

test('Motion review · compare both final views offline including the library study', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const url = pathToFileURL(path.join(repoRoot, 'docs/character-motion.html')).href;
  await page.goto(url + '#arena-finals');
  for (const id of ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar', 'corven']) {
    await page.selectOption('#final-hero', id);
    for (const side of ['left', 'right']) {
      const strip = page.locator('#final-' + side);
      const prefix = id === 'corven' ? 'corven/fin' : 'finals/' + id;
      await expect(strip).toHaveAttribute('src', new RegExp(prefix + '-' + side + '\\.png$'));
      expect(await strip.evaluate(async img => {
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      })).toEqual([384, 128]);
    }
  }
  await assertNoHorizontalOverflow(page);
});
