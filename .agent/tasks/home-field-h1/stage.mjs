import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {artifacts} from '../../../app/server/game-data.js';
import {messages} from '../../../web/src/i18n.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
const raw='.agent/tasks/home-field-h1/raw';
const out=raw+'/'+(process.argv[2]||'standalone');
mkdirSync(out);
const words={};
for(const l of ['ru','en'])words[l]=Object.fromEntries('round wins lives coins ready abandonRun refreshShop shop storage backpack battleSpeed'.split(' ').map(k=>[k,messages[l][k]]));
const offers=['rustbone_key','ash_library_urn','spore_needle','entropy_scepter_tip','sound_eater_velvet'].map(id=>{
 const {name,width,height,price}=artifacts.find(a=>a.id===id);
 return {id,name,width,height,price};
});
writeFileSync(raw+'/market.js','const offers='+JSON.stringify(offers)+',words='+JSON.stringify(words));
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const results=[];
try{
 for(const lang of ['ru','en'])for(const mobile of [true,false]){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const page=await browser.newPage({viewport,hasTouch:mobile});
  for(const scene of ['prep','fight'])for(const style of ['wood','night','mint']){
   const name=lang+'-'+(mobile?'mobile':'desktop')+'-'+scene+'-'+style;
   const prep=scene==='prep';
   console.log(name);
   await page.goto(new URL('./stage.html?'+new URLSearchParams({lang,scene,style}),import.meta.url).href);
   await page.evaluate(()=>document.fonts.ready);
   await assertImagesLoaded(page);
   assert(!await page.locator('dialog,canvas').count());
   if(prep){
     assert.equal(await page.locator('.grid i').count(),36);
     assert.equal(await page.locator('i.open').count(),9);
     assert.equal(await page.locator('.grid img').count(),2);
     assert.deepEqual(await page.locator('.offers b').allTextContents(),offers.map(a=>'🪙 '+a.price));
     assert.equal(await page.locator('#ready').innerText(),words[lang].ready);
   }else{
     assert.deepEqual(await page.locator('meter').evaluateAll(ms=>ms.map(m=>[m.value,m.max])),[[100,100],[72,85]]);
     assert.equal(await page.locator('.duel img').count(),2);
     assert.equal(await page.locator('.event strong').innerText(),'−13 HP');
   }
   for(const short of mobile?[false,true]:[false]){
     if(short){
       await page.setViewportSize({width:375,height:667});
       await page.emulateMedia({reducedMotion:'reduce'});
       await page.addStyleTag({content:'body{--tg-safe-area-inset-top:32px;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:24px}'});
     }
     await assertNoHorizontalOverflow(page);
     const metrics=await page.evaluate(short=>{
       const box=e=>e.getBoundingClientRect();
       const buttons=[...document.querySelectorAll('button')];
       const parts=[...document.querySelectorAll('header,.pack,.market,.duel,.event,footer')];
       const collisions=els=>els.map(box).some((a,i,all)=>all.slice(i+1).some(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom));
       for(const b of buttons){
         const r=box(b);
         if(r.width<44||r.height<44||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error(b.outerHTML);
       }
       const panel=box(document.querySelector('main'));
       if(collisions(buttons)||collisions(parts)||panel.top<(short?56:0)||panel.bottom>innerHeight-(short?24:0)||scrollY||document.body.innerText.includes('undefined'))throw Error(JSON.stringify(panel));
       return {panel,order:buttons.map(b=>b.id||b.dataset.item||b.innerText),minHit:Math.min(...buttons.flatMap(b=>[box(b).height,box(b).width]))};
     },short);
     const shot=name+(short?'-short':'');
     const description=style+(prep?' [Req 2-A, 4-D] standalone workshop, starter bag, storage, five offers, Ready':' [Req 13-E] standalone arena, Thalla vs Morga, illustrative hit, HP, speed and log');
     await captureScreenshot(page,out,shot+'.png',{fullPage:false,description});
     results.push({shot,...metrics});
   }
   const buttons=page.locator('button');
   for(let i=0;i<await buttons.count();i++){
     await page.keyboard.press('Tab');
     assert(await buttons.nth(i).evaluate(el=>el===document.activeElement));
   }
   if(prep)assert((await page.locator('output').innerText()).includes(offers.at(-1).name[lang]));
   else {
     await page.locator('.speed button').last().click();
     assert.equal(await page.locator('.speed [aria-pressed=true]').innerText(),'8×');
   }
   await page.setViewportSize(viewport);
   await page.emulateMedia({reducedMotion:'no-preference'});
  }
  await page.close();
 }
 assert.equal(results.length,36);
 writeFileSync(out+'/checks.json',JSON.stringify(results,null,2));
}finally{await browser.close()}
