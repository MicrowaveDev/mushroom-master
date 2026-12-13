import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;
const after=job==='after';
assert(process.cwd().includes('/c2hud.')&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/read.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,900],[1440,900]];
try {
 for(const lang of ['ru','en']){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:348,height:620}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {sessionKey}=await createSession(page.request,{});
  await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(({sessionKey,lang})=>{
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
  },{sessionKey,lang});
  await page.goto('/home');
  const toggle=page.getByTestId('field-menu'), stage=page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy','false',{timeout:18000});
  const position=()=>stage.evaluate(el=>{ const c=el.querySelector("canvas"); window.hudCanvas??=c; return [c===window.hudCanvas,c.width,c.height]; });
  for(const [width,height] of runs) for(const large of [false,true]){
    await page.setViewportSize({width,height});
    await page.evaluate(large=>{
      document.documentElement.style.fontSize=large?'125%':'100%';
      for(const [side,n] of Object.entries({top:16,bottom:10,left:4,right:4}))
        document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,(large?n:0)+'px');
      for(const el of document.querySelectorAll('.field-hero strong,.field-values b')){
        el.dataset.original??=el.textContent;
        el.textContent=large?(el.tagName==='B'?'12 345':'Мухомория'):el.dataset.original;
      }
    },large);
    const id=width+'-'+lang+(large?'-large':'');
    await page.waitForTimeout(200);
    await page.evaluate(()=>document.fonts.ready);
    const snap=async state=>{
      await page.evaluate(()=>document.fonts.ready);
      await captureScreenshot(page,folder,id+'-'+state+'.png',{fullPage:false,description:job+' HUD '+id+' '+state});
      const report=await page.evaluate(open=>{
        const $=s=>document.querySelector(s);
        const bounds=el=>el.getBoundingClientRect();
        const row=selector=>[...document.querySelectorAll(selector)].map(bounds);
        const info=row('.field-info>button'), targets=row('.field-links button');
        const overflow=[...document.querySelectorAll(open?'.field-index button,.field-index nav,.field-tools,.field-panel':'.field-info button,.field-info strong,.field-info b,.field-info small,.field-info .field-values div,.field-main,.field-hint')]
          .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.textContent,el.scrollWidth,el.clientWidth]);
        const close=open?bounds($('.field-index>header button')):null;
        const sel=open?'.field-index>header button,.field-links button,.field-tools button':'.field-info>button,.field-main';
        const blocked=[...document.querySelectorAll(sel)].filter(el=>{
          const b=bounds(el), hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
          return !el.contains(hit) || b.width<44 || b.height<44;
        }).map(el=>el.textContent);
        const [a,b,c,d]=info;
        for(const el of document.querySelectorAll('.field-hero small,.field-values div span:not(.field-sr)')){
          if(el.clientWidth>1 && el.getBoundingClientRect().height>parseFloat(getComputedStyle(el).lineHeight)+1) overflow.push(el.textContent);
        }
        const amounts=row('.field-info .field-values b');
        const inset=Math.min(...amounts.map(x=>b.right-x.right));
        const wrapped=amounts.some(x=>x.height>parseFloat(getComputedStyle($('.field-info .field-values b')).lineHeight)+1);
        return {inset,wrapped,overflow,blocked,opacity:getComputedStyle($('.field-hud')).opacity,
          cols:targets.filter(x=>x.y===targets[0].y).length,
          close:close?.width,gaps:[b.left-a.right,c.left-b.right,d.left-c.right],
          canvas:document.querySelectorAll('canvas').length,
          headerBottom:Math.max(...info.map(x=>x.bottom)),gateTop:Math.min(...row('.field-gate').map(x=>x.top))};
      },state==='open');
      console.log(id,state,JSON.stringify(report));
      if(!after)return;
      await assertNoHorizontalOverflow(page);
      assert.equal(report.canvas,1);
      assert.deepEqual(report.overflow,[]);
      assert.deepEqual(report.blocked,[]);
      if(state==='open'){
        assert.equal(report.opacity,'0');
        assert(report.close>=44);
        if(!large)assert.equal(report.cols,3);
      }else{
        assert(report.gaps.every(n=>n>=0));
        if(width<=390)assert(report.gaps[0]===0 && report.gaps[1]>=5 && report.gaps[1]===report.gaps[2]);
        if(width<=390){
          assert(report.inset>=16);
          assert.equal(report.wrapped,false);
        }
        assert(report.headerBottom<report.gateTop);
      }
    };
    await snap('closed');
    const foot=await position();
    await toggle.tap();
    await page.waitForTimeout(140);
    await snap('open');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
    assert.deepEqual(await position(),foot);
    const bell=page.getByTestId('field-notifications'), shop=page.getByTestId('field-shop');
    const capture=async name=>{
      await page.waitForTimeout(150);
      await page.evaluate(()=>document.fonts.ready);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page,folder,id+'-'+name+'.png',{fullPage:false,description:id+' '+name});
    };
    await expect(page.locator('.field-links button').nth(3)).toHaveAttribute('data-testid','field-shop');
    await shop.tap();
    await expect(page.locator('.field-frames figure')).toHaveCount(3);
    await page.locator('.field-frames img').evaluateAll(images=>Promise.all(images.map(el=>el.decode())));
    await expect(page.locator('[data-page=shop]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await capture('shop');
    await page.keyboard.press('Escape');
    await expect(shop).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await bell.tap();
    await expect(page.locator('[data-page=notifications]')).toBeVisible();
    await capture('bell');
    await page.keyboard.press('Escape');
    await expect(bell).toBeFocused();
    await page.waitForTimeout(80);
    assert.deepEqual(await position(),foot);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();server.close();}
