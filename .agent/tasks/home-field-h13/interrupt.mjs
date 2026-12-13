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
try{
 for(const mode of ['normal','fast','fast','fast','abort','server503']){
  const page=await browser.newPage({baseURL,viewport:{width:375,height:667},hasTouch:true});
  await page.route('**/*',r=>new URL(r.request().url()).origin===baseURL?r.continue():r.abort());
  const user=await createSession(page.request,{telegramId:Math.floor(Math.random()*10000000)+1000000});
  const call=(url,method,data)=>api(page.request,user.sessionKey,url,method,data);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  const run=await call('/api/game-run/start','POST',{mode:'solo'});
  await call('/api/game-run/'+run.id+'/ready','POST',{});
  await call('/api/game-run/'+run.id+'/abandon','POST',{});
  await page.goto('/');
  await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  await page.goto('/home',{waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  const errors=[];
  page.on('requestfailed',req=>errors.push([new URL(req.url()).pathname,req.failure().errorText]));
  if(mode==='abort'||mode==='server503')await page.route('**/api/bootstrap',r=>mode==='abort'?r.abort():r.fulfill({status:503,json:{success:false,error:'Unavailable'}}),{times:1});
  await page.goto('/profile',{waitUntil:mode==='fast'?'load':'networkidle'});
  if(mode==='fast')await page.locator('.profile-header').waitFor();
  await page.goto('/run-summary/'+run.id,{waitUntil:'networkidle'});
  const client=await page.evaluate(()=>!!localStorage.getItem('sessionKey'));
  const valid=(await call('/api/bootstrap')).activeMushroomId==='thalla';
  console.log('RESULT',mode,JSON.stringify({route:new URL(page.url()).pathname.split('/')[1],client,valid,errors,summary:await page.locator('.run-summary-round-item').count()}));
  await page.context().close();
 }
}finally{await browser.close();server.close()}
