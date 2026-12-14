import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { api, createSession, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from '../../../tests/game/screenshot-capture.js';
const stage=process.argv[2], after=stage==='after';
assert(['before','after'].includes(stage)&&!existsSync('.env')&&!process.env.DATABASE_URL);
const dir='.agent/tasks/ui-a3-recovery/raw/'+stage;
mkdirSync(dir);
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',
  HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/r2-'+stage+'.sqlite'});
assert(!existsSync(process.env.SQLITE_STORAGE));
const {createApp}=await import('../../../app/server/create-app.js');
const {getDb,query}=await import('../../../app/server/db.js');
const backend=await createApp();
assert.equal((await getDb()).sequelize.__storagePath,process.env.SQLITE_STORAGE);
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const baseURL='http://127.0.0.1:4852';
const checks=[], errors=[];
const sizes=[[390,844],[1440,900],[348,620],[375,667],[1280,900]];
const shot=async(page,label)=>{
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))});
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page,dir,label+'.png',{fullPage:false,preserveScroll:true,description:stage+' '+label});
};
async function matrix(page,prefix){
  await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const scale of [100,125]){
      await page.evaluate(s=>{document.documentElement.style.fontSize=s+'%';document.querySelector('.run-complete-details').scrollTop=0},scale);
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))});
      const label=prefix+'-'+width+'-'+scale;
      const layout=await page.locator('.recap').evaluate(root=>{
        const buttons=[...root.querySelectorAll('.run-complete-actions button')].map(e=>{
          const b=e.getBoundingClientRect();
          return {...b.toJSON(),hit:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
        });
        const hero=root.querySelector('.recap-chibi');
        return {buttons,hero:hero?.getBoundingClientRect().toJSON(),title:root.querySelector('h2').getBoundingClientRect().toJSON(),
          animation:root.getAnimations({subtree:true}).length,overflow:root.scrollWidth-root.clientWidth};
      });
      assert(layout.buttons.length===2&&layout.buttons.every(b=>b.hit&&b.height>=44&&b.width>=44&&b.bottom<=height-17),label+JSON.stringify(layout));
      assert(layout.buttons[0].right<=layout.buttons[1].left||layout.buttons[0].bottom<=layout.buttons[1].top);
      assert(!layout.overflow&&!layout.animation);
      if(after)assert(layout.hero.width>0&&layout.hero.top>=29&&layout.hero.bottom<layout.buttons[0].top);
      checks.push({label,...layout});
      await shot(page,label);
    }
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.setViewportSize({width:390,height:844});
}
const recaps=[];
async function run(root){
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(backend);
  const server=app.listen(4852,'127.0.0.1');
  await once(server,'listening');
  try{
    for(const lang of ['ru','en'])for(const tone of root==='web/dist'?['eliminated']:['eliminated','cleared']){
      const prefix=lang+'-'+tone;
      const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
      page.setDefaultTimeout(15000);
      page.on('pageerror',e=>errors.push(e.message));
      const {sessionKey,player}=await createSession(page.request,{telegramId:52000+Number(lang==='en')+2*Number(tone==='cleared')+4*Number(root==='web/dist')});
      const call=(...args)=>api(page.request,sessionKey,...args);
      await call('/api/active-character','PUT',{mushroomId:'thalla'});
      await page.addInitScript(({sessionKey,lang})=>{
        localStorage.sessionKey=sessionKey;
        localStorage.mushroomPreferredLang=lang;
        const handlers=new Set();
        window.Telegram={WebApp:{BackButton:{show(){},hide(){},onClick(fn){handlers.add(fn)},offClick(fn){handlers.delete(fn)}}}};
        window.back=()=>handlers.forEach(fn=>fn());
      },{sessionKey,lang});
      const start=await call('/api/game-run/start','POST',{mode:'solo'});
      const path='/api/game-run/'+start.id,url='/run-complete/'+start.id;
      const art=[],reads=[],writes=[];
      page.on('request',req=>{
        const p=new URL(req.url()).pathname;
        if(/\/thalla-(cleared|eliminated)-/.test(p))art.push(p);
        if(p===path)reads.push(p);
        if(req.method()==='POST'&&p.includes('/game-run/'))writes.push(p.split('/').at(-1));
      });
      const classic=async name=>{
        art.length=0;
        await page.goto(url);
        await page.locator('.run-complete-card').waitFor();
        assert.equal(await page.locator('.recap,.recap-frame,.recap-chibi').count(),0);
        assert.equal(art.length,0);
        await shot(page,lang+'-'+name);
      };
      if(root==='web/dist'){
        await call(path+'/abandon','POST',{});
        await classic('ordinary');
        await page.close();
        continue;
      }
      // Fast-forward only the earlier rounds. The final Ready, battle, result
      // dialog and Continue always run through the production pilot UI.
      if(tone==='cleared'){
        await query('UPDATE game_run_players SET lives_remaining=99 WHERE game_run_id=$1',[start.id]);
        for(let i=0;i<8;i++)await call(path+'/ready','POST',{});
      }else await query('UPDATE game_run_players SET lives_remaining=1 WHERE game_run_id=$1',[start.id]);
      await page.goto('/prep');
      let ready;
      for(let i=0;i<9;i++){
        await waitForPrepReady(page);
        const response=page.waitForResponse('**'+path+'/ready');
        await page.locator('.prep-ready-btn').tap();
        ready=(await (await response).json()).data;
        await page.locator('.arena .replay-speed-btn').last().tap();
        await page.getByTestId('replay-rewards').waitFor({timeout:30000});
        if(ready.status==='completed'){
          await page.keyboard.press('Escape');
          await page.getByTestId('restore-result').tap();
          await shot(page,prefix+'-battle');
          reads.length=writes.length=0;
          assert.equal(art.length,0);
        }
        await page.locator('.replay-result-button-full').tap();
        if(ready.status==='completed')break;
      }
      assert.equal(ready.endReason,tone==='cleared'?'max_rounds':'max_losses');
      const saved=await call(path);
      const trace={prefix,readyPlayer:ready.player.mushroomId??null,readyRound:ready.lastRound.mushroomId,saved:saved.player.mushroomId};
      assert.equal(trace.readyPlayer,null);
      assert.equal(trace.readyRound,'thalla');
      assert.equal(trace.saved,'thalla');
      const panel=page.locator('.recap.run-complete-screen--'+tone);
      const illustration=page.locator('.recap-chibi');
      const verify=async()=>{
        await expect(illustration).toHaveAttribute('src',new RegExp('/thalla-'+tone+'-'));
        await illustration.evaluate(img=>img.decode());
        assert(art.some(x=>x.includes('thalla-eliminated-'))&&art.some(x=>x.includes('thalla-cleared-')));
      };
      await panel.waitFor();
      await expect(panel.locator('.secondary')).toBeFocused();
      await page.locator('.recap-trim.loaded[data-art=C]').waitFor();
      assert.equal(new URL(page.url()).search,'');
      if(after)await verify();
      else {
        await page.waitForLoadState('networkidle');
        assert.equal(art.length,0);
        assert.equal(await panel.locator('.recap-art img').count(),0);
      }
      trace.arrival=[...art];
      trace.src=await panel.locator('.recap-art').evaluate(e=>e.querySelector('img')?.getAttribute('src')??null);
      await matrix(page,prefix);
      assert.equal(reads.length,0);
      assert.deepEqual(writes,[]);
      if(after){
        await page.locator('.recap-awards').press('Enter');
        await page.locator('.run-achievement-copy h3').first().evaluate(h=>h.firstChild.textContent=h.firstChild.textContent.repeat(6));
        await page.evaluate(()=>document.documentElement.style.fontSize='125%');
        await shot(page,prefix+'-long');
        await page.locator('.recap-awards').tap();
        await page.locator('.recap-replay').press('Enter');
        await page.locator('.arena .replay-speed-btn').last().tap();
        const home=page.locator('.arena .replay-result-button-full');
        await home.waitFor({timeout:30000});
        await home.tap();
        await page.getByTestId('home-field-stage').waitFor();
        await page.goto(url);
      }
      art.length=0;
      await page.reload();
      await verify();
      trace.reload=await illustration.getAttribute('src');
      if(after)assert.equal(trace.src,trace.reload);
      await shot(page,prefix+'-reload');
      assert.deepEqual((await call(path)).player,saved.player);
      assert.deepEqual(writes,[]);
      recaps.push(trace);
      console.log(JSON.stringify(trace));
      if(after)await extra({page,prefix,lang,tone,url,call,classic,shot,art});
      await page.close();
    }
  }finally{server.closeAllConnections();server.close()}
}
async function extra({page,prefix,lang,tone,url,call,classic,shot,art}){
  const failed='**/assets/thalla-'+(tone==='cleared'?'eliminated':'cleared')+'-*.png';
  await page.route(failed,r=>r.abort());
  await page.goto(url);
  const portrait=page.locator('.recap-portrait');
  await expect(portrait).toHaveAttribute('src',/thalla/);
  const src=await portrait.getAttribute('src');
  await portrait.evaluate(img=>img.decode());
  await shot(page,prefix+'-partial');
  await page.route('**'+src,r=>r.abort());
  await page.goto(url);
  await page.locator('.recap-trim.loaded').waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.recap-art img').count(),0);
  await shot(page,prefix+'-forest');
  await page.evaluate(()=>window.back());
  await page.getByTestId('home-field-stage').waitFor();
  await page.unroute(failed);
  await page.unroute('**'+src);
  console.log(prefix,'partial → portrait → forest → Telegram Back PASS');
  if(tone==='cleared')return;
  // Simulate older recap payloads only. Keep the actual active pilot Thalla.
  for(const hero of ['kirt','unknown']){
    await page.route('**/api/game-run/'+url.split('/').at(-1),async route=>{
      const response=await route.fetch(),json=await response.json();
      json.data.player.mushroomId=hero;
      json.data.lastRound.mushroomId='thalla';
      await route.fulfill({response,json});
    },{times:1});
    art.length=0;
    await page.goto(url);
    await page.locator('.recap-trim.loaded').waitFor();
    if(hero==='kirt')await expect(portrait).toHaveAttribute('src',/kirt/);
    else assert.equal(await page.locator('.recap-art img').count(),0);
    assert.equal(art.length,0);
    await shot(page,lang+'-'+hero);
  }
  process.env.HOME_FIELD_FORCE_FALLBACK='true';
  await classic('rollback');
  process.env.HOME_FIELD_FORCE_FALLBACK='false';
  await call('/api/active-character','PUT',{mushroomId:'kirt'});
  await classic('unsupported');
  console.log(lang,'other, unknown, rollback, unsupported PASS');
}

try{
  for(const root of after?['web/dist','tmp/closed-pilot/dist']:['tmp/closed-pilot/dist'])await run(root);
  assert.deepEqual(errors,[]);
  console.log('PASS',checks.length,recaps.length);
}finally{
  writeFileSync(dir+'/checks.json',JSON.stringify({checks,recaps,errors},null,2));
  await browser.close();
}
