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
 for(const [mode,port] of [['development',4174],['production',4388],['closed-pilot',4389]]){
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
     if(pilot){
       for(const [width,height] of [[390,844],[1440,900]]){
         await page.setViewportSize({width,height});
         await assertImagesLoaded(page);
         await assertNoHorizontalOverflow(page);
         await captureScreenshot(page,'tmp/modes','entry-'+width+'.png',{fullPage:false,description:'Static pilot entry without Phaser'});
       }
     }
     const user=await createSession(page.request,{});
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
       if(pilot){
         for(const [width,height] of [[1440,900],[375,667],[390,844]]){
           await page.setViewportSize({width,height});
           for(const view of ['hud','menu']){
             if(view==='menu') await menu.tap();
             await page.waitForTimeout(400);
             assert.equal(page.url(),origin+'/home');
             await assertImagesLoaded(page);
             await assertNoHorizontalOverflow(page);
             if(view==='menu'){
               const icons=await page.locator('dialog img').evaluateAll(nodes=>nodes.map(n=>[n.width,n.height,n.src.split('/').pop()]));
               const size=width===375?44:48;
               assert.deepEqual(icons.map(([w,h])=>[w,h]),[size,size,size,size,size,size,26,26].map(n=>[n,n]));
               const names=['journal','friends','gold','opening_bell_spore','library','ferment_phial','settings','classic'];
               icons.forEach(([, ,src],index)=>assert(src.startsWith(names[index])&&src.endsWith('.png'),src));
               console.log(mode,width,JSON.stringify(icons));
             }
             await captureScreenshot(page,'tmp/modes',width+'-'+view+'.png',{fullPage:false,description:'Closed-pilot /home '+view+' without flags'});
           }
           await page.goBack();
           await page.locator('dialog').waitFor({state:'detached'});
         }
       }
       for (const [name,selector] of Object.entries({
         squad:'.character-card', wallet:'.home-wallet-shop-note', profile:'.profile-header',
         friends:'.friends-add-form', leaderboard:'.leaderboard-row', notifications:'.home-activity-feed',
         wiki:'.wiki-entry-card', recipes:'.artifact-catalog-group', settings:'.setting-save'
       })) {
         const nested=!['squad','wallet'].includes(name);
         if(nested) await menu.tap();
         await page.getByTestId('field-'+name).tap();
         await page.locator('dialog '+selector).first().waitFor();
         if(pilot) assert.equal(page.url(),origin+'/home');
         if(pilot && name==='squad') {
           await page.locator('dialog').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
           await assertImagesLoaded(page);
           await captureScreenshot(page,'tmp/modes','pilot.png',{fullPage:false,description:'Closed-pilot squad over /home'});
         }
         await page.goBack();
         if(nested) await page.goBack();
         await page.locator('dialog').waitFor({state:'detached'});
         assert(await canvas.evaluate(node=>node.isConnected));
         console.log(mode,name,'return PASS');
       }
       await menu.tap();
       await page.getByTestId('home-field-classic').tap();
       await page.getByTestId('home-screen').waitFor();
       assert.equal(await page.locator('canvas').count(),0);
       console.log(mode,'entry, menu, profile, browser Back, Classic PASS');
     }
     await page.goto('/wiki');
     await page.locator('.wiki-entry-card').first().tap();
     await page.locator('.wiki-detail .wiki-back-button').tap();
     await page.locator('.wiki-entry-card').first().waitFor();
     assert.equal(await page.locator('canvas').count(),0);
     console.log(mode,'standalone wiki detail and return PASS');
     assert.deepEqual(errors,[]);
     await page.close();
   }finally{await server?.close()}
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {preview} from 'vite';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
