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
     page.on('pageerror',e=>{errors.push(e.message);console.log(e.message,e.stack?.slice(0,600))});
     const pilot=mode==='closed-pilot';
     await page.goto('/home');
     const auth=page.locator('.mushroom-auth-screen');
     await auth.waitFor();
     assert.equal(await auth.evaluate(el=>el.style.getPropertyValue('--surface')),pilot?'#fff2d5':'');
     assert.equal(await page.locator('canvas').count(),0);
     const user=await createSession(page.request,{telegramId:port,username:'fighter'+port});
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
       await page.getByTestId('gate-arena').tap();
     }else{
       await api(page.request,user.sessionKey,'/api/game-run/start','POST',{mode:'solo'});
       await page.goto('/prep?field=1');
     }
     await waitForPrepReady(page);
     const classic = async () => {
       await page.locator('.app-header').waitFor();
       assert.equal(await page.locator('.workshop, canvas').count(),0);
     };
     await page.locator('.prep-ready-btn').click();
     await page.locator('.fighter-hp').first().waitFor();
     const call=(url,method='GET')=>api(page.request,user.sessionKey,url,method);
     const run=(await call('/api/bootstrap')).activeGameRun;
     const runURL='/api/game-run/'+run.id;
     const replayURL=page.url().split('?')[0];
     const completeURL=origin+'/run-complete/'+run.id;
     const before=process.argv[2]==='before';
     const shot=async name=>{
       await assertImagesLoaded(page);
       await assertNoHorizontalOverflow(page);
       await captureScreenshot(page,'tmp/modes',name+'.png',{fullPage:false,description:'H11 '+name+' '+(name.includes('round')?'stopped arena, rewards and continuation':'completed run, season rank and actions')});
     };
     for(const stage of ['round','final']){
       if(stage==='final'){
         let data=run;
         for(let i=0;i<9 && data.status==='active';i++)data=await call(runURL+'/ready','POST');
         assert.equal(data.status,'completed');
       }
       const url=stage==='round'?replayURL:completeURL;
       for(const lang of (mode==='production'?['ru']:['ru','en'])){
         await page.evaluate(lang=>localStorage.setItem('mushroomPreferredLang',lang),lang);
         await page.goto(url+(pilot?'':'?field=1'));
         if(stage==='round'){
           await page.locator('.replay-speed-btn').last().click();
           await page.getByTestId('replay-rewards').waitFor({timeout:45000});
         }else await page.getByTestId('run-complete').waitFor();
         if(pilot && lang==='ru'){
           for(let i=0;i<5;i++){
             await shot('motion-'+stage+'-'+i);
             await page.waitForTimeout(110);
           }
         }
         await page.waitForTimeout(1600);
         if(mode==='production'){await classic();continue;}
         for(const [width,height] of [[1440,900],[375,667],[390,844]]){
           await page.setViewportSize({width,height});
           await page.waitForTimeout(180);
           if(pilot)assert.equal(new URL(page.url()).search,'');
           assert.equal(await page.locator('canvas').count(),0);
           await shot([mode,stage,width,lang].join('-'));
           if(!before){
             assert.equal(await page.locator('.app-header:visible,.game-social-action-rail').count(),0);
             const boxes=await page.locator(stage==='round'?'.arena dialog button':'.recap button').evaluateAll(els=>els.map(el=>{
               const {x,y,width,height}=el.getBoundingClientRect();
               return [el.innerText,x,y,width,height,el.contains(document.elementFromPoint(x+width/2,y+height/2))];
             }));
             console.log(mode,stage,lang,width,boxes);
             assert.equal(boxes.length,2);
             assert(boxes.every(([name,x,y,w,h,hit])=>hit&&x>=0&&y>=0&&x+w<=width+1&&y+h<=height+1&&h>=46&&w>=46));
           }
         }
       }
     }
     if(pilot){
       for(const flag of ['forceFallback','unsupported','disabled']){
         const ready=page.waitForResponse("**/api/bootstrap");
         await page.route('**/api/bootstrap',async route=>{
           const response=await route.fetch();
           const json=await response.json();
           if(flag==='forceFallback')json.data.homeField.forceFallback=true;
           if(flag==='unsupported')json.data.activeMushroomId=json.data.activeCharacterId='kirt';
           if(flag==='disabled')json.data.homeField.enabled=false;
           await route.fulfill({response,json});
         },{times:1});
         await page.goto(completeURL);
         await (await ready).finished(); await page.waitForTimeout(400);
         console.log(page.url(),errors,await page.locator("body").innerText().then(s=>s.slice(0,100))); await page.locator('.run-complete-card').first().waitFor(); await classic();
         assert.equal(await page.locator('dialog, canvas').count(),0);
         console.log(mode,flag,'Classic recap PASS');
       }
     }
     assert.deepEqual(errors,[]);
     await page.close();
   }finally{await server?.close()}
 }
}finally{await browser?.close();process.kill(-dev.pid,'SIGTERM')}
import {preview} from 'vite';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
