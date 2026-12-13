import {chromium} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try {
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('./gallery.html',import.meta.url).href);
 const seen=new Set();
 for(let chapter=0;chapter<5;chapter++){
  await page.locator('select').selectOption({index:chapter});
  for(const width of [375,390,1440,0]){
   await page.locator('[data-width="'+width+'"]').click();
   await page.setViewportSize({width:width||1440,height:900});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const links=await page.locator('figure').evaluateAll(nodes=>nodes.map(n=>[n.querySelector('img').src,n.querySelector('figcaption a').href]));
   assert(links.length>0);
   for(const [url,json] of links){
    if(width)assert(url.includes('/'+width+'/'));
    assert.equal(url.replace('.png','.json'),json);
    assert(fs.existsSync(new URL(url))&&fs.existsSync(new URL(json)));
    seen.add(url);
   }
  }
 }
 assert.deepEqual(errors,[]);
 assert.equal(seen.size,114);
 console.log(seen.size,'PNG and JSON pairs, five sections, four filters, no overflow PASS');
}finally{await browser.close()}
