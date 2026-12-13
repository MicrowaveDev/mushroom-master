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
 const page=await browser.newPage({baseURL,viewport:{width:375,height:667},hasTouch:true});
 const user=await createSession(page.request,{telegramId:6123,name:'Лесная путешественница'});
 await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 for(let i=0;i<20;i++) await createSession(page.request,{telegramId:6200+i,name:'Лесной путешественник '+i});
 await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
 page.setDefaultTimeout(9000);
 for(const route of ['friends','settings','leaderboard']){
   await page.goto('/'+route);
   await page.locator({friends:'.friends-code-value',settings:'.setting-save',leaderboard:'.leaderboard-row'}[route]).first().waitFor();
   assert.equal(await page.locator('canvas,dialog').count(),0);
   console.log(route,'direct PASS');
 }
 await page.goto('/home?field=1');
 await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
 await page.getByTestId('field-menu').tap();
 await page.getByTestId('field-leaderboard').tap();
 const rows=page.locator('dialog .leaderboard-row');
 await rows.last().scrollIntoViewIfNeeded();
 assert.equal(await rows.count(),21);
 const panel=page.locator('.field-panel:visible');
 assert(await panel.evaluate(el=>el.scrollTop>0 && el.scrollWidth===el.clientWidth && scrollY===0));
 const shot=async name=>{
   await assertImagesLoaded(page);
   await assertNoHorizontalOverflow(page);
   await captureScreenshot(page,'tmp/modes',name+'.png',{fullPage:false,description:'Short viewport '+name});
 };
 await shot('ranking-bottom');
 await page.keyboard.press('Escape');
 await page.getByTestId('field-settings').tap();
 await page.keyboard.press('Tab');
 assert(await page.locator('.grove select').first().evaluate(el=>el===document.activeElement));
 await shot('long-labels');
 for(const selector of ['input','input','select','select','button']){
   await page.keyboard.press('Tab');
   assert(await page.evaluate(tag=>document.activeElement.matches('.grove '+tag),selector));
 }
 await page.keyboard.press('Tab');
 assert(await page.evaluate(()=>document.activeElement.matches('dialog > header button')));
 console.log('scroll 21, settings tab order and wrap PASS');
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
