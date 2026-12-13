import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import { frameServer } from '../../../tests/game/frame-server.js';
const base = '.agent/tasks/home-field-h18-1/raw/reference';
const server = await frameServer(true);
const browser = await chromium.launch({ executablePath:puppeteer.executablePath() });
try {
  fs.mkdirSync(base,{recursive:true});
  for (const lang of ['ru','en']) {
    const page = await browser.newPage({reducedMotion:'reduce'});
    page.on('pageerror',console.error);
    page.on('console',m=>{if(m.type()==='error') console.log(m.text())});
    await page.goto('http://127.0.0.1:4811/'+lang);
    await page.waitForSelector('.recap-chibi',{timeout:5000});
    await page.evaluate(()=>document.fonts.ready);
    for (const [width,height] of [[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const path = base+'/'+lang+'-'+width+'x'+height;
      const panel = page.locator('.recap');
      fs.writeFileSync(path+'.json',JSON.stringify({lang,width,height,box:await panel.boundingBox(),text:await panel.innerText()}));
      await page.screenshot({path:path+'.png'});
    }
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
