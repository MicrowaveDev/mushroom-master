import { overrideField } from './qa-conditions.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

async function start(page, request, { still = false, lang = 'ru', tutorialEnabled = false } = {}) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, { tutorialEnabled });
  const call = (path, method, data) => api(request, sessionKey, path, method, data);
  await call('/api/settings', 'POST', { lang });
  await page.addInitScript(({ sessionKey, lang }) => {
    localStorage.setItem('sessionKey', sessionKey);
    localStorage.setItem('mushroomPreferredLang', lang);
  }, { sessionKey, lang });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { roots: true, enabled: true, forceFallback: still });
    await route.fulfill({ response, json });
  });
  const id = name => page.getByTestId(name);
  await page.goto('/characters');
  await id('squad-thalla').click();
  await id('squad-confirm').click();
  await waitForPrepReady(page);
  await expect(id('home-field')).toHaveCount(0);
  return { id, call, button: id('wake-mushroom') };
}

async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, '', name + '.png', { description: 'G2 ' + name });
}

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('[Req 15-Y, 15-B] pause before purchase, interrupt the approach, wake, resume the same run', async ({ page, request }) => {
  const { id, call, button } = await start(page, request, { tutorialEnabled: true });
  const buy = page.locator('#tutorial-title-buy_first_item');
  await expect(buy).toBeVisible();
  const before = await call('/api/bootstrap');
  const run = () => call('/api/game-run/' + before.activeGameRun.id);
  const saved = await run();
  await id('workshop-menu').tap();
  await id('workshop-home').tap();
  await expect(id('home-field-stage')).toHaveAttribute('aria-busy', 'false');
  await expect(button).toHaveAccessibleName('Разбуди гриб');
  await expect(id('field-round')).toHaveText('Раунд 1 сохранён');
  await expect(buy).toBeHidden();
  await expect(id('field-ring')).toBeHidden();
  await button.tap();
  await id('field-menu').tap();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-busy', 'false');
  await expect(button).toHaveAccessibleName('Разбуди гриб');
  await button.tap();
  await expect(button).toHaveAccessibleName('Гриб проснулся!');
  await expect(id('field-ring')).toBeHidden();
  await shot(page, 'awake');
  if (process.env.HOME_BASE_PILOT === '0') {
    const ring = id('field-ring');
    await expect(ring).toBeInViewport({ ratio: 1 });
    await expect(id('field-hint')).toHaveCount(0);
    const box = await ring.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(ring).toHaveCount(0);
    await expect.poll(() => id('home-field-stage').evaluate(el =>
      el.fieldGame.scene.scenes[0].walk.foot.y)).toBeCloseTo(610, -1);
  }
  await id('field-action').tap();
  await expect(button).toBeHidden();
  await expect(id('field-action')).toHaveText('Продолжить забег');
  // A double tap on the same dock target must not confirm entry.
  await id('field-action').press('Enter');
  await waitForPrepReady(page);
  await expect(buy).toBeVisible();
  const after = await call('/api/bootstrap');
  expect(after.wallet.balances).toEqual(before.wallet.balances);
  expect(after.activeGameRun.id).toBe(before.activeGameRun.id);
  const resumed = await run();
  expect(after.activeGameRun.loadoutItems).toEqual(before.activeGameRun.loadoutItems);
  for (const key of ['id', 'currentRound', 'player', 'shopOffer']) {
    expect(saved[key]).toBeDefined();
    expect(resumed[key], key).toEqual(saved[key]);
  }
});

for (const still of [false, true]) {
  test('[Req 15-Y1] [Req 15-Y/L] keyboard, reduced motion and safe layout · ' + (still ? 'fallback' : 'interactive'), async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { id, button } = await start(page, request, { still, lang: 'en' });
    await id('workshop-menu').click();
    await id('workshop-home').click();
    await expect(id(still ? 'field-static' : 'home-field-stage')).toBeVisible();
    await expect(button).toHaveAccessibleName('Wake the mushroom');
    await expect(id('field-round')).toHaveText('Round 1 saved');
    for (const [width, height] of [[320,568],[348,620],[375,667],[390,844],[1280,800],[1440,900]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const controls = [button, id('field-action'), still ? id('field-retry') : id('gate-arena')];
      if (still || width >= 1280) controls.push(id('gate-journey'));
      else await expect(id('gate-journey')).toHaveCount(0);
      for (const control of controls) {
        await expect(control).toBeInViewport({ ratio: .95 });
        await control.click({ trial: true, timeout: 3000 });
      }
      if (!still && process.env.HOME_BASE_PILOT === '0') {
        await expect(button.locator('.wake-title')).toHaveText('Wake the mushroom');
        await expect(button.locator('.wake-arrow')).toBeVisible();
        await expect(button.locator('.wake-hand')).toHaveCount(0);
        await expect(id('gate-arena').locator('.gate-sign text')).toHaveText('Arena');
        if (width >= 1280) await expect(id('gate-journey').locator('.gate-sign text')).toHaveText(['Journey', 'Soon']);
      } else if (still) {
        await expect(button.locator('.wake-hint')).toHaveText('Wake the mushroom');
      }
      await shot(page, (still ? 'still-' : 'play-') + width);
    }
    await button.press('Enter');
    await expect(button).toHaveAccessibleName('The mushroom is awake!');
    await id('field-action').press('Enter');
    await expect(id('arena-road')).toBeVisible();
  });
}

