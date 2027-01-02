import { settledReadyResponse } from './e2e-helpers.js';
import { overrideField } from './qa-conditions.js';
import { replayLongBattleSpeedBoost } from '@microwavedev/backpack-game-core/client-view-model';
import { createHash } from 'node:crypto';
import { mushrooms, PORTRAIT_VARIANTS } from '../../app/server/game-data.js';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const replayMs = Number(process.env.VITE_REPLAY_AUTOPLAY_MS || 320);
const intervalAt8x = (count, index) => Math.max(50, Math.round(replayMs / (8 * replayLongBattleSpeedBoost(count, index))));
const frames = path.join(repoRoot, process.env.ARENA_SHOTS || 'tmp/arena-frames');
async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, frames, name + '.png', { fullPage:false, preserveScroll:true, description:'H10 arena ' + name });
}

test.use({ hasTouch:true, viewport:{ width:375, height:667 } });
test.beforeEach(async ({page, request}) => {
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
  page.on('request',r=>{if(r.url().endsWith('/ready') && !r.postDataJSON()?.reactionId) ready++;});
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
    const boxes = await page.locator('.arena header,.arena-face,.fighter-hp,.arena button:visible').evaluateAll(nodes=>nodes.map(el=>{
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
  for (let i=0; i<80 && !(await page.locator('.arena-loss').count()); i++) await page.clock.runFor(40);
  await expect(page.locator('.arena-loss')).toBeVisible();
  await expect(speed.first()).toHaveCSS('color','rgb(255, 243, 191)');
  await page.locator('.arena-bags-toggle').tap();
  await expect(page.locator('.bag-switch button')).toHaveCount(2);
  await shot(page,'bags');
  await page.keyboard.press('Escape');
  await page.locator('.arena-log-toggle').tap();
  await expect(page.getByTestId('battle-log')).toBeInViewport();
  await expect(page.locator('.arena-backpacks')).toHaveCount(0);
  await shot(page,'log');
  await page.locator('.turn-stamp select').selectOption('0');
  await page.locator('.arena-seek').press('Enter');
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','0');
  await page.locator('.arena-play').tap();
  await page.clock.resume();
  await speed.last().tap();
  await expect(speed.last()).toHaveClass(/active/);
  await expect(page.getByTestId('replay-rewards')).toHaveCount(1,{timeout:30000});
  const next=page.locator('.replay-result-button-full');
  await expect(next).toHaveText(/В мастерскую|To workshop/);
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
  // Retry restores the saved speed. Tapping the active 8× button selects 1×.
  await expect(page.locator('.replay-speed-btn--active')).toHaveText('8×');
  const home = page.locator('.arena .replay-result-button-full');
  await expect(home).toHaveText(/Home|Домой/,{timeout:30000});
  await expect(page.getByTestId('replay-rewards')).toHaveCount(0);
  await shot(page,'standalone-home');
  await home.tap();
  await expect(page.getByTestId('home-field-stage')).toBeVisible();
});

for (const art of ['sheets', 'portraits']) {
  test('[Req 13-E/G] H10 configured cast, mirrored hits, skip and legacy attribution · '+art,
    async ({page,request}) => checkCast(page, request, art));
}

async function checkCast(page, request, art) {
  const {call,route} = await solo(page,request);
  const {lastRound} = await call(route+'/ready','POST',{});
  const {progression} = await call('/api/bootstrap');
  const url = '/replay/'+lastRound.battleId;
  const heroes = Object.keys(PORTRAIT_VARIANTS);
  if (art === 'portraits') {
    await page.route(new RegExp('/assets/('+heroes.join('|')+')-[^/]+[.]webp$'), route => route.abort());
  }
  let actor, hero, portrait, skip = false;
  await page.route('**/api/battles/*', async r=>{
    const response = await r.fetch();
    const json = await response.json();
    const battle = json.data;
    const action = battle.events.find(e=>e.type==='action');
    const target = actor === 'left' ? 'right' : 'left';
    for (const snapshot of Object.values(battle.snapshots)) {
      Object.assign(snapshot,{characterId:hero,mushroomId:hero,activePortrait:portrait.id,portraitId:portrait.id,imagePath:portrait.path});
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

  let count = 0;
  for (const id of heroes) {
    hero = id;
    for (const look of progression[id].portraits) {
      portrait=look;
      actor = count++ % 2 ? 'left' : 'right';
      await page.goto(url);
      const stage=page.locator('.arena-stage');
      await expect(stage).toHaveAttribute('data-art',art);
      await page.addStyleTag({content:'html {font-size:125% !important}'});
      await page.evaluate(()=>document.fonts.ready);
      const speaker=stage.locator('.arena-lane[data-side='+actor+']');
      const target=stage.locator('.arena-lane:not([data-side='+actor+'])');
      for (const face of await stage.locator('.arena-face img').all()) {
        await expect(face).toHaveAttribute('src',portrait.path);
      }
      await expect(stage.locator('.arena-face img')).toHaveCount(2);
      if (portrait.id==='1') {
        const zoom=await stage.locator('.arena-face').first().evaluate(face=>
          face.querySelector('img').getBoundingClientRect().width / face.getBoundingClientRect().width);
        expect(zoom).toBeCloseTo(1.6,1);
        if (art==='portraits') await expect(speaker.locator('.arena-sprite')).toHaveCSS('background-position','50% 50%');
      }
      await expect(speaker).toHaveAttribute('data-action','attack');
      await expect(target.locator('.arena-loss')).toHaveText('−12');
      await expect(target.locator('.arena-loss')).toHaveAccessibleName(/Блок 3|Block 3/);
      await expect(target.locator('.arena-stunned')).toBeVisible();
      await expect(stage.locator('.arena-bonuses > button')).toHaveCount(0);
      const clear=await stage.evaluate(el=>{
        const box=(root,sel)=>root.querySelector(sel).getBoundingClientRect();
        const hud=box(el,'.duel-fighters');
        return [...el.querySelectorAll('.arena-lane')].every(lane=>{
          const outcome=box(lane,'.arena-outcome'), actor=box(lane,'.arena-actor');
          const tags=box(lane,'.arena-tags');
          return hud.bottom<=outcome.top+1 && outcome.bottom<=tags.top && tags.bottom<=actor.top &&
            Math.abs(tags.left+tags.width/2-actor.left-actor.width/2)<3;
        }) && [...el.querySelectorAll('.arena-hud')].every(card=>{
          const face=box(card,'.arena-face'), name=box(card,'.fighter-name'), hp=box(card,'.fighter-hp');
          return name.bottom<=hp.top+1 && (face.right<=name.left || face.left>=name.right);
        });
      });
      expect(clear).toBe(true);
      await shot(page,art+'-cast-'+hero+'-'+portrait.id);
    }
  }
  expect(count).toBe(16);
  skip = true;
  for(actor of ['left','right']){
    await page.goto(url);
    await expect(page.locator('.arena-lane[data-side='+actor+'] button.arena-quote')).toBeVisible();
    await expect(page.locator('.arena-loss')).toHaveCount(0);
    await shot(page,art+'-skip-'+actor);
  }
}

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
  await expect(stage).toHaveAttribute('data-art',/^(sheets|portraits)$/);
  const hp=stage.locator('.fighter--right .fighter-hp');
  await expect(hp).toHaveText(/^5\//);
  const next=async index=>{
    for(let i=0;i<100 && await stage.getAttribute('data-replay-index')!==String(index);i++) await page.clock.runFor(20);
    await expect(stage).toHaveAttribute('data-replay-index',String(index));
  };
  await next(1);
  await expect(hp).toHaveText(/^5\//);
  const badge=stage.locator('.arena-lane[data-side=right] .arena-stunned');
  await expect(badge).toHaveAccessibleName(/Оглушение|Stun/);
  await expect(stage.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  await shot(page,'pending');
  await next(2);
  await expect(badge).toHaveCount(0);
  await expect(stage.locator('.arena-hit')).toHaveAccessibleName(/пропускает|skips/);
  await next(3);
  await expect(hp).toHaveText(/^0\//,{useInnerText:true});
  await expect(badge).toHaveCount(0);
  await expect(stage.locator('.arena-hit')).not.toHaveAccessibleName(/оглуш|stun/i);
  await shot(page,'lethal');
  await stage.locator('.arena-log-toggle').tap();
  await expect(stage.locator('.arena-expanded')).not.toContainText(/оглуш|stun/i);
});

test('[Req 13-B, 15-L] H10 static field keeps Workshop and Arena on resume and Ready', async ({page,request})=>{
  await solo(page,request);
  await page.route('**/api/bootstrap',async route=>{
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { forceFallback: true });
    await route.fulfill({response,json});
  });
  await page.goto('/home');
  await expect(page.getByTestId('field-static')).toBeVisible();
  await page.getByTestId('field-action').tap();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  await expect(page.locator('.workshop')).toBeVisible();
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  await expect(page.locator('.arena-stage')).toBeVisible();
  await expect(page.locator('.app-header:visible, .workshop, canvas')).toHaveCount(0);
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
  const line = stage.locator('.arena-play');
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
    await expect(stage.locator('.arena-loss')).toHaveCount(Number(e.type==='action'));
    await expect(stage.locator('.fighter-effect-pop:visible')).toHaveCount(0);
    if (e.type==='action') {
      await expect(stage).toHaveAttribute('data-target',e.targetSide);
      await expect(stage.locator('.arena-loss')).toContainText(e.damage?'−'+e.damage:String(e.blockedDamage || 0));
    }
    await page.clock.runFor(intervalAt8x(battle.events.length,i)-1);
    await expect(stage).toHaveAttribute('data-replay-index',String(i));
    await page.clock.runFor(1);
  }
  await page.clock.runFor(2000);
  await expect(stage.locator('.arena-loss')).toHaveCount(0);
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
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/replay/'+lastRound.battleId);
  const stage=page.locator('.arena-stage');
  await expect(stage).toHaveAttribute('data-art',/^(sheets|portraits)$/);
  await page.addStyleTag({content:'html {font-size:125% !important}'});
  await page.evaluate(()=>document.fonts.ready);
  for(const [index,side] of [[2,'left'],[6,'right']]){
    for(let i=0;i<100 && await stage.getAttribute('data-replay-index')!==String(index);i++) await page.clock.runFor(20);
    await expect(stage).toHaveAttribute('data-replay-index',String(index));
    const badge=stage.locator('.arena-lane[data-side='+side+'] .arena-stunned');
    // The target was already stunned. A second hit must not hide that badge.
    await expect(badge).toHaveCSS('opacity','1');
    await expect(badge).toHaveCSS('animation-name','none');
    for(const speed of [2,8]){
      await stage.locator('.replay-speed-btn').nth(speed===2?0:2).tap();
      await expect(stage).toHaveAttribute('data-fast',String(speed===8));
      const mark=stage.locator('.arena-loss');
      await expect(mark).toHaveText('−5');
      await expect(badge).toHaveAccessibleName(/Оглушение|Stun/);
      const a=await mark.boundingBox(), b=await badge.boundingBox();
      const img=await stage.locator('.arena-lane[data-side='+side+'] .arena-actor').boundingBox();
      expect(a.y+a.height).toBeLessThanOrEqual(b.y);
      expect(b.y+b.height).toBeLessThanOrEqual(img.y);
      await shot(page,'repeat-'+side+'-'+speed);
    }
    await badge.tap();
    await expect(stage.locator('.arena-expanded')).toContainText(/Оглушение|Stun/);
    await expect(stage.locator('.arena-expanded')).not.toHaveAttribute('aria-current','true');
    await page.keyboard.press('Escape');
    await expect(badge).toBeFocused();
    await stage.locator('.arena-play').tap();
    await page.clock.runFor(intervalAt8x(9,index));
    await expect(stage).toHaveAttribute('data-replay-index',String(index+1));
    await expect(stage.locator('.arena-stunned,.fighter-status-badge:visible')).toHaveCount(0);
  }
});

// Use the normal H10 route, actual pilot bitmaps and unfiltered simulator timeline.
const sheetHashes = {
  thalla:'29ceb08a1d8efc7532dcae7513c76cc40ce34f45fc95b6b80a180213f4bafe67',
  lomie:'15fa336a9a365c974e724284679ef28ec99f29e712b1469d94ceb8f00f4f0cef'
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
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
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
  expect(battle.events[2]).toMatchObject({damage:4,blockedDamage:10,targetSide:'right'});
  const hp=stage.locator('.fighter--right .fighter-hp');
  const fill=stage.locator('.fighter--right .fighter-hp-meter > span:last-child');
  const trail=stage.locator('.fighter--right .arena-hp-trail');
  await expect(hp).toHaveText('121/125 HP',{useInnerText:true});
  await expect(scene.locator('[data-side=right] .arena-loss')).toHaveText('−4');
  await expect(scene.locator('.arena-bonuses img')).toHaveCount(2);
  await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','none');
  for(const [width,height] of [[375,667],[320,568],[390,844],[1280,800],[1440,900]]) {
    await page.setViewportSize({width,height});
    await shot(page,'duel-'+width);
    const layout = await stage.evaluate(el=>{
      const rect = selector => el.querySelector(selector).getBoundingClientRect();
      const items = rect('[data-side=left] .arena-bonuses');
      const speaker = rect('[data-side=left] .arena-actor');
      const bounds = rect('.duel-fighters');
      const controls = [...el.querySelectorAll('button')].map(button=>button.getBoundingClientRect());
      return {
        separate: controls.every((box,i)=>box.width>=46 && box.height>=46 &&
          controls.slice(i+1).every(other=>box.right<=other.left || other.right<=box.left ||
            box.top>=other.bottom || other.top>=box.bottom)),
        aligned: Math.abs(items.left+items.width/2-speaker.left-speaker.width/2)<3,
        clear: items.top>=bounds.bottom && items.bottom+7<speaker.top,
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
  await expect(details).toContainText('121');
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
  await stage.locator('.turn-stamp select').selectOption('0');
  await stage.locator('.arena-seek').press('Enter');
  await expect(stage).toHaveAttribute('data-replay-index','0');
  await expect(details).toBeHidden();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await line.press('Space');
  const at=msIntoHit=>stage.evaluate((el,time)=>{
    for(const animation of el.getAnimations({subtree:true})) {
      animation.pause();
      animation.currentTime=time;
    }
  },msIntoHit);
  for(let i=0;i<46;i++){
    const ms=await delay();
    await page.clock.runFor(ms-1);
    await expect(stage).toHaveAttribute('data-replay-index',String(i));
    await page.clock.runFor(1);
    if(i===0 && ms>=450) {
      await expect(page.locator('.arena-full > div > header span')).toHaveCSS('animation-name','arena-turn');
    }
    if(i===1 && ms<450) {
      await expect(hp).toHaveText('121/125 HP');
      await expect(trail).toHaveCount(0);
    }
    if(i===1 && ms>=450) {
      await expect(scene).toHaveAttribute('data-motion','full');
      const actor=scene.locator('[data-action=attack] .arena-actor');
      await expect(actor).toHaveCSS('animation-name','arena-lunge');
      await line.evaluate(el=>el.blur());
      for (const [time,frame] of [[ms*.08,'wind'],[ms*.4-1],[ms*.4],[ms*.46,'contact'],[ms*.56,'recoil'],[ms*.95,'return']]) {
        await at(time);
        const before=time<ms*.4;
        const loss=scene.locator('.arena-loss');
        await expect(loss).toHaveCSS('visibility',before?'hidden':'visible');
        expect(await loss.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })).toBe(!before);
        const block=scene.locator('.arena-block');
        await expect(block).toHaveText('10');
        await expect(block).toHaveCSS('visibility',before?'hidden':'visible');
        await expect(scene.locator('.arena-loss span')).toHaveCSS('opacity',before?'0':'1');
        await expect(scene.locator('[data-side=right] .arena-bonuses')).toHaveCSS('opacity',frame==='wind'?'0':'1');
        await expect(hp).toHaveText(before?'125/125 HP':'121/125 HP',{useInnerText:true});
        const fraction=await fill.evaluate(el=>el.getBoundingClientRect().width/el.parentElement.getBoundingClientRect().width);
        expect(fraction).toBeCloseTo(before?1:121/125,3);
        if(before || frame==='return') await expect(trail).toHaveCSS('opacity','0');
        if(time===ms*.4) {
          await expect(trail).toHaveCSS('opacity','1');
          expect((await trail.boundingBox()).width).toBeGreaterThan((await fill.boundingBox()).width);
        }
        if(!frame) continue;
        const pose=await scene.evaluate(el=>{
          const lane=name=>el.querySelector('[data-action='+name+']');
          const sprite=name=>getComputedStyle(lane(name).querySelector('.arena-sprite')).backgroundPositionX;
          const actor=name=>lane(name).querySelector('.arena-actor').getBoundingClientRect();
          const attacker=actor('attack');
          return [sprite('attack'),sprite('guard'),actor('guard').x-attacker.x,attacker.width];
        });
        expect(pose.slice(0,2)).toEqual({wind:['25%','0%'],contact:['50%','75%'],
          recoil:['50%','100%'],return:['0%','0%']}[frame]);
        if(frame==='contact') {
          // Lunge closes to 64% of a responsive cell. The defender recoils up to 10%.
          const gap = pose[2] / pose[3];
          expect(gap).toBeGreaterThanOrEqual(.64);
          expect(gap).toBeLessThanOrEqual(.74);
        }
        if(frame==='return') expect(pose[2]).toBeGreaterThan(150);
        await shot(page,'duel-'+frame);
      }
      await at(ms*.08);
      await line.press('Enter');
      await expect(hp).toHaveText('121/125 HP');
      await expect(trail).toHaveCount(0);
      await expect(scene).toHaveAttribute('data-motion','still');
      await expect(stage).toHaveAttribute('data-replay-index','2');
      await expect(scene.locator('.arena-loss')).toHaveText('−4');
      await expect(scene.locator('.arena-loss span')).toHaveCSS('opacity','1');
      await shot(page,'duel-paused');
      await expect(actor).toHaveCSS('animation-name','none');
      await line.press('Space');
      await expect(actor).toHaveCSS('animation-name','none');
    }
    // Following attacks must start from their own recorded pair, on either side.
    const hit=battle.events[i+1];
    if(i>1 && hit.type==='action' && await scene.getAttribute('data-motion')==='full') {
      const side=hit.targetSide;
      const label=stage.locator('.fighter--'+side+' .fighter-hp');
      for(const [phase,event] of [[.08,battle.events[i]],[.46,hit]]) {
        await at(ms*phase);
        const {currentHealth,maxHealth}=event.state[side];
        await expect(label).toHaveText(currentHealth+'/'+maxHealth+' HP',{useInnerText:true});
      }
    }
    if(i===44) expect(await delay()).toBe(Math.max(50,Math.round(ms/2)));
  }
  await expect(page.getByTestId('replay-rewards')).toBeVisible();
});

test('[Req 13-E/G] ARENA-1 missing sheet or unsupported look keeps both portraits',async({page,request})=>{
  const battle=await duel(page,request);
  const stage=page.locator('.arena-stage');
  const strip=/\/assets\/lomie-[^/]+\.webp$/;
  delete battle.snapshots.right.portraitId;
  await page.reload();
  await expect(stage).toHaveAttribute('data-art','sheets');

  const portraits=async()=>{
    await expect(stage).toHaveAttribute('data-art','portraits');
    await expect(stage.locator('.arena-hud .fighter-portrait')).toHaveCount(2);
    await expect(stage.locator('.arena-scene .arena-sprite')).toHaveCount(2);
    for(const sprite of await stage.locator('.arena-sprite').all()) {
      await expect(sprite).toHaveCSS('background-size','cover');
      await expect(sprite).toHaveCSS('background-image',/portraits/);
    }
    await expect(stage.locator('.arena-event')).toHaveCount(0);
  };
  for (const bad of [
    {path:path.join(repoRoot,'web/src/home-field/dev/thalla-draft.png')},
    {contentType:'image/webp',body:Buffer.from('corrupt')}
  ]) {
    await page.route(strip,r=>r.fulfill(bad),{times:1});
    await page.reload();
    await portraits();
    await page.clock.runFor(replayMs);
    await expect(stage).toHaveAttribute('data-replay-index','2');
    await shot(page,bad.path ? 'portrait-hit-wrong-size' : 'portrait-hit-corrupt');
    await stage.locator('.arena-hit').tap();
    await expect(stage.locator('.arena-expanded')).toBeVisible();
    await expect(stage).toHaveAttribute('data-paused','true');
    await page.keyboard.press('Escape');
    await stage.locator('.arena-bags-toggle').tap();
    await stage.locator('.bag-switch button').last().tap();
    await expect(stage.locator('.bag-view')).toHaveAttribute('data-side','right');
    await page.keyboard.press('Escape');
  }
  Object.assign(battle.snapshots.left,{characterId:'thalla',mushroomId:'morra'});
  await page.reload();
  await portraits();
  delete battle.snapshots.left.characterId;
  battle.snapshots.left.mushroomId='thalla';

  let misses=0;
  await page.route(strip,r=>{misses++;return r.abort();});
  for(const portraitId of ['default','unknown',null]){
    Object.assign(battle.snapshots.right,{portraitId,activePortrait:portraitId});
    await page.reload();
    await portraits();
    expect(misses).toBe(1);
  }
});

test('[Req 13-E] ARENA-1 slow WebP preserves event zero, pause and timeout',async({page,request})=>{
  const battle=await duel(page,request);
  battle.events=battle.events.slice(2);
  const stage=page.locator('.arena-stage');
  for(const mode of ['resume','log','timeout']){
    const timeout=mode==='timeout';
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    const strip=/\/assets\/lomie-[^/]+\.webp$/;
    const started=page.waitForRequest(strip);
    await page.route(strip,async route=>{await pending;await route.continue();},{times:1});
    await page.reload({waitUntil:'domcontentloaded'});
    await started;
    await expect(stage).toHaveAttribute('data-art','loading');
    if(mode==='resume'){
      await stage.locator('.arena-play').tap();
      await expect(stage).toHaveAttribute('data-paused','true');
      await stage.locator('.arena-play').tap();
      await expect(stage).toHaveAttribute('data-paused','false');
    }
    await page.clock.runFor(950);
    await expect(stage).toHaveAttribute('data-replay-index','0');
    await expect(stage.locator('.arena-hit')).toBeVisible();
    if(timeout) {
      await page.clock.runFor(250);
      await expect(stage).toHaveAttribute('data-art','portraits');
    } else if(mode==='log') {
      await stage.locator('.arena-log-toggle').tap();
      await expect(page.getByTestId('battle-log')).toBeVisible();
    }
    const done=page.waitForResponse(strip);
    release();
    await done;
    await expect(stage).toHaveAttribute('data-art',timeout?'portraits':'sheets');
    if(mode==='log'){
      await page.keyboard.press('Escape');
      await page.clock.runFor(2000);
      await expect(stage).toHaveAttribute('data-paused','true');
      await stage.locator('.arena-play').tap();
    }
    await page.clock.runFor(replayMs/2-1);
    await expect(stage).toHaveAttribute('data-replay-index','0');
    await page.clock.runFor(1);
    await expect(stage).toHaveAttribute('data-replay-index','1');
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
  await expect(scene.locator('.arena-hit')).toHaveText('−5');
  await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','none');
  await line.tap();
  await speed.first().tap();
  await stage.locator('.arena-log-toggle').tap();
  await stage.locator('.turn-stamp select').selectOption('2');
  await stage.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await expect(scene).toHaveAttribute('data-motion','still');
  await stage.locator('.arena-hit').tap();
  await expect(stage.locator('.arena-history')).toContainText('121');
  await expect(stage.locator('.arena-expanded')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await line.press('Enter');
  await page.clock.runFor(base-1);
  await expect(stage).toHaveAttribute('data-replay-index','2');
  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await page.clock.resume();
  await page.goto('/home');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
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
  await expect(page.locator('.arena-hit')).toHaveAccessibleName(/Thalla attacks.*Lomie.*Block 10.*Damage 4 HP/);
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
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  await page.locator('.arena-play').tap();
  await shot(page,'duel-live-'+left.mushroomId);
});

test('[Req 13-B/C] ARENA-4 Ready entrance, reload, stopped poses and return to workshop',async({page,request})=>{
  await solo(page,request);
  let battle;
  await page.route('**/ready',async route=>{
    const response=await settledReadyResponse(route);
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
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await expect(scene).toHaveAttribute('data-intro',String(ms>=220));
  if(ms>=220) await expect(scene.locator('.arena-actor').first()).toHaveCSS('animation-name','arena-arrive');
  await page.locator('.arena-play').tap();
  await expect(scene).toHaveAttribute('data-intro','false');
  await shot(page,'duel-live');
  await page.locator('.arena-play').tap();
  await expect(scene).toHaveAttribute('data-intro','false');
  await page.reload();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  await expect(scene).toHaveAttribute('data-intro','false');
  await page.locator('.replay-speed-btn').last().tap();
  await page.clock.runFor(30000);
  await expect(page.getByTestId('replay-rewards')).toBeVisible();
  await expect(page.locator('.round-sheet header button')).toBeFocused();
  await page.locator('.round-sheet header button').tap();
  const winner=battle.events.at(-1).winnerSide;
  await expect(scene.locator('[data-result=win]')).toHaveAttribute('data-side',winner);
  await expect(scene.locator('[data-result=loss] .arena-sprite')).toHaveCSS('background-position-x','50%');
  await expect(scene.locator('[data-result=win] .arena-sprite')).toHaveCSS('background-size','300% 100%');
  await shot(page,'duel-final');
  const controls=await page.locator('.arena-stage button:visible').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  for(const [i,r] of controls.entries()){
    for(const other of controls.slice(i+1))expect(r.right<=other.left || other.right<=r.left).toBe(true);
  }
  await page.locator('.arena-log-toggle').tap();
  await expect(page.locator('.turn-stamp option')).toHaveCount(battle.events.length);
  await page.locator('.turn-stamp select').selectOption(await page.locator('option[data-event=action]').first().getAttribute('value'));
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
  expect(battle.events[2]).toMatchObject({damage:7,blockedDamage:13,actorSide:'left',targetSide:'right'});
  const lane=side=>scene.locator('.arena-lane[data-side='+side+']');
  await expect(lane('left').locator('[data-effect]')).toHaveAccessibleName(/Ломиэ · Спора Пустотного Кокона.*Заморозка при блоке · Цель — Тхалла/s);
  await expect(lane('right').locator('[data-effect=burn]')).toHaveAccessibleName(/Ожог при ударе · Цель — Ломиэ/);
  await expect(lane('right').locator('[data-effect=biostasis]')).toHaveAccessibleName(/Биостаз при ударе · Цель — Ломиэ/);
  await expect(scene.locator('.arena-stunned')).toHaveCount(0);
  await expect(scene.locator('.arena-bonuses img')).toHaveCount(4);
  if(ms>=450){
    await expect(lane('left').locator('svg')).toHaveAttribute('data-active','freeze');
    await expect(lane('right').locator('svg')).toHaveAttribute('data-active','contact guard burn biostasis');
    const stage = page.locator('.arena-stage');
    const sample = phase => stage.evaluate((el,time)=>{
      for(const animation of el.getAnimations({subtree:true})){
        animation.pause();
        animation.currentTime=time;
      }
    },ms*phase);
    for(const phase of [.2,.95,.58]) {
      await sample(phase);
      for(const label of await scene.locator('[data-effect]').all()) {
        await expect(label).toHaveCSS('opacity',phase < .4 ? '0' : '1');
      }
    }
    await expect(lane('left').locator('[data-fx=freeze]')).toHaveCSS('opacity','1');
  }
  for(const [width,height] of [[375,667],[320,568],[1280,800]]){
    await page.setViewportSize({width,height});
    await shot(page,'effects-'+width);
    const loss=await scene.locator('.arena-loss').boundingBox();
    const armor=lane('right').locator('.arena-bonuses button');
    const before=await armor.first().boundingBox(), after=await armor.last().boundingBox();
    expect(before.y+before.height).toBeLessThanOrEqual(loss.y);
    expect(after.y+after.height).toBeLessThanOrEqual(loss.y);
    await expect(page.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
  }
  await page.setViewportSize({width:375,height:667});
  await page.locator('.arena-hit').tap();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);
  const details=page.locator('.arena-history');
  await expect(details).toContainText('125 → 118 HP');
  await expect(details.locator('[data-trigger=block]')).toContainText('Заморозка');
  await details.locator('[data-kind=biostasis].arena-gear').tap();
  await expect(details).toContainText('Шанс оглушения +9%');
  await expect(details).toContainText('Оглушение не сработало');
  await page.locator('.whole-turn').tap();
  await expect(details.locator('[data-kind=biostasis].arena-gear')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.locator('.arena-log-toggle').tap();
  const log=page.locator('.turn-stamp select');
  await expect(log.locator('option')).toHaveCount(3);
  await expect(log).toHaveValue('2');
  await expect(details.locator('[data-trigger=block]')).toContainText('Заморозка');
  await log.selectOption('0');
  await expect(details.locator('.arena-expanded')).toHaveAttribute('data-event','battle_start');
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','2');
  await page.keyboard.press('Escape');
  await page.locator('.arena-play').tap();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);
  await page.clock.runFor(ms);
  await expect(scene.locator('[data-effect]')).toHaveCount(0);
  await page.clock.runFor(ms*25);
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','28');
  await expect(lane('left').locator('.arena-stunned')).toBeVisible();
  await page.clock.runFor(ms);
  await expect(lane('left').locator('.arena-stunned')).toHaveCount(0);
  await expect(lane('left').locator('.arena-quote')).toBeVisible();
  await expect(scene.locator('svg:not([data-active=""])')).toHaveCount(0);

  const repeated=battle.events[2].artifactAttribution.armor;
  repeated.push({...repeated[1]});
  await page.reload();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  await expect(scene).toBeVisible();
  await page.clock.runFor(ms*2);
  await expect(lane('right').locator('.arena-bonuses b')).toHaveText('+1');
  await page.locator('.arena-hit').tap();
  await details.locator('[data-owner=right]').tap();
  await expect(details.getByAltText('Кора-Пластина')).toHaveCount(2);
});

test('[Req 6-G/K/L, 13-G] ARENA-FX-B stun and three simultaneous effects fit at 320', async ({page,request})=>{
  const battle=await duel(page,request,true);
  const hit=battle.events[2];
  // Stress the maximum set of distinct recipients' marks, including a real stun flag.
  hit.effectTags.push({id:'freeze',trigger:'hit',sourceArtifactId:'forgotten_crossroads_ring',targetSide:'right'});
  hit.stunned=true;
  hit.state.right.stunned=true;
  await page.setViewportSize({width:320,height:568});
  await page.reload();
  const scene=page.locator('.arena-scene');
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await page.clock.runFor(ms*2);
  const marks=scene.locator('[data-side=right] .arena-tags button');
  await expect(marks).toHaveCount(4);
  const stun=scene.locator('.arena-stunned');
  await expect(stun).toHaveAccessibleName(/Ломиэ · Оглушение/);
  const spiral=scene.locator('.arena-bonuses [data-stat=stunChance]');
  const icon=await spiral.evaluate(el=>getComputedStyle(el).backgroundImage);
  expect(icon).not.toBe('none');
  await expect(stun.locator('i')).toHaveCSS('background-image',icon);
  const boxes=await marks.evaluateAll(nodes=>nodes.map(n=>{
    const r=n.getBoundingClientRect(), glyph=n.firstElementChild.getBoundingClientRect();
    return {left:r.left,right:r.right,width:r.width,inside:glyph.left>=r.left && glyph.right<=r.right,
      reachable:n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
  }));
  for(const [i,b] of boxes.entries()){
    expect(b.inside && b.reachable).toBe(true);
    expect(b.width).toBeGreaterThanOrEqual(32);
    if(i) expect(boxes[i-1].right).toBeLessThanOrEqual(b.left);
  }
  await shot(page,'effects-stun-320');
  await stun.tap();
  await expect(page.locator('.arena-expanded')).toContainText('Оглушение');
  await page.keyboard.press('Escape');
  await expect(stun).toBeFocused();
});

test('[Req 6-H, 13-B] ARENA-4 use recorded step-cap winner and draw on reload',async({page,request})=>{
  const battle=await duel(page,request);
  const scene=page.locator('.arena-scene');
  const end=battle.events.at(-1);
  const start=battle.events[0];
  for(const winnerSide of ['right',null]){
    battle.events=[start,{...end,winnerSide,endReason:'step_cap',step:150,state:start.state}];
    await page.reload();
    await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
    await page.clock.runFor(1000);
    await expect(page.getByTestId('replay-rewards')).toBeVisible();
    await page.locator('.round-sheet header button').tap();
    if(winnerSide) await expect(scene.locator('[data-result=win]')).toHaveAttribute('data-side',winnerSide);
    else await expect(scene.locator('[data-result=draw]')).toHaveCount(2);
  }
});

for (const lang of ['ru','en']) {
  test('[Req 6-L, 13-G] ARENA-3 effect recipients, accessible sources and first log row · '+lang,async({page,request})=>{
    await page.addInitScript(locale=>localStorage.setItem('mushroomPreferredLang',locale),lang);
    await duel(page,request,true);
    const scene=page.locator('.arena-scene');
    const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
    await page.clock.runFor(ms*2);
    await page.locator('.arena-play').tap();
    await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-safe-area-inset-right:4px}'});
    const response=scene.locator('[data-side=left] [data-effect=freeze]');
    const expected=lang==='ru'?'Ломиэ · Спора Пустотного Кокона Заморозка при блоке · Цель — Тхалла':'Lomie · Void Cocoon Spore Freeze on block · Target — Thalla';
    await expect(response).toHaveAccessibleName(expected);
    for(const id of ['freeze','burn','biostasis']){
      const mark=scene.locator('[data-fx='+id+']');
      await expect(mark).toHaveCSS('opacity','1');
      await expect(mark).toHaveCSS('animation-name','none');
    }
    await expect(scene.locator('.arena-response,.arena-quote')).toHaveCount(0);
    await expect(scene.locator('.arena-block')).toHaveText('13');
    await expect(scene.locator('.arena-hit')).toHaveAccessibleName(/Споровый Хлыст|Spore Lash/);
    await expect(scene.locator('[aria-label*="undefined"]')).toHaveCount(0);
    const chance = scene.locator('.stat-icon[data-stat=stunChance]');
    await expect(chance).toHaveAccessibleName(lang==='ru'?'Шанс оглушения':'Stun chance');
    await expect(chance).not.toHaveCSS('background-image','none');
    await expect(scene.locator('.arena-bonuses')).toHaveCount(2);
    await expect(scene.locator('.arena-bonuses > button')).toHaveText(['+8','+9%','+3','+2']);
    for(const [width,height] of [[320,568],[375,667],[390,844],[1280,800]]){
      await page.setViewportSize({width,height});
      await shot(page,lang+width);
      await expect(scene).not.toContainText(/[←→›]/);
      await expect(scene.locator('.arena-hit')).toHaveText('−7');
      await expect(scene.locator('.arena-hit')).toHaveAccessibleName(lang==='ru'
        ? /Тхалла атакует.*Ломиэ.*Блок 13.*Урон 7 HP.*Спора/s
        : /Thalla attacks.*Lomie.*Block 13.*Damage 7 HP.*Spore/s);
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
      const openers=scene.locator('[data-effect],.arena-bonuses button,.arena-block');
      await expect(openers).toHaveCount(8);
      await response.tap();
      const card=page.locator('.turn-card');
      await expect(card).toHaveAttribute('data-effect','freeze');
      await expect(card.locator('.turn-target')).toContainText(lang==='ru'?'Тхалла':'Thalla');
      await expect(card.locator('.turn-source')).toContainText(lang==='ru'?'Спора Пустотного Кокона':'Void Cocoon Spore');
      await expect(card.locator('p')).toContainText(lang==='ru'?'Ломиэ блокирует':'Lomie blocks');
      await shot(page,lang+width+'-freeze');
      await page.locator('.whole-turn').tap();
      await expect(page.locator('.arena-expanded')).toContainText(/Споровый Хлыст|Spore Lash/);
      await page.goBack();
      await expect(response).toBeFocused();
      if(width===320) for(const origin of await openers.all()){
        const effect=await origin.evaluate(el=>el.dataset.effect || ({'+8':'burn','+9%':'biostasis','+3':'freeze'})[el.innerText.trim()]);
        await origin.tap();
        if(effect){
          await expect(card).toHaveAttribute('data-effect',effect);
          if(effect==='biostasis') await expect(card).toContainText(/Шанс оглушения \+9%|Stun chance \+9%/);
          await page.locator('.whole-turn').press('Enter');
        }
        await expect(page.locator('.arena-expanded')).toContainText(/Споровый Хлыст|Spore Lash/);
        await page.keyboard.press('Escape');
        await expect(origin).toBeFocused();
      }
      const boxes=await page.locator('.arena-hud,.arena-stunned,.arena-actor,.arena-stage button:visible').evaluateAll(nodes=>nodes.map(el=>{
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
          await expect(counter).toContainText(lang==='ru'?'Заморозка':'Freeze');
          await expect(counter).toContainText(lang==='ru'?'Тхалла':'Thalla');
          await expect(dialog.locator('.arena-gear')).toHaveCount(3);
          await expect(dialog.locator('.arena-expanded .log-face')).toHaveCount(2);
          expect(await dialog.locator('img').evaluateAll(imgs=>imgs.every(img=>img.naturalWidth>0))).toBe(true);
          expect(text.match(/−7 HP/g)).toHaveLength(1);
          await expect(counter).toBeInViewport({ratio:1});
          expect(await dialog.locator('article').evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight)).toBe(true);
          const seek=dialog.locator('.arena-seek');
          await expect(seek).toBeInViewport({ratio:1});
          const beforeExpand=await seek.boundingBox();
          await dialog.locator('[data-owner=right]').tap();
          await expect(dialog.locator('.turn-bonus')).toContainText(lang==='ru'?'Кора-Пластина':'Bark Plate');
          await expect(seek).toBeInViewport({ratio:1});
          expect((await seek.boundingBox()).height).toBe(beforeExpand.height);
          expect(await seek.evaluate(el=>{
            const box=el.getBoundingClientRect();
            const body=el.closest('dialog').querySelector('article').getBoundingClientRect();
            return body.bottom<=box.top && el.contains(document.elementFromPoint(box.x+box.width/2, box.y+box.height/2));
          })).toBe(true);
        }else if(panel==='log'){
          await expect(dialog.locator('.arena-expanded')).toHaveAttribute('aria-current','true');
          const picker=dialog.locator('select');
          await expect(picker).toHaveValue('2');
          await expect(dialog).not.toContainText('1×');
          await expect(dialog).toContainText(lang==='ru'?'Сила удара · 20':'Attack power · 20');
          await picker.press('1');
          await expect(dialog.locator('.arena-expanded')).toHaveAttribute('data-event','battle_start');
          await picker.selectOption('2');
          await expect(dialog.locator('.arena-expanded')).toHaveAttribute('data-event','action');
          await expect(page.locator('.arena-stage')).toHaveAttribute('data-replay-index','2');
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
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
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
  await expect(play).toHaveCSS('outline-color','rgb(53, 33, 13)');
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
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
  await expect(result).toHaveCount(0);
  await page.clock.runFor(ms);
  await expect(result).toHaveCount(0);
  await page.clock.runFor(ms*2);
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await expect(scene.locator('[data-side=left] .arena-hit')).toHaveText('13');
  await expect(result).toHaveAccessibleName(/Ломиэ атакует.*Тхалла.*Блок 13.*Урон 0 HP.*Оглушение/);
  await expect(scene.locator('[data-side=left] .arena-stunned')).toBeVisible();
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
  const current=page.locator('.arena-expanded');
  await expect(current).toHaveAttribute('data-event','skip');
  await expect(current).toHaveAttribute('aria-current','true');
  await page.locator('.turn-stamp select').selectOption(await page.locator('option[data-event=action]').first().getAttribute('value'));
  await page.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','3');
  await expect(result).toBeFocused();
  await expect(scene).toHaveAttribute('data-motion','still');
  await result.press('Enter');
  await expect(current).toHaveAttribute('aria-current','true');
  await expect(current).toContainText('Блок 13');
  await page.locator('.turn-stamp select').selectOption('0');
  await page.locator('.arena-seek').tap();
  await expect(stage).toHaveAttribute('data-replay-index','0');
  await expect(result).toHaveCount(0);
  await expect(book).toBeFocused();
  await expect(play).toHaveText('▶');
  expect(await page.evaluate(()=>scrollY)).toBe(0);
});

test('[Req 13-E] ARENA-2 legacy replay restores all default pairs and both attacks', async ({page,request})=>{
  const battle=await duel(page,request);
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const stage=page.locator('.arena-stage');
  const ids=mushrooms.map(m => m.id);
  for(const left of ids) for(const right of ids){
    for(const [side,mushroomId] of Object.entries({left,right})){
      const snapshot=battle.snapshots[side];
      delete snapshot.portraitId;
      Object.assign(snapshot,{mushroomId,displayName:mushroomId});
    }
    await page.reload();
    await expect(stage).toHaveAttribute('data-art','sheets');
    await expect(stage.locator('.fighter-name')).toHaveText([left,right]);
    await expect(stage).toHaveAttribute('data-replay-index','0');
    const scene=stage.locator('.arena-scene');
    const ms=await scene.evaluate(el=>parseFloat(el.style.getPropertyValue('--duration')));
    await page.clock.runFor(ms);
    for(const index of [2,3]){
      await page.clock.runFor(ms);
      const event=battle.events[index];
      await expect(stage).toHaveAttribute('data-replay-index',String(index));
      const actor=scene.locator('[data-action=attack]');
      await expect(actor).toHaveAttribute('data-side',event.actorSide);
      await expect(scene.locator('.arena-loss')).toHaveText('−'+event.damage);
      if(left===right){
        if(ms>=450){
          const poses=await actor.locator('.arena-sprite').evaluate((el,ms)=>{
            const animations=el.closest('.arena-scene').getAnimations({subtree:true});
            return [0.12,0.77,0.42].map(f=>{
              for(const animation of animations){animation.pause();animation.currentTime=ms*f;}
              return getComputedStyle(el).backgroundPositionX;
            });
          },ms);
          expect(poses).toEqual(['25%',left==='kirt'?'0%':'25%','50%']);
        }
        await expect(page.locator('#entry-splash')).toHaveCount(0);
        await shot(page,'pair-'+left+'-'+event.actorSide);
      }
    }
    expect(battle.events[2].actorSide).not.toBe(battle.events[3].actorSide);
  }
});

test('[Req 13-C/E] FIN: both final views for each fighter on the result ribbon', async ({page,request}) => {
  const battle = await duel(page,request);
  const ids = mushrooms.map(m => m.id);
  const start = battle.events[0];
  const end = battle.events.at(-1);
  // Rotate opponents so each hero is seen on both sides for all three outcomes.
  for (const [i,left] of ids.entries()) {
    const right = ids[(i+1) % ids.length];
    for (const side of ['left','right']) {
      battle.snapshots[side].mushroomId = side === 'left' ? left : right;
    }
    for (const winnerSide of ['left','right',null]) {
      const result = side => !winnerSide ? 'draw' : winnerSide === side ? 'win' : 'loss';
      const state = structuredClone(start.state);
      if (winnerSide) state[winnerSide === 'left' ? 'right' : 'left'].currentHealth = 0;
      battle.events = [start,{ ...end, winnerSide, state }];
      const win = winnerSide === 'left';
      Object.assign(battle.roundResult, {
        outcome: result('left'), ratingBefore: 1000, ratingAfter: 1000 + (!winnerSide ? 0 : win ? 8 : -8),
        rewards: { spore: win ? 2 : 1, mycelium: win ? 15 : 5 }
      });
      await page.reload();
      await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
      await expect(page.locator('.arena-sprite').first()).toHaveCSS('background-size','500% 100%');
      await page.clock.runFor(1000);
      await expect(page.locator('.round-sheet')).toHaveAttribute('data-tone',result('left'));
      for (const side of ['left','right']) {
        const sprite = page.locator('.arena-lane[data-side='+side+'] .arena-sprite');
        await expect(sprite).toHaveCSS('background-size','300% 100%');
        await expect(sprite).toHaveCSS('background-position-x',{win:'0%',loss:'50%',draw:'100%'}[result(side)]);
      }
      await shot(page,'final-'+left+'-'+right+'-'+result('left'));
    }
  }
});

test('[Req 13-C] FIN: corrupt final strip leaves only its own fighter idle', async ({page,request}) => {
  const battle = await duel(page,request);
  const start = battle.events[0];
  battle.events = [start,{ ...battle.events.at(-1), winnerSide:'left', state:start.state }];
  await page.route(/\/assets\/lomie-right-[^/]+\.webp$/, route =>
    route.fulfill({ contentType:'image/webp', body:Buffer.from('corrupt') }));
  await page.reload();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art','sheets');
  await page.clock.runFor(1000);
  await expect(page.locator('[data-result=win] .arena-sprite')).toHaveCSS('background-size','300% 100%');
  const idle = page.locator('[data-result=loss] .arena-sprite');
  await expect(idle).toHaveCSS('background-size','500% 100%');
  await expect(idle).toHaveCSS('background-position-x','0%');
});

test('[Req 13-C/E] H10 legacy portraits survive playback, log, bags and final poses', async ({page,request}) => {
  const battle = await duel(page,request);
  const stage = page.locator('.arena-stage');
  const end = battle.events.at(-1);
  battle.events = [...battle.events.slice(0,4), end];
  for (const [width,height,dalamar] of [[375,667,'default'],[1280,800,'2']]) {
    await page.setViewportSize({width,height});
    const paths = { left:PORTRAIT_VARIANTS.dalamar.find(p => p.id === dalamar).path, right:PORTRAIT_VARIANTS.kirt.find(p => p.id === '1').path };
    for (const side of ['left','right']) {
      const snapshot = battle.snapshots[side];
      delete snapshot.portraitId;
      Object.assign(snapshot, {
        mushroomId: side === 'left' ? 'dalamar' : 'kirt',
        activePortrait: side === 'left' ? dalamar : '1',
        imagePath: paths[side]
      });
    }
    await page.reload();
    await expect(stage).toHaveAttribute('data-art','sheets');
    await expect(stage).toHaveAttribute('data-right-bow','true');
    await page.clock.runFor(replayMs);
    for (const side of ['left','right']) {
      await expect(stage.locator('.fighter--'+side+' .arena-face img')).toHaveAttribute('src',paths[side]);
    }
    await shot(page,'legacy-'+width);
    for (const button of ['log','bags']) {
      await stage.locator('.arena-'+button+'-toggle').click();
      for (const side of ['left','right']) {
        await expect(stage.locator('.log-face[data-side='+side+'] img').first()).toHaveAttribute('src',paths[side]);
      }
      await shot(page,'legacy-'+width+'-'+button);
      await page.keyboard.press('Escape');
    }
    await stage.locator('.arena-play').click();
    await page.clock.runFor(2000);
    await expect(page.locator('.round-sheet')).toBeVisible();
    await expect(stage.locator('.arena-lane[data-final=true]')).toHaveCount(2);
    await shot(page,'legacy-'+width+'-final');
  }
});
