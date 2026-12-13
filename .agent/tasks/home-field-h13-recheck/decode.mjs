import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { once } from 'node:events';
import { existsSync, mkdtempSync } from 'node:fs';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';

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
import fs from 'node:fs';
import { waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
const out='.agent/tasks/home-field-h13-recheck/raw/decode';
try{
 for(const [width,height] of [[390,844],[1440,900]]){
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720});
  page.setDefaultTimeout(8000);
  await page.route('https://**',r=>r.abort());
  const user=await createSession(page.request,{telegramId:width+10100});
  await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(key=>{
   localStorage.setItem('sessionKey',key);
   window.loads=[];
   new MutationObserver(()=>{
    for(const img of document.querySelectorAll('dialog img,.home-mushroom-picker img')){
     if(img.tracked)continue;
     img.tracked=true;
     const row={path:new URL(img.src).pathname,atInsert:img.naturalWidth,start:performance.now()};
     window.loads.push(row);
     img.decode().then(()=>{row.ms=performance.now()-row.start;row.width=img.naturalWidth});
    }
   }).observe(document,{subtree:true,childList:true});
  },user.sessionKey);
  const id=s=>page.getByTestId(s);
  const shot=async label=>{
   await assertImagesLoaded(page);
   await assertNoHorizontalOverflow(page);
   await captureScreenshot(page,out,width+'-'+label+'.png',{description:label+' after image load',fullPage:false});
  };
  await page.goto('/home',{waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  await id('gate-arena').click();
  await id('field-menu').click();
  await page.locator('dialog').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await shot('freeze-1');
  const first=await page.locator('canvas').screenshot();
  await page.waitForTimeout(350);
  await shot('freeze-2');
  assert(first.equals(await page.locator('canvas').screenshot()));
  await id('home-field-classic').click();
  await page.locator('.home-roster-change-skin').first().click();
  await page.locator('.home-mushroom-picker').first().waitFor();
  await shot('skins');
  const rows=await page.evaluate(()=>window.loads);
  assert(rows.length>=11&&rows.every(x=>x.width>0));
  console.log(width,'PASS',JSON.stringify(rows));
  await page.context().close();
 }
}finally{await browser.close();server.close()}
