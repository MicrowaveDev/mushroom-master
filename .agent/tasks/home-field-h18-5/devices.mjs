import {fork} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import express from 'express';
import puppeteer from 'puppeteer';
import {chromium,expect} from '@playwright/test';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
const dir='.agent/tasks/home-field-h18-5/raw/', baseURL='http://127.0.0.1:4815';
const A='frame.mycelium',C='frame.mushroom_edge';
assert(!existsSync('.env')&&!process.env.DATABASE_URL);
if(process.send){
  Object.assign(process.env,{HOME_FIELD_ENABLED:'true',HOME_FIELD_RENDERER:'phaser',HOME_FIELD_FRAMES_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false'});
  const {getDb,query}=await import('../../../app/server/db.js');
  assert.equal((await getDb()).sequelize.__storagePath,process.env.SQLITE_STORAGE);
  process.env.NODE_ENV='test';
  const {createApp}=await import('../../../app/server/create-app.js');
  const {grantCurrencyForPlayer,getWalletState}=await import('../../../app/server/services/wallet-service.js');
  const root='tmp/closed-pilot/dist',app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(await createApp({testFrameCatalog:()=>[{assetId:C,access:'default'},...[A,'frame.amber_leaves'].map(assetId=>({assetId,access:'offer',price:12,currencyCode:'soft_coin'}))]}));
  app.listen(4815,'127.0.0.1',()=>process.send('ready'));
  process.on('message',async({id,grant})=>{
    if(grant)await grantCurrencyForPlayer({playerId:id,amount:50,reason:'test_wallet_grant',sourceType:'test'});
    const rows=async(sql)=>(await query(sql,[id])).rows;
    const ledger=await rows("SELECT id,delta FROM player_wallet_transactions WHERE player_id=$1 AND reason='asset_purchase'");
    const grants=await rows("SELECT asset_id,acquisition_source_id FROM player_asset_instances WHERE player_id=$1 AND asset_id LIKE 'frame.%'");
    const slots=await rows("SELECT asset_id FROM player_equipped_assets WHERE player_id=$1 AND slot='window_frame'");
    if(grants.length)assert.equal(grants[0].acquisition_source_id,ledger[0].id);
    process.send({balance:(await getWalletState(id)).balance,ledger:ledger.map(x=>x.delta),grants:grants.map(x=>x.asset_id),slots:slots.map(x=>x.asset_id)});
  });
}else{
  const sqlite=process.cwd()+'/tmp/devices-'+Date.now()+'.sqlite';
  const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
  let child;
  async function start(){
    child=fork(new URL(import.meta.url),[],{env:{...process.env,SQLITE_STORAGE:sqlite}});
    assert.equal((await once(child,'message'))[0],'ready');
    console.log('ready',child.pid);
  }
  async function stop(){child.kill();await once(child,'exit')}
  async function state(user,grant=false){
    child.send({id:user.player.id,grant});
    const [result]=await once(child,'message');
    console.log(JSON.stringify(result));
    return result;
  }
  async function device(width,lang,telegramId){
    const context=await browser.newContext({baseURL,viewport:{width,height:width===390?844:900},hasTouch:width===390,reducedMotion:'reduce'});
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const user=await createSession(page.request,{telegramId,lang});
    await page.addInitScript(([k,l])=>{localStorage.sessionKey=k;localStorage.mushroomPreferredLang=l},[user.sessionKey,lang]);
    const call=(...args)=>api(page.request,user.sessionKey,...args);
    return {user,page,call};
  }
  const action=p=>p.locator('[data-testid=frame-action]:visible');
  async function open(p){
    await p.goto('/home');
    await expect(p.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
    for(const id of ['field-menu','field-shop','catalog-frames'])await p.getByTestId(id).click();
    await p.locator('.catalog-view').nth(1).click();
    await expect(action(p)).toBeEnabled();
  }
  async function snap(p,folder,name){
    assert(!new URL(p.url()).search);
    await p.evaluate(()=>document.fonts.ready);
    await captureScreenshot(p,dir+folder,name+'.png',{fullPage:false,preserveScroll:true,description:folder+' '+name});
  }
  try{
    await start();
    for(const folder of ['before','return','devices'])mkdirSync(dir+folder,{recursive:true});
    const x=await device(390,'ru',92001), y=await device(1440,'en',92001), z=await device(390,'ru',92002);
    assert.equal(x.user.player.id,y.user.player.id);assert.notEqual(x.user.sessionKey,y.user.sessionKey);
    assert.notEqual(x.user.player.id,z.user.player.id);
    for(const d of [x,z])await d.call('/api/active-character','PUT',{mushroomId:'thalla'});
    const run=await x.call('/api/game-run/start','POST',{mode:'solo'});
    await x.call('/api/game-run/'+run.id+'/abandon','POST',{});
    async function recap(d,lang,art,folder){
      await d.page.goto('/run-complete/'+run.id);
      await d.page.locator('.live-recap-frame .recap-trim.loaded[data-art='+art+']').waitFor();
      await snap(d.page,folder,lang+'-recap');
    }
    const clean=await state(x.user,true);
    assert.deepEqual(clean,{balance:50,ledger:[],grants:[],slots:[]});
    for(const [d,lang] of [[x,'ru'],[y,'en']]){
      await recap(d,lang,'C','before');
      await open(d.page);
      await expect(d.page.locator('[data-choice=C]')).toContainText('✓');
      await snap(d.page,'before',lang+'-preview');
      await action(d.page).click();
      await expect(d.page.locator('.frame-bill')).toContainText('38');
    }
    assert.deepEqual(await state(x.user),clean);
    const tab=await x.page.context().newPage();
    await open(tab);await action(tab).click();
    const buy='**/api/assets/'+A+'/purchase';
    const committed=Promise.withResolvers();
    let attempts=0;
    await x.page.route(buy,async r=>{
      attempts++;
      const response=await r.fetch();
      assert.equal(response.status(),200);
      committed.resolve();
      await new Promise(resolve=>setTimeout(resolve,14500));
      await r.abort().catch(()=>{});
    });
    await action(x.page).click();
    await committed.promise;
    const startTime=Date.now();
    await x.page.context().setOffline(true);
    const paid={balance:38,ledger:[-12],grants:[A],slots:[]};
    assert.deepEqual(await state(x.user),paid);
    await action(y.page).click();
    await expect(action(y.page)).toHaveText(/Apply/);
    await stop();
    await expect(x.page.locator('[data-page=checkout] .frame-status')).toContainText(/проверить|verify/,{timeout:35000});
    await expect(action(x.page)).toHaveCount(0);
    await snap(x.page,'devices','offline');
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,65000-(Date.now()-startTime))));
    await start();
    await x.page.context().setOffline(false);
    console.log('offline ms',Date.now()-startTime);
    await x.page.locator('[data-page=checkout] button:visible').click();
    await expect(action(x.page)).toHaveText(/Применить|Apply/);
    assert.equal(attempts,1);
    await action(tab).click();
    await expect(action(tab)).toHaveText(/Применить|Apply/);
    assert.deepEqual(await state(y.user),paid);
    await action(y.page).click();
    await expect(y.page.locator('[data-page=checkout] .frame-status')).toContainText(/Equipped/);
    assert.deepEqual(await state(x.user),{...paid,slots:[A]});
    for(const mushroomId of ['lomie','thalla']){
      await y.call('/api/active-character','PUT',{mushroomId});
      assert.equal((await x.call('/api/profile')).windowFrames.selectedId,A);
    }
    for(const [width,lang] of [[390,'ru'],[1440,'en']]){
      const d=await device(width,lang,92001);
      assert.equal(d.user.player.id,x.user.player.id);
      const profile=(await d.call('/api/bootstrap')).windowFrames;
      assert.equal(profile.selectedId,A);assert(profile.items.find(i=>i.assetId===A).owned);
      await recap(d,lang,'A','return');
      const p=d.page;
      await p.goto('/home');
      for(const id of ['field-menu','field-shop','catalog-frames'])await p.getByTestId(id).click();
      await p.locator('.catalog-view').nth(1).click();
      await expect(p.locator('[data-choice=A]')).toContainText('✓');
      await expect(p.locator('.frame-status')).toContainText(/Куплено|Purchased/);
      await snap(p,'return',lang+'-preview');
      for(const art of ['C','A']){
        await p.locator('[data-choice='+art+']').click();
        await expect(action(p)).toHaveText(/Применить|Apply/);
        await action(p).click();
        await expect(p.locator('[data-choice='+art+']')).toContainText('✓');
        assert.deepEqual(await state(x.user),{...paid,slots:[art==='A'?A:C]});
      }
    }
    const other=await z.call('/api/assets/frames');
    assert.equal(other.selectedId,C);assert(!other.items.find(i=>i.assetId===A).owned);
    assert.deepEqual(await state(z.user),{...clean,balance:0});
    console.log('devices PASS');
  }finally{if(child?.exitCode===null&&!child.killed)await stop();await browser.close()}
}
