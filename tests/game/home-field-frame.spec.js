import { test, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { frameServer } from './frame-server.js';

import { evidencePath } from './evidence-path.js';
import { captureScreenshot } from './screenshot-capture.js';
const output = process.env.FRAME_OUTPUT;
const sizes = [[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900]];
const ids = { C:'frame.mushroom_edge', A:'frame.mycelium', B:'frame.amber_leaves' };
let server;
test.use({ hasTouch:true });
test.beforeAll(async () => {
  server = await frameServer();

});
test.afterAll(async () => server?.close());

async function inspect(page, name, save) {
  const data = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const get = s => document.querySelector(s);
    const box = e => e.getBoundingClientRect().toJSON();
    const panel = get('.recap');
    const hero = get('.recap-art img');
    const face = box(hero);
    const title = get('h2');
    const controls = [...document.querySelectorAll('.run-complete-action,select,[role=status] button')].map(el=>{
      const b = box(el);
      return { ...b, label:el.selectedOptions?.[0].text || el.innerText,
        hit:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
        overflow:el.scrollWidth-el.clientWidth };
    });
    const corners = [...document.querySelectorAll('.recap-trim.loaded img')].map((image,i)=>{
      const b = box(image);
      // Test painted pixels. Most of each corner's bounding box is transparent.
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(b.width);
      canvas.height = Math.ceil(b.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let covered = 0, painted = 0;
      for (let j=3;j<pixels.length;j+=4) {
        if (pixels[j]<32) continue;
        painted++;
        const n = Math.floor(j/4);
        const x = i ? b.right-n%canvas.width : b.left+n%canvas.width;
        const y = b.top+Math.floor(n/canvas.width);
        const el = document.elementFromPoint(x,y);
        // Keep the central half of the illustration clear, including head and shoulders.
        if (y>face.top+4 && y<face.bottom && Math.abs(x-face.left-face.width/2)<face.width/4) covered++;
        if (el?.closest('button,select,h2,.run-end-reason')) covered++;
      }
      return { ...b, painted, covered, pointer:getComputedStyle(image).pointerEvents };
    });
    return { width:innerWidth,height:innerHeight,lang:document.documentElement.lang,
      zoom:getComputedStyle(document.documentElement).fontSize, panel:box(panel), title:box(title),
      text:panel.innerText, hero:box(hero), src:hero.getAttribute('src'), controls, corners,
      art:get('.recap-trim.loaded')?.dataset.art, selected:get('select').value,
      overflow:document.documentElement.scrollWidth-innerWidth,
      backgrounds:['::before','::after'].map(p=>getComputedStyle(get('main'),p).backgroundImage),
      animations:panel.getAnimations({subtree:true}).length };
  });
  if (output && save) {

    await captureScreenshot(page, null, name+'.png', { metrics: data, preserveScroll: true, fullPage: false });
  }
  const { panel, controls, corners, width, height } = data;
  assert.equal(data.overflow,0,name);
  assert.equal(data.animations,0,name);
  assert.ok(data.backgrounds.every(s=>s.includes('forest')&&!/lantern|mushroom_cluster/.test(s)));
  assert.ok(data.hero.width>0 && data.title.height>0);
  assert.ok(controls.length>=3);
  for (const b of controls) assert.ok(b.hit && b.height>=44 && b.width>=44 && b.bottom<=height-6
    && b.left>=6 && b.right<=width-6 && b.overflow<=1,name+JSON.stringify(b));
  for (const [i,c] of corners.entries()) {
    assert.ok(c.left>=0 && c.right<=width && c.top>=0 && c.top<panel.top && c.bottom<controls[0].top,name);
    assert.ok(Math.abs(i ? c.right-panel.right : c.left-panel.left)<=6.1,name);
    assert.ok(c.painted>50 && c.covered===0 && c.pointer==='none',name+JSON.stringify(c));
  }
  return data;
}

