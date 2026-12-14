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
const server=app.listen(4823,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900]];
try {
 for(const lang of ['ru','en']){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:348,height:620}});
  page.setDefaultTimeout(9000);
  // Isolate slow screenshot encoding from the interaction timeout.
  const saveFrame=async (name,options)=>{
    page.setDefaultTimeout(60000);
    try { await captureScreenshot(page,folder,name,options); }
    finally { page.setDefaultTimeout(9000); }
  };
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {sessionKey}=await createSession(page.request,{tutorialEnabled:false});
  await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(({sessionKey,lang})=>{
    window.Telegram={WebApp:{BackButton:{
      onClick(fn){window.back=fn}, offClick(){window.back=null}, show(){}, hide(){}
    }}};
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
  },{sessionKey,lang});
  await page.goto('/home');
  const id=s=>page.getByTestId(s);
  const origin=id('field-squad'), skins=id('squad-skins');
  await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false',{timeout:18000});
  const writes=[];
  page.on('request',r=>{if(r.method()!=='GET' && /active-character|portrait|purchase|game-run/.test(r.url())) writes.push(new URL(r.url()).pathname)});
  for(const [width,height] of runs) for(const large of [false,true]){
    await page.setViewportSize({width,height});
    await page.evaluate(large=>{
      document.documentElement.style.fontSize=large?'125%':'100%';
      for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
        document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px');
    },large);
    const key=width+'x'+height+'-'+lang+(large?'-large':'');
    const snap=async state=>{
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
      });
      if(job==='after'){
        if(state!=='skins'){
          await expect(id('squad-'+(state==='current'?'thalla':'dalamar'))).toHaveAttribute('aria-pressed','true');
        }
        // Allow Chromium to composite the new portrait and selection ring together.
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      }
      const m=await page.locator('dialog[open]').evaluate(d=>{
        const p=d.querySelector('.field-panel:not([style*="display: none"])');
        const buttons=[...d.querySelectorAll('button')].filter(b=>b.offsetWidth);
        const boxes=buttons.map(b=>b.getBoundingClientRect());
        const axis=[...p.querySelectorAll('h3,dt')].map(e=>e.getBoundingClientRect().left);
        const right=[...p.querySelectorAll('dd')].map(e=>e.getBoundingClientRect().right);
        const rect=p.querySelector('.squad-face[aria-pressed=true]')?.getBoundingClientRect();
        return {axis,right,ring:rect&&[rect.x,rect.y,rect.width,rect.height],scroll:p.scrollHeight-p.clientHeight,overflow:p.scrollWidth-p.clientWidth,
          opaque:[...p.querySelectorAll('.forest-portrait,.squad-face,.squad-skins img')].every(el=>getComputedStyle(el).backgroundColor==='rgb(250, 244, 223)'),
          clipped:[...p.querySelectorAll('h3,dt,dd,small,button,p')].filter(el=>el.scrollWidth>el.clientWidth+1&&el.clientWidth&&!el.matches('.squad-face')).map(el=>el.innerText),
          misses:boxes.flatMap((r,i)=>r.width>=44&&r.height>=44&&r.top>=34&&r.bottom<=innerHeight-22&&
            buttons[i].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
            boxes.every((s,j)=>i===j||r.left>=s.right||r.right<=s.left||r.top>=s.bottom||r.bottom<=s.top)?[]:[buttons[i].dataset.testid||'close'])};
      });
      console.log(key,state,JSON.stringify(m));
      assert.equal(new URL(page.url()).search,'');
      await saveFrame(key+'-'+state+'.png',{fullPage:false,description:job+' Squad '+state+' '+key});
      if(job==='after'){
        assert(m.opaque&&m.overflow===0&&!m.clipped.length);
        assert(new Set(m.axis).size<=1&&new Set(m.right).size<=1);
        if(state!=='long') assert.deepEqual(m.misses,[]);
      }
      return m;
    };
    if(width<720) await origin.tap(); else await origin.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(id('squad-thalla')).toHaveAttribute('aria-current','true');
    await snap('current');
    await id('squad-dalamar').tap();
    await snap('preview');
    await skins.press('Enter');
    await expect(page.locator('[data-page=skins]')).toBeVisible();
    await expect(id('skin-equip')).toBeDisabled();
    await snap('skins');
    await page.evaluate(()=>window.back());
    await expect(skins).toBeFocused();
    await expect(id('squad-dalamar')).toHaveAttribute('aria-pressed','true');
    if(large){
      await page.locator('.squad-lead h3').evaluate(el=>el.textContent+=' · '+el.textContent.repeat(4));
      const long=await snap('long');
      await id('squad-confirm').focus();
      await expect(id('squad-confirm')).toBeInViewport({ratio:1});
      if(job==='after'&&long.scroll>0){
        await expect(skins).toBeInViewport({ratio:1});
        await snap('scrolled');
      }
    }
    await page.keyboard.press('Escape');
    await expect(origin).toBeFocused();
    await expect(page.locator('canvas')).toHaveCount(1);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log(lang,'PASS no writes, one canvas');
  await page.close();
 }
} finally {server.close();await browser.close()}
