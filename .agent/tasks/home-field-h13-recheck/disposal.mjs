import {games} from './heap.mjs';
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
app.get('/home', (_, res) => res.sendFile('index.html', { root: dist }));
app.use(backend);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });
import fs from 'node:fs';
import { waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { fieldCamera } from '../../../web/src/home-field/camera.js';
import {createHash} from 'node:crypto';
const root='.agent/tasks/home-field-h13-recheck/raw/';
try{
 for(const mobile of [false,true]){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const page=await browser.newPage({baseURL,viewport,hasTouch:mobile,isMobile:mobile});
  const user=await createSession(page.request,{telegramId:mobile?8120:8121});
  await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
  const cdp=await page.context().newCDPSession(page), id=name=>page.getByTestId(name);
  const rows=[];
  const sample=async (stage,n)=>{
   await page.waitForTimeout(400);
   await cdp.send('HeapProfiler.collectGarbage');
   const totals={};
   const instances=await games(cdp,totals);
   const canvases=await page.locator('canvas').count();
   const {result}=await cdp.send('Runtime.evaluate',{includeCommandLineAPI:true,returnByValue:true,expression:`[[document,'visibilitychange','HIDDEN'],[window,'focus','FOCUS'],[window,'blur','BLUR']].map(([node,name,key])=>(getEventListeners(node)[name]||[]).filter(l=>l.listener.toString().includes('.'+key)).length)`});
   const textures=totals['native WebGLTexture']?.count??0;
   rows.push({stage,n,canvases,instances,textures,bindings:result.value});
   console.log(viewport.width,stage,n,canvases,instances.length,textures,result.value);
   fs.writeFileSync(root+'disposal-'+viewport.width+'.json',JSON.stringify(rows,null,2));
   const live=Number(stage==='home');
   assert.equal(canvases,live);
   assert.equal(instances.length,live);
   assert.equal(Number(textures>0),live);
   assert.deepEqual(result.value,[live,live,live]);
  };
  await page.goto('/home');
  for(let n=0;n<=10;n++){
   await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
   if(n===0||n===10)await sample('home',n);
   if(n===10)break;
   await id('field-action').click();
   await waitForPrepReady(page);
   await page.locator('.workshop').waitFor();
   await sample('workshop',n+1);
   await page.goBack();
  }
  await id('field-menu').click();
  await id('home-field-classic').click();
  await id('home-screen').waitFor();
  await sample('classic',10);
  await page.context().close();
 }
}finally{await browser.close();server.close()}
