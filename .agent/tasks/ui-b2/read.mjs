import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import { once } from 'node:events';
import express from 'express';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createSession, api } from '../../../tests/game/e2e-helpers.js';

const job = process.argv[2];
assert(['before','after','classic'].includes(job) && !existsSync('.env'));
const folder = '.agent/tasks/ui-b2/raw/' + job;
assert(!existsSync(folder));
Object.assign(process.env, { NODE_ENV:'development', HOME_FIELD_ENABLED:'true', HOME_FIELD_RENDERER:'phaser',
  HOME_FIELD_FORCE_FALLBACK:'false', DATABASE_URL:'', SQLITE_STORAGE:process.cwd()+'/tmp/'+job+'-'+Date.now()+'.sqlite' });
const { createApp } = await import('../../../app/server/create-app.js');
const backend = await createApp();
const browser = await chromium.launch({ executablePath:puppeteer.executablePath() });
try {
  for (const root of job !== 'classic' ? ['tmp/closed-pilot/dist'] : ['web/dist','tmp/closed-pilot/dist']) {
    const app = express();
    app.use(express.static(root));
    app.get(/^\/(?!api\/)[^.]*$/, (_,res) => res.sendFile('index.html',{root}));
    app.use(backend);
    const server = app.listen(4832,'127.0.0.1');
    await once(server,'listening');
    try {
      for (const lang of ['ru','en']) {
        const page = await browser.newPage({ baseURL:'http://127.0.0.1:4832', hasTouch:true, reducedMotion:'reduce' });
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const { sessionKey } = await createSession(page.request,{telegramId:18180+Number(lang==='ru'),tutorialEnabled:false});
        await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
        if (job === 'classic') {
          mkdirSync(folder,{recursive:true});
          await page.addInitScript(({key,lang})=>{
            localStorage.setItem('sessionKey',key);
            localStorage.setItem('mushroomPreferredLang',lang);
          },{key:sessionKey,lang});
          for (const flag of root === 'web/dist' ? ['ordinary'] : ['forceFallback','unsupported','disabled']) {
            await page.route('**/api/bootstrap',async route => {
              const response = await route.fetch(), json = await response.json();
              if (flag === 'forceFallback') json.data.homeField.forceFallback=true;
              if (flag === 'unsupported') json.data.activeMushroomId=json.data.activeCharacterId='kirt';
              if (flag === 'disabled') json.data.homeField.enabled=false;
              await route.fulfill({response,json});
            },{times:1});
            await page.goto('/home');
            await page.getByTestId('home-screen').waitFor();
            await expect(page.locator('canvas,.field-index,.workshop,.arena')).toHaveCount(0);
            await expect(page.locator('html')).toHaveAttribute('lang',lang);
            await page.evaluate(()=>document.fonts.ready);
            const locale=await page.locator('html').getAttribute('lang');
            const text=await page.getByTestId('home-screen').innerText();
            console.log(locale,flag,'Classic PASS',text.slice(0,120));
            assert.equal(locale,lang);
            assert.equal(new URL(page.url()).search,'');
            const path=folder+'/'+lang+'-'+flag;
            writeFileSync(path+'.json',JSON.stringify({lang,locale,flag,text,viewport:page.viewportSize()},null,2));
            await page.screenshot({path:path+'.png'});
          }
        }
        if (job !== 'classic' && root !== 'web/dist') await capture(page,sessionKey,lang);
        assert.deepEqual(errors,[]);
        await page.close();
      }
    } finally { server.close(); }
  }
} finally { await browser.close(); }

