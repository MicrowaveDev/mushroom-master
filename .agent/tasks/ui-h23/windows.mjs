import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from '../../../tests/game/screenshot-capture.js';

const stage = process.argv[2];
const after = stage === 'after';
assert(['before','after'].includes(stage) && !existsSync('.env') && !process.env.DATABASE_URL);
const dir = '.agent/tasks/ui-h23/raw/windows-' + stage;
mkdirSync(dir,{recursive:true});
Object.assign(process.env, { HOME_FIELD_ENABLED:'true', HOME_FIELD_FORCE_FALLBACK:'false',
  HOME_FIELD_RENDERER:'phaser', HOME_FIELD_FRAMES_ENABLED:'true', SQLITE_STORAGE:process.cwd()+'/tmp/'+stage+Date.now()+".sqlite" });
assert(!existsSync(process.env.SQLITE_STORAGE));
const { getDb } = await import('../../../app/server/db.js');
assert.equal((await getDb()).sequelize.__storagePath, process.env.SQLITE_STORAGE);
process.env.NODE_ENV='test';
const { createApp } = await import('../../../app/server/create-app.js');
const ids={ C:'frame.mushroom_edge', A:'frame.mycelium', B:'frame.amber_leaves' };
const {grantCurrencyForPlayer}=await import('../../../app/server/services/wallet-service.js');
const {A,B,C}=ids;
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const price=12;
const errors=[];
async function run(){
  const root='tmp/closed-pilot/dist';
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(await createApp({testFrameCatalog:()=>[
    {assetId:C,access:'default'},...[A,B].map(assetId=>({assetId,access:'offer',price,currencyCode:'soft_coin'}))
  ]}));
  const server=app.listen(4863,'127.0.0.1');
  await once(server,'listening');
  try{
    for(const lang of ['ru','en']){
      const context=await browser.newContext({baseURL:'http://127.0.0.1:4863',hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
      const page=await context.newPage();page.setDefaultTimeout(12000);
      page.on('pageerror',e=>errors.push(e.message));
      const user=await createSession(page.request,{telegramId:7820+(lang==='ru'?1:2),lang});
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
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-safe-area-inset-right:4px}'});
      };
      const shot=async label=>{
        assert(!new URL(page.url()).search);
        await assertNoHorizontalOverflow(page);
        await assertImagesLoaded(page);
        await captureScreenshot(page,dir,lang+'-'+label+'.png',{fullPage:false,preserveScroll:true,description:stage+' '+label});
      };
      try{await windows({page,lang,call,user,id,loc,home,shot})}
      catch(e){console.error(await loc('body').innerText());throw e}
      await context.close();
    }
  }finally{server.closeAllConnections();server.close()}
}
async function windows({page,lang,call,user,id,loc,home,shot}){
 const writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/assets/'))writes.push(r.url())});
 await grantCurrencyForPlayer({playerId:user.player.id,amount:50,reason:'test_wallet_grant',sourceType:'test'});
 await home();
 const back=()=>page.evaluate(()=>window.back());
 const bell=id('field-notifications');
 for(const [width,height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]){
  await page.setViewportSize({width,height});
  await page.evaluate(async()=>{
    document.documentElement.style.fontSize='125%';
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  await bell.evaluate(el=>{
    window.returns=[];
    el.onfocus=()=>{
      const b=el.getBoundingClientRect();
      const action=document.querySelector('.field-main'),a=action.getBoundingClientRect();
      window.returns.push([action.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)),getComputedStyle(document.querySelector('.field-gate')).opacity,getComputedStyle(el.closest('.field-hud')).opacity,el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]);
    };
  });
  await bell.press('Enter');
  await loc('.home-empty-hint').waitFor();
  await page.evaluate(()=>window.returns=[]);
  if(width===348)await loc('dialog[open]>header button').tap();else await back();
  await expect(bell).toBeFocused();
  const returns=await page.evaluate(()=>window.returns);
  console.log('RETURN',lang,width,returns);
  if(after)assert.deepEqual(returns,[[true,'1','1',true]]);
  await shot(width+'-return');
 }
 await id('field-squad').tap();await id('squad-thalla').waitFor();
 await shot('squad');await back();await expect(id('field-squad')).toBeFocused();
 await id('field-wallet').tap();await id('wallet-skins').tap();
 await id('catalog-frames').tap();await loc('.catalog-view').nth(1).tap();
 const action=loc('[data-testid=frame-action]:visible');
 await action.tap();await expect(loc('.frame-bill')).toContainText('38');
 if(after)await expect(action).toContainText(lang==='ru'?'12 спор':'12 Spore');
 for(const [width,height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]){
  await page.setViewportSize({width,height});
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport({ratio:0.99});
  await action.click({trial:true});
  await shot(width+'-confirm');
 }
 await back();await expect(action).toBeFocused();
 assert.deepEqual(writes,[]);
 await call('/api/game-run/start','POST',{mode:'solo'});
 await page.goto('/prep',{waitUntil:'networkidle'});
 const menu=id('workshop-menu');
 await menu.waitFor();
 await menu.press('Enter');await id('workshop-abandon').press('Enter');
 const close=loc('dialog[open]>header button');
 await close.waitFor();
 for(let n=0;n<4;n++){
  await page.keyboard.press('Tab');
  if(await close.evaluate(el=>el.matches(':focus-visible')))break;
 }
 await expect(close).toBeFocused();
 if(after)await expect(close).toHaveCSS('outline-width','3px');
 console.log('EXIT',lang,await close.evaluate(el=>getComputedStyle(el).outline));
 if(after)await expect(close).toHaveCSS('outline-color','rgb(255, 241, 166)');
 for(const [width,height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.documentElement.style.fontSize='125%');
  await expect(close).toBeInViewport({ratio:0.99});
  await shot(width+'-exit');
 }
 await page.keyboard.press('Escape');await expect(menu).toBeFocused();
}
try{await run();assert.deepEqual(errors,[])}finally{await browser.close()}
