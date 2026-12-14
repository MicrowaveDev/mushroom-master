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
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+"/tmp/r1-"+job+Date.now()+".sqlite"});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4851,'127.0.0.1');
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
  page.setDefaultTimeout(30000);
  const errors=[],posts=[],trace={lang,job,posts,errors,shots:[],rounds:[]};
  const id=n=>page.getByTestId(n), loc=s=>page.locator(s);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.method()==='POST')posts.push(new URL(req.url()).pathname)});
  const account={telegramId:24651+Number(lang==='ru'),tutorialEnabled:true};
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
        save(name,{...data,box,url:new URL(page.url()).pathname,zoom});
        trace.shots.push(name);
        assert(!data.overflowX&&!data.brokenImages.length&&(!box||box.hit),JSON.stringify({name,box}));
      }
    }
  }
  try{
    trace.initial=snapshot();
    assert.equal(trace.initial.runs.length,0);
    await visit();
    const action=id('field-action');
    await shot('home',action,true);
    await id('field-menu').press('Enter');
    await id('field-profile').tap();
    await id('journal-History').tap();
    await id('journal-list').locator('p').waitFor();
    await page.evaluate(()=>window.back());
    if(await loc('dialog[open]').count())await page.keyboard.press('Escape');
    await action.waitFor();
    const release=Promise.withResolvers(),received=Promise.withResolvers();
    const history=[];
    page.on('framenavigated',frame=>{if(frame===page.mainFrame())history.push(new URL(frame.url()).pathname)});
    page.on('request',req=>{if(req.isNavigationRequest())trace.reload=true});
    await page.route('**/api/game-run/start',async route=>{
      const response=await route.fetch();
      trace.status=response.status();
      const {data}=await response.json();
      trace.offer=data.shopOffer;
      trace.run=data.id;
      received.resolve();
      await release.promise;
      await route.abort('failed');
    },{times:1});
    await action.evaluate(el=>{el.click();el.click()});
    await received.promise;
    await expect(action).toBeDisabled();
    trace.pending=snapshot();
    assert.equal(trace.status,200);
    assert.equal(trace.pending.runs.length,1);
    assert.equal(trace.pending.runs[0].game_run_id,trace.run);
    await shot('loading');
    release.resolve();
    if(!recovery){
      await expect(action).toContainText(/снова|Retry/);
      await shot('lost',action);
      const response=page.waitForResponse('**/api/game-run/start');
      await action.tap();
      trace.retry=(await response).status();
      assert.equal(trace.retry,409);
      await expect(action).toContainText(/снова|Retry/);
      await shot('retry',action,true);
      assert.equal(posts.filter(p=>p==='/api/game-run/start').length,2);
    }else{
      await waitForPrepReady(page,30000);
      await expect(loc('.shop-item')).toHaveCount(5);
      await expect(loc('#tutorial-title-buy_first_item')).toBeVisible();
      await expect(loc('.shop-item')).toHaveCount(trace.offer.length);
      trace.uiOffer=await loc('.shop-item').evaluateAll(nodes=>nodes.map(el=>el.dataset.artifactId));
      assert.deepEqual(trace.uiOffer,trace.offer);
      assert.equal(posts.filter(p=>p==='/api/game-run/start').length,1);
      assert.deepEqual(history,['/game-run/'+trace.run]);
      assert(!trace.reload);
      await shot('workshop',null,true);
      await shot('offer',loc('.shop-item').first(),true);
    }
    trace.final=snapshot();
    trace.history=history;
    assert.deepEqual(trace.pending,trace.final);
    const fresh=await call('/api/bootstrap');
    assert.equal(fresh.activeGameRun.id,trace.run);
    trace.used=fresh.battleLimit.used;
    assert.deepEqual(errors,[]);
    console.log(lang,job,trace.status,trace.retry,trace.run,history,posts);
  }finally{save(lang+'-trace',trace);await page.close()}
 }
}finally{await browser.close();server.close()}