import { mkdirSync, writeFileSync } from 'node:fs';
async function capture(page,key,lang) {
  mkdirSync(folder,{recursive:true});
  const call=(path,method,data)=>api(page.request,key,path,method,data);
  const run=await call('/api/game-run/start','POST',{mode:'solo'});
  const route='/api/game-run/'+run.id;
  const {lastRound:{battleId}}=await call(route+'/ready','POST',{});
  const battle=await call('/api/battles/'+battleId);
  console.log(lang,battleId,battle.events.length);
  await page.addInitScript(({key,lang})=>{
    localStorage.setItem('sessionKey',key);
    localStorage.setItem('mushroomPreferredLang',lang);
  },{key,lang});
  const start=Date.now();
  await page.clock.install({time:new Date(start-60000)});
  await page.clock.pauseAt(new Date(start));
  await page.goto('/replay/'+battleId);
  const live=await matrix('live');
  await page.clock.resume();
  await call(route+'/abandon','POST',{});
  await page.goto('/home');
  for(const name of ['field-menu','field-profile','journal-History']) await page.getByTestId(name).tap();
  await page.locator('[data-run="'+run.id+'"]').tap();
  await page.clock.pauseAt(new Date(start+60000));
  await page.locator('[data-round]').tap();
  const history=await matrix('history');
  if(job==='after') assert.deepEqual(history,live);

  async function matrix(mode){
    assert.equal(new URL(page.url()).search,'');
    await expect(page.locator('.fighter-hp')).toHaveCount(2);
    await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:16px;--tg-safe-area-inset-bottom:10px;--tg-content-safe-area-inset-left:4px;--tg-safe-area-inset-right:4px}'});
    for(let i=0;i<20 && !(await page.locator('.fighter-speech-bubble').count());i++) await page.clock.runFor(100);
    await expect(page.locator('.fighter-speech-bubble')).toBeVisible();
    let data;
    for(const [width,height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]) for(const scale of [100,125]){
      await page.setViewportSize({width,height});
      await page.evaluate(async scale=>{
        document.documentElement.style.setProperty('font-size',scale+'%','important');
        await document.fonts.ready;
        await Promise.all([...document.querySelectorAll('.fighter img')].map(img=>img.decode()));
      },scale);
      if(job==='before') await page.clock.runFor(34);
      else await page.evaluate(async ()=>{
        document.body.getBoundingClientRect();
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
      });
      const name=[folder,lang+'-'+mode+'-'+width+'-'+scale].join('/');
      await page.screenshot({path:name+'.png'});
      data=await page.locator('.journal-duel').evaluate(el=>({
        index:Number(el.dataset.replayIndex),
        rootSize:getComputedStyle(document.documentElement).fontSize,
        names:[...el.querySelectorAll('.fighter-name')].map(n=>n.textContent),
        hp:[...el.querySelectorAll('.fighter-hp')].map(n=>n.textContent),
        speech:el.querySelector('.fighter-speech-bubble')?.textContent,
        event:el.querySelector('.arena-event,.journal-event')?.innerText,
        html:el.querySelector('.fighter--speaking')?.outerHTML,
        boxes:[...el.querySelectorAll('.fighter-portrait,.fighter-name,.fighter-hp,.fighter-speech-bubble,.arena-event,.journal-event,button')].map(n=>{
          const {x,y,width,height}=n.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(n);
          return {id:n.className,x,y,width,height,lines:range.getClientRects().length,button:n.tagName==='BUTTON',hit:n.contains(document.elementFromPoint(x+width/2,y+height/2)),overflow:n.scrollWidth>n.clientWidth+1};
        })
      }));
      writeFileSync(name+'.json',JSON.stringify({lang,mode,width,height,scale,battleId,events:battle.events.slice(0,3),...data},null,2));
      if(job==='after') verify(data,name,scale,battle);
    }
    if(job==='before') return;
    // Stress the same rendered grid with unbroken names and long speech.
    await page.setViewportSize({width:348,height:620});
    const stage=page.locator('.arena-stage');
    const original=await stage.evaluate(el=>{
      const nodes=[el.querySelector('.fighter-name'),el.querySelector('.fighter-speech-bubble span')];
      const old=nodes.map(n=>n.textContent);
      nodes.forEach(n=>n.textContent=n.textContent.repeat(4));
      return old;
    });
    const stress=await stage.evaluate(el=>{
      const boxes=selector=>[...el.querySelectorAll(selector)].map(n=>n.getBoundingClientRect().toJSON());
      return {speech:boxes('.fighter-speech-bubble')[0],images:boxes('.fighter-portrait'),hp:boxes('.fighter-hp'),
        name:boxes('.fighter-name')[0],overflow:[document.documentElement,...document.querySelectorAll('.field-panel')].some(n=>n.scrollWidth>n.clientWidth+1)};
    });
    console.log(stress); assert(!stress.overflow && stress.speech.bottom+9<=stress.images[0].top && stress.name.bottom<=stress.hp[0].top);
    assert(Math.abs(stress.hp[0].top-stress.hp[1].top)<1);
    const file=folder+'/'+lang+'-'+mode+'-long';
    await page.screenshot({path:file+'.png'});
    writeFileSync(file+'.json',JSON.stringify(stress,null,2));
    const reachable=await stage.evaluate(el=>{
      const button=el.querySelector('.arena-bags-toggle');
      button.scrollIntoView({block:'nearest'});
      const b=button.getBoundingClientRect();
      return {rect:b.toJSON(),hit:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
    });
    assert(reachable.hit);
    await page.screenshot({path:file+'-controls.png'});
    writeFileSync(file+'-controls.json',JSON.stringify(reachable,null,2));
    await stage.evaluate((el,old)=>{
      el.querySelector('.fighter-name').textContent=old[0];
      el.querySelector('.fighter-speech-bubble span').textContent=old[1];
    },original);
    // Compare every remaining event of the very same server replay.
    const steps=[];
    for(let i=0;i<30*battle.events.length;i++){
      const frame=await stage.evaluate(el=>({
        index:Number(el.dataset.replayIndex),
        event:el.querySelector('.arena-event').innerText,
        fighters:[...el.querySelectorAll('.fighter')].map(n=>n.innerText),
        stuns:[...el.querySelectorAll('.arena-stun')].map(n=>n.dataset.side),
        attribution:el.querySelector('.duel-attribution')?.innerText || ''
      }));
      if(steps.at(-1)?.index!==frame.index) steps.push(frame);
      if(frame.index===battle.events.length-1) break;
      await page.clock.runFor(50);
    }
    assert.equal(steps.length,battle.events.length-data.index);
    writeFileSync(folder+'/'+lang+'-'+mode+'-timeline.json',JSON.stringify({battleId,steps,events:battle.events},null,2));
    return steps;
  }
}

