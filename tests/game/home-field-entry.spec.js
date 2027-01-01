import { overrideField } from './qa-conditions.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.ENTRY_FRAMES || path.join(repoRoot, '.agent/tasks/home-field-h12/raw/frames');
test.use({ hasTouch: true, viewport: { width: 375, height: 667 } });

async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, folder, name + '.png', { fullPage: false, preserveScroll: name === 'tutorial-shop', description: 'H12 ' + name });
}

test.beforeEach(async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resetDevDb(request);
  await page.route('https://**', r => r.abort());
  await page.addInitScript(() => {
    window.Telegram = { WebApp: {
      openTelegramLink() {},
      BackButton: {
        show() {}, hide() {}, onClick(fn) { window.back = fn; }, offClick() { window.back = null; }
      }
    } };
  });
});

test('[Req 3-A, 12-D, 15-L] retry, preview, first run, reload and returning selection', async ({ page, request }) => {
  const writes = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const url = new URL(r.url()).pathname;
    if (/active-character|game-run\/start/.test(url)) writes.push(url);
  });
  await page.goto('/?field=1');
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-top:12px; --tg-safe-area-inset-bottom:14px; --tg-content-safe-area-inset-right:4px; --tg-safe-area-inset-left:4px }' });
  const browser = page.locator('.auth-actions .secondary');
  await page.route('**/api/auth/web', r => r.fulfill({ status: 503, json: { success: false, error: 'Вход временно недоступен' } }), { times: 1 });
  await page.locator('.auth-cta').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.auth-more')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(browser).toBeFocused();
  await expect(browser).toHaveCSS('outline-width','2px');
  await browser.press('Enter');
  await expect(page.getByRole('alert')).toContainText('недоступен');
  await shot(page, 'retry');
  await browser.tap();
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  await expect(page.getByTestId('squad-thalla')).toHaveCSS('outline-style','none');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.onboarding-card')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.entry-pick')).toBeVisible();
  await shot(page, 'selection-insets');
  const confirm = page.getByTestId('squad-confirm');
  await expect(page.locator('.squad-actions .squad-note')).toBeEmpty();
  for (const id of ['lomie','axilin','kirt','morra','dalamar','thalla']) {
    await page.getByTestId('squad-'+id).tap();
    const portrait = page.locator('.pick-stage img');
    await expect(portrait).toHaveCount(1);
    await expect(portrait).toHaveAttribute('alt', await page.getByTestId('squad-'+id).getAttribute('aria-label'));
    await expect(page.locator('.pick-skills strong')).toHaveCount(2);
    await expect(page.locator('.app-header, canvas, .onboarding-preview, .field-hud').filter({visible:true})).toHaveCount(0);
    await expect(confirm).toBeInViewport({ ratio: 1 });
    const b = await confirm.boundingBox();
    expect(b.y+b.height).toBeLessThanOrEqual(653);
    expect(await portrait.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(36);
    await shot(page,'preview-'+id);
  }
  expect(writes).toEqual([]);
  await page.getByTestId('squad-thalla').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.pick-info')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.route('**/api/game-run/start', async r => {
    await expect(page.getByTestId('first-run-starting')).toHaveClass(/entry/);
    await shot(page,'starting');
    await r.continue();
  }, { times: 1 });
  await confirm.press('Enter');
  await expect(page.locator('.workshop')).toBeVisible();
  await expect(page.getByTestId('tutorial-popup')).toBeVisible();
  const hints = page.locator('.hint-options');
  await expect.poll(async () => (await hints.boundingBox()).y + 46 <= (await page.locator('.workshop-actions').boundingBox()).y).toBe(true);
  await page.locator('.tutorial-popup').evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished)));
  await shot(page, 'tutorial');
  await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0,document.body.scrollHeight));
  await expect(page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first()).toBeInViewport({ratio:1});
  expect(await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first().evaluate(el => {
    const b = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  })).toBe(true);
  await shot(page, 'tutorial-shop');
  await hints.tap();
  await page.locator('.tutorial-popup-skip').tap();
  await expect(page.getByTestId('tutorial-popup')).toBeHidden();
  const key = await page.evaluate(() => localStorage.getItem('sessionKey'));
  const current = async () => (await api(request,key,'/api/bootstrap')).activeGameRun;
  const run = await current();
  expect(run.currentRound).toBe(1);
  expect(run.mode).toBe('solo');
  expect(run.loadoutItems.map(i => i.artifactId)).toEqual(['starter_bag','spore_lash','spore_needle']);
  await page.reload();
  await expect(page.locator('.workshop')).toBeVisible();
  expect((await current()).id).toBe(run.id);
  expect(writes).toEqual(['/api/active-character','/api/game-run/start']);
  await page.goto('/home?field=1');
  await page.getByTestId('field-squad').tap();
  await page.getByTestId('squad-lomie').tap();
  await confirm.tap();
  await expect(page.getByTestId('field-static')).toBeVisible();
  await expect(page.getByTestId('field-squad')).toContainText('Ломиэ');
  expect(writes.slice(2)).toEqual(['/api/active-character']);
  expect(errors).toEqual([]);
});

