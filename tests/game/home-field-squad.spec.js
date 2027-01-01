import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.SQUAD_CAPTURE_DIR || path.join(repoRoot, 'tmp/squad-frames');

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
    if (/active-character|game-run\/start|\/portrait$|\/assets\/|\/wallet\//.test(route) && req.method() !== 'GET') writes.push(route);
  });
  page.setDefaultTimeout(7000);
  return { call, writes };
}

async function enablePilot(page, configure) {
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    configure?.(json.data);
    await route.fulfill({ response, json });
  });
}

async function open(page, configure) {
  await enablePilot(page, configure);
  await page.goto('/home');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator('.field-dock [data-testid=field-squad]')).toBeVisible();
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

for (const [width, height] of [[348,620],[375,667],[390,844],[1280,900],[1440,900]]) {
  test.describe('Squad ' + width, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 720 });
    for (const lang of ['ru','en']) test('[Req 15-B/J/M] seven previews and cancel ' + lang, async ({ page, request }) => {
      const { call, writes } = await seed(page, request, lang);
      const { mushrooms: characters, progression } = await call('/api/bootstrap');
      if (width === 375) await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page);
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('header button')).toBeFocused();
      await expect(page.locator('.field-hud')).toHaveCSS('opacity','0');
      await expect(page.locator('.squad-face')).toHaveCount(7);
      await expect(page.locator('.field-gate').first()).toHaveCSS('opacity','0');
      await page.evaluate(() => document.fonts.ready);
      const active = characters.find(h => h.id === 'thalla');
      let anchor;
      for (const hero of characters) {
        const face = page.getByTestId('squad-' + hero.id);
        if (width < 720) await face.tap();
        else await face.click();
        await expect(face).toHaveAttribute('aria-pressed','true');
        await expect(page.getByTestId('squad-thalla')).toHaveAttribute('aria-current','true');
        await expect(dialog.locator('.squad-face[aria-current=true] b')).toHaveText('✓');
        await expect(dialog.locator('.squad-face[aria-pressed=true]')).toHaveCount(1);
        await expect(dialog.locator('.squad-lead small')).toHaveText(hero === active ? /Ваш боец|Your fighter/ : /Просмотр|Preview/);
        if (hero !== active) await expect(dialog.locator('.squad-note')).toContainText(active.name[lang]);
        await expect(dialog.locator('h3')).toHaveText(hero.name[lang]);
        await expect(dialog.locator('dd')).toHaveText(['health','attack','defense','speed'].map(k => String(hero.baseStats[k])));
        if (hero.id !== 'thalla') await expect(dialog.locator('.squad-note')).toContainText(/без анимации|meadow will be still/);
        await shot(page, [width, lang, hero.id].join('-'), lang + ' Squad · ' + hero.name.en + (hero.id === 'thalla' ? ' current' : ' preview with static meadow warning'));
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
        if (width === 348) {
          const [first, fourth] = [metrics.positions[2], metrics.positions[5]];
          expect(fourth[1] - first[1] - first[3]).toBeGreaterThanOrEqual(14);
        }
        await page.getByTestId('squad-skins').click();
        await expect(dialog).toHaveCount(1);
        await expect(dialog.locator('[data-page=skins] h3')).toHaveText(hero.name[lang]);
        await expect(page.getByTestId('skin-equip')).toBeDisabled();
        const variants = progression[hero.id].portraits;
        await expect(dialog.locator('.squad-skins button')).toHaveCount(variants.length);
        for (const variant of variants) {
          const option = page.getByTestId('skin-' + variant.id);
          await expect(option).toBeVisible();
          if (variant.unlocked || variant.purchaseAvailable) {
            await expect(option).toBeEnabled();
          } else {
            await expect(option).toBeDisabled();
            await option.evaluate(el => el.click());
            await expect(option).toHaveAttribute('aria-pressed','false');
          }
        }
        await expect(page.getByTestId('skin-default')).toHaveAttribute('aria-pressed','true');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('squad-skins')).toBeFocused();
        await expect(face).toHaveAttribute('aria-pressed','true');
        await face.focus();
      }
      if (width === 375) {
        await page.evaluate(() => {
          for (const sheet of document.styleSheets) for (const rule of [...sheet.cssRules].reverse()) {
            if (rule instanceof CSSSupportsRule && rule.conditionText.includes('backdrop-filter')) sheet.deleteRule([...sheet.cssRules].indexOf(rule));
          }
        });
        await expect(dialog).toHaveCSS('backdrop-filter','none');
        await shot(page, width+'-'+lang+'-fallback', 'Corven preview without blur');
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(dialog).toBeVisible();
        await expect(page.getByTestId('squad-corven')).toBeFocused();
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

test('[Req 15-J/M] switch to a static meadow and restore Thalla’s own run', async ({ page, request }) => {
  const { call, writes } = await seed(page, request);
  const run = await call('/api/game-run/start','POST',{ mode:'solo' });
  await open(page);
  await page.getByTestId('squad-lomie').click();
  await expect(page.locator('.squad-note')).toContainText('без анимации');
  expect(writes).toEqual([]);
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('field-static')).toBeVisible();
  await expect(page.getByTestId('field-squad')).toContainText('Ломиэ');
  await expect(page.locator('canvas:not(.roots-still)')).toHaveCount(0);
  await expect(page.getByTestId('home-field-stage')).toHaveCount(0);
  await expect(page.locator('canvas.roots-still')).toHaveCount(process.env.HOME_FIELD_G2 === 'false' ? 0 : 1);
  expect((await call('/api/bootstrap')).activeMushroomId).toBe('lomie');
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-thalla').click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.getByTestId('field-action')).toHaveText('К арене');
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  expect(page.url()).toContain('/game-run/'+run.id);
  expect(writes).toEqual(['/api/active-character','/api/active-character']);
});

