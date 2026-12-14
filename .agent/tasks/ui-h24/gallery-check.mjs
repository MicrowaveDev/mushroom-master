import puppeteer from 'puppeteer';
import {chromium,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try{
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.goto(pathToFileURL('.agent/tasks/ui-h24/raw/gallery.html').href);
for(const width of [348,1440]){
 await page.setViewportSize({width,height:900});
 await page.locator('#section').selectOption({label:'Восстановление'});
 await page.locator('#width').selectOption({label:String(width)});
 await page.locator('#query').fill('ru-12-recap');
 await expect(page.locator('figure')).toHaveCount(2);
 await page.locator('figure img').first().evaluate(im=>im.decode());
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log(width,await page.locator('output').innerText());
 await page.locator('#query').fill('');
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
