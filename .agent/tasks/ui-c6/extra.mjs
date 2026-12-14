import {attach} from './probe.mjs';
import {walk} from './focus.mjs';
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
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_FORCE_FALLBACK:'false',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/c6-extra-'+job+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
const root='tmp/closed-pilot/dist';
const app=express();
app.use(express.static(root));
app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
app.use(backend);
const server=app.listen(4626,'127.0.0.1');
await once(server,'listening');
const baseURL='http://127.0.0.1:'+server.address().port;
const runs=[[348,620],[375,667],[390,844],[1280,900],[1440,900]];
try {
 for(const lang of ['ru','en']){
  const page=await browser.newPage({baseURL,hasTouch:true,reducedMotion:'reduce',viewport:{width:348,height:620}}); attach(page);
  page.setDefaultTimeout(9000);
  // Isolate slow screenshot encoding from the interaction timeout.
  const saveFrame=async (name,options)=>{
    page.setDefaultTimeout(60000);
    try { await captureScreenshot(page,folder,name,options); }
    finally { page.setDefaultTimeout(9000); }
  };
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {sessionKey}=await createSession(page.request,{tutorialEnabled:false,lang,telegramId:26260+Number(lang==='ru')});
  await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(({sessionKey,lang})=>{
    window.Telegram={WebApp:{BackButton:{
      onClick(fn){window.back=fn}, offClick(){window.back=null}, show(){}, hide(){}
    }}};
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
  },{sessionKey,lang});
  const settle=async()=>{await page.waitForTimeout(300);await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))}
  const id=k=>page.getByTestId(k)
  const shot=async label=>{
   await page.waitForTimeout(260)
   await assertNoHorizontalOverflow(page)
   await saveFrame(lang+'-'+label+'.png',{fullPage:false,preserveScroll:true,description:label})
  }
  const scale=async()=>page.evaluate(()=>{
    document.documentElement.style.fontSize='125%'
    for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
      document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px')
  })
  await page.route('**/api/bootstrap',async r=>{
    const response=await r.fetch(),json=await response.json()
    json.data.wallet.balances.soft_coin=12345
    json.data.progression.thalla.progressionCurrency=12345
    await r.fulfill({response,json})
  })
  await page.goto('/home')
  await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false')
  await scale()
  await shot('before-wallet')
  await id('field-notifications').tap()
  await page.locator('.home-empty-hint').waitFor()
  await page.locator('dialog[open]>header button').tap()
  await expect(id('field-notifications')).toBeFocused()
  for (const ms of [0,50,100,300]){
   await page.waitForTimeout(ms)
   console.log('RETURN',lang,ms,await page.evaluate(()=>{
    const a=document.querySelector('.field-main'),b=a.getBoundingClientRect()
    return [getComputedStyle(document.querySelector('.field-hud')).opacity,a.innerText,a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]
   }))
  }
  await shot('return')
  await id('field-wallet').tap()
  await id('wallet-skins').waitFor()
  await settle();await walk(page,folder,lang+'-wallet',7)
  await id('wallet-skins').tap()
  await page.locator('.catalog-view').first().waitFor()
  await shot('store')
  await page.locator('.catalog-view').first().tap()
  await settle();await walk(page,folder,lang+'-preview',3)
  await page.keyboard.press('Escape')
  const buy=page.locator('[data-skin][aria-disabled=false]').first()
  await buy.tap()
  await id('wallet-confirm').waitFor()
  await settle();await walk(page,folder,lang+'-confirm',3)
  await page.evaluate(()=>window.back())
  await expect(buy).toBeFocused()
  await shot('cancel')
  await page.keyboard.press('Escape')
  await expect(id('wallet-skins')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(id('field-wallet')).toBeFocused()
  await shot('after-wallet')
  await api(page.request,sessionKey,'/api/game-run/start','POST',{mode:'solo'})
  await page.goto('/prep',{waitUntil:'networkidle'})
  await id('workshop-menu').waitFor()
  await scale()
  await shot('before-menu')
  const menu=id('workshop-menu')
  for(const name of ['settings','friends','abandon']){
   await menu.tap()
   await id('workshop-'+name).tap()
   await expect(page.getByRole('dialog')).toHaveCount(1)
   await settle();await walk(page,folder,lang+'-'+name,5)
   await page.keyboard.press('Escape')
   await expect(menu).toBeFocused()
  }
  await id('prep-book').tap()
  await id('book-portal_cut_sickle').waitFor()
  await shot('recipes')
  await id('book-portal_cut_sickle').tap()
  await shot('recipe')
  await id('book-collapse').tap()
  await expect(id('prep-book')).toBeFocused()
  await shot('folded')
  await id('prep-book').tap()
  await expect(page.locator('[data-testid=book-ingredients]:visible')).toBeVisible()
  await shot('reopened')
  assert.deepEqual(errors,[])
  console.log(lang,'PASS')
  await page.close()
 }
}finally{await browser.close();server.close()}
