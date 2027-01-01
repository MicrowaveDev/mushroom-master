import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch:true, viewport:{width:375,height:667} });

async function shot(page,name,description) {
  await assertNoHorizontalOverflow(page);
  await assertImagesLoaded(page);
  await captureScreenshot(page,process.env.RECAP_OUTPUT || path.join(repoRoot,'.agent/tasks/home-field-h11/raw/frames'),name+'.png',
    {fullPage:false,preserveScroll:true,description});
}

async function setup(page,request) {
  page.setDefaultTimeout(12000);
  await resetDevDb(request);
  const user=await createSession(request,{telegramId:5551,username:'sprout'});
  const call=(url,method,data)=>api(request,user.sessionKey,url,method,data);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  // Enable only this page in the home-field-test build. The shared test
  // server stays closed and no URL switch is required.
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(key=>{
    localStorage.setItem('sessionKey',key);
    const handlers=new Set();
    window.Telegram={WebApp:{BackButton:{
      show(){},hide(){},onClick(fn){handlers.add(fn);},offClick(fn){handlers.delete(fn);}
    }}};
    window.telegramBack=()=>handlers.forEach(fn=>fn());
  },user.sessionKey);
  const counts={starts:0,ready:0,unlock:0};
  page.on('request',r=>{
    if(r.url().endsWith('/game-run/start')) counts.starts++;
    if(r.url().endsWith('/ready') && !r.postDataJSON()?.reactionId) counts.ready++;
    if(r.url().endsWith('/client-events') && r.postDataJSON().event==='achievement_unlock') counts.unlock++;
  });
  return {call,user,counts};
}

