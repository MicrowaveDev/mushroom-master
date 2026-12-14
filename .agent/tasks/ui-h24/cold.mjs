import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {once} from 'node:events';
import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
const dir='.agent/tasks/ui-h24/raw/cold',root='tmp/closed-pilot/dist';
assert(!existsSync('.env')&&!process.env.DATABASE_URL);
mkdirSync(dir);
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_RENDERER:'phaser',HOME_FIELD_FORCE_FALLBACK:'false',SQLITE_STORAGE:process.cwd()+'/tmp/cold-'+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const app=express();
app.use(express.static(root));
app.get('/home',(_,res)=>res.sendFile('index.html',{root}));
app.use(await createApp());
const server=app.listen(4864,'127.0.0.1');
await once(server,'listening');
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try{
 for(const lang of ['ru','en']){
 const page=await browser.newPage({baseURL:'http://127.0.0.1:4864',viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
 const {sessionKey}=await createSession(page.request,{telegramId:24640+Number(lang==='en')});
 await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await api(page.request,sessionKey,'/api/settings','POST',{lang});
 await page.route('https://**',r=>r.abort());
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.enable');
 await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:130,downloadThroughput:1500000,uploadThroughput:300000});
 await page.addInitScript(([key,locale])=>{
 localStorage.sessionKey=key;localStorage.mushroomPreferredLang=locale;
 window.states=[];
 const sample=()=>{
 const button=document.querySelector('[data-testid=home-start-run]');
 const b=button?.getBoundingClientRect();
 const status=b?.height&&button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))?'Classic':document.querySelector('canvas')?'canvas':'waiting';
 if(states.at(-1)?.status!==status)states.push({status,ms:performance.now()});
 requestAnimationFrame(sample);
 };
 requestAnimationFrame(sample);
 },[sessionKey,lang]);
 const errors=[],posts=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('request',req=>{if(req.method()==='POST')posts.push(new URL(req.url()).pathname)});
 const gate=Promise.withResolvers(),released=Promise.withResolvers();
 await page.route('**/api/bootstrap',async r=>{gate.resolve();await released.promise;await r.continue()},{times:1});
 const snap=label=>captureScreenshot(page,dir,lang+'-'+label+'.png',{fullPage:false,description:'Cold pilot '+lang+' '+label});
 await page.goto('/home',{waitUntil:'domcontentloaded'});
 await gate.promise;
 await page.waitForTimeout(700);
 await snap('waiting');
 released.resolve();
 const stage=page.getByTestId('home-field-stage');
 await expect(stage).toHaveAttribute('aria-busy','false',{timeout:35000});
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(350);
 assert(!new URL(page.url()).search);
 const states=await page.evaluate(()=>window.states);
 console.log(lang,states);
 assert(!states.some(x=>x.status==='Classic'));
 await snap('ready');
 const results=[];
 for(const [width,height] of [[844,390],[568,320],[390,844]]){
 await page.setViewportSize({width,height});
 await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:16px;--tg-content-safe-area-inset-bottom:10px;--tg-content-safe-area-inset-left:4px;--tg-content-safe-area-inset-right:4px}'});
 await page.waitForTimeout(350);
 await expect(page.locator('canvas')).toHaveCount(1);
 const boxes=await page.evaluate(()=>[...document.querySelectorAll('.field-gate,.field-gate span')].map(el=>{
 const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
 return {text:el.textContent.trim(),...b.toJSON(),hit:el.closest('button').contains(hit)};
 }));
 results.push({width,height,boxes});
 console.log(lang,width,JSON.stringify(boxes));
 await snap(width);
 assert.equal(boxes.length,4);
 assert(boxes.every(b=>b.hit&&b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=height));
 assert(boxes[1].right<=boxes[3].left||boxes[3].right<=boxes[1].left);
 }
 await page.getByTestId('field-menu').press('Enter');
 await expect(page.locator('dialog[open]')).toHaveCount(1);
 await page.goBack();
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 await expect(page.getByTestId('field-menu')).toBeFocused();
 assert(!posts.some(p=>p.includes('/game-run/start')));
 assert.deepEqual(errors,[]);
 writeFileSync(dir+'/'+lang+'.json',JSON.stringify({states,results,posts,errors},null,2));
 await page.close();
 }
}finally{await browser.close();server.close()}
