import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {spawn} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import net from 'node:net';
const cwd=process.cwd();
assert(cwd.includes('/home-field.')&&!existsSync(cwd+'/.env'));
const port=3398;
for(const p of [port,4174]){
 const test=net.createServer();
 await new Promise((res,rej)=>test.once('error',rej).listen(p,'127.0.0.1',res));
 test.close();
}
const db=cwd+'/tmp/f-'+Date.now()+'.sqlite';
const dev=spawn('npm',['run','game:start'],{cwd,detached:true,stdio:'ignore',env:{PATH:process.env.PATH,HOME:process.env.HOME,HOME_FIELD_ENABLED:'true',NODE_ENV:'development',PORT:String(port),VITE_BACKEND_ORIGIN:'http://127.0.0.1:'+port,SQLITE_STORAGE:db,DATABASE_URL:''}});
let browser;
try{
 const baseURL='http://127.0.0.1:4174';
 for(let i=0;i<90;i++){
   if(await fetch(baseURL).then(r=>r.ok).catch(()=>false))break;
   await new Promise(r=>setTimeout(r,500))
 }
 assert(existsSync(db));
 browser=await chromium.launch({executablePath:puppeteer.executablePath()});
 const phase=process.argv[2];
 for(const [width,height] of [[390,844],[1440,900],[375,667]]){
   const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720,reducedMotion:width===375?'reduce':'no-preference'});
   const user=await createSession(page.request,{});
   await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
   await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
   await page.goto('/home?field=1');
   await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
   await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }'});
   const shot=async name=>{
     await page.waitForTimeout(300);
     await assertImagesLoaded(page);
     await assertNoHorizontalOverflow(page);
     await captureScreenshot(page,'tmp/modes',width+'-'+name+'.png',{fullPage:false,description:phase+' meadow '+name});
   };
   await shot('hud');
   const menu=page.getByTestId('field-menu');
   if(width<720)await menu.tap();else await menu.click();
   await shot('menu');
   if(phase==='design'){
     await page.addStyleTag({content:'.field-links{grid-template-columns:repeat(2,minmax(0,1fr))}.field-links button{flex-direction:row;justify-content:flex-start!important}.field-links img{width:44px;height:44px}.field-index{--glass:#192f32f2}'});
     await shot('list');
   }
   if(phase==='after'){
     const dialog=page.getByRole('dialog');
     const close=dialog.locator('header button');
     console.log(width,'focus',await close.evaluate(e=>getComputedStyle(e).outline));
     if(width<720)assert.equal(await close.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
     await page.keyboard.press('Tab');
     await shot('keyboard');
     await page.keyboard.press('Escape');
     await dialog.waitFor({state:'detached'});
     const timing=await page.evaluate(async()=>{
       const frames=async()=>{
         const samples=[];
         let last=performance.now();
         for(let i=0;i<45;i++){
           await new Promise(requestAnimationFrame);
           const now=performance.now();
           samples.push(now-last);
           last=now;
         }
         samples.sort((a,b)=>a-b);
         return {median:samples[22],p95:samples[42]};
       };
       const field=await frames();
       const t=performance.now();
       document.querySelector('.field-menu').click();
       await new Promise(requestAnimationFrame);
       await new Promise(requestAnimationFrame);
       const open=performance.now()-t;
       const covered=await frames();
       return {field,open,covered};
     });
     console.log(width,JSON.stringify(timing));
     await page.addStyleTag({content:'.field-dialog.field-index {margin: 18vh auto auto!important; top:0!important; bottom:auto!important}'});
     await shot('portal');
     await page.evaluate(()=>{
       for(const sheet of document.styleSheets){
         for(const rule of [...sheet.cssRules].reverse()){
           if(rule instanceof CSSSupportsRule && rule.conditionText.includes('backdrop-filter')){
             sheet.deleteRule([...sheet.cssRules].indexOf(rule));
           }
         }
       }
     });
     await shot('fallback');
     assert.equal(await dialog.evaluate(el=>getComputedStyle(el).backdropFilter),'none');
     assert.equal(await dialog.evaluate(el=>getComputedStyle(el).getPropertyValue('--glass').trim()),'#082f2af5');
   }
   await page.close();
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
