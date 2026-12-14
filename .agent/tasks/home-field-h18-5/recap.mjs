import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from '../../../tests/game/screenshot-capture.js';

const stage = process.argv[2];
const after = stage === 'after';
assert(['before','after'].includes(stage) && !existsSync('.env') && !process.env.DATABASE_URL);
const dir = '.agent/tasks/home-field-h18-5/raw/recap';
mkdirSync(dir);
Object.assign(process.env, { HOME_FIELD_ENABLED:'true', HOME_FIELD_FORCE_FALLBACK:'false',
  HOME_FIELD_RENDERER:'phaser', HOME_FIELD_FRAMES_ENABLED:'true', SQLITE_STORAGE:process.cwd()+'/tmp/recap'+Date.now()+'.sqlite' });
assert(!existsSync(process.env.SQLITE_STORAGE));
const { getDb, query } = await import('../../../app/server/db.js');
assert.equal((await getDb()).sequelize.__storagePath, process.env.SQLITE_STORAGE);
process.env.NODE_ENV='test';
const { createApp } = await import('../../../app/server/create-app.js');
const ids={ C:'frame.mushroom_edge', A:'frame.mycelium', B:'frame.amber_leaves' };
const backend=await createApp({testFrameCatalog:()=>[
  ...[ids.A,ids.B].map(assetId=>({assetId,access:'offer',price:0,currencyCode:'soft_coin'})),
  {assetId:ids.C,access:'default'}
]});
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const checks=[], errors=[];
const sizes=[[390,844],[1440,900],[348,620],[375,667],[1280,900]];
const baseURL='http://127.0.0.1:4815';
const shot=(page,label)=>captureScreenshot(page,dir,label+'.png',{fullPage:false,preserveScroll:true,description:stage+' '+label});
async function matrix(page,lang,outcome,art){
  const panel=page.locator('.recap.run-complete-screen');
  await panel.waitFor();
  assert(!new URL(page.url()).search);
  await expect(panel.locator('.secondary')).toBeFocused();
  if(outcome!=='ended')await expect(panel.locator('.recap-chibi')).toHaveAttribute('src',new RegExp('thalla-'+outcome));
  if(after)await page.locator('.recap-trim.loaded[data-art='+art+']').waitFor();
  await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const check=async (mode,scale)=>{
      const label=[lang,width,outcome,art,mode,scale].join('-');
      await page.evaluate(()=>document.fonts.ready);
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await assertNoHorizontalOverflow(page);
      await assertImagesLoaded(page);
      const data=await panel.evaluate(root=>{
        const box=e=>e.getBoundingClientRect().toJSON();
        const buttons=[...root.querySelectorAll('.run-complete-actions button,[aria-expanded=true]')].map(e=>{
          const b=box(e);
          return {...b,hit:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
        });
        const bg=['::before','::after'].map(p=>getComputedStyle(document.querySelector('.game-application'),p).backgroundImage);
        const trim=[...document.querySelectorAll('.recap-trim img')].map(box);
        const overflow=[...root.querySelectorAll('*')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className);
        return {buttons,bg,trim,overflow,panel:box(root),motion:root.getAnimations({subtree:true}).length,
          titleBox:box(root.querySelector('h2')),title:root.querySelector('h2').innerText,scroll:box(root.querySelector('.run-achievements,.recap-breakdown,.run-complete-details'))};
      });
      checks.push({label,...data});
      assert.equal(data.motion,0);
      assert(data.buttons.length>=2 && data.buttons.every(b=>b.hit&&b.height>=44&&b.width>=44&&b.bottom<=height-17&&b.top>=29),label+JSON.stringify(data.buttons));
      assert.deepEqual(data.overflow,[],label);
      if(after){
        assert(data.bg.every(s=>s.includes('forest')&&!s.includes('/props/')),JSON.stringify(data.bg));
        assert.equal(data.trim.length,2);
        assert(data.trim.every(b=>b.left>=10&&b.right<=width-9&&b.top>=29&&b.bottom<data.buttons[0].top),label+JSON.stringify(data.trim));
      }
      if((!after||art==='C') && (mode==='closed'&&scale===100 || [390,1440].includes(width)&&scale===125) ||
        after&&art!=='C'&&[348,1440].includes(width)&&scale===125)await shot(page,label);
    };
    for(const scale of after?[100,125]:[100]){
      await page.evaluate(s=>{document.documentElement.style.fontSize=s+'%';document.querySelector('.run-complete-details').scrollTop=0},scale);
      await check('closed',scale);
      if(!after)continue;
      for(const mode of ['awards','stats']){
        const toggle=panel.locator('.recap-'+mode);
        if(!await toggle.count()){assert.equal(outcome,'ended');continue}
        if(width<500)await toggle.tap();
        else {await toggle.focus();await page.keyboard.press('Enter')}
        await expect(toggle).toHaveAttribute('aria-expanded','true');
        if(mode==='stats'){
          await panel.locator('summary').focus();
          await page.keyboard.press('Space');
          await expect(panel.locator('details[open] li')).toHaveCount(2);
        } else if(scale===125){
          await panel.locator('.run-achievement-copy h3').first().evaluate(e=>{e.firstChild.textContent=e.firstChild.textContent.repeat(6)});
        }
        await check(mode,scale);
        await toggle.click();
      }
    }
  }
  console.log(lang,outcome,art,checks.length);
}
async function run(root){
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(backend);
  const server=app.listen(4815,'127.0.0.1');
  await once(server,'listening');
  try{
    for(const lang of ['ru','en']){
      const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
      page.setDefaultTimeout(10000);
      page.on('pageerror',e=>errors.push(e.message));
      const user=await createSession(page.request,{telegramId:(lang==='ru'?5101:5102)+(root==='web/dist'?100:0)});
      const call=(...args)=>api(page.request,user.sessionKey,...args);
      await call('/api/active-character','PUT',{mushroomId:'thalla'});
      await page.addInitScript(({sessionKey,lang})=>{
        if(!localStorage.sessionKey)localStorage.sessionKey=sessionKey;
        localStorage.mushroomPreferredLang=lang;
        window.Telegram={WebApp:{BackButton:{show(){},hide(){},onClick(fn){window.back=fn},offClick(){window.back=null}}}};
      },{sessionKey:user.sessionKey,lang});
      const frames=[];
      page.on('request',r=>{if(/\/assets\/[ABC]-.*png/.test(r.url()))frames.push(r.url());if(/\/api\/assets\/frame\./.test(r.url()))errors.push('write')});
      const urls={};
      for(const outcome of ['eliminated','cleared','ended']){
        let result=await call('/api/game-run/start','POST',{mode:'solo'});
        const route='/api/game-run/'+result.id;
        urls[outcome]='/run-complete/'+result.id;
        if(outcome==='cleared')await query('UPDATE game_run_players SET lives_remaining = 99 WHERE game_run_id = $1',[result.id]);
        if(outcome==='ended')await call(route+'/abandon','POST',{});
        else for(let i=0;i<9&&result.status==='active';i++)result=await call(route+'/ready','POST',{});
        result=await call(route);
        console.log(lang,outcome,result.endReason);
        assert.equal(result.endReason,{eliminated:'max_losses',cleared:'max_rounds',ended:'abandoned'}[outcome]);
        if(root==='web/dist')break;
      }
      if(root==='web/dist'){
        await page.goto(urls.eliminated);
        await page.locator('.run-complete-card').waitFor();
        assert.equal(await page.locator('.recap,.recap-frame').count(),0);
        assert.equal(frames.length,0);
        await shot(page,lang+'-ordinary');
      }else{
        if(after){
          await page.goto('/home');
          await page.getByTestId('home-field-stage').waitFor();
          assert.equal(frames.length,0);
          console.log(lang,'meadow no PNG preload PASS');
        }
        for(const art of after?['C','A','B']:['C']){
          if(art!=='C'){
            await query("INSERT INTO player_asset_instances (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json) VALUES ($1,$2,$3,'test',$1,'active',$4,'{}')",[lang+art,user.player.id,ids[art],new Date().toISOString()]);
            await call('/api/assets/'+ids[art]+'/equip','POST',{});
          }
          for(const [outcome,url] of Object.entries(urls)){
            frames.length=0;
            await page.goto(url);
            await matrix(page,lang,outcome,art);
            if(after)assert(frames.length&&frames.every(s=>s.includes('/'+art+'-')));
          }
        }
        if(after)await extra(page,lang,urls,call,frames);
      }
      await page.close();
    }
  }finally{server.closeAllConnections();server.close()}
}
async function extra(page,lang,urls,call,frames){
  await page.setViewportSize({width:390,height:844});
  const open=async (name,art)=>{
    await page.goto(urls.eliminated);
    await page.locator('.recap-trim.loaded[data-art='+art+']').waitFor();
    await expect(page.locator('.recap .secondary')).toBeFocused();
    await assertImagesLoaded(page);
    await shot(page,lang+'-'+name);
  };
  const state=()=>call('/api/assets/frames');
  const saved=await state();
  assert.equal(saved.selectedId,ids.B);
  const missing='**/assets/B-*.png';
  const base='**/assets/C-*.png';
  await page.route(missing,r=>r.abort());
  await open('fallback-C','C');
  await page.route(base,r=>r.abort());
  await page.goto(urls.eliminated);
  await page.locator('.recap-frame').waitFor();
  await expect(page.locator('.recap-trim')).toHaveCount(0);
  await page.locator('.recap-stats').tap();
  await shot(page,lang+'-plain');
  await page.evaluate(()=>window.back());
  await page.getByTestId('home-field-stage').waitFor();
  await page.unroute(missing);
  await page.unroute(base);
  const gate=Promise.withResolvers();
  await page.route(missing,r=>gate.resolve(r),{times:1});
  await page.goto(urls.eliminated,{waitUntil:'domcontentloaded'});
  const image=await gate.promise;
  await page.locator('.recap-awards').tap();
  await page.locator('.run-achievement').first().waitFor();
  const rect=()=>page.locator('.recap .secondary').boundingBox();
  const before=await rect();
  await image.continue();
  await page.locator('.recap-trim.loaded[data-art=B]').waitFor();
  await expect(page.locator('.recap-awards')).toHaveAttribute('aria-expanded','true');
  assert.deepEqual(await rect(),before);
  await shot(page,lang+'-delayed');
  assert.deepEqual(await state(),saved);
  console.log(lang,'B → C → plain, Telegram Back, delayed B, unchanged selection PASS');

  for(const [key,value] of [['HOME_FIELD_FORCE_FALLBACK','true'],['HOME_FIELD_ENABLED','false'],['hero','kirt']]){
    const previous=process.env[key];
    if(key==='hero')await call('/api/active-character','PUT',{mushroomId:value});
    else process.env[key]=value;
    frames.length=0;
    await page.goto(urls.eliminated);
    await page.locator('.run-complete-card').waitFor();
    assert.equal(await page.locator('.recap,.recap-frame').count(),0);
    assert.equal(frames.length,0);
    await shot(page,lang+'-'+key);
    if(key==='hero')await call('/api/active-character','PUT',{mushroomId:'thalla'});
    else process.env[key]=previous;
    console.log(lang,key,'Classic PASS');
  }
  process.env.HOME_FIELD_FRAMES_ENABLED='false';
  await open('catalog-off','C');
  process.env.HOME_FIELD_FRAMES_ENABLED='true';
  await open('restored','B');
  await page.locator('.recap-replay').tap();
  await page.locator('.replay-speed-btn').last().tap();
  const home=page.locator('.arena .replay-result-button-full');
  await home.waitFor({timeout:30000});
  assert.equal(await page.locator('.recap-frame').count(),0);
  await home.tap();
  await page.getByTestId('home-field-stage').waitFor();
  console.log(lang,'catalog off C, restored B, standalone replay → Home PASS');
  await page.getByTestId('field-menu').tap();
  await page.getByTestId('field-shop').tap();
  await page.getByTestId('catalog-frames').tap();
  await expect(page.locator('.catalog .recap-trim.loaded')).toHaveCount(3);
  await expect(page.locator('.catalog .live-recap-frame,.catalog .frame-bill')).toHaveCount(0);
  await page.locator('.catalog-view').first().tap();
  await page.locator('.catalog-preview .catalog-sample .recap-trim.loaded').waitFor();
  await expect(page.locator('.catalog .live-recap-frame,.catalog .frame-bill')).toHaveCount(0);
  await assertImagesLoaded(page);
  await shot(page,lang+'-catalog');
  console.log(lang,'preview 3 PNG PASS');
  const next=await createSession(page.request,{telegramId:lang==='ru'?6301:6302});
  const other=(...args)=>api(page.request,next.sessionKey,...args);
  await other('/api/active-character','PUT',{mushroomId:'thalla'});
  const run=await other('/api/game-run/start','POST',{mode:'solo'});
  await other('/api/game-run/'+run.id+'/abandon','POST',{});
  await page.evaluate(k=>localStorage.sessionKey=k,next.sessionKey);
  frames.length=0;
  await page.goto('/run-complete/'+run.id);
  await page.locator('.recap-trim.loaded[data-art=C]').waitFor();
  assert(frames.every(s=>s.includes('/C-')));
  assert.deepEqual(await state(),saved);
  console.log(lang,'second account C, first B PASS');
}

try{
  for(const root of after?['web/dist','tmp/closed-pilot/dist']:['tmp/closed-pilot/dist'])await run(root);
  assert.deepEqual(errors,[]);
  console.log('PASS',checks.length);
}finally{writeFileSync(dir+'/checks.json',JSON.stringify(checks));await browser.close()}
