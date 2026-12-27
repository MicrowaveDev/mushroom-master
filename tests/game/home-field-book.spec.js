import { libraryLayout } from './library-layout.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { artifactFusionRecipes } from '../../app/shared/artifact-fusions.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.BOOK_OUTPUT || path.join(repoRoot, '.agent/tasks/ux-book/raw');
const widths = [[390,844],[1440,900],[375,667],[1280,800]];
const visible = (page, selector) => page.locator(selector + ':visible');
const list = page => visible(page, '.book-list');
const paper = page => visible(page, '.book-paper');
const close = page => page.locator('dialog > header button');

async function shot(page, label) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  const issues = await dialog.evaluate(el => {
    const r = el.getBoundingClientRect();
    const issues = [];
    if (r.top < 34 || r.left < 14 || innerWidth - r.right < 14 || innerHeight - r.bottom < 20) issues.push('insets');
    for (const node of el.querySelectorAll('button,input,select,.book-paper,.book-list,.book-column,.field-book')) {
      if (!node.getClientRects().length) continue;
      const b = node.getBoundingClientRect();
      if (node.scrollWidth > node.clientWidth + 1 && node.tagName !== 'INPUT') issues.push(node.className + ' overflow');
      if (!node.matches('button,input,select')) continue;
      if (Math.min(b.width,b.height) < 44) issues.push(node.className + ' target');
      const clip = node.closest('.book-list,.book-paper')?.getBoundingClientRect() || r;
      if (b.top < clip.top - 1 || b.bottom > clip.bottom + 1) continue;
      if (!node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) issues.push(node.className + ' blocked');
    }
    return issues;
  });
  const {width} = page.viewportSize();
  console.log(width,label,{ issues });
  expect(issues).toEqual([]);
  await expect(close(page)).toBeInViewport({ ratio: 1 });
  if (width >= 1000) {
    const a = await list(page).boundingBox(), b = await paper(page).boundingBox();
    expect(a.x + a.width).toBeLessThan(b.x);
  } else {
    expect(await list(page).count() + await paper(page).count()).toBe(1);
  }
  await captureScreenshot(page, folder, width+'-'+label+'.png', {fullPage:false, description:'H7 '+label});
}