test('[Req 15-L] Telegram code is isolated, cancellable and hands off to local bootstrap', async ({ page, request }) => {
  const { sessionKey } = await createSession(request, {});
  await page.route('**/api/auth/telegram/code', r => r.fulfill({ json: { success: true, data: {
    publicCode:'SAMPLE', privateCode:'stub', botUrl:'https://t.me/example'
  } } }));
  await page.route('**/api/auth/telegram/verify-code',r=>r.fulfill({json:{success:true,data:{sessionKey}}}));
  await page.goto('/?field=1');
  const login = page.locator('.auth-cta');
  for (const close of ['escape','browser','telegram','button','success']) {
    await login.tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page.locator('.auth-hero-card')).toBeHidden();
    await expect(dialog.locator('button:visible')).toHaveCount(2);
    await expect(dialog.locator('.auth-code-open')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.locator('.secondary')).toBeFocused();
    await expect(page.locator('canvas')).toHaveCount(0);
    if (close === 'success') break;
    if (close === 'escape') {
      await shot(page,'code');
      await page.keyboard.press('Escape');
    }
    if (close === 'browser') await page.goBack();
    if (close === 'telegram') await page.evaluate(() => window.back());
    if (close === 'button') await dialog.locator('.secondary').tap();
    await expect(login).toBeFocused();
    await expect(page.locator('.drifting-background')).toHaveAttribute('data-scene', 'a');
    await expect.poll(()=>page.evaluate(()=>!!history.state?.entryCode)).toBe(false);
  }
  await expect(page.locator('.entry-pick')).toBeVisible({ timeout: 10000 });
  expect(await page.evaluate(()=>localStorage.getItem('sessionKey'))).toBe(sessionKey);

  // An expired browser session followed by a returning Telegram player.
  await api(request, sessionKey, '/api/active-character','PUT',{mushroomId:'thalla'});
  const saved = await api(request, sessionKey, '/api/game-run/start','POST',{mode:'solo'});
  await page.evaluate(() => localStorage.setItem('sessionKey','expired'));
  const starts = [];
  page.on('request',r=>{ if(r.url().endsWith('/api/game-run/start')) starts.push(r.url()); });
  await page.goto('/?field=1');
  await expect(page.locator('.entry .auth-cta')).toBeVisible();
  await login.tap();
  await expect(page.locator('.workshop')).toBeVisible({timeout:10000});
  expect(page.url()).toContain('/game-run/'+saved.id);
  expect(starts).toEqual([]);
});