for (const lang of ['ru','en']) test('[Req 14-I] local recap frames '+lang,async ({page})=>{
  test.setTimeout(180000);
  page.setDefaultTimeout(6000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const errors = [], rows = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{ errors.push(route.request().url()); return route.abort(); });
  await page.addInitScript(()=>{
    const handlers = new Set();
    window.Telegram = { WebApp:{ BackButton:{
      show(){}, hide(){}, onClick(fn){handlers.add(fn);}, offClick(fn){handlers.delete(fn);}
    } } };
    window.back = ()=>handlers.forEach(fn=>fn());
  });
  await page.goto(server.resolvedUrls.local[0]+lang);
  const opener = page.locator('main > button'), choice = page.locator('select');
  const close = page.locator('.secondary'), next = page.locator('.primary');
  const loaded = art=>page.locator('.recap-trim.loaded[data-art='+art+']').waitFor();
  const open = async ()=>{
    await opener.tap();
    await loaded('C');
    await expect(close).toBeFocused();
    await expect(choice).toHaveValue(ids.C);
  };
  await open();
  for (const exit of [()=>page.evaluate(()=>window.back()),()=>page.goBack(),()=>close.tap()]) {
    for (let step=0;step<6 && !await choice.evaluate(el=>el===document.activeElement);step++)
      await page.keyboard.press('Tab');
    await expect(choice).toBeFocused();
    await choice.selectOption(ids.A);
    await loaded('A');
    assert.ok(await choice.evaluate(el=>getComputedStyle(el).outlineStyle!=='none'));
    await exit();
    await expect(opener).toBeFocused();
    await open();
  }
  const delayed = '**/frames/B.png*';
  let resume;
  const gate = new Promise(resolve=>{resume=resolve;});
  await page.route(delayed,async route=>{await gate; await route.continue();});
  await choice.selectOption(ids.B);
  await expect(page.locator('.recap-trim')).toBeHidden();
  await page.locator('.recap-stats').press('Enter');
  await expect(page.locator('.recap-breakdown')).toBeVisible();
  resume();
  await loaded('B');
  await page.unroute(delayed);
  await page.locator('.recap-stats').press('Enter');
  for (const [width,height] of output ? sizes : [sizes[0],sizes.at(-1)]) {
    await page.setViewportSize({width,height});
    for (const stress of [false,true]) {
      const prefix = lang+'-'+width+'x'+height+(stress?'-large':'');
      await page.evaluate(large=>{
        document.documentElement.style.cssText = large
          ? 'font-size:125%!important;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px' : '';
      },stress);
      for (const tone of ['cleared','eliminated','ended']) {
        await page.waitForSelector('.run-complete-screen--'+tone);
        await expect(page.locator('.reward-values b')).toHaveText(tone==='ended'?['0','0']:['+12','+3']);
        await expect(page.locator('.run-season-points-value')).toHaveText(tone==='cleared'?'17':'0');
        await page.locator('.recap-art img').evaluate(img=>img.decode());
        if (stress) await page.locator('.recap-stats').evaluate(el=>el.textContent+=' · '+el.textContent);
        if (tone==='ended') await expect(page.locator('.run-achievements-empty-title')).toBeVisible();
        const states = tone==='ended' ? ['closed','stats'] : ['closed','awards','stats'];
        for (const state of states) {
          const toggle = page.locator('.recap-'+state);
          if (state!=='closed') {
            await toggle.tap();
            await expect(toggle).toHaveAttribute('aria-expanded','true');
            await expect(page.locator(state==='stats'?'.recap-breakdown':'.run-achievements')).toBeInViewport();
          }
          let axis;
          for (const art of Object.keys(ids)) {
            await choice.selectOption(ids[art]);
            await loaded(art);
            const name = [prefix,tone,state,art].join('-');
            const save = (tone==='cleared' && state==='closed' && art==='C')
              || ([348,390,1440].includes(width) && stress===(width===348) &&
                (state==='closed' || art===('cleared'===tone?'A':'B')));
            const data = await inspect(page,name,save);
            assert.equal(data.art,art);
            assert.equal(data.corners.length,2);
            assert.equal(data.selected,ids[art]);
            if (stress) assert.ok(data.panel.top>=49 && data.controls[2].bottom<=height-18 && data.zoom==='20px',name);
            const layout = [data.panel,data.hero,data.title,data.controls[0],data.controls[1]];
            if (axis) assert.deepEqual(layout,axis,name);
            axis = layout;
            rows.push({name,top:data.panel.top,art,src:data.src,save});
          }
          if (state!=='closed') {
            await toggle.tap();
            await expect(toggle).toHaveAttribute('aria-expanded','false');
          }
        }
        await next.tap();
      }
      await page.waitForSelector('.recap-chibi');
      await choice.selectOption(ids.C);
      await loaded('C');
      const pattern = '**/frames/*.png*';
      await page.route(pattern,route=>route.request().url().includes('/A.png') ? route.abort() : route.continue());
      await choice.selectOption(ids.A);
      await page.locator('[role=status] button').waitFor();
      await loaded('C');
      await expect(choice).toHaveValue(ids.A);
      await inspect(page,prefix+'-fallback',width===390 && stress);
      await choice.selectOption(ids.C);
      await loaded('C');
      await page.unroute(pattern);
      await page.route(pattern,route=>route.abort());
      await choice.selectOption(ids.B);
      await expect(page.locator('.recap-trim')).toHaveCount(0);
      await expect(choice).toHaveValue(ids.B);
      await inspect(page,prefix+'-plain',width===348 && stress);
      await page.unroute(pattern);
      await page.locator('[role=status] button').tap();
      await loaded('B');
      await expect(choice).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
      await open();
    }
  }
  assert.deepEqual(errors,[]);
  if (output) fs.writeFileSync(evidencePath(lang+'-matrix.json'),JSON.stringify(rows,null,2));
});

for (const lang of ['ru','en']) test('[Req 12, 14-I] compact recap keeps details above actions '+lang,async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:348,height:620});
  await page.goto(server.resolvedUrls.local[0]+lang+'#live');
  await page.addStyleTag({content:':root{font-size:125%!important;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'});
  await page.locator('main > button').tap();
  for (const tone of ['cleared','eliminated']) {
    await page.waitForSelector('.run-complete-screen--'+tone+' .recap-chibi');
    await page.evaluate(()=>document.fonts.ready);
    await expect(page.locator('.reward-values b')).toHaveText(['+12','+3']);
    for (const selector of ['.recap-stats','.recap-awards','.recap-replay','.primary','.secondary']) {
      await expect(page.locator(selector)).toBeInViewport({ratio:1, timeout:2500});
    }
    await page.locator('.recap-stats').tap();
    await expect(page.locator('.recap-breakdown')).toBeInViewport();
    await page.locator('.recap-stats').press('Enter');
    await page.locator('.primary').tap();
  }
});
