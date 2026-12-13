import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';

const [, ,job,folder]=process.argv;
const after=job==='after';
const problems=[];
assert(process.cwd().includes('/h16.')&&!existsSync('.env'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/read.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try {
 for(const root of after?['web/dist','tmp/closed-pilot/dist']:['tmp/closed-pilot/dist']){
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(backend);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const baseURL='http://127.0.0.1:'+server.address().port;
  try {
   for(const lang of ['ru','en']){
    const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
    page.setDefaultTimeout(8000);
    const errors=[],fonts=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.resourceType()==='font')fonts.push(r.url())});
    const {sessionKey}=await createSession(page.request,{telegramId:lang==='ru'?6611:6612,name:'Fern'});
    await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
    await page.addInitScript(({sessionKey,lang})=>{
      localStorage.setItem('sessionKey',sessionKey);
      localStorage.setItem('mushroomPreferredLang',lang);
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}});
      window.Telegram={WebApp:{openTelegramLink:url=>window.shared=url,BackButton:{show(){},hide(){},onClick(fn){window.back=fn},offClick(){window.back=null}}}};
    },{sessionKey,lang});
    try {
      if(root==='web/dist'){
        await page.goto('/home?field=1');
        await page.getByTestId('home-screen').waitFor();
        await standalone(page);
        assert(!fonts.some(url=>/nunito|alegreya/i.test(url)));
        console.log(lang,'ordinary Classic and link PASS');
        continue;
      }
      await friends(page,lang,sessionKey,baseURL);
      console.log(lang,fonts);
      assert(fonts.every(url=>url.startsWith(baseURL)));


      await standalone(page);
      if(after)for(const flag of ['forceFallback','unsupported','disabled']){
        await page.route('**/api/bootstrap',async route=>{
          const response=await route.fetch(), json=await response.json();
          if(flag==='forceFallback')json.data.homeField.forceFallback=true;
          if(flag==='unsupported')json.data.activeMushroomId=json.data.activeCharacterId='kirt';
          if(flag==='disabled')json.data.homeField.enabled=false;
          await route.fulfill({response,json});
        },{times:1});
        await page.goto('/home');
        await page.getByTestId('home-screen').waitFor();
        await page.waitForLoadState('networkidle');
        assert.equal(await page.locator('dialog,canvas,.grove').count(),0);
        console.log(lang,flag,'Classic PASS');
      }
    } finally {await page.close();assert.deepEqual(errors,[])}
   }
  } finally {server.close()}
 }
} finally {await browser.close()}
assert.deepEqual(problems,[]);
async function standalone(page){
 await page.goto('/friends');
 await page.locator('.friends-add-input:visible').first().waitFor();
 assert.equal(await page.locator('dialog,canvas,.grove').count(),0);
}
async function glyphs(page,selector,family,weight){
 const cdp=await page.context().newCDPSession(page);
 try{
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const {root}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
  const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  const details=await page.locator(selector).first().evaluate(el=>[el.innerText.slice(0,32),getComputedStyle(el).fontWeight]);
  console.log(selector,details,JSON.stringify(fonts));
  assert.equal(details[1],weight);
  assert(fonts.length && fonts.every(f=>f.isCustomFont && f.glyphCount && f.familyName.includes(family)));
 }finally{await cdp.detach()}
}

