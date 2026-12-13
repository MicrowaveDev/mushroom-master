import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = path.join(repoRoot, '.agent/tasks/home-field-h4/raw/frames');

async function seed(page, request, lang = 'ru', fresh = false) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, {});
  const call = (...args) => api(request, sessionKey, ...args);
  if (!fresh) await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(({ sessionKey, lang }) => {
    localStorage.setItem('sessionKey', sessionKey);
    localStorage.setItem('mushroomPreferredLang', lang);
    window.Telegram = { WebApp: { BackButton: {
      show() {}, hide() {}, onClick(fn) { window.telegramBack = fn; }, offClick() { window.telegramBack = null; }
    } } };
  }, { sessionKey, lang });
  const writes = [];
  page.on('request', req => {
    const route = new URL(req.url()).pathname;
    if (/active-character|game-run\/start|\/portrait$/.test(route) && req.method() !== 'GET') writes.push(route);
  });
  page.setDefaultTimeout(7000);
  return { call, writes };
}

async function open(page) {
  await page.goto('/home?field=1');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
  await page.waitForFunction(() => document.querySelector('[data-testid=home-field-stage]').fieldGame.scene.scenes[0].children.getByName('player').alpha === 1);
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }' });
  await page.getByTestId('field-squad').click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('dialog').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
}

async function shot(page, name, description) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, folder, name + '.png', { description, fullPage: false });
}

for (const [width, height] of [[375,667],[390,844],[1440,900]]) {
  test.describe('Squad ' + width, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 720 });
    for (const lang of ['ru','en']) test('[Req 15-B/J/M] six previews and cancel ' + lang, async ({ page, request }) => {
      const { call, writes } = await seed(page, request, lang);
      const { mushrooms: characters } = await call('/api/bootstrap');
      if (width === 375) await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page);
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('header button')).toBeFocused();
      await expect(page.locator('.field-hud')).toHaveCSS('opacity','0');
      await expect(page.locator('.squad-face')).toHaveCount(6);
      await expect(page.locator('.field-gate').first()).toHaveCSS('opacity','0');
      let anchor;
      for (const hero of characters) {
        const face = page.getByTestId('squad-' + hero.id);
        if (width < 720) await face.tap();
        else await face.click();
        await expect(face).toHaveAttribute('aria-pressed','true');
        await expect(page.getByTestId('squad-thalla')).toHaveAttribute('aria-current','true');
        await expect(dialog.locator('h3')).toHaveText(hero.name[lang]);
        await expect(dialog.locator('dd')).toHaveText(['health','attack','defense','speed'].map(k => String(hero.baseStats[k])));
        if (hero.id !== 'thalla') await expect(dialog.locator('.squad-note')).toContainText(/Классика|Classic/);
        await shot(page, [width, lang, hero.id].join('-'), lang + ' Squad · ' + hero.name.en + (hero.id === 'thalla' ? ' current' : ' preview with Classic warning'));
        const metrics = await dialog.evaluate(el => {
          const portrait = el.querySelector('.forest-portrait');
          const buttons = [...el.querySelectorAll('button')];
          const rects = buttons.map(b => b.getBoundingClientRect());
          return {
            positions: [portrait, ...buttons].map(b => {
              const { x,y,width,height } = b.getBoundingClientRect();
              return [x,y,width,height];
            }),
            opaque: getComputedStyle(portrait).backgroundColor,
            min: Math.min(...[...el.querySelectorAll('dt,dd,.squad-lead span')].map(n => parseFloat(getComputedStyle(n).fontSize))),
            reachable: rects.every((r,i) => r.top >= 34 && r.bottom <= innerHeight-17 && r.width >= 46 && r.height >= 46 &&
              buttons[i].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) &&
              rects.every((s,j) => i===j || r.left>=s.right || r.right<=s.left || r.top>=s.bottom || r.bottom<=s.top))
          };
        });
        console.log(width, lang, hero.id, JSON.stringify(metrics));
        anchor ??= metrics.positions;
        expect(metrics.positions).toEqual(anchor);
        expect(metrics.opaque).toBe('rgb(250, 244, 223)');
        expect(metrics.min).toBeGreaterThanOrEqual(13);
        expect(metrics.reachable).toBe(true);
      }
      if (width === 375) {
        await page.evaluate(() => {
          for (const sheet of document.styleSheets) for (const rule of [...sheet.cssRules].reverse()) {
            if (rule instanceof CSSSupportsRule && rule.conditionText.includes('backdrop-filter')) sheet.deleteRule([...sheet.cssRules].indexOf(rule));
          }
        });
        await expect(dialog).toHaveCSS('backdrop-filter','none');
        await shot(page, width+'-'+lang+'-fallback', 'Dalamar preview without blur');
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(dialog).toBeVisible();
        await expect(page.getByTestId('squad-dalamar')).toBeFocused();
        await expect(page.getByTestId('squad-confirm')).toBeInViewport({ ratio: 1 });
      }
      if (width === 375) await page.evaluate(() => window.telegramBack());
      else if (width === 390) await page.goBack();
      else await page.keyboard.press('Escape');
      const origin = page.getByTestId('field-squad');
      await expect(origin).toBeFocused();
      await origin.press('Enter');
      await expect(page.getByTestId('squad-thalla')).toHaveAttribute('aria-pressed','true');
      for (const id of [...characters.map(c => c.id),'skins','confirm']) {
        await page.keyboard.press('Tab');
        await expect(page.getByTestId('squad-'+id)).toBeFocused();
      }
      await page.keyboard.press('Enter');
      await expect(origin).toBeFocused();
      expect(writes).toEqual([]);
    });
  });
}