async function checkPortrait(page, lang, width) {
  const button = paper(page).locator('.book-portrait');
  const box = await button.boundingBox(), sheet = await paper(page).boundingBox();
  expect(Math.abs(box.x + box.width/2 - sheet.x - sheet.width/2)).toBeLessThan(2);
  expect(Math.abs(box.height - box.width)).toBeLessThan(1);
  await expect(paper(page).locator('.wiki-section-index').first()).toHaveText(lang === 'ru' ? 'Глава 1' : 'Chapter 1');
  const scroll = await paper(page).evaluate(el=>el.scrollTop);
  const src = await button.locator('img').getAttribute('src');
  await button.tap();
  const viewer = page.locator('dialog.book-viewer');
  const exit = viewer.getByRole('button');
  await expect(exit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(exit).toBeFocused();
  const image = viewer.locator('img');
  await expect(image).toHaveAttribute('src',src);
  await expect(image).toHaveCSS('object-fit','contain');
  await expect(image).toBeInViewport({ ratio: 1 });
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  expect((await viewer.evaluate(libraryLayout)).issues).toEqual([]);
  await captureScreenshot(page, folder, width+'-'+lang+'-portrait.png', {fullPage:false, description:'H7 full portrait'});
  if (width === 348) await page.mouse.click(1,1);
  else if (width === 390) await exit.tap();
  else if (width === 1440) await page.goBack();
  else if (width === 375) await page.keyboard.press('Escape');
  else await page.evaluate(()=>window.back());
  await expect(viewer).toHaveCount(0);
  await expect(button).toBeFocused();
  expect(await paper(page).evaluate(el=>el.scrollTop)).toBe(scroll);
}

async function setup(page, request, lang) {
  page.setDefaultTimeout(6000);
  await resetDevDb(request);
  const {sessionKey} = await createSession(request,{});
  await api(request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(({sessionKey,lang}) => {
    localStorage.setItem('sessionKey',sessionKey);
    localStorage.setItem('mushroomPreferredLang',lang);
    window.Telegram = { WebApp:{ BackButton:{
      show(){}, hide(){}, onClick(fn){window.back = fn;}, offClick(){window.back = null;}
    } } };
  },{sessionKey,lang});
  await page.emulateMedia({ reducedMotion:'reduce' });
  return (route, method, data) => api(request,sessionKey,route,method,data);
}

async function insets(page) {
  await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px; }'});
}

for (const lang of ['ru','en']) {
  test.describe(lang, () => {
    test.use({ hasTouch:true, viewport:{width:390,height:844} });
    test('[Req 11-F, 15-B/J/K] H7 read the library and follow recipes from the field', async ({page,request}) => {
      await setup(page,request,lang);
      await page.goto('/home?field=1');
      await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
      await insets(page);
      await page.getByTestId('field-menu').tap();
      await page.getByTestId('field-wiki').tap();
      await expect(close(page)).toBeFocused();
      await expect(page.getByRole('dialog')).toHaveCSS('animation-name','none');
      await page.keyboard.press('Tab');
      await expect(page.getByTestId('book-wiki')).toBeFocused();
      await expect(page.getByTestId('book-wiki')).toHaveCSS('outline-width','2px');
      const query = page.getByRole('searchbox'), filter = page.getByRole('combobox');
      await expect(list(page).locator('.book-row small').first()).toBeVisible();
      await query.fill('zzzzz');
      await expect(list(page).getByRole('status')).toBeVisible();
      await query.fill('thalla');
      await filter.selectOption('characters');
      await expect(list(page).locator('.book-row small')).toHaveCount(0);
      for (const [width,height] of [[348,620], ...widths]) {
        await page.setViewportSize({width,height});
        await page.evaluate(() => document.fonts.ready);
        await expect.poll(async () => {
          const layout = await page.getByRole('dialog').evaluate(libraryLayout);
          return { count: layout.controls.length, issues: layout.issues };
        }).toEqual({ count: 6, issues: [] });
        await shot(page,lang+'-library');
        const thalla = page.getByTestId('book-thalla');
        await thalla.tap();
        await expect(paper(page).locator('.wiki-detail')).toBeVisible();
        await shot(page,lang+'-article');
        await checkPortrait(page, lang, width);
        await page.keyboard.press('Escape');
        await expect(thalla).toBeFocused();
        await expect(query).toHaveValue('thalla');
        await expect(filter).toHaveValue('characters');
      }
      await page.getByTestId('book-recipes').click();
      await filter.selectOption('fusion');
      await expect(list(page).getByRole('button')).toHaveCount(artifactFusionRecipes.length);
      await expect(list(page).getByRole('button').first()).toHaveAttribute('aria-current','true');
      await shot(page,lang+'-recipe-preview');
      await page.setViewportSize({width:375,height:667});
      await expect(list(page).locator('[aria-current=true]')).toHaveCount(0);
      await list(page).getByRole('button').first().click();
      await shot(page,lang+'-recipe');
      await paper(page).getByTestId('book-ingredients').getByRole('button').first().click();
      await shot(page,lang+'-ingredient');
      await close(page).click();
      await expect(paper(page).getByTestId('book-ingredients')).toBeVisible();
      await close(page).click();
      await expect(filter).toBeVisible();
      for (const recipe of artifactFusionRecipes) await expect(page.getByTestId('book-'+recipe.resultArtifactId)).toBeEnabled();
      await page.setViewportSize({width:348,height:620});
      const zoom = await page.addStyleTag({content:'html {font-size:125% !important}'});
      for (const tab of ['wiki','recipes']) {
        await page.getByTestId('book-'+tab).tap();
        await page.evaluate(() => document.fonts.ready);
        const icons = await page.locator('.book-index nav img').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
        expect(icons).toHaveLength(2);
        expect(icons[0]).toBe(icons[1]);
        expect((await page.getByRole('dialog').evaluate(libraryLayout)).issues).toEqual([]);
      }
      const rows = list(page).getByRole('button');
      for (const recipe of artifactFusionRecipes) {
        const row = page.getByTestId('book-'+recipe.resultArtifactId);
        await expect(row.locator('.book-mini')).toHaveCount(recipe.ingredientArtifactIds.length);
      }
      expect(await rows.evaluateAll(nodes => nodes.every(node => {
        const result = node.querySelector('img').getBoundingClientRect();
        const title = document.createRange();
        title.selectNodeContents(node.querySelector('span').firstChild);
        const text = title.getBoundingClientRect();
        return result.right < text.left && [...node.querySelectorAll('.book-mini')].every(image => {
          const art = image.getBoundingClientRect();
          return image.alt && art.width >= 44 && art.height >= 44 && art.top >= text.bottom;
        });
      }))).toBe(true);
      await shot(page,lang+'-recipes-large');
      await zoom.evaluate(el => el.remove());
      const last = list(page).getByRole('button').last();
      await last.scrollIntoViewIfNeeded();
      const scroll = await list(page).evaluate(el=>el.scrollTop);
      expect(scroll).toBeGreaterThan(0);
      await last.click();
      await page.goBack();
      await expect(last).toBeFocused();
      expect(await list(page).evaluate(el=>el.scrollTop)).toBe(scroll);
      await query.fill('sporeblade');
      const sickle = page.getByTestId('book-portal_cut_sickle');
      await sickle.click();
      await expect(paper(page).locator('.book-stat strong').first()).toHaveText(/\d/);
      const part = paper(page).getByTestId('book-ingredients').getByRole('button').first();
      await part.click();
      await paper(page).getByTestId('book-results').getByRole('button').first().click();
      await expect(part).toBeFocused();
      await expect(page.locator('[data-page=artifact]')).toHaveCount(1);
      await part.click();
      await page.goBack();
      await expect(part).toBeFocused();
      await part.click();
      await expect(paper(page).getByTestId('book-results')).toBeVisible();
      await page.evaluate(()=>window.back());
      await expect(part).toBeFocused();
      await close(page).click();
      await expect(sickle).toBeFocused();
      await expect(filter).toHaveValue('fusion');
      await expect(query).toHaveValue('sporeblade');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('field-wiki')).toBeFocused();
    });

    test('[Req 2-A, 4-A/D, 11-E/F] H7 H9 prep book preserves selection, inventory, offers, coins and readiness', async ({page,request}) => {
      const call = await setup(page,request,lang);
      const run = await call('/api/game-run/start','POST',{mode:'solo'});
      const route = '/api/game-run/'+run.id;
      await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{artifactIds:['sporeblade','amber_fang']});
      const blade = await call(route+'/buy','POST',{artifactId:'sporeblade'});
      await call('/api/artifact-loadout','PUT',{items:[{id:blade.id,artifactId:'sporeblade',x:2,y:0,width:1,height:1}]});
      await call(route+'/buy','POST',{artifactId:'amber_fang'});
      await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{artifactIds:['mirrorloop_knot','root_shell','burning_cap','trefoil_sack','glass_cap']});
      await page.goto('/prep?field=1',{waitUntil:'networkidle'});
      await waitForPrepReady(page);
      await insets(page);
      const before = await call(route);
      const requests = [];
      page.on('request',r=>{
        const url = new URL(r.url());
        if (url.pathname.startsWith('/api/')) requests.push(r.method()+' '+url.pathname);
      });
      await expect(page.locator('.workshop')).toBeVisible();
      const source = page.getByTestId('prep-book');
      const selected = page.getByTestId('backpack-context-menu');
      await page.locator('.container-item[data-artifact-id=amber_fang]').tap();
      await expect(selected).toBeVisible();
      const snapshot = () => page.evaluate(()=>({
        items: Array.from(document.querySelectorAll('.prep-screen [data-artifact-id]'), el=>el.dataset.artifactId),
        hud: document.querySelector('.run-hud').innerText,
        ready:document.querySelector('.prep-ready-btn').disabled,
        selection:document.querySelector('[data-testid=backpack-context-menu]')?.textContent
      }));
      await expect(page.locator('.prep-screen .shop-item')).toHaveCount(5);
      const ui = await snapshot();
      const check = async () => {
        await expect(source).toBeFocused();
        await expect(selected).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect(await snapshot()).toEqual(ui);
        expect(requests).toEqual([]);
      };
      await source.tap();
      await page.getByTestId('book-wiki').tap();
      await expect(page.getByTestId('book-thalla')).toBeVisible();
      await page.getByTestId('book-recipes').tap();
      await page.getByRole('combobox').selectOption('fusion');
      await page.getByRole('searchbox').fill('sporeblade');
      const entry = page.getByTestId('book-portal_cut_sickle');
      await entry.tap();
      const parts = paper(page).getByTestId('book-ingredients');
      console.log('availability',await parts.innerText());
      await expect(parts).toContainText(lang==='ru'?'В рюкзаке':'Equipped');
      await expect(parts).toContainText(lang==='ru'?'В магазине':'In shop');
      await page.getByTestId('book-collapse').tap();
      await check();
      await source.tap();
      await expect(parts).toBeVisible();
      await expect(selected).toHaveCSS('opacity','0');
      await page.keyboard.press('Tab');
      await expect(paper(page)).toBeFocused();
      for (const [width,height] of widths) {
        await page.setViewportSize({width,height});
        await shot(page,lang+'-prep');
        await expect(page.getByTestId('book-collapse')).toBeInViewport({ratio:1});
      }
      await page.setViewportSize({width:390,height:844});
      await page.keyboard.press('r');
      await page.keyboard.press('Escape');
      await expect(entry).toBeFocused();
      await expect(page.getByRole('combobox')).toHaveValue('fusion');
      await expect(page.getByRole('searchbox')).toHaveValue('sporeblade');
      await close(page).tap();
      await check();
      await source.tap();
      await page.getByTestId('book-riftfang_comet').tap();
      await expect(parts).toContainText(lang==='ru'?'В хранилище':'In storage');
      await expect(parts).toContainText(lang==='ru'?'Нет в наличии':'Unavailable');
      await page.goBack();
      await expect(page.getByTestId('book-riftfang_comet')).toBeFocused();
      await page.evaluate(()=>window.back());
      await check();
      expect(await call(route)).toEqual(before);
      console.log(lang,'same run and selection, requests',requests);
    });
  });
}