test('[Req 15-B] direct first pick starts exactly once', async ({ page, request }) => {
  const { writes } = await seed(page, request, 'ru', true);
  await page.goto('/');
  await expect(page.locator('.onboarding-card')).toHaveCount(0);
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  expect(writes).toEqual([]);
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  expect(writes).toEqual(['/api/active-character','/api/game-run/start']);
});

test('[Req 15-B] pilot first pick previews before starting exactly once', async ({ page, request }) => {
  const { writes } = await seed(page, request, 'ru', true);
  await enablePilot(page);
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/characters(?:\?|$)/);
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  await page.getByTestId('squad-lomie').click();
  await expect(page.locator('.squad-note')).toContainText('без анимации');
  await page.getByTestId('squad-thalla').click();
  await shot(page,'first-pick','First run preview before confirmation');
  expect(writes).toEqual([]);
  await page.getByTestId('squad-confirm').click();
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
    const snapshot = await call('/api/bootstrap');
    const bought = snapshot.progression.thalla;
    expect(bought.portraits.find(p => p.id === target.id).unlocked).toBe(true);
    await open(page);
    const canvas = await page.locator('canvas').elementHandle();
    const foot = () => page.getByTestId('home-field-stage').evaluate(el => ({ ...el.fieldGame.scene.scenes[0].walk.foot }));
    const shop = page.getByTestId('field-shop');
    const tile = page.locator('[data-page=shop] [data-skin="'+target.id+'"]');
    const menu = page.getByTestId('field-menu');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-squad')).toBeFocused();
    await menu.click();
    await shop.click();
    await expect(tile).toContainText(lang === 'ru' ? 'В наличии' : 'Owned');
    await expect(tile).toHaveAttribute('aria-current','false');
    await tile.click();
    const view = page.locator('.skin-line .catalog-view');
    await view.click();
    await expect(page.locator('.catalog-preview [data-testid=skin-action]')).toHaveText(/Надеть|Equip/);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.getByRole('dialog')).not.toContainText(/без анимации|meadow will be still/);
    await shot(page,width+'-catalog-owned','Owned skin in catalog before equipping in Squad');
    await page.keyboard.press('Escape');
    await expect(view).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(shop).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await page.locator('.field-window').focus();
    const spawn = await foot();
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await foot()).x).toBeLessThan(spawn.x);
    await page.keyboard.up('ArrowLeft');
    await page.getByTestId('field-squad').click();
    const stopped = await foot();
    const skins = page.getByTestId('squad-skins');
    const equip = page.getByTestId('skin-equip');
    await skins.click();
    const unavailable = bought.portraits.filter(p => !p.unlocked && !p.purchaseAvailable);
    await expect(page.locator('.squad-skins button:disabled')).toHaveCount(unavailable.length);
    await page.getByTestId('skin-'+target.id).click();
    await expect(equip).toBeEnabled();
    await expect(page.locator('.squad-skins button:disabled')).toHaveCount(unavailable.length);
    await expect(equip).toBeInViewport({ratio:1});
    await expect(page.getByRole('dialog')).not.toContainText(/без анимации|meadow will be still/);
    await shot(page,width+'-skins','Thalla · owned preview, equipped default and locked skin');
    await page.goBack();
    await expect(skins).toBeFocused();
    expect(writes).toEqual([]);
    await skins.click();
    await page.getByTestId('skin-'+target.id).click();
    let release;
    const waitForFailure = new Promise(resolve => { release = resolve; });
    await page.route('**/api/mushroom/thalla/portrait', async route => {
      await waitForFailure;
      await route.fulfill({status:503,json:{success:false,error:'Offline'}});
    }, {times:1});
    await equip.click();
    await expect(equip).toBeDisabled();
    await shot(page,width+'-pending','Saving the owned portrait');
    release();
    await expect(page.locator('[data-page=skins] [role=alert]').first()).toBeVisible();
    await shot(page,width+'-error','Failed to save, retry available');
    await expect(equip).toBeInViewport({ ratio:1 });
    await equip.click();
    await expect(skins).toBeFocused();
    await expect(page.locator('.forest-portrait:visible')).toHaveAttribute('src',target.path);
    await shot(page,width+'-equipped','Thalla · new skin equipped in Squad');
    expect(await canvas.evaluate(c => c.isConnected)).toBe(true);
    expect(await foot()).toEqual(stopped);
    expect(writes).toEqual(Array(2).fill('/api/mushroom/thalla/portrait'));
    expect((await call('/api/bootstrap')).progression.thalla.activePortrait).toBe(target.id);
    await page.reload();
    await expect(page.locator('.field-face img')).toHaveAttribute('src',target.path);
    await menu.click();
    await shop.click();
    await expect(tile).toContainText(lang === 'ru' ? 'Надет' : 'Equipped');
    await expect(tile).toHaveAttribute('aria-current','true');
    await shot(page,width+'-catalog-equipped','Equipped in Squad and reflected in the catalog after reload');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByTestId('field-action').click();
    await expect(page.locator('.road-hero img')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.field-face img')).toHaveAttribute('src',target.path);
    await shot(page,width+'-road-equipped','Arena road with the saved portrait and pilot sprite');
    const final = await call('/api/bootstrap');
    expect(final.activeMushroomId).toBe('thalla');
    expect(final.wallet.balances.soft_coin).toBe(snapshot.wallet.balances.soft_coin);
    expect(writes).toEqual(Array(2).fill('/api/mushroom/thalla/portrait'));
    expect(new URL(page.url()).search).toBe('');
  });
}

