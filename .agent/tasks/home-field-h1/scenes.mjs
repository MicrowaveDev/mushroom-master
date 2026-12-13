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
 for(const lang of ['ru','en']) for(const touch of [true,false]){
   const viewport=touch?{width:390,height:844}:{width:1440,height:900};
   const page=await browser.newPage({baseURL,viewport,hasTouch:touch});
   const prefix=lang+'-'+(touch?'mobile':'desktop');
   const shot=async (scene,description)=>{
     await assertImagesLoaded(page);
     await assertNoHorizontalOverflow(page);
     assert.equal(await page.locator('html').getAttribute('lang'),lang);
     await captureScreenshot(page,'tmp/scenes',prefix+'-'+scene+'.png',{fullPage:false,description});
     console.log(prefix,scene,await page.locator('img').count());
   };
   await resetDevDb(page.request);
   const user=await createSession(page.request,{});
   await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
   await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
   const draft=page.waitForResponse('**/thalla-draft.png');
   await page.goto('/home?field=1');
   const stage=page.locator('[data-testid=home-field-stage][aria-busy=false] canvas');
   await stage.waitFor();
   const sha=createHash('sha256').update(await (await draft).body()).digest('hex');
   assert.equal(sha,'4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5');
   if(lang==='en'){
     await page.getByTestId('field-menu').click();
     await page.getByRole('button',{name:'EN',exact:true}).click();
     await page.waitForTimeout(800);
     await page.reload();
     await stage.waitFor();
   }
   await page.waitForTimeout(500);
   await shot('field','[Req 15-B] G7 local Thalla, Journey and Arena');
   await page.getByTestId('gate-arena').press('Enter');
   await waitForPrepReady(page);
   await page.locator('.artifact-inventory-section').waitFor();
   assert.equal(await page.locator('.prep-screen .shop-item').count(),5);
   await shot('prep','[Req 2-A, 4-D] First round workshop viewport with starter inventory');
   await page.getByRole('button',{name:/ready|готов/i}).click();
   await page.locator('.replay-layout').waitFor();
   await page.waitForTimeout(900);
   await shot('fight','[Req 13-A] First round post-ready replay');
   await page.close();
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {resetDevDb,waitForPrepReady} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
