import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const frames = process.env.ENTRY_FRAMES || path.join(repoRoot, '.agent/tasks/intro-pick/raw/screenshots');
const pickSizes = [[320,568],[375,667],[390,844],[740,550],[768,1024],[1280,800],[1440,900]];
const heroes = ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar', 'corven'];
test.use({ hasTouch: true });

for (const lang of ['ru', 'en']) {
  test(`[Req 3-A, 3-F] First fighter preview and confirmation · ${lang}`, async ({ page, request }) => {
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
    const faces = page.locator('.entry-pick .squad-face');
    const info = page.locator('.pick-info');
    const dialog = page.getByRole('dialog');
    await expect(faces).toHaveCount(heroes.length);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('squad-kirt')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('squad-axilin')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(info).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('dd')).toHaveText(['90', '15', '1', '8']);
    await expect(dialog.locator('strong')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(info).toBeFocused();
    await expect(dialog).toHaveCount(0);
    await expect(start).toHaveText(lang === 'ru' ? 'Начать забег' : 'Start run');
    await expect(pose).toHaveCSS('animation-name', 'pick-breathe');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(pose).toHaveCSS('animation-name', 'none');
    for (const [width, height] of [[320,568],[375,667],[390,844],[740,550],[768,1024],[1280,800],[1440,800],[1440,900]]) {
      console.log('First pick', lang, width);
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      // The WebP keeps x=25–75%, y=0–37.5% and pads the rest. Check
      // the actual CSS window for every fighter, including Corven.
      await faces.evaluateAll(buttons => Promise.all(buttons.map(b => b.querySelector('img').decode())));
      const windows = await faces.evaluateAll(buttons => buttons.map(button => {
        const image = button.querySelector('img');
        const box = image.parentElement.getBoundingClientRect();
        const art = image.getBoundingClientRect();
        return [(box.left - art.left) / art.width, (box.right - art.left) / art.width,
          (box.top - art.top) / art.height, (box.bottom - art.top) / art.height];
      }));
      for (const [left, right, top, bottom] of windows) {
        expect(left).toBeGreaterThan(0.25);
        expect(right).toBeLessThan(0.75);
        expect(top).toBeGreaterThan(0);
        expect(bottom).toBeLessThan(0.375);
      }
      const positions = [];
      for (const id of heroes) {
        const face = page.getByTestId('squad-' + id);
        await face.tap();
        await expect(face).toHaveAttribute('aria-pressed', 'true');
        await expect(pose).toHaveAttribute('alt', await face.getAttribute('aria-label'));
        await expect(page.locator('.pick-summary h3')).toHaveText(await face.getAttribute('aria-label'));
        await expect(page.locator('.pick-summary p')).not.toBeEmpty();
        await expect(info).toBeInViewport({ ratio: 1 });
        if (id === 'thalla') {
          await info.tap();
          await expect(dialog.locator('strong').first()).toBeVisible();
          await captureScreenshot(page, frames, `${lang}-${width}-${height}-details.png`, { fullPage: false, description: 'Stats and skills' });
          await dialog.locator('.pick-close').tap();
          await expect(info).toBeFocused();
        }
        await assertImagesLoaded(page);
        await assertNoHorizontalOverflow(page);
        expect(await pose.evaluate(img => img.naturalWidth)).toBeGreaterThan(256);
        await captureScreenshot(page, frames, `${lang}-${width}-${height}-${id}.png`, {
          fullPage: false, description: `First choice · ${id} · ${lang} · ${width} · summary and start`
        });
        const bounds = await face.boundingBox();
        positions.push((await faces.first().boundingBox()).y);
        expect(bounds.width).toBeGreaterThanOrEqual(56);
        await expect(face).toBeInViewport({ ratio: 1 });
        const grid = await faces.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
        expect(grid[0].y).toBe(grid[2].y);
        expect(grid[3].y).toBe(grid[5].y);
        expect(grid[3].y).toBeGreaterThan(grid[0].bottom);
        expect(grid[1].x).toBeGreaterThan(grid[0].right);
        expect(grid[6].y).toBe(grid[3].y);
        expect(Math.abs(grid[0].left + grid[2].right - grid[3].left - grid[6].right)).toBeLessThan(1);
        const stage = await pose.boundingBox();
        if (width < 740) expect(stage.y + stage.height).toBeLessThan(bounds.y);
        else expect(stage.x + stage.width).toBeLessThan(bounds.x);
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
    await info.click();
    await dialog.locator('.squad-gold').press('Enter');
    await expect(page.locator('.workshop')).toBeVisible();
    expect(writes).toEqual(['/api/active-character', '/api/game-run/start']);
    const saved = await api(request, sessionKey, '/api/bootstrap');
    expect(saved.activeGameRun.mushroomId).toBe('corven');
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

for (const failure of ['503', 'lost response', 'lost response and check']) {
  test(`[Req 3-F, 15-K] saved first fighter recovers from ${failure} without a duplicate start`, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    const lang = failure === '503' ? 'ru' : 'en';
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey, lang });
    await page.route('https://**', route => route.abort());
    await page.goto('/characters');
    await page.getByTestId('squad-kirt').tap();
    const writes = [];
    let committed;
    page.on('request', req => {
      if (/active-character|game-run\/start/.test(req.url())) writes.push(req.method());
    });
    if (failure === 'lost response and check') {
      await page.route('**/api/bootstrap', route => route.abort(), { times: 1 });
    }
    await page.route('**/api/game-run/start', async route => {
      if (failure === '503') return route.fulfill({ status: 503, json: { success: false, error: 'Offline' } });
      committed = (await (await route.fetch()).json()).data.id;
      await route.abort();
    }, { times: 1 });
    await page.getByTestId('squad-confirm').tap();
    const retry = page.getByTestId('first-run-retry');
    if (failure !== 'lost response') {
      await expect(retry).toBeFocused();
      await expect(retry).toHaveText(lang === 'ru' ? 'Повторить запуск' : 'Check run');
      await expect(page.getByRole('alert')).toContainText(lang === 'ru' ? 'Боец выбран' : 'Fighter saved');
      await expect(page.locator('.pick-recovery h2')).toHaveText(lang === 'ru' ? 'Кирт' : 'Kirt');
      await expect(page.locator('.pick-recovery .secondary')).toBeInViewport({ ratio: 1 });
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, frames, `recover-${lang}.png`, { fullPage: false, description: failure });
      expect(writes).toEqual(['PUT', 'POST']);
      await retry.press('Enter');
    }
    await expect(page.locator('.workshop')).toBeVisible();
    const fresh = await api(request, sessionKey, '/api/bootstrap');
    expect(fresh.activeGameRun.mushroomId).toBe('kirt');
    expect(fresh.activeGameRuns).toHaveLength(1);
    expect(page.url()).toContain('/game-run/' + fresh.activeGameRun.id);
    if (failure !== '503') expect(fresh.activeGameRun.id).toBe(committed);
    expect(writes).toEqual(failure === '503' ? ['PUT', 'POST', 'POST'] : ['PUT', 'POST']);
  });
}

for (const lang of ['ru', 'en']) {
  test(`[Req 3-F] Preview seven fighters, return from details and recover selection · ${lang}`, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    await api(request, sessionKey, '/api/settings', 'POST', { lang });
    await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('https://**', route => route.abort());
    const posePath = path.join(repoRoot, 'web/src/home-field/pick/corven.png');
    const { mushrooms } = await api(request, sessionKey, '/api/bootstrap');
    expect(mushrooms.map(hero => hero.id)).toEqual(heroes);
    const seventh = mushrooms[6];
    const writes = [];
    page.on('request', req => {
      if (req.url().endsWith('/api/active-character')) writes.push(req.postDataJSON().mushroomId);
      if (req.url().endsWith('/api/game-run/start')) writes.push('start');
    });
    await page.goto('/characters');
    const faces = page.locator('.squad-row button');
    const info = page.locator('.pick-info');
    const start = page.getByTestId('squad-confirm');
    const last = page.getByTestId('squad-corven');
    const dialog = page.getByRole('dialog');
    await expect(faces).toHaveCount(7);
    for (const [width, height] of pickSizes) {
      console.log('Seven fighters', lang, width);
      await page.setViewportSize({ width, height });
      // Let viewport variables and the mobile/desktop media query settle together.
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const grid = await faces.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
      for (const [i, box] of grid.entries()) {
        expect(box.y).toBe(grid[i < 3 ? 0 : 3].y);
        expect(box.width).toBeGreaterThanOrEqual(56);
        expect(box.left).toBeGreaterThanOrEqual(7);
        expect(box.right).toBeLessThanOrEqual(width - 7);
        if (i !== 0 && i !== 3) expect(box.left - grid[i - 1].right).toBeGreaterThan(7);
      }
      expect(grid[3].top - grid[0].bottom).toBeGreaterThan(7);
      expect(Math.abs(grid[0].left + grid[2].right - grid[3].left - grid[6].right)).toBeLessThan(1);
      for (const [i, target] of [3,4,5,0,0,1,2].entries()) {
        const face = faces.nth(i);
        await face.tap();
        await expect(face).toHaveAttribute('aria-pressed', 'true');
        await page.keyboard.press(i < 3 ? 'ArrowDown' : 'ArrowUp');
        await expect(faces.nth(target)).toBeFocused();
        await page.keyboard.press(i < 3 ? 'ArrowUp' : 'ArrowDown');
        await expect(face).toBeFocused();
        await expect(face).toHaveAttribute('aria-pressed', 'true');
      }
      await page.keyboard.press('ArrowRight');
      await expect(faces.first()).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(last).toBeFocused();
      await expect(last).toHaveCSS('outline-width', '2px');
      await expect(last.locator('b')).toBeInViewport({ ratio: 1 });
      // A stale pose or a fallback can have the correct accessible name.
      const preview = page.locator('.pick-stage > img');
      await expect(preview).toHaveAttribute('alt', seventh.name[lang]);
      await expect(preview).toHaveAttribute('src', /\/assets\/corven-[^/]+\.png$/);
      const source = await preview.evaluate(async img => {
        await img.decode();
        return img.complete && img.naturalWidth && img.naturalHeight ? img.currentSrc : null;
      });
      expect(source).toBeTruthy();
      if (width === 320) {
        const response = await request.get(source);
        expect((await response.body()).equals(await readFile(posePath))).toBe(true);
      }
      await expect(page.locator('.pick-summary h3')).toHaveText(seventh.name[lang]);
      await expect(info).toBeInViewport({ ratio: 1 });
      await expect(start).toBeInViewport({ ratio: 1 });
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      const name = `seven-${lang}-${width}`;
      await captureScreenshot(page, frames, name + '.png', { fullPage: false, description: 'Seventh preview' });
      await page.keyboard.press('Tab');
      await expect(info).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog.locator('h3')).toContainText(seventh.name[lang]);
      const clearance = await dialog.evaluate(el => {
        const text = document.createRange();
        text.selectNodeContents(el.querySelector('h3'));
        const close = el.querySelector('.pick-close');
        const style = getComputedStyle(close);
        return close.getBoundingClientRect().left - parseFloat(style.outlineOffset)
          - parseFloat(style.outlineWidth) - text.getBoundingClientRect().right;
      });
      expect(clearance).toBeGreaterThanOrEqual(4);
      await captureScreenshot(page, frames, name + '-details.png', { fullPage: false, description: 'Seventh details' });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      await expect(dialog).toHaveCount(0);
      await expect(start).toBeFocused();
      await expect(last).toHaveAttribute('aria-pressed', 'true');
    }
    expect(writes).toEqual([]);
    await page.route('**/api/active-character', route => route.fulfill({
      status: 503, json: { success: false, error: 'Offline' }
    }), { times: 1 });
    await start.press('Enter');
    await expect(last).toBeFocused();
    await expect(page.getByRole('alert')).toContainText('Offline');
    expect(writes).toEqual(['corven']);
    await page.keyboard.press('ArrowLeft');
    await info.tap();
    await dialog.locator('.squad-gold').tap();
    await expect(page.locator('.workshop')).toBeVisible();
    await page.goto('/characters');
    await expect(page.getByTestId('squad-dalamar')).toBeFocused();
    await last.tap();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-action')).toBeVisible();
    expect(writes).toEqual(['corven', 'dalamar', 'start']);
    for (const [width, height] of pickSizes) {
      await page.setViewportSize({ width, height });
      await page.getByTestId('field-squad').tap();
      await last.tap();
      await expect(last).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('squad-dalamar')).toHaveAttribute('aria-current', 'true');
      const row = await faces.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
      expect(row[3].top).toBeGreaterThan(row[0].bottom);
      expect(row[6].top).toBe(row[3].top);
      expect(Math.abs(row[0].left + row[2].right - row[3].left - row[6].right)).toBeLessThan(1);
      await last.press('ArrowUp');
      await expect(page.getByTestId('squad-axilin')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(last).toBeFocused();
      await expect(dialog.locator('h3')).toBeInViewport({ ratio: 1 });
      await expect(start).toBeInViewport({ ratio: 1 });
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, frames, `return-${lang}-${width}.png`, { fullPage: false, description: 'Returning preview' });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }
    await page.getByTestId('field-squad').tap();
    await page.getByTestId('squad-thalla').tap();
    await start.tap();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('field-squad')).toContainText(lang === 'ru' ? 'Тхалла' : 'Thalla');
    expect(writes).toEqual(['corven', 'dalamar', 'start', 'thalla']);
  });
}