test('[Req 15-Y/N] completed solo reaches Roots from recap without a second payout', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { call, id, button } = await start(page, request);
  const { activeGameRun } = await call('/api/bootstrap');
  for (let round = 1; round <= 9; round++) {
    await waitForPrepReady(page);
    await page.locator('.prep-ready-btn').tap();
    await expect(id('replay-rewards')).toBeVisible({ timeout: 30000 });
    const data = await call('/api/game-run/' + activeGameRun.id);
    await page.locator('.replay-result-button-full').tap();
    if (data.status === 'completed') break;
  }
  await expect(page.locator('.recap .secondary')).toBeVisible();
  const before = await call('/api/bootstrap');
  await page.locator('.recap .secondary').tap();
  await button.tap();
  await expect(button).toHaveAccessibleName('Гриб проснулся!');
  await expect(id('field-round')).toHaveCount(0);
  await shot(page, 'completed');
  const after = await call('/api/bootstrap');
  expect(after.wallet.balances).toEqual(before.wallet.balances);
  expect(after.activeGameRun).toBeNull();
  await id('field-action').tap();
  await expect(id('arena-road')).toBeVisible();
  await expect(id('field-action')).toHaveText('Войти на арену');
  await id('field-action').press('Enter');
  await waitForPrepReady(page);
  expect((await call('/api/bootstrap')).activeGameRun.id).not.toBe(activeGameRun.id);
});

test('[Req 15-Y/M] switching fighters on Home preserves the bloom, not the other run', async ({ page, request }) => {
  const { id, button } = await start(page, request);
  await id('workshop-menu').tap();
  await id('workshop-home').tap();
  await button.tap();
  await expect(button).toHaveAccessibleName('Гриб проснулся!');
  for (const hero of ['kirt', 'thalla']) {
    await id('field-squad').click();
    await id('squad-' + hero).click();
    await id('squad-confirm').click();
    await expect(button).toHaveAccessibleName('Гриб проснулся!');
    await expect(id('field-ring')).toHaveCount(0);
    await expect(id('field-round')).toHaveCount(hero === 'thalla' ? 1 : 0);
  }
});

test('[Req 15-Y/B2] pond taps stop on dry land after rotation and return safely', async ({ page, request }) => {
  const { id } = await start(page, request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await id('workshop-menu').tap();
  await id('workshop-home').tap();
  const stage = id('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy','false');
  for (const [width, height] of [[390,844],[1440,900]]) {
    await page.setViewportSize({ width, height });
    // Phaser updates its size before Vue has moved the dock and the camera
    // has reprojected the field. Take the next tap from the rendered view.
    await expect.poll(() => stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      const { x, y } = scene.view.project(scene.walk.foot);
      return [scene.scale.width, Math.round(x), Math.round(y)];
    })).toEqual(width === 390 ? [390, 98, 590] : [1440, 720, 528]);
    const steps = width === 390 ? [1170, 1330, 1430, 1570, 1280, 1140, 990, 896] : [1570, 896];
    for (const x of steps) {
      const target = x === 1570 ? 1450 : x;
      const touch = await stage.evaluate((el, x) => el.fieldGame.scene.scenes[0].view.project({ x, y: 760 }), x);
      expect(touch.x).toBeGreaterThan(0);
      expect(touch.x).toBeLessThan(width);
      await page.touchscreen.tap(touch.x,touch.y);
      await expect.poll(() => stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.foot.x)).toBeCloseTo(target,-1);
      await expect(id('arena-road')).toBeHidden();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  }
});
