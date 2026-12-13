import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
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
   page.on('console',msg=>{if(msg.text().includes('TRACE'))console.log(msg.text())});
   await page.addInitScript(()=>{
     window.Telegram={WebApp:{BackButton:{onClick(fn){window.telegramBack=fn},offClick(){},show(){},hide(){}}}};
     for(const e of ['focusin','focusout','popstate','resize','load','beforeunload']) window.addEventListener(e,event=>console.log('TRACE',e,document.activeElement?.className,event.target.className,location.href),true)
   });
   const user=await createSession(page.request,{});
   await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
   await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
   page.on('pageerror',e=>console.log(e));
   page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,200))});
   page.setDefaultTimeout(4500);
   if(phase==='after'){
     const run=await api(page.request,user.sessionKey,'/api/game-run/start','POST',{mode:'solo'});
     await api(page.request,user.sessionKey,'/api/game-run/'+run.id+'/ready','POST',{});
     await api(page.request,user.sessionKey,'/api/game-run/'+run.id+'/abandon','POST',{});
   }
   await page.goto('/home?field=1');
   await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
   await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }'});
   const shot=async name=>{
     await page.waitForTimeout(300);
     await assertImagesLoaded(page);
     await assertNoHorizontalOverflow(page);
     await captureScreenshot(page,'tmp/modes',width+'-'+name+'.png',{fullPage:false,description:phase+' meadow '+name});
   };
   await page.getByTestId('field-menu').click();
   await page.getByTestId('field-profile').click();
   await shot('profile');
   if(phase==='after'){
     for(const key of ['Season','Awards','History']){
       await page.getByTestId('journal-'+key).click();
       await shot(key);
     }
     await page.locator('[data-run]').first().click();
     await shot('run');
     await page.locator('[data-round]').first().click();
     await page.locator('.fighter-speech-bubble').first().waitFor();
     const anchors=[];
     for (let i=1;i<=4;i++) {
       await shot('play-'+i);
       anchors.push(await page.locator('.journal-duel').evaluate(el=>['.duel-fighters','.replay-speed-controls'].map(sel=>el.querySelector(sel).getBoundingClientRect().top)));
       console.log('event',width,i,await page.locator('.journal-event').innerText());
     }
     console.log('anchors',width,anchors);
     assert(anchors.every(pair=>pair.every((value,i)=>Math.abs(value-anchors[0][i])<1)));
     await page.keyboard.press('Escape');
     await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-round'));
     await shot('returned');
   }
   await page.close();
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
