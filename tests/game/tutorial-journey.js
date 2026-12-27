import assert from 'node:assert/strict';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

export async function tutorialJourney(page, request, lang, {before = false, field = ''} = {}) {
  const {width} = page.viewportSize();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(9000);
  const id = name => page.getByTestId(name);
  const activate = locator => width < 720 ? locator.tap() : locator.click();
  const tip = id('tutorial-popup');
  const shot = async label => {
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
    await captureScreenshot(page,'.agent/tasks/home-field-h6-fix/raw/frames',width+'-'+lang+'-'+label+'.png',
      {description:'H13 tutorial '+label, fullPage:false, preserveScroll:true});
  };
  const reachable = async locator => {
    await locator.waitFor();
    assert(await locator.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }), String(locator));
  };
  await resetDevDb(request);
  const user = await createSession(request,{telegramId:6101,name:'Ash'});
  const peer = await createSession(request,{telegramId:6102,name:'Moss'});
  const call = (...args) => api(request,user.sessionKey,...args);
  const other = (...args) => api(request,peer.sessionKey,...args);
  for (const player of [call,other]) await player('/api/active-character','PUT',{mushroomId:'thalla'});
  await call('/api/friends/add-by-code','POST',{friendCode:(await other('/api/bootstrap')).player.friendCode});
  await other('/api/friends/challenges','POST',{friendPlayerId:user.player.id});
  const replay = {versionSeen:1,disabled:false,replayPending:true,seenStepIds:[]};
  await call('/api/settings','POST',{lang,tutorial:replay});
  await page.goto('/');
  await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  let starts = 0, accepts = 0;
  page.on('request',r=>{
    if(r.url().endsWith('/api/game-run/start')) starts++;
    if(r.url().endsWith('/accept')) accepts++;
  });

  // Mimic a legacy tab that left exactly the opposite preference in session storage.
  // Hold the real response until the application has had time to render a cached frame.
  async function delayedHome(pending) {
    const snapshot = await call('/api/bootstrap');
    assert.equal(snapshot.settings.tutorial.replayPending,pending);
    snapshot.settings.tutorial.replayPending = !pending;
    await page.evaluate(bootstrap=>sessionStorage.setItem('mushroomBootstrapCache',
      JSON.stringify({sessionKey:localStorage.getItem('sessionKey'),bootstrap})),snapshot);
    let release, arrived;
    const gate = new Promise(resolve=>{release=resolve;});
    const held = new Promise(resolve=>{arrived=resolve;});
    await page.route('**/api/bootstrap',async route=>{
      const response = await route.fetch();
      arrived();
      await gate;
      await route.fulfill({response});
    },{times:1});
    await page.goto('/home'+field,{waitUntil:'domcontentloaded'});
    await Promise.race([held,page.waitForTimeout(8000).then(()=>{ throw Error('No bootstrap request'); })]);
    await page.waitForTimeout(450);
    try {
      assert(await page.evaluate(()=>sessionStorage.getItem('mushroomBootstrapCache')===null));
      assert.equal(await page.locator('dialog,[role=dialog],canvas').count(),0);
    } finally { release(); }
    // Observe from the first available HUD frame, without networkidle or waiting for the scene.
    await page.waitForFunction(()=>{
      const menu = document.querySelector('[data-testid=field-menu]:enabled');
      if (!menu) return false;
      window.tutorialPeak = 0;
      const observe = () => {
        window.tutorialPeak = Math.max(window.tutorialPeak,
          document.querySelectorAll('dialog[open],.tutorial-popup[role=dialog]').length);
      };
      new MutationObserver(observe).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
      observe();
      menu.click();
      return true;
    });
    await id('field-friends').click();
    await page.locator('.grove[aria-busy=false] .friends-code-value').waitFor();
    const count = await page.getByRole('dialog').count();
    console.log('HOME',width,lang,{pending,count,peak:await page.evaluate(()=>window.tutorialPeak)});
    if(!before) {
      assert.equal(count,1);
      assert.equal(await page.evaluate(()=>window.tutorialPeak),1);
      assert.equal(await tip.count(),0);
    }
  }
  await delayedHome(true);
  const connected = page.waitForResponse(r=>r.url().includes('/events?') && r.status()===200);
  await activate(page.locator('[data-accept]'));
  await connected;
  await waitForPrepReady(page);
  await page.locator('#tutorial-title-buy_first_item').waitFor();
  const run = (await call('/api/bootstrap')).activeGameRun;
  assert.equal(run.mode,'challenge');
  await other('/api/game-run/'+run.id+'/ready','POST',{});
  await page.locator('.prep-opponent-ready').waitFor();
  await other('/api/game-run/'+run.id+'/unready','POST',{});
  await page.locator('.prep-opponent-waiting').waitFor();
  await delayedHome(false);
  await page.locator('[data-resume]').waitFor();
  await shot('friends');
  if (!before) {
    await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
    await reachable(page.locator('[data-resume]'));
    assert.equal(await page.getByRole('dialog').count(),1);
    assert.equal(await page.evaluate(()=>window.tutorialPeak),1);
    await shot('settled');
  }
  await page.keyboard.press('Escape');
  await id('field-friends').waitFor();
  if(!before) assert.equal(await tip.count(),0);
  await page.goBack();
  await page.locator('dialog[open]').waitFor({state:'detached'});
  if (!before) {
    await page.locator('#tutorial-title-home_start').waitFor();
    await page.locator('.tutorial-popup--inline').waitFor();
    await reachable(id('field-action'));
    await reachable(page.locator('.tutorial-popup-close'));
    await shot('home');
    await activate(page.locator('.tutorial-popup-close'));
    await tip.waitFor({state:'detached'});
    assert.equal((await call('/api/bootstrap')).activeGameRun.id,run.id);
  }
  assert.equal(accepts,1);
  assert.equal(starts,0);
  await page.waitForLoadState('networkidle');
  await page.goto('about:blank');
  const solo = await createSession(request,{telegramId:6103,tutorialEnabled:true});
  const play = (...args) => api(request,solo.sessionKey,...args);
  await play('/api/active-character','PUT',{mushroomId:'thalla'});
  await play('/api/settings','POST',{lang});
  const game = await play('/api/game-run/start','POST',{mode:'solo'});
  await play('/api/dev/game-run/'+game.id+'/force-shop','POST',{artifactIds:['spore_needle','trefoil_sack']});
  await page.addInitScript(key=>localStorage.setItem('sessionKey',key),solo.sessionKey);
  await page.goto('/prep'+field,{waitUntil:'networkidle'});
  await waitForPrepReady(page);
  await page.locator('#tutorial-title-buy_first_item').waitFor();
  await activate(page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first());
  const step = page.locator('#tutorial-title-place_artifact');
  await step.waitFor();
  await page.locator('.tutorial-popup--inline').waitFor();
  await shot('placement');
  const item = page.locator('.container-item').first();
  await activate(item);
  const menu = id('backpack-context-menu');
  await menu.waitFor();
  await reachable(id('backpack-auto-place'));
  const overlap = await menu.evaluate(el=>{
    const m=el.getBoundingClientRect();
    return [...document.querySelectorAll('.tutorial-popup-title,.tutorial-popup-close')].map(node=>{
      const r=node.getBoundingClientRect();
      return Math.max(0,Math.min(m.bottom,r.bottom)-Math.max(m.top,r.top)) *
        Math.max(0,Math.min(m.right,r.right)-Math.max(m.left,r.left));
    });
  });
  console.log('MENU',width,lang,JSON.stringify(overlap));
  await shot('selection');
  if(!before){
    assert.equal(await tip.count(),0);
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    await step.waitFor();
    await page.locator('.tutorial-popup--inline').waitFor();
    await reachable(page.locator('.hint-options'));
    await shot('restored');
    assert(!((await play('/api/bootstrap')).settings.tutorial.seenStepIds.includes('place_artifact')));
    await activate(item);
    await activate(id('backpack-auto-place'));
    await page.locator('#tutorial-title-automatic_artifacts').waitFor();
    await page.locator('.tutorial-popup--inline').waitFor();
    // The shortest workshop scrolls under its fixed action row.
    if (width === 375) await page.locator('.tutorial-popup').evaluate(el=>el.scrollIntoView({block:'center'}));
    await activate(page.locator('.hint-options'));
    await reachable(page.locator('.tutorial-popup-skip'));
    await shot('placed');
    const skipped = page.waitForResponse(r=>r.url().endsWith('/api/settings') &&
      r.request().postDataJSON()?.tutorial?.disabled===true);
    await activate(page.locator('.tutorial-popup-skip'));
    assert((await skipped).ok());
    await tip.waitFor({state:'hidden'});
    assert(await page.locator('.prep-ready-btn').isEnabled());
    await reachable(page.locator('.prep-ready-btn'));
    assert.equal((await play('/api/bootstrap')).activeGameRun.id,game.id);
  }
  // Let any last tutorial preference write settle before resetting SQLite on the next case.
  await page.waitForLoadState('networkidle');
  assert.deepEqual(errors,[]);
  console.log('DONE',width,lang);
}
