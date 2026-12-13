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
const root='.agent/tasks/home-field-g7/raw/';
const depth=process.argv.includes('--depth');
const extended=process.argv.includes('--long');
const trips=extended?50:10;
const map=JSON.parse(fs.readFileSync('app/shared/home-field/home-field-map.json'));
const leaf=map.layers.find(l=>l.id==='objects').objects.find(o=>o.id==='sprout_spawn');
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try {
for(const mobile of [false,true]){
  const name=(depth?'depth-':extended?'long-':'')+(mobile?'mobile':'desktop'), viewport=mobile?{width:390,height:844}:{width:1440,height:900};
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
  const shot=async (label,description)=>{
    const file=dir+label+'.png';
    await page.screenshot({path:file});
    const meta={name,viewport,label,description,phase,build:report.build,sha256:hash(file),ms:await page.evaluate(()=>performance.now()),route:new URL(page.url()).pathname};
    fs.writeFileSync(file.replace('.png','.json'),JSON.stringify(meta,null,2));report.shots.push(meta)
  };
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
    await wait(extended?500:300);
    if(extended)await page.evaluate(()=>{framesF.length=0; performance.clearResourceTimings()});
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
    if(n%5===0||n==='disposed')row.instances=await games(cdp,row.totals={});
    report.rounds.push(row);save();
    const expected=typeof n==='number'?1:0;
    assert.equal(row.canvas,expected);
    assert.equal(visibility.length,expected+1);
    assert.equal(visibility.filter(s=>s.includes('.HIDDEN')&&s.includes('.VISIBLE')).length,expected);
    assert.equal(blur.filter(s=>s.includes('.BLUR')).length,expected);
    assert.equal(focus.filter(s=>s.includes('.FOCUS')).length,expected);
    assert(properties);
    if(n===trips)await page.evaluate(()=>{
      window.expectedFocus=window.onfocus=()=>1;
      window.expectedBlur=window.onblur=()=>1;
    });
    console.log(name,n,heap.usedSize,row.visibility.length,row.canvas);
  }
  try{
    process.env.HOME_FIELD_FORCE_FALLBACK='false';
    await open('cold');
    async function go(x,y=leaf.y-4){
      const box=await canvas.boundingBox(),slot=await id('field-play').boundingBox();
      const cam=fieldCamera(box.width,box.height,{x:slot.x-box.x,y:slot.y-box.y,width:slot.width,height:slot.height},map);
      const p=cam.project({x,y});
      const X=box.x+p.x,Y=box.y+p.y;
      assert(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-testid=home-field-stage]'),[X,Y]));
      (report.points??=[]).push({phase,x,y,X,Y});
      await (mobile?page.touchscreen.tap(X,Y):page.mouse.click(X,Y));
    }
    if(depth){
      // The number of screenshots per second depends on viewport and host.
      // At 240 units/s the 176-unit approach takes ~734 ms, independent of PNG encoding.
      await wait(1100);
      phase='depth';
      await go(leaf.x-10);
      const start=Date.now();
      for(const ms of [160,480,700,960]){
        await wait(Math.max(0,start+ms-Date.now()));
        await shot('approach'+ms,'Leftward approach to foreground sprout, target time '+ms+' ms');
      }
      await go(900);
      await wait(45);await shot('reverse','Leaving foreground sprout to the right');
      await wait(550);await shot('clear','Clear of the foreground sprout');
      assert(!report.errors.length&&!report.warnings.length);
      continue;
    }
    if(!extended){
    await wait(210);await shot('arrival','Initial spore gathering around Thalla');
    await wait(1700);await shot('idle','Thalla between Journey and Arena, HUD and menu button');
    await open('warm');await wait(850);
    phase='motion';
    await go(leaf.x-10);
    for(let i=0;i<6;i++){
      if(i===4)await go(900);
      await wait(65);await shot('walk'+i,'Sprout approach and reversal, frame '+i)
    }
    await wait(850);
    for(const x of [590,1200]){
      await go(x);await wait(950);await shot('lane'+x,'Budget route sample toward x='+x)
    }
    phase='budget';
    const start=await page.evaluate(()=>performance.now());
    const commands=[];
    for(let i=0;i<30;i++){
      await go(i%2?1200:590);
      const t=await page.evaluate(()=>performance.now());commands.push(t);
      await wait(Math.max(0,start+1000*(i+1)-t))
    }
    const data=await page.evaluate(start=>({renderer:window.rendererF,times:framesF.filter(t=>t>=start),elapsed:performance.now()-start}),start);
    const dt=data.times.slice(1).map((t,i)=>t-data.times[i]).sort((a,b)=>a-b);
    assert(dt.length>0);
    report.budget={...data,commands,start,fps:1000*dt.length/(data.times.at(-1)-data.times[0]),p50:dt[Math.floor(dt.length*.5)],p95:dt[Math.floor(dt.length*.95)],max:dt.at(-1)};
    console.log(name,data.renderer,report.budget.fps);save();
    }else{await open('warm');await wait(850)}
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
    if(!extended){
    phase='journey';
    await press('gate-journey');await page.getByRole('dialog').waitFor();
    await shot('journey','Journey under construction dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({state:'hidden'});
    }
    await sample(0);
    for(let n=1;n<=trips;n++){
      phase='trip'+n;
      await press(n===1?'gate-arena':'field-action');
      if(!extended&&n===1){await wait(550);await shot('arena','Approach to Arena after gate activation')}
      await waitForPrepReady(page);
      (report.prep??=[]).push(new URL(page.url()).pathname);
      assert.equal(await canvas.count(),0);
      if(!extended&&n===1)await shot('prep','Solo preparation after entering Arena');
      if(n<trips) await page.goBack();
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
      (report.actions??=[]).push([await page.locator('#field-command').innerText(),await page.locator('#field-daily').innerText()]);
      if(!extended&&n===1)await shot('resume','Return from prep with Resume action');
    }
    if(!extended)await shot('return','Return after abandonment with refreshed HUD and start action');
    if(extended){
      phase='resize';
      report.resize=[];
      for(let i=0;i<=20;i++){
        const v=i%2?{width:viewport.height,height:viewport.width}:viewport;
        await page.setViewportSize(v);await wait(220);
        if([0,1,10,20].includes(i)){
          const totals={},instances=await games(cdp,totals);
          report.resize.push({i,v,box:await canvas.boundingBox(),instances,totals});
        }
      }
    }
    phase='exit';
    await press('field-menu');
    await id('home-field-classic').click();await id('home-screen').waitFor();
    await sample('disposed');
    assert.equal(report.errors.length,0);
    assert.equal(report.pause.hidden,0);assert(report.pause.resumed>0);
    assert.equal(report.back.active,0);assert.equal(report.back.hero,'thalla');
    assert.equal(new Set(report.prep).size,1);
    assert.equal(report.requests.filter(r=>r[2]==='/api/game-run/start').length,1);
    for(let n=1;n<=trips;n++){
      const trip=report.requests.filter(r=>r[0]==='trip'+n);
      const assets=trip.filter(r=>r[2].startsWith('/home-field/'));
      assert.equal(assets.length,14);assert.equal(new Set(assets.map(r=>r[2])).size,14);
      if(n===trips){
        const boots=trip.filter(r=>r[2]==='/api/bootstrap');
        assert.equal(boots.length,2);assert(trip.indexOf(boots[1])<trip.indexOf(assets[0]));
      }
    }
    for(const row of report.rounds)if(row.instances)assert.equal(row.instances.length,row.canvas);
    console.log(name,'PASS', report.pause,report.back)

    if(extended){
      await wait(3500);
      await cdp.send('HeapProfiler.collectGarbage');
      report.settledClassic={heap:await cdp.send('Runtime.getHeapUsage'),dom:await cdp.send('Memory.getDOMCounters'),instances:await games(cdp)};
      assert.equal(report.settledClassic.instances.length,0);
      continue;
    }
    await id('home-field-reopen').click();await canvas.waitFor();
    phase='rollback';process.env.HOME_FIELD_FORCE_FALLBACK='true';
    const fresh=page.waitForResponse('**/api/bootstrap');
    await page.reload({waitUntil:'networkidle'});
    report.rollback=(await (await fresh).json()).data.homeField;
    await id('home-start-run').click({trial:true});
    await shot('fallback','Forced rollback to classic with reachable Start');
    await sample('classic');
    process.env.HOME_FIELD_FORCE_FALLBACK='false';
    for(const pref of ['system','account']){
      await page.emulateMedia({reducedMotion:pref==='system'?'reduce':'no-preference'});
      await api(page.request,user.sessionKey,'/api/settings','POST',{reducedMotion:pref==='account'});
      await open(pref);await wait(400);
      const digest=async()=>createHash('sha256').update(await canvas.screenshot()).digest('hex');
      report[pref].settings=await page.evaluate(()=>[matchMedia('(prefers-reduced-motion: reduce)').matches,document.documentElement.classList.contains('reduced-motion')]);
      const before=await digest();await go(650);const moved=await digest();await wait(900);
      report[pref].pixels=[before,moved,await digest()];
      await shot(pref,'Reduced motion via '+pref+' after movement to left');
    }
    await api(page.request,user.sessionKey,'/api/settings','POST',{reducedMotion:false});
    const missing='bush_cluster_dark_01';
    const path='/home-field/props/'+missing+'.png';
    await page.route('**'+path+'*',r=>r.abort());
    await open('canopy');await wait(950);
    await go(650);await wait(1000);
    await id('field-action').click({trial:true});
    await shot('canopy','Missing dark canopy texture, field remains playable');
    assert.deepEqual(report.warnings.filter(w=>w[0]==='canopy'),[['canopy','home_field_asset_failed',{assetId:missing,path}]]);
    await page.unroute('**'+path+'*');
    await page.addInitScript(()=>{
      const orig=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:orig.call(this,type,...args)}
    });
    await open('noGL');await wait(800);
    report.noGL.context=await canvas.evaluate(c=>!!c.getContext('2d'));
    await shot('canvas','Canvas fallback with WebGL unavailable');
  }finally{save();await page.context().close()}
}
}finally{await browser.close();server.close()}
