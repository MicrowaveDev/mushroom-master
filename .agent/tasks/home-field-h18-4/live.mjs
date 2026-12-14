import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from '../../../tests/game/screenshot-capture.js';

const stage = process.argv[2];
const after = stage === 'after';
assert(['before','after'].includes(stage) && !existsSync('.env') && !process.env.DATABASE_URL);
const dir = '.agent/tasks/home-field-h18-4/raw/' + stage;
mkdirSync(dir,{recursive:true});
Object.assign(process.env, { HOME_FIELD_ENABLED:'true', HOME_FIELD_FORCE_FALLBACK:'false',
  HOME_FIELD_RENDERER:'phaser', HOME_FIELD_FRAMES_ENABLED:'true', SQLITE_STORAGE:process.cwd()+'/tmp/'+stage+Date.now()+".sqlite" });
assert(!existsSync(process.env.SQLITE_STORAGE));
const { getDb, query } = await import('../../../app/server/db.js');
assert.equal((await getDb()).sequelize.__storagePath, process.env.SQLITE_STORAGE);
process.env.NODE_ENV='test';
const { createApp } = await import('../../../app/server/create-app.js');
const ids={ C:'frame.mushroom_edge', A:'frame.mycelium', B:'frame.amber_leaves' };
const {grantCurrencyForPlayer,getWalletState}=await import('../../../app/server/services/wallet-service.js');
const {A,B,C}=ids;
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
let price=12;
const checks=[], errors=[];
async function run(mode,work){
  const root=mode==='ordinary'?'web/dist':'tmp/closed-pilot/dist';
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(await createApp(mode==='test'?{testFrameCatalog:()=>[
    {assetId:C,access:'default'},...[A,B].map(assetId=>({assetId,access:'offer',price,currencyCode:'soft_coin'}))
  ]}:{}));
  const server=app.listen(4814,'127.0.0.1');
  await once(server,'listening');
  try{
    for(const lang of ['ru','en']){
      price=12;
      const context=await browser.newContext({baseURL:'http://127.0.0.1:4814',hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
      const page=await context.newPage();page.setDefaultTimeout(12000);
      page.on('pageerror',e=>errors.push(e.message));
      const user=await createSession(page.request,{telegramId:7800+['ordinary','pilot','test'].indexOf(mode)*10+(lang==='ru'?1:2),lang});
      const call=(...args)=>api(page.request,user.sessionKey,...args);
      await call('/api/active-character','PUT',{mushroomId:'thalla'});
      await page.addInitScript(({sessionKey,lang})=>{
        if(!localStorage.sessionKey)localStorage.sessionKey=sessionKey;
        localStorage.mushroomPreferredLang=lang;
        window.Telegram={WebApp:{BackButton:{show(){},hide(){},onClick(fn){window.back=fn},offClick(){window.back=null}}}};
      },{sessionKey:user.sessionKey,lang});
      const id=s=>page.getByTestId(s),loc=s=>page.locator(s);
      const home=async()=>{
        await page.goto('/home');
        await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false');
        await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-safe-area-inset-right:4px}'});
      };
      const shot=async label=>{
        assert(!new URL(page.url()).search);
        await assertNoHorizontalOverflow(page);
        await assertImagesLoaded(page);
        await captureScreenshot(page,dir,lang+'-'+label+'.png',{fullPage:false,preserveScroll:true,description:stage+' '+label});
      };
      try{await work({page,lang,call,user,id,loc,home,shot})}
      catch(e){console.error(await loc('body').innerText());throw e}
      await context.close();
    }
  }finally{server.closeAllConnections();server.close()}
}
async function matrix({page,lang,call,id,loc,home,shot}){
  const writes=[];
  page.on('request',r=>{if(r.method()==='POST'&&/assets|game-run/.test(r.url()))writes.push(r.url())});
  await home();
  await id('field-menu').tap();await id('field-shop').tap();
  await id('catalog-frames').tap();
  await expect(loc('.catalog .recap-trim.loaded')).toHaveCount(3);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await shot('grid');
  await loc('.catalog-view').nth(1).tap();
  await loc('.catalog-preview .catalog-sample .recap-trim.loaded[data-art=A]').waitFor();
  for(const [width,height] of [[390,844],[1440,900],[348,620],[375,667],[1280,900]]){
    await page.setViewportSize({width,height});
    for(const scale of [100,125]){
      await page.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale);
      if(after)await inspect({page,lang,loc,id,width,height,scale,shot});
      else await shot(width+'-'+scale);
    }
  }
  await page.keyboard.press('Escape');
  await expect(loc('.catalog-view').nth(1)).toBeFocused();
  if(after)await failures({page,lang,loc,id,shot,home});
  assert.equal((await call('/api/assets/frames')).selectedId,C);
  assert.deepEqual(writes,[]);
  console.log(lang,'matrix PASS');
}
try{
 await run('pilot',matrix);
 if(after)await extra();
 assert.deepEqual(errors,[]);
 console.log('PASS',checks.length);
}finally{writeFileSync(dir+'/checks.json',JSON.stringify(checks));await browser.close()}
async function inspect({page,lang,loc,id,width,height,scale,shot}){
  const dialog=page.getByRole('dialog');
  const panel=loc('[data-page=preview]');
  await expect(dialog).toHaveCount(1);
  await expect(panel.locator('.recap-trim.loaded')).toHaveCount(4);
  for(const art of ['C','B','A']){
    const choice=loc('[data-choice='+art+']');
    const activate=async button=>{
      if(width<500)await button.tap();
      else{await button.focus();await page.keyboard.press('Enter')}
    };
    await activate(choice);
    await expect(choice).toHaveAttribute('aria-pressed','true');
    await panel.locator('.catalog-sample .loaded[data-art='+art+']').waitFor();
    const outcome=art==='B'?'loss':'win';
    await activate(loc('[data-result='+outcome+']'));
    await expect(panel.locator('.catalog-win img')).toHaveAttribute('src',new RegExp(outcome==='win'?'cleared':'eliminated'));
    await expect(panel.locator('.frame-status')).toContainText(art==='C'?/Установлено|Equipped/:/Только примерка|Preview only/);
    await expect(id('frame-action')).toHaveCount(0);
    await panel.evaluate(p=>p.scrollTop=0);
    await page.evaluate(()=>document.fonts.ready);
    const label=[width,scale,art].join('-');
    const data=await dialog.evaluate(d=>{
      const rect=e=>e.getBoundingClientRect().toJSON();
      const p=d.querySelector('[data-page=preview]');
      const overflow=[p,...p.querySelectorAll('*')].filter(e=>!e.matches('.recap-frame,.recap-trim')&&e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]);
      const buttons=[d.querySelector('header button'),...p.querySelectorAll('button')].map(e=>{
        e.scrollIntoView({block:'nearest'});
        const b=rect(e);
        return {...b,hit:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
      });
      p.scrollTop=0;
      return {box:rect(d),overflow,buttons,scroll:p.scrollHeight-p.clientHeight,motion:p.getAnimations({subtree:true}).map(a=>[a.transitionProperty,a.animationName,a.effect.target.className])};
    });
    checks.push({lang,label,...data});
    assert.deepEqual(data.motion,[]);
    assert.deepEqual(data.overflow,[],label);
    assert(data.box.top>=29&&data.box.bottom<=height-17&&data.buttons.every(b=>b.hit&&b.width>=44&&b.height>=44),JSON.stringify(data));
    if(art!=='C'||width===390||width===1440)await shot(label);
  }
}
async function extra(){
  await run('test',async({page,lang,call,user,id,loc,home,shot})=>{
    const writes=[];
    page.on('request',req=>{
      if(req.method()==='POST'&&req.url().includes('/api/assets/'))writes.push({
        path:new URL(req.url()).pathname,key:req.headers()['idempotency-key'],data:req.postDataJSON()
      });
    });
    const account=user.player.id;
    const grant=amount=>grantCurrencyForPlayer({playerId:account,amount,reason:'test_wallet_grant',sourceType:'test'});
    const wallet=async()=> (await getWalletState(account)).balance;
    const frames=()=>call('/api/assets/frames');
    const action=loc('[data-testid=frame-action]:visible');
    const preview=loc('[data-page=preview] .frame-status');
    const status=loc('[data-page=checkout] .frame-status');
    const back=()=>page.evaluate(()=>window.back());
    const enter=async()=>{
      await home();
      await id('field-wallet').tap();
      await id('wallet-skins').tap();
      await id('catalog-frames').tap();
      await loc('.catalog-view').nth(1).tap();
      await expect(action).toBeEnabled();
    };
    await enter();
    await action.tap();
    await id('wallet-topup').tap();
    await expect(loc('.home-wallet-bundle:visible').first()).toBeVisible();
    await back();
    await expect(action).toBeFocused();
    assert.equal(writes.length,0);
    await action.tap();
    await id('wallet-topup').tap();
    await expect(loc('.home-wallet-bundle:visible').first()).toBeVisible();
    await shot('topup');
    await grant(50);
    await back();
    await expect(action).toBeFocused();
    await action.tap();
    await expect(loc('.frame-bill')).toContainText('38');
    assert.equal(writes.length,0);
    await shot('confirm');
    await page.goBack();
    await expect(action).toBeFocused();
    assert.equal(writes.length,0);
    await action.tap();
    const stale=page.waitForResponse('**/api/assets/'+A+'/purchase');
    price=15;
    await action.tap();
    await expect(status).toContainText(/изменилась|changed/);
    assert.equal((await stale).status(),409);
    await expect(loc('.frame-bill')).toContainText('35');
    assert.equal(await wallet(),50);
    await shot('stale');
    const buy='**/api/assets/'+A+'/purchase';
    await page.route(buy,r=>r.abort(),{times:1});
    await action.tap();
    await expect(status).toContainText(/не подтверждена|not confirmed/);
    assert.equal(await wallet(),50);
    await page.route(buy,async r=>{
      const response=await r.fetch();
      assert.equal(response.status(),200);
      await r.abort();
    },{times:1});
    await page.route('**/api/assets/frames',r=>r.abort(),{times:1});
    await action.evaluate(button=>{button.click();button.click()});
    await expect(status).toContainText(/проверить|verify/);
    await shot('reconcile');
    await expect(action).toHaveCount(0);
    assert.equal(writes.length,3);
    assert(writes[1].key && writes[1].key===writes[2].key && writes[0].key!==writes[1].key);
    await loc('[data-page=checkout] button:visible').click();
    await expect(status).toContainText(/Куплено|Purchased/);
    assert.equal((await frames()).selectedId,C);
    assert.equal(await wallet(),35);
    await shot('owned');
    await page.route('**/api/assets/'+A+'/equip',r=>r.fulfill({status:403,json:{success:false}}),{times:1});
    await action.tap();
    await expect(status).toContainText(/Не удалось применить|Could not apply/);
    await shot('refused');
    assert.equal((await frames()).selectedId,C);
    await action.tap();
    await expect(status).toContainText(/Установлено|Equipped/);
    assert.equal((await frames()).selectedId,A);
    await back();await expect(preview).toContainText(/Установлено|Equipped/);
    await shot('applied');
    for(const mushroomId of ['lomie','thalla']){
      await call('/api/active-character','PUT',{mushroomId});
      assert.equal((await call('/api/bootstrap')).windowFrames.selectedId,A);
    }
    const run=await call('/api/game-run/start','POST',{mode:'solo'});
    await call('/api/game-run/'+run.id+'/abandon','POST',{});
    await page.goto('/run-complete/'+run.id);
    await loc('.live-recap-frame .recap-trim.loaded[data-art=A]').waitFor();
    await shot('recap');
    const second=await createSession(page.request,{telegramId:lang==='ru'?7931:7932});
    await api(page.request,second.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
    await page.evaluate(k=>localStorage.sessionKey=k,second.sessionKey);
    await enter();
    await expect(preview).toContainText(/Примерка|Preview/);
    await expect(action).toContainText('15');
    await expect(loc('[data-choice=C]')).toContainText('✓');
    const again=await createSession(page.request,{telegramId:lang==='ru'?7821:7822});
    assert.equal(again.player.id,account);
    await page.evaluate(k=>localStorage.sessionKey=k,again.sessionKey);
    await home();
    await id('field-menu').tap();await id('field-shop').tap();await id('catalog-frames').tap();
    await loc('.catalog-view').nth(1).tap();
    await expect(preview).toContainText(/Установлено|Equipped/);
    await loc('[data-choice=C]').tap();
    await action.tap();
    await expect(preview).toContainText(/Установлено|Equipped/);
    await loc('[data-choice=A]').tap();
    await expect(action).toHaveText(/Применить|Apply/);
    const rows=async(table,filter)=>(await query('SELECT COUNT(*) AS n FROM '+table+' WHERE player_id=$1 AND '+filter,[account])).rows[0].n;
    const ledger=await rows('player_wallet_transactions',"reason='asset_purchase'");
    const grants=await rows('player_asset_instances',"asset_id LIKE 'frame.%'");
    const slots=await rows('player_equipped_assets',"slot='window_frame' AND asset_id='frame.mushroom_edge'");
    assert.deepEqual([ledger,grants,slots,await wallet()],[1,1,1,35]);
    console.log(lang,'synthetic PASS',JSON.stringify({writes,ledger,grants,slots,balance:35}));
  });
}
async function failures({page,lang,loc,id,shot,home}){
  await page.setViewportSize({width:348,height:620});
  const tile=loc('.catalog-view').nth(1);
  const endpoint='**/api/assets/frames';
  const status=loc('.frame-status');
  const close=loc('dialog > header button');
  let release;
  const gate=new Promise(r=>release=r);
  await page.route(endpoint,async route=>{await gate;await route.abort()},{times:1});
  await tile.tap();
  await expect(close).toBeFocused();
  await expect(status).toContainText(/Загруз|Loading/i);
  await shot('loading');
  release();
  await expect(status).toContainText(/проверить|verify/);
  await shot('error');
  await page.route(endpoint,r=>r.fulfill({json:{success:true,data:{selectedId:null,items:[]}}}),{times:1});
  await loc('.frame-fitting > button').tap();
  await expect(status).toContainText(/Нет доступных|No frames/);
  await shot('empty');
  await page.evaluate(()=>window.back());
  await expect(tile).toBeFocused();
  await tile.tap();
  await expect(status).toContainText(/Только примерка|Preview only/);
  await loc('[data-choice=B] b').evaluate((b,text)=>b.textContent=text,lang==='ru'?'Янтарные листья старого заповедного леса':'Ancient woodland amber leaves');
  await loc('[data-page=preview]').evaluate(p=>{
    p.scrollTop=p.scrollHeight;
    if(p.scrollWidth>p.clientWidth+1)throw Error('Horizontal overflow');
    for(const e of p.querySelectorAll('button,b')){
      const container=e.closest('button,.catalog-win');
      const box=container.getBoundingClientRect();
      const range=document.createRange();
      range.selectNodeContents(e);
      const text=range.getBoundingClientRect();
      if(e.scrollWidth>e.clientWidth+1||text.top<box.top-1||text.bottom>box.bottom+1)throw Error('Clipped '+e.textContent);
    }
  });
  await shot('long');
  await page.goBack();
  await expect(tile).toBeFocused();
  await page.route('**/B-*.png',r=>r.abort());
  await home();
  await id('field-menu').tap();await id('field-shop').tap();await id('catalog-frames').tap();
  await loc('.catalog-sample [role=alert]').waitFor();
  await tile.tap();
  await loc('[data-choice=B]').tap();
  await expect(status).toContainText(/не загрузился|unavailable/);
  await loc('.catalog-preview .catalog-sample [data-art=C].loaded').waitFor();
  await expect(id('frame-action')).toHaveCount(0);
  await shot('missing');
  await loc('[data-choice=A]').tap();
  await loc('.catalog-preview .catalog-sample [data-art=A].loaded').waitFor();
  const tab=await page.context().newPage();
  await tab.goto('/favicon.ico');
  await tab.evaluate(()=>localStorage.removeItem('sessionKey'));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab.close();
  console.log(lang,'loading, error, empty, retry, long labels, failed B, session exit PASS');
}
