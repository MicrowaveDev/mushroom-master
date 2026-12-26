import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import { fileURLToPath } from 'node:url';
const shots=fileURLToPath(new URL('./raw/route',import.meta.url));
test.use({viewport:{width:430,height:932},hasTouch:true});
test('Home gate, first Workshop and a duel on C2',async({page,request})=>{
  await resetDevDb(request);
  const { sessionKey }=await createSession(request,{});
  await api(request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(key=>localStorage.setItem('sessionKey',key),sessionKey);
  const seen=[], errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.url().includes('arena-cavern'))seen.push(req.url())});
  await page.route('**/api/bootstrap',async rt=>{
    const response=await rt.fetch(),json=await response.json();
    json.data.homeField.enabled=true;
    await rt.fulfill({response,json});
  });
  async function shot(name){
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
    await captureScreenshot(page,shots,name+'.png',{fullPage:false,description:'C2 '+name});
  }
  await page.goto('/home');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false',{timeout:15000});
  expect(seen).toHaveLength(0);
  await shot('field');
  const image=page.waitForResponse(r=>r.url().includes('arena-cavern'));
  await page.getByTestId('gate-arena').tap();
  await waitForPrepReady(page);
  const response=await image;
  expect(response.ok()).toBe(true);
  expect(await response.finished()).toBeNull();
  await page.waitForTimeout(300);
  await shot('workshop');
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  await page.locator('.arena-event').tap();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-paused','true');
  await shot('duel');
  expect(new Set(seen).size).toBe(1);
  expect(errors).toEqual([]);
  console.log('C2 requests:',seen);
});
