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
import {captureScreenshot,assertImagesLoaded} from '../../../tests/game/screenshot-capture.js';
try{
 for(const [width,height] of [[390,844],[1440,900]]){
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width===390});
  await page.route('**/*',r=>new URL(r.request().url()).origin===baseURL?r.continue():r.abort());
  const user=await createSession(page.request,{telegramId:width+32100,tutorialEnabled:true});
  const call=(url,method,data)=>api(page.request,user.sessionKey,url,method,data);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  const replay=replayPending=>call('/api/settings','POST',{lang:'en',tutorial:{versionSeen:1,disabled:false,seenStepIds:[],replayPending}});
  await replay(true);
  await page.goto('/');
  await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  await page.goto('/home',{waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  const id=s=>page.getByTestId(s);
  const capture=async label=>{
   await page.waitForTimeout(450);
   await assertImagesLoaded(page);
   console.log('RESULT',width,label,JSON.stringify(await page.getByRole('dialog').evaluateAll(nodes=>nodes.map(n=>[n.className,n.innerText.slice(0,100)]))));
   await captureScreenshot(page,'.agent/tasks/home-field-h13/raw/pending',width+'-'+label+'.png',{description:'Enabled tutorial · '+label,fullPage:false});
  };
  // Settings were changed while an earlier bootstrap remained in this tab.
  await replay(false);
  await call('/api/game-run/start','POST',{mode:'solo'});
  await page.reload({waitUntil:'networkidle'});
  await page.locator('canvas').waitFor();
  await capture('home');
  await id('field-menu').click({timeout:3500});
  await id('field-friends').click({timeout:3500});
  await capture('friends');
  await page.context().close();
 }
}finally{await browser.close();server.close()}
