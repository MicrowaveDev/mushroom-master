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
