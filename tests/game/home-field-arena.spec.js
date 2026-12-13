import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const frames = path.join(repoRoot, '.agent/tasks/home-field-h10/raw/frames');
async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, frames, name + '.png', { fullPage:false, preserveScroll:true, description:'H10 arena ' + name });
}

test.use({ hasTouch:true, viewport:{ width:375, height:667 } });
test.beforeEach(async ({page, request}) => {
  await resetDevDb(request);
  page.setDefaultTimeout(8000);
  await page.emulateMedia({reducedMotion:'reduce'});
});

async function solo(page, request) {
  const user = await createSession(request, { telegramId:10101, username:'grove' });
  const call = (url, method, data) => api(request, user.sessionKey, url, method, data);
  await call('/api/active-character','PUT',{ mushroomId:'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey',key),user.sessionKey);
  const run = await call('/api/game-run/start','POST',{mode:'solo'});
  return {call, route:'/api/game-run/'+run.id};
}

test('[Req 13-B/C/E/F/G] workshop → arena, speed, disclosure, single continuation', async ({page,request}) => {
  const {call} = await solo(page,request);
  await page.goto('/prep?field=1');
  await waitForPrepReady(page);
  let ready = 0;
  page.on('request',r=>{if(r.url().endsWith('/ready')) ready++;});
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px; }'});
  await expect(page.locator('canvas,.app-header:visible,.game-social-action-rail,.game-bottom-actions')).toHaveCount(0);
  const speed = page.locator('.arena .replay-speed-btn');
  await speed.first().focus();
  await page.keyboard.press('Tab');
  await expect(speed.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(speed.nth(1)).toHaveClass(/active/);
  await speed.first().tap();
  await expect(speed.first()).toHaveClass(/active/);
  for(const [width,height] of [[375,667],[390,844],[1440,900],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const boxes = await page.locator('.arena header,.fighter-portrait,.fighter-hp,.arena-event,.arena button:visible').evaluateAll(nodes=>nodes.map(el=>{
      const {left,top,right,bottom,width,height}=el.getBoundingClientRect();
      return {left,top,right,bottom,width,height,button:el.tagName==='BUTTON',hit:el.contains(document.elementFromPoint(left+width/2,top+height/2))};
    }));
    console.log(width,height,boxes[0].top,boxes.at(-1).bottom);
    await shot(page,'insets-'+width);
    expect(boxes).toHaveLength(11);
    for(const [i,b] of boxes.entries()) {
      expect(b.top).toBeGreaterThanOrEqual(30);
      expect(b.bottom).toBeLessThanOrEqual(height-18);
      if (b.button) {
        expect(b.hit).toBeTruthy();
        expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(46);
      }
      for(const c of boxes.slice(i+1)) expect(b.right<=c.left || c.right<=b.left || b.bottom<=c.top || c.bottom<=b.top).toBe(true);
    }
  }
  await page.setViewportSize({width:375,height:667});
  await page.locator('.arena-bags-toggle').tap();
  await expect(page.locator('.duel-loadout-side:visible')).toHaveCount(2);
  await shot(page,'bags');
  await page.locator('.arena-log-toggle').tap();
  await expect(page.getByTestId('battle-log')).toBeVisible();
  await expect(page.locator('.duel-loadout-side:visible')).toHaveCount(0);
  await expect(page.locator('.arena-log')).toBeInViewport();
  expect((await page.locator('.arena-log').boundingBox()).height).toBeGreaterThan(45);
  await shot(page,'log');
  const first = page.locator('.arena-log button').last();
  const text = await first.innerText();
  await first.press('Enter');
  await expect(page.locator('.arena-event')).toHaveText(text);
  await page.locator('.arena-log-toggle').tap();
  await speed.last().tap();
  await expect(speed.last()).toHaveClass(/active/);
  await expect(page.getByTestId('replay-rewards')).toHaveCount(1,{timeout:30000});
  const next=page.locator('.replay-result-button-full');
  await expect(next).toHaveText(/Продолжить|Continue/);
  await expect(page.locator('.round-sheet header button')).toBeFocused();
  expect((await page.getByTestId('replay-rewards').boundingBox()).height).toBeGreaterThan(48);
  await expect(next).toBeInViewport({ratio:1});
  await shot(page,'rewards');
  await page.locator('.round-sheet header button').tap();
  await expect(next).toBeHidden();
  await page.getByTestId('restore-result').tap();
  await next.evaluate(el=>{el.click();el.click();});
  await waitForPrepReady(page);
  expect(ready).toBe(1);
  expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
});
test('[Req 12-B, 13-C] H10 reconnect missed challenge', async ({page,request})=>{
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
  const ready = '/api/game-run/'+run.id+'/ready';
  await api(request,a.sessionKey,ready,'POST',{});
  const result = await api(request,b.sessionKey,ready,'POST',{});
  await page.goto('/game-run/'+run.id+'?field=1');
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  expect(page.url()).toContain(result.lastRound.battleId);
  await page.locator('.replay-speed-btn').last().tap();
  await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
  await page.locator('.replay-result-button-full').tap();
  await waitForPrepReady(page);
  await expect(page.locator('.workshop')).toBeVisible();
});

test('[Req 13-B/D] H10 reload, unavailable data and standalone Home', async ({page,request})=>{
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  const url = '/replay/'+lastRound.battleId+'?field=1';
  await page.goto(url);
  await page.reload();
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  await page.locator('.replay-speed-btn').last().tap();
  await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
  await call(route+'/abandon','POST',{});
  await page.route('**/api/battles/*', r=>r.fulfill({json:{success:true,data:null}}),{times:1});
  await page.goto(url);
  await expect(page.locator('.arena [role=alert]')).toBeVisible();
  await expect(page.getByTestId('error-notification')).toHaveCount(0);
  await shot(page,'retry');
  await page.locator('.arena button').first().tap();
  await page.locator('.replay-speed-btn').last().tap();
  const home = page.locator('.arena .replay-result-button-full');
  await expect(home).toHaveText(/Home|Домой/,{timeout:30000});
  await expect(page.getByTestId('replay-rewards')).toHaveCount(0);
  await shot(page,'standalone-home');
  await home.tap();
  await expect(page.getByTestId('home-field-stage')).toBeVisible();
});

test('[Req 13-E/G] H10 configured cast, mirrored hits, skip and legacy attribution', async ({page,request})=>{
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  const {progression} = await call('/api/bootstrap');
  const url = '/replay/'+lastRound.battleId+'?field=1';
  let actor, hero, portrait, skip = false;
  await page.route('**/api/battles/*', async r=>{
    const response = await r.fetch();
    const json = await response.json();
    const battle = json.data;
    const action = battle.events.find(e=>e.type==='action');
    const target = actor === 'left' ? 'right' : 'left';
    for (const snapshot of Object.values(battle.snapshots)) {
      Object.assign(snapshot,{characterId:hero,mushroomId:hero,portraitId:portrait.id,imagePath:portrait.path});
    }
    // Force both sides through the same worst-case hit, without attribution.
    const event = {...action,actorSide:actor,targetSide:target,damage:12,blockedDamage:3,stunned:true,
      type:skip?'skip':'action',artifactAttribution:null};
    battle.events = Array(30).fill(event);
    await r.fulfill({response,json});
  });
  const cards = [];
  let count = 0;
  for (const id of ['thalla','lomie','kirt','axilin','morga','dalamar']) {
    hero = id;
    for (portrait of progression[id].portraits) {
      actor = count++ % 2 ? 'left' : 'right';
      await page.goto(url);
      await expect(page.locator('.fighter-speech-bubble')).toBeVisible();
      await expect(page.locator('.duel-attribution')).toHaveCount(0);
      await expect(page.locator('.fighter--hit .fighter-effect-pop')).toHaveCount(3);
      await expect(page.locator('.fighter--acting-now .fighter-portrait-inner')).toHaveCSS('animation-name','none');
      await shot(page,'cast-'+hero+'-'+portrait.id);
      cards.push(await page.locator('.fighter--speaking').evaluate(el=>el.outerHTML));
      for (const fighter of await page.locator('.fighter').all()) {
        const check = await fighter.evaluate(el=>{
          const img = el.querySelector('img');
          const box = img.getBoundingClientRect();
          const name = el.querySelector('.fighter-name-overlay').getBoundingClientRect();
          const css = getComputedStyle(el);
          const face = edge => box.top + box.height * Number(css.getPropertyValue('--portrait-face-'+edge))/100;
          const bubble = el.querySelector('.fighter-speech-bubble');
          const rect = (bubble || el.querySelector('.fighter-effect-stack')).getBoundingClientRect();
          const edge = css.getPropertyValue('--bubble-tail-edge').trim();
          const top = rect.top - (bubble && edge==='top'?9:0);
          const bottom = rect.bottom + (bubble && edge==='bottom'?9:0);
          return {fill:getComputedStyle(img).backgroundColor,
            inside:rect.left>=box.left && rect.right<=box.right && top>=box.top && bottom<=box.bottom,
            faceClear:top>=face('bottom')+4 || bottom<=face('top')-4, aboveName:bottom<name.top};
        });
        expect(check,hero+' '+portrait.id).toEqual({fill:'rgb(250, 244, 223)',inside:true,faceClear:true,aboveName:true});
      }
    }
  }
  expect(count).toBe(15);
  skip = true;
  for(actor of ['left','right']){
    await page.goto(url);
    await expect(page.locator('.fighter--'+actor+'.fighter--skip .fighter-speech-bubble')).toBeVisible();
    await shot(page,'skip-'+actor);
  }

  // Review contact sheet from the rendered cards. Geometry is tested above
  // in the live phone viewport, before the cards are grouped for comparison.
  await page.setViewportSize({width:1000,height:1000});
  await page.evaluate(cards=>{
    const review=document.createElement('div');
    review.className='arena';
    review.style.cssText='position:fixed;inset:0;background:#092e29;z-index:9999';
    const grid=document.createElement('div');
    grid.className='journal-duel';
    grid.style.cssText='grid-template-columns:repeat(5,165px);max-width:865px;grid-template-rows:repeat(3,310px);margin:24px auto';
    grid.innerHTML=cards.join('');
    review.append(grid);
    document.body.append(review);
  },cards);
  await shot(page,'cast-review');
});

test('[Req 13-B, 15-L] H10 Classic selection survives resume and Ready', async ({page,request})=>{
  await solo(page,request);
  await page.goto('/home?field=1');
  await page.getByTestId('field-menu').tap();
  await page.getByTestId('home-field-classic').tap();
  await page.getByTestId('home-resume-run').tap();
  await waitForPrepReady(page);
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.replay-layout .fighter-hp')).toHaveCount(2);
  await expect(page.locator('.app-header')).toBeVisible();
  await expect(page.locator('.arena, .workshop, canvas')).toHaveCount(0);
});
