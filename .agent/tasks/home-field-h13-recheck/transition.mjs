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
const version=process.argv[2];
const dist = (version==='previous'?'previous/':'')+'tmp/closed-pilot/dist';
let ordinary = false;
app.use((req, res, next) => ordinary ? backend(req, res, next) : next());
app.use(express.static(dist));
app.get(/^\/(?!api\/)[^.]*$/, (_, res) => res.sendFile('index.html', { root: dist }));
app.use(backend);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });


import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
// Check whether the transient Classic marker in the throttled trace reaches an animation frame.
try {
 for (const [width,height] of [[375,667],[390,844],[1440,900]]) {
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720});
  await page.route('https://**',r=>r.abort());
  const user=await createSession(page.request,{telegramId:66700+width});
  await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  const starts=[];
  page.on('request',r=>{if(r.url().endsWith('/api/game-run/start'))starts.push(1)});
  await page.addInitScript(key=>{
   localStorage.setItem('sessionKey',key);
   window.activity=[];
   const frame=()=>{
    const start=document.querySelector('.home-roster-action-buttons .primary');
    const rect=start?.getBoundingClientRect();
    const hit=rect&&!start.disabled&&rect.top>=0&&rect.bottom<=innerHeight&&start.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    const status=hit?'reachable Classic':rect?.height?'Classic':document.querySelector('canvas')?'canvas':'other';
    if(activity.at(-1)?.status!==status)activity.push({status,ms:Math.round(performance.now())});
    requestAnimationFrame(frame);
   };
   requestAnimationFrame(frame);
  },user.sessionKey);
  for(const slow of [false,true,true]){
   if(slow)await page.route('**/api/friends',async route=>{
    await page.waitForTimeout(700);await route.continue();
   },{times:1});
   const ready=page.waitForResponse('**/api/bootstrap');
   await page.goto('/home',{waitUntil:'domcontentloaded'});
   await ready;

   await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
   await page.waitForTimeout(100);
   console.log('TRACE',width,slow,JSON.stringify(await page.evaluate(()=>activity)));
  }
  assert.equal(starts.length,0);
  await page.route('**/api/friends',async r=>{await page.waitForTimeout(700);await r.continue()},{times:1});
  await page.goto('/home',{waitUntil:'domcontentloaded'});
  const button=page.locator('.home-roster-action-buttons .primary');
  try {
   if(width<720)await button.tap({timeout:1000});else await button.click({timeout:1000});
  }catch(e){if(e.name!=='TimeoutError')throw e;}
  await page.waitForTimeout(1500);
  const run=(await api(page.request,user.sessionKey,'/api/bootstrap')).activeGameRun;
  console.log('CLICK',version,width,JSON.stringify({starts:starts.length,active:!!run,workshop:await page.locator('.workshop').isVisible(),field:await page.locator('canvas').count()}));
  await page.context().close();
 }
}finally{await browser.close();server.close()}