test('[Req 11-F, 15-J] H7 missing ingredient, retry, locked and long related pages', async ({page,request}) => {
  await setup(page,request,'ru');
  await page.setViewportSize({width:375,height:667});
  await page.route('**/api/bootstrap',async route=>{
    const response = await route.fetch();
    const json = await response.json();
    json.data.artifacts = json.data.artifacts.filter(a=>a.id!=='mirrorloop_knot');
    await route.fulfill({response,json});
  });
  await page.route('**/api/wiki/home',r=>r.abort(),{times:1});
  let release;
  const gate = new Promise(resolve=>{release = resolve;});
  await page.route('**/api/wiki/characters/thalla',async r=>{
    await gate;
    await r.fulfill({json:{success:true,data:null}});
  },{times:1});
  await page.goto('/home?field=1');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
  await insets(page);
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-wiki').click();
  const retry = page.getByRole('button',{name:'Повторить',exact:true});
  await retry.click();
  await page.getByTestId('book-thalla').click();
  await expect(paper(page).getByRole('status')).toBeVisible();
  release();
  await expect(retry).toBeVisible();
  await shot(page,'retry');
  await page.route('**/api/wiki/characters/thalla',async r=>{
    const response = await r.fetch();
    const json = await response.json();
    json.data.summary_ru = 'Мицелий'.repeat(300);
    json.data.relatedEntries = [{section:'characters',slug:'kirt',titleRu:'Кирт'}];
    await r.fulfill({response,json});
  });
  await retry.click();
  await expect(page.locator('.wiki-locked-section').first()).toBeVisible();
  await shot(page,'long');
  const related = page.locator('.wiki-related-card');
  await related.scrollIntoViewIfNeeded();
  const scroll = await paper(page).evaluate(el=>el.scrollTop);
  expect(scroll).toBeGreaterThan(500);
  await related.click();
  await expect(paper(page).locator('.wiki-detail-cover')).toContainText('Кирт');
  await page.goBack();
  await expect(related).toBeFocused();
  expect(await paper(page).evaluate(el=>el.scrollTop)).toBe(scroll);
  await page.goBack();
  await page.getByTestId('book-recipes').click();
  await expect(page.getByTestId('book-portal_cut_sickle').getByRole('img').last()).toHaveText('?');
  await page.getByTestId('book-portal_cut_sickle').click();
  await expect(paper(page).getByTestId('book-ingredients').getByRole('button').last()).toBeDisabled();
  expect(await paper(page).locator('button:disabled').last().evaluate(el => getComputedStyle(el, '::after').content)).toBe('none');
  await shot(page,'missing');
});

