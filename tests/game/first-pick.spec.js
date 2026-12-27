import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const frames = path.join(repoRoot, '.agent/tasks/intro-pick/raw/screenshots');
const heroes = ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar'];
test.use({ hasTouch: true });

for (const lang of ['ru', 'en']) {
  test(`[Req 3-A] First fighter preview and confirmation · ${lang}`, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    await api(request, sessionKey, '/api/settings', 'POST', { lang });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey, lang });
    const writes = [];
    page.on('request', r => {
      const url = new URL(r.url()).pathname;
      if (/active-character|game-run\/start/.test(url)) writes.push(url);
    });
    await page.route('https://**', r => r.abort());
    await page.goto('/characters');
    await expect(page.locator('.entry-pick')).toBeVisible();
    await expect(page.locator('.onboarding-card')).toHaveCount(0);
    const pose = page.locator('.pick-stage img');
    const start = page.getByTestId('squad-confirm');
    await expect(page.getByTestId('squad-thalla')).toBeFocused();
    await expect(page.locator('.entry-pick button')).toHaveCount(7);
    await expect(start).toHaveText(lang === 'ru' ? 'Начать забег' : 'Start run');
    await expect(pose).toHaveCSS('animation-name', 'pick-breathe');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(pose).toHaveCSS('animation-name', 'none');
    for (const [width, height] of [[320,568],[375,667],[390,844],[1280,800],[1440,900]]) {
      console.log('First pick', lang, width);
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const positions = [];
      for (const id of heroes) {
        const face = page.getByTestId('squad-' + id);
        await face.tap();
        await expect(face).toHaveAttribute('aria-pressed', 'true');
        await expect(pose).toHaveAttribute('alt', await face.getAttribute('aria-label'));
        await expect(page.locator('.pick-details strong')).toHaveCount(2);
        await assertImagesLoaded(page);
        await assertNoHorizontalOverflow(page);
        expect(await pose.evaluate(img => img.naturalWidth)).toBeGreaterThan(256);
        await captureScreenshot(page, frames, `${lang}-${width}-${id}.png`, {
          fullPage: false, description: `First choice · ${id} · ${lang} · ${width} · skills and start`
        });
        const bounds = await face.boundingBox();
        positions.push(bounds.y);
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        const stage = await pose.boundingBox();
        expect(stage.y + stage.height).toBeLessThan(bounds.y);
        await expect(start).toBeInViewport({ ratio: 1 });
        await start.click({ trial: true });
      }
      expect.soft(Math.max(...positions) - Math.min(...positions), lang + width).toBeLessThan(1);
      if (width === 375) {
        const insets = await page.addStyleTag({ content: ':root { --tg-safe-area-inset-top:36px; --tg-safe-area-inset-bottom:14px }' });
        await expect(start).toBeInViewport({ ratio: 1 });
        expect((await pose.boundingBox()).y).toBeGreaterThan(36);
        await insets.evaluate(el => el.remove());
      }
    }
    expect(writes).toEqual([]);
    await start.press('Enter');
    await expect(page.locator('.workshop')).toBeVisible();
    expect(writes).toEqual(['/api/active-character', '/api/game-run/start']);
  });
}

test('A failed first save retains the fighter. Returning with Done or Escape never starts another run', async ({ page, request }) => {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, {});
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  const choices = [], starts = [];
  page.on('request', req => {
    if (req.url().endsWith('/api/active-character')) choices.push(req.postDataJSON().mushroomId);
    if (req.url().endsWith('/api/game-run/start')) starts.push(req.url());
  });
  await page.goto('/onboarding');
  const morra = page.getByTestId('squad-morra');
  const confirm = page.getByTestId('squad-confirm');
  await morra.tap();
  await page.route('**/api/active-character', r => r.fulfill({
    status: 503, json: { success: false, error: 'Try again' }
  }), { times: 1 });
  await confirm.tap();
  await expect(page.getByRole('alert')).toContainText('Try again');
  await expect(morra).toBeFocused();
  await expect(morra).toHaveAttribute('aria-pressed', 'true');
  expect(starts).toHaveLength(0);
  await confirm.tap();
  await expect(page.locator('.workshop')).toBeVisible();
  for (const action of ['done', 'escape']) {
    await page.goto('/characters');
    await expect(morra).toHaveAttribute('aria-pressed', 'true');
    if (action === 'done') await confirm.tap();
    else await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-action')).toBeVisible();
  }
  expect(choices).toEqual(['morra', 'morra']);
  expect(starts).toHaveLength(1);
});
