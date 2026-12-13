import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-g4/raw/first');
async function player(request, telegramId) {
  const user = await createSession(request, { telegramId, username: 'grass' + telegramId, name: 'Grass' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  return user.sessionKey;
}

async function open(page, request) {
  await resetDevDb(request);
  const key = await player(request, 6411);
  await page.addInitScript(key => {
    if (!localStorage.sessionKey) localStorage.sessionKey = key;
    window.battles = 0;
    window.fieldMock = () => window.battles++;
  }, key);
  const stage = page.getByTestId('home-field-stage');
  const hint = page.getByTestId('field-hint');
  const ring = page.getByTestId('field-ring');
  const foot = () => stage.evaluate(el => ({ ...el.fieldGame.scene.scenes[0].walk.foot }));
  const visit = async session => {
    if (session) await page.evaluate(key => { localStorage.sessionKey = key; }, session);
    await page.goto('/home?field=1');
    await expect(stage).toHaveAttribute('aria-busy', 'false');
  };
  await visit();
  return { key, stage, hint, ring, foot, visit };
}

for (const mobile of [true, false]) test.describe(mobile ? 'touch' : 'mouse', () => {
  const size = mobile ? 'mobile' : 'desktop';
  test.use({ hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
  test('[Req 15-B] [Req 15-J] first input moves to grass once per player', async ({ page, request }) => {
    const { key, stage, hint, ring, foot, visit } = await open(page, request);
    await expect(hint).toHaveText(mobile ? 'Коснись травы, чтобы идти' : 'Кликни по траве или жми стрелки');
    await expect(ring).toHaveCSS('animation-name', 'grass-pulse');
    const start = await foot();
    await captureScreenshot(page, shots, size + '-ru.png', { description: 'Russian movement instruction and pulsing grass ring at spawn.' });
    await page.getByTestId('field-menu').click();
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowRight');
    await expect(hint).toHaveText(mobile ? 'Tap the grass to move' : 'Click the grass or use arrow keys');
    await captureScreenshot(page, shots, size + '-en.png', { description: 'English instruction still visible after menu and blocked key.' });
    expect(await foot()).toEqual(start);
    const b = await ring.boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    const goal = await stage.evaluate((el, point) => el.fieldGame.scene.scenes[0].view.invert(point), { x, y });
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(hint).toHaveCount(0);
    await expect(ring).toHaveCount(0);
    expect(goal.y).toBeGreaterThan(start.y);
    expect((await foot()).y).toBeGreaterThan(start.y);
    await captureScreenshot(page, shots, size + '-step.png', { description: 'First movement towards the grass clears both cues.' });
    await expect.poll(async () => Math.abs((await foot()).x - goal.x)).toBeLessThan(4);
    await expect.poll(async () => Math.abs((await foot()).y - goal.y)).toBeLessThan(4);
    await captureScreenshot(page, shots, size + '-end.png', { description: 'Hero on the indicated grass with no transition or teaching overlay.' });
    expect(await page.evaluate(() => window.battles)).toBe(0);
    await visit();
    await expect(hint).toHaveCount(0);
    await visit(await player(request, 6412));
    await expect(hint).toBeVisible();
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await foot()).x).toBeLessThan(start.x);
    await page.keyboard.up('ArrowLeft');
    await expect(hint).toHaveCount(0);
    await visit(key);
    await expect(hint).toHaveCount(0);
  });
});

for (const setting of ['system', 'player']) {
  test('[Req 15-B] [Req 15-I] blocked movement and teleport with ' + setting, async ({ page, request }) => {
    if (setting === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.settings.reducedMotion = true;
      await route.fulfill({ response, json });
    });
    const { stage, hint, ring, foot, visit } = await open(page, request);
    await expect(ring).toHaveCSS('animation-name', 'none');
    // Seed the left boundary without taking a step. Outward steering cannot move.
    await stage.evaluate(el => { el.fieldGame.scene.scenes[0].walk.foot.x = 480; });
    await page.keyboard.down('ArrowLeft');
    await stage.evaluate(el => new Promise(resolve => el.fieldGame.scene.scenes[0].events.once('postupdate', resolve)));
    await page.keyboard.up('ArrowLeft');
    expect((await foot()).x).toBe(480);
    await expect(hint).toBeVisible();
    await visit();
    await expect(hint).toBeVisible();
    const b = await ring.boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(hint).toHaveCount(0);
    const target = await stage.evaluate((el, b) => el.fieldGame.scene.scenes[0].view.invert({
      x: b.x + b.width / 2, y: b.y + b.height / 2
    }), b);
    expect(Math.abs((await foot()).x - target.x)).toBeLessThan(4);
    expect(Math.abs((await foot()).y - target.y)).toBeLessThan(4);
    expect(await page.evaluate(() => window.battles)).toBe(0);
    await visit();
    await expect(hint).toHaveCount(0);
  });
}