async function geometry(page,selector) {
  await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
  for(const [width,height] of [[1440,900],[390,844],[375,667]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const boxes=await page.locator(selector+' button:not(.recap-awards,.recap-stats)').evaluateAll(els=>els.map(el=>{
      const {left,top,right,bottom,width,height}=el.getBoundingClientRect();
      return {left,top,right,bottom,width,height,hit:el.contains(document.elementFromPoint(left+width/2,top+height/2))};
    }));
    expect(boxes).toHaveLength(selector === '.round-sheet' ? 3 : 2);
    for(const b of boxes) {
      expect(b.hit,JSON.stringify(boxes)).toBe(true);
      expect(b.top).toBeGreaterThanOrEqual(30);
      expect(b.bottom).toBeLessThanOrEqual(height-18);
      expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(46);
      expect(b.left>=11 && b.right<=width-10).toBeTruthy();
    }
    expect(boxes[0].right<=boxes[1].left || boxes[0].bottom<=boxes[1].top).toBe(true);
    expect(await page.locator(selector).evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
    await shot(page,selector.slice(1)+'-'+width,'Reduced motion and Telegram insets, '+selector+' actions visible');
  }
}

const twice=el=>{el.click();el.click();};
async function result(page) {
  await page.locator('.arena .fighter-hp').first().waitFor();
  await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(0);
}
async function balance(call) {
  const b=await call('/api/bootstrap');
  return {spore:b.wallet.balances.soft_coin,mycelium:b.progression.thalla.mycelium,
    rank:b.season.levelId,points:b.season.totalPoints,peak:b.season.peakPoints,awards:b.season.achievements.map(a=>a.id).sort()};
}
async function credited(page,call,initial) {
  const after=await balance(call);
  console.log('persisted',initial,after);
  await expect(page.getByTestId('run-earnings').locator('b')).toHaveText(
    [after.mycelium-initial.mycelium,after.spore-initial.spore].map(v=>v>0?'+'+v:String(v))
  );
  await expect(page.locator('.run-season-points-value')).toHaveText(String(after.points));
  await expect(page.locator('.run-season-peak')).toContainText(String(after.peak));
  await expect(page.locator('.run-season-card')).toHaveClass(new RegExp('run-season-card--'+after.rank));
  return after;
}

test('[Req 9-A/B/E/G, 13-A, 14-E] stopped round, final, refresh and Home once',async({page,request})=>{
  const {call,counts}=await setup(page,request);
  const initial=await balance(call);
  const run=await call('/api/game-run/start','POST',{mode:'solo'});
  const route='/api/game-run/'+run.id;
  await page.goto('/prep');
  for(let round=1;round<=9;round++) {
    await waitForPrepReady(page);
    await page.locator('.prep-ready-btn').tap();
    await result(page);
    const data=await call(route);
    expect(counts.ready).toBe(round);
    if(round===1){
      await expect(page.getByTestId('replay-rank')).toBeVisible();
      await expect(page.locator('dialog header button')).toBeFocused();
      await expect(page.locator('dialog header button')).toHaveCSS('outline-style','none');
      await page.keyboard.press('Tab');
      await expect(page.locator('dialog .round-details')).toBeFocused();
      await expect(page.locator('dialog .round-details')).toHaveCSS('outline-width','2px');
      await page.keyboard.press('Enter');
      await expect(page.locator('.round-summary header button')).toBeFocused();
      await page.goBack();
      await expect(page.getByTestId('round-details')).toBeFocused();
      await geometry(page,'.round-sheet');
      await page.keyboard.press('Tab');
      await expect(page.locator('dialog .primary')).toBeFocused();
      for(const back of [()=>page.keyboard.press('Escape'),()=>page.goBack(),()=>page.evaluate(()=>window.telegramBack())]){
        await back();
        await expect(page.getByTestId('restore-result')).toBeFocused();
        await page.getByTestId('restore-result').tap();
        await expect(page.locator('dialog header button')).toBeFocused();
      }
    }
    if(data.status==='completed'){
      const settled=await balance(call);
      await page.reload();
      await result(page);
      expect(await balance(call)).toEqual(settled);
    }
    await page.locator('.replay-result-button-full').evaluate(twice);
    if(data.status==='completed') break;
    await waitForPrepReady(page);
    if(round===1) {
      await page.getByTestId('prep-book').tap();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('prep-book')).toBeFocused();
      await page.getByTestId('workshop-menu').tap();
      await page.getByTestId('workshop-abandon').tap();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await page.goBack();
      await expect(page.locator('dialog')).toHaveCount(0);
      await shot(page,'returned','Workshop after closing recipes and abandon, round two ready');
    }
  }
  await expect(page.locator('.recap .secondary')).toBeFocused();
  expect(await page.locator('.game-application').evaluate(el =>
    getComputedStyle(el, '::before').backgroundImage)).toContain('edge_left_forest');
  await expect(page.locator('.recap-trim.loaded')).toHaveAttribute('data-art','C');
  const toggle=page.locator('.recap-awards');
  const data=await call(route);
  if(data.endReason==='max_losses')await expect(page.locator('.recap a')).toHaveAttribute('href','/replay/'+data.lastRound.battleId);
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.run-achievement')).toHaveCount(0);
  await expect(page.locator('.recap .secondary')).toHaveCSS('outline-style','none');
  for (const action of ['tap','click']) {
    await toggle[action]();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveCSS('outline-style','none');
    await expect(toggle).toHaveCSS('box-shadow','none');
    await shot(page,'earned-'+action,'Expanded achievements after '+action);
    await toggle[action]();
  }
  await page.locator('.recap .secondary').focus();
  await geometry(page,'.recap');
  await page.keyboard.press('Tab');
  if(await page.locator('.recap-replay').count()){
    await expect(page.locator('.recap-replay')).toBeFocused();
    await page.keyboard.press('Tab');
  }
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  await expect(toggle).toContainText(/новых достижения/);
  await expect(page.locator('.run-achievement-new:visible')).toHaveCount(0);
  await expect(page.locator('.run-achievement h3').nth(1)).toBeVisible();
  const [retry, home] = await page.locator('.recap .run-complete-action').evaluateAll(
    els => els.map(el => el.getBoundingClientRect()));
  expect(retry.width / home.width).toBeCloseTo(2, 1);
  expect(retry.height).toBe(home.height);
  const last=page.locator('.run-achievement').last();
  await last.evaluate(el=>el.scrollIntoView({block:'end'}));
  await expect(last).toBeInViewport({ratio:0.99});
  await expect(toggle).toBeInViewport({ratio:1});
  await expect(toggle).toHaveCSS('outline-style','none');
  await expect(toggle).toHaveCSS('box-shadow',/inset.*-2px|-2px.*inset/);
  const gap = await toggle.evaluate(button => {
    const range = document.createRange();
    range.selectNodeContents(button.querySelector('.recap-count'));
    return button.getBoundingClientRect().bottom - range.getBoundingClientRect().bottom;
  });
  expect(gap).toBeGreaterThan(2);
  await shot(page,'earned','Expanded list ends above actions');
  await page.emulateMedia({forcedColors:'active'});
  await expect(toggle).toHaveCSS('outline-style','none');
  await expect(toggle).toHaveCSS('text-decoration-line','underline');
  await shot(page,'earned-contrast','Achievements with keyboard in forced colors');
  await page.emulateMedia({forcedColors:'none'});
  await toggle.tap();
  await expect(toggle).toHaveCSS('box-shadow','none');
  await page.keyboard.press('Tab');
  await expect(page.locator('.recap-stats')).toBeFocused();
  const after=await credited(page,call,initial);
  await page.keyboard.press('Enter');
  await expect(page.locator('.recap-stats')).toHaveCSS('box-shadow',/inset/);
  await shot(page,'details-keyboard','Run details opened with Enter');
  const {wins,losses,completedRounds}=data.player;
  await expect(page.locator('.recap-record dd')).toHaveText([String(completedRounds),String(wins),
    String(losses),Math.round(wins/completedRounds*100)+'%']);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('.recap-breakdown summary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.recap-breakdown details[open] li')).toHaveCount(2);
  await page.locator('.recap-breakdown li').last().evaluate(el=>el.scrollIntoView({block:'nearest'}));
  await expect(page.locator('.recap-stats')).toBeInViewport({ratio:1});
  await shot(page,'breakdown','Run point breakdown, last fight, fixed actions');
  await page.reload();
  expect(await credited(page,call,initial)).toEqual(after);
  expect(counts.unlock).toBe(1);
  await page.locator('.recap .secondary').tap();
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.getByTestId('field-wallet').locator('b')).toHaveText([String(after.mycelium),String(after.spore)]);
  expect((await call('/api/bootstrap')).activeGameRun).toBeFalsy();
  expect(counts.starts).toBe(0);
  await shot(page,'home','Meadow with credited wallet, no run started');
  console.log('solo',counts);
});

