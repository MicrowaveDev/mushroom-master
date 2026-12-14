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
const server=app.listen(4825,'127.0.0.1');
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
  const long=(lang==='ru'?'Подберёзовик':'BirchBolete').repeat(5);
  await page.route('**/api/leaderboard',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.data=Array.from({length:12},(_,i)=>({id:9000+i,name:i===1?long:'Cedar '+i,rank:i+1,rating:12345-i}));
    await route.fulfill({response,json});
  });
  await page.goto('/home');
  const id=s=>page.getByTestId('field-'+s);
  const close=page.locator('dialog > header button');
  const tab=s=>page.locator('[data-tab='+s+']');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false',{timeout:18000});
  for(const [width,height] of runs) for(const large of [false,true]){
    await page.setViewportSize({width,height});
    await page.evaluate(large=>{
      document.documentElement.style.fontSize=large?'125%':'100%';
      for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
        document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px');
    },large);
    const key=width+'x'+height+'-'+lang+(large?'-large':'');
    const snap=async state=>{
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        await Promise.all(document.querySelector('dialog').getAnimations().map(a=>a.finished));
      });
      const m=await page.locator('dialog[open]').evaluate(d=>{
        const p=d.querySelector('.grove').parentElement;
        const buttons=[...d.querySelectorAll('header button,.grove :is(button,input,select)')];
        const boxes=buttons.map(b=>b.getBoundingClientRect());
        const axis=[...p.querySelectorAll('.setting-label,.leaderboard-row span:first-of-type')].map(e=>e.getBoundingClientRect().left);
        const right=[...p.querySelectorAll('.setting-control,.setting-toggle,.leaderboard-row span:last-child')].map(e=>e.getBoundingClientRect().right);
        const r=d.getBoundingClientRect();
        const clipped=[...p.querySelectorAll('strong,span,p,h3,button,small,.leaderboard-row,.setting-label')].filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)).map(el=>el.className||el.tagName);
        const issues=[];
        for(const [i,b] of buttons.entries()){
          b.scrollIntoView({block:'nearest',behavior:'instant'});
          const a=b.getBoundingClientRect();
          if(a.width<46||a.height<46||!b.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))||
            boxes.some((s,j)=>i!==j&&boxes[i].left<s.right&&boxes[i].right>s.left&&boxes[i].top<s.bottom&&boxes[i].bottom>s.top)) issues.push(b.className||b.tagName);
        }
        p.scrollTop=0;
        return {axis,right,clipped,issues,overflow:p.scrollWidth-p.clientWidth,edges:[r.top,innerHeight-r.bottom,r.left,innerWidth-r.right],close:boxes[0].width};
      });
      console.log(key,state,JSON.stringify(m));
      assert.equal(new URL(page.url()).search,'');
      await saveFrame(key+'-'+state+'.png',{fullPage:false,description:job+' Community '+state+' '+key});
      if(job==='after'){
        assert(m.overflow===0&&!m.clipped.length&&!m.issues.length&&m.close>=46);
        assert(new Set(m.axis).size<=1&&new Set(m.right).size<=1);
        assert(m.edges.every((x,i)=>x>=[34,22,14,14][i]));
      }
    };
    await id('menu').tap();
    await id('friends').tap();
    await expect(close).toBeFocused();
    await expect(page.locator('.home-friends-empty')).toBeVisible();
    await snap('friends');
    await tab('leaderboard').tap();
    await expect(page.locator('.leaderboard-row').nth(1)).toContainText(long);
    await snap('rank');
    await tab('notifications').tap();
    await expect(page.locator('.home-empty-hint')).toBeVisible();
    await snap('notifications');
    await page.evaluate(()=>window.back());
    await expect(id('friends')).toBeFocused();
    await id('settings').tap();
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.setting-select').first()).toBeFocused();
    await snap('settings');
    await page.goBack();
    await expect(id('settings')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(id('menu')).toBeFocused();
    await id('notifications').tap();
    await expect(close).toBeFocused();
    await expect(page.locator('.home-empty-hint')).toBeVisible();
    await snap('bell');
    await close.tap();
    await expect(id('notifications')).toBeFocused();
    await expect(page.locator('.field-dock')).toBeVisible();
    if(width===348&&!large) await saveFrame(key+'-dock.png',{fullPage:false,description:job+' panel B'});
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally {server.close();await browser.close()}
