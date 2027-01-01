import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true, reducedMotion: 'reduce' });

for (const [width, height, lang] of [[348,620,'en'], [375,667,'ru'], [1280,800,'en']]) {
  test(`[Req 9-A, 13-C, 14-E] first purchase to meadow, ${width} ${lang}`, async ({page, request}) => {
    await page.setViewportSize({width, height});
    await resetDevDb(request);
    const user = await createSession(request, {telegramId: 6105, tutorialEnabled: true});
    const call = (...args) => api(request, user.sessionKey, ...args);
    await call('/api/active-character', 'PUT', {mushroomId:'thalla'});
    await call('/api/settings', 'POST', {lang});
    const game = await call('/api/game-run/start', 'POST', {mode:'solo'});
    const artifactIds = ['spore_needle', 'trefoil_sack'];
    if (width !== 348) artifactIds.push('sporeblade');
    await call('/api/dev/game-run/'+game.id+'/force-shop', 'POST', {artifactIds});
    await page.addInitScript(key => localStorage.setItem('sessionKey',key), user.sessionKey);
    const id = name => page.getByTestId(name);
    const css = selector => page.locator(selector);
    async function shot(name, description, ...controls) {
      console.log(width, name);
      await expect(css('#entry-splash')).toHaveCount(0);
      await assertImagesLoaded(page);
      await page.evaluate(() => document.fonts.ready);
      await assertNoHorizontalOverflow(page);
      for (const control of controls) {
        await expect(control).toBeInViewport({ratio:0.99});
        expect(await control.evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }), String(control)).toBe(true);
      }
      await captureScreenshot(page, 'tmp/first-round-guide', width+'-'+name+'.png',
        {fullPage:false,preserveScroll:true,description});
    }
    await page.goto('/prep');
    await waitForPrepReady(page);
    const offer = css('[data-tutorial-anchor=shop-affordable-artifact]').first();
    const ready = css('.prep-ready-btn');
    await expect(css('#tutorial-title-buy_first_item')).toContainText(lang==='ru'?'Нажми':'Tap');
    await expect(css('.artifact-inventory-grid .cell')).toHaveCount(36);
    await shot('buy','First affordable offer and battle action',offer,ready);
    await offer.tap();
    await expect(css('#tutorial-title-place_artifact')).toBeVisible();
    await shot('place','Selected purchase and automatic placement',id('workshop-auto'),ready);
    await id('workshop-auto').tap();
    await expect(css('#tutorial-title-automatic_artifacts')).toBeVisible();
    const hintBody = css('#tutorial-body-automatic_artifacts');
    if (width === 348) {
      await expect(hintBody).toContainText('Tap Fight to see them in action');
    } else {
      await expect(hintBody).toHaveText(lang === 'ru' ? /купить ещё.*рюкзак.*«В бой»/ : /buy more.*backpack.*Fight/);
    }
    await shot('before-battle','Optional shopping advice and immediate battle action',hintBody,ready);
    const opening = page.waitForResponse(r => r.url().endsWith('/ready'));
    await ready.tap();
    const play = css('.arena-play');
    await play.tap();
    await expect(css('.arena-stage')).toHaveAttribute('data-paused','true');
    const hint = id('hint-battle');
    await expect(hint).toContainText(lang==='ru'?'Урон':'Damage');
    if ((await (await opening).json()).data.pendingReaction) {
      await expect(hint).toContainText(lang==='ru'?'три стрелки':'three arrows');
    }
    await shot('battle','Paused first fight with attack guidance and speed controls',hint.locator('button'),play,css('.replay-speed-btn').first());
    await hint.locator('button').tap();
    await expect(hint).toHaveCount(0);
    await css('.replay-speed-btn').last().tap();
    await expect(css('.arena-stage')).toHaveAttribute('data-paused','true');
    await play.tap();
    const reward = id('hint-rewards');
    await expect(reward).toContainText(lang==='ru'?'Мицелий':'Mycelium',{timeout:30000});
    const next = css('.replay-result-button-full');
    await expect(id('replay-rank')).toBeVisible();
    await shot('reward','Level progress and next workshop choice',reward.locator('button'),next);
    await reward.locator('button').tap();
    await page.keyboard.press('Escape');
    await id('restore-result').tap();
    await expect(reward).toHaveCount(0);
    await next.tap();
    await waitForPrepReady(page);
    await page.reload();
    await waitForPrepReady(page);
    await expect(css('#tutorial-title-buy_first_item')).toHaveCount(0);
    const refresh = css('[data-tutorial-anchor=shop-refresh]');
    await expect(css('#tutorial-title-refresh_shop')).toBeVisible();
    await shot('refresh','Next round refresh and workshop controls',refresh,id('hint-dismiss'),ready);
    const button = await refresh.boundingBox();
    const marker = await css('.guide-tail').boundingBox();
    if (width > 860) {
      expect(Math.abs(marker.y+marker.height/2-button.y-button.height/2)).toBeLessThan(2);
      expect(Math.abs(marker.x+marker.width-button.x)).toBeLessThan(16);
    } else {
      expect(Math.abs(marker.x+marker.width/2-button.x-button.width/2)).toBeLessThan(2);
    }
    await id('workshop-menu').tap();
    await id('workshop-abandon').tap();
    await css('.confirm-danger').tap();
    const meadow = lang==='ru'?'На поляну':'Back to meadow';
    const home = css('.recap .secondary');
    await expect(home).toHaveText(lang==='ru'?'Домой':'Home');
    await expect(css('.recap-stats')).toBeVisible();
    await css('.recap').evaluate(el => Promise.all(el.getAnimations({subtree:true})
      .filter(a => a.effect.getTiming().iterations === 1)
      .map(a => a.finished.catch(()=>{}))));
    await expect(id('run-earnings')).toBeVisible();
    await shot('recap','Run earnings and meadow action',home,css('.recap .primary'));
    await home.tap();
    await expect(id('field-action')).toBeVisible();
    await page.goto('/run-summary/'+game.id);
    await expect(id('run-summary')).toBeVisible();
    const exit = page.getByRole('button',{name:meadow,exact:true});
    await shot('summary','Recorded round and return to meadow',exit);
    await exit.tap();
    await expect(id('field-action')).toBeVisible();
    expect((await call('/api/bootstrap')).activeGameRun).toBeNull();
  });
}

test('Skipping the workshop tutorial survives reload and silences the first fight and reward', async ({page,request}) => {
  await resetDevDb(request);
  const user = await createSession(request, {telegramId: 6106, tutorialEnabled: true});
  await api(request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await api(request,user.sessionKey,'/api/game-run/start','POST',{mode:'solo'});
  await page.addInitScript(key => localStorage.setItem('sessionKey',key), user.sessionKey);
  await page.goto('/prep');
  await waitForPrepReady(page);
  const saved = page.waitForResponse(r => r.url().endsWith('/api/settings') &&
    r.request().postDataJSON()?.tutorial?.disabled);
  await page.locator('.hint-options').tap();
  await page.locator('.tutorial-popup-skip').tap();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await waitForPrepReady(page);
  await expect(page.getByTestId('tutorial-popup')).toHaveCount(0);
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.arena-play')).toBeVisible();
  await expect(page.getByTestId('hint-battle')).toHaveCount(0);
  await page.locator('.replay-speed-btn').last().tap();
  await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
  await expect(page.getByTestId('hint-rewards')).toHaveCount(0);
});