test('[Req 1-F, 9-E/G] abandon, empty collection, rejected retry and explicit single restart',async({page,request})=>{
  const {call,counts}=await setup(page,request);
  await call('/api/game-run/start','POST',{mode:'solo'});
  await page.goto('/prep');
  await waitForPrepReady(page);
  await page.getByTestId('workshop-menu').tap();
  await page.getByTestId('workshop-abandon').tap();
  await page.locator('.confirm-danger').tap();
  await expect(page.locator('.recap')).toBeVisible();
  await expect(page.locator('.run-complete-screen--ended')).toBeVisible();
  await expect(page.locator('.run-season-run-points')).toHaveCount(0);
  await expect(page.locator('.recap a')).toHaveCount(0);
  await page.locator('.recap-stats').tap();
  await expect(page.locator('.recap-calculated')).toHaveText('−2');
  await expect(page.locator('.recap-breakdown')).toContainText('Очки ранга не опускаются ниже нуля.');
  await shot(page,'abandoned','Abandonment penalty, zero currencies and actions');
  await page.route('**/api/game-run/*',async r=>{
    const response=await r.fetch();
    const json=await response.json();
    json.data.achievements=[];
    await r.fulfill({response,json});
  },{times:1});
  await page.reload();
  await expect(page.locator('.run-achievements-empty-title')).toHaveText('В этой партии нет достижений.');
  await shot(page,'empty','Simulated no matching achievements, quiet empty message');
  await page.route('**/api/game-run/start',r=>r.fulfill({status:409,json:{success:false,error:'Unavailable'}}),{times:1});
  await page.locator('.recap .primary').evaluate(twice);
  await expect(page.getByTestId('error-notification')).toBeVisible();
  await expect(page.locator('.recap .primary')).toBeEnabled();
  expect(counts.starts).toBe(1);
  await page.locator('.recap .primary').evaluate(twice);
  await waitForPrepReady(page);
  expect(counts.starts).toBe(2);
  expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(1);
  await shot(page,'again','Single new solo workshop after explicit retry');
});

