import { expect } from '@playwright/test';
import { api, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import { writeFileSync } from 'node:fs';

export async function checkWorkshop(page,request,sessionKey,lang,folder,current) {
  await page.addInitScript(({sessionKey,lang})=>{
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
    const handlers = new Set();
    window.Telegram={WebApp:{BackButton:{show(){},hide(){},onClick(fn){handlers.add(fn)},offClick(fn){handlers.delete(fn)}}}};
    window.back=()=>[...handlers].forEach(fn=>fn());
  },{sessionKey,lang});
  const run=await api(request,sessionKey,'/api/game-run/start','POST',{mode:'solo'});
  await api(request,sessionKey,'/api/dev/game-run/'+run.id+'/force-shop','POST',{
    artifactIds:['mycelium_vine','trefoil_sack','birchbark_hook','root_shell','burning_cap']
  });
  if (current) {
    const starts=[];
    page.on('request',req=>{ if(new URL(req.url()).pathname==='/api/game-run/start') starts.push(req.method()); });
    await page.setViewportSize({width:348,height:620});
    await page.goto('/home');
    await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
    await expect(page.locator('.field-dock .field-info')).toBeVisible();
    const bell=page.getByTestId('field-notifications');
    await bell.tap();
    await expect(page.locator('[data-page=notifications]')).toBeVisible();
    await page.evaluate(()=>window.back());
    await expect(bell).toBeFocused();
    await snap('panel',348,620,100);
    const action=page.getByTestId('field-action');
    if(lang==='ru') await action.tap();
    else await action.press('Enter');
    await waitForPrepReady(page);
    await expect(page.locator('.field-dock,canvas,dialog[open]')).toHaveCount(0);
    await expect(page.locator('.workshop')).toBeVisible();
    expect(starts).toEqual([]);
    console.log(lang,'C2-panel → same workshop, no new start',page.url());
  } else await page.goto('/prep');
  await waitForPrepReady(page);
  await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:16px; --tg-safe-area-inset-bottom:10px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }'});
  const dims=[[348,620],[375,667],[390,844],[1280,900],[1440,900]];
  async function snap(state,width,height,scale) {
    const name=[lang,state,width,height,scale].join('-');
    await page.setViewportSize({width,height});
    await page.evaluate(async scale=>{
      document.documentElement.style.fontSize=scale+'%';
      scrollTo(0,0);
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    },scale);
    if (state === 'details') await page.locator('.shop-item').first().evaluate(el=>el.scrollIntoView({block:'center'}));
    expect(new URL(page.url()).search).toBe('');
    await assertImagesLoaded(page);
    if(current) await assertNoHorizontalOverflow(page);
    const rects=await page.locator('.workshop :is(button,.run-hud-coins,.shop-item-price,.shop-item-visual,.cell,.container-item,.shop-item):visible').evaluateAll(nodes=>nodes.map(el=>{
      const {x,y,width,height,bottom,right}=el.getBoundingClientRect();
      const hit=document.elementFromPoint(x+width/2,y+height/2);
      return {test:el.dataset.testid,class:el.className,text:el.innerText,x,y,width,height,bottom,right,hit:el.contains(hit),target:hit?.className};
    }));
    await captureScreenshot(page,folder,name+'.png',{fullPage:false,preserveScroll:true,description:name});
    writeFileSync(folder+'/'+name+'.rect.json',JSON.stringify(rects,null,1));
    console.log(name);
    if (current && ['menu','long'].includes(state)) {
      const buttons=rects.filter(r=>r.test?.startsWith('workshop-')&&r.test!=='workshop-menu'||r.text==='×');
      expect(buttons).toHaveLength(5);
      for (const b of buttons) {
        expect(b.hit,name+JSON.stringify(b)).toBe(true);
        expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(44);
        expect(b.y).toBeGreaterThanOrEqual(16);
        expect(b.bottom).toBeLessThanOrEqual(height-10);
      }
    }
    if (!current || !['shop','place'].includes(state)) return;
    const title=await page.locator('.workshop-title h2').boundingBox();
    const balance=rects.find(r=>r.class.includes('run-hud-coins'));
    expect(title.x+title.width).toBeLessThanOrEqual(balance.x);
    expect(balance.right).toBeLessThanOrEqual(rects.find(r=>r.test==='workshop-menu').x);
    expect(await page.locator('.workshop').evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
    const footer = (await page.locator('.workshop-actions').boundingBox()).y;
    const targets=rects.filter(r=>!r.class.includes('occupied'));
    for (const r of targets) {
      expect(r.hit, name+JSON.stringify(r)).toBe(true);
      expect(r.y).toBeGreaterThanOrEqual(16);
      expect(r.bottom).toBeLessThanOrEqual(height-10);
      if(!/recipe-trigger|prep-ready-btn/.test(r.class)) expect(r.bottom,name+JSON.stringify(r)).toBeLessThanOrEqual(footer+.1);
    }
    const actions=targets.filter(r=>/workshop-menu-trigger|recipe-trigger|prep-ready-btn|offer-toggle|^link$|^shop-item |^container-item /.test(r.class)||r.test?.startsWith('workshop-'));
    for (const [i,a] of actions.entries()) {
      expect(Math.min(a.width,a.height),name+JSON.stringify(a)).toBeGreaterThanOrEqual(44);
      for(const b of actions.slice(i+1)) expect(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,name+JSON.stringify([a,b])).toBe(true);
    }
    const prices=targets.filter(r=>r.class==='shop-item-price');
    const icons=targets.filter(r=>r.class.includes('shop-item-visual'));
    expect(prices).toHaveLength(state==='shop'?5:0);
    expect(targets.filter(r=>r.class.includes('base-inv'))).toHaveLength(7);
    for (const [i,price] of prices.entries()) {
      expect(price.y).toBeGreaterThanOrEqual(icons[i].bottom-.1);
      expect(Math.abs(price.x+price.width/2-icons[i].x-icons[i].width/2)).toBeLessThan(2);
    }
    expect(actions).toHaveLength(state==='shop'?10:6);
  }
  for(const scale of [100,125]) for(const size of dims) await snap('shop',...size,scale);
  if(current) {
    await page.setViewportSize({width:348,height:620});
    const trigger=page.getByTestId('workshop-menu');
    const close=page.locator('.workshop-menu header button');
    await trigger.press('Enter');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('workshop-abandon')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    for(const size of dims) await snap('menu',...size,125);
    await page.evaluate(()=>window.back());
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await page.goBack();
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await page.getByTestId('workshop-notifications').evaluate(b=>b.append(' '+b.innerText.repeat(5)));
    await snap('long',348,620,125);
    expect(await page.getByTestId('workshop-notifications').evaluate(b=>b.scrollWidth<=b.clientWidth&&b.scrollHeight<=b.clientHeight)).toBe(true);
    let release;
    const pending=new Promise(resolve=>release=resolve);
    await page.route('**/api/friends/challenges',async route=>{await pending; await route.abort()},{times:1});
    await page.getByTestId('workshop-notifications').tap();
    await expect(page.locator('.grove [role=status]')).toBeVisible();
    await snap('loading',348,620,125);
    release();
    await expect(page.locator('.grove [role=alert]')).toBeVisible();
    await snap('error',348,620,125);
    await page.locator('.grove [role=alert] + button').click();
    await expect(page.locator('.grove')).toHaveAttribute('aria-busy','false');
    await expect(page.locator('.grove [role=alert], .grove-invite')).toHaveCount(0);
    await snap('empty',348,620,125);
    await page.evaluate(()=>window.back());
    await expect(trigger).toBeFocused();
  }
  await page.locator('.shop-item').first().click();
  await page.locator('.container-item').first().waitFor();
  for(const scale of [100,125]) for(const size of dims) await snap('place',...size,scale);

  if (!current) return;
  await page.setViewportSize({width:390,height:844});
  const row=await page.locator('.container-item[aria-pressed=true]').getAttribute('data-backpack-row-id');
  await page.locator('.artifact-inventory-grid [data-cell-x="3"][data-cell-y="0"]').tap();
  await expect(page.locator('.artifact-shop')).toBeVisible();
  const saved=async ()=>(await api(request,sessionKey,'/api/bootstrap')).activeGameRun.loadoutItems.find(r=>r.id===row);
  await expect.poll(saved).toMatchObject({x:3,y:0,active:true});
  await snap('manual',390,844,100);
  await page.locator('.offer-toggle').tap();
  const long=page.locator('.shop-item-name').first();
  await long.evaluate(el=>el.textContent=el.innerText.repeat(5));
  await snap('details',348,620,125);
  expect(await long.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1)).toBe(true);
  await page.route('**/api/bootstrap',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.data.homeField.forceFallback=true;
    await route.fulfill({response,json});
  });
  await page.reload();
  await waitForPrepReady(page);
  await expect(page.locator('.workshop,.workshop-menu-trigger')).toHaveCount(0);
  await expect(page.locator('.prep-actions .ghost')).toBeVisible();
  await expect(page.locator('.prep-ready-btn')).toBeVisible();
  console.log(lang,'Classic prep rollback PASS');
}
