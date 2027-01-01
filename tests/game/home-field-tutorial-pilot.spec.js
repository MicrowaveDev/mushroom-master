import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.TUTORIAL_CAPTURE_DIR || 'tmp/tutorial-frames';

async function reachable(locator) {
  const box = await locator.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height, hit: el.contains(document.elementFromPoint(x + width/2, y + height/2)) };
  });
  expect(box.hit, JSON.stringify(box)).toBe(true);
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
}

for (const [width, height, mode] of [[348,620,'auto'], [375,667,'manual'], [390,844,'restore'], [1440,900,'bag']]) {
  test.describe(mode, () => {
    test.use({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' });
    for (const lang of ['ru', 'en']) {
      test(`[Req 2-A/G, 4-E, 12-A, 13-B, 15-K] ${lang} B4 first purchase, ${mode}, return`, async ({page,request}) => {
        await resetDevDb(request);
        const {sessionKey} = await createSession(request, { telegramId: 10410, tutorialEnabled: true });
        const call = (...args) => api(request, sessionKey, ...args);
        await call('/api/active-character','PUT',{mushroomId:'thalla'});
        await call('/api/settings','POST',{lang});
        const run = await call('/api/game-run/start','POST',{mode:'solo'});
        await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{artifactIds:['spore_needle','trefoil_sack']});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(([key,locale]) => {
          localStorage.setItem('sessionKey',key);
          localStorage.setItem('mushroomPreferredLang',locale);
          const handlers = new Set();
          window.telegramBack = () => handlers.forEach(fn=>fn());
          window.Telegram = { WebApp:{ BackButton:{
            show(){}, hide(){}, onClick(fn){ handlers.add(fn); }, offClick(fn){ handlers.delete(fn); }
          } } };
          const observe = () => {
            window.peak = Math.max(window.peak || 0, document.querySelectorAll('dialog[open],.tutorial-popup').length);
          };
          new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributeFilter:['open']});
        },[sessionKey,lang]);
        await page.route('**/api/bootstrap', async route => {
          const response = await route.fetch();
          const json = await response.json();
          json.data.homeField.enabled = true;
          await route.fulfill({response,json});
        });
        const id = name => page.getByTestId(name);
        const tip = id('tutorial-popup');
        const step = name => page.locator('#tutorial-title-'+name);
        const shot = async name => {
          expect(new URL(page.url()).search).toBe('');
          await assertImagesLoaded(page);
          await assertNoHorizontalOverflow(page);
          await captureScreenshot(page, folder, [lang,mode,name].join('-')+'.png',
            {fullPage:false,preserveScroll:true,description:'B4 '+name});
        };
        await page.goto('/prep',{waitUntil:'networkidle'});
        await waitForPrepReady(page);
        await expect(step('buy_first_item')).toBeVisible();
        const menu = id('workshop-menu');
        const ready = page.locator('.prep-ready-btn');
        await reachable(ready);
        await shot('buy');
        if (mode === 'auto') {
          await page.evaluate(() => {
            document.documentElement.style.fontSize = '125%';
            document.documentElement.style.setProperty('--tg-content-safe-area-inset-top', '24px');
            document.documentElement.style.setProperty('--tg-safe-area-inset-bottom', '12px');
          });
          // Enlarging the type must keep offers directly usable below the guide.
          await shot('scroll');
          const offer = page.locator('.shop-item').first();
          await expect(id('tutorial-scroll')).toHaveCount(0);
          await offer.focus();
          await expect(offer).toBeFocused();
          await reachable(offer);
          await shot('offer');
        }
        if (mode === 'restore') {
          await menu.press('Enter');
          await expect(tip).toHaveCount(0);
          await expect(page.locator('.workshop-menu header button')).toBeFocused();
          await page.goBack();
          await expect(menu).toBeFocused();
          await menu.tap();
          let release;
          const gate = new Promise(resolve => { release = resolve; });
          await page.route('**/api/friends/challenges', async route => {
            await gate;
            await route.fulfill({status:503,json:{success:false}});
          },{times:1});
          await id('workshop-friends').tap();
          await expect(page.locator('.grove[aria-busy=true]')).toBeVisible();
          await expect(tip).toHaveCount(0);
          await shot('loading');
          release();
          await expect(page.locator('.grove [role=alert]')).toBeVisible();
          await shot('error');
          await page.locator('.grove [role=alert] + button').tap();
          await expect(page.locator('.friends-code-value')).toBeVisible();
          await expect(page.getByRole('dialog')).toHaveCount(1);
          await shot('friends');
          await page.evaluate(()=>window.telegramBack());
          await expect(menu).toBeFocused();
          await expect(step('buy_first_item')).toBeVisible();
          expect(await page.evaluate(()=>window.peak)).toBe(1);
        }
        const bag = mode === 'bag';
        if (bag) {
          await page.locator('.hint-options').press('Enter');
          await page.locator('.tutorial-popup-close').press('Enter');
        }
        await page.locator('.shop-item[data-artifact-id='+(bag?'trefoil_sack':'spore_needle')+']').tap();
        const place = step(bag?'place_bag':'place_artifact');
        await expect(place).toBeVisible();
        const item = page.locator('.container-item');
        await expect(item).toHaveAttribute('aria-pressed','true');
        const auto = id('workshop-auto');
        await expect(auto).toBeFocused();
        await expect(tip).toContainText(bag ? /за пределами|outside/ : /свободную клетку|free cell/);
        await expect(tip).not.toContainText(/Выбери предмет|Select it|Выбери её/i);
        await shot('chosen');
        await reachable(ready);
        await reachable(auto);
        if (mode === 'auto') {
          const cue = id('tutorial-scroll');
          const top = await page.locator('.prep-topbar').boundingBox();
          const board = await id('unified-grid').boundingBox();
          if (board.y < top.y + top.height) {
            await expect(cue).toHaveText('↑');
            await reachable(cue);
            await cue.press('Enter');
          } else {
            await expect(cue).toHaveCount(0);
            await page.locator('.artifact-inventory-grid button.artifact-grid-cell--preview-valid').first().focus();
          }
          await expect(page.locator('.artifact-inventory-grid button:focus')).toHaveCount(1);
          const cells = page.locator('.artifact-inventory-grid .cell');
          await expect(cells).toHaveCount(36);
          const grid = await id('unified-grid').boundingBox();
          expect(grid.y).toBeGreaterThanOrEqual((await page.locator('.prep-topbar').boundingBox()).y +
            (await page.locator('.prep-topbar').boundingBox()).height);
          expect(grid.y + grid.height).toBeLessThanOrEqual((await page.locator('.workshop-actions').boundingBox()).y);
          await shot('cells');
          await auto.evaluate(el => el.scrollIntoView({block:'center'}));
          await reachable(auto);
        }
        if (mode === 'restore') {
          await item.tap();
          await expect(tip).toHaveCount(0);
          await expect(id('backpack-context-menu')).toBeVisible();
          await shot('item');
          await page.keyboard.press('Escape');
          await expect(place).toBeVisible();
          expect((await call('/api/bootstrap')).settings.tutorial.seenStepIds).not.toContain('place_artifact');
          await expect(item).toBeFocused();
          await shot('escape');
          let confirmLoading;
          const loading = new Promise(resolve => { confirmLoading=resolve; });
          let resume;
          const gate = new Promise(resolve => { resume=resolve; });
          await page.route('**/api/bootstrap', async route => { confirmLoading(); await gate; await route.fallback(); },{times:1});
          await page.reload({waitUntil:'domcontentloaded'});
          await loading;
          await expect(tip).toHaveCount(0);
          resume();
          await expect(place).toBeVisible();
          await expect(tip).toContainText(/запасе|Stock/);
          await expect(tip).not.toContainText(/Авто|Auto place/);
          await expect(page.locator('#entry-splash')).toHaveCount(0);
          await shot('restored');
          await item.tap();
          await id('backpack-move').press('Enter');
          await expect(tip).toContainText(/свободную клетку|free cell/);
          await page.locator('.artifact-inventory-grid [data-cell-x="2"][data-cell-y="0"]').tap();
        } else if (mode === 'manual') {
          await page.locator('.artifact-inventory-grid [data-cell-x="2"][data-cell-y="0"]').press('Enter');
        } else {
          await auto.tap();
        }
        await expect(item).toHaveCount(0);
        if (bag) {
          await expect(place).toHaveCount(0);
          await shot('expanded');
        } else {
          await expect(step('automatic_artifacts')).toBeVisible();
          await shot('placed');
          if (mode === 'auto') {
            const hud = await page.locator('.prep-topbar').boundingBox();
            const grid = await page.locator('.artifact-inventory-grid').boundingBox();
            expect(grid.y).toBeGreaterThanOrEqual(hud.y + hud.height);
            expect(await page.evaluate(() => scrollY)).toBe(0);
          }
        }
        if (mode === 'auto' || mode === 'restore') {
          const saved = page.waitForResponse(r=>r.url().endsWith('/api/settings') && r.request().postDataJSON()?.tutorial?.disabled);
          await page.locator('.hint-options').tap();
          await page.locator('.tutorial-popup-skip').tap();
          expect((await saved).ok()).toBe(true);
          await page.reload({waitUntil:'networkidle'});
          await waitForPrepReady(page);
          await expect(tip).toHaveCount(0);
          const data = await call('/api/bootstrap');
          expect(data.settings.tutorial.disabled).toBe(true);
          expect(data.activeGameRun.id).toBe(run.id);
          await reachable(ready);
        }
        if (mode === 'manual') {
          await expect(tip).toBeVisible();
          await reachable(ready);
          const time = Date.now();
          await page.clock.install({time:new Date(time-60000)});
          await page.clock.pauseAt(new Date(time));
          await ready.tap();
          const line = page.locator('button.arena-event,button.arena-play');
          await line.press('Space');
          await expect(tip).toHaveCount(0);
          await expect(line).toHaveAccessibleName(/^(Продолжить|Resume)/);
          await page.clock.runFor(1000);
          await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','0');
          await reachable(line);
          await shot('paused');
          await line.tap();
          await page.clock.runFor(500);
          await expect(page.locator('.arena-stage')).not.toHaveAttribute('data-replay-index','0');
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

for (const [hero, width, height, lang] of [
  ['morra',320,568,'ru'], ['axilin',320,568,'en'], ['kirt',348,620,'ru'], ['dalamar',320,568,'ru'],
  ['thalla',390,844,'en'], ['lomie',861,768,'ru'], ['dalamar',1280,800,'en']
]) {
  test('[Req 2-G, 4-E] workshop guide follows ' + hero + ' ' + width, async ({page,request}) => {
    await page.setViewportSize({width,height});
    await resetDevDb(request);
    const {sessionKey} = await createSession(request, {telegramId:10411,tutorialEnabled:true});
    const call = (...args) => api(request,sessionKey,...args);
    await call('/api/active-character','PUT',{mushroomId:hero});
    await call('/api/settings','POST',{lang,reducedMotion:true});
    const run = await call('/api/game-run/start','POST',{mode:'solo'});
    await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{
      artifactIds:['spore_needle','mirrorfloor_shard','sporeblade','glimmer_cap','trophy_helm_plate']
    });
    const data = await call('/api/bootstrap');
    const name = data.mushrooms.find(row=>row.id===hero).name[lang];
    await page.addInitScript(([key,locale])=>{
      localStorage.setItem('sessionKey',key);
      localStorage.setItem('mushroomPreferredLang',locale);
    },[sessionKey,lang]);
    await page.goto('/prep',{waitUntil:'networkidle'});
    await waitForPrepReady(page);
    const tip = page.getByTestId('tutorial-popup');
    const grid = page.locator('.artifact-inventory-grid');
    const before = await grid.boundingBox();
    const shot = async step => {
      await expect(page.locator('#tutorial-title-'+step)).toBeVisible();
      await expect(tip.locator('.guide-heading')).toContainText(name);
      await expect(tip.locator('.guide-hero')).toHaveAttribute('src',new RegExp(hero+'[-.]'));
      await expect(tip.locator('.tutorial-popup')).toHaveCSS('animation-name','none');
      expect(await tip.evaluate(el=>el.getAnimations().length)).toBe(0);
      await reachable(tip.locator('.hint-options'));
      await reachable(tip.getByTestId('hint-dismiss'));
      await reachable(tip.locator('.tutorial-popup-actions button').last());
      await reachable(page.locator('.prep-ready-btn'));
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      expect(await grid.boundingBox()).toEqual(before);
      const box = await tip.boundingBox();
      const actions = await page.locator('.workshop-actions').boundingBox();
      const beside = await tip.evaluate(el=>el.hasAttribute('data-beside'));
      if (!beside) expect(box.y + box.height).toBeLessThanOrEqual(actions.y);
      if (step === 'buy_first_item') {
        const target = page.locator('[data-guide-target]');
        await expect(target).toHaveCSS('animation-name','none');
        const card = await target.boundingBox();
        if (width <= 860) expect(box.y+box.height).toBeLessThan((await page.locator('.artifact-shop-header').boundingBox()).y);
        else expect(box.x+box.width).toBeLessThan(card.x);
      } else if (step === 'automatic_artifacts') {
        const placed = await grid.locator('[data-artifact-row-id]').last().boundingBox();
        expect(box.y+box.height).toBeLessThanOrEqual(before.y+before.height);
        expect(box.y).toBeGreaterThanOrEqual(placed.y+placed.height);
      } else if (width <= 860) {
        const stats = await page.locator('.artifact-inventory-footer').boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(stats.y+stats.height);
      } else {
        const stats = await page.locator('.artifact-inventory-footer').boundingBox();
        for (const selector of ['.tutorial-popup', '.guide-hero']) {
          const part = await tip.locator(selector).boundingBox();
          expect(part.x >= before.x + before.width || part.y >= stats.y + stats.height).toBe(true);
        }
        const tail = await tip.locator('.guide-tail').boundingBox();
        const auto = await page.getByTestId('workshop-auto').boundingBox();
        if (beside) {
          expect(tail.y + tail.height / 2).toBeCloseTo(auto.y + auto.height / 2, 0);
          expect(tail.x).toBeGreaterThan(auto.x + auto.width);
          expect(box.x + box.width).toBeLessThan((await page.getByTestId('prep-book').boundingBox()).x);
        } else {
          expect(tail.x + tail.width / 2).toBeCloseTo(auto.x + auto.width / 2, 0);
          expect(tail.y + tail.height).toBeLessThan(auto.y);
        }
      }
      await captureScreenshot(page,folder,hero+'-'+width+'-'+step+'.png',{fullPage:false,preserveScroll:true,description:hero+' '+step});
    };
    await shot('buy_first_item');
    const title = tip.locator('.tutorial-popup-title');
    await title.click();
    await expect(page.getByTestId('backpack-context-menu')).toHaveCount(0);
    await expect(title).toBeVisible();
    await page.locator('.shop-item').first().click();
    await shot('place_artifact');
    if (hero === 'dalamar' && width > 860) {
      const row = await page.locator('.container-item').first().boundingBox();
      await page.mouse.move(row.x+row.width/2,row.y+row.height/2);
      await page.mouse.down();
      await page.mouse.move(row.x-40,row.y+60,{steps:5});
      await expect(page.getByTestId('backpack-sell-drop-zone')).toBeVisible();
      await expect(tip).toHaveCount(0);
      expect(await grid.boundingBox()).toEqual(before);
      await page.mouse.move(2,2);
      await page.mouse.up();
      await expect(tip).toBeVisible();
      expect(await grid.boundingBox()).toEqual(before);
      await page.locator('.container-item').click();
      await page.getByTestId('backpack-auto-place').click();
    } else {
      await page.getByTestId('workshop-auto').click();
    }
    await shot('automatic_artifacts');
    await tip.getByTestId('hint-dismiss').click();
    await expect(tip).toBeHidden();
    expect(await grid.boundingBox()).toEqual(before);
  });
}