test('[Req 15-A/E] selecting a hero outside the gate stays on the meadow', async ({ page, request }) => {
  const { writes } = await seed(page, request, 'ru', true);
  await enablePilot(page);
  await page.goto('/home');
  await expect(page.locator('.field-empty')).toBeVisible();
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-dalamar').click();
  await expect(page.locator('.squad-note')).toContainText('без анимации');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-squad')).toBeFocused();
  expect(writes).toEqual([]);
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-thalla').click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('field-squad')).toHaveText(/Тхалла/);
  expect(writes).toEqual(['/api/active-character']);
});

test('[Req 14-F/15-M] no skins available, cancel without writing', async ({page,request}) => {
  const { writes } = await seed(page, request);
  await open(page, data => { data.progression.thalla.portraits = []; });
  await page.getByTestId('squad-skins').click();
  await expect(page.getByText('Нет доступных обликов')).toBeVisible();
  await expect(page.getByTestId('skin-equip')).toBeDisabled();
  await shot(page,'empty-skins','No portraits available');
  await page.evaluate(() => window.telegramBack());
  await expect(page.getByTestId('squad-skins')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-squad')).toBeFocused();
  expect(writes).toEqual([]);
});

for (const [width, height, lang] of [[375,667,'ru'], [1280,800,'en']]) {
  test('[Req 15-J/M, 14-F] local fighter retry and skin shop entry ' + width, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    const { call, writes } = await seed(page, request, lang);
    const target = (await call('/api/bootstrap')).progression.thalla.portraits.find(p => !p.unlocked && p.purchaseAvailable);
    const confirm = page.getByTestId('squad-confirm');
    const skin = page.getByTestId('skin-' + target.id);
    const shop = page.getByTestId('skin-shop');
    await open(page);
    await page.getByTestId('squad-skins').click();
    await skin.click();
    await expect(shop).toHaveText((lang === 'ru' ? 'В магазин · ' : 'Go to shop · ') + (target.price ?? target.cost) + (lang === 'ru' ? ' спор' : ' spores'));
    await expect(shop).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-page=skins] .forest-portrait')).toHaveAttribute('src',target.path);
    await shot(page, width+'-sale', 'Fitting the selected portrait before opening the shop');
    await shop.click();
    await expect(page.locator('[data-page=shop] [data-skin="'+target.id+'"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(shop).toBeFocused();
    await expect(skin).toHaveAttribute('aria-pressed','true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('squad-skins')).toBeFocused();
    expect(writes).toEqual([]);

    await page.getByTestId('squad-lomie').click();
    for (const leave of [false, true]) {
      let release;
      const wait = new Promise(resolve => { release = resolve; });
      await page.route('**/api/active-character', async route => {
        await wait;
        await route.fulfill({ status: 500, json: { success: false, error: 'server rejection' } });
      }, { times: 1 });
      const response = page.waitForResponse('**/api/active-character');
      try {
        await confirm.evaluate(el => { el.click(); el.click(); });
        await expect(confirm).toHaveText(lang === 'ru' ? 'Выбираем…' : 'Selecting…');
        await expect(confirm).toBeDisabled();
        if (leave) {
          await page.keyboard.press('Escape');
          await page.getByTestId('field-menu').click();
          await page.getByTestId('field-friends').click();
          await expect(page.locator('.friends-add-input')).toBeVisible();
        } else await shot(page, width+'-selecting', 'Fighter selection awaiting server confirmation');
      } finally { release(); }
      await response;
      if (!leave) {
        await expect(confirm).toHaveText(lang === 'ru' ? 'Повторить' : 'Retry');
        await expect(page.locator('.squad-note')).toHaveAttribute('role','alert');
        await expect(page.getByTestId('squad-lomie')).toHaveAttribute('aria-pressed','true');
        await expect(page.getByTestId('squad-thalla')).toHaveAttribute('aria-current','true');
        await shot(page, width+'-retry', 'Local fighter selection failure preserves current hero and preview');
      }
    }
    expect(writes).toEqual(['/api/active-character','/api/active-character']);
    expect((await call('/api/bootstrap')).activeMushroomId).toBe('thalla');
    await expect(page.locator('dialog [role=alert]')).toHaveCount(0);
    await shot(page, width+'-after-failure', 'Friends after leaving a pending fighter selection');
  });
}

test('[Req 14-F, 15-M] preview a second paid skin on a different fighter through top-up and back', async ({ page, request }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  const { call, writes } = await seed(page, request);
  const target = (await call('/api/bootstrap')).progression.lomie.portraits.filter(p => p.purchaseAvailable && !p.unlocked)[1];
  expect(target).toBeTruthy();
  await open(page);
  const ui = id => page.getByTestId(id);
  await ui('squad-lomie').click();
  await ui('squad-skins').click();
  const skin = ui('skin-' + target.id);
  await skin.click();
  await shot(page, '430-skins', 'Preview of an unequipped skin for another fighter');
  await ui('skin-shop').click();
  const selected = page.locator('[data-page=shop] [data-skin][aria-pressed=true]');
  await expect(page.locator('[data-page=shop] select')).toHaveValue('lomie');
  await expect(selected).toHaveAttribute('data-skin', target.id);
  await expect(selected.locator('[data-portrait]')).toHaveAttribute('src', target.path);
  await shot(page, '430-shop', 'Shop preserves both the preview fighter and selected skin');
  await ui('skin-action').click();
  await ui('wallet-topup').click();
  await expect(page.locator('.home-wallet-bundle').first()).toBeVisible();
  await shot(page, '430-topup', 'Top up with the second skin selected');
  await page.goBack();
  await expect(selected).toHaveAttribute('data-skin', target.id);
  await expect(ui('skin-action')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ui('skin-shop')).toBeFocused();
  await expect(skin).toHaveAttribute('aria-pressed', 'true');
  expect((await call('/api/bootstrap')).activeMushroomId).toBe('thalla');
  expect(writes).toEqual([]);
});