async function friends(page,lang,key,origin){
 const ru=lang==='ru';
 const peer=await createSession(page.request,{telegramId:ru?6621:6622,name:'Moss'});
 const call=(k,...args)=>api(page.request,k,...args);
 const me=(await call(key,'/api/bootstrap')).player;
 await call(peer.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await call(peer.sessionKey,'/api/friends/add-by-code','POST',{friendCode:me.friendCode});
 const inbox='/api/friends/challenges';
 await call(peer.sessionKey,inbox,'POST',{friendPlayerId:me.id});
 const long=(ru?'Грибница':'Mycelium').repeat(6);
 let stress=false;
 await page.route('**/api/friends**',async route=>{
   if(!stress || route.request().method()!=='GET')return route.continue();
   const response=await route.fetch(), json=await response.json();
   for(const row of json.data.invitations || (Array.isArray(json.data)?json.data:[]))row.name=long;
   await route.fulfill({response,json});
 });
 const dialog=page.getByRole('dialog'),input=page.locator('.friends-add-input'),copy=page.locator('.friends-code-pill');
 const open=async()=>{
   await page.goto('/home');
   await page.locator('[data-testid=home-field-stage][aria-busy=false]').waitFor();
   await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-content-safe-area-inset-right:4px}'});
   await page.getByTestId('field-menu').tap();
   await page.getByTestId('field-friends').tap();
   await page.locator('[data-accept]').waitFor();
   await page.locator('.friend-roster-entry').waitFor();
 };
 for(const label of ['pending','stress']){
   stress=label==='stress';
   await open();
   if(stress){
     await expect(page.locator('.grove-invite')).toContainText(long);
     await expect(page.locator('.friend-roster-entry')).toContainText(long);
     await page.addStyleTag({content:'html{font-size:125% !important}'});
     await input.fill('123456');
   }
   for(const [width,height] of [[375,667],[348,620],[390,844],[1440,900]]){
     await page.setViewportSize({width,height});
     await dialog.locator('.field-panel[data-page=friends]').evaluate(el=>el.scrollTop=0);
     await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame)});
     assert.equal(page.url(),origin+'/home');
     await expect(dialog).toHaveCount(1);
     await assertImagesLoaded(page);
     await assertNoHorizontalOverflow(page);
     const shot=suffix=>captureScreenshot(page,folder,width+'-'+lang+'-'+label+suffix+'.png',{fullPage:false,description:job+' incoming challenge '+label+' '+suffix});
     if(after)await expect(page.locator('[data-accept]')).toBeInViewport({ratio:1});
     await shot('');
     const m=await dialog.evaluate(layout);
     console.log(width,lang,label,JSON.stringify(m));
     if(after){
       problems.push(...m.issues);
       await expect(copy).toHaveAccessibleName(new RegExp(me.friendCode));
       await expect(input).toHaveAccessibleName(ru?'Код друга':'Friend code');
       await expect(page.locator('.friends-code-label')).toBeVisible();
       await expect(page.locator('.grove-own')).toHaveText(ru?'Мой код':'My code');
       if(width===375){
         await glyphs(page,'[data-accept]','Nunito','700');
         await glyphs(page,'.grove-invite strong','Alegreya','700');
         await glyphs(page,'.grove-invite > span','Nunito','500');
       }
     }
     await dialog.locator('.field-panel[data-page=friends]').evaluate(el=>el.scrollTop=el.scrollHeight);
     await shot('-codes');
   }
 }
 if(after){
   await copy.tap();
   await expect(copy).toHaveClass(/copied/);
   assert.equal(await page.evaluate(()=>window.copied),me.friendCode);
   await page.locator('.friends-icon-btn').tap();
   const link=new URL(await page.evaluate(()=>window.shared));
   assert(link.searchParams.get('text').includes(me.friendCode));
   assert(link.searchParams.get('url').includes(me.friendCode));
   await input.fill('000');
   await page.locator('.friends-add-submit').tap();
   await expect(dialog.getByRole('alert')).toContainText(ru?'Проверьте код':'Check the code');
   await expect(input).toHaveValue('000');
   await expect(page.locator('.friend-roster-entry')).toHaveCount(1);
   await expect(page.locator('[role=alert]')).toHaveCount(1);
   await expect(dialog.getByRole('alert')).toBeInViewport({ratio:1});
   await captureScreenshot(page,folder,lang+'-invalid.png',{fullPage:false,description:'Invalid code retained for correction'});
   await page.setViewportSize({width:348,height:620});
   await input.fill('001');
   await expect(dialog.getByRole('alert')).toHaveCount(0);
   await page.locator('.friends-add-submit').tap();
   await expect(dialog.getByRole('alert')).toBeInViewport({ratio:1});
   await expect(input).toBeInViewport({ratio:1});
   await captureScreenshot(page,folder,lang+'-invalid-mobile.png',{fullPage:false,description:'Retry preserves invalid input at 348px'});
   await page.evaluate(()=>window.back());
   await expect(page.getByTestId('field-friends')).toBeFocused();
   console.log(lang,'mock copy, share, invalid and Telegram Back PASS');
 }
}
function layout(el){
 const one=s=>el.querySelector(s),box=s=>one(s).getBoundingClientRect();
 const panel=one('.field-panel[data-page=friends]'),issues=[];
 const controls=[...el.querySelectorAll('header button,.grove button,.grove input')];
 const rs=controls.map(c=>c.getBoundingClientRect());
 const dialog=el.getBoundingClientRect();
 if(dialog.top<34||innerHeight-dialog.bottom<14||dialog.left<14||innerWidth-dialog.right<14)issues.push('insets');
 if(panel.scrollWidth>panel.clientWidth+1)issues.push('scroll');
 for(const tab of el.querySelectorAll('[data-tab]')){
   const range=document.createRange();
   range.selectNodeContents(tab.lastChild);
   if(range.getClientRects().length!==1)issues.push('tab wraps '+tab.innerText);
 }
 if(getComputedStyle(one('input.friends-add-input'),'::placeholder').color!=='rgba(0, 0, 0, 0)')issues.push('duplicate placeholder');
 const colors=['[data-accept]','.friends-add-submit'].map(s=>getComputedStyle(one(s)).background);
 if(colors[0]===colors[1])issues.push('priority');
 if(!one('.grove-invite > span')||box('.grove-invite > span').bottom>box('.grove-invite strong').top)issues.push('label');
 for(const c of [...controls,...el.querySelectorAll('strong,span,.friends-code-label,h2,h3')]){
   if(c.clientWidth && (c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1))issues.push([c.tagName,c.className,c.innerText,c.clientHeight,c.scrollHeight,c.clientWidth,c.scrollWidth].join(' ')+' clipped');
 }
 controls.forEach((c,i)=>{
   const r=rs[i];
   if(r.width<46||r.height<46||rs.slice(i+1).some(b=>r.right>b.left&&b.right>r.left&&r.bottom>b.top&&b.bottom>r.top))issues.push('target '+c.className);
   c.scrollIntoView({block:'nearest'});
   const b=c.getBoundingClientRect();
   if(b.top<dialog.top||b.bottom>dialog.bottom+1||!c.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push('reach '+c.className);
 });
 const digits=['.friends-code-value','.friends-add-input'].map(selector=>{
   const c=one(selector),style=getComputedStyle(c),probe=document.createElement('span');
   probe.style.cssText='position:fixed;visibility:hidden;white-space:pre';
   for(const prop of ['fontFamily','fontSize','fontWeight','letterSpacing','fontVariantNumeric'])probe.style[prop]=style[prop];
   document.body.append(probe);
   const measure=t=>{probe.textContent=t;return probe.getBoundingClientRect().width};
   const widths=Array.from('0123456789',measure);
   const room=c.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
   const needed=measure(c.value||c.placeholder||c.innerText);
   probe.remove();
   if(new Set(widths).size!==1||needed>room)issues.push('digits '+selector);
   return {widths,room,needed};
 });
 return {issues,digits,colors,scroll:panel.scrollHeight-panel.clientHeight};
}
