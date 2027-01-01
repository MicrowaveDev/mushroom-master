import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const frames = process.env.WORKSHOP_OUTPUT || path.join(repoRoot, '.agent/tasks/home-field-h9/raw/frames');
const shot = async (page, name) => {
  await page.waitForTimeout(240);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, frames, name + '.png', { fullPage:false, preserveScroll:true, description:'H9 ' + name });
};

test.use({ hasTouch:true, viewport:{ width:390, height:844 } });
test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
});

async function setup(page, request, offers, { tutorialEnabled = false, beforeStart, mushroomId = 'thalla' } = {}) {
  await resetDevDb(request);
  page.setDefaultTimeout(6500);
  const user = await createSession(request, { telegramId: 9101, username:'smith', tutorialEnabled });
  const call = (url, method, data) => api(request, user.sessionKey, url, method, data);
  await call('/api/active-character','PUT',{ mushroomId });
  await page.addInitScript(key => localStorage.setItem('sessionKey',key),user.sessionKey);
  await beforeStart?.(call);
  const run = await call('/api/game-run/start','POST',{mode:'solo'});
  const force = artifactIds => call('/api/dev/game-run/'+run.id+'/force-shop','POST',{artifactIds});
  await force(offers);
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
  const open = async () => {
    await page.goto('/prep',{waitUntil:'networkidle'});
    await waitForPrepReady(page);
    await expect(page.locator('.recipe-trigger')).toBeEnabled();
  };
  const current = async () => (await call('/api/bootstrap')).activeGameRun;
  return {call, force, open, current, route:'/api/game-run/'+run.id};
}

async function reachable(page, selector) {
  const r = await page.locator(selector).evaluate(el => {
    const {x,y,width,height} = el.getBoundingClientRect();
    return {x,y,width,height,hit:el.contains(document.elementFromPoint(x+width/2,y+height/2))};
  });
  expect(r.hit, selector + JSON.stringify(r)).toBe(true);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.y+r.height).toBeLessThanOrEqual(page.viewportSize().height);
  expect(Math.min(r.height,r.width)).toBeGreaterThanOrEqual(44);
}

test('[Req 1-G, 8-A] H9 pending invitation during solo workshop can only be declined', async ({page,request}) => {
  const inbox = '/api/friends/challenges';
  const offers = ['spore_needle','trefoil_sack','root_shell'];
  let invitation;
  const {open,current,call} = await setup(page,request,offers,{
    // A player can start solo after receiving an invite, but cannot be invited mid-run.
    async beforeStart(call) {
      const sender = await createSession(request,{ telegramId:9102, username:'cedar', name:'Cedar' });
      const send = (url, method, data) => api(request,sender.sessionKey,url,method,data);
      await send('/api/active-character','PUT',{ mushroomId:'thalla' });
      const {player} = await call('/api/bootstrap');
      await send('/api/friends/add-by-code','POST',{ friendCode:player.friendCode });
      invitation = await send(inbox,'POST',{ friendPlayerId:player.id });
    }
  });
  await open();
  const run = await current();
  const workshopUrl = page.url();
  const menu = page.getByTestId('workshop-menu');
  const shop = () => page.locator('.shop-item').evaluateAll(nodes => nodes.map(el => el.dataset.artifactId));
  expect(await shop()).toEqual(offers);
  expect(await call(inbox)).toMatchObject({
    active:true, invitations:[{ id:invitation.id, incoming:true, busy:false }]
  });
  const posts = [];
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (req.method() === 'POST' && (path.startsWith(inbox) || path === '/api/game-run/challenge')) posts.push(path);
  });
  for (const name of ['friends','notifications']) {
    await menu.tap();
    await page.getByTestId('workshop-'+name).tap();
    const panel = page.locator('[data-page='+name+']:visible');
    await expect(panel.locator('.grove-invite')).toContainText('Cedar');
    await expect(panel).toContainText(/закончить текущую игру|finish their current game/);
    await expect(panel.locator('[data-accept]')).toBeDisabled();
    const decline = panel.locator('[data-decline]');
    await expect(decline).toBeEnabled();
    if (name === 'friends') {
      await expect(panel.locator('.friend-roster-entry')).toBeEnabled();
      await expect(panel.locator('[data-send]')).toHaveCount(0);
    } else {
      await decline.tap();
      await expect(panel.locator('.grove-invite')).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(page).toHaveURL(workshopUrl);
    expect(await shop()).toEqual(offers);
  }
  // With the invitation gone, only the active solo run prevents a new send.
  await menu.tap();
  await page.getByTestId('workshop-friends').tap();
  await expect(page.locator('.friend-roster-entry')).toBeEnabled();
  await expect(page.locator('[data-send]')).toHaveCount(0);
  await expect(page.locator('.grove-invite')).toHaveCount(0);
  await page.goBack();
  await expect(menu).toBeFocused();
  await expect(page).toHaveURL(workshopUrl);
  expect(await shop()).toEqual(offers);
  expect(await current()).toMatchObject({ id:run.id, mode:'solo', status:'active', shopOffer:offers });
  expect((await call(inbox+'/'+invitation.id)).status).toBe('declined');
  expect(posts).toEqual([inbox+'/'+invitation.id+'/decline']);
});

