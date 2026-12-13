import {libraryLayout} from '../../../tests/game/library-layout.js';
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
assert(process.cwd().includes('/h15.')&&!existsSync('.env'));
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
    const {sessionKey}=await createSession(page.request,{});
    await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
    await page.addInitScript(({sessionKey,lang})=>{
      localStorage.setItem('sessionKey',sessionKey);
      localStorage.setItem('mushroomPreferredLang',lang);
      window.Telegram={WebApp:{BackButton:{show(){},hide(){},onClick(fn){window.back=fn},offClick(){window.back=null}}}};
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
      await page.route('**/api/wiki/home',async route=>{
        const response=await route.fetch(), json=await response.json();
        const entry=json.data.glossary.at(-1);
        entry.titleRu='Светящиеся грибы '+ 'Грибница'.repeat(4);
        entry.titleEn='Luminous fungi '+ 'Mycelium'.repeat(4);
        await route.fulfill({response,json});
      });
      const longName=(lang==='ru'?'Грибница':'Mycelium').repeat(4);
      await page.route('**/api/bootstrap',async route=>{
        const response=await route.fetch(),json=await response.json();
        json.data.artifacts.find(a=>a.id==='opening_bell_spore').name[lang]=longName;
        await route.fulfill({response,json});
      },{times:1});
      await page.goto('/home');
      await page.locator('[data-testid=home-field-stage][aria-busy=false]').waitFor();
      await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:4px;--tg-content-safe-area-inset-right:4px}'});
      await page.getByTestId('field-menu').tap();
      await page.getByTestId('field-wiki').tap();
      const filter=page.getByRole('combobox'),query=page.getByRole('searchbox'),thalla=page.getByTestId('book-thalla');
      await query.fill('thalla');
      await filter.selectOption('characters');
      for(const [width,height] of [[375,667],[348,620],[390,844],[1440,900]]){
        await page.setViewportSize({width,height});
        const shot=async label=>{
          assert.equal(page.url(),baseURL+'/home');
          await page.evaluate(()=>document.fonts.ready);
          const measured=await page.getByRole('dialog').evaluate(libraryLayout);
          measured.icons=await page.locator('.book-index:visible nav img').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().y));
          if(after && new Set(measured.icons).size>1)measured.issues.push('tab alignment');
          console.log(width,lang,label,JSON.stringify(measured));
          if(after)assert.deepEqual(measured.issues,[]);
          await assertImagesLoaded(page);
          await assertNoHorizontalOverflow(page);
          await captureScreenshot(page,folder,width+'-'+lang+'-'+label+'.png',{fullPage:false,description:job+' '+label});
        };
        await shot('library');
        if(after){
          assert.equal(await thalla.locator('small').count(),0);
          await glyphs(page,'dialog > header h2','Alegreya','700');
          await glyphs(page,'[data-testid=book-thalla] > span','Nunito','700');
        }
        await thalla.tap();
        await page.locator('.wiki-detail').waitFor();
        await shot('article');
        if(after)await glyphs(page,'.wiki-detail-summary','Nunito','500');
        await page.keyboard.press('Escape');
        await expect(thalla).toBeFocused();
        await expect(query).toHaveValue('thalla');
        await expect(filter).toHaveValue('characters');
        await query.fill('');
        await filter.selectOption('all');
        await shot('mixed');
        const list=page.locator('.book-list:visible'), last=list.locator('button').last();
        assert(new Set(await list.locator('small').allTextContents()).size>1);
        const enlarged=await page.addStyleTag({content:'html {font-size: 125% !important}'});
        await last.scrollIntoViewIfNeeded();
        await shot('long');
        const scroll=await list.evaluate(el=>el.scrollTop);
        assert(scroll>0);
        await last.tap();
        await page.locator('.wiki-detail').waitFor();
        if(width===375 || width===1440)await page.goBack();
        else await page.evaluate(()=>window.back());
        await expect(last).toBeFocused();
        assert.equal(await list.evaluate(el=>el.scrollTop),scroll);
        await filter.selectOption('characters');
        await shot('large');
        await enlarged.evaluate(el=>el.remove());
        await query.fill('thalla');
        await filter.selectOption('characters');
        await page.getByTestId('book-recipes').tap();
        const sickle=page.getByTestId('book-portal_cut_sickle');
        await shot('recipes');
        if(after){
          await glyphs(page,'[data-testid=book-portal_cut_sickle] > span','Nunito','700');
          await expect(sickle.locator('.book-mini')).toHaveCount(2);
        }
        await filter.selectOption('fusion');
        await query.fill('sporeblade');
        await sickle.tap();
        const paper=page.locator('.book-paper:visible');
        await paper.locator('h3').waitFor();
        await shot('recipe');
        if(after){
          await glyphs(page,'.book-paper[data-page=artifact] h3','Alegreya','700');
          await glyphs(page,'.book-paper[data-page=artifact] p','Nunito','500');
        }
        const part=paper.getByTestId('book-ingredients').getByRole('button').first();
        await part.tap();
        await paper.getByTestId('book-results').waitFor();
        await shot('ingredient');
        await page.evaluate(()=>window.back());
        await expect(part).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(sickle).toBeFocused();
        await expect(query).toHaveValue('sporeblade');
        await expect(filter).toHaveValue('fusion');
        await query.fill('xyzxyzxyz');
        await expect(list.getByRole('status')).toBeVisible();
        const zoom=await page.addStyleTag({content:'html {font-size:125% !important}'});
        await query.fill('');
        await shot('zoom');
        await query.fill(longName.slice(0,5));
        const row=page.getByTestId('book-opening_bell_spore');
        await expect(row).toContainText(longName);
        await shot('stress');
        await row.tap();
        await expect(paper.locator('h3')).toHaveText(longName);
        await shot('stressDetail');
        await page.goBack();
        await expect(row).toBeFocused();
        await zoom.evaluate(el=>el.remove());
        await query.fill('');
        await filter.selectOption('all');
        await page.getByTestId('book-wiki').tap();
        console.log(lang,width,'library article mixed and recipe chain PASS');
      }
      console.log(lang,fonts);
      assert(fonts.every(url=>url.startsWith(baseURL)));
      await page.getByTestId('book-recipes').tap();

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
        assert.equal(await page.locator('dialog,canvas,.field-book').count(),0);
        console.log(lang,flag,'Classic PASS');
      }
    } finally {await page.close();assert.deepEqual(errors,[])}
   }
  } finally {server.close()}
 }
} finally {await browser.close()}
async function standalone(page){
 await page.goto('/recipes');
 await page.locator('.recipes-screen').waitFor();
 assert.equal(await page.locator('.field-book').count(),0);
 await page.goto('/wiki');
 await page.locator('.wiki-entry-card').first().tap();
 await page.locator('.wiki-back-button').tap();
 await page.locator('.wiki-entry-card').first().waitFor();
 assert.equal(await page.locator('dialog,canvas').count(),0);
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