test('[Req 8-D, 9-A/B, 12-B] challenge HTTP and SSE share one replay and one final recap',async({page,request})=>{
  const {call,counts}=await setup(page,request);
  const b=await createSession(request,{telegramId:5552,username:'leaf'});
  const other=(url,method,data)=>api(request,b.sessionKey,url,method,data);
  await other('/api/active-character','PUT',{mushroomId:'thalla'});
  for(const [self,friend] of [[call,other],[other,call]]) {
    const {player}=await friend('/api/bootstrap');
    await self('/api/friends/add-by-code','POST',{friendCode:player.friendCode});
  }
  const initial=await balance(call);
  const invite=await call('/api/game-run/challenge','POST',{friendPlayerId:b.player.id});
  const run=await other('/api/friends/challenges/'+invite.id+'/accept','POST',{});
  const route='/api/game-run/'+run.id;
  await page.goto('/prep');
  const replays=[];
  page.on('framenavigated',f=>{if(f===page.mainFrame()&&f.url().includes('/replay/'))replays.push(f.url());});
  for(let round=1;round<=9;round++){
    await waitForPrepReady(page);
    console.log('challenge prep',round,page.url());
    const ready=page.waitForResponse('**/ready',{timeout:10000});
    if(round%2===0)await other(route+'/ready','POST',{});
    await page.locator('.prep-ready-btn').tap();
    expect((await ready).ok()).toBe(true);
    if(round%2)await other(route+'/ready','POST',{});
    await result(page);
    const data=await call(route);
    expect(counts.ready).toBe(round);
    if(data.status==='completed')await shot(page,'challenge-end','Last challenge fight, Continue before final recap');
    console.log('challenge finished battle',round,page.url());
    await page.locator('dialog .primary').evaluate(twice);
    if(data.status==='completed')break;
    await waitForPrepReady(page);
    if(round===1) {
      await page.reload();
      await waitForPrepReady(page);
      await expect(page.locator('.workshop')).toBeVisible();
    }
  }
  await expect(page.locator('.recap')).toBeVisible();
  const after=await credited(page,call,initial);
  await shot(page,'challenge','Challenge recap with viewer rewards and rank');
  await page.reload();
  expect(await credited(page,call,initial)).toEqual(after);
  expect(new Set(replays).size).toBe(counts.ready);
  await page.evaluate(()=>window.telegramBack());
  await expect(page.getByTestId('home-field-stage')).toBeVisible();
  expect(counts.starts).toBe(0);
  console.log('challenge',counts);
  // The other participant sees the same run with a different personal award.
  const second=await page.context().browser().newPage({baseURL: new URL(page.url()).origin, viewport:{width:390,height:844},reducedMotion:'reduce'});
  await second.addInitScript(key=>localStorage.setItem("sessionKey",key),b.sessionKey);
  await second.goto('/run-complete/'+run.id+'?field=1');
  const opponent=await credited(second,other,initial);
  const winner=after.spore>opponent.spore ? page : second;
  if(winner===page) {
    await page.goto('/run-complete/'+run.id);
  }
  await expect(winner.locator('.run-complete-hero h2')).toHaveText('Победа');
  await expect(winner.locator('.recap-replay')).toBeVisible();
  await winner.locator('.recap-stats').click();
  await winner.locator('.recap-breakdown summary').last().evaluate(el=>el.scrollIntoView({block:'nearest'}));
  await shot(winner,'winner','Challenge winner, completion and additional winner bonus');
  await second.close();
});

