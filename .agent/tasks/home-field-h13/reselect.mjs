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
 for(const delay of [0,0,0,600,600]){
  const page=await browser.newPage({baseURL,viewport:{width:375,height:667},hasTouch:true});
  await page.route('https://**',r=>r.abort());
  const user=await createSession(page.request,{telegramId:Math.floor(Math.random()*100000)+1000});
  const call=(url,method,data)=>api(page.request,user.sessionKey,url,method,data);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await page.goto('/');
  await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  await page.goto('/home',{waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  const writes=[];
  page.on('request',req=>{if(req.url().endsWith('/active-character'))writes.push(req.postDataJSON().mushroomId)});
  await page.getByTestId('field-squad').tap();
  await page.getByTestId('squad-lomie').tap();
  await page.getByTestId('squad-confirm').tap();
  await page.locator('.home-character-row--active').filter({hasText:'Ломиэ'}).waitFor();
  await page.waitForTimeout(delay);
  await page.locator('.home-character-row').filter({hasText:'Тхалла'}).tap();
  await page.waitForTimeout(1200);
  console.log('RESULT',delay,writes,(await call('/api/bootstrap')).activeMushroomId,await page.locator('canvas').count());
  await page.context().close();
 }
}finally{await browser.close();server.close()}
