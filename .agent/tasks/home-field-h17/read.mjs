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
const axes = {};
async function checkAxes(page,lang,outcome) {
  const coords=await page.locator('.recap').evaluate(el=>{
    const rect=selector=>el.querySelector(selector).getBoundingClientRect();
    const title=rect('h2'),first=rect('.reward-values img'),second=rect('.reward-values div+div img');
    return {title:title.x,first:first.x,second:second.x,home:rect('.secondary').x,
      medal:rect('.run-season-emblem').x,name:rect('.run-season-copy h3').x,
      amount:rect('.reward-values b').x,label:rect('.reward-values small').x,
      y:[title.y,first.y,second.y,rect('.recap-replay').y,rect('.secondary').y]};
  });
  console.log(lang,outcome,'axes',JSON.stringify(coords));
  assert(Math.abs(coords.title-coords.first)<2&&Math.abs(coords.first-coords.medal)<2);
  assert(Math.abs(coords.name-coords.amount)<2&&coords.amount===coords.label);
  assert(Math.abs(coords.second-coords.home)<=3);
  if(outcome==='loss')axes[lang]=coords.y;
  else assert(coords.y.every((y,i)=>Math.abs(y-axes[lang][i])<2));
}
assert(process.cwd().includes('/h17.')&&!existsSync('.env'));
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
    const {sessionKey}=await createSession(page.request,{telegramId:(root==='web/dist'?7000:6600)+(lang==='ru'?11:12),name:'Fern'});
    await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
    await page.addInitScript(({sessionKey,lang})=>{
      localStorage.setItem('sessionKey',sessionKey);
      localStorage.setItem('mushroomPreferredLang',lang);
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}});
      window.Telegram={WebApp:{openTelegramLink:url=>window.shared=url,BackButton:{show(){},hide(){},onClick(fn){window.back=fn},offClick(){window.back=null}}}};
    },{sessionKey,lang});
    try {
      const call=(path,method,data)=>api(page.request,sessionKey,path,method,data);
      let run=await call('/api/game-run/start','POST',{mode:'solo'});
      const route='/api/game-run/'+run.id,url='/run-complete/'+run.id;
      for(let i=0;i<9 && run.status==='active';i++)run=await call(route+'/ready','POST',{});
      assert.equal(run.status,'completed');
      const saved=await call(route);
      console.log(lang,root,saved.endReason,saved.achievements,saved.lastRound?.battleId);
      const classic=async()=>{
        await page.goto(url);
        await page.locator('.run-complete-card').waitFor();
        assert.equal(await page.locator('.recap,canvas').count(),0);
        assert(!fonts.some(u=>/alegreya|nunito/i.test(u)));
      };
      if(root==='web/dist'){await classic(); console.log(lang,'ordinary PASS'); continue}
      const writes=[];
      if(after){
        const requests=[];
        page.on('request',r=>{if(/thalla-(cleared|eliminated)/.test(r.url()))requests.push(r.url())});
        await page.goto('/home');
        await page.getByTestId('home-field-stage').waitFor();
        assert.deepEqual(requests,[]);
        console.log(lang,'no chibi preload PASS');
      }
      page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/game-run'))writes.push(r.url())});
      await page.goto(url);
      await page.locator('.recap').waitFor();
      assert.equal(new URL(page.url()).search,'');
      if(after){
        await expect(page.locator('.recap-chibi')).toHaveAttribute('src',/thalla-eliminated/);
        await expect(page.locator('.recap h2')).toHaveCSS('color','rgb(255, 137, 135)');
      }
      await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
      const awards=page.locator('.recap-awards');
      for(const [width,height] of [[390,844],[1440,900],[375,667],[348,620]]){
        await page.setViewportSize({width,height});
        const shot=async label=>{
          await page.evaluate(()=>document.fonts.ready);
          await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
          await assertNoHorizontalOverflow(page);
          await assertImagesLoaded(page);
          const layout=await page.locator('.recap').evaluate(root=>{
            const issues=[],pane=root.querySelector('.run-complete-details'),footer=root.querySelector('.run-complete-actions');
            const box=e=>e.getBoundingClientRect();
            if(box(pane).bottom>box(footer).top+1||box(footer).bottom>innerHeight-12||box(root).top<24)issues.push('insets');
            for(const a of root.getAnimations({subtree:true}))issues.push(['motion',a.constructor.name,a.animationName,a.transitionProperty,a.effect?.target?.outerHTML?.slice(0,100),a.playState,a.effect?.pseudoElement]);
            for(const e of root.querySelectorAll('*')){
              if(!e.clientWidth||!e.clientHeight||!e.checkVisibility())continue;
              if(e.scrollWidth>e.clientWidth+1||e!==pane&&!e.matches(".run-achievements,.recap-breakdown")&&e.scrollHeight>e.clientHeight+1)issues.push([e.className||e.tagName,e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight,getComputedStyle(e).overflow]);
              if(e.matches('button,summary,a')){
                const b=box(e);
                if(b.height<44||b.width<44)issues.push('target '+e.innerText);
                if(e.closest('.run-complete-actions')&&!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push('hit');
              }
            }
            const collapse=root.querySelector('[aria-expanded=true]');
            if(collapse){
              const b=box(collapse),content=box(root.querySelector('.run-achievements,.recap-breakdown'));
              if(b.bottom>content.top+1||content.bottom>box(footer).top+1||content.height<100||!collapse.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push('collapse');
            }
            return {issues,reading:collapse?box(root.querySelector('.run-achievements,.recap-breakdown')).height:null,available:pane.clientHeight,total:pane.scrollHeight,heading:root.querySelector('h2').innerText};
          });
          console.log(width,lang,label,JSON.stringify(layout));
          if(after){
            problems.push(...layout.issues);
            await expect(page.locator('.run-complete-hero h2')).toHaveText(lang==='ru'?'Поражение':'Defeat');
            assert(await page.locator('.recap h2').evaluate(e=>e.clientHeight<=parseFloat(getComputedStyle(e).lineHeight)+1));
          }
          await captureScreenshot(page,folder,width+'-'+lang+'-'+label+'.png',{fullPage:false,preserveScroll:true,description:job+' recap '+label});
        };
        await shot('recap');
        if(after&&width===375)await checkAxes(page,lang,'loss');
        if(after){
          await awards.tap();
          const last=page.locator('.run-achievement').last();
          await last.evaluate(el=>el.scrollIntoView({block:'end'}));
          await expect(last).toBeInViewport({ratio:.99});
          await shot('expanded');
          await awards.tap();
        }
        await page.evaluate(()=>document.documentElement.style.fontSize='125%');
        if(after){
          await shot('large');
          await page.locator('.recap-stats').tap();
          await page.locator('.recap-record').evaluate(el=>el.scrollIntoView({block:'start'}));
          await shot('stats');
          await page.locator('.recap-breakdown summary').focus();
          await page.keyboard.press('Space');
          await expect(page.locator('.recap-breakdown details[open] li')).toHaveCount(2);
          await page.locator('.recap-breakdown').evaluate(e=>e.scrollTop=e.scrollHeight);
          await expect(page.locator('.recap-breakdown li').last()).toBeInViewport({ratio:.99});
          await shot('stats-end');
          await page.locator('.recap-stats').tap();
          await awards.tap();
        }
        await page.locator('.run-achievement-copy h3').last().evaluate(e=>{
          e.dataset.original=e.firstChild.textContent;
          e.firstChild.textContent=(document.body.innerText.includes('Домой')?'Мицелий':'Mycelium').repeat(6);
          e.scrollIntoView({block:'start'});
        });
        await shot('long');
        await page.locator(".run-achievement-copy h3").last().evaluate(e=>e.firstChild.textContent=e.dataset.original);
        if(after)await awards.tap();
        await page.evaluate(()=>{
          document.documentElement.style.fontSize='';
          document.querySelector('.run-complete-details').scrollTop=0;
        });
      }
      if(after){
        await expect(page.locator('.recap h2')).toHaveCSS('font-family',/Woodland Alegreya/);
        await expect(awards).toHaveCSS('font-family',/Woodland Nunito/);
        await expect(page.locator('.recap-replay')).toBeVisible();
        await page.locator('.recap-replay').tap();
        await page.locator('.arena .fighter-hp').first().waitFor();
        await page.goBack();
        await page.locator('.recap').waitFor();
        assert.deepEqual(writes,[]);
        console.log(lang,'replay and return PASS');
        const examples=[
          ['one',[true],'1 новое достижение','1 new achievement'],
          ['mixed',[false,true],'2 достижения','2 achievements'],
          ['many',[true,true,true],'3 новых достижения','3 new achievements'],
          ['owned',[false],'1 достижение','1 achievement'],
          ['zero',[],null,null]
        ];
        for(const [name,list,ru,en] of examples){
          await page.route('**'+route,async r=>{
            const response=await r.fetch(),json=await response.json();
            json.data.achievements=list.map((isNew,i)=>({id:['season_bronze_spore','first_ring_crossed','thalla_spore_echo'][i],isNew}));
            await r.fulfill({response,json});
          },{times:1});
          await page.reload();
          await page.locator('.recap').waitFor();
          if(list.length){
            await expect(awards).toHaveText(lang==='ru'?ru:en);
            await awards.tap();
            await expect(page.locator('.run-achievement-new')).toHaveCount(list.filter(Boolean).length);
            await expect(page.locator('.run-achievement-earned')).toHaveCount(list.filter(v=>!v).length);
          }else{
            await expect(awards).toHaveCount(0);
            await expect(page.locator('.run-achievements-empty-title')).toBeVisible();
          }
          await assertImagesLoaded(page);
          await captureScreenshot(page,folder,lang+'-'+name+'.png',{fullPage:false,description:'Fixture '+name});
          console.log(lang,name,'PASS');
        }
        assert.deepEqual(writes,[]);
        await challenge(browser,baseURL,lang);
        if(lang==='ru'){
          await fallback(page,url,route);
          const partial=await browser.newPage({baseURL,viewport:{width:375,height:667},reducedMotion:'reduce'});
          await partial.addInitScript(key=>localStorage.setItem('sessionKey',key),sessionKey);
          await partial.route('**/thalla-cleared-*.png',r=>r.fulfill({status:404,body:'missing'}));
          await partial.goto(url);
          await expect(partial.locator('.recap-portrait')).toHaveAttribute('src',/thalla/);
          await partial.locator('.recap-portrait').evaluate(img=>img.decode());
          await expect(partial.locator('.recap-chibi')).toHaveCount(0);
          await assertImagesLoaded(partial);
          await captureScreenshot(partial,folder,'hero-partial.png',{fullPage:false,description:'Missing victory asset on a loss, paired fallback'});
          await partial.close();
          console.log('hero partial PASS');
        }
        assert.deepEqual(writes,[]);
        for(const flag of ['forceFallback','unsupported','disabled']){
          await page.route('**/api/bootstrap',async route=>{
            const response=await route.fetch(),json=await response.json();
            if(flag==='forceFallback')json.data.homeField.forceFallback=true;
            if(flag==='unsupported')json.data.activeMushroomId=json.data.activeCharacterId='kirt';
            if(flag==='disabled')json.data.homeField.enabled=false;
            await route.fulfill({response,json});
          },{times:1});
          fonts.length=0;
          await classic();
          console.log(lang,flag,'PASS');
        }
      }
    }finally{await page.close();assert.deepEqual(errors,[])}
   }
  }finally{server.close()}
 }
}finally{await browser.close()}
assert.deepEqual(problems,[]);

