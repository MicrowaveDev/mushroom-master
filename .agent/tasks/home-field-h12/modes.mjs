import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {createSession} from '../../../tests/game/e2e-helpers.js';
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
process.on("exit",()=>{ try{process.kill(-dev.pid,"SIGTERM")}catch{} });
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
     const pilot=mode==='closed-pilot', before=process.argv[2]==='before', ordinary=mode==='production';
     await page.route('https://**',r=>r.abort());
     const requests=[];
     page.on('request',r=>requests.push(r.url()));
     await page.goto(before?'/onboarding?field=1':pilot?'/':'/?field=1');
     await page.locator('.auth-actions .secondary').waitFor();
     const shot=async stage=>{
       assert.equal(await page.locator('canvas').count(),0);
       assert(!requests.some(url=>/phaser|mountField/i.test(url)));
       if(ordinary){
         assert.equal(await page.locator('.entry').count(),0);
         if(stage==='auth')assert.deepEqual(await page.locator('.auth-portrait').evaluateAll(images=>images.map(i=>i.dataset.mushroomId)),['thalla','lomie','kirt']);
         return;
       }
       for(const lang of ['ru','en']){
         if(stage==='auth')await page.getByText(lang.toUpperCase(),{exact:true}).click();
         else if(lang!==(await page.locator('html').getAttribute('lang')))continue;
         for(const [width,height] of [[375,667],[390,844],[1440,900]]){
           await page.setViewportSize({width,height});
           await assertImagesLoaded(page);
           await assertNoHorizontalOverflow(page);
           if(!before){
             await page.locator('.entry').waitFor();
             const issues=await page.locator('.entry').evaluate(root=>{
               const controls=[...root.querySelectorAll('button, .auth-portrait, .onboarding-preview-portrait, .forest-portrait, .squad-lead dl, .squad-note, h2')];
               const boxes=controls.map(el=>el.getBoundingClientRect());
               return controls.flatMap((el,i)=>{
                 const b=boxes[i];
                 const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
                 if(b.left<0||b.top<0||b.bottom>innerHeight||b.right>innerWidth||!el.contains(hit)||
                    (el.tagName==='BUTTON'&&(b.width<45.9||b.height<45.9))||
                    boxes.slice(0,i).some(a=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom))
                   return [[el.className,b.toJSON()]];
                 return [];
               });
             });
             assert.deepEqual(issues,[],[stage,width,lang,JSON.stringify(issues)].join(' '));
             if(stage==='pick')assert.equal(await page.locator('.squad-face').count(),6);
           }
           const name=[mode,stage,width,lang].join('-');
           await captureScreenshot(page,'tmp/modes',name+'.png',{fullPage:false,description:'H12 '+name});
         }
       }
     };
     await shot('auth');
     if(before){
       // Base crashes on browser sign-in, use a new local session for the reference.
       const user=await createSession(page.request,{telegramId:port,username:'entry'+port});
       await page.evaluate(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
       await page.goto('/onboarding?field=1');
     }else await page.locator('.auth-actions .secondary').click();
     await page.locator('.onboarding-card').waitFor().catch(async e=>{ console.log(errors,await page.locator("body").innerText());throw e });
     await shot('intro');
     await page.locator('.onboarding-card button').click();
     const classic=before||ordinary;
     await page.locator(classic?'.character-card':'.squad-lead').first().waitFor();
     await shot('pick');
     if(!ordinary){
       await page.evaluate(()=>localStorage.setItem('mushroomPreferredLang','ru'));
       await page.goto(before?'/onboarding?field=1':pilot?'/':'/?field=1');
       await page.locator('.onboarding-card').waitFor();
       await shot('intro');
       await page.locator('.onboarding-card button').click();
       await page.locator(classic?'.character-card':'.squad-lead').first().waitFor();
       await shot('pick');
     }
     if(!classic)assert.equal(await page.getByTestId('squad-skins').count(),0);
     await page.locator(classic?'.character-card':'[data-testid=squad-confirm]').first().click();
     await page.getByTestId('prep-ready').waitFor();
     assert.equal(requests.filter(u=>u.endsWith('/api/game-run/start')).length,1);
     if(!before)assert.equal(await page.locator('.workshop').count(),ordinary?0:1);
     if(pilot){
       // Keep the same browser cache and session. No playground query.
       await page.route('**/api/bootstrap',async route=>{
         const json=await (await route.fetch()).json();
         assert.equal(json.data.activeMushroomId,'thalla');
         json.data.homeField.enabled=false;
         await route.fulfill({json});
       },{times:1});
       let release;
       const gate=new Promise(resolve=>{release=resolve});
       await page.route('**/api/friends',async route=>{await gate;await route.continue()}, {times:1});
       const pending=page.waitForRequest('**/api/friends');
       await page.goto('/characters');
       await pending;
       try{
         await page.locator('.entry.route-loading-screen').waitFor({state:'attached'});
         assert.equal(await page.locator('.entry-pick,.onboarding-card,.character-card,canvas').count(),0);
       }finally{release()}
       await page.locator('.character-grid').waitFor();
       assert.equal(await page.locator('.entry').count(),0);
       assert.equal(requests.filter(u=>u.endsWith('/api/game-run/start')).length,1);
       console.log('closed-pilot /characters disabled, cached returning player, delayed friends PASS');
     }
     console.log(mode,'first run PASS',errors);
     assert.deepEqual(errors,[]);
     await page.close();
   }finally{await server?.close()}
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {preview} from 'vite';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