test('[Req 15-J/M] switch to Classic and restore Thalla’s own run', async ({ page, request }) => {
  const { call, writes } = await seed(page, request);
  const run = await call('/api/game-run/start','POST',{ mode:'solo' });
  await open(page);
  await page.getByTestId('squad-lomie').click();
  await expect(page.locator('.squad-note')).toContainText('Классика');
  expect(writes).toEqual([]);
  await page.getByTestId('squad-confirm').click();
  await expect(page.locator('.home-character-row--active')).toContainText('Ломиэ');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect((await call('/api/bootstrap')).activeMushroomId).toBe('lomie');
  await page.locator('.home-character-row').filter({ hasText: 'Тхалла' }).click();
  await expect(page.getByTestId('field-action')).toBeVisible();
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  expect(page.url()).toContain('/game-run/'+run.id);
  expect(writes).toEqual(['/api/active-character','/api/active-character']);
});

test('[Req 15-B] onboarding first pick starts exactly once', async ({ page, request }) => {
  const { writes } = await seed(page, request, 'ru', true);
  await page.goto('/');
  await page.getByRole('button', { name: /start|начать/i }).click();
  await page.locator('.character-card').first().click();
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  expect(writes).toEqual(['/api/active-character','/api/game-run/start']);
});

for (const [width,height,lang] of [[375,667,'ru'],[390,844,'en'],[1440,900,'ru']]) {
  test('[Req 14-F/15-J] skins '+width, async ({ page, request }) => {
    await page.setViewportSize({width,height});
    const { call, writes } = await seed(page, request, lang);
    const data = await call('/api/bootstrap');
    const target = data.progression.thalla.portraits.find(p => p.id !== 'default' && p.purchaseAvailable);
    const grant = await request.post('/api/admin/support/actions/wallet-grant', {
      headers: { authorization: 'Bearer e2e-support', 'x-support-actor-id': 'e2e-squad' },
      data: { playerId: data.player.id, amount: 5000, reason: 'e2e_wallet_ui', note: 'Local Squad setup' }
    });
    expect(grant.ok()).toBe(true);
    await call('/api/assets/'+encodeURIComponent(target.assetId)+'/purchase','POST',{ equip:false });
    const bought = (await call('/api/bootstrap')).progression.thalla;
    expect(bought.portraits.find(p => p.id === target.id).unlocked).toBe(true);
    await open(page);
    const canvas = await page.locator('canvas').elementHandle();
    const skins = page.getByTestId('squad-skins');
    const equip = page.getByTestId('skin-equip');
    await skins.click();
    await expect(page.locator('.squad-skins button:disabled').first()).toBeVisible();
    await page.getByTestId('skin-'+target.id).click();
    await expect(equip).toBeEnabled();
    await expect(page.locator('.squad-skins button:disabled')).toHaveCount(1);
    await expect(equip).toBeInViewport({ratio:1});
    await shot(page,width+'-skins','Thalla · owned preview, equipped default and locked skin');
    await page.goBack();
    await expect(skins).toBeFocused();
    expect(writes).toEqual([]);
    await skins.click();
    await page.getByTestId('skin-'+target.id).click();
    await page.route('**/api/mushroom/thalla/portrait', route => route.fulfill({status:503,json:{success:false,error:'Offline'}}), {times:1});
    await equip.click();
    await expect(page.locator('[data-page=skins] [role=alert]').first()).toBeVisible();
    await expect(equip).toBeInViewport({ ratio:1 });
    await equip.click();
    await expect(skins).toBeFocused();
    await expect(page.locator('.forest-portrait:visible')).toHaveAttribute('src',target.path);
    await shot(page,width+'-equipped','Thalla · new skin equipped in Squad');
    expect(await canvas.evaluate(c => c.isConnected)).toBe(true);
    expect(writes).toEqual(Array(2).fill('/api/mushroom/thalla/portrait'));
    expect((await call('/api/bootstrap')).progression.thalla.activePortrait).toBe(target.id);
    await page.reload();
    await expect(page.locator('.field-face img')).toHaveAttribute('src',target.path);
  });
}

test('[Req 15-A/E] empty pilot Squad starts only after first confirmation', async ({ page, request }) => {
  const { writes } = await seed(page, request, 'ru', true);
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
  await page.goto('/home');
  await expect(page.locator('.field-empty')).toBeVisible();
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-dalamar').click();
  await expect(page.locator('.squad-note')).toContainText('Классика');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-squad')).toBeFocused();
  expect(writes).toEqual([]);
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-thalla').click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  expect(writes).toEqual(['/api/active-character','/api/game-run/start']);
});
