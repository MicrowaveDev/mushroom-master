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
const root='.agent/tasks/home-field-g7/raw/';
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(const mobile of [false,true]){
  const name=mobile?'mobile':'desktop',viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const page=await browser.newPage({baseURL,viewport,hasTouch:mobile,isMobile:mobile});
  const user=await createSession(page.request,{telegramId:mobile?6211:6212,username:name,name:'Pilot'});
  await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.addInitScript(key=>{
    localStorage.setItem('sessionKey',key);
    window.stages=[];
    new MutationObserver(()=>{
      const node=document.querySelector('[data-testid=home-field-stage]');
      const status=node?.getAttribute('aria-busy')??(document.querySelector('[data-testid=home-start-run]')?'classic':'other');
      if(stages.at(-1)?.[0]!==status)stages.push([status,performance.now()]);
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-busy']});
  },user.sessionKey);
  let row;
  page.on('console',async m=>{if(m.text().startsWith('home_field_'))row.events.push(await m.args()[1].jsonValue())});
  page.on('request',r=>{let p=new URL(r.url()).pathname;if(/^\/home-field\/|mountField|bootstrap/.test(p))row.requests.push(p)});
  for(const [key,latency,downloadThroughput] of [['limited',180,1800000],['moderate',90,4500000],['severe',300,350000]]){
    row={key,name,viewport,latency,downloadThroughput,build:hash(root+'build.sha256'),requests:[],events:[]};
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput,uploadThroughput:500000});
    const engine=page.waitForRequest(/mountField-.*\.js/,{timeout:90000});
    await page.goto('/home',{waitUntil:'domcontentloaded',timeout:90000});
    await engine;
    await page.waitForFunction(()=>stages.some(([s])=>s==='true')&&['false','classic'].includes(stages.at(-1)[0]),null,{timeout:30000});
    await wait(2200);
    row.stages=await page.evaluate(()=>stages);
    row.canvas=await page.locator('canvas').count();
    row.description=row.canvas?'Field ready on throttled connection':'Classic after throttled startup timeout';
    if(!row.canvas)await page.getByTestId('home-start-run').click({trial:true});
    else await page.getByTestId('field-action').click({trial:true});
    const p=root+'screenshots/'+name+'/'+key;
    await page.screenshot({path:p+'.png'});
    row.sha256=hash(p+'.png');
    fs.writeFileSync(p+'.json',JSON.stringify(row,null,2));
    console.log(name,key,JSON.stringify(row.stages),row.canvas,row.events);
  }
  await page.context().close()
 }
}finally{await browser.close();server.close()}
