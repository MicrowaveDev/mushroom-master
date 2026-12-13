import { games } from './heap.mjs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { once } from 'node:events';
import { existsSync, mkdtempSync } from 'node:fs';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';

process.env.SQLITE_STORAGE = mkdtempSync(tmpdir() + '/field-f-') + '/pilot.sqlite';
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
const root='.agent/tasks/home-field-f-recheck/raw/';
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try {
for(const mobile of [false,true]){
  const name=mobile?'long-mobile':'long-desktop', viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const dir=root+'screenshots/'+name+'/';
  fs.mkdirSync(dir,{recursive:true});
  const page=await browser.newPage({baseURL,viewport,hasTouch:mobile,isMobile:mobile});
  const cdp=await page.context().newCDPSession(page);
  page.setDefaultTimeout(12000);
  const user=await createSession(page.request,{telegramId:mobile?7512:7511,name:'Pilot',username:name});
  await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  const report={name,viewport,browser:browser.version(),build:hash(root+'build.sha256'),requests:[],warnings:[],errors:[],rounds:[],shots:[]};
  let phase='cold';
  const save=()=>fs.writeFileSync(root+name+'.json',JSON.stringify(report,null,2));
  page.on('request',r=>{let u=new URL(r.url());if(u.origin===baseURL&&u.protocol==='http:')report.requests.push([phase,r.method(),u.pathname+(u.pathname.startsWith('/home-field/')?u.search:'')])});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',async m=>{if(m.text().startsWith('home_field_'))report.warnings.push([phase,m.text().split(' ')[0],await m.args()[1].jsonValue()])});
  await page.addInitScript(key=>{
    localStorage.setItem('sessionKey',key);
    window.onblur=window.expectedBlur=()=>{};
    window.onfocus=window.expectedFocus=()=>{};
    window.otherF=0;
    document.addEventListener('visibilitychange',()=>window.otherF++);
    window.framesF=[];
    window.tickF=0;
    function tick(){window.tickF++;requestAnimationFrame(tick)}
    requestAnimationFrame(tick);
    for(const [proto,method] of [[WebGLRenderingContext.prototype,'clear'],[WebGL2RenderingContext.prototype,'clear'],[CanvasRenderingContext2D.prototype,'fillRect']]){
      const orig=proto[method];
      proto[method]=function(...args){
        if(this.canvas.closest?.('[data-testid=home-field-stage]')&&window.lastF!==tickF){
          window.rendererF=proto.constructor.name;
          framesF.push(performance.now());window.lastF=tickF;
        }
        return orig.apply(this,args)
      }
    }
    new MutationObserver(()=>{
      if(!window.readyF&&document.querySelector('[data-testid=home-field-stage][aria-busy=false] canvas'))window.readyF=performance.now();
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-busy']});
  },user.sessionKey);
  const id=s=>page.getByTestId(s), canvas=page.locator('[data-testid=home-field-stage][aria-busy=false] canvas');
  const press=async s=>mobile?id(s).tap():id(s).click();
  async function open(key){
    phase=key;
    const bootstrap=page.waitForResponse('**/api/bootstrap',{timeout:60000});
    await page.goto('/home',{waitUntil:'domcontentloaded',timeout:60000});
    const {homeField}= (await (await bootstrap).json()).data;
    await canvas.waitFor();
    report[key]=await page.evaluate(()=>({ready:readyF,renderer:window.rendererF,resources:performance.getEntriesByType('resource').filter(r=>/mountField|home-field\//.test(r.name)).map(r=>[new URL(r.name).pathname,r.transferSize,r.duration])}));
    report[key].homeField=homeField;
    console.log(name,key,report[key].ready);
    save()
  }
  async function sample(n){
    await wait(500);
    await page.evaluate(()=>{framesF.length=0; performance.clearResourceTimings()});
    await cdp.send('HeapProfiler.collectGarbage');
    const heap=await cdp.send('Runtime.getHeapUsage'),dom=await cdp.send('Memory.getDOMCounters');
    const {result}=await cdp.send('Runtime.evaluate',{includeCommandLineAPI:true,returnByValue:true,expression:`[
      [document,'visibilitychange'],[window,'blur'],[window,'focus']
    ].map(([target,type])=>(getEventListeners(target)[type]||[]).map(x=>x.listener.toString()))`});
    const [visibility,blur,focus]=result.value;
    const properties=await page.evaluate(()=>{
      const before=otherF;
      window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      return window.onfocus===expectedFocus && window.onblur===expectedBlur && otherF===before+1;
    });
    const row={n,heap,dom,visibility,blur,focus,properties,canvas:await page.locator('canvas').count()};
    if((n%5===0||n==='disposed'))row.instances=await games(cdp,row.totals={});
    report.rounds.push(row);save();
    const expected=n==='disposed'?0:1;
    assert.equal(row.canvas,expected);
    assert.equal(visibility.length,expected+1);
    assert.equal(visibility.filter(s=>s.includes('.HIDDEN')&&s.includes('.VISIBLE')).length,expected);
    assert.equal(blur.filter(s=>s.includes('.BLUR')).length,expected);
    assert.equal(focus.filter(s=>s.includes('.FOCUS')).length,expected);
    assert(properties);
    if(n===50)await page.evaluate(()=>{
      window.expectedFocus=window.onfocus=()=>1;
      window.expectedBlur=window.onblur=()=>1;
    });
    console.log(name,n,heap.usedSize,row.visibility.length,row.canvas);
  }
  try{
    process.env.HOME_FIELD_FORCE_FALLBACK='false';
    await open('cold');
    await open('warm');await wait(850);
    phase='pause';
    report.pause=await page.evaluate(async()=>{
      const delay=()=>new Promise(r=>setTimeout(r,550));
      const start=framesF.length;
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));await delay();
      const middle=framesF.length;
      delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));await delay();
      return {hidden:middle-start,resumed:framesF.length-middle}
    });
    await sample(0);
    for(let n=1;n<=50;n++){
      phase='trip'+n;
      await press(n===1?'gate-arena':'field-action');
      await waitForPrepReady(page);
      (report.prep??=[]).push(new URL(page.url()).pathname);
      assert.equal(await canvas.count(),0);
      if(n<50) await page.goBack();
      else{
        await page.getByRole('button',{name:/abandon|покинуть/i}).click();
        await page.getByRole('button',{name:/abandon with penalty|покинуть со штрафом/i}).click();
        await page.locator('.run-complete-card').waitFor();
        const boot=page.waitForResponse('**/api/bootstrap');
        await page.locator('.run-complete-card').getByRole('button',{name:/home|домой/i}).click();
        const b=(await (await boot).json()).data;
        report.back={hero:b.activeMushroomId,active:b.activeGameRuns.length,used:b.battleLimit.used};
      }
      await canvas.waitFor();await sample(n);
    }
    phase='exit';
    await id('home-field-classic').click();await id('home-screen').waitFor();
    await sample('disposed');
    await wait(3500);
    await cdp.send('HeapProfiler.collectGarbage');
    report.settledClassic={heap:await cdp.send('Runtime.getHeapUsage'),dom:await cdp.send('Memory.getDOMCounters'),instances:await games(cdp)};
    assert.equal(report.settledClassic.instances.length,0);
    assert.equal(report.errors.length,0);
    assert.equal(report.pause.hidden,0);assert(report.pause.resumed>0);
    assert.equal(report.back.active,0);assert.equal(report.back.hero,'thalla');
    assert.equal(new Set(report.prep).size,1);
    assert.equal(report.requests.filter(r=>r[2]==='/api/game-run/start').length,1);
    for(let n=1;n<=50;n++){
      const trip=report.requests.filter(r=>r[0]==='trip'+n);
      const assets=trip.filter(r=>r[2].startsWith('/home-field/'));
      assert.equal(assets.length,14);assert.equal(new Set(assets.map(r=>r[2])).size,14);
      if(n===50){
        const boots=trip.filter(r=>r[2]==='/api/bootstrap');
        assert.equal(boots.length,2);assert(trip.indexOf(boots[1])<trip.indexOf(assets[0]));
      }
    }
    for(const row of report.rounds)if(row.instances)assert.equal(row.instances.length,row.canvas);
    console.log(name,'PASS', report.pause,report.back)
  }finally{save();await page.context().close()}
}
}finally{await browser.close();server.close()}