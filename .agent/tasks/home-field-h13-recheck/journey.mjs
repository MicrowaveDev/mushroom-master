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
import {createHash} from 'node:crypto';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
import {resetDevDb} from '../../../tests/game/e2e-helpers.js';
const raw='.agent/tasks/home-field-h13-recheck/raw/';
const hash=data=>createHash('sha256').update(data).digest('hex');
const build=hash(fs.readFileSync(raw+'build.sha256'));
const heroes=['lomie','axilin','kirt','morga','dalamar','thalla'];
const panels={wallet:'.home-wallet-bundle',friends:'.friends-code-value',leaderboard:'.leaderboard-row',
 notifications:'.home-activity-feed',wiki:'.book-column:visible .book-row',recipes:'.book-column:visible .book-row',
 settings:'.setting-save',profile:'.profile-header'};
try {
 for(const [width,height] of [[375,667],[390,844],[1440,900]]) {
  const touch=width<720;
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:touch,reducedMotion:width===375?'reduce':'no-preference'});
  await resetDevDb(page.request);
  page.setDefaultTimeout(16000);
  const id=s=>page.getByTestId(s), loc=s=>page.locator(s);
  const press=el=>touch?el.tap():el.click();
  const canvas=loc('[data-testid=home-field-stage][aria-busy=false] canvas');
  const requests=[],errors=[];
  await page.route('**/*',r=>new URL(r.request().url()).origin===baseURL?r.continue():r.abort());
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  const starts=()=>requests.filter(x=>x==='/api/game-run/start').length;
  const esc=()=>page.keyboard.press('Escape');
  const pause=ms=>page.waitForTimeout(ms);
  async function shot(label,description,extra={}) {
   await pause(240);
   await assertImagesLoaded(page);
   await assertNoHorizontalOverflow(page);
   const url=new URL(page.url());
   assert.equal(url.search,'');
   const dir=raw+'gallery/'+width, name=dir+'/'+label;
   const fields=await loc('canvas').count();
   assert.equal(fields,Number(url.pathname==='/home' && label!=='classic'));
   assert(await loc('dialog[open]').count()<=1);
   await captureScreenshot(page,dir,label+'.png',{fullPage:false,description,preserveScroll:true});
   const meta=JSON.parse(fs.readFileSync(name+'.json'));
   assert.equal(meta.document.scrollY,0,label);
   Object.assign(meta,{build,sha256:hash(fs.readFileSync(name+'.png')),route:url.pathname,fields,starts:starts(),lang:await loc('html').getAttribute('lang'),...extra});
   fs.writeFileSync(name+'.json',JSON.stringify(meta,null,2)+'\n');
   console.log(width,label,meta.lang,fields,starts());
  }
  async function roster(stage){
   let anchor;
   assert.equal(await loc('.squad-face').count(),6);
   for(const hero of heroes){
    await press(id('squad-'+hero));
    await assertImagesLoaded(page);
    if(stage==='squad')await loc('dialog').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    const geometry=await page.evaluate(()=>{
     const buttons=[...document.querySelectorAll('.squad-face,[data-testid=squad-confirm]')];
     const portrait=document.querySelector('.forest-portrait');
     const boxes=buttons.map(n=>n.getBoundingClientRect());
     return {portrait:portrait.getAttribute('src'),fill:getComputedStyle(portrait).backgroundColor,
       sources:buttons.slice(0,6).map(b=>b.querySelector('img').getAttribute('src')),
       positions:boxes.map(b=>[b.x,b.y,b.width,b.height]),
       clear:boxes.every((b,i)=>b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth&&
         Math.min(b.width,b.height)>=45.9&&buttons[i].contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))&&
         boxes.every((a,j)=>i===j||a.right<=b.left||a.bottom<=b.top||a.left>=b.right||a.top>=b.bottom))};
    });
    assert(geometry.clear,JSON.stringify(geometry));
    assert.equal(geometry.positions.length,7);
    assert.equal(geometry.fill,'rgb(250, 244, 223)');
    assert(geometry.portrait.includes('/'+hero+'/'));
    for(const h of heroes)assert(geometry.sources.some(src=>src.includes('/'+h+'/')));
    anchor??=geometry.positions;
    assert.deepEqual(geometry.positions,anchor);
    assert.equal(await id('squad-'+hero).getAttribute('aria-pressed'),'true');
    await shot(stage+'-'+hero,stage+' preview of '+hero+' with six portraits and pinned action',{geometry});
   }
  }
  try{
   await page.goto('/');
   await loc('.auth-actions .secondary').waitFor();
   if(width===1440)await press(page.getByText('EN',{exact:true}));
   await shot('auth','Browser sign-in and forest welcome');
   assert(!requests.some(x=>/mountField|phaser/i.test(x)));
   await press(loc('.auth-actions .secondary'));
   await loc('.onboarding-card').waitFor();
   await shot('intro','Introduction with six fighters and three steps');
   await press(loc('.onboarding-card button'));
   await roster('pick');
   assert.equal(starts(),0);
   await press(id('squad-confirm'));
   await loc('.tutorial-popup-skip').waitFor();
   await shot('tutorial','First solo workshop with tutorial open');
   await press(loc('.tutorial-popup-skip'));
   await id('tutorial-popup').waitFor({state:'hidden'});
   const key=await page.evaluate(()=>localStorage.getItem('sessionKey'));
   const call=path=>api(page.request,key,path);
   const boot=()=>call('/api/bootstrap');
   const run=(await boot()).activeGameRun;
   assert.equal(run.currentRound,1);
   assert.equal(starts(),1);
   for(let round=1;round<=9;round++){
    await waitForPrepReady(page);
    assert.equal(await loc('canvas').count(),0);
    if(round===1){
     await shot('workshop','Backpack, storage, offers, round coins and Ready');
     await press(id('prep-book'));
     await loc('.book-row:visible').first().waitFor();
     await shot('book','Recipes over workshop');
     await esc();
     await loc('dialog').waitFor({state:'hidden'});
    }
    await press(loc('.prep-ready-btn'));
    await loc('.arena .fighter-hp').first().waitFor();
    if(round===1){
     assert.equal(await loc('.arena .fighter-hp').count(),2);
     await shot('battle','Arena with HP, event and speed controls');
     await loc('.arena .fighter-speech-bubble').first().waitFor();
     await shot('action','Live combat with speech and hit feedback');
    }
    await press(loc('.arena .replay-speed-btn').last());
    await id('replay-rewards').waitFor({timeout:60000});
    if(round===1){
     await shot('rewards','Round outcome and one continuation over stopped arena');
     await esc();
     await id('restore-result').waitFor();
     await press(id('restore-result'));
    }
    const data=await call('/api/game-run/'+run.id);
    assert.equal(requests.filter(x=>x.endsWith('/ready')).length,round);
    await press(loc('.replay-result-button-full'));
    if(data.status==='completed')break;
    await waitForPrepReady(page);
    if(round===1)await shot('next','Workshop after first reward continuation');
   }
   await loc('.recap .secondary').waitFor();
   await pause(2200);
   await loc('.run-season-card').waitFor();
   await loc('.recap').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished)));
   await shot('recap','Final totals, season progress, awards and Home');
   await press(loc('.recap .secondary'));
   await canvas.waitFor();
   await pause(1000);
   assert(!(await boot()).activeGameRun);
   await shot('home','Meadow after completed run with updated HUD');
   const same=await canvas.elementHandle();
   await press(id('field-squad'));
   await roster('squad');
   await press(id('squad-confirm'));
   await loc('dialog').waitFor({state:'hidden'});
   assert.equal(starts(),1);
   const menu=id('field-menu');
   await press(menu);
   await loc('dialog img').first().waitFor();
   await assertImagesLoaded(page);
   const icons=await loc('dialog img').evaluateAll(nodes=>nodes.map(n=>[n.width,n.height,n.src.split('/').pop()]));
   const names=['journal','friends','gold','opening_bell_spore','library','ferment_phial','settings','classic'];
   assert.equal(icons.length,8);
   icons.forEach(([w,h,src],i)=>assert(w===h&&w===(i>=6?26:width===375?44:48)&&src.startsWith(names[i])&&src.endsWith('.png'),src));
   await shot('menu','Forest glass with eight painted navigation icons',{icons});
   await esc();
   for(const [name,selector] of Object.entries(panels)){
    if(name!=='wallet')await press(menu);
    await press(id('field-'+name));
    await loc(selector).first().waitFor();
    await shot(name,'Meadow window · '+name);
    if(name==='profile'){
     await press(id('journal-History'));
     const item=loc('[data-run="'+run.id+'"]');
     await item.waitFor();
     await shot('history','Journal with the completed solo run');
     await press(item);
     const row=loc('[data-round]').last();
     await row.waitFor();
     await shot('record','Completed run with selectable rounds');
     await press(row);
     await loc('.journal-duel .fighter-hp').first().waitFor();
     await shot('playback','Replay from journal with two fighters');
     await press(loc('.replay-speed-btn').last());
     await id('journal-home').waitFor({timeout:60000});
     assert.equal(await id('replay-rewards').count(),0);
     await page.goBack();
     await row.waitFor();
     await esc();
     await item.waitFor();
    }
    await esc();
    if(name!=='wallet'){await id('field-'+name).waitFor();await esc()}
    await loc('dialog').waitFor({state:'hidden'});
    assert(await same.evaluate(c=>c.isConnected));
   }
   assert.equal(starts(),1);
   await press(id('field-action'));
   await waitForPrepReady(page);
   assert.equal(starts(),2);
   await shot('again','Second explicit Arena start after recap and history');
   await press(loc('.prep-actions .ghost'));
   await press(loc('.confirm-danger'));
   await press(loc('.recap .secondary'));
   await canvas.waitFor();
   await pause(900);
   await shot('returned','Second Home after confirmed abandon');
   assert(!(await boot()).activeGameRun);
   await press(menu);
   await press(id('home-field-classic'));
   await id('home-screen').waitFor();
   await shot('classic','Classic dashboard with scene removed');
   await press(id('home-field-reopen'));
   await canvas.waitFor();
   assert.equal(starts(),2);
   await press(id('field-squad'));
   await press(id('squad-lomie'));
   assert.match(await loc('.squad-note').innerText(),/Классик|Classic/);
   await press(id('squad-confirm'));
   await loc('.home-character-row--active').waitFor();
   assert.equal((await boot()).activeMushroomId,'lomie');
   assert.equal(await loc('canvas').count(),0);
   await page.waitForLoadState('networkidle'); await pause(600);
   await press(loc('.home-character-row').filter({hasText:/Тхалла|Thalla/}));
   await canvas.waitFor();
   assert.equal((await boot()).activeMushroomId,'thalla');
   for(const [url,selector] of [['/profile','.profile-header'],['/run-summary/'+run.id,'.run-summary-round-item'],['/run-complete/'+run.id,'.recap']]){
    await page.goto(url,{waitUntil:'networkidle'});
    await loc(selector).first().waitFor();
    assert.equal(await loc('canvas').count(),0);
    console.log(width,url.split('/')[1],'cold PASS');
   }
   assert.equal(starts(),2);
   assert.deepEqual(errors,[]);
   console.log(width,'PASS');
  }catch(e){console.error(page.url(),(await loc('body').innerText()).slice(0,500),errors);throw e}
  finally{await page.context().close()}
 }
}finally{await browser.close();server.close()}
