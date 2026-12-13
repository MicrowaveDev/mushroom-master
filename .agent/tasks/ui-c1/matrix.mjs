import { expect } from '@playwright/test';
import { api } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from '../../../tests/game/screenshot-capture.js';

export async function checkJournal(page, request, sessionKey, lang, folder, current) {
  await page.addInitScript(({sessionKey,lang}) => {
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
    window.Telegram = {WebApp:{BackButton:{onClick(fn){ window.back=fn; },offClick(){},show(){},hide(){}}}};
  },{sessionKey,lang});
  const call = (url,data) => api(request,sessionKey,url,'POST',data);
  for (let i=0;i<10;i++) {
    const run = await call('/api/game-run/start',{mode:'solo'});
    if (!i) await call('/api/game-run/'+run.id+'/ready',{});
    await call('/api/game-run/'+run.id+'/abandon',{});
  }
  const id = name => page.getByTestId(name);
  const dialog = page.getByRole('dialog');
  const long = lang==='ru'?'ХранительницаГлубокогоКольца Серебряная':'KeeperOfTheDeepestSilverRing Silverwood';
  for (const scale of [100,125]) {
    await page.route('**/api/bootstrap', async route=>{
      const response=await route.fetch(), json=await response.json();
      expect(json.data.homeField.enabled).toBe(true);
      Object.assign(json.data.player,{displayName:scale===125?long:'Grove',username:scale===125?'silverwood_grove_012345678901234':'grove'});
      Object.assign(json.data.season,{totalPoints:scale===125?24:22,peakPoints:41});
      await route.fulfill({response,json});
    },{times:1});
    await page.goto('/home');
    await expect(id('home-field-stage')).toHaveAttribute('aria-busy','false');
    await page.addStyleTag({content:':root {font-size:'+scale+'% !important; --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-content-safe-area-inset-right:4px}'});
    await id('field-menu').tap();
    await id('field-profile').tap();
    await expect(page.locator('html')).toHaveAttribute('lang',lang);
    for (const [width,height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]) {
      await page.setViewportSize({width,height});
      for (const tab of ['Overview','Season','Awards','History','Record']) {
        if (tab==='Record') await id('journal-list').locator('button').last().click();
        else await id('journal-'+tab).tap();
        if (tab==='Record') await expect(id('run-summary')).toBeVisible();
        const panel=dialog.locator('.field-panel:visible');
        await panel.locator('.field-scroll:visible').evaluate(n=>n.scrollTop=0);
        await page.evaluate(async()=>{await document.fonts.ready; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
        await assertImagesLoaded(page);
        expect(new URL(page.url()).search).toBe('');
        const name=[lang,width,height,scale,tab].join('-');
        const metrics=await panel.evaluate(el=>{
          const rect=el.closest('dialog').getBoundingClientRect();
          const issues=[];
          for (const n of [el,...el.querySelectorAll('*')]) {
            if (!n.clientWidth || !n.getClientRects().length) continue;
            if (n.scrollWidth>n.clientWidth+1) issues.push([n.tagName,n.className,n.innerText.slice(0,28),n.scrollWidth,n.clientWidth,getComputedStyle(n,'::after').lineHeight,getComputedStyle(n,'::after').flexBasis]);
            if (!n.matches('button,summary,select')) continue;
            const b=n.getBoundingClientRect(), s=n.closest('.field-scroll,.field-panel').getBoundingClientRect();
            if (b.height<44 || b.width<44) issues.push('target '+n.innerText);
            if (b.top>=s.top && b.bottom<=s.bottom && !n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) issues.push('blocked '+n.innerText);
          }
          return {issues,top:rect.top,bottom:innerHeight-rect.bottom,side:Math.min(rect.x,innerWidth-rect.right),text:el.innerText.slice(0,180)};
        });
        console.log(name,JSON.stringify(metrics));
        await captureScreenshot(page,folder,name+'.png',{fullPage:false,preserveScroll:true,description:name});
        if(current){
          await assertNoHorizontalOverflow(page);
          expect(metrics.issues,name).toEqual([]);
          expect(Math.min(metrics.top-34,metrics.bottom-22,metrics.side-14)).toBeGreaterThanOrEqual(0);
          if(tab==='Overview') {
            if(scale===125) await expect(panel.locator('h3').first()).toHaveText(long);
            await expect(panel.locator('#field-stats .field-values')).toBeInViewport({ratio:1});
            const axes=await panel.locator('#field-stats b').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().top));
            expect(new Set(axes).size).toBe(1);
          }
          if(tab==='Season') await expect(panel).toContainText(lang==='ru'?(scale===125?'1 очко':'3 очка'):(scale===125?'1 point':'3 points'));
          if(tab==='History') await expect(id('journal-list').locator('button')).toHaveCount(10);
        }
        if(tab==='Record'){
          await page.evaluate(()=>window.back());
          await expect(id('journal-list').locator('button').last()).toBeFocused();
        }
      }
    }
  }
}
