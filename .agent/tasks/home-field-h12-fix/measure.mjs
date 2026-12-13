import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { api } from '../../../tests/game/e2e-helpers.js';

process.env.SQLITE_STORAGE = mkdtempSync(process.cwd() + '/tmp/field-f-') + '/pilot.sqlite';
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'development';
process.env.HOME_FIELD_ENABLED = "true";
process.env.HOME_FIELD_FORCE_FALLBACK = 'false';
process.env.HOME_FIELD_RENDERER = 'phaser';
const { createApp } = await import('../../../app/server/create-app.js');
const backend = await createApp();
const app = express();
const dist = 'tmp/closed-pilot/dist';
let ordinary = false;
app.use((req, res, next) => ordinary ? backend(req, res, next) : next());
app.use(express.static(dist));
app.get(/^\/(?!api\/)[^.]*$/, (_, res) => res.sendFile('index.html', { root: dist }));
app.use(backend);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });
import { waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
import {resetDevDb} from '../../../tests/game/e2e-helpers.js';
const out='.agent/tasks/home-field-h12-fix/raw/frames';
const before = process.argv[2] === 'before';
try {
 for (ordinary of before ? [false] : [false,true]) {
 for(const [width,height] of before ? [[390,844],[1440,900]] : [[390,844],[1440,900],[375,667]]){
  const lang = width === 1440 ? 'en' : 'ru';
  const mode = ordinary ? 'ordinary' : 'pilot';
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await resetDevDb(page.request);
  await page.route('**/*',r=>new URL(r.request().url()).origin===baseURL?r.continue():r.abort());
  let starts=0, reads=0;
  page.on('request',r=>{
    if(r.url().endsWith('/api/game-run/start'))starts++;
    if(r.url().endsWith('/api/bootstrap'))reads++;
  });
  await page.goto('/');
  if (lang==='en') await page.getByText('EN',{exact:true}).click();
  await page.locator('.auth-actions .secondary').click();
  await page.locator('.onboarding-card button').click();
  if(ordinary) await page.locator('.character-card').first().click();
  else await page.getByTestId('squad-confirm').click();
  await page.locator('.tutorial-popup-skip').click();
  await waitForPrepReady(page);
  await page.waitForLoadState('networkidle');
  const key=await page.evaluate(()=>localStorage.getItem('sessionKey'));
  const call=(url,method,data)=>api(page.request,key,url,method,data);
  const get=async ()=>(await call('/api/bootstrap')).activeGameRun;
  const initial=await get();
  const href=page.url();
  assert.equal(new URL(href).pathname,'/game-run/'+initial.id);
  const ids=()=>page.locator('.prep-screen .shop-item').evaluateAll(nodes=>nodes.map(n=>n.dataset.artifactId));
  const pieces=()=>page.locator('.prep-screen [data-artifact-row-id],.prep-screen .container-item').evaluateAll(nodes=>
    nodes.map(({dataset:d})=>[d.artifactId,d.artifactRowId,d.artifactX,d.artifactY]));
  const backpack=await pieces();
  assert(backpack.length || !initial.loadoutItems.length);
  const shop=await ids();
  assert(shop.length);
  const shot=async label=>{
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
    await captureScreenshot(page,out,[mode,width,lang,label].join('-')+'.png',{description:'H12 fix '+mode+' '+label,fullPage:false});
  };
  const check=async label=>{
    await page.waitForLoadState('networkidle');
    const run=await get();
    const client=await page.evaluate(k=>localStorage.getItem('sessionKey')===k,key);
    const auth=await page.locator('.auth-actions').isVisible();
    const prep=await page.locator('.prep-screen').isVisible();
    assert.equal(run.id,initial.id);
    assert.equal(run.currentRound,initial.currentRound);
    assert.deepEqual(run.loadoutItems,initial.loadoutItems);
    assert.deepEqual(run.shopOffer,initial.shopOffer);
    assert.equal(starts,1);
    if(!before||label==='normal'){
      assert(client && !auth && prep);
      assert.equal(page.url(),href);
      assert.deepEqual(await ids(),shop);
      assert.deepEqual(await pieces(),backpack);
    }else assert(!client && auth && !prep);
    await shot(label);
    console.log('RESULT',JSON.stringify({mode,width,label,client,auth,prep,sameRun:true,pieces:backpack.length,shop:shop.length,round:run.currentRound,starts}));
  };
  await page.reload({waitUntil:'networkidle'});
  await waitForPrepReady(page);
  await check('normal');
  const outage=()=>page.route('**/api/bootstrap',r=>r.fulfill({status:503,json:{success:false,error:'Unavailable'}}),{times:1});
  await outage();
  await page.reload({waitUntil:'networkidle'});
  if(before){
    await check('bootstrap503');
    await page.goto(href,{waitUntil:'networkidle'});
    await check('restoredNetwork');
    await page.context().close();
    continue;
  }
  const retry=page.getByTestId('bootstrap-retry');
  const checkFailure=async label=>{
    await retry.waitFor();
    await page.addStyleTag({content:':root {--tg-safe-area-inset-top:12px;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:14px;--tg-content-safe-area-inset-right:4px;--tg-safe-area-inset-left:4px}'});
    assert.equal(await page.locator('canvas,.auth-actions,.prep-screen,.profile-header,.run-summary-round-item').count(),0);
    assert(await page.evaluate(k=>localStorage.getItem('sessionKey')===k,key));
    assert(await retry.evaluate(el=>el===document.activeElement));
    assert(await page.getByTestId('bootstrap-failure').evaluate(el=>{
      const buttons=[...el.querySelectorAll('button')];
      const boxes=buttons.map(b=>b.getBoundingClientRect());
      return buttons.length===2 && boxes[0].bottom<=boxes[1].top && boxes.every((b,i)=>
        b.top>=36&&b.bottom<=innerHeight-14&&b.width>=46&&b.height>=46&&
        buttons[i].contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)));
    }));
    await shot(label);
    await page.keyboard.press('Tab');
    assert(await page.getByTestId('bootstrap-logout').evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Shift+Tab');
  };
  assert.equal(page.url(),href);
  await checkFailure('bootstrap503');
  const prior=reads;
  if(width<720) await retry.tap(); else await retry.press('Enter');
  await waitForPrepReady(page);
  await check('retry');
  assert.equal(reads,prior+1);
  const path='/api/game-run/'+initial.id;
  await call(path+'/ready','POST',{});
  await call(path+'/abandon','POST',{});
  const summary='/run-summary/'+initial.id;
  let summaryReads=0;
  page.on('response',r=>{
    if(r.url()===baseURL+path && r.request().method()==='GET' && r.ok()) summaryReads++;
  });
  let visits=0;
  const assertSummary=async()=>{
    await page.locator('.run-summary-round-item').first().waitFor();
    assert.equal(new URL(page.url()).pathname,summary);
    assert.equal(summaryReads,++visits);
    assert(await page.evaluate(k=>localStorage.getItem('sessionKey')===k,key));
    assert.equal(starts,1);
  };
  await outage();
  await page.goto(summary);
  await checkFailure('summary503');
  await retry.click();
  await assertSummary();
  await shot('summary');
  // Cancel a real outstanding profile request by navigating away.
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  await page.route('**/api/bootstrap',async r=>{await gate;await r.abort().catch(()=>{});},{times:1});
  const pending=page.waitForRequest('**/api/bootstrap');
  await page.goto('/profile');
  await pending;
  assert.equal(await page.locator('.profile-header').count(),0);
  await page.goto(summary,{waitUntil:'commit'});
  release();
  await assertSummary();
  await page.goto('/profile');
  await page.locator('.profile-header').waitFor();
  await page.goto(summary);
  await assertSummary();
  assert.deepEqual(errors,[]);
  console.log('SUMMARY PASS',mode,width,'retry, interrupted profile and fast profile, starts',starts);
  await page.context().close();
 }
 }
}finally{await browser.close();server.close()}