test('[Req 15-A, 15-L] missing roster retry, unsupported first pick and forced rollback', async ({ page }) => {
  await page.route('**/api/bootstrap',async r=>{
    const data=await (await r.fetch()).json();
    data.data.characters=data.data.mushrooms=[];
    await r.fulfill({json:data});
  },{times:1});
  await page.goto('/?field=1');
  await page.locator('.auth-more').tap();
  await page.locator('.auth-actions .secondary').tap();
  await expect(page.locator('.entry-empty')).toBeVisible();
  await shot(page,'empty');
  await page.locator('.entry-empty button').tap();
  await page.getByTestId('squad-kirt').tap();
  await expect(page.locator('.squad-actions .squad-note')).toContainText('без анимации');
  await page.getByTestId('squad-confirm').tap();
  await expect(page.getByTestId('prep-ready')).toBeAttached();
  await expect(page.locator('.workshop')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.route('**/api/bootstrap',async r=>{
    const data=await (await r.fetch()).json();
    overrideField(page, data.data.homeField, { forceFallback: true });
    data.data.activeCharacterId=data.data.activeMushroomId=null;
    await r.fulfill({json:data});
  });
  await page.goto('/onboarding?field=1');
  await expect(page).toHaveURL(/\/characters(?:\?|$)/);
  await expect(page.locator('.entry-pick')).toBeVisible();
});

test('[Req 15-A, 15-L] a pending bootstrap never authorizes a first pick, including cached deep links', async ({ page, request }) => {
  const { sessionKey } = await createSession(request, {});
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  const starts = [];
  page.on('request', r => { if (/active-character|game-run\/start/.test(r.url())) starts.push(r.url()); });
  const stage = () => page.locator('.pick-stage').evaluate(el => {
    const rect = el.getBoundingClientRect();
    const scene = getComputedStyle(el.closest('.game-application'), '::before');
    return { x: rect.x, bottom: rect.bottom, height: rect.height, background: scene.background };
  });
  for (const returning of [false, true]) {
    const prefix = returning ? 'morra' : 'thalla';
    await page.setViewportSize(returning ? { width: 1280, height: 800 } : { width: 390, height: 844 });
    let before;
    // The second navigation has a cached empty selection but a real active hero.
    if (returning) await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'morra' });
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    await page.route('**/api/friends', async route => { await hold; await route.continue(); }, { times: 1 });
    const reached = page.waitForRequest('**/api/friends');
    await page.goto('/characters?field=1');
    await reached;
    try {
      await expect(page.getByTestId('app-loading')).toBeVisible();
      const hero = page.locator('.entry-bridge img');
      await expect(hero).toHaveAttribute('data-fighter', returning ? 'morra' : 'thalla');
      await expect(hero).toHaveCSS('animation-name', 'none');
      await expect(hero).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.entry-bridge .panel')).toHaveCount(0);
      await shot(page, 'bridge-' + prefix);
      before = await stage();
      await expect(page.locator('.entry-pick, .onboarding-card, .character-card, canvas')).toHaveCount(0);
    } finally {
      release();
    }
    await expect(page.locator('.entry-pick')).toBeVisible();
    await expect(page.getByTestId('squad-confirm')).toHaveCount(1);
    await shot(page, 'picked-' + prefix);
    await expect(page.getByTestId('squad-confirm')).toBeInViewport({ ratio: 1 });
    const after = await stage();
    console.log(prefix, { before, after });
    expect(after.background).toEqual(before.background);
    for (const key of ['x', 'bottom', 'height']) expect(Math.abs(after[key] - before[key])).toBeLessThan(1);
  }
  expect(starts).toEqual([]);
});

test('[Req 12-A, 3-F] slow sign-in shows only the clearing until verification, then resumes the saved run', async ({ page, request }) => {
  const { sessionKey } = await createSession(request, {});
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'lomie' });
  await api(request, sessionKey, '/api/settings', 'POST', { reducedMotion: true, lang: 'en' });
  const run = await api(request, sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/api/auth/web', route => route.fulfill({ json: { success: true, data: { sessionKey } } }));
  let verify, finish;
  const profile = new Promise(resolve => { verify = resolve; });
  const lists = new Promise(resolve => { finish = resolve; });
  await page.route('**/api/bootstrap', async r => { await profile; await r.continue(); }, { times: 1 });
  await page.route('**/api/friends', async r => { await lists; await r.continue(); }, { times: 1 });
  await page.goto('/auth');
  await page.locator('.auth-more').tap();
  const background = () => page.locator('.game-application').evaluate(el => getComputedStyle(el, '::before').backgroundImage);
  expect(await background()).not.toContain('edge_left_forest');
  await page.locator('.auth-actions .secondary').tap();
  try {
    await expect(page.getByTestId('app-loading')).toBeVisible();
    await expect(page.locator('.entry-bridge img, .route-loading-card, .entry-pick, .workshop')).toHaveCount(0);
    expect(await background()).toContain('hero-clearing-mobile');
    await expect(page.locator('.entry-spores')).toBeVisible();
    await shot(page, 'bridge-waiting');
    verify();
    const hero = page.locator('.entry-bridge img');
    await expect(hero).toHaveAttribute('data-fighter', 'lomie');
    await expect(hero).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.entry-spores')).toBeHidden();
    await expect(page.locator('.entry-bridge h2')).toContainText('Loading');
    await page.setViewportSize({ width: 1440, height: 800 });
    expect(await background()).toMatch(/hero-clearing(?!-mobile)/);
    await expect(hero).toBeInViewport({ ratio: 1 });
    await shot(page, 'bridge-wide');
  } finally {
    verify();
    finish();
  }
  await expect(page.locator('.workshop')).toBeVisible();
  expect(page.url()).toContain('/game-run/' + run.id);
});