function verify(data,name,scale,battle) {
  const action=battle.events[data.index];
  assert.equal(action.type,'action');
  assert.equal(data.rootSize,scale===125?'20px':'16px');
  assert(data.event.includes('−'+action.damage+' HP') && data.event.includes(action.actorSide==='left'?'→':'←'));
  assert(data.event.includes(action.state[action.targetSide].currentHealth+' HP'));
  assert.deepEqual(data.hp,['left','right'].map(side=>action.state[side].currentHealth+' / '+action.state[side].maxHealth));
  const controls=data.boxes.filter(n=>n.button);
  assert.equal(controls.length,5);
  for(const [i,b] of controls.entries()){
    assert(b.hit && Math.min(b.width,b.height)>=46 && !b.overflow,name+JSON.stringify(b));
    if(b.id==='arena-bags-toggle') assert.equal(b.lines,1,name);
    for(const c of controls.slice(i+1)) assert(b.x+b.width<=c.x || c.x+c.width<=b.x || b.y+b.height<=c.y || c.y+c.height<=b.y,name);
  }
  const bubble=data.boxes.find(n=>n.id==='fighter-speech-bubble');
  for(const img of data.boxes.filter(n=>n.id==='fighter-portrait')) assert(bubble.y+bubble.height+9<=img.y,name);
}
