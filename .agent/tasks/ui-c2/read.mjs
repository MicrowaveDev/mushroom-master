import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;

assert(['after','probe','empty'].includes(job)&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/'+job+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4822,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,900],[1440,900]];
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
  if(job==='empty')await page.route('**/api/bootstrap',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.data.activeCharacterId=json.data.activeMushroomId=null;
    await route.fulfill({response,json});
  });
  await page.goto('/home');
  assert.equal(new URL(page.url()).search,'');
  const writes=[];
  page.on('request',r=>{if(r.method()!=='GET' && new URL(r.url()).pathname.startsWith('/api/')) writes.push(new URL(r.url()).pathname)});
  const toggle=page.getByTestId('field-menu'), stage=page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy','false',{timeout:18000});
  if(job==='empty'){
    await expect(page.getByTestId('field-hint')).toHaveCount(0);
    await expect(page.getByTestId('field-ring')).toHaveCount(0);
    await saveFrame(lang+'-empty.png',{fullPage:false,description:'No active hero, pilot /home'});
    const action=page.getByTestId('field-action');
    await expect(action).toBeInViewport({ratio:1});
    await expect(action).toHaveAccessibleName(lang==='ru'?'Выбери гриб':'Choose a mushroom');
    await action.press('Enter');
    await expect(page.locator('.home-mushroom-row').first()).toBeFocused();
    assert(!writes.some(path=>path.includes('game-run/start')));
    console.log(lang,'picker PASS');
    await page.close();
    continue;
  }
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
    if(job==='probe'){
      const bell=page.getByTestId('field-notifications');
      await bell.tap();
      await expect(page.locator('[data-page=notifications]')).toBeVisible();
      await page.evaluate(()=>document.fonts.ready);
      const button=page.locator('dialog[open]>header button');
      const geometry=await button.evaluate(el=>{
        const box=el.getBoundingClientRect(), dialog=el.closest('dialog').getBoundingClientRect();
        return {right:box.right,edge:dialog.right,clearance:dialog.right-box.right,width:box.width,
          hits:Array.from({length:Math.round(box.width)},(_,i)=>el.contains(document.elementFromPoint(box.left+i+.5,box.top+box.height/2))).filter(Boolean).length};
      });
      console.log(id,'bell',JSON.stringify(geometry));
      assert.equal(geometry.width,46);
      assert.equal(geometry.hits,46);
      assert(geometry.clearance>=0);
      await button.tap();
      await expect(bell).toBeFocused();
      continue;
    }
    const snap=async state=>{
      await page.evaluate(()=>document.fonts.ready);
      await saveFrame(id+'-'+state+'.png',{fullPage:false,description:job+' HUD '+id+' '+state});
      const report=await page.evaluate(open=>{
        const $=s=>document.querySelector(s);
        const bounds=el=>el.getBoundingClientRect();
        const row=selector=>[...document.querySelectorAll(selector)].map(bounds);
        const info=row('.field-dock .field-info>button'), targets=row('.field-links button');
        const overflow=[...document.querySelectorAll(open?'.field-index button,.field-index nav,.field-tools,.field-panel':'.field-info button,.field-info strong,.field-info b,.field-info small,.field-info .field-values div,.field-main,.field-hint')]
          .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.textContent,el.scrollWidth,el.clientWidth]);
        const close=open?bounds($('.field-index>header button')):null;
        const sel=open?'.field-index>header button,.field-links button,.field-tools button':'.field-utilities button,.field-dock .field-info>button,.field-dock .field-main';
        const blocked=[...document.querySelectorAll(sel)].filter(el=>{
          const b=bounds(el), hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
          return !el.contains(hit) || b.width<44 || b.height<44;
        }).map(el=>el.textContent);
        const [a,b]=info,[c,d]=row('.field-utilities button');
        const dock=bounds($('.field-dock')),main=bounds($('.field-main'));
        for(const el of document.querySelectorAll('.field-hero small,.field-values div span:not(.field-sr)')){
          if(el.clientWidth>1 && el.getBoundingClientRect().height>parseFloat(getComputedStyle(el).lineHeight)+1) overflow.push(el.textContent);
        }
        const amounts=row('.field-info .field-values b');
        const inset=Math.min(...amounts.map(x=>dock.right-x.right));
        const wrapped=amounts.some(x=>x.height>parseFloat(getComputedStyle($('.field-info .field-values b')).lineHeight)+1);
        const centers=items=>items.map(x=>x.x+x.width/2);
        const detail=open?{
          tools:centers(row('.field-tools>*')),links:centers(targets),icons:row('.field-links img').map(x=>[x.y,x.width]),
          backdrop:getComputedStyle($('.field-index'),'::backdrop').backdropFilter,
          branch:getComputedStyle($('.field-index h2'),'::after').content,
          color:getComputedStyle($('.field-links button')).color,
          touchFocus:!!document.querySelector('.field-index :focus-visible')
        }:{
          axis:row('.field-hero strong,.field-hero small').map(x=>x.left),
          labels:[...document.querySelectorAll('.field-values div span')].map(el=>el.textContent),
          ring:bounds($('.field-ring')).bottom, hintBottom:bounds($('.field-hint')).bottom,dockTop:dock.top,
          name:$('.field-hero strong').textContent,balances:[...document.querySelectorAll('.field-info b')].map(el=>el.textContent),
          gates:row('.field-gate').map(x=>[x.left,x.top,x.right,x.bottom]),
          hint:$('.field-hint')?.textContent
        };
        return {...detail,inset,wrapped,overflow,blocked,opacity:getComputedStyle($('.field-hud')).opacity,
          cols:targets.filter(x=>x.y===targets[0].y).length,
          close:close?.width,gaps:[b.left-a.right,main.top-Math.max(a.bottom,b.bottom),d.left-c.right],
          canvas:document.querySelectorAll('canvas').length,
          headerBottom:Math.max(c.bottom,d.bottom),gateTop:Math.min(...row('.field-gate').map(x=>x.top))};
      },state==='open');
      console.log(id,state,JSON.stringify(report));

      await assertNoHorizontalOverflow(page);
      assert.equal(report.canvas,1);
      assert.deepEqual(report.overflow,[]);
      assert.deepEqual(report.blocked,[]);
      if(state==='open'){
        assert.equal(report.opacity,'0');
        if(width===348&&!large)assert.equal(report.touchFocus,false);
        assert.equal(report.backdrop,'blur(3px)');
        assert.equal(report.branch,'none');
        assert.equal(report.icons.length,6);
        assert(report.icons.every(([y,w],i)=>w===44 && y===report.icons[i-i%report.cols][0]));
        if(report.cols===3)assert(report.tools.every((v,i)=>Math.abs(report.links[i]-v)<4));
        assert(report.close>=44);
        if(!large)assert.equal(report.cols,3);
      }else{
        assert(report.gaps.every(n=>n>=0));
        assert(report.gaps[1]>=4 && report.gaps[2]>=5);
        if(width<=390){
          assert(report.inset>=16);
          assert.equal(report.wrapped,false);
        }
        assert(report.headerBottom<report.gateTop);
        assert(report.hint && report.gates.length===2);
        assert(Math.abs(report.axis[0]-report.axis[1])<1);
        assert(report.labels.length===2 && report.labels.every(Boolean));
        assert(report.ring<report.dockTop && report.hintBottom<=report.dockTop);
        assert(report.gates.every(g=>g[3]<report.dockTop));
        assert.deepEqual(report.balances,Array(2).fill(large?'12 345':'0'));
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
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await expect(page.locator('canvas')).toHaveCount(1);
      await page.waitForTimeout(150);
      await page.evaluate(()=>document.fonts.ready);
      await assertNoHorizontalOverflow(page);
      await saveFrame(id+'-'+name+'.png',{fullPage:false,description:id+' '+name});
    };
    await expect(page.locator('.field-links button').nth(3)).toHaveAttribute('data-testid','field-shop');
    await expect(shop).toHaveAccessibleName(lang==='ru'?'Магазин':'Shop');
    await expect(bell).toHaveAccessibleName(lang==='ru'?'Уведомления':'Notifications');
    const checkFocus=async button=>{
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS('outline-color','rgb(255, 241, 166)');
      await expect(button).toHaveCSS('outline-width','3px');
      await expect(button).toHaveCSS('outline-offset','-3px');
    };
    const origin=await toggle.boundingBox();
    const baseline=writes.length;
    await shop.tap();
    await expect(page.locator('.field-frames figure')).toHaveCount(3);
    await page.locator('.field-frames img').evaluateAll(images=>Promise.all(images.map(el=>el.decode())));
    await expect(page.locator('[data-page=shop]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await capture('shop');
    await page.keyboard.press('Escape');
    await expect(shop).toBeFocused();
    assert.equal(writes.length,baseline);
    const journal=page.getByTestId('field-profile');
    await journal.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('dialog .profile-header')).toBeVisible();
    await capture('journal');
    await page.evaluate(()=>window.back());
    await expect(journal).toBeFocused();
    await page.keyboard.press('Escape');
    await checkFocus(toggle);
    await bell.tap();
    await expect(page.locator('[data-page=notifications]')).toBeVisible();
    await capture('bell');
    const hits=await page.locator('dialog[open]>header button').evaluate(el=>{
      const box=el.getBoundingClientRect();
      return [box.width,box.height,Array.from({length:Math.round(box.width)},(_,i)=>el.contains(document.elementFromPoint(box.left+i+.5,box.top+box.height/2))).filter(Boolean).length];
    });
    assert.deepEqual(hits,[46,46,46]);
    console.log(id,'bell width height hits',hits);
    await page.keyboard.press('Escape');
    await checkFocus(bell);
    assert.deepEqual(await toggle.boundingBox(),origin);
    console.log(id,'return PASS',writes);
    await page.waitForTimeout(80);
    assert.deepEqual(await position(),foot);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();server.close();}
