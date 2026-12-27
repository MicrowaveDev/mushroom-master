import { expect } from '@playwright/test';
import { api, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

export async function checkSurfaces(page, request, sessionKey, lang, folder, current) {
  await page.addInitScript(({ sessionKey, lang }) => {
    localStorage.setItem('sessionKey', sessionKey);
    localStorage.setItem('mushroomPreferredLang', lang);
    window.Telegram = { WebApp: { BackButton: {
      show() {}, hide() {}, onClick(fn) { window.back = fn; }, offClick() { window.back = null; }
    } } };
  }, { sessionKey, lang });
  async function capture(surface, title, controls) {
    await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:16px; --tg-safe-area-inset-bottom:10px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }'});
    await expect(page.locator('html')).toHaveAttribute('lang',lang);
    expect(new URL(page.url()).search).toBe('');
    for (const [width,height,scale] of [[348,620],[375,667],[390,844],[1280,800],[1280,900],[1440,900],[348,620,125]]) {
      await page.setViewportSize({ width, height });
      if (scale) await page.addStyleTag({content:'html { font-size:125% !important }'});
      await page.evaluate(async () => { await document.fonts.ready; });
      if (surface === 'arena') {
        // Two layout frames per resize, independent of screenshot latency.
        await page.clock.runFor(34);
        await expect(page.getByTestId('replay-rewards')).toHaveCount(0);
      } else {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      }
      await assertImagesLoaded(page);
      if (current) await assertNoHorizontalOverflow(page);
      const name = [lang,surface,width,height,scale||100].join('-');
      const boxes = await page.locator(controls).evaluateAll(nodes => nodes.map(el => {
        const { x,y,right,bottom,width,height } = el.getBoundingClientRect();
        return { x,y,right,bottom,width,height,hit:el.contains(document.elementFromPoint(x+width/2,y+height/2)) };
      }));
      console.log(name, JSON.stringify(boxes));
      await captureScreenshot(page,folder,name+'.png',{fullPage:false,preserveScroll:true,description:name});
      if (current) {
        await expect(page.locator(title)).toHaveCSS('font-family',/Woodland Alegreya/);
        expect(boxes.length).toBe({ menu:12, workshop:3, arena:5 }[surface]);
        if (surface === 'workshop') {
          const prices = page.locator('.shop-item-price');
          await expect(prices).toHaveCount(5);
          const footer = await page.locator('.workshop-actions').boundingBox();
          for (const price of await prices.all()) {
            const rect = await price.boundingBox();
            expect(rect.y + rect.height, name).toBeLessThanOrEqual(footer.y);
          }
        }
        if (surface === 'arena') {
          const bags = page.locator('.arena-bags-toggle');
          // A supported pair gets the icon panel. Other solo opponents keep the text controls.
          if (await page.locator('.arena-full').count()) {
            await expect(bags).toHaveAccessibleName(lang === 'en' ? 'Backpacks' : 'Рюкзаки');
            await expect(bags).toHaveAttribute('aria-haspopup', 'dialog');
            await expect(bags.locator('img')).toBeVisible();
          } else {
            await expect(bags).toHaveText(lang === 'en' ? 'Backpack' : 'Рюкзак');
          }
          const label = await bags.evaluate(button => {
            const range = document.createRange();
            range.selectNodeContents(button);
            const text = range.getBoundingClientRect();
            const box = button.getBoundingClientRect();
            return {
              lines: range.getClientRects().length,
              fits: text.left >= box.left && text.right <= box.right &&
                text.top >= box.top && text.bottom <= box.bottom,
              textWidth: text.width, buttonWidth: box.width
            };
          });
          console.log(name, 'backpack', JSON.stringify(label));
          expect(label, name).toMatchObject({ lines: 1, fits: true });
          const portraits = page.locator('.arena .fighter-portrait');
          await expect(portraits).toHaveCount(2);
          for (const portrait of await portraits.all()) {
            await expect(portrait).toHaveCSS('background-color', 'rgb(250, 244, 223)');
            await expect(portrait).toHaveCSS('opacity', '1');
          }
        }
        for (const [i,b] of boxes.entries()) {
          expect(b.hit).toBe(true);
          expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(surface === 'arena' ? 46 : 44);
          expect(b.y).toBeGreaterThanOrEqual(16);
          expect(b.bottom).toBeLessThanOrEqual(height-10);
          for (const c of boxes.slice(i+1)) {
            expect(b.right<=c.x || c.right<=b.x || b.bottom<=c.y || c.bottom<=b.y).toBe(true);
          }
        }
      }
    }
  }
  await page.goto('/home');
  const menu = page.getByTestId('field-menu');
  await menu.tap();
  const close = page.locator('.field-index > header button');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('home-field-classic')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  if (current) await expect(page.getByTestId('field-logout')).toHaveAccessibleName(lang === 'en' ? 'Log out' : 'Выйти');
  await capture('menu','.field-index > header h2','.field-index button:visible');
  // Stress the real menu grid without adding test copy to the product.
  const label = page.getByTestId('field-shop');
  await label.evaluate(el => { el.lastChild.textContent = el.textContent.repeat(4); });
  await assertNoHorizontalOverflow(page);
  expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  await captureScreenshot(page, folder, lang+'-long.png', { fullPage:false, description:'Synthetic long label, 125%' });
  await page.evaluate(() => window.back());
  await expect(menu).toBeFocused();
  await menu.press('Enter');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.press('Enter');
  await expect(close).toBeFocused();
  await page.goBack();
  await expect(menu).toBeFocused();
  const run = await api(request,sessionKey,'/api/game-run/start','POST',{mode:'solo'});
  await api(request,sessionKey,'/api/dev/game-run/'+run.id+'/force-shop','POST',{
    artifactIds:['mycelium_vine','trefoil_sack','birchbark_hook','root_shell','burning_cap']
  });
  await page.goto('/prep');
  await waitForPrepReady(page);
  await capture('workshop','.workshop-title h2','.prep-ready-btn,.recipe-trigger,.workshop-menu-trigger');
  await page.setViewportSize({width:390,height:844});
  await page.addStyleTag({content:'html { font-size:100% !important }'});
  // Freeze before Ready schedules replay autoplay. Otherwise a fast battle
  // can end under the seven captures and the result sheet covers the controls.
  const start = Date.now();
  await page.clock.install({ time: new Date(start - 60000) });
  await page.clock.pauseAt(new Date(start));
  await page.locator('.prep-ready-btn').tap();
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  try {
    await capture('arena','.arena h1','.arena-log-toggle,.arena-bags-toggle,.arena .replay-speed-btn');
  } finally {
    await page.clock.resume();
  }
}
