import { replayLongBattleSpeedBoost } from '@microwavedev/backpack-game-core/client-view-model';
import { createHash } from 'node:crypto';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureElementScreenshot, assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const replayMs = Number(process.env.VITE_REPLAY_AUTOPLAY_MS || 320);
const intervalAt8x = (count, index) => Math.max(50, Math.round(replayMs / (8 * replayLongBattleSpeedBoost(count, index))));
const frames = path.join(repoRoot, process.env.ARENA_SHOTS || 'tmp/arena-frames');
async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, frames, name + '.png', { fullPage:false, preserveScroll:true, description:'H10 arena ' + name });
}

test.use({ hasTouch:true, viewport:{ width:375, height:667 } });
test.beforeEach(async ({page, request}, testInfo) => {
  // Existing H10 portrait geometry must stay deterministic for random bots.
  if (!testInfo.title.includes('ARENA-')) await page.route(/\/assets\/lomie-[^/]+\.png$/,r=>r.abort());
  await resetDevDb(request);
  page.setDefaultTimeout(8000);
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({response,json});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
});

// CSS backgrounds do not participate in assertImagesLoaded.
async function expectCavern(page) {
  const bg = await page.locator('.game-application').evaluate(el => {
    const layer = getComputedStyle(el, '::before');
    return [layer.backgroundImage, layer.backgroundPosition, layer.backgroundSize,
      getComputedStyle(el, '::after').backgroundImage];
  });
  expect(bg).toEqual([expect.stringContaining('arena-cavern'), '50% 50%', 'cover', 'none']);
}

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
  const cavern = page.waitForResponse(response => response.url().includes('arena-cavern'));
  await page.goto('/prep');
  await waitForPrepReady(page);
  await expectCavern(page);
  expect((await cavern).ok()).toBe(true);
  let ready = 0;
  page.on('request',r=>{if(r.url().endsWith('/ready')) ready++;});
  const start = Date.now();
  await page.clock.install({ time:new Date(start-60000) });
  await page.clock.pauseAt(new Date(start));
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
    await page.clock.runFor(34);
    const boxes = await page.locator('.arena header,.fighter-portrait,.fighter-hp,.arena-event,.arena button:visible').evaluateAll(nodes=>nodes.map(el=>{
      const {left,top,right,bottom,width,height}=el.getBoundingClientRect();
      return {left,top,right,bottom,width,height,button:el.tagName==='BUTTON',hit:el.contains(document.elementFromPoint(left+width/2,top+height/2))};
    }));
    console.log(width,height,boxes[0].top,boxes.at(-1).bottom);
    await expectCavern(page);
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
  for (let i=0; i<40 && !(await page.locator('.fighter-speech-bubble').count()); i++) await page.clock.runFor(40);
  await expect(page.locator('.fighter-speech-bubble')).toBeVisible();
  await expect(speed.first()).toHaveCSS('background-color','rgb(50, 93, 73)');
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
  await page.clock.resume();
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
  await expectCavern(page);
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
  await page.goto('/game-run/'+run.id);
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
  const url = '/replay/'+lastRound.battleId;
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
  const url = '/replay/'+lastRound.battleId;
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
    event.state[target].stunned = !skip;
    event.state[target].currentHealth = event.state[target].maxHealth - (skip ? 0 : event.damage);
    event.state[actor].stunned = false;
    battle.events = Array(30).fill(event);
    await r.fulfill({response,json});
  });
  await page.setViewportSize({width:348,height:620});
  // Each tick replaces the impact node. Keep the same hit while measuring its position.
  const start = Date.now();
  await page.clock.install({ time:new Date(start-60000) });
  await page.clock.pauseAt(new Date(start));
  const cards = [];
  let count = 0;
  for (const id of ['thalla','lomie','kirt','axilin','morra','dalamar']) {
    hero = id;
    for (portrait of progression[id].portraits) {
      actor = count++ % 2 ? 'left' : 'right';
      await page.goto(url);
      await expect(page.locator('.fighter-speech-bubble')).toBeVisible();
      await page.addStyleTag({content:'html {font-size:125% !important}'});
      await page.evaluate(()=>document.fonts.ready);
      await expect(page.locator('.arena-event')).toContainText(actor==='left'?'→':'←');
      await expect(page.locator('.arena-event')).toContainText('−12 HP');
      await expect(page.locator('.arena-event')).toContainText(/Блок 3|3 blocked/);
      await expect(page.locator('.arena-event')).toContainText(/Оглушение|Stunned/);
      await expect(page.locator('.duel-attribution')).toHaveCount(0);
      await expect(page.locator('.fighter--hit .fighter-effect-pop:visible')).toHaveCount(2);
      const mark = page.locator('.arena-impact');
      await expect(mark).toHaveText((actor==='left'?'→':'←')+'−12 HP');
      await expect(mark).toHaveCSS('animation-name','none');
      const target = await page.locator('.fighter--hit img').boundingBox();
      const box = await mark.boundingBox();
      expect(box.y+box.height).toBeLessThan(target.y);
      expect(Math.abs(box.x+box.width/2-target.x-target.width/2)).toBeLessThan(9);
      await expect(page.locator('.fighter--acting-now .fighter-portrait-inner')).toHaveCSS('animation-name','none');
      await shot(page,'cast-'+hero+'-'+portrait.id);
      await captureElementScreenshot(page,frames,'.fighter--speaking','crop-'+hero+'-'+portrait.id+'.png');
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
          const top = rect.top;
          const bottom = rect.bottom + (bubble ? 9 : 0);
          const card = el.getBoundingClientRect();
          return {fill:getComputedStyle(img).backgroundColor,
            inside:rect.left>=box.left && rect.right<=box.right && top>=card.top && bottom<=(bubble?box.top:box.bottom),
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
  await page.setViewportSize({width:1000,height:1200});
  await page.evaluate(cards=>{
    const review=document.createElement('div');
    review.className='arena';
    review.style.cssText='position:fixed;inset:0;background:#092e29;z-index:9999';
    const grid=document.createElement('div');
    grid.className='journal-duel arena-stage';
    grid.style.cssText='grid-template-columns:repeat(5,165px);max-width:865px;grid-template-rows:repeat(3,375px);margin:24px auto';
    grid.innerHTML=cards.map(card=>'<div class="duel-fighters" style="grid-area:auto;grid-template-columns:1fr">'+card+'</div>').join('');
    review.append(grid);
    document.body.append(review);
  },cards);
  const cast = page.locator('body > .arena .fighter-speech-bubble');
  await expect(cast).toHaveCount(15);
  for (const card of await cast.all()) await expect(card).toBeInViewport({ratio:1});
  await shot(page,'cast-review');
});

test('[Req 6-G, 13-E/G] pending stun, skipped action and lethal stun roll', async ({page,request})=>{
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  await page.route('**/api/battles/*', async r=>{
    const response = await r.fetch();
    const json = await response.json();
    const battle = json.data;
    const base = battle.events.find(e=>e.type==='action');
    const hit = {...base, actorSide:'left', targetSide:'right', stunned:true, damage:8, artifactAttribution:null};
    hit.state.right.stunned = true;
    hit.state.left.stunned = false;
    hit.state.right.currentHealth = 5;
    const pending = {type:'step_start', step:2, state:hit.state};
    const skipped = {type:'skip', step:2, actorSide:'right', state:structuredClone(hit.state)};
    skipped.state.right.stunned = false;
    const lethal = {...hit, step:2, state:structuredClone(skipped.state)};
    lethal.state.right.currentHealth = 0;
    battle.events = [hit,pending,skipped,lethal,{type:'battle_end',winnerSide:'left',state:lethal.state}];
    await r.fulfill({response,json});
  });
  const start = Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.goto('/replay/'+lastRound.battleId);
  const stage=page.locator('.arena-stage');
  const line=page.locator('.arena-event');
  await expect(line).toContainText('5 HP');
  const hit=await line.innerText();
  const next=async index=>{
    for(let i=0;i<100 && await stage.getAttribute('data-replay-index')!==String(index);i++) await page.clock.runFor(20);
    await expect(stage).toHaveAttribute('data-replay-index',String(index));
  };
  await next(1);
  await expect(line).toHaveText(hit);
  const badge=page.locator('.arena-stun[data-side=right]');
  await expect(badge).toHaveText(/Оглушение|Stun/);
  const rect=await badge.boundingBox();
  const image = await page.locator('.fighter--right img').boundingBox();
  expect(rect.y+rect.height).toBeLessThan(image.y);
  expect(rect.x).toBeGreaterThanOrEqual(image.x);
  expect(rect.x+rect.width).toBeLessThanOrEqual(image.x+image.width);
  await expect(line).toBeInViewport({ratio:1});
  await expect(page.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  await shot(page,'pending');
  await next(2);
  await expect(badge).toHaveCount(0);
  await expect(line).toContainText(/пропускает|skips/);
  await next(3);
  await expect(line).toContainText('0 HP');
  await expect(line).not.toContainText(/оглуш|stun/i);
  await expect(page.locator('.fighter-effect-pop--stun')).toBeHidden();
  await shot(page,'lethal');
  await page.locator('.arena-log-toggle').tap();
  await expect(line).not.toContainText(/оглуш|stun/i);
  await expect(page.locator('.arena-log button').first()).not.toContainText(/оглуш|stun/i);
});

test('[Req 13-B, 15-L] H10 Classic selection survives resume and Ready', async ({page,request})=>{
  await solo(page,request);
  await page.goto('/home');
  await page.getByTestId('field-menu').tap();
  await page.getByTestId('home-field-classic').tap();
  await page.getByTestId('home-resume-run').tap();
  await waitForPrepReady(page);
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.replay-layout .fighter-hp')).toHaveCount(2);
  await expect(page.locator('.app-header')).toBeVisible();
  await expect(page.locator('.arena, .workshop, canvas')).toHaveCount(0);
});

test('[Req 13-B/E/G] pause, change speeds and resume one replay interval', async ({page,request})=>{
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  const battle = await call('/api/battles/'+lastRound.battleId);
  const start = Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.goto('/replay/'+lastRound.battleId);
  expect(new URL(page.url()).search).toBe('');
  const stage = page.locator('.arena-stage');
  const line = stage.locator('button.arena-event');
  const speeds = stage.locator('.replay-speed-btn');
  await expect(line).toHaveAccessibleName(/^(Пауза|Pause)/);
  await line.press('Space');
  await expect(line).toBeFocused();
  await expect(line).toHaveAccessibleName(/^(Продолжить|Resume)/);
  for (const i of [1,2,0,2]) {
    await speeds.nth(i).tap();
    await expect(speeds.nth(i)).toHaveClass(/active/);
    await page.clock.runFor(2000);
    await expect(stage).toHaveAttribute('data-replay-index','0');
  }
  await line.tap();
  // Check the last millisecond before each tick at both production and CI speed.
  for (const [i,e] of battle.events.entries()) {
    await expect(stage).toHaveAttribute('data-replay-index',String(i));
    await expect(stage.locator('.arena-impact')).toHaveCount(Number(e.type==='action'));
    await expect(stage.locator('.fighter-effect-pop:visible')).toHaveCount(0);
    if (e.type==='action') {
      await expect(stage).toHaveAttribute('data-target',e.targetSide);
      await expect(stage.locator('.arena-impact')).toContainText('−'+e.damage+' HP');
    }
    await page.clock.runFor(intervalAt8x(battle.events.length,i)-1);
    await expect(stage).toHaveAttribute('data-replay-index',String(i));
    await page.clock.runFor(1);
  }
  await page.clock.runFor(2000);
  await expect(stage.locator('.arena-impact')).toHaveCount(0);
  await expect(line).toHaveCount(0);
});

test('[Req 6-G, 13-E/G] B3 hit before a pending skip keeps damage and stun separate', async ({page,request})=>{
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  await page.route('**/api/battles/*',async r=>{
    const response=await r.fetch(), json=await response.json();
    const base=json.data.events.find(e=>e.type==='action');
    // Initiative switches. The same side hits again before the skipped turn.
    const action=(targetSide,hp,stunned)=>{
      const actorSide=targetSide==='left'?'right':'left';
      const state=structuredClone(base.state);
      state[actorSide].stunned=false;
      Object.assign(state[targetSide],{currentHealth:hp,stunned:true});
      return {...base,actorSide,targetSide,state,stunned,damage:5,artifactAttribution:null};
    };
    json.data.events=['left','right'].flatMap(side=>{
      const hit=action(side,10,true);
      return [hit,{type:'step_start',step:2,state:hit.state},action(side,5,false),action(side,0,false)];
    });
    json.data.events.push({type:'battle_end',winnerSide:'left',state:json.data.events.at(-1).state});
    await r.fulfill({response,json});
  });
  const start=Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.setViewportSize({width:348,height:620});
  await page.goto('/replay/'+lastRound.battleId);
  const stage=page.locator('.arena-stage');
  await expect(stage).toBeVisible();
  await page.addStyleTag({content:'html {font-size:125% !important}'});
  await page.evaluate(()=>document.fonts.ready);
  for(const [index,side] of [[2,'left'],[6,'right']]){
    for(let i=0;i<100 && await stage.getAttribute('data-replay-index')!==String(index);i++) await page.clock.runFor(20);
    await expect(stage).toHaveAttribute('data-replay-index',String(index));
    const badge=stage.locator('.arena-stun[data-side='+side+']');
    for(const speed of [2,8]){
      await stage.locator('.replay-speed-btn').nth(speed===2?0:2).tap();
      await expect(stage).toHaveAttribute('data-fast',String(speed===8));
      const mark=stage.locator('.arena-impact');
      await expect(mark).toHaveText((side==='left'?'←':'→')+'−5 HP');
      await expect(badge).toHaveText(/Оглушение|Stun/);
      const a=await mark.boundingBox(), b=await badge.boundingBox();
      const img=await stage.locator('.fighter--hit img').boundingBox();
      expect(a.y+a.height).toBeLessThan(b.y);
      expect(b.y+b.height).toBeLessThan(img.y);
      for(const box of [a,b]){
        expect(box.x).toBeGreaterThanOrEqual(img.x);
        expect(box.x+box.width).toBeLessThanOrEqual(img.x+img.width);
      }
      await shot(page,'repeat-'+side+'-'+speed);
    }
    await page.clock.runFor(intervalAt8x(9,index));
    await expect(stage).toHaveAttribute('data-replay-index',String(index+1));
    await expect(stage.locator('.arena-stun,.fighter-status-badge:visible')).toHaveCount(0);
  }
});

// Use the normal H10 route, actual pilot bitmaps and unfiltered simulator timeline.
const sheetHashes = {
  thalla:'bee5ded74ddc60c2a793f6d33c0902b11d62128fd4a4dadd5cbd575896d5a38a',
  lomie:'51a991cb6b2c41c5791e9a484fbac40e081c4f2c00823f2676b197684b79ca7f'
};
async function duel(page, request, tagged=false) {
  const {call, route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  const battle = await call('/api/battles/'+lastRound.battleId);
  const fighter = (side, mushroomId, displayName, artifactId) => ({
    playerId:battle.snapshots[side].playerId, mushroomId, displayName,
    portraitId:'default',activePortrait:'default',
    loadout:{items:[{artifactId,x:0,y:0,width:1,height:1}]}
  });
  const snapshots = {
    left:fighter('left','thalla','Хранитель туманной чащи','spore_needle'),
    right:fighter('right','lomie','Собиратель звёздной росы','bark_plate')
  };
  if (tagged) {
    const item=(artifactId,x,width=1,height=1)=>({artifactId,x,y:0,width,height});
    snapshots.left.loadout.items=[item('burning_cap',0,2,2),item('reliquary_biostasis_seal',2)];
    snapshots.right.loadout.items=[item('void_cocoon_spore',0,1,2),item('bark_plate',1)];
  }
  const {events} = simulateBattle(snapshots,'seed-0');
  Object.assign(battle,{snapshots,events});
  await page.route('**/api/battles/*', r=>r.fulfill({json:{success:true,data:battle}}));
  const start = Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.goto('/replay/'+lastRound.battleId);
  await expect(page.locator('.arena-scene')).toBeVisible();
  for(const [side,id] of [['left','thalla'],['right','lomie']]) {
    const src=await page.locator('.arena-lane[data-side='+side+'] .arena-sprite')
      .evaluate(el=>getComputedStyle(el).backgroundImage.slice(5,-2));
    const response=await request.get(src);
    expect(createHash('sha256').update(await response.body()).digest('hex')).toBe(sheetHashes[id]);
  }
  return battle;
}

test('[Req 13-E/G] ARENA-1 seed-0 scene, breakdown and playback', async ({page,request})=>{
  const battle = await duel(page,request);
  const stage=page.locator('.arena-stage');
  const line=stage.locator('.arena-play');
  const scene=stage.locator('.arena-scene');
  const delay=()=>scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  const advance=async()=>page.clock.runFor(await delay());
  await advance();
  await advance();
  await expect(stage).toHaveAttribute('data-replay-index','2');
  expect(battle.events[2]).toMatchObject({damage:3,blockedDamage:10,targetSide:'right'});
  await expect(stage.locator('.fighter--right .fighter-hp')).toHaveText('122/125 HP');
  await expect(scene.locator('[data-side=right] .arena-loss')).toHaveText('−3');
  await expect(scene.locator('.arena-bonuses img')).toHaveCount(2);
  await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','none');
  for(const [width,height] of [[375,667],[320,568],[390,844],[1280,800],[1440,900]]) {
    await page.setViewportSize({width,height});
    await shot(page,'duel-'+width);
    const layout = await stage.evaluate(el=>{
      const rect = selector => el.querySelector(selector).getBoundingClientRect();
      const quote = rect('.arena-quote');
      const speaker = rect('[data-side=left] .arena-actor');
      const bounds = rect('.duel-fighters');
      const controls = [...el.querySelectorAll('button')].map(button=>button.getBoundingClientRect());
      return {
        separate: controls.every((box,i)=>box.width>=46 && box.height>=46 &&
          controls.slice(i+1).every(other=>box.right<=other.left || other.right<=box.left ||
            box.top>=other.bottom || other.top>=box.bottom)),
        aligned: Math.abs(quote.left+quote.width/2-speaker.left-speaker.width/2)<3,
        clear: quote.top>=bounds.bottom && quote.bottom+7<speaker.top,
        hud: [...el.querySelectorAll('.arena-role')].every(role=>{
          const box = role.getBoundingClientRect();
          const side = '.fighter--'+role.dataset.side;
          return box.bottom<=rect(side+' .fighter-hp-meter').top+1 &&
            box.top>=rect(side+' .fighter-name').bottom-1;
        })
      };
    });
    expect(layout).toEqual({separate:true,aligned:true,clear:true,hud:true});
    await expect(stage.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  }
  await page.setViewportSize({width:375,height:667});
  const toggle=stage.locator('.arena-hit');
  const details=stage.locator('.arena-history');
  await toggle.press('Enter');
  await expect(stage.locator('.arena-panel header button')).toBeFocused();
  await expect(details).toContainText('122');
  await expect(details).toContainText('10');
  await page.clock.runFor(3000);
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await shot(page,'duel-breakdown');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await stage.locator('.arena-bags-toggle').tap();
  await expect(details).toBeHidden();
  await expect(stage.locator('.arena-backpacks .artifact-inventory-grid')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await stage.locator('.arena-log-toggle').tap();
  await stage.locator('.arena-row').last().press('Enter');
  await stage.locator('.arena-seek').press('Enter');
  await expect(stage).toHaveAttribute('data-replay-index','0');
  await expect(details).toBeHidden();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await line.press('Space');
  for(let i=0;i<46;i++){
    const ms=await delay();
    await page.clock.runFor(ms-1);
    await expect(stage).toHaveAttribute('data-replay-index',String(i));
    await page.clock.runFor(1);
    if(i===1 && ms>=450) {
      await expect(scene).toHaveAttribute('data-motion','full');
      const actor=scene.locator('[data-action=attack] .arena-actor');
      await expect(actor).toHaveCSS('animation-name','arena-lunge');
      await line.evaluate(el=>el.blur());
      for (const [phase,frame] of [[.08,'wind'],[.46,'contact'],[.56,'recoil'],[.95,'return']]) {
        await scene.evaluate((el,time)=>{
          for(const animation of el.getAnimations({subtree:true})) {
            animation.pause();
            animation.currentTime=time;
          }
        },ms*phase);
        const pose=await scene.evaluate(el=>{
          const lane=name=>el.querySelector('[data-action='+name+']');
          const sprite=name=>getComputedStyle(lane(name).querySelector('.arena-sprite')).backgroundPositionX;
          const center=name=>lane(name).querySelector('.arena-actor').getBoundingClientRect().x;
          return [sprite('attack'),sprite('guard'),center('guard')-center('attack')];
        });
        expect(pose.slice(0,2)).toEqual({wind:['25%','0%'],contact:['50%','75%'],
          recoil:['50%','100%'],return:['0%','0%']}[frame]);
        await expect(scene.locator('.arena-loss span')).toHaveCSS('opacity',frame==='wind' ? '0' : '1');
        if(frame==='contact') expect(pose[2]).toBeLessThan(80);
        if(frame==='return') expect(pose[2]).toBeGreaterThan(150);
        await shot(page,'duel-'+frame);
      }
      await scene.evaluate((el,time)=>{
        for(const animation of el.getAnimations({subtree:true})) animation.currentTime=time;
      },ms*.45);
      await line.press('Enter');
      await expect(scene).toHaveAttribute('data-motion','still');
      await expect(stage).toHaveAttribute('data-replay-index','2');
      await expect(scene.locator('.arena-loss')).toHaveText('−3');
      await expect(scene.locator('.arena-loss span')).toHaveCSS('opacity','1');
      await shot(page,'duel-paused');
      await expect(actor).toHaveCSS('animation-name','none');
      await line.press('Space');
      await expect(actor).toHaveCSS('animation-name','none');
    }
    if(i===44) expect(await delay()).toBe(Math.max(50,Math.round(ms/2)));
  }
  await expect(page.getByTestId('replay-rewards')).toBeVisible();
});

test('[Req 13-E/G] ARENA-1 missing sheet or unsupported look keeps both portraits',async({page,request})=>{
  const battle=await duel(page,request);
  // A legacy look alias still identifies the approved pair.
  delete battle.snapshots.right.portraitId;
  await page.reload();
  await expect(page.locator('.arena-scene')).toBeVisible();

  const png=/\/assets\/lomie-[^/]+\.png$/;
  // Decodable, but a 512×256 field sheet cannot stand in for five 128px battle poses.
  await page.route(png,r=>r.fulfill({path:path.join(repoRoot,'web/src/home-field/dev/thalla-draft.png')}),{times:1});
  const replaced=page.waitForResponse(png);
  await page.reload();
  expect((await replaced).ok()).toBe(true);
  await expect(page.locator('.arena .fighter-portrait')).toHaveCount(2);
  await page.clock.runFor(replayMs);
  await expect(page.locator('.arena-event')).toBeVisible();
  await page.locator('.arena-event').tap();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-paused','true');
  await page.locator('.arena-log-toggle').tap();
  await expect(page.getByTestId('battle-log')).toBeVisible();
  await expect(page.locator('.arena-scene')).toHaveCount(0);

  await shot(page,'wrong-size-sheet-log');

  // Do not choose one fighter arbitrarily when a replay has conflicting IDs.
  Object.assign(battle.snapshots.left,{characterId:'thalla',mushroomId:'morra'});
  await page.reload();
  await expect(page.locator('.arena .fighter-portrait')).toHaveCount(2);
  await page.clock.runFor(replayMs);
  await expect(page.locator('.arena-event')).toBeVisible();
  await expect(page.locator('.arena-scene')).toHaveCount(0);
  await shot(page,'conflicting-fighter-ids');
  delete battle.snapshots.left.characterId;
  battle.snapshots.left.mushroomId='thalla';

  let misses=0;
  await page.route(png,r=>{misses++;return r.abort();});
  for(const portraitId of ['default','unknown',null]){
    Object.assign(battle.snapshots.right,{portraitId,activePortrait:portraitId});
    await page.reload();
    await expect(page.locator('.arena .fighter-portrait')).toHaveCount(2);
    await expect(page.locator('.arena-scene')).toHaveCount(0);
    expect(misses).toBe(1);
  }
  for(const [left,right] of [['lomie','thalla'],['thalla','thalla'],['lomie','lomie']]){
    for(const [side,mushroomId] of [['left',left],['right',right]]){
      Object.assign(battle.snapshots[side],{mushroomId,portraitId:'default',activePortrait:'default'});
    }
    await page.reload();
    await expect(page.locator('.arena .fighter-portrait')).toHaveCount(2);
    await expect(page.locator('.arena-scene')).toHaveCount(0);
    expect(misses).toBe(1);
  }
});

test('[Req 13-E] ARENA-1 speed changes, seek, settings and exit',async({page,request})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await duel(page,request);
  const stage=page.locator('.arena-stage');
  const scene=stage.locator('.arena-scene');
  const line=stage.locator('.arena-play');
  const speed=stage.locator('.replay-speed-btn');
  const delay=()=>scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  const base=await delay();
  expect(base).toBe(replayMs/2);
  await page.clock.runFor(base*2);
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await speed.nth(1).tap();
  await expect(scene).toHaveAttribute('data-motion','still');
  const short=await delay();
  expect(short).toBe(Math.max(50,Math.round(base/2)));
  await page.clock.runFor(short);
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await expect(scene).toHaveAttribute('data-motion',short<220?'still':'short');
  if(short>=220) await expect(scene.locator('[data-action=attack] .arena-actor')).toHaveCSS('animation-name','arena-feint');
  await speed.last().tap();
  await expect(scene).toHaveAttribute('data-motion','still');
  await page.clock.runFor(await delay());
  await expect(stage).toHaveAttribute('data-replay-index','4');
  await page.clock.runFor(await delay());
  await expect(stage).toHaveAttribute('data-replay-index','5');
  await expect(scene).toHaveAttribute('data-motion','still');
  await expect(scene.locator('.arena-hit')).toHaveText('−4');
  await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','none');
  await line.tap();
  await speed.first().tap();
  await stage.locator('.arena-log-toggle').tap();
  await stage.locator('.arena-row[data-event=action]').last().tap();
  await stage.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await expect(scene).toHaveAttribute('data-motion','still');
  await stage.locator('.arena-hit').tap();
  await expect(stage.locator('.arena-history')).toContainText('122');
  await expect(stage.locator('.arena-expanded')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await line.press('Enter');
  await page.clock.runFor(base-1);
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await page.goto('/home');
  await expect(page.locator('.arena')).toHaveCount(0);
});

test('[Req 13-E] ARENA-1 English, fast battle setting and reduced motion',async({page,request})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/bootstrap',async r=>{
    const response=await r.fetch();
    const json=await response.json();
    json.data.homeField.enabled=true;
    Object.assign(json.data.settings,{lang:'en',battleSpeed:'2x',replaySpeed:2,reducedMotion:true});
    await r.fulfill({response,json});
  });
  await page.setViewportSize({width:390,height:844});
  await duel(page,request);
  await page.addStyleTag({content:':root {--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;font-size:125% !important}'});
  const ms=Number(process.env.VITE_REPLAY_AUTOPLAY_FAST_MS || 180)/2;
  await page.clock.runFor(ms*2);
  const scene=page.locator('.arena-scene');
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','2');
  await expect(scene).toHaveAttribute('data-motion','still');
  await expect(page.locator('.arena header')).toContainText('Step 1');
  await expect(page.locator('.arena-hit')).toHaveAccessibleName(/Thalla attacks.*Lomie.*Block 10.*Damage 3 HP/);
  await expect(page.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  await shot(page,'duel-en');
});

test('[Req 12-B, 13-E] ARENA-2 actual challenge uses equipped default portraits',async({page,request})=>{
  const a=await createSession(request,{telegramId:11001,username:'duelist'});
  const b=await createSession(request,{telegramId:11002,username:'rival'});
  for(const [self,other,mushroomId] of [[a,b,'thalla'],[b,a,'lomie']]){
    await api(request,self.sessionKey,'/api/active-character','PUT',{mushroomId});
    const {player}=await api(request,other.sessionKey,'/api/bootstrap');
    await api(request,self.sessionKey,'/api/friends/add-by-code','POST',{friendCode:player.friendCode});
  }
  const invite=await api(request,a.sessionKey,'/api/game-run/challenge','POST',{friendPlayerId:b.player.id});
  const run=await api(request,b.sessionKey,'/api/friends/challenges/'+invite.id+'/accept','POST',{});
  const ready='/api/game-run/'+run.id+'/ready';
  await api(request,a.sessionKey,ready,'POST',{});
  const result=await api(request,b.sessionKey,ready,'POST',{});
  const battle=await api(request,a.sessionKey,'/api/battles/'+result.lastRound.battleId);
  const {left,right}=battle.snapshots;
  expect([left.mushroomId,right.mushroomId].sort()).toEqual(['lomie','thalla']);
  expect([left.portraitId,right.portraitId]).toEqual(['default','default']);
  await page.addInitScript(key=>localStorage.setItem('sessionKey',key),a.sessionKey);
  await page.goto('/game-run/'+run.id);
  // Challenge order follows generated participant IDs, not invite order.
  if(left.mushroomId==='thalla') await expect(page.locator('.arena-scene')).toBeVisible();
  else await expect(page.locator('.arena-stage .fighter')).toHaveCount(2);
  await page.locator('.arena-play,button.arena-event').tap();
  await shot(page,'duel-live-'+left.mushroomId);
});

test('[Req 13-B/C] ARENA-4 Ready entrance, reload, stopped poses and return to workshop',async({page,request})=>{
  await solo(page,request);
  let battle;
  await page.route('**/ready',async route=>{
    const response=await route.fetch();
    const json=await response.json();
    battle=json.data.battle;
    const {left,right}=battle.snapshots;
    Object.assign(right,{mushroomId:'lomie',characterId:'lomie',portraitId:'default',activePortrait:'default',
      imagePath:'/portraits/lomie/default.png'});
    battle.events=simulateBattle({left,right},'seed-0').events;
    await route.fulfill({response,json});
  });
  await page.route('**/api/battles/*', r=>r.fulfill({json:{success:true,data:battle}}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/prep');
  await waitForPrepReady(page);
  const start=Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.locator('.prep-ready-btn').tap();
  const scene=page.locator('.arena-scene');
  await expect(scene).toBeVisible();
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await expect(scene).toHaveAttribute('data-intro',String(ms>=220));
  if(ms>=220) await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','arena-arrive');
  await page.locator('.arena-play').tap();
  await expect(scene).toHaveAttribute('data-intro','false');
  await shot(page,'duel-live');
  await page.locator('.arena-play').tap();
  await expect(scene).toHaveAttribute('data-intro','false');
  await page.reload();
  await expect(scene).toHaveAttribute('data-intro','false');
  await page.locator('.replay-speed-btn').last().tap();
  await page.clock.runFor(30000);
  await expect(page.getByTestId('replay-rewards')).toBeVisible();
  await expect(page.locator('.round-sheet header button')).toBeFocused();
  await page.locator('.round-sheet header button').tap();
  const winner=battle.events.at(-1).winnerSide;
  await expect(scene.locator('[data-result=win]')).toHaveAttribute('data-side',winner);
  await expect(scene.locator('[data-result=loss] .arena-sprite')).toHaveCSS('background-position-x','100%');
  await shot(page,'duel-final');
  const controls=await page.locator('.arena-stage button:visible').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  for(const [i,r] of controls.entries()){
    for(const other of controls.slice(i+1))expect(r.right<=other.left || other.right<=r.left).toBe(true);
  }
  await page.locator('.arena-log-toggle').tap();
  await expect(page.locator('.arena-row')).toHaveCount(battle.events.length);
  await page.locator('.arena-row[data-event=action]').first().tap();
  await expect(page.locator('.arena-expanded')).toHaveCount(1);
  await expect(page.locator('.arena-seek,.arena-play,.arena-hit')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.arena-log-toggle')).toBeFocused();
  await page.getByTestId('restore-result').tap();
  await page.locator('.replay-result-button-full').tap();
  await waitForPrepReady(page);
});

test('[Req 6-K/L, 13-G] ARENA-3 block retaliates with freeze against the attacker',async({page,request})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const battle=await duel(page,request,true);
  const scene=page.locator('.arena-scene');
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await page.clock.runFor(ms*2);
  expect(battle.events[2]).toMatchObject({damage:6,blockedDamage:13,actorSide:'left',targetSide:'right'});
  const lane=side=>scene.locator('.arena-lane[data-side='+side+']');
  await expect(scene.locator('.arena-response')).toHaveText('Ломиэ · Спора Пустотного Кокона Заморозка при блоке · Цель — Тхалла');
  await expect(lane('right').locator('.arena-tags')).toHaveText('Ожог · Биостаз');
  await expect(scene.locator('.arena-bonuses img')).toHaveCount(4);
  if(ms>=450){
    await expect(lane('left').locator('svg')).toHaveAttribute('data-active','freeze');
    await expect(lane('right').locator('svg')).toHaveAttribute('data-active','contact guard burn biostasis');
    await scene.evaluate((el,time)=>{
      for(const animation of el.getAnimations({subtree:true})){
        animation.pause();
        animation.currentTime=time;
      }
    },ms*.58);
    await expect(lane('left').locator('[data-fx=freeze]')).toHaveCSS('opacity','1');
  }
  for(const [width,height] of [[375,667],[320,568],[1280,800]]){
    await page.setViewportSize({width,height});
    await shot(page,'effects-'+width);
    const loss=await scene.locator('.arena-loss').boundingBox();
    const armor=lane('right').locator('.arena-bonuses span');
    const before=await armor.first().boundingBox(), after=await armor.last().boundingBox();
    expect(before.x+before.width).toBeLessThanOrEqual(loss.x);
    expect(loss.x+loss.width).toBeLessThanOrEqual(after.x);
    await expect(page.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  }
  await page.setViewportSize({width:375,height:667});
  await page.locator('.arena-hit').tap();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);
  const details=page.locator('.arena-history');
  await expect(details).toContainText('125 → 119 HP');
  await expect(details.locator('[data-trigger=block]')).toContainText('Заморозка при блоке');
  await expect(details).toContainText('Шанс оглушения +9%');
  await page.keyboard.press('Escape');
  await page.locator('.arena-log-toggle').tap();
  const log=page.locator('.arena-row');
  await expect(log).toHaveCount(3);
  await expect(page.locator('.arena-expanded')).toHaveCount(0);
  await log.first().tap();
  await expect(details.locator('[data-trigger=block]')).toContainText('Заморозка при блоке');
  await log.last().tap();
  await expect(page.locator('.arena-expanded')).toHaveCount(1);
  await expect(log.first()).toHaveAttribute('aria-expanded','false');
  await page.keyboard.press('Escape');
  await page.locator('.arena-play').tap();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);
  await page.clock.runFor(ms);
  await expect(scene.locator('.arena-tags')).toHaveCount(0);
  await page.clock.runFor(ms*25);
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','28');
  await expect(lane('left').locator('.arena-talk strong')).toBeVisible();
  await page.clock.runFor(ms);
  await expect(lane('left').locator('.arena-talk strong')).toHaveCount(0);
  await expect(lane('left').locator('.arena-quote')).toBeVisible();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);

  const repeated=battle.events[2].artifactAttribution.armor;
  repeated.push({...repeated[1]});
  await page.reload();
  await expect(scene).toBeVisible();
  await page.clock.runFor(ms*2);
  await expect(lane('right').locator('.arena-bonuses b')).toHaveText('+1');
  await page.locator('.arena-hit').tap();
  await expect(details.getByAltText('Кора-Пластина')).toHaveCount(2);
});

test('[Req 6-H, 13-B] ARENA-4 use recorded step-cap winner and draw on reload',async({page,request})=>{
  const battle=await duel(page,request);
  const scene=page.locator('.arena-scene');
  const end=battle.events.at(-1);
  const start=battle.events[0];
  for(const winnerSide of ['right',null]){
    battle.events=[start,{...end,winnerSide,endReason:'step_cap',step:150,state:start.state}];
    await page.reload();
    await expect(scene).toBeVisible();
    await page.clock.runFor(1000);
    await expect(page.getByTestId('replay-rewards')).toBeVisible();
    await page.locator('.round-sheet header button').tap();
    if(winnerSide) await expect(scene.locator('[data-result=win]')).toHaveAttribute('data-side',winnerSide);
    else await expect(scene.locator('[data-result=draw]')).toHaveCount(2);
  }
});

for (const lang of ['ru','en']) {
  test('[Req 6-L, 13-G] ARENA-3 visible block source in scene and first log row · '+lang,async({page,request})=>{
    await page.addInitScript(locale=>localStorage.setItem('mushroomPreferredLang',locale),lang);
    await duel(page,request,true);
    const scene=page.locator('.arena-scene');
    const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
    await page.clock.runFor(ms*2);
    await page.locator('.arena-play').tap();
    await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-safe-area-inset-right:4px}'});
    const response=scene.locator('.arena-response');
    const expected=lang==='ru'?'Ломиэ · Спора Пустотного Кокона Заморозка при блоке · Цель — Тхалла':'Lomie · Void Cocoon Spore Freeze on block · Target — Thalla';
    await expect(response).toHaveText(expected);
    for(const [width,height] of [[320,568],[375,667],[390,844],[1280,800]]){
      await page.setViewportSize({width,height});
      await shot(page,lang+width);
      await expect(scene).not.toContainText(/[←→›]/);
      await expect(scene.locator('.arena-hit')).toHaveText('−6');
      await expect(scene.locator('.arena-hit')).toHaveAccessibleName(lang==='ru'
        ? /Тхалла атакует.*Ломиэ.*Блок 13.*Урон 6 HP.*Спора/s
        : /Thalla attacks.*Lomie.*Block 13.*Damage 6 HP.*Spore/s);
      const buttons=await page.locator('.arena-play,.arena-stage .replay-speed-btn,.arena-log-toggle,.arena-bags-toggle').evaluateAll(nodes=>
        nodes.map(n=>{
          const r=n.getBoundingClientRect();
          return [r.x,r.y,r.width,r.height,n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];
        }).sort((a,b)=>a[0]-b[0]));
      expect(buttons).toHaveLength(6);
      for(const [,y,w,h,reachable] of buttons){
        expect(reachable).toBe(true);
        expect(Math.min(w,h)).toBeGreaterThanOrEqual(46);
        expect(y+h/2).toBeCloseTo(buttons[0][1]+buttons[0][3]/2);
      }
      await expect(response).toBeInViewport({ratio:1});
      const caption = await response.boundingBox();
      const quote = await scene.locator('.arena-quote').boundingBox();
      expect(quote.y - caption.y - caption.height).toBeLessThanOrEqual(24);
      const boxes=await page.locator('.arena-hud,.arena-response,.arena-tags,.arena-quote,.arena-bonuses > span,.arena-loss,.arena-actor,.arena-stage button:visible').evaluateAll(nodes=>nodes.map(el=>{
        const {left,right,top,bottom}=el.getBoundingClientRect();
        return {name:el.className,left,right,top,bottom};
      }));
      for(const [i,box] of boxes.entries()){
        expect(box.top,box.name).toBeGreaterThanOrEqual(24);
        expect(box.bottom,box.name).toBeLessThanOrEqual(height-12);
        for(const other of boxes.slice(i+1)){
          expect(box.right<=other.left || box.left>=other.right || box.bottom<=other.top || box.top>=other.bottom,
            box.name+' vs '+other.name).toBe(true);
        }
      }
      for(const panel of ['log','hit','bags']){
        const origin=page.locator(panel==='hit'?'.arena-hit':'.arena-'+panel+'-toggle');
        const dialog=page.locator('.arena-panel');
        const before=await page.evaluate(()=>scrollY);
        await origin.tap();
        await expect(dialog.locator('header button')).toBeFocused();
        await shot(page,lang+width+'-'+panel);
        await expect(dialog).toBeInViewport({ratio:1});
        if(panel==='hit'){
          const text=await dialog.innerText();
          expect(text).not.toMatch(/ЖАР|УЗЫ|ИНЕЙ|BIND|FROST/);
          const counter=dialog.locator('[data-trigger=block]');
          await expect(counter).toContainText(lang==='ru'?'Заморозка при блоке':'Freeze on block');
          await expect(counter.locator('img')).toHaveCount(3);
          expect(await counter.locator('img').evaluateAll(imgs=>imgs.map(img=>img.alt))).toEqual(
            lang==='ru'?['Ломиэ','Спора Пустотного Кокона','Тхалла']:['Lomie','Void Cocoon Spore','Thalla']);
          await expect(dialog.locator('.arena-gear')).toHaveCount(4);
          await expect(dialog.locator('.arena-row[data-event=action] .log-face')).toHaveCount(2);
          expect(await dialog.locator('img').evaluateAll(imgs=>imgs.every(img=>img.naturalWidth>0))).toBe(true);
          expect(await dialog.locator('article').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
          expect(text.match(/−6 HP/g)).toHaveLength(1);
          await expect(counter).toBeInViewport({ratio:1});
          expect(text.indexOf(lang==='ru'?'Заморозка':'Freeze')).toBeLessThan(text.indexOf(lang==='ru'?'Урон +8':'Damage +8'));
        }else if(panel==='log'){
          await expect(dialog.locator('.arena-expanded')).toHaveCount(0);
        }else{
          await expect(dialog.locator('.artifact-inventory-grid')).toHaveCount(1);
          await expect(dialog.locator('.bag-switch button')).toHaveCount(2);
          await expect(dialog.locator('.artifact-piece-wrap')).toHaveCount(2);
          await expect(dialog.locator('.bag-view button, [draggable=true]')).toHaveCount(0);
          expect(await dialog.locator('article').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
        }
        expect(await page.evaluate(()=>scrollY)).toBe(before);
        await dialog.locator('header button').tap();
        await expect(origin).toBeFocused();
        expect(await page.evaluate(()=>scrollY)).toBe(before);
      }
    }
  });
}

test('[Req 13-E/G] ARENA-3 read-only inventory masks, rotation and modal Back controls', async ({page,request})=>{
  const battle=await duel(page,request,true);
  for (const [side, snapshot] of Object.entries(battle.snapshots)) {
    const items=snapshot.loadout.items;
    items.unshift({id:side+'-starter',artifactId:'starter_bag',active:true,x:0,y:0,width:3,height:3});
    items.push({id:side+'-extra',artifactId:'trefoil_sack',active:true,x:3,y:0,width:2,height:3,rotated:1});
    for (const [artifactId,x,y] of [['moss_ring',4,0],['spore_needle',3,1],['bark_plate',4,2]]) {
      items.push({id:side+'-extra-'+y,artifactId,x,y,width:1,height:1});
    }
  }
  Object.assign(battle.snapshots.right.loadout.items[1],{x:1,y:2,width:2,height:1,rotated:1});
  battle.events=simulateBattle(battle.snapshots,'seed-0').events;
  await page.reload();
  await expect(page.locator('.arena-scene')).toBeVisible();
  await page.evaluate(()=>{
    const handlers=new Set();
    window.Telegram={WebApp:{BackButton:{
      show(){this.visible=true;}, hide(){this.visible=false;},
      onClick(fn){handlers.add(fn);}, offClick(fn){handlers.delete(fn);},
      tap(){for(const fn of handlers)fn();}, count(){return handlers.size;}
    }}};
  });
  const stage=page.locator('.arena-stage');
  const bags=page.locator('.arena-bags-toggle');
  const dialog=page.locator('.arena-panel');
  await stage.locator('.replay-speed-btn').nth(1).tap();
  for(const [width,height] of [[320,568],[1280,800]]){
    await page.setViewportSize({width,height});
    await bags.tap();
    await expect(stage).toHaveAttribute('data-paused','true');
    await page.clock.runFor(2500);
    await expect(stage).toHaveAttribute('data-replay-index','0');
    await expect(stage.locator('.replay-speed-btn--active')).toHaveText('4×');
    await shot(page,'inventory-'+width);
    for(const side of ['left','right']){
      const tab=dialog.locator('.bag-switch button').nth(side==='left'?0:1);
      await tab.tap();
      await expect(tab).toHaveAttribute('aria-pressed','true');
      await expect(dialog.locator('.bag-switch [aria-pressed=true]')).toHaveCount(1);
      await expect(dialog.locator('p')).toHaveText(side==='left' ? '5 предметов · Занято 8 из 13' : '5 предметов · Занято 6 из 13');
      await expect(dialog).toHaveCSS('border-radius','22px');
      await expect(dialog).toHaveCSS('border-style','solid');
      await expect(dialog).toHaveCSS('overflow','hidden');
      await shot(page,'inventory-'+side+'-'+width);
      const grid=dialog.locator('[data-side='+side+'] .artifact-grid-board--inventory');
      await expect(grid).toBeInViewport({ratio:1});
      const box=await grid.locator('.artifact-grid-background').boundingBox();
      const panel=await dialog.boundingBox();
      expect(Math.abs(box.x+box.width/2-panel.x-panel.width/2)).toBeLessThan(2);
      expect(box.width).toBeGreaterThanOrEqual(width===320?240:300);
      expect(box.width).toBeLessThan(panel.width);
      // The same inventory uses the workshop palette even outside .prep-screen.
      const base=grid.locator('.artifact-grid-cell--base-inv');
      await expect(base.first()).toHaveCSS('border-radius','8px');
      await expect(base.and(grid.locator('.artifact-grid-cell--occupied')).first()).toHaveCSS('background-image',/rgb\(236, 198, 136\)/);
      await expect(grid.locator('.artifact-grid-cell--base-inv:not(.artifact-grid-cell--occupied)').first()).toHaveCSS('background-image',/rgb\(70, 99, 106\)/);
      await expect(grid.locator('.artifact-grid-cell--bag').first()).toHaveCSS('border-style','solid');
      await expect(grid.locator('.artifact-grid-cell--base-inv')).toHaveCount(9);
      await expect(grid.locator('.artifact-grid-cell--bag')).toHaveCount(4);
      await expect(grid.locator('.artifact-piece-wrap')).toHaveCount(5);
      await expect(grid.locator('button,[draggable=true]')).toHaveCount(0);
    }
    const piece=dialog.locator('.artifact-piece-wrap[data-artifact-id=void_cocoon_spore]');
    for(const [key,value] of Object.entries({x:1,y:2,width:2,height:1})){
      await expect(piece).toHaveAttribute('data-artifact-'+key,String(value));
    }
    await expect(piece.locator('.artifact-figure-bitmap--rotated')).toHaveCount(1);

    expect(await page.evaluate(()=>window.Telegram.WebApp.BackButton.visible)).toBe(true);
    if(width===320) await page.evaluate(()=>window.Telegram.WebApp.BackButton.tap());
    else await page.goBack();
    await expect(bags).toBeFocused();
    expect(await page.evaluate(()=>window.Telegram.WebApp.BackButton.count())).toBe(0);
    await page.clock.runFor(2000);
    await expect(stage).toHaveAttribute('data-replay-index','0');
    await stage.locator('.arena-play').tap();
  }
});

test('[Req 13-E] ARENA-3 playback stays gold on touch, keyboard focus and pressed states', async ({page,request})=>{
  await duel(page,request,true);
  await page.setViewportSize({width:320,height:568});
  const play=page.locator('.arena-play');
  const gold=async()=>{
    await expect(play).toHaveCSS('color','rgb(53, 33, 13)');
    await expect(play).toHaveCSS('background-image',/linear-gradient/);
  };
  await gold();
  await play.tap();
  await expect(play).toHaveText('▶');
  await gold();
  await play.hover();
  await gold();
  await page.mouse.down();
  await gold();
  await page.mouse.up();
  await expect(play).toHaveText('Ⅱ');
  await gold();
  await play.press('Space');
  await expect(play).toHaveCSS('outline-style','solid');
  await gold();
  await shot(page,'keyboard-320');
});

test('[Req 13-E/G] ARENA-5 mirrored block, skip, exact event and focus after seek',async({page,request})=>{
  const battle=await duel(page,request);
  const [start,step,hit]=battle.events;
  const block={...hit,actorSide:'right',targetSide:'left',damage:0,blockedDamage:13,
    artifactAttribution:null,effectTags:[],state:structuredClone(hit.state)};
  const skip={type:'skip',step:2,actorSide:'left',state:structuredClone(block.state)};
  block.stunned=true;
  block.state.left.stunned=true;
  skip.state.left.stunned=false;
  battle.events=[start,step,hit,block,skip,battle.events.at(-1)];
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.reload();
  const scene=page.locator('.arena-scene');
  const stage=page.locator('.arena-stage');
  const result=scene.locator('.arena-hit');
  const book=page.locator('.arena-log-toggle');
  const play=page.locator('.arena-play');
  await expect(scene).toBeVisible();
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await expect(result).toHaveCount(0);
  await page.clock.runFor(ms);
  await expect(result).toHaveCount(0);
  await page.clock.runFor(ms*2);
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await expect(scene.locator('[data-side=left] .arena-hit')).toHaveText('Блок');
  await expect(result).toHaveAccessibleName(/Ломиэ атакует.*Тхалла.*Блок 13.*Урон 0 HP.*Оглушение/);
  await expect(scene.locator('[data-side=left] .arena-talk strong')).toBeVisible();
  await expect(scene.locator('[data-action=block] .arena-actor')).toHaveCSS('animation-name','none');
  if(ms>=450){
    await scene.evaluate((el,time)=>{
      for(const animation of el.getAnimations({subtree:true})){
        animation.pause();
        animation.currentTime=time;
      }
    },ms*.52);
    await expect(scene.locator('[data-action=block] .arena-sprite')).toHaveCSS('background-position-x','75%');
    await expect(scene.locator('[data-action=block] svg')).toHaveAttribute('data-active','guard');
    expect(await scene.locator('[data-action=attack] .arena-actor').evaluate(el=>
      new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(-80);
  }
  await shot(page,'mirrored-block');
  await page.clock.runFor(ms);
  await expect(result).toHaveAccessibleName(/Тхалла пропускает/);
  await expect(scene.locator('[data-action=idle]')).toHaveCount(2);
  await expect(scene.locator('.arena-loss')).toHaveCount(0);
  await shot(page,'skip-result');
  await result.press('Space');
  const current=page.locator('.arena-row[aria-expanded=true]');
  await expect(current).toHaveAttribute('data-event','skip');
  await expect(current).toHaveAttribute('aria-current','true');
  await page.locator('.arena-row[data-event=action]').first().tap();
  await page.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await expect(result).toBeFocused();
  await expect(scene).toHaveAttribute('data-motion','still');
  await result.press('Enter');
  await expect(current).toHaveAttribute('aria-current','true');
  await expect(current).toContainText('Блок 13');
  await page.locator('.arena-row').last().tap();
  await page.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','0');
  await expect(result).toHaveCount(0);
  await expect(book).toBeFocused();
  await expect(play).toHaveText('▶');
  expect(await page.evaluate(()=>scrollY)).toBe(0);
});
