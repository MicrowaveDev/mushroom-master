import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs';
import {mushrooms,artifacts,STARTER_PRESETS} from '../../../app/server/game-data.js';
import {messages} from '../../../web/src/i18n.js';
import {replayPortraitConfig} from '../../../web/src/replay-portrait-config.js';
import {captureScreenshot,assertImagesLoaded,assertNoHorizontalOverflow} from '../../../tests/game/screenshot-capture.js';
const dir='.agent/tasks/home-field-h1/raw';
const target=dir+'/'+(process.argv[2]||'frames');
assert(!existsSync(target));
mkdirSync(target);
const labels={};
for(const l of ['ru','en'])labels[l]=Object.fromEntries(['starterPreset','characters','roster','close'].map(k=>[k,messages[l][k]]));
const heroes=mushrooms.map(({id,name,baseStats,imagePath,passive,active})=>({
 id,name,baseStats,imagePath,passive,active,position:replayPortraitConfig(id).imagePosition,
 kit:STARTER_PRESETS[id].map(id=>({id,name:artifacts.find(a=>a.id===id).name}))
}));
const catalog='const heroes='+JSON.stringify(heroes)+',labels='+JSON.stringify(labels);
if(existsSync(dir+'/catalog.js'))assert.equal(readFileSync(dir+'/catalog.js','utf8'),catalog);
else writeFileSync(dir+'/catalog.js',catalog);
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const results=[];
try{
for(const lang of ['ru','en'])for(const mobile of [true,false]){
 const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
 const page=await browser.newPage({viewport,hasTouch:mobile});
 const click=async b=>mobile?b.tap():b.click();
 const geometry=async()=>{
   await assertImagesLoaded(page);
   await assertNoHorizontalOverflow(page);
   return page.evaluate(()=>{
     const controls=[...document.querySelectorAll('button')].filter(b=>b.offsetWidth);
     const rect=b=>b.getBoundingClientRect();
     const boxes=controls.map(rect);
     for(const [i,b] of boxes.entries()){
       const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
       if(b.width<44||b.height<44||b.top<0||b.bottom>innerHeight||b.left<0||b.right>innerWidth||
          !controls[i].contains(hit)||boxes.slice(i+1).some(a=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
          throw Error(controls[i].outerHTML+JSON.stringify(b));
     }
     if(main.scrollWidth>main.clientWidth||scrollY||document.querySelectorAll('dialog[open]').length!==1)throw Error('overflow or modal');
     return {panel:rect(panel),minHit:Math.min(...boxes.flatMap(b=>[b.width,b.height])),buttons:boxes.length,scroll:main.scrollHeight-main.clientHeight};
   });
 };
 for(const scene of ['field','prep','fight'])for(const style of ['wood','night','mint']){
   const base=lang+'-'+(mobile?'mobile':'desktop')+'-'+scene;
   const name=base+'-'+style;
   console.log(name);
   const before=JSON.parse(readFileSync(dir+'/scenes/'+base+'.json'));
   assert.deepEqual(before.viewport,viewport);
   assert(!before.overflowX&&!before.document.scrollY&&!before.brokenImages.length&&!before.rawStatusTokens.length);
   await page.goto(new URL('./index.html?'+new URLSearchParams({lang,scene,style}),import.meta.url).href);
   await page.evaluate(()=>document.fonts.ready);
   const metrics=await geometry();
   assert.equal(metrics.buttons,8);
   assert.equal(metrics.scroll,0);
   assert.equal(await page.locator('figcaption').innerText(),heroes[0].name[lang]);
   assert.equal(await page.locator('#scene').getAttribute('src'),'raw/scenes/'+base+'.png');
   const description=style+' · '+labels[lang].roster+' · '+heroes[0].name[lang]+' · '+before.description;
   await captureScreenshot(page,target,name+'.png',{fullPage:false,description});
   const after=JSON.parse(readFileSync(target+'/'+name+'.json'));
   assert(!after.overflowX&&!after.document.scrollY&&!after.brokenImages.length&&!after.rawStatusTokens.length);
   const order=[];
   assert.equal(await page.evaluate(()=>document.activeElement.id),"heading");
   await page.keyboard.press("Tab");
   for(let i=0;i<8;i++){
     order.push(await page.evaluate(()=>document.activeElement.value||document.activeElement.id));
     if(i<7)await page.keyboard.press('Tab');
   }
   assert.deepEqual(order,['closeStudy',...heroes.map(m=>m.id),'details']);
   await click(page.locator('#details'));
   assert(await page.locator('aside').isVisible());
   await geometry();
   await click(page.locator('#details'));
   const entry={name,metrics,order};
   if(mobile){
     await page.emulateMedia({reducedMotion:'reduce'});
     await page.setViewportSize({width:375,height:667});
     await page.addStyleTag({content:'dialog{--tg-safe-area-inset-top:32px;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:24px}'});
     entry.short=await geometry();
     if(scene==="field")await captureScreenshot(page,target,name+"-short.png",{fullPage:false,description:description+" · resized overlay, cropped frozen scene, safe insets 56 and 24"});
     assert(entry.short.panel.top>=56&&entry.short.panel.bottom<=643);
     for(const m of heroes){
       await click(page.locator('button[value="'+m.id+'"]'));
       assert.equal(await page.locator('figcaption').innerText(),m.name[lang]);
       await geometry();
     }
     await page.evaluate(()=>portrait.src='missing.png');
     await page.locator('#portrait').waitFor({state:'hidden'});
     assert(await page.locator('figcaption').isVisible());
     await click(page.locator('nav button').first());
     await geometry();
     await click(page.locator('#closeStudy'));
     await page.setViewportSize(viewport);
     await page.emulateMedia({reducedMotion:'no-preference'});
   }else await page.keyboard.press('Escape');
   assert.equal(await page.locator('dialog[open]').count(),0);
   results.push(entry);
 }
 await page.close();
}
assert.equal(results.length,36);
writeFileSync(target+'/checks.json',JSON.stringify(results,null,2));
}finally{await browser.close()}
