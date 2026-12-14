import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;

assert(['before','after'].includes(job)&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/'+job+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4834,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900]];
try {
 for(const lang of ['ru','en']){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:348,height:620}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {sessionKey}=await createSession(page.request,{telegramId:23600+Number(lang==='ru'),tutorialEnabled:true});
  const call=(...args)=>api(page.request,sessionKey,...args);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await call('/api/settings','POST',{lang});
  const game=await call('/api/game-run/start','POST',{mode:'solo'});
  await call('/api/dev/game-run/'+game.id+'/force-shop','POST',{artifactIds:['spore_needle','trefoil_sack']});
  await page.addInitScript(([key,locale])=>{
    localStorage.setItem('sessionKey',key);
    localStorage.setItem('mushroomPreferredLang',locale);
  },[sessionKey,lang]);
  await page.goto('/prep',{waitUntil:'networkidle'});
  const tip=page.locator('.workshop .tutorial-popup');
  const id=name=>page.getByTestId(name);
  async function frames(state){
    await tip.waitFor();
    assert.equal(new URL(page.url()).search,'');
    console.log(lang,state,await tip.innerText());
    for(const [width,height] of runs) for(const zoom of [100,125]){
      await page.setViewportSize({width,height});
      await page.evaluate(percent=>{
        document.documentElement.style.fontSize=percent+'%';
        for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
          document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px');
        window.scrollTo(0,0);
      },zoom);
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(size=>parseFloat(getComputedStyle(document.documentElement).fontSize)===size,zoom*0.16);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      if(job==='after') {
        const target=state==='selected'?page.locator('.prep-shop-column'):tip;
        await target.evaluate(el=>el.scrollIntoView({block:'nearest'}));
      }
      const name=[lang,width,height,zoom,state].join('-');
      const boxes=await page.locator('.tutorial-popup-title,.tutorial-popup-body,.tutorial-popup button,.prep-ready-btn,.recipe-trigger,.workshop-placement button').evaluateAll(nodes=>nodes.map(el=>{
        const {x,y,width,height,bottom}=el.getBoundingClientRect();
        return [el.className,x,y,width,height,bottom,el.contains(document.elementFromPoint(x+width/2,y+height/2)),el.scrollWidth-el.clientWidth];
      }));
      console.log(name,JSON.stringify(boxes));
      if(job==='after'){
        for(const [cls,x,y,w,h,b,hit,overflow] of boxes){
          assert(x>=0&&x+w<=width&&overflow<=1,name+cls);
          if(/ready-btn|recipe-trigger/.test(cls)) assert(hit&&h>=44&&b<=height-12,name+cls);
          assert(hit,name+cls);
        }
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      }
      await captureScreenshot(page,folder,name+'.png',{fullPage:false,preserveScroll:true,description:name});
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>document.documentElement.style.fontSize='100%');
  }
  await frames('buy');
  await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first().tap();
  await page.locator('#tutorial-title-place_artifact').waitFor();
  await frames('selected');
  await id('workshop-auto').tap();
  await page.locator('#tutorial-title-automatic_artifacts').waitFor();
  await frames('placed');
  if(job==='after'){
    await page.setViewportSize({width:348,height:620});
    await page.evaluate(()=>{
      document.documentElement.style.fontSize='125%';
      const text=document.querySelector('.tutorial-popup-body');
      text.textContent+=' '+text.textContent.split(' ')[0].repeat(8);
    });
    const settled=async()=>{
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.tutorial-popup-body')).fontSize==='20px');
      await page.evaluate(()=>document.fonts.ready);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    };
    await settled();
    const skip=page.locator('.tutorial-popup-skip');
    await page.locator('.tutorial-popup-primary').focus();
    await page.keyboard.press('Tab');
    const check=async phase=>{
      await settled();
      await expect(skip).toBeFocused();
      const bounds=await skip.evaluate(el=>{
        const {x,y,width,height,bottom}=el.getBoundingClientRect();
        const body=document.querySelector('.tutorial-popup-body');
        return {x,y,width,height,bottom,bar:document.querySelector('.workshop-actions').getBoundingClientRect().top,
          top:document.querySelector('.prep-topbar').getBoundingClientRect().bottom,
          font:getComputedStyle(body).fontSize,hit:el.contains(document.elementFromPoint(x+width/2,y+height/2)),
          overflow:document.documentElement.scrollWidth>innerWidth||body.scrollWidth>body.clientWidth};
      });
      console.log('LONG',lang,phase,JSON.stringify(bounds));
      assert(bounds.hit&&!bounds.overflow&&bounds.font==='20px'&&bounds.x>=0&&bounds.x+bounds.width<=348&&
        bounds.y>=bounds.top&&bounds.bottom<=bounds.bar&&bounds.height>=44);
      return bounds;
    };
    const prior=await check('pre');
    await captureScreenshot(page,folder,lang+'-long.png',{fullPage:false,preserveScroll:true,description:'125% wrap and focused skip'});
    assert.deepEqual(await check('post'),prior);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
