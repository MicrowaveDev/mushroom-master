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
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const root='.agent/tasks/home-field-g7/raw/';
const dist='tmp/closed-pilot/dist';
const builds={};
let selected;
for(const [key,folder] of [['f','baseline/'+dist],['build',dist]]){
  const manifest=readFileSync(root+key+'.sha256','utf8');
  const js=manifest.split('\n').find(l=>l.includes('/mountField-')&&l.endsWith('.js')).split('/assets/')[1];
  builds[key]={hash:createHash('sha256').update(manifest).digest('hex'),js};
  const files=express.static(folder);
  app.use((req,res,next)=>key===selected?files(req,res,next):next());
  app.get('/home',(req,res,next)=>key===selected?res.sendFile('index.html',{root:folder}):next());
}
app.use(backend);
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const rows=[];
try{
 for(const mobile of [false,true]){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  for(let pair=0;pair<8;pair++){
   for(const key of (pair%2?['build','f']:['f','build'])){
    selected=key;
    const page=await browser.newPage({baseURL,viewport,isMobile:mobile,hasTouch:mobile});
    const user=await createSession(page.request,{telegramId:mobile?7351:7352,username:'paired',name:'Pilot'});
    await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
    await page.addInitScript(key=>{
      localStorage.setItem('sessionKey',key);
      new MutationObserver(()=>{
        if(!window.ready&&document.querySelector('[data-testid=home-field-stage][aria-busy=false] canvas'))window.ready=performance.now();
      }).observe(document,{attributes:true,attributeFilter:['aria-busy'],subtree:true,childList:true});
    },user.sessionKey);
    const row={key,pair,mobile};
    for(const phase of ['cold','warm']){
      const engine=page.waitForResponse(r=>r.url().endsWith('/'+builds[key].js));
      await page.goto('/home',{waitUntil:'domcontentloaded'});
      const status=(await engine).status();
      row[phase+'Status']=status;
      assert(status===200||(phase==='warm'&&status===304),String(status));
      await page.waitForFunction(()=>window.ready);
      row[phase]=await page.evaluate(()=>window.ready);
      await page.waitForTimeout(250);
    }
    await page.context().close();
    rows.push(row);
    writeFileSync(root+'paired.json',JSON.stringify({builds,browser:browser.version(),rows},null,2));
    console.log(row);
   }
  }
 }
}finally{await browser.close();server.close()}