test('[Req 2-F, 4-D/G, 15-K] H9 safe areas, focus, folded book, abandon and offer details', async ({page,request}) => {
  const {open, current} = await setup(page,request,['mycelium_vine','trefoil_sack','birchbark_hook','root_shell','burning_cap']);
  await open();
  await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px; }'});
  for (const [width,height] of [[348,620],[375,667],[390,844],[1440,900],[1280,800]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('.app-header:visible,canvas')).toHaveCount(0);
    await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
    await expect(page.locator('.shop-item-price')).toHaveCount(5);
    // Let dynamic viewport units settle, then compare both rectangles in the same frame.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const [nav,board] = await page.evaluate(() =>
      ['.game-prep-navigation','[data-testid="unified-grid"]'].map(selector =>
        document.querySelector(selector).getBoundingClientRect().toJSON()));
    if (width <= 860) {
      const [round,wins,coins,lives] = await page.evaluate(() =>
        ['.run-round-heading','.run-hud-progress','.run-hud-coins','[data-tutorial-anchor=run-lives]']
          .map(selector => document.querySelector(selector).getBoundingClientRect().toJSON()));
      expect(round.right).toBeLessThanOrEqual(wins.left);
      expect(wins.right).toBeLessThanOrEqual(lives.left);
      expect(coins.bottom).toBeLessThanOrEqual(lives.top);
      expect(lives.right).toBeLessThanOrEqual(nav.left);
      expect(nav.height).toBeGreaterThanOrEqual(60);
      await expect(page.locator('.life-hearts svg')).toHaveCount(5);
    }
    expect(nav.y).toBeGreaterThanOrEqual(30);
    expect(nav.y+nav.height).toBeLessThan(board.y);
    await expect(page.locator('.prep-ready-btn')).toContainText(/В бой|Fight/);
    await expect(page.locator('.run-round-heading')).toHaveText(/(Раунд|Round)\s1/);
    const ready = await page.locator('.prep-ready-btn').boundingBox();
    expect(ready.y + ready.height).toBeLessThanOrEqual(height-18);
    for (const s of ['.prep-ready-btn','.recipe-trigger','.workshop-menu-trigger','.offer-toggle','[data-tutorial-anchor=shop-refresh]']) await reachable(page,s);
    expect(await page.locator('.workshop').evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
    for (const price of await page.locator('.shop-item-price').all()) {
      expect(await price.evaluate(el=>{
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })).toBe(true);
    }
    await expect(page.locator('.workshop-bonuses button').first())
      .toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    const priceRows = await page.locator('.shop-item-price').evaluateAll(prices =>
      prices.map(price => Math.round(price.getBoundingClientRect().top)));
    expect(new Set(priceRows).size).toBe(2);
    await shot(page,'insets-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  const menu = page.getByTestId('workshop-menu');
  await menu.press('Enter');
  const icons = page.locator('.workshop-menu > button');
  await icons.first().focus();
  await page.keyboard.press('Tab');
  await expect(icons.nth(1)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(icons.nth(2)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('workshop-home')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(icons.last()).toBeFocused();
  await expect(page.locator('.workshop-menu')).toHaveCSS('background-color','rgb(18, 39, 42)');
  await expect(page.getByTestId('workshop-abandon')).toContainText(/со штрафом|with a penalty/);
  await reachable(page,'[data-testid=workshop-abandon]');
  await shot(page,'focus');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.getByTestId('prep-book').tap();
  await page.getByTestId('book-portal_cut_sickle').tap();
  await page.getByTestId('book-collapse').tap();
  await expect(page.getByTestId('prep-book')).toBeFocused();
  for (const name of ['settings','notifications','friends','abandon']) {
    await menu.click();
    await page.getByTestId('workshop-'+name).click();
    await expect(page.locator('.workshop-menu')).toHaveCount(0);
    await expect(page.locator('[data-page='+name+']:visible')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    if (name === 'abandon') {
      await expect(page.locator('.prep-book[open]')).toHaveCSS('background-color','rgb(18, 39, 42)');
      await expect(page.locator('.prep-book [data-page=abandon]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(page.locator('.prep-book [data-page=abandon]')).toHaveCSS('color','rgb(255, 246, 218)');
      await expect(page.locator('.confirm-penalty')).toHaveCSS('color','rgb(255, 172, 152)');
      await expect(page.locator('.confirm-rank-impact strong')).toHaveCount(2);
      for (const selector of ['.confirm-actions .ghost','.confirm-danger']) await reachable(page,selector);
      const close = page.locator('dialog[open] > header button');
      for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await expect(close).toHaveCSS('outline', 'rgb(255, 241, 166) solid 2px');
    }
    if (await page.locator('.confirm-penalty').isVisible()) await shot(page,'penalty');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  }
  await page.getByTestId('prep-book').tap();
  await expect(page.locator('[data-testid=book-ingredients]:visible')).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByTestId('prep-book')).toBeFocused();
  const checkOfferNames = async () => {
    await expect(page.locator('[data-backpack-shop-id=root_shell]')).toHaveAccessibleName(/Корневой Панцирь.*\+5.*-1/);
    await expect(page.locator('[data-backpack-shop-id=trefoil_sack]')).toHaveAccessibleName(/Трилистник.*4 ячейки/);
  };
  await checkOfferNames();
  const view = page.locator('.artifact-shop-header .offer-toggle');
  await expect(view).toHaveAccessibleName('Список с описаниями');
  await view.press('Enter');
  await expect(view).toHaveAccessibleName('Сетка товаров');
  await view.press('Space');
  await expect(view).toHaveAttribute('aria-expanded', 'false');
  await view.click();
  await checkOfferNames();
  await expect(page.locator('.shop-item-name:visible')).toHaveCount(5);
  await page.locator('.shop-item').first().scrollIntoViewIfNeeded();
  expect(await view.evaluate(el => getComputedStyle(el, '::after').display)).toBe('none');
  await shot(page,'offers');
  const last = page.locator('.shop-item').last();
  await last.evaluate(el=>el.scrollIntoView({block:'center'}));
  await reachable(page,'.shop-item:last-child');
  const rect = await last.boundingBox();
  expect(rect.y+rect.height).toBeLessThanOrEqual((await page.locator('.workshop-actions').boundingBox()).y);
  await reachable(page,'.offer-toggle');
  await reachable(page,'[data-tutorial-anchor=shop-refresh]');
  expect(await page.locator('.shop-item-description,.shop-item-name').evaluateAll(nodes =>
    nodes.every(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
  )).toBe(true);
  const heading = await page.locator('.artifact-shop-header').boundingBox();
  const firstTitle = await page.locator('.shop-item-header').first().boundingBox();
  expect(firstTitle.y).toBeGreaterThanOrEqual(heading.y + heading.height);
  await shot(page,'offers-last');
  await page.locator('.artifact-shop-header').evaluate(el=>el.scrollIntoView({block:'center'}));
  const coins = (await current()).player.coins;
  const refresh = page.locator('[data-tutorial-anchor=shop-refresh]');
  await page.route('**/refresh-shop',route=>route.abort(),{times:1});
  await refresh.click();
  await expect(page.getByTestId('error-notification')).toBeVisible();
  expect((await current()).player.coins).toBe(coins);
  await refresh.click();
  await expect.poll(async ()=>(await current()).player.coins).toBe(coins-1);
  await expect(page.locator('.shop-item')).toHaveCount(5);
});

for (const touch of [false,true]) {
  test('[Req 2-H, 4-AA] H9 rejected and accepted shop drag, rotation, reload '+(touch?'touch':'pointer'), async ({page,request})=>{
    if (!touch) await page.setViewportSize({width:1440,height:900});
    const {open,current} = await setup(page,request,['moss_pouch','root_shell']);
    await open();
    const initial = await current();
    const cdp = touch && await page.context().newCDPSession(page);
    const drag = async (x,y,valid) => {
      const start = await page.locator('[data-backpack-shop-id=moss_pouch] .shop-item-visual').boundingBox();
      const target = await page.locator('[data-cell-x="'+x+'"][data-cell-y="'+y+'"]').first().boundingBox();
      const from = {x:start.x+5,y:start.y+5}, to = {x:target.x+target.width/2,y:target.y+target.height/2};
      const send = (type,point) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
      if(touch) {
        await send('touchStart',from);
        await send('touchMove',to);
      } else {
        await page.mouse.move(from.x,from.y);
        await page.mouse.down();
        const pressed = page.locator('[data-backpack-shop-id=moss_pouch]:active');
        await expect(pressed).toHaveCSS('outline-width','2px');
        if (!valid) await shot(page,'pressed-item');
        await page.mouse.move(to.x,to.y,{steps:8});
      }
      await expect(page.getByTestId('backpack-drag-visual')).toBeVisible();
      await expect(page.getByTestId('backpack-purchase-cost')).toBeVisible();
      const feedback = page.locator('.workshop .backpack-interaction-reason');
      if (valid) await expect(feedback).toBeHidden();
      else {
        await expect(feedback).toBeVisible();
        const box = await feedback.boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(target.y);
      }
      await shot(page,(touch?'touch':'pointer')+'-'+(valid?'valid':'invalid'));
      if(touch) await send('touchEnd');
      else await page.mouse.up();
      await expect(page.getByTestId('backpack-drag-visual')).toHaveCount(0);
    };
    await drag(1,1,false);
    expect((await current()).player.coins).toBe(initial.player.coins);
    await drag(3,3,true);
    const bag = async ()=>(await current()).loadoutItems.find(i=>i.artifactId==='moss_pouch');
    await expect.poll(bag).toMatchObject({active:true,x:3,y:3});
    expect((await current()).player.coins).toBeLessThan(initial.player.coins);
    await page.getByTestId('unified-grid').locator('[data-cell-x="3"][data-cell-y="3"]').click();
    await page.getByTestId('backpack-rotate').click();
    await expect.poll(bag).toMatchObject({rotated:1});
    await page.reload({waitUntil:'networkidle'});
    await waitForPrepReady(page);
    await expect(page.locator('.workshop .artifact-grid-cell--bag')).toHaveCount(2);
    expect(await bag()).toMatchObject({rotated:1});
    await shot(page,(touch?'touch':'pointer')+'-rotated');
  });
}

test('[Req 2-G, 4-E] H9 tutorial buy, placement, skip and mask gaps', async ({page,request})=>{
  const {open} = await setup(page,request,['spore_needle','trefoil_sack'],{ tutorialEnabled:true });
  await open();
  const popup = page.getByTestId('tutorial-popup');
  await expect(popup).toContainText(/нажми на товар, чтобы купить|tap an item to buy it/i);
  await expect(popup).toContainText(/в запасе|goes to Stock/i);
  const menu = page.getByTestId('workshop-menu');
  const writes = [];
  const record = req => {
    if (req.method() !== 'GET' && req.url().includes('/api/')) writes.push(req.method()+' '+new URL(req.url()).pathname);
  };
  page.on('request',record);
  await menu.tap();
  await expect(page.locator('.workshop-menu header button')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(popup).toContainText(/нажми на товар, чтобы купить|tap an item to buy it/i);
  await shot(page,'tutorial-return');
  await expect(page.locator('.workshop-bonuses')).toBeHidden();
  page.off('request',record);
  expect(writes).toEqual([]);
  await page.getByTestId('prep-book').tap();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('prep-book')).toBeFocused();
  await expect(popup).toContainText(/нажми на товар, чтобы купить|tap an item to buy it/i);
  await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').tap();
  await expect(popup).toContainText(/размести предмет|place your item/i);
  await reachable(page,'[data-testid=hint-got-it]');
  await shot(page,'tutorial');
  await page.locator('.workshop-bonus button').first().tap();
  await expect(page.locator('.workshop-bonus [role=tooltip]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.workshop-bonus [role=tooltip]')).toBeHidden();
  await expect(popup).toContainText(/размести предмет|place your item/i);
  await expect(page.locator('.container-item')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByTestId('workshop-auto')).toBeVisible();
  await page.locator('.container-item').tap();
  await expect(page.locator('.backpack-interaction-menu')).toHaveCSS('background-color','rgb(18, 39, 42)');
  await expect(page.locator('.container-item .artifact-figure-cell').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await reachable(page,'[data-testid=backpack-auto-place]');
  await shot(page,'selection');
  await page.getByTestId('backpack-auto-place').tap();
  await expect(popup).toContainText(/предметы сражаются сами|items fight automatically/i);
  await page.locator('.hint-options').tap();
  await page.locator('.tutorial-popup-skip').tap();
  await expect(popup).toBeHidden();
  await page.locator('.shop-item[data-artifact-id=trefoil_sack]').tap();
  await page.locator('.container-item').tap();
  await page.getByTestId('backpack-auto-place').tap();
  await expect(page.locator('.artifact-grid-cell--bag-disabled:visible')).toHaveCount(2);
  await expect(page.locator('.prep-ready-btn')).toBeEnabled();
  await expect(page.locator('.artifact-grid-bag-watermark').first()).toBeVisible();
  await expect(page.locator('.artifact-grid-cell--bag').first()).toHaveCSS('background-color','rgba(57, 86, 96, 0.34)');
  await shot(page,'mask');
});

test('[Req 4-E/F] H9 overflow in Storage preserves every instance and Ready', async ({page,request})=>{
  await page.setViewportSize({width:375,height:667});
  const {open,force,call,route} = await setup(page,request,['spore_needle']);
  for(let i=0;i<5;i++) {
    await force(['spore_needle']);
    await call(route+'/buy','POST',{artifactId:'spore_needle'});
  }
  await open();
  const cards = page.locator('.container-item');
  const divider = await page.locator('.prep-loadout-column').evaluate(el => {
    const grid = el.querySelector('.artifact-inventory-grid').getBoundingClientRect();
    const slot = el.querySelector('.container-item').getBoundingClientRect();
    const line = el.querySelector('.storage-divider').getBoundingClientRect();
    return { x: line.x, middle: (grid.right + slot.left) / 2, height: line.height };
  });
  expect(Math.abs(divider.x - divider.middle)).toBeLessThan(3);
  expect(divider.height).toBeGreaterThan(200);
  await expect(cards).toHaveCount(5);
  await expect(cards.nth(3)).toBeInViewport({ratio:1});
  await expect(cards.last()).not.toBeInViewport();
  const prev = await page.getByTestId('storage-prev').boundingBox();
  const next = await page.getByTestId('storage-next').boundingBox();
  expect(prev.y).toBe(next.y);
  const fourth = await cards.nth(3).boundingBox();
  expect(prev.y).toBeGreaterThanOrEqual(fourth.y + fourth.height);
  await reachable(page,'.prep-ready-btn');
  await expect(page.locator('.offer-toggle')).toHaveCount(0);
  await expect(page.locator('.empty-offers')).toBeVisible();
  await expect(page.getByTestId('storage-prev')).toBeDisabled();
  await page.getByTestId('storage-next').tap();
  await expect(page.getByTestId('storage-next')).toBeDisabled();
  await expect(cards.last()).toBeInViewport({ratio:1});
  await shot(page,'storage-end');
  await page.getByTestId('storage-prev').tap();
  await expect(page.getByTestId('storage-prev')).toBeDisabled();
  await expect(cards.first()).toBeInViewport({ratio:1});
  await page.setViewportSize({width:430,height:932});
  await expect(page.getByTestId('storage-next')).toBeHidden();
  await expect(cards.last()).toBeInViewport({ratio:1});
  await page.setViewportSize({width:375,height:667});
  await page.getByTestId('storage-next').tap();
  await expect(cards.last()).toBeInViewport({ratio:1});
  const id = await cards.last().getAttribute('data-backpack-row-id');
  await cards.last().tap();
  await expect(page.getByTestId('backpack-auto-place')).toBeVisible();
  await page.getByTestId('backpack-auto-place').tap();
  await expect(page.locator('.artifact-inventory-grid [data-backpack-row-id="'+id+'"]').first()).toBeVisible();
  await expect(page.getByTestId('storage-prev')).toBeHidden();
  await expect(cards.first()).toBeInViewport({ratio:1});
  await reachable(page,'.prep-ready-btn');
});

test('[Req 11-E] H9 adjacent ingredients fuse before the next workshop', async ({page,request})=>{
  const {open,call,route} = await setup(page,request,['sporeblade','mirrorloop_knot']);
  const items = [];
  for (const artifactId of ['sporeblade','mirrorloop_knot']) {
    const {id} = await call(route+'/buy','POST',{artifactId});
    items.push({id,artifactId,x:2,y:items.length,width:1,height:1});
  }
  await call('/api/artifact-loadout','PUT',{items});
  await open();
  await expect(page.locator('.artifact-piece-wrap--fusion-pending')).toHaveCount(2);
  await expect(page.locator('.recipe-trigger.fusion-available')).toBeVisible();
  await shot(page,'fusion-pending');
  await page.locator('.prep-ready-btn').tap();
  await page.locator('.replay-result-button-full').click({timeout:30000});
  await waitForPrepReady(page);
  await expect(page.locator('.workshop .fusion-reveal')).toBeVisible();
  await expect(page.locator('.fusion-reveal-result')).toHaveCSS('opacity','1');
  await shot(page,'fusion');
  await expect(page.locator('.fusion-reveal')).toBeHidden();
  await expect(page.locator('.container-item[data-artifact-id=portal_cut_sickle]')).toBeVisible();
});

test('[Req 8-A/D, 12-A] H9 isolated challenge reload and opponent ready', async ({page,request})=>{
  await resetDevDb(request);
  const a = await createSession(request,{telegramId:911,username:'challenger'});
  const b = await createSession(request,{telegramId:912,username:'invitee'});
  for(const [self,other,mushroomId] of [[a,b,'thalla'],[b,a,'kirt']]) {
    await api(request,self.sessionKey,'/api/active-character','PUT',{mushroomId});
    const {player} = await api(request,other.sessionKey,'/api/bootstrap');
    await api(request,self.sessionKey,'/api/friends/add-by-code','POST',{friendCode:player.friendCode});
  }
  const invite = await api(request,a.sessionKey,'/api/game-run/challenge','POST',{friendPlayerId:b.player.id});
  const run = await api(request,b.sessionKey,'/api/friends/challenges/'+invite.id+'/accept','POST',{});
  await page.addInitScript(key=>localStorage.setItem('sessionKey',key),a.sessionKey);
  const events = '**/api/game-run/*/events*';
  await page.route(events,r=>r.abort());
  await page.goto('/prep?field=1',{waitUntil:'load'});
  await expect(page.locator('.workshop .prep-opponent-waiting')).toBeVisible();
  await expect(page.getByTestId('sse-reconnecting')).toBeVisible();
  await page.unroute(events);
  const connected = page.waitForResponse(r=>r.url().includes('/events?') && r.ok(), {timeout:10000});
  await page.reload({waitUntil:'load'});
  await connected;
  await waitForPrepReady(page);
  await api(request,b.sessionKey,'/api/game-run/'+run.id+'/ready','POST',{});
  await expect(page.locator('.workshop .prep-opponent-ready')).toBeVisible();
  await reachable(page,'.prep-ready-btn');
  await shot(page,'challenge');
});

async function assertCovered(page,selector) {
  const controls = page.locator(selector);
  expect(await controls.count()).toBeGreaterThan(1);
  expect(await controls.evaluateAll(nodes => nodes.every(node => {
    node.focus();
    return node.closest('[inert]') && document.activeElement !== node;
  }))).toBe(true);
  await page.getByTestId('backpack-sell-drop-zone').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await controls.evaluateAll(nodes => nodes.every(node => !node.contains(document.activeElement)))).toBe(true);
}

async function saleLayout(page) {
  return page.locator('.prep-topbar,.workshop-title h2,.game-prep-navigation,.run-hud-coins,.artifact-inventory-grid,.artifact-container-zone,.recipe-trigger,.prep-ready-btn').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON()));
}

test('[Req 4-J] expanded shop ignores missed drops and refunds only after a successful retry', async ({page,request}) => {
  await page.setViewportSize({width:1280,height:800});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {call,route,open,current} = await setup(page,request,['spore_needle','sporeblade','glimmer_cap','mirrorfloor_shard','trophy_helm_plate']);
  await call('/api/settings','POST',{lang:'en',reducedMotion:false});
  await page.addInitScript(()=>localStorage.setItem('mushroomPreferredLang','en'));
  const item = await call(route+'/buy','POST',{artifactId:'spore_needle'});
  await open();
  const paid = await current();
  const stored = page.locator(`.container-item[data-backpack-row-id="${item.id}"]`);
  const sale = page.getByTestId('backpack-sell-drop-zone');
  const coin = page.locator('.workshop-sale-coin');
  const requests = [];
  page.on('request',req => {
    if (req.method()==='POST' && req.url().includes(route+'/')) requests.push(req.url().split('/').pop());
  });
  const drag = async () => {
    const before = await saleLayout(page);
    const box = await stored.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await expect(sale).toHaveCount(0);
    await page.mouse.move(box.x-40,box.y+60,{steps:5});
    await expect(sale).toHaveText('Sell · 1');
    expect(await saleLayout(page)).toEqual(before);
    const target = await sale.boundingBox();
    await page.mouse.move(target.x+target.width/2,target.y+target.height/2);
    await expect(sale).toHaveClass(/backpack-interaction-drop-active/);
    return target;
  };
  await shot(page,'sale-1280-start');
  const target = await drag();
  await shot(page,'sale-1280-hover');
  await page.mouse.move(target.x-10,target.y+10);
  await expect(sale).not.toHaveClass(/backpack-interaction-drop-active/);
  await shot(page,'sale-1280-drag');
  await assertCovered(page,'.offer-toggle,[data-tutorial-anchor=shop-refresh],.shop-item');
  await page.mouse.up();
  await expect(sale).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.locator('.offer-toggle').click();
  await page.route('**'+route+'/sell',r=>r.fulfill({status:409,json:{success:false,error:'Rejected'}}),{times:1});
  await drag();
  await shot(page,'sale-1280-expanded');
  await page.mouse.up();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  expect((await current()).player.coins).toBe(paid.player.coins);
  await expect(coin).toHaveCount(0);
  await page.keyboard.press('Escape');
  await drag();
  let confirm;
  const gate = new Promise(resolve=>{confirm=resolve;});
  await page.route('**'+route+'/sell',async r=>{await gate; await r.continue();},{times:1});
  await page.mouse.up();
  await expect.poll(()=>requests.length).toBe(2);
  await expect(coin).toHaveCount(0);
  confirm();
  await expect(coin).toBeVisible();
  await expect(coin).toHaveCount(0);
  await expect(stored).toHaveCount(0);
  expect(requests).toEqual(['sell','sell']);
  await open();
  await expect(stored).toHaveCount(0);
  await expect(page.locator('.run-hud-coins')).toContainText(String(paid.player.coins+1));
});

test('[Req 4-J] H9 touch sale cancels without loss, then refunds the item on drop', async ({page,request}) => {
  await page.setViewportSize({width:375,height:667});
  const {call, route, open, current} = await setup(page,request,['spore_needle','sporeblade','glimmer_cap','mirrorfloor_shard','trophy_helm_plate']);
  const initial = (await current()).player.coins;
  const item = await call(route+'/buy','POST',{artifactId:'spore_needle'});
  await open();
  const stored = page.locator(`.container-item[data-backpack-row-id="${item.id}"]`);
  const sale = page.getByTestId('backpack-sell-drop-zone');
  const cdp = await page.context().newCDPSession(page);
  const send = (type,point) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  await shot(page,'sale-375-start');
  const before = await saleLayout(page);
  const dragToSale = async (label) => {
    await expect(stored).toBeVisible();
    const box = await stored.boundingBox();
    const start = {x:box.x+box.width/2,y:box.y+box.height/2};
    await send('touchStart',start);
    const closed = await page.locator('.artifact-inventory-grid [data-cell-x="5"][data-cell-y="2"]').first().boundingBox();
    await send('touchMove',{x:closed.x+closed.width/2,y:closed.y+closed.height/2});
    await expect(sale).toBeVisible();
    await expect(page.getByTestId('backpack-placement-reason')).toBeHidden();
    await expect(sale).toHaveText(/· 1$/);
    await expect(page.locator('.sell-zone')).toHaveCount(0);
    expect(await saleLayout(page)).toEqual(before);
    await shot(page,label);
    const target = await sale.boundingBox();
    const ready = await page.locator('.prep-ready-btn').boundingBox();
    expect(target.y).toBeLessThanOrEqual(ready.y);
    expect(target.y+target.height).toBeGreaterThanOrEqual(ready.y+ready.height);
    expect(target.y+target.height).toBeLessThanOrEqual(667);
    await send('touchMove',{x:target.x+target.width/2,y:target.y+target.height/2});
    await expect(sale).toHaveClass(/backpack-interaction-drop-active/);
  };
  const paid = await current();
  await dragToSale('sale-375-drag');
  await shot(page,'sale-375-hover');
  await assertCovered(page,'.recipe-trigger,.prep-ready-btn');
  await send('touchCancel');
  await expect(page.locator('.workshop-actions [inert]')).toHaveCount(0);
  await expect(sale).toHaveCount(0);
  expect(await saleLayout(page)).toEqual(before);
  const canceled = await current();
  expect(canceled.loadoutItems).toEqual(paid.loadoutItems);
  expect(canceled.player.coins).toBe(initial-1);
  await dragToSale('sale-375-drag-retry');
  await send('touchEnd');
  await expect(stored).toHaveCount(0);
  await expect(page.locator('.workshop-sale-coin')).toHaveCount(0);
  await shot(page,'sale-375-sold');
  const sold = await current();
  expect(sold.player.coins).toBe(initial);
  expect(sold.loadoutItems.some(row => row.id === item.id)).toBe(false);
});

test('[Req 2-A, 4-D/E/F/J] B1 buy a duplicate, return, place by keyboard, auto-place and sell', async ({page,request})=>{
  await page.setViewportSize({width:348,height:620});
  const {force,current,call,route} = await setup(page,request,['spore_needle']);
  // Leave an older copy in Storage to catch selection by catalog id.
  const old = await call(route+'/buy','POST',{artifactId:'spore_needle'});
  await force(['spore_needle','trefoil_sack','birchbark_hook','root_shell','burning_cap']);
  await page.goto('/prep');
  await waitForPrepReady(page);
  expect(new URL(page.url()).search).toBe('');
  const initial=(await current()).player.coins;
  const offer=page.locator('[data-backpack-shop-id=spore_needle]');
  await page.route('**/buy',r=>r.abort(),{times:1});
  await offer.press('Enter');
  await expect(page.getByTestId('error-notification')).toBeVisible();
  await expect(page.locator('.container-item')).toHaveCount(1);
  expect((await current()).player.coins).toBe(initial);
  await offer.press('Enter');
  const auto=page.getByTestId('workshop-auto');
  await expect(auto).toBeFocused();
  await expect(page.locator('.artifact-inventory-grid .artifact-grid-cell--preview-valid').first()).toBeVisible();
  await shot(page,'suggest-placement');
  await expect(page.locator('.artifact-shop')).toHaveCount(0);
  const selected=page.locator('.container-item[aria-pressed=true]');
  await expect(selected).toHaveCount(1);
  const id=await selected.getAttribute('data-backpack-row-id');
  expect(id).not.toBe(String(old.id));
  const paid=(await current()).player.coins;
  expect(paid).toBe(initial-1);
  await page.getByTestId('workshop-return').tap();
  await expect(page.locator('.artifact-shop')).toBeVisible();
  await expect(selected).toHaveCount(0);
  expect((await current()).player.coins).toBe(paid);
  const item=page.locator('.container-item[data-backpack-row-id="'+id+'"]');
  await expect(item).toBeFocused();
  await item.press('Enter');
  await expect(page.getByTestId('backpack-storage')).toBeHidden();
  await page.getByTestId('backpack-rotate').press('ArrowDown');
  await expect(page.getByTestId('backpack-auto-place')).toBeFocused();
  await page.getByTestId('backpack-auto-place').press('ArrowUp');
  await expect(page.getByTestId('backpack-rotate')).toBeFocused();
  await page.getByTestId('backpack-move').press('Enter');
  await page.locator('.artifact-inventory-grid [data-cell-x="2"][data-cell-y="0"]').press('Enter');
  const placed=page.locator('.artifact-inventory-grid [data-backpack-row-id="'+id+'"]').first();
  await expect(placed).toBeVisible();
  // The optimistic item appears before the move request finishes.
  await expect(page.getByTestId('prep-ready')).toBeEnabled();
  await placed.tap();
  await page.getByTestId('backpack-sell').tap();
  await expect.poll(async ()=>(await current()).player.coins).toBe(initial);
  await expect(placed).toHaveCount(0);
  await force(['spore_needle']);
  await page.reload();
  await waitForPrepReady(page);
  await offer.tap();
  await expect(auto).toBeVisible();
  const fresh=await selected.getAttribute('data-backpack-row-id');
  await auto.tap();
  await expect(page.locator('.artifact-inventory-grid [data-backpack-row-id="'+fresh+'"]').first()).toBeVisible();
  await expect(page.locator('.artifact-shop')).toBeVisible();
  await expect(page.locator('.container-item')).toHaveAttribute('data-backpack-row-id',String(old.id));
});

test('[Req 2-G, 4-E, 15-K] first purchase keeps five prices above the footer beside vertical storage', async ({page,request}) => {
  const {open,call} = await setup(page,request,['spore_needle','trefoil_sack','birchbark_hook','root_shell','burning_cap'],{ tutorialEnabled:true });
  await call('/api/settings','POST',{lang:'ru'});
  await page.addInitScript(()=>localStorage.setItem('mushroomPreferredLang','ru'));
  await open();
  for (const [width,height,large] of [[320,568],[348,620],[375,667],[390,844],[446,690],[348,620,true]]) {
    await page.setViewportSize({width,height});
    if (large) await page.evaluate(() => { document.documentElement.style.fontSize = '125%'; });
    await shot(page,'side-'+width+(large ? '-125' : ''));
    await expect(page.getByTestId('tutorial-scroll')).toHaveCount(0);
    const board = await page.getByTestId('unified-grid').boundingBox();
    const stock = await page.locator('.artifact-container-zone').boundingBox();
    expect(stock.x).toBeGreaterThanOrEqual(board.x+board.width-1);
    expect(await page.locator('.artifact-inventory-grid .cell').count()).toBe(36);
    const bottom = (await page.locator('.workshop-actions').boundingBox()).y;
    const offers = page.locator('.shop-item');
    await expect(offers).toHaveCount(5);
    await expect(offers.locator('.artifact-figure-role-glyph:visible')).toHaveCount(5);
    const metrics = await offers.evaluateAll(cards => cards.map(card => {
      const box = card.getBoundingClientRect();
      const bounds = selector => card.querySelector(selector).getBoundingClientRect();
      const badge = bounds('.artifact-figure-role-glyph');
      const art = bounds('.shop-item-visual');
      const price = bounds('.shop-item-price');
      return {
        width:box.width, height:box.height, top:badge.top-box.top, right:box.right-badge.right,
        size:badge.width, priceTop:price.top-box.top, x:box.x, y:box.y,
        separated:art.right <= price.left + 1 && badge.bottom <= price.top && price.right <= box.right,
        artSize:Math.max(art.width,art.height)
      };
    }));
    for (const key of ['width','height','top','right','size','priceTop']) {
      const values = metrics.map(row => row[key]);
      expect(Math.max(...values)-Math.min(...values),key).toBeLessThan(1);
    }
    expect(metrics.map(row => row.y === metrics[0].y)).toEqual([true,true,true,false,false]);
    expect(metrics[3].x + metrics[4].x + metrics[4].width).toBeCloseTo(width,0);
    expect(metrics.every(row => row.right >= 2 && row.top >= 2 && row.separated), JSON.stringify(metrics)).toBe(true);
    expect(metrics[0].artSize).toBeGreaterThanOrEqual(width === 375 ? 58 : 44);
    expect(await page.locator('.artifact-inventory-grid .artifact-figure-role-glyph').evaluateAll(nodes =>
      nodes.length > 0 && nodes.every(el => {
        const badge = el.getBoundingClientRect();
        const figure = el.parentElement.getBoundingClientRect();
        return badge.top >= figure.top && badge.right <= figure.right;
      })
    )).toBe(true);
    await expect(offers.locator('.artifact-figure-role-glyph').first()).toHaveCSS('background-color','rgb(16, 38, 41)');
    await expect(offers.locator('.shop-item-price')).toHaveCount(5);
    for (const price of await offers.locator('.shop-item-price').all()) {
      const r = await price.boundingBox();
      expect(r.y+r.height).toBeLessThanOrEqual(bottom);
    }
    await reachable(page,'.hint-options');
    await reachable(page,'.prep-ready-btn');
    expect(await page.evaluate(()=>scrollY)).toBe(0);
    expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(height);
  }
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await page.setViewportSize({width:1280,height:800});
  await shot(page,'desktop-first-offer');
  await desktopLayout(page);
});

for (const lang of ['ru','en']) {
  test('[Req 2-F, 4-E, 15-K] ' + lang + ' workshop menu and penalty keep cancel reachable without ending the run', async ({page,request}) => {
    const {open,call,current} = await setup(page,request,['spore_needle','trefoil_sack','birchbark_hook','root_shell','burning_cap']);
    await call('/api/settings','POST',{lang});
    await page.addInitScript(locale=>localStorage.setItem('mushroomPreferredLang',locale),lang);
    await open();
    const before = await current();
    const menu = page.getByTestId('workshop-menu');
    const panel = page.locator('[data-page=abandon]:visible');
    for (const [width,height,zoom] of [[348,620,125],[390,844,100],[1280,800,100]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(percent=>{document.documentElement.style.fontSize=percent+'%';},zoom);
      await menu.tap();
      await reachable(page,'[data-testid=workshop-abandon]');
      await shot(page,'menu-'+lang+'-'+width);
      await page.getByTestId('workshop-abandon').tap();
      await expect(panel).toBeVisible();
      await expect(panel.locator('.confirm-penalty')).toContainText('-2');
      await expect(panel.locator('.confirm-rank-impact strong')).toHaveText(['0','-2']);
      await shot(page,'exit-'+lang+'-'+width);
      for (const selector of ['.confirm-actions .ghost','.confirm-actions .confirm-danger']) {
        await reachable(page,'[data-page=abandon] '+selector);
      }
      expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await panel.locator('.confirm-actions .ghost').tap();
      await expect(panel).toHaveCount(0);
      await expect(menu).toBeFocused();
      const after = await current();
      expect(after.id).toBe(before.id);
      expect(after.player.coins).toBe(before.player.coins);
    }
  });
}

async function desktopLayout(page) {
  const layout = await page.evaluate(() => {
    const rect = el => el.getBoundingClientRect();
    const box = el => {
      const {x,y,width,height} = rect(el);
      return [x,y,width,height];
    };
    const problems = [];
    const elements = [...document.querySelectorAll(
      '.artifact-inventory-grid,.artifact-inventory-footer,.artifact-container-zone,.artifact-shop-header,' +
      '.shop-item,.purchased-slot,.workshop-tutorial,.workshop-actions button:not(.ghost)'
    )].filter(el => el.offsetWidth);
    for (const [i, el] of elements.entries()) {
      const r = rect(el);
      const hit = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
      const emptyStock = el.matches('.artifact-container-zone:has(.artifact-container-empty)');
      const coveredBoard = (emptyStock || el.matches('.artifact-inventory-grid')) && hit?.closest('.workshop-tutorial:not(.guide-placement)');
      if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth ||
          !el.contains(hit) && !coveredBoard && !el.matches('.artifact-shop-header')) problems.push(el.className);
      for (const other of elements.slice(i+1)) {
        // The shop guide may extend over decorative empty slots.
        if (emptyStock && other.matches('.guide-shop')) continue;
        if (el.matches('.artifact-container-zone') && other.matches('.guide-placement')) {
          // The hero can stand in unused rail space below the purchase.
          const guide = rect(other);
          for (const control of el.querySelectorAll('.container-item,button')) {
            const slot = rect(control);
            if (slot.width && slot.left < guide.right && guide.left < slot.right &&
                slot.top < guide.bottom && guide.top < slot.bottom) problems.push(control.className);
          }
          continue;
        }
        if (el.matches('.artifact-inventory-grid') && other.matches('.workshop-tutorial:not(.guide-placement)')) continue;
        const q = rect(other);
        if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom)
          problems.push([el.className,other.className]);
      }
    }
    const board = rect(document.querySelector('.artifact-inventory-grid'));
    const stock = rect(document.querySelector('.artifact-container-zone'));
    const shop = rect(document.querySelector('.artifact-shop-header'));
    if (board.right > stock.left || stock.right > shop.left) problems.push('storage position');
    for (const item of document.querySelectorAll('.container-item')) {
      const r = rect(item);
      if (r.width !== r.height || r.width < 44 || r.width > 64) problems.push('storage slot');
    }
    const cards = [...document.querySelectorAll('.shop-item')].map(el => {
      const [art,name,price,tags] = ['visual','name','price','tags'].map(part => rect(el.querySelector('.shop-item-'+part)));
      const r = rect(el);
      const badge = rect(el.querySelector('.artifact-figure-role-glyph'));
      if (art.bottom > name.top || name.bottom > tags.top || tags.bottom > r.bottom ||
          name.left < r.left || name.right > r.right || price.left < r.left || price.top < r.top ||
          badge.right > r.right || badge.top < r.top || price.right > badge.left ||
          (price.right > art.left && price.bottom > art.top) ||
          (badge.left < art.right && badge.bottom > art.top) ||
          Math.max(art.width,art.height) < 63) problems.push(el.innerText);
      return [el.dataset.artifactId, box(el)];
    });
    const fixed = ['.artifact-inventory-grid','.artifact-container-zone','.recipe-trigger','.prep-ready-btn']
      .map(selector => box(document.querySelector(selector)));
    return {fixed,cards,problems,scrollY};
  });
  expect(layout.problems).toEqual([]);
  expect(layout.scrollY).toBe(0);
  return layout;
}

for (const [width,height] of [[1024,768],[1280,800],[1440,900]]) {
  test('[Req 2-A, 4-D/E/F] desktop workshop keeps remaining offers in place from five to zero at '+width, async ({page,request}) => {
    await page.setViewportSize({width,height});
    const ids = ['spore_needle','mirrorfloor_shard','sporeblade','glimmer_cap','trophy_helm_plate'];
    const {open,current} = await setup(page,request,ids);
    await open();
    await page.evaluate(() => document.fonts.ready);
    const start = await desktopLayout(page);
    const boxes = start.cards.map(([,box]) => box);
    expect(boxes.map(box => box[1] === boxes[0][1])).toEqual([true,true,true,false,false]);
    expect(boxes[3][1]).toBe(boxes[4][1]);
    expect(boxes[3][0]+boxes[4][0]).toBeCloseTo(boxes[0][0]+boxes[2][0],0);
    if (width >= 1280) {
      const art = await page.locator('.shop-item-visual').first().boundingBox();
      expect(Math.max(art.width,art.height)).toBeGreaterThanOrEqual(84);
    }
    const remaining = new Map(start.cards);
    const auto = page.getByTestId('workshop-auto');
    const refresh = page.locator('[data-tutorial-anchor=shop-refresh]');
    const check = async () => {
      const layout = await desktopLayout(page);
      expect(layout.fixed).toEqual(start.fixed);
      expect(layout.cards).toEqual([...remaining]);
      await expect(page.locator('.purchased-slot')).toHaveCount(remaining.size ? 5-remaining.size : 0);
    };
    await shot(page,'desktop-'+width+'-5');
    for (const id of [ids[1],ids[0],...ids.slice(2)]) {
      await page.locator('[data-backpack-shop-id="'+id+'"]').click();
      await expect(auto).toBeFocused();
      remaining.delete(id);
      await expect(refresh).toBeDisabled();
      await check();
      if (remaining.size === 4) {
        const second = page.locator('.shop-item').first();
        await expect(second).toHaveAttribute('aria-disabled','true');
        const box = await second.boundingBox();
        await page.mouse.click(box.x+box.width/2, box.y+box.height/2);
        await page.mouse.down();
        const [x,y] = start.fixed[0];
        await page.mouse.move(x+20,y+20,{steps:5});
        await expect(page.getByTestId('backpack-drag-visual')).toHaveCount(0);
        await page.mouse.up();
        await expect(page.locator('.container-item[aria-pressed=true]')).toHaveCount(1);
        expect((await current()).shopOffer).toEqual([...remaining.keys()]);
        await shot(page,'desktop-'+width+'-placing');
      }
      await auto.press('Enter');
      await expect(auto).toHaveCount(0);
      await expect(page.locator('.container-item')).toHaveCount(0);
      await check();
      if ([4,1,0].includes(remaining.size)) await shot(page,'desktop-'+width+'-'+remaining.size);
    }
    await expect(page.locator('.empty-offers')).toContainText(/Не хватает|Not enough/);
    await expect(refresh).toBeDisabled();
    expect((await current()).shopOffer).toEqual([]);
  });
}

test('[Req 4-D/E/G] desktop workshop keeps duplicate purchases in stock and resets slots on reload and refresh', async ({page,request}) => {
  await page.setViewportSize({width:1024,height:768});
  const {open,current} = await setup(page,request,['spore_needle','opening_bell_spore','spore_needle']);
  await open();
  const needles = page.locator('[data-backpack-shop-id=spore_needle]');
  const back = page.getByTestId('workshop-return');
  const refresh = page.locator('[data-tutorial-anchor=shop-refresh]');
  await expect(page.locator('.purchased-slot')).toHaveCount(0);
  await page.route('**/buy', route => route.abort(), {times:1});
  await needles.last().press('Enter');
  await expect(page.getByTestId('error-notification')).toBeVisible();
  await expect(page.locator('.purchased-slot')).toHaveCount(0);
  await expect(needles).toHaveCount(2);
  await needles.last().press('Enter');
  await back.click();
  await expect(needles).toHaveCount(1);
  await expect(page.locator('.purchased-slot')).toHaveCount(1);
  expect((await current()).shopOffer).toEqual(['opening_bell_spore','spore_needle']);
  await page.reload();
  await waitForPrepReady(page);
  await expect(page.locator('.container-item')).toHaveCount(1);
  await expect(page.locator('.purchased-slot')).toHaveCount(0);
  await needles.click();
  await back.click();
  await expect(page.locator('.container-item')).toHaveCount(2);
  await expect(page.locator('.purchased-slot')).toHaveCount(1);
  await expect(page.getByTestId('storage-next')).toBeHidden();
  const stored = page.locator('.container-item');
  await expect(stored.last()).toBeInViewport({ratio:0.99});
  await expect(stored.first()).toBeInViewport({ratio:0.99});
  const first = await stored.first().boundingBox();
  const last = await stored.last().boundingBox();
  expect(last.x).toBe(first.x);
  expect(last.y).toBeGreaterThanOrEqual(first.y+first.height);
  await refresh.click();
  await expect(page.locator('.shop-item')).toHaveCount(5);
  await expect(page.locator('.purchased-slot')).toHaveCount(0);
  await expect(page.locator('.container-item')).toHaveCount(2);
});

test('[Req 2-G, 4-E/G] desktop workshop shows long names, hints and affordable refresh after the last purchase', async ({page,request}) => {
  await page.setViewportSize({width:861,height:768});
  const {open,force} = await setup(page,request,[
    'spore_needle','opening_bell_spore','thalla_first_host_locket','memory_flash_tendon','ginger_star_compass'
  ],{tutorialEnabled:true});
  await open();
  await expect(page.getByTestId('tutorial-popup')).toBeVisible();
  await expect(page.locator('.shop-item-name').nth(1)).toContainText(/Вступительного|Opening/i);
  for (const width of [1280,861]) {
    await page.setViewportSize({width,height:768});
    await shot(page,'desktop-long-names-'+width);
    const layout = await desktopLayout(page);
    expect(new Set(layout.cards.map(([,box]) => box[3])).size).toBe(1);
  }
  await force(['spore_needle']);
  await page.reload();
  await waitForPrepReady(page);
  await expect(page.locator('.shop-item')).toHaveCount(1);
  await expect(page.locator('.purchased-slot')).toHaveCount(0);
  await page.locator('.shop-item').click();
  await expect(page.getByTestId('workshop-auto')).toBeFocused();
  await desktopLayout(page);
  await page.getByTestId('workshop-return').click();
  await expect(page.locator('.empty-offers')).toContainText(/Обнови|Refresh/);
  const refresh = page.locator('[data-tutorial-anchor=shop-refresh]');
  await expect(refresh).toBeEnabled();
  await shot(page,'desktop-empty-refresh');
  await refresh.click();
  await expect(page.locator('.shop-item')).toHaveCount(5);
  await expect(page.locator('.empty-offers,.purchased-slot')).toHaveCount(0);
});

test('[Req 4-E/G] shop guide follows the affordable offer through list, refresh and placement', async ({page,request}) => {
  const {open,call,force} = await setup(page,request,
    ['birchbark_hook','spore_needle','trefoil_sack','moss_pouch','root_shell'], {
      tutorialEnabled:true,
      beforeStart:async call => {
        await call('/api/active-character','PUT',{mushroomId:'dalamar'});
        await call('/api/settings','POST',{lang:'ru',reducedMotion:false});
      }
    });
  await page.addInitScript(()=>localStorage.setItem('mushroomPreferredLang','ru'));
  await page.setViewportSize({width:1280,height:800});
  await open();
  const tip = page.getByTestId('tutorial-popup');
  const target = page.locator('[data-guide-target]');
  const refresh = page.locator('[data-tutorial-anchor=shop-refresh]');
  async function check(id, frame) {
    await expect(target).toHaveAttribute('data-artifact-id',id);
    await expect(tip).toContainText(await target.locator('.shop-item-name').textContent());
    await expect(target).toHaveAttribute('aria-describedby',/tutorial-body-/);
    await shot(page,frame);
    await expect(target.locator('.shop-item-price')).toBeInViewport({ratio:1});
    for (const selector of ['[data-guide-target]','.offer-toggle',
      '[data-tutorial-anchor=shop-refresh]','.prep-ready-btn','.guide-dismiss']) await reachable(page,selector);
    const box = await tip.boundingBox();
    const card = await target.boundingBox();
    const tail = await tip.locator('.guide-tail').boundingBox();
    const hero = await tip.locator('.guide-hero').boundingBox();
    if (page.viewportSize().width > 860) {
      expect(hero.x).toBeGreaterThan((await tip.locator('.tutorial-popup').boundingBox()).x);
      expect(Math.abs(tail.y+tail.height/2-card.y-card.height/2)).toBeLessThan(2);
      if (id === 'birchbark_hook') expect(card.x-box.x-box.width).toBeCloseTo(14,0);
      expect(box.x+box.width).toBeLessThan(card.x);
      expect(box.y).toBeGreaterThanOrEqual((await page.locator('.artifact-inventory-grid').boundingBox()).y-5);
      expect(Math.abs(box.y+box.height/2-card.y-card.height/2)).toBeLessThan(50);
    } else {
      expect(Math.abs(tail.x+tail.width/2-card.x-card.width/2)).toBeLessThan(2);
      expect((await page.locator('.artifact-shop-header').boundingBox()).y-box.y-box.height).toBeLessThanOrEqual(16);
      expect(box.y+box.height).toBeLessThan((await refresh.boundingBox()).y);
    }
  }
  await check('spore_needle','guide-first');
  await expect(target).toHaveCSS('animation-name','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByTestId('hint-dismiss').click();
  await check('birchbark_hook','guide-desktop');
  await expect(target).toHaveCSS('animation-iteration-count','2');
  await Promise.all([
    page.waitForFunction(() => document.querySelector('.workshop-tutorial')?.getAnimations().some(animation => {
      const frames = animation.effect.getKeyframes();
      return frames[0].translate && frames[0].translate !== frames.at(-1).translate;
    }), null, {timeout:3000}),
    page.locator('.offer-toggle').click()
  ]);
  await check('birchbark_hook','guide-desktop-list');
  await page.setViewportSize({width:861,height:650});
  const list = page.locator('.artifact-shop-items');
  await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.getByTestId('tutorial-scroll').click();
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ratio:0.99});
  await page.setViewportSize({width:375,height:667});
  await check('birchbark_hook','guide-mobile-list');
  await page.locator('.offer-toggle').click();
  await check('birchbark_hook','guide-mobile');

  // Keep the real refresh cost and server state. Replace only the random draw.
  async function reroll(artifactIds) {
    await page.route('**/refresh-shop',async route=>{
      const response = await route.fetch();
      const json = await response.json();
      await force(artifactIds);
      json.data.shopOffer = artifactIds;
      await route.fulfill({response,json});
    },{times:1});
    await refresh.click();
  }
  await reroll(['spore_needle']);
  await expect(tip).toHaveCount(0);
  await expect(target).toHaveCount(0);
  expect((await call('/api/bootstrap')).settings.tutorial.seenStepIds).not.toContain('bags_add_space');
  await reroll(['spore_needle','trefoil_sack','moss_pouch']);
  await check('trefoil_sack','guide-return');
  await reroll(['birchbark_hook','moss_pouch']);
  await check('moss_pouch','guide-affordable');
  await expect(page.locator('[data-artifact-id=birchbark_hook].shop-item')).toHaveAttribute('aria-disabled','true');
  await target.press('Enter');
  await expect(page.locator('#tutorial-title-place_bag')).toBeVisible();
  await expect(target).toHaveCount(0);
  await page.getByTestId('workshop-auto').click();
  await expect(page.locator('#tutorial-title-place_bag')).toHaveCount(0);
});

test('[Req 4-E] second shop row clears actions after placement with wrapped bonuses', async ({page,request}) => {
  const {open} = await setup(page,request,
    ['spore_needle','birchbark_hook','root_shell','sporeblade','burning_cap'], {
      tutorialEnabled:true,
      beforeStart:async call => {
        await call('/api/active-character','PUT',{mushroomId:'dalamar'});
        await call('/api/settings','POST',{lang:'ru'});
      }
    });
  await page.addInitScript(()=>localStorage.setItem('mushroomPreferredLang','ru'));
  await page.setViewportSize({width:320,height:568});
  await open();
  await page.locator('.shop-item[data-artifact-id=spore_needle]').click();
  await page.getByTestId('workshop-auto').click();
  await expect(page.locator('#tutorial-title-automatic_artifacts')).toBeVisible();
  await page.getByTestId('hint-dismiss').click();
  await expect(page.locator('#tutorial-title-bags_add_space')).toBeVisible();
  const tip = page.getByTestId('tutorial-popup');
  const bag = page.locator('[data-guide-target]');
  await expect(bag).toHaveAttribute('data-artifact-id','birchbark_hook');
  for (const [width,height] of [[320,568],[375,667],[861,768],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.mouse.move(1,1);
    await shot(page,'bag-'+width);
    await expect(page.locator('.shop-item')).toHaveCount(4);
    await reachable(page,'[data-guide-target]');
    const card = await bag.boundingBox();
    const group = await tip.boundingBox();
    const tail = await tip.locator('.guide-tail').boundingBox();
    if (width > 860) {
      expect(card.x-group.x-group.width).toBeCloseTo(14,0);
      expect(Math.abs(tail.y+tail.height/2-card.y-card.height/2)).toBeLessThan(2);
      continue;
    }
    expect(Math.abs(tail.x+tail.width/2-card.x-card.width/2)).toBeLessThan(2);
    expect(group.y+group.height).toBeLessThan((await page.locator('.artifact-shop-header').boundingBox()).y);
    const last = await page.locator('.shop-item').last().boundingBox();
    expect(last.y + last.height).toBeLessThanOrEqual((await page.locator('.workshop-actions').boundingBox()).y);
  }
});

test('[Req 4-E/G] last bag stays marked past other offers, then coins guide the second purchase', async ({page,request}) => {
  const {open} = await setup(page,request,
    ['spore_needle','root_shell','sporeblade','burning_cap','birchbark_hook'], {
      tutorialEnabled:true,
      beforeStart:async call => {
        await call('/api/active-character','PUT',{mushroomId:'dalamar'});
        await call('/api/settings','POST',{lang:'ru'});
      }
    });
  await page.addInitScript(()=>localStorage.setItem('mushroomPreferredLang','ru'));
  await page.setViewportSize({width:1280,height:800});
  await open();
  const buy = async id => {
    await page.locator('.shop-item[data-artifact-id='+id+']').click();
    await page.getByTestId('workshop-auto').click();
  };
  await buy('spore_needle');
  await expect(page.locator('#tutorial-title-automatic_artifacts')).toBeVisible();
  await page.getByTestId('hint-dismiss').click();
  const bag = page.locator('[data-guide-target]');
  await expect(bag).toHaveAttribute('data-artifact-id','birchbark_hook');
  for (const [width,height,list] of [[1280,800,false],[320,568,false],[320,568,true]]) {
    await page.setViewportSize({width,height});
    if (list) await page.locator('.offer-toggle').click();
    await page.mouse.move(1,1);
    await shot(page,'last-bag-'+width+(list?'-list':''));
    await reachable(page,'.guide-dismiss');
    await reachable(page,'.offer-toggle');
    await reachable(page,'[data-guide-target]');
    const card = await bag.boundingBox();
    const tail = await page.locator('.guide-tail').boundingBox();
    const tx = tail.x + tail.width/2;
    const ty = tail.y + tail.height/2;
    expect(Math.abs(tx - (width > 860 ? card.x : card.x+card.width/2))).toBeLessThan(12);
    expect(Math.abs(ty - (width > 860 ? card.y+card.height/2 : card.y))).toBeLessThan(12);
  }
  await page.locator('.artifact-shop-items').evaluate(list => { list.scrollTop = 0; });
  await page.getByTestId('tutorial-scroll').click();
  await expect(bag).toBeFocused();
  await reachable(page,'.guide-dismiss');
  await reachable(page,'[data-guide-target]');
  await page.locator('.offer-toggle').click();
  await page.getByTestId('hint-dismiss').click();
  await buy('root_shell');
  await expect(page.locator('#tutorial-title-coin_balance')).toBeVisible();
  for (const [width,height] of [[320,568],[1280,800]]) {
    await page.setViewportSize({width,height});
    await shot(page,'coins-'+width);
    await reachable(page,'.guide-dismiss');
    await expect(page.locator('[data-guide-hud]')).toHaveAttribute('data-tutorial-anchor','run-coins');
    const bar = await page.locator('.prep-topbar').boundingBox();
    expect((await page.getByTestId('tutorial-popup').boundingBox()).y).toBeGreaterThanOrEqual(bar.y+bar.height);
  }
});

for (const lang of ['ru','en']) test('[Req 2-A, 4-E, 15-K] STATS-2 STATS-3 inspect backpack bonuses while buying and placing · '+lang, async ({page,request}) => {
  const ru = lang === 'ru';
  const labels = ru ? ['Урон','Броня','Скорость','Шанс оглушения'] : ['Damage','Armor','Speed','Stun chance'];
  const {open,call} = await setup(page, request,
    ['green_star_sight','birchbark_hook','root_shell','sporeblade','shock_puff'], { mushroomId:'dalamar' });
  await page.setViewportSize({width:320,height:568});
  await call('/api/settings','POST',{lang});
  await page.addInitScript(locale=>localStorage.setItem('mushroomPreferredLang',locale),lang);
  await open();
  const summary = page.getByRole('group', {name:ru?'Бонусы рюкзака':'Backpack bonuses'});
  const buttons = summary.getByRole('button');
  const tip = summary.getByRole('tooltip');
  await expect(buttons).toHaveCount(2);
  await page.locator('.shop-item[data-artifact-id=green_star_sight]').tap();
  const auto = page.getByTestId('workshop-auto');
  await expect(auto).toBeFocused();
  await buttons.last().tap();
  await expect(tip).toHaveText(labels[3]);
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await auto.tap();
  await expect(buttons).toHaveText(['+2','+1','+1','+13%']);
  await expect(page.locator('.run-hud-coins')).toHaveText(/^4 /);
  await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
  const names = ['+2','+1','+1','+13%'].map((value,i)=>labels[i]+' '+value);
  const art = await summary.locator('.stat-icon').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundImage));
  expect(new Set(art).size).toBe(4);
  expect(art).not.toContain('none');
  for (const [role,index] of [['damage',0],['armor',1],['stun',3]]) {
    const badges = page.locator('.workshop .artifact-role-glyph--'+role);
    await expect(badges.first()).toHaveAttribute('title',labels[index]);
    for (const badge of await badges.all()) {
      await expect(badge.locator('span')).toHaveCSS('background-image',art[index]);
      expect(await badge.evaluate(el=>getComputedStyle(el.firstElementChild,'::before').content)).toBe('none');
    }
  }
  for (const [i,name] of names.entries()) await expect(buttons.nth(i)).toHaveAccessibleName(name);
  for (const [width,height] of [[320,568],[375,667],[1280,800]]) {
    const stem = 'stats-'+lang+'-'+width;
    await page.setViewportSize({width,height});
    await page.mouse.move(0,0);
    await shot(page,stem+'-closed');
    const layout = () => page.locator('.artifact-inventory-grid,.workshop-bonuses,.shop-item-price,.workshop-actions')
      .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    const before = await layout();
    if (width <= 860) {
      const bounds = await page.evaluate(() => {
        const row = document.querySelector('.workshop-bonus button').getBoundingClientRect();
        const last = document.querySelector('.artifact-inventory-grid .cell:last-child');
        const stock = document.querySelector('.artifact-container-zone');
        const header = [...document.querySelectorAll('.offer-toggle,[data-tutorial-anchor=shop-refresh]')];
        const hit = (el, edge) => {
          const r = el.getBoundingClientRect();
          return document.elementFromPoint(r.x+r.width/2, edge === 'top' ? r.top+1 : r.bottom-1);
        };
        return {
          gapAbove: row.top - Math.max(last.getBoundingClientRect().bottom, stock.getBoundingClientRect().bottom),
          gapBelow: Math.min(...header.map(el => el.getBoundingClientRect().top)) - row.bottom,
          clear: [last,stock].every(el => !hit(el,'bottom').closest('.workshop-bonus')) &&
            header.every(el => el.contains(hit(el,'top')))
        };
      });
      console.log('Touch clearance',bounds);
      expect(bounds.gapAbove).toBeGreaterThanOrEqual(0);
      expect(bounds.gapBelow).toBeGreaterThanOrEqual(0);
      expect(bounds.clear).toBe(true);
    }
    const prices = page.locator('.shop-item-price');
    await expect(prices).toHaveCount(4);
    const dock = await page.locator('.workshop-actions').boundingBox();
    for (const price of await prices.all()) {
      const box = await price.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
      expect(await price.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-1));
      })).toBe(true);
    }
    await reachable(page,'.prep-ready-btn');
    const activate = button => width > 860 ? button.click() : button.tap();
    for (const [i,label] of labels.entries()) {
      const button = buttons.nth(i);
      await reachable(page,'.workshop-bonus:nth-child('+(i+1)+') button');
      await activate(button);
      await expect(tip).toHaveText(label);
      await expect(tip).toBeInViewport({ratio:1});
      await expect(button).toHaveAttribute('aria-expanded','true');
    }
    await page.mouse.move(0,0);
    await shot(page,stem+'-open');
    expect(await layout()).toEqual(before);
    await activate(buttons.last());
    await expect(tip).toHaveCount(0);
    await buttons.nth(2).focus();
    await page.keyboard.press('Tab');
    await expect(buttons.last()).toBeFocused();
    await expect(buttons.last()).toHaveCSS('outline-style','solid');
    await expect(tip).toHaveText(labels[3]);
    const hint = await tip.boundingBox();
    expect(hint.y + hint.height).toBeLessThanOrEqual((await buttons.last().boundingBox()).y);
    await shot(page,stem+'-focus');
    await page.keyboard.press('Escape');
    await expect(buttons.last()).toBeFocused();
    await activate(buttons.first());
    await page.locator('.workshop-title h2').click();
    await expect(tip).toHaveCount(0);
  }
  await page.setViewportSize({width:861,height:768});
  const offer = page.locator('.shop-item[data-artifact-id=shock_puff]');
  const chance = offer.locator('.artifact-stat-chip');
  await expect(chance).toHaveText(labels[3]+' +8%');
  await buttons.nth(2).focus();
  await page.keyboard.press('Tab');
  await expect(tip).toHaveText(labels[3]);
  await shot(page,'stats-'+lang+'-861');
  const card = await offer.boundingBox();
  const stat = await chance.boundingBox();
  expect(stat.x).toBeGreaterThanOrEqual(card.x);
  expect(stat.x+stat.width).toBeLessThanOrEqual(card.x+card.width);
  await buttons.first().focus();
  await page.keyboard.press('Tab');
  await expect(buttons.nth(1)).toBeFocused();
  await expect(tip).toHaveText(labels[1]);
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tip).toHaveText(labels[1]);
  await page.keyboard.press('Space');
  await expect(tip).toHaveCount(0);
});

test('[Req 2-A, 4-E] STATS-2 inspect one to three bonuses and penalties in English', async ({page,request}) => {
  const {open,call} = await setup(page,request,['root_shell','sporeblade'],{mushroomId:'lomie'});
  await call('/api/settings','POST',{lang:'en'});
  await page.addInitScript(() => localStorage.setItem('mushroomPreferredLang','en'));
  await page.setViewportSize({width:320,height:568});
  await open();
  const group = page.getByRole('group',{name:'Backpack bonuses'});
  for (const [artifactId,values,label] of [
    [null,['+4'],'Armor'],
    ['root_shell',['+9','−1'],'Speed'],
    ['sporeblade',['+3','+9','−1'],'Speed']
  ]) {
    if (artifactId) {
      await page.locator('.shop-item[data-artifact-id='+artifactId+']').tap();
      await page.getByTestId('workshop-auto').tap();
    }
    await expect(group.getByRole('button')).toHaveText(values);
    await group.getByRole('button',{name:label}).tap();
    await expect(group.getByRole('tooltip')).toHaveText(label);
    await shot(page,'stats-en-'+values.length);
  }
});
