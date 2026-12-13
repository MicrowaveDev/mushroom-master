import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {api,createSession,waitForPrepReady} from '../../../tests/game/e2e-helpers.js';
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
 for(const [mode,port] of [['development',4174],['production',4388],['closed-pilot',4389]]){
   if(process.argv[2] && mode!=='development')continue;
   const server = mode==='development'?null:await preview({mode, configFile:'web/vite.config.js',preview:{port,strictPort:true}});
   try {
     const origin='http://127.0.0.1:'+port;
     const page=await browser.newPage({baseURL:origin,viewport:{width:390,height:844},hasTouch:true});
     page.setDefaultTimeout(10000);
     const errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     const pilot=mode==='closed-pilot';
     await page.goto('/home');
     const auth=page.locator('.mushroom-auth-screen');
     await auth.waitFor();
     assert.equal(await auth.evaluate(el=>el.style.getPropertyValue('--surface')),pilot?'#fff2d5':'');
     assert.equal(await page.locator('canvas').count(),0);
     const user=await createSession(page.request,{telegramId:port,username:'reader'+port});
     await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
     await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
     if(!pilot){
       await page.goto(mode==='production'?'/home?field=1':'/home');
       await page.getByTestId('home-screen').waitFor();
       assert.equal(await page.getByTestId('field-menu').count(),0);
       console.log(mode,'Classic with enabled server PASS');
     }
     if(mode!=='production'){
       await page.goto(pilot?'/home':'/home?field=1');
       await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
       const canvas=await page.locator('canvas').elementHandle();
       const menu=page.getByTestId('field-menu');
       await menu.tap();

       for(const [width,height] of [[1440,900],[375,667],[390,844]]){
         await page.setViewportSize({width,height});
         const shot=async label=>{
           await page.waitForTimeout(210);
           if(pilot) assert.equal(page.url(),origin+'/home');
           assert.equal(await page.locator('dialog').count(),1);
           await assertImagesLoaded(page);
           await assertNoHorizontalOverflow(page);
           await captureScreenshot(page,'tmp/modes',mode+'-'+width+'-'+label+'.png',{fullPage:false,description:mode+' Book '+label});
         };
         for(const key of ['wiki','recipes']){
           const originButton=page.getByTestId('field-'+key);
           await originButton.tap();
           await page.locator(key==='wiki'?'.wiki-entry-card, .book-row:visible':'.artifact-catalog-group-board button, .book-row:visible').first().waitFor();
           await shot(key);
           await page.keyboard.press('Escape');
           await page.waitForFunction(id=>document.activeElement?.dataset.testid===id,'field-'+key);
         }
         console.log(mode,width,'book → focus PASS');
       }
       await page.goBack();
       await page.locator('dialog').waitFor({state:'detached'});
       assert(await canvas.evaluate(node=>node.isConnected));
       await menu.tap();
       await page.getByTestId('home-field-classic').tap();
       await page.getByTestId('home-screen').waitFor();
       assert.equal(await page.locator('canvas').count(),0);
       console.log(mode,'entry, menu, book, browser Back, Classic PASS');
     }
     await page.goto('/wiki');
     await page.locator('.wiki-entry-card').first().tap();
     await page.locator('.wiki-detail .wiki-back-button').tap();
     await page.locator('.wiki-entry-card').first().waitFor();
     assert.equal(await page.locator('canvas').count(),0);
     console.log(mode,'standalone wiki detail and return PASS');
     if (!process.argv[2]) {
       await page.goto('/recipes');
       await page.getByTestId('recipes-screen').waitFor();
       assert.equal(await page.locator('dialog,canvas').count(),0);
       console.log(mode,'standalone recipes PASS');
     }
     await api(page.request,user.sessionKey,'/api/game-run/start','POST',{mode:'solo'});
     await page.goto(mode==='development'?'/prep?field=1':'/prep');
     await waitForPrepReady(page);
     await page.locator('.game-bottom-actions .home-action-btn--recipes').tap();
     const immersive=mode!=='production'&&!process.argv[2];
     await page.locator(immersive?'dialog .book-row:visible':'[data-testid=sidebar-recipes-panel]').first().waitFor();
     for(const [width,height] of [[390,844],[1440,900],[375,667]]){
       await page.setViewportSize({width,height});
       await page.waitForTimeout(300);
       await assertImagesLoaded(page);
       await captureScreenshot(page,'tmp/modes',mode+'-'+width+'-prep.png',{fullPage:false,description:mode+' prep recipes'});
     }
     console.log(mode,'prep PASS',immersive);
     assert.equal(await page.locator('canvas').count(),0);
     if(pilot){
       for(const flag of ['forceFallback','unsupported','disabled']){
         await page.route('**/api/bootstrap',async route=>{
           const response=await route.fetch();
           const json=await response.json();
           if(flag==='forceFallback')json.data.homeField.forceFallback=true;
           if(flag==='unsupported')json.data.activeMushroomId=json.data.activeCharacterId='kirt';
           if(flag==='disabled')json.data.homeField.enabled=false;
           await route.fulfill({response,json});
         },{times:1});
         await page.goto('/prep');
         await waitForPrepReady(page);
         await page.getByTestId('prep-book').tap();
         await page.getByTestId('sidebar-recipes-panel').waitFor();
         assert.equal(await page.locator('dialog, canvas').count(),0);
         console.log(mode,flag,'Classic prep PASS');
       }
     }
     assert.deepEqual(errors,[]);
     await page.close();
   }finally{await server?.close()}
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {preview} from 'vite';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
