import {attach} from './probe.mjs';
import {walk} from './focus.mjs';
import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;

assert(['before','after'].includes(job)&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/c6-auto-'+job+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4826,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900]];
try {
 for(const lang of ['ru','en'])for(const width of [348,390]){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width,height:width===348?620:844}}); attach(page);
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {sessionKey}=await createSession(page.request,{telegramId:23600+width*2+Number(lang==='ru'),tutorialEnabled:true});
  const call=(...args)=>api(page.request,sessionKey,...args);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await call('/api/settings','POST',{lang});
  const game=await call('/api/game-run/start','POST',{mode:'solo'});
  await call('/api/dev/game-run/'+game.id+'/force-shop','POST',{artifactIds:['spore_needle','trefoil_sack']});
  await page.addInitScript(([key,locale])=>{
    localStorage.setItem('sessionKey',key);
    localStorage.setItem('mushroomPreferredLang',locale);
  },[sessionKey,lang]);
  await page.goto('/prep',{waitUntil:'networkidle'});
  const tip=page.locator('.workshop .tutorial-popup');
  const id=name=>page.getByTestId(name);

  await tip.waitFor()
  await page.evaluate(()=>{
   document.documentElement.style.fontSize='125%'
   for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
    document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px')
  })
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('.tutorial-popup-close').focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.locator('.shop-item').first()).toBeFocused()
  await page.keyboard.press('Enter')
  await page.locator('#tutorial-title-place_artifact').waitFor()
  await page.locator('.tutorial-popup-skip').focus()
  await page.keyboard.press('Tab')
  await expect(id('workshop-auto')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.locator('#tutorial-title-automatic_artifacts').waitFor()
  await page.waitForTimeout(500)
  await walk(page,folder,lang+'-'+width+'-auto',4)
  await page.close()
 }
}finally{await browser.close();server.close()}
