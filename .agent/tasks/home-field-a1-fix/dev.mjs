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
const port=3397;
for(const p of [port,4174]){
 const test=net.createServer();
 await new Promise((res,rej)=>test.once('error',rej).listen(p,'127.0.0.1',res));
 test.close();
}
const db=cwd+'/tmp/f-'+Date.now()+'.sqlite';
const dev=spawn('npm',['run','game:start'],{cwd,detached:true,stdio:'ignore',env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'development',PORT:String(port),VITE_BACKEND_ORIGIN:'http://127.0.0.1:'+port,SQLITE_STORAGE:db,DATABASE_URL:''}});
let browser;
try{
 const baseURL='http://127.0.0.1:4174';
 for(let i=0;i<90;i++){
   if(await fetch(baseURL).then(r=>r.ok).catch(()=>false))break;
   await new Promise(r=>setTimeout(r,500))
 }
 assert(existsSync(db));
 browser=await chromium.launch({executablePath:puppeteer.executablePath()});
 const page=await browser.newPage({baseURL});
 const user=await createSession(page.request,{});
 await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await page.addInitScript(key=>{
   localStorage.setItem('sessionKey',key);
   window.expectedBlur=window.onblur=()=>{};
   window.expectedFocus=window.onfocus=()=>{};
   window.draws=0;
   for(const [proto,method] of [[WebGLRenderingContext.prototype,'clear'],[WebGL2RenderingContext.prototype,'clear'],[CanvasRenderingContext2D.prototype,'fillRect']]){
     const orig=proto[method];
     proto[method]=function(...args){
       if(this.canvas.closest?.('[data-testid=home-field-stage]'))window.draws++;
       return orig.apply(this,args)
     };
   }
 },user.sessionKey);
 const cdp=await page.context().newCDPSession(page);
 async function check(expected){
   const {result}=await cdp.send('Runtime.evaluate',{includeCommandLineAPI:true,returnByValue:true,expression:`[
     [document,'visibilitychange'],[window,'blur'],[window,'focus']
   ].map(([target,type])=>(getEventListeners(target)[type]||[]).map(x=>x.listener.toString()))`});
   console.log(result.value);
   for(const [i,key] of ['HIDDEN','BLUR','FOCUS'].entries()) assert.equal(result.value[i].filter(s=>s.includes('.'+key)).length,expected);
   assert(await page.evaluate(()=>window.expectedBlur===window.onblur&&window.expectedFocus===window.onfocus))
 }
 const draft=page.waitForResponse('**/thalla-draft.png');
 await page.goto('/home?field=1');
 await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
 const sha=createHash('sha256').update(await (await draft).body()).digest('hex');
 assert.equal(sha,'4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5');
 await check(1);
 const counts=await page.evaluate(async()=>{
   const wait=()=>new Promise(r=>setTimeout(r,350));
   const start=draws;
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));await wait();
   const paused=draws;
   delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));await wait();
   return [paused-start,draws-paused]
 });
 console.log('hidden/resumed draws',counts);assert(counts[0]===0&&counts[1]>0);
 await page.getByTestId('gate-journey').press('Enter');
 await page.getByRole('dialog').waitFor();
 await page.keyboard.press('Escape');
 await page.getByTestId('home-field-classic').click();
 await page.getByTestId('home-screen').waitFor();
 assert.equal(await page.locator('canvas').count(),0);
 await check(0);
 console.log('game:start, isolated auth /home?field=1, draft',sha,'keyboard Journey Escape Classic teardown PASS')
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
