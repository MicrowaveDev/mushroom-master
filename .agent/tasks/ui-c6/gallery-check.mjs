import {chromium,expect} from '@playwright/test'
import puppeteer from 'puppeteer'
const browser=await chromium.launch({executablePath:puppeteer.executablePath()})
try{
 const page=await browser.newPage()
 await page.goto(new URL('./raw/gallery.html',import.meta.url).href)
 await page.locator('input').fill('348 shop ru')
 const hits=await page.locator('main figure:visible').count()
 if(!hits)throw Error('filter empty')
 for(const width of [348,1440]){
  await page.setViewportSize({width,height:900})
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
  console.log({width,hits,overflow})
  expect(overflow).toEqual(0)
 }
}finally{await browser.close()}