test('[Req 1-F, 9-E] unavailable recap retries a read only, Escape returns Home',async({page,request})=>{
  const {call,counts}=await setup(page,request);
  const run=await call('/api/game-run/start','POST',{mode:'solo'});
  const route='/api/game-run/'+run.id;
  await call(route+'/abandon','POST',{});
  const gate=Promise.withResolvers();
  await page.route('**'+route,r=>gate.resolve(r),{times:1});
  await page.goto('/run-complete/'+run.id);
  const response=await gate.promise;
  await expect(page.locator('.recap-loading [role=status]')).toBeVisible();
  await response.fulfill({json:{success:true,data:null}});
  await expect(page.locator('.recap-loading [role=alert]')).toBeVisible();
  await shot(page,'retry','Unavailable recap and read-only retry');
  await page.locator('.recap-loading .primary').tap();
  await expect(page.locator('.recap .secondary')).toBeFocused();
  await expect(page.locator('.recap-trim.loaded')).toHaveAttribute('data-art','C');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('home-field-stage')).toBeVisible();
  expect(counts.starts+counts.ready).toBe(0);
});

test('[Req 14-I] plain trim keeps details and Home usable when Mushroom Edge fails', async ({page, request}) => {
  const {call, counts} = await setup(page, request);
  const run = await call('/api/game-run/start', 'POST', {mode:'solo'});
  await call('/api/game-run/'+run.id+'/abandon', 'POST', {});
  const writes = [];
  page.on('request', r => {
    if (r.method() === 'POST' && r.url().includes('/api/assets/')) writes.push(r.url());
  });
  const gate = Promise.withResolvers();
  await page.route('**/assets/C-*.png', r => gate.resolve(r), {times:1});
  await page.goto('/run-complete/'+run.id, {waitUntil:'domcontentloaded'});
  const image = await gate.promise;
  const stats = page.locator('.recap-stats');
  await stats.tap();
  await expect(stats).toHaveAttribute('aria-expanded','true');
  await image.abort();
  await expect(page.locator('.recap-frame')).toHaveCount(1);
  await expect(page.locator('.recap-trim')).toHaveCount(0);
  await expect(stats).toHaveAttribute('aria-expanded','true');
  await shot(page,'plain','Open details after unavailable Mushroom Edge');
  await page.locator('.recap .secondary').tap();
  await expect(page.getByTestId('home-field-stage')).toBeVisible();
  expect(counts.starts+counts.ready).toBe(0);
  expect(writes).toEqual([]);
});

for (const lang of ['ru', 'en']) {
  test('[Req 12-B/C/D, 14-I] final solo replay shows Thalla before reload · '+lang, async ({page, request}) => {
    const { call } = await setup(page, request);
    await page.addInitScript(locale => localStorage.setItem('mushroomPreferredLang', locale), lang);
    const run = await call('/api/game-run/start', 'POST', {mode:'solo'});
    const route = '/api/game-run/'+run.id;
    // Leave the deciding Ready and its actual replay to the browser. The
    // existing recovery test deliberately reloads before Continue.
    let data = run;
    while (data.player.livesRemaining > 1 && data.player.completedRounds < 8) {
      data = await call(route+'/ready', 'POST', {});
    }
    await page.goto('/prep');
    const art = [];
    page.on('request', req => {
      if (/\/thalla-(cleared|eliminated)-/.test(req.url())) art.push(req.url());
    });
    for (let round = data.player.completedRounds; round < 9; round++) {
      await waitForPrepReady(page);
      await page.locator('.prep-ready-btn').tap();
      await page.locator('.arena .replay-speed-btn').last().tap();
      await result(page);
      // The first Ready response may only contain a pending reaction.
      data = await call(route);
      await page.locator('.replay-result-button-full').tap();
      if (data.status === 'completed') break;
    }
    expect(data.status).toBe('completed');
    const tone = data.endReason === 'max_rounds' ? 'cleared' : 'eliminated';
    const image = page.locator('.recap-chibi');
    await expect(image).toHaveAttribute('src', new RegExp('/thalla-'+tone+'-'));
    await image.evaluate(img => img.decode());
    expect(art.some(url => url.includes('/thalla-cleared-'))).toBeTruthy();
    expect(art.some(url => url.includes('/thalla-eliminated-'))).toBeTruthy();
    await expect(page.locator('.recap .secondary')).toBeFocused();
    expect(new URL(page.url()).search).toBe('');
    await shot(page, 'live-'+lang, 'Final solo replay, Thalla before any reload');
  });
}