async function challenge(browser,baseURL,lang){
  const ru=lang==='ru';
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  try{
    const users=[];
    for(let i=0;i<2;i++){
      const user=await createSession(page.request,{telegramId:(ru?7101:7201)+i});
      user.call=(...args)=>api(page.request,user.sessionKey,...args);
      await user.call('/api/active-character','PUT',{mushroomId:'thalla'});
      users.push(user);
    }
    for(const [self,peer] of [users,[...users].reverse()]){
      const {player}=await peer.call('/api/bootstrap');
      await self.call('/api/friends/add-by-code','POST',{friendCode:player.friendCode});
    }
    const [a,b]=users;
    const invite=await a.call('/api/game-run/challenge','POST',{friendPlayerId:b.player.id});
    const run=await b.call('/api/friends/challenges/'+invite.id+'/accept','POST',{});
    const path='/api/game-run/'+run.id;
    for(let round=1;round<=9;round++){
      for(const u of users)await u.call(path+'/ready','POST',{});
      if((await a.call(path)).status==='completed')break;
    }
    for(const u of users)u.result=await u.call(path);
    const winner=users.find(u=>u.result.challengeWinnerBonus);
    assert(winner);
    console.log(lang,'challenge',winner.result.endReason,winner.result.player.wins,winner.result.challengeWinnerBonus);
    await page.addInitScript(({key,lang})=>{
      localStorage.setItem('sessionKey',key);
      localStorage.setItem('mushroomPreferredLang',lang);
    },{key:winner.sessionKey,lang});
    await page.goto('/run-complete/'+run.id);
    const root=page.locator('.recap.run-complete-screen--cleared');
    await root.waitFor();
    await expect(root.locator('.recap-chibi')).toHaveAttribute('src',/thalla-cleared/);
    await expect(root.locator('h2')).toHaveCSS('color','rgb(255, 223, 145)');
    assert(!new URL(page.url()).search);
    await expect(root.locator('h2')).toHaveText(ru?'Победа':'Victory');
    await expect(root.locator('.secondary')).toBeFocused();
    await expect(root.locator('.recap-replay')).toBeVisible();
    await expect(root.locator('.recap-medals img').first()).toBeVisible();
    await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
    await page.evaluate(()=>document.fonts.ready);
    for(const [width,height] of [[390,844],[1440,900],[375,667],[348,620]]){
      await page.setViewportSize({width,height});
      for(const size of [100,125]){
        await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',size);
        await assertNoHorizontalOverflow(page);
        await assertImagesLoaded(page);
        const metrics=await root.evaluate(el=>{
          const controls=[...el.querySelectorAll('summary,button')];
          const boxes=controls.map(c=>c.getBoundingClientRect());
          return {heading:getComputedStyle(el.querySelector('h2')).color,
            clipped:controls.filter(c=>c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1).map(c=>c.innerText),
            buttons:boxes.slice(0,2).every((b,i)=>b.height>=46&&b.bottom<=innerHeight-18&&controls[i].contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))),
            pane:el.querySelector('.run-complete-details').clientHeight};
        });
        console.log(width,lang,'win',size,metrics);
        if(width===375&&size===100)await checkAxes(page,lang,'win');
        assert(metrics.buttons&&metrics.pane>100&&!metrics.clipped.length);
        await captureScreenshot(page,folder,width+'-'+lang+'-win'+size+'.png',{fullPage:false,description:'Local challenge winner '+size+'%'});
      }
      await page.evaluate(()=>document.documentElement.style.fontSize='');
    }
    await page.emulateMedia({reducedMotion:'no-preference'});
    await root.locator('.recap-awards').tap();
    for(let i=0;i<5;i++){
      await captureScreenshot(page,folder,lang+'-motion-'+i+'.png',{fullPage:false,description:'Badge reveal '+i});
      await page.waitForTimeout(145);
    }
    await root.locator('.secondary').tap();
    await page.getByTestId('home-field-stage').waitFor();
    assert(!(await winner.call('/api/bootstrap')).activeGameRun);
    console.log(lang,'winner Home PASS');
    const opponent=users.find(u=>u!==winner);
    const loser=await browser.newPage({baseURL,reducedMotion:'reduce',viewport:{width:375,height:667}});
    await loser.addInitScript(({key,lang})=>{
      localStorage.setItem('sessionKey',key);
      localStorage.setItem('mushroomPreferredLang',lang);
    },{key:opponent.sessionKey,lang});
    await loser.goto('/run-complete/'+run.id);
    await expect(loser.locator('.recap-chibi')).toHaveAttribute('src',/thalla-eliminated/);
    await captureScreenshot(loser,folder,lang+'-opponent.png',{fullPage:false,description:'Other participant, same completed challenge'});
    await loser.close();
    console.log(lang,'challenge opponent PASS');
  }finally{await page.close()}
}

async function fallback(page,url,route){
  await page.setViewportSize({width:375,height:667});
  for(const id of ['lomie','axilin','morga','kirt','dalamar','unknown','different-round']){
    await page.route('**'+route,async r=>{
      const response=await r.fetch(),json=await response.json();
      if(id==='different-round')json.data.lastRound.outcome='win';
      else json.data.player.mushroomId=id;
      await r.fulfill({response,json});
    },{times:1});
    await page.goto(url);
    await page.locator('.recap').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    if(id==='different-round'){
      await expect(page.locator('.recap-chibi')).toHaveAttribute('src',/thalla-eliminated/);
      await page.reload();
      await expect(page.locator('.recap-chibi')).toHaveAttribute('src',/thalla-eliminated/);
    }else{
      await expect(page.locator('.recap-chibi')).toHaveCount(0);
      if(id==='unknown')await expect(page.locator('.recap-art img')).toHaveCount(0);
      else await expect(page.locator('.recap-portrait')).toHaveAttribute('src',new RegExp('/'+id+'/'));
    }
    await assertImagesLoaded(page);
    await captureScreenshot(page,folder,'hero-'+id+'.png',{fullPage:false,description:'Run identity fixture '+id});
    console.log('hero',id,'PASS');
  }
}
