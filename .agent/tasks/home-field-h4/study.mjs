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
 for(const [width,height] of phase==='trace'?[[375,667]]:[[390,844],[1440,900],[375,667]]){
   const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720,reducedMotion:width===375?'reduce':'no-preference'});
   page.on('console',msg=>{if(msg.text().includes('TRACE'))console.log(msg.text())});
   await page.addInitScript(()=>{
     window.Telegram={WebApp:{BackButton:{onClick(fn){window.telegramBack=fn},offClick(){},show(){},hide(){}}}};
     for(const e of ['focusin','focusout','popstate','resize','load','beforeunload']) window.addEventListener(e,event=>console.log('TRACE',e,document.activeElement?.className,event.target.className,location.href),true)
   });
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
   await page.getByTestId('field-squad').click();
   await shot('squad');
   if(phase==='trace'){
     await page.getByTestId('squad-dalamar').tap();
     await page.evaluate(()=>{
       for(const sheet of document.styleSheets) for(const rule of [...sheet.cssRules].reverse()) {
         if(rule instanceof CSSSupportsRule && rule.conditionText.includes('backdrop-filter')) sheet.deleteRule([...sheet.cssRules].indexOf(rule));
       }
     });
     await page.setViewportSize({width:390,height:844});
     await page.evaluate(()=>window.telegramBack());
     await page.waitForTimeout(800);
     console.log(await page.evaluate(()=>[document.activeElement?.className,document.hasFocus(),getComputedStyle(document.querySelector('.field-hero')).visibility]))
   }
   if (phase === 'design') {
     for(const id of ['lomie','axilin','kirt','morga','dalamar']) {
       await page.getByTestId('squad-'+id).click();
       await shot(id);
     }
     await page.getByTestId('squad-thalla').click();
     await page.getByTestId('squad-skins').click();
     await shot('skins');
   }
   await page.close();
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
