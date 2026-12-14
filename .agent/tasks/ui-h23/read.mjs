import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;

assert(['before','after'].includes(job)&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_FRAMES_ENABLED:'true',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+"/tmp/h23-"+job+Date.now()+".sqlite"});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4863,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {waitForPrepReady} from '../../../tests/game/e2e-helpers.js';
const sql=q=>JSON.parse(execFileSync('sqlite3',['-json','-readonly',process.env.SQLITE_STORAGE,q],{encoding:'utf8'}).trim()||'[]');
const save=(name,data)=>fs.writeFileSync(folder+'/'+name+'.json',JSON.stringify(data,null,2)+'\n');
const recovery=job==='after';
console.log(process.env.SQLITE_STORAGE);
try{
 for(const lang of ['ru','en']){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  const errors=[],posts=[],trace={lang,job,posts,errors,shots:[],rounds:[]};
  const id=n=>page.getByTestId(n), loc=s=>page.locator(s);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.method()==='POST')posts.push(new URL(req.url()).pathname)});
  const account={telegramId:23550+Number(lang==='ru'),tutorialEnabled:true};
  let {sessionKey,player}=await createSession(page.request,account);
  const call=(...args)=>api(page.request,sessionKey,...args);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await call('/api/settings','POST',{lang});
  assert.match(player.id,/^player_\w+$/);
  const where=" where player_id='"+player.id+"'";
  function snapshot(){
    const table=(name,fields='*',extra='')=>sql('select '+fields+' from '+name+where+extra);
    return {runs:table('game_run_players join game_runs on game_runs.id=game_run_id','game_run_id,status,completed_rounds,wins,losses,coins'),
      items:table('game_run_loadout_items','id,artifact_id,x,y,round_number,active',' order by round_number,id'),
      rounds:table('game_rounds','round_number,battle_id,outcome,spore_awarded,mycelium_awarded',' order by round_number'),
      rewards:table('battle_rewards','battle_id,spore_delta,mycelium_delta,reward_scope',' order by battle_id'),
      tx:table('player_wallet_transactions','delta,balance_after,reason,source_id',' order by rowid'),
      wallet:table('player_wallet_balances','balance'," and currency_code='soft_coin'")[0]?.balance||0,
      mycelium:table('player_mushrooms','mycelium'," and mushroom_id='thalla'")[0]?.mycelium||0,
      season:table('player_season_runs','game_run_id,points,wins,losses,completed_rounds')};
  }
  async function visit(){
    await page.addInitScript(([key,lang])=>{
      localStorage.setItem('sessionKey',key);localStorage.setItem('mushroomPreferredLang',lang);
      window.Telegram={WebApp:{BackButton:{onClick(fn){window.back=fn},offClick(){},show(){},hide(){}}}};
    },[sessionKey,lang]);
    await page.goto('/home');
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false',{timeout:15000});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await page.evaluate(()=>{for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
      document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px')});
  }
  async function shot(state,target,matrix=false){
    for(const [width,height] of matrix?[[348,620],[375,667],[1280,900],[1440,900],[390,844]]:[[390,844]]){
      for(const zoom of matrix?[125,100]:[100]){
        await page.setViewportSize({width,height});
        await page.evaluate(async z=>{
          for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
            document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px');
          document.documentElement.style.fontSize=z+'%';
          await document.fonts.ready;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        },zoom);
        if(state==='12-recap'){
          await expect(loc('.recap-chibi')).toBeInViewport({ratio:0.98});
        }
        const name=[lang,state,width,zoom].join('-');
        if(target)await target.evaluate(el=>el.scrollIntoView({block:'nearest'}));
        await page.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth));
        const box=target&&await target.evaluate(el=>{
          const {x,y,width,height}=el.getBoundingClientRect();
          return {x,y,width,height,hit:el.contains(document.elementFromPoint(x+width/2,y+height/2)),text:el.innerText};
        });
        assert.equal(new URL(page.url()).search,'');
        await captureScreenshot(page,folder,name+'.png',{fullPage:false,preserveScroll:true,description:job+' '+name});
        const data=JSON.parse(fs.readFileSync(folder+'/'+name+'.json'));
        const hero=state.startsWith('12-')?await loc('.recap-chibi').boundingBox():undefined;
        let layout;
        if(recovery && state==='01-home'){
          const [left,right]=await Promise.all(['journey','arena'].map(g=>loc('.field-gate--'+g+' span').boundingBox()));
          const ring=await id('field-ring').boundingBox(),hint=await id('field-hint').boundingBox();
          layout={left,right,ring,hint};
          assert(left.x>=0&&right.x+right.width<=width&&left.x+left.width+3<=right.x,JSON.stringify(layout));
          assert(ring.y+ring.height<hint.y&&hint.y+hint.height<(await loc('.field-dock').boundingBox()).y);
          await expect(id('tutorial-popup')).toHaveCount(0);
        }
        if(recovery && state==='05-offer'){
          layout=await loc('.shop-item').evaluateAll(nodes=>nodes.map(el=>{
            const b=el.getBoundingClientRect(),p=el.querySelector('.shop-item-price').getBoundingClientRect();
            const top=document.querySelector('.prep-topbar').getBoundingClientRect().bottom;
            const bottom=document.querySelector('.workshop-actions').getBoundingClientRect().top;
            return {y:b.y,end:p.bottom,top,bottom,price:el.innerText,hit:[b,p].every(r=>el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))};
          }));
          assert(layout.length===5&&layout.every(p=>p.hit&&p.y>=p.top&&p.end<=p.bottom&&/\d/.test(p.price)),JSON.stringify(layout));
        }
        save(name,{...data,hero,box,layout,url:new URL(page.url()).pathname,zoom});
        trace.shots.push(name);
        assert(!data.overflowX&&!data.brokenImages.length&&(!box||box.hit),JSON.stringify({name,box}));
      }
    }
  }
  try{
    trace.initial=snapshot();assert.equal(trace.initial.runs.length,0);
    await visit();
    const action=id('field-action');
    await shot('01-home',action,true);
    if(recovery){
      await page.setViewportSize({width:348,height:620});
      await page.evaluate(()=>document.documentElement.style.fontSize='125%');
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const ring=await id('field-ring').boundingBox();
      await page.touchscreen.tap(ring.x+ring.width/2,ring.y+ring.height/2);
      await expect(id('field-ring')).toHaveCount(0);
      await shot('01-walk',action,true);
      await page.reload({waitUntil:'networkidle'});
      await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false');
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      await expect(id('field-ring')).toHaveCount(0);
      await id('field-menu').tap();await id('field-shop').tap();await id('catalog-frames').tap();
      await loc('.catalog-view').nth(1).tap();
      await loc('.catalog-sample .recap-trim.loaded[data-art=A]:visible').waitFor();
      await expect(loc('.frame-status')).toContainText(/Только примерка|Preview only/);
      await expect(id('frame-action')).toHaveCount(0);
      await shot('01-frame',loc('dialog > header button'),true);
      for(const origin of [loc('.catalog-view').nth(1),id('field-shop'),id('field-menu')]){
        await page.evaluate(()=>window.back());await expect(origin).toBeFocused();
      }
      await id('field-squad').tap();await id('squad-thalla').waitFor();
      await shot('01-squad',loc('dialog > header button'));
      await page.keyboard.press('Escape');await expect(id('field-squad')).toBeFocused();
      assert(!posts.some(p=>p.includes('/assets/')));
    }
    await id('field-menu').press('Enter');await id('field-profile').tap();await id('journal-History').tap();
    await id('journal-list').locator('p').waitFor();
    await shot('02-empty',loc('dialog > header button'));
    await page.evaluate(()=>window.back());
    if(await loc('dialog[open]').count())await page.keyboard.press('Escape');
    await action.waitFor();
    const visits=[],requests=[],responses=[];
    const visitListener=f=>{if(f===page.mainFrame()) visits.push(new URL(f.url()).pathname)};
    const requestListener=r=>{
      const path=new URL(r.url()).pathname;
      if(r.isNavigationRequest()||path.endsWith('/start')||path.endsWith('/bootstrap'))
        requests.push({method:r.method(),path,navigation:r.isNavigationRequest()});
    };
    const responseListener=r=>responses.push([new URL(r.url()).pathname,r.status()]);
    page.on('framenavigated',visitListener);page.on('request',requestListener);page.on('response',responseListener);
    trace.entry={visits,requests,responses};
    if(recovery){
      const release=Promise.withResolvers(),received=Promise.withResolvers();
      await page.route('**/api/game-run/start',async route=>{
        const res=await route.fetch();
        received.resolve(res);
        await release.promise;
        await route.abort('failed');
      },{times:1});
      await action.evaluate(el=>{el.click();el.click()});
      const res=await received.promise;
      trace.response=res.status();assert.equal(trace.response,200);
      const committed=(await res.json()).data;
      trace.committed={id:committed.id,offer:committed.shopOffer};
      await expect(action).toBeDisabled();
      trace.pending=snapshot();assert.equal(trace.pending.runs.length,1);
      await shot('03-loading');
      const read=page.waitForResponse('**/api/bootstrap');
      release.resolve();
      const bootstrap=await read;
      assert(bootstrap.ok());
      const fresh=(await bootstrap.json()).data;
      trace.restoredStart={id:fresh.activeGameRun.id,offer:fresh.activeGameRun.shopOffer,used:fresh.battleLimit.used};
      assert.equal(fresh.activeGameRuns.length,1);
      assert.deepEqual(trace.restoredStart,{...trace.committed,used:1});
    }else await action.tap();
    await waitForPrepReady(page);
    trace.started=snapshot();assert.equal(trace.started.runs.length,1);
    const run=trace.started.runs[0].game_run_id,route='/api/game-run/'+run;
    const fresh=await call('/api/bootstrap');
    assert.equal(fresh.activeGameRun.id,run);
    trace.used=fresh.battleLimit.used;assert.equal(trace.used,1);
    await expect(loc('.shop-item')).toHaveCount(5);
    trace.uiOffer=await loc('.shop-item').evaluateAll(nodes=>nodes.map(el=>el.dataset.artifactId));
    assert.deepEqual(trace.uiOffer,fresh.activeGameRun.shopOffer);
    await shot('04-entry',loc('.shop-item').first());
    page.off('framenavigated',visitListener);page.off('request',requestListener);page.off('response',responseListener);
    assert.deepEqual(visits,['/game-run/'+run]);
    assert(!requests.some(r=>r.navigation)&&!responses.some(([,status])=>status===409));
    assert.deepEqual(requests.map(r=>r.method+' '+r.path),recovery?['POST /api/game-run/start','GET /api/bootstrap']:['POST /api/game-run/start']);
    if(recovery){
      assert.deepEqual(trace.pending,trace.started);
      assert.equal(run,trace.committed.id);
      assert.deepEqual(trace.uiOffer,trace.committed.offer);
    }
    // Entry assertions are complete. Normalise only the training item for the two branches.
    await call('/api/dev/game-run/'+run+'/force-shop','POST',{artifactIds:['spore_needle','trefoil_sack','birchbark_hook','root_shell','burning_cap']});
    await page.reload({waitUntil:'networkidle'});await waitForPrepReady(page);
    const ready=loc('.prep-ready-btn'),tip=id('tutorial-popup');
    await loc('#tutorial-title-buy_first_item').waitFor();
    await expect(loc('.shop-item')).toHaveCount(5);
    await shot('05-workshop',ready,true);
    if(recovery){
      await page.setViewportSize({width:348,height:620});
      await page.evaluate(()=>document.documentElement.style.fontSize='125%');
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      await tip.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
      await expect(id('tutorial-scroll')).toHaveText('↓');
      const cue=await id('tutorial-scroll').boundingBox();
      console.log('cue',cue,await id('tutorial-scroll').evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.className}));
      await page.touchscreen.tap(cue.x+cue.width/2,cue.y+cue.height/2);
      await expect(loc('.shop-item').first()).toBeFocused();
    }
    await shot('05-offer',loc('.shop-item').first(),true);
    const copy=loc('.tutorial-popup-body'), original=await copy.innerText();
    await copy.evaluate(el=>el.textContent=(el.innerText+' ').repeat(3));
    await shot('05-long',loc('.tutorial-popup-skip'),true);
    await copy.evaluate((el,text)=>el.textContent=text,original);
    await loc('.shop-item[data-artifact-id=spore_needle]').tap();
    await loc('#tutorial-title-place_artifact').waitFor();
    await expect(id('workshop-auto')).toBeFocused();
    trace.chosen=snapshot();await shot('06-selected',id('workshop-auto'));
    if(recovery){
      const next=await createSession(page.request,account);
      assert.equal(next.player.id,player.id);assert.notEqual(next.sessionKey,sessionKey);
      sessionKey=next.sessionKey;trace.sessionChanged=true;
      await visit();await expect(action).toHaveAccessibleName(/Продолжить|Continue/);
      await action.press('Enter');await waitForPrepReady(page);
      await expect(tip).toContainText(/Переместить|Move/);
      trace.restored=snapshot();assert.deepEqual(trace.restored,trace.chosen);
      await shot('07-restored',loc('.container-item'));
      await loc('.container-item').tap();await id('backpack-move').press('Enter');
    }
    if(recovery)await loc('.artifact-inventory-grid [data-cell-x="2"][data-cell-y="0"]').tap();
    else await id('workshop-auto').tap();
    await loc('#tutorial-title-automatic_artifacts').waitFor();
    trace.placed=snapshot();
    const saved=page.waitForResponse(r=>r.url().endsWith('/api/settings')&&r.request().postDataJSON()?.tutorial?.disabled);
    await loc('.tutorial-popup-skip').tap();assert((await saved).ok());
    await shot('08-placed',ready,recovery);
    console.log(lang,'ready');
    const speed=loc('.arena .replay-speed-btn').last(),log=loc('.arena-log-toggle'),rows=loc('.arena-log li');
    for(let i=1;i<=9;i++){
      await waitForPrepReady(page);
      const resultResponse=page.waitForResponse('**'+route+'/ready');
      await ready.evaluate(el=>{el.click();el.click()});
      if(i===1){
        const event=loc('button.arena-event');
        await event.press('Space');await expect(event).toBeFocused();
        await shot('09-fight',event,true);
        await event.press('Enter');
      }
      await speed.tap();
      await id('replay-rewards').waitFor({timeout:30000});
      const data=await call(route),db=snapshot();
      console.log(lang,i,data.status,db.wallet,db.mycelium);
      trace.rounds.push(db);
      assert.equal(db.rounds.length,i);assert.equal(db.runs.length,1);
      if(data.status==='completed'){
        const payload=(await (await resultResponse).json()).data;
        trace.readyHero={player:payload.player?.mushroomId??null,lastRound:payload.lastRound.mushroomId};
        assert.equal(trace.readyHero.player||trace.readyHero.lastRound,'thalla');
        trace.battle=data.lastRound.battleId;
        trace.tone=data.endReason==='max_rounds'?'cleared':'eliminated';
        trace.document=await page.evaluate(()=>performance.timeOrigin);
        trace.hero=data.player.mushroomId;
        const boot=await call('/api/bootstrap');
        trace.roster=(boot.characters||boot.mushrooms||[]).map(h=>h.id);
        await shot('10-result',loc('.replay-result-button-full'),true);
        await page.keyboard.press('Escape');await id('restore-result').waitFor();
        await log.tap();await rows.first().waitFor();
        trace.live=await rows.allInnerTexts();
        await shot('11-log',log);
        await log.tap();await id('restore-result').tap();
      }
      await loc('.replay-result-button-full').evaluate(el=>{el.click();el.click()});
      if(data.status==='completed')break;
    }
    const replay=loc('.recap-replay');
    await expect(replay).toHaveAttribute('href','/replay/'+trace.battle);
    await expect(loc('.recap-trim.loaded')).toHaveAttribute('data-art','C');
    trace.final=snapshot();trace.earnings=await id('run-earnings').locator('b').allInnerTexts();
    const inspectArt=async()=>{
      await loc('.recap-trim.loaded').waitFor();
      const hero=loc('.recap-chibi');
      await expect(hero).toHaveAttribute('src',new RegExp('/thalla-'+trace.tone+'-'));
      await hero.evaluate(img=>img.decode());
      await expect(hero).toBeInViewport({ratio:0.98});
      await expect(loc('.recap .secondary')).toBeFocused();
      return page.evaluate(()=>({
        art:document.querySelector('.recap-art')?.outerHTML,
        assets:performance.getEntriesByType('resource').filter(r=>r.name.includes('thalla-')).map(r=>[new URL(r.name).pathname,r.responseStatus]),
        images:[...document.querySelectorAll('.recap-art img')].map(i=>[i.className,i.naturalWidth,i.naturalHeight])
      }));
    };
    trace.arrival=await inspectArt();
    console.log('recap',trace.arrival);
    await shot('12-recap',replay,true);
    assert.equal(trace.document,await page.evaluate(()=>performance.timeOrigin));
    for(const tone of ['cleared','eliminated'])assert(trace.arrival.assets.some(([url,status])=>url.includes('thalla-'+tone+'-')&&status===200));
    if(!recovery){
    await page.reload({waitUntil:'networkidle'});
    trace.refresh=await inspectArt();console.log('refresh',trace.refresh);
    await shot('12-refreshed',replay);
    assert.deepEqual(snapshot(),trace.final);
    assert.equal(trace.refresh.art,trace.arrival.art);
    assert.deepEqual(await id('run-earnings').locator('b').allInnerTexts(),trace.earnings);
    }
    await replay.press('Enter');
    await speed.tap();await loc('.arena .replay-result-button-full').waitFor({timeout:30000});
    await log.tap();await rows.first().waitFor();trace.replay=await rows.allInnerTexts();
    await shot('13-replay',log,true);
    assert.deepEqual(trace.live,trace.replay);
    assert.match(trace.battle,/^[\w-]+$/);
    trace.events=sql("select event_index,event_type from battle_events where battle_id='"+trace.battle+"' order by event_index");
    assert.equal(trace.events.length,trace.live.length);
    await log.tap();await loc('.arena .replay-result-button-full').tap();
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false');
    await shot('14-return',action);
    await page.reload({waitUntil:'networkidle'});
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false');
    trace.returned=snapshot();assert.deepEqual(trace.returned,trace.final);
    trace.wallet=await id('field-wallet').innerText();
    assert.equal(posts.filter(p=>p.endsWith('/start')).length,1);
    assert.equal(posts.filter(p=>p.endsWith('/ready')).length,trace.rounds.length);
    assert.deepEqual(errors,[]);
  }finally{
    console.log(page.url(),(await loc('body').innerText()).slice(0,480));
    save(lang+'-trace',trace);await page.close();
  }
 }
}finally{await browser.close();server.close()}