test('[Req 11-F, 14-D] H7 browse character portraits and a related entry with motion', async ({page,request}) => {
  await setup(page,request,'ru');
  await page.setViewportSize({width:375,height:667});
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await page.goto('/home?field=1');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
  await insets(page);
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-wiki').click();
  await page.getByRole('combobox').selectOption('characters');
  for (const id of ['axilin','corven','dalamar','kirt','lomie','morra','thalla']) {
    const row = page.getByTestId('book-'+id);
    await row.click();
    await expect(paper(page).locator('.book-portrait')).toBeVisible();
    await expect(paper(page).locator('.wiki-detail')).toHaveCSS('animation-duration','0.11s');
    await paper(page).evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
    if (id !== 'thalla') {
      await shot(page,'ru-'+id);
      await close(page).click();
      await expect(row).toBeFocused();
    }
  }
  const link = paper(page).locator('.wiki-related-card').first();
  await link.scrollIntoViewIfNeeded();
  await shot(page,'ru-related');
  await link.click();
  await expect(paper(page).locator('.wiki-detail')).toBeVisible();
  await paper(page).evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
  await expect(paper(page).locator('.wiki-section-index')).toHaveCount(0);
  await shot(page,'ru-related-entry');
  await page.goBack();
  await expect(link).toBeFocused();
});
