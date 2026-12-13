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


try{
 let seq=0;
 for (const [width,height] of [[375,667],[390,844],[1440,900]]) for(const delay of [0,0,0,600,'slow']){
  const activate=el=>width<720?el.tap():el.click();
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720});
  await page.route('https://**',r=>r.abort());
  const user=await createSession(page.request,{telegramId:85100+(seq++)});
  const call=(url,method,data)=>api(page.request,user.sessionKey,url,method,data);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await page.goto('/');
  await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  await page.goto('/home',{waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  const writes=[];
  let starts=0;
  page.on('request',r=>{if(r.url().endsWith('/api/game-run/start'))starts++});
  if(delay==='slow')await page.route('**/api/friends',async r=>{
    await new Promise(resolve=>setTimeout(resolve,850));
    await r.continue().catch(()=>{});
  },{times:1});
  page.on('request',req=>{if(req.url().endsWith('/active-character'))writes.push(req.postDataJSON().mushroomId)});
  await activate(page.getByTestId('field-squad'));
  await activate(page.getByTestId('squad-lomie'));
  await activate(page.getByTestId('squad-confirm'));
  await page.locator('.home-character-row--active').filter({hasText:'Ломиэ'}).waitFor();
  if(delay===600)await page.waitForTimeout(delay);
  await activate(page.locator('.home-character-row').filter({hasText:'Тхалла'}));
  await page.waitForTimeout(1200);
  const active=(await call('/api/bootstrap')).activeMushroomId;
  const fields=await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').count();
  console.log('RESULT',JSON.stringify({width,delay,writes,active,fields,starts}));
  await page.context().close();
 }
}finally{await browser.close();server.close()}
