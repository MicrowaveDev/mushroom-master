import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.COMMUNITY_CAPTURE_DIR || path.join(repoRoot, '.agent/tasks/home-field-h6/raw/frames');
const inbox = '/api/friends/challenges';
const tab = (page, key) => page.locator('[data-tab="' + key + '"]');

async function open(page, key) {
  if (key !== 'notifications') await page.getByTestId('field-menu').click();
  await page.getByTestId('field-' + key).click();
  await expect(page.locator('dialog > header button')).toBeFocused();
}

async function home(page) {
  await page.goto('/home?field=1');
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }' });
}

async function login(page, key) {
  await page.addInitScript(session => {
    localStorage.setItem('sessionKey', session);
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { window.telegramBack = fn; }, offClick() { window.telegramBack = null; }, show() {}, hide() {}
    } } };
  }, key);
  await home(page);
}

async function shot(page, name) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator('header button:visible')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.getByTestId('home-field-stage').evaluate(el => el.fieldGame.isPaused)).toBe(true);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  const layout = await dialog.evaluate(el => {
    const box = el.getBoundingClientRect();
    const panel = [...el.querySelectorAll('.field-panel')].find(node => node.getClientRects().length);
    const controls = [el.querySelector('header button'), ...panel.querySelectorAll('button, input, select')];
    const rects = controls.map(c => c.getBoundingClientRect());
    const issues = [];
    controls.forEach((c,i) => {
      const r = rects[i];
      if (r.width < 46 || r.height < 46 || r.top < box.top || r.bottom > box.bottom ||
        !c.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) issues.push(c.className);
      if (rects.slice(i+1).some(b => r.right>b.left && b.right>r.left && r.top<b.bottom && b.top<r.bottom)) issues.push('overlap');
    });
    for (const label of el.querySelectorAll('.setting-label')) {
      if (label.scrollWidth > label.clientWidth + 1) issues.push('label');
    }
    return { edges: [box.top,innerWidth-box.right,innerHeight-box.bottom,box.left],
      overflow: panel.scrollWidth-panel.clientWidth, count: controls.length, issues };
  });
  console.log(name, layout);
  await captureScreenshot(page, folder, name+'.png', { description: 'Community '+name, fullPage: false });
  expect(layout.issues).toEqual([]);
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.edges[0]).toBeGreaterThanOrEqual(34);
  expect(Math.min(...layout.edges.slice(1))).toBeGreaterThanOrEqual(14);
}

for (const [width,height] of [[375,667],[390,844],[1440,900],[1280,800]]) {
  test.describe(String(width), () => {
    test.use({ viewport: {width,height}, hasTouch: width < 720 });
    test('[Req 8-A, 8-F, 15-B, 15-I] friends, inbox, preferences and shared challenge prep', async ({page,request}) => {
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror',e => errors.push(e.message));
      await resetDevDb(request);
      const a = await createSession(request,{telegramId:6101,username:'cedar',name:'Cedar'});
      const b = await createSession(request,{telegramId:6102,username:'moss',name:'Moss'});
      const call = (who,route,method,data) => api(request,who.sessionKey,route,method,data);
      for (const user of [a,b]) await call(user,'/api/active-character','PUT',{mushroomId:'thalla'});
      const ownCode = (await call(a,'/api/bootstrap')).player.friendCode;
      const code = (await call(b,'/api/bootstrap')).player.friendCode;
      if (width === 375) await page.emulateMedia({ reducedMotion:'reduce' });
      await login(page,a.sessionKey);
      const origin = page.getByTestId('field-friends');
      const click = locator => width < 720 ? locator.tap() : locator.click();
      const roster = page.locator('.friend-roster-entry');
      const accept = page.locator('[data-accept]');
      const decline = page.locator('[data-decline]');
      const selects = page.locator('.grove select');
      const toggles = page.locator('.setting-toggle input');
      let release;
      const hold = new Promise(resolve => { release = resolve; });
      await page.route('**'+inbox, async route => { await hold; await route.abort(); },{times:1});
      await open(page,'friends');
      await expect(page.locator('.grove [role=status]')).toHaveText('Загрузка');
      release();
      await expect(page.getByRole('alert')).toBeVisible();
      await shot(page,width+'-retry');
      let reads = 0;
      const countInbox = req => { if (new URL(req.url()).pathname === inbox) reads++; };
      page.on('request', countInbox);
      await page.getByRole('button',{name:'Повторить'}).click();
      await expect(page.locator('.home-friends-empty')).toBeVisible();
      page.off('request', countInbox);
      expect(reads).toBe(1);
      await page.locator('.friends-add-input').fill(code);
      await click(page.locator('.friends-add-submit'));
      await expect(roster).toContainText('Moss');
      await click(page.locator('[data-send]'));
      await expect(page.locator('.grove-invite')).toContainText('Moss');
      await expect(roster).toBeEnabled();
      await expect(page.locator('[data-send]')).toHaveCount(0);
      await expect(accept).toHaveCount(0);
      await shot(page,width+'-sent');
      const sent = (await call(b,inbox)).invitations;
      expect(sent).toHaveLength(1);
      await call(b,inbox+'/'+sent[0].id+'/decline','POST',{});
      const invite = () => call(b,inbox,'POST',{friendPlayerId:a.player.id});
      const first = await invite();
      await home(page);
      await expect(page.locator('.bell-count')).toHaveText('1');
      await page.waitForFunction(() => document.querySelector('[data-testid=home-field-stage]').fieldGame.scene.scenes[0].children.getByName('player').alpha === 1);
      await captureScreenshot(page, folder, width+'-incoming-bell.png', { description:'Challenge on entry', fullPage:false });
      for (const lang of ['ru','en']) {
        const prefix = width+'-'+lang+'-';
        await open(page,'friends');
        await expect(accept).toBeEnabled();
        await page.keyboard.press('Tab');
        await expect(tab(page,'friends')).toBeFocused();
        const own = lang === 'ru' ? 'Мой код' : 'My code';
        const other = lang === 'ru' ? 'Код друга' : 'Friend code';
        await expect(page.locator('.grove-own')).toHaveText(own);
        await expect(page.locator('[data-send]')).toHaveCount(0);
        await expect(page.locator('.friends-panel + .panel h3')).toHaveText(lang === 'ru' ? 'Друзья' : 'Friends');
        await expect(page.locator('.friends-code-pill')).toHaveAccessibleName(new RegExp(own + ' ' + ownCode));
        await expect(page.locator('.friends-code-label')).toHaveText(other);
        await expect(page.locator('.friends-add-input')).toHaveAccessibleName(other);
        const label = await page.locator('.grove-invite > span').boundingBox();
        const name = await page.locator('.grove-invite strong').boundingBox();
        expect(label.y + label.height).toBeLessThanOrEqual(name.y);
        await shot(page,prefix+'friends');
        await click(tab(page,'leaderboard'));
        await expect(page.locator('.leaderboard-row[aria-current]')).toContainText('Cedar');
        await expect(page.locator('.leaderboard-row[aria-current]')).toContainText('1000');
        await expect(page.locator('.grove-player')).toHaveCount(0);
        await expect(page.locator('.grove-ranking span')).toHaveText(lang === 'ru' ? 'Очки' : 'Points');
        await shot(page,prefix+'rank');
        await click(tab(page,'notifications'));
        await expect(accept).toBeEnabled();
        await shot(page,prefix+'incoming');
        if (lang === 'ru') {
          await click(decline);
          await expect(accept).toHaveCount(0);
          expect((await call(b,inbox+'/'+first.id)).status).toBe('declined');
          await expect(page.locator('.home-empty-hint')).toBeVisible();
          await shot(page,prefix+'declined');
        }
        await page.evaluate(()=>window.telegramBack());
        await expect(origin).toBeFocused();
        await click(page.getByTestId('field-settings'));
        await expect(selects.first()).toHaveValue(lang);
        await shot(page,prefix+'settings');
        if (lang === 'ru') {
          await page.route('**/api/settings', route => route.abort(), {times:1});
          await click(page.locator('.setting-save'));
          await expect(page.locator('dialog [role=alert]')).toContainText('Не удалось сохранить');
          await expect(page.locator('.setting-save')).toHaveText('Повторить');
          await selects.first().selectOption('en');
          await toggles.first().check();
          await toggles.last().check();
          await selects.nth(1).selectOption('2x');
          await selects.last().selectOption('always');
          await click(page.locator('.setting-save'));
          await expect(page.getByRole('status')).toHaveText('Saved');
          const settings = (await call(a,'/api/bootstrap')).settings;
          expect(settings).toMatchObject({lang:'en',reducedMotion:true,battleSpeed:'2x',tutorial:{replayPending:true}});
          await page.goBack();
          await expect(page.getByTestId('field-settings')).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('field-menu')).toBeFocused();
          await page.reload();
          await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
          expect((await call(a,inbox)).invitations).toEqual([]);
          await invite();
          await home(page);
        } else {
          await expect(toggles.first()).toBeChecked();
          await expect(toggles.last()).toBeChecked();
          await expect(selects.nth(1)).toHaveValue('2x');
          await expect(selects.last()).toHaveValue('always');
          await expect(page.locator('html')).toHaveClass(/reduced-motion/);
          await page.setViewportSize({width:667,height:375});
          await page.locator('.setting-save').scrollIntoViewIfNeeded();
          await expect(page.locator('.setting-save')).toBeInViewport({ratio:1});
          await expect(page.locator('dialog > header button')).toBeInViewport({ratio:1});
          await page.setViewportSize({width,height});
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('field-settings')).toBeFocused();
          await page.keyboard.press('Escape');
          await click(page.getByTestId('field-notifications'));
        }
      }
      const events = page.waitForResponse(r=>r.url().includes('/events?') && r.status()===200,{timeout:9000});
      await click(accept);
      await waitForPrepReady(page);
      await events;
      await expect(page.locator('dialog,canvas')).toHaveCount(0);
      const active = (await call(a,'/api/bootstrap')).activeGameRuns;
      expect(active).toHaveLength(1);
      expect(active[0].mode).toBe('challenge');
      expect((await call(b,inbox)).challengeRunId).toBe(active[0].id);
      await expect(page.locator('.prep-opponent-waiting')).toBeVisible();
      await call(b,'/api/game-run/'+active[0].id+'/ready','POST',{});
      await expect(page.locator('.prep-opponent-ready')).toBeVisible();
      await call(b,'/api/game-run/'+active[0].id+'/unready','POST',{});
      await expect(page.locator('.prep-opponent-waiting')).toBeVisible();
      await home(page);
      await open(page,'friends');
      await expect(roster).toBeEnabled();
      await expect(page.locator('[data-send]')).toHaveCount(0);
      await shot(page,width+'-active');
      expect(errors).toEqual([]);
    });
  });
}

test('[Req 1-G, 8-A, 8-F] sender sees queued challenge accepted remotely and resumes from live inbox', async ({ page, request }) => {
  await resetDevDb(request);
  const a = await createSession(request,{telegramId:6111,name:'Willow'});
  const b = await createSession(request,{telegramId:6112,name:'Birch'});
  const call = (who,route,method,data) => api(request,who.sessionKey,route,method,data);
  for (const user of [a,b]) await call(user,'/api/active-character','PUT',{mushroomId:'thalla'});
  await call(a,'/api/friends/add-by-code','POST',{friendCode:(await call(b,'/api/bootstrap')).player.friendCode});
  const solo = await call(a,'/api/game-run/start','POST',{mode:'solo'});
  await call(a,'/api/game-run/'+solo.id+'/ready','POST',{});
  await call(a,'/api/game-run/'+solo.id+'/abandon','POST',{});
  const invite = await call(a,inbox,'POST',{friendPlayerId:b.player.id});
  await page.setViewportSize({width:390,height:844});
  await login(page,a.sessionKey);
  await open(page,'notifications');
  await expect(page.locator('.grove-invite')).toContainText('Birch');
  await expect(page.locator('.home-activity-item').first()).toBeVisible();
  await shot(page,'390-ru-feed');
  await page.setViewportSize({width:1440,height:900});
  await shot(page,'1440-ru-feed');
  const accepted = await call(b,inbox+'/'+invite.id+'/accept','POST',{});
  const resume = page.locator('[data-resume]');
  await expect(resume).toBeVisible({timeout:16000});
  await expect(page.locator('.grove-invite')).toHaveCount(0);
  await resume.click();
  await waitForPrepReady(page);
  await expect(page).toHaveURL(new RegExp('/game-run/'+accepted.id));
  await expect(page.locator('.prep-opponent-waiting')).toBeVisible();
});

test('[Req 1-G, 8-A] another fighter owns the challenge, keep selection and explain how to resume', async ({ page, request }) => {
  await resetDevDb(request);
  const a = await createSession(request,{telegramId:6121,name:'Aspen'});
  const b = await createSession(request,{telegramId:6122,name:'Elm'});
  const call = (who,route,method,data) => api(request,who.sessionKey,route,method,data);
  await call(a,'/api/active-character','PUT',{mushroomId:'kirt'});
  await call(b,'/api/active-character','PUT',{mushroomId:'thalla'});
  await call(a,'/api/friends/add-by-code','POST',{friendCode:(await call(b,'/api/bootstrap')).player.friendCode});
  const invite = await call(a,inbox,'POST',{friendPlayerId:b.player.id});
  const run = await call(b,inbox+'/'+invite.id+'/accept','POST',{});
  await call(a,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.setViewportSize({width:390,height:844});
  await login(page,a.sessionKey);
  await open(page,'friends');
  await expect(page.locator('[data-other-fighter]')).toContainText('Кирт');
  await expect(page.locator('[data-resume]')).toHaveCount(0);
  await expect(page.locator('.friend-roster-entry')).toBeEnabled();
  await expect(page.locator('[data-send]')).toHaveCount(0);
  await shot(page,'390-ru-other');
  await page.goBack();
  await page.getByRole('dialog').getByText('EN',{exact:true}).click();
  await page.setViewportSize({width:1440,height:900});
  await page.keyboard.press('Escape');
  await page.getByTestId('field-notifications').click();
  await expect(page.locator('[data-other-fighter]')).toContainText('Kirt');
  await expect(page.locator('[data-resume]')).toHaveCount(0);
  await shot(page,'1440-en-other');
  const current = await call(a,'/api/bootstrap');
  expect(current.activeMushroomId).toBe('thalla');
  expect(current.activeGameRun).toBeNull();
  expect(current.activeGameRuns.map(entry => entry.id)).toEqual([run.id]);
});

test('[Req 15-I] language persists independently from a settings draft and failed save', async ({page,request}) => {
  await page.setViewportSize({width:375,height:667});
  await resetDevDb(request);
  const a = await createSession(request, {});
  const call = (...args) => api(request, a.sessionKey, ...args);
  await call('/api/active-character','PUT',{mushroomId:'thalla'});
  await login(page,a.sessionKey);
  const language = page.locator('.setting-select').first();
  const speed = page.locator('.setting-select').nth(1);
  const toggles = page.locator('.setting-toggle input');
  const save = page.locator('.setting-save');
  const camera = () => page.getByTestId('home-field-stage').evaluate(host => {
    const scene = host.fieldGame.scene.scenes[0];
    return scene.view.project(scene.walk.foot);
  });
  const initial = (await call('/api/bootstrap')).settings;
  for (const changeLanguage of [false,true]) {
    await open(page,'settings');
    await expect(speed).toHaveValue('1x');
    await speed.selectOption('2x');
    await toggles.first().check();
    await toggles.last().check();
    if (changeLanguage) {
      const before = await camera();
      const write = page.waitForResponse('**/api/settings');
      await language.selectOption('en');
      expect((await write).request().postDataJSON()).toEqual({ lang:'en' });
      expect(await camera()).toEqual(before);
      await expect(speed).toHaveValue('2x');
      await shot(page,'375-en-draft');
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-settings')).toBeFocused();
    await home(page);
    expect((await call('/api/bootstrap')).settings).toEqual({ ...initial, lang:changeLanguage ? 'en':'ru' });
  }
  await open(page,'settings');
  await expect(language).toHaveValue('en');
  await expect(speed).toHaveValue('1x');
  await expect(toggles.first()).not.toBeChecked();
  await expect(toggles.last()).not.toBeChecked();
  await speed.selectOption('2x');
  await page.route('**/api/settings', route => route.abort(), {times:1});
  await save.click();
  await expect(save).toHaveText('Retry');
  await expect(page.getByRole('alert')).toContainText('Could not save');
  await expect(speed).toHaveValue('2x');
  await save.click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect((await call('/api/bootstrap')).settings.battleSpeed).toBe('2x');
});

test('[Req 8-A, 8-F] a failed inbox refresh keeps the friend code and suspends acceptance', async ({page,request}) => {
  await page.setViewportSize({width:375,height:667});
  await resetDevDb(request);
  const a = await createSession(request,{telegramId:6101,username:'cedar',name:'Cedar'});
  const b = await createSession(request,{telegramId:6102,username:'moss',name:'Moss'});
  for (const user of [a,b]) await api(request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  const code = (await api(request,b.sessionKey,'/api/bootstrap')).player.friendCode;
  await api(request,a.sessionKey,'/api/friends/add-by-code','POST',{friendCode:code});
  await login(page,a.sessionKey);
  const badge = page.locator('.bell-count');
  await expect(badge).toHaveCount(0);
  await api(request,b.sessionKey,inbox,'POST',{friendPlayerId:a.player.id});
  await expect(badge).toHaveText('1',{timeout:12000});
  await captureScreenshot(page, folder, '375-bell.png', { description:'New challenge received while walking', fullPage:false });
  await open(page,'notifications');
  const accept = page.locator('[data-accept]');
  await expect(accept).toBeEnabled();
  const invitation = await page.locator('.grove-invite').innerText();
  await page.keyboard.press('Escape');
  await open(page,'friends');
  await expect(accept).toBeEnabled();
  await expect(page.locator('[data-send]')).toHaveCount(0);
  const input = page.locator('.friends-add-input');
  await input.fill('014');
  await page.route('**'+inbox,route=>route.abort(),{times:1});
  await expect(page.locator('.grove [role=alert]')).toBeVisible({timeout:12000});
  await expect(input).toHaveValue('014');
  await expect(input).toBeFocused();
  await expect(accept).toBeDisabled();
  await expect(page.locator('.friend-roster-entry')).toContainText('Moss');
  await page.locator('.grove [role=alert] + button').click();
  await expect(accept).toBeEnabled();
  await expect(input).toHaveValue('014');
  await tab(page,'notifications').click();
  await expect(accept).toBeEnabled();
  expect(await page.locator('.grove-invite').innerText()).toBe(invitation);
  await page.locator('[data-decline]').click();
  await expect(badge).toHaveCount(0);
  await expect(page.locator('.home-empty-hint')).toContainText('Здесь появятся вызовы друзей');
});

test('[Req 8-A/F] field rechecks stale send and decline before the next inbox poll', async ({page,request}) => {
  await resetDevDb(request);
  const a = await createSession(request,{telegramId:6181,name:'Cedar'});
  const b = await createSession(request,{telegramId:6182,name:'Moss'});
  const call = (who,route,method,data) => api(request,who.sessionKey,route,method,data);
  for (const user of [a,b]) await call(user,'/api/active-character','PUT',{mushroomId:'thalla'});
  await call(a,'/api/friends/add-by-code','POST',{friendCode:(await call(b,'/api/bootstrap')).player.friendCode});
  await login(page,a.sessionKey);
  await open(page,'friends');
  const friend = page.locator('[data-send]');
  await expect(friend).toBeEnabled();
  const writes = [];
  page.on('request',req=>{
    if (req.method()==='POST' && new URL(req.url()).pathname.startsWith(inbox)) writes.push(req.url());
  });
  const pending = await call(b,inbox,'POST',{friendPlayerId:a.player.id});
  await friend.click();
  const decline = page.locator('[data-decline]');
  await expect(decline).toBeEnabled();
  expect(writes).toEqual([]);
  expect((await call(a,inbox)).invitations).toHaveLength(1);
  // A second device has already answered while this one still shows the invitation.
  await call(a,inbox+'/'+pending.id+'/decline','POST',{});
  await decline.click();
  await expect(decline).toHaveCount(0);
  await expect(friend).toBeEnabled();
  expect(writes).toEqual([]);
});

for (const [width, height, lang] of [[320, 640, 'ru'], [390, 844, 'en'], [375, 667, 'en'], [1280, 800, 'ru']]) {
  test.describe(width + ' ' + lang, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 720 });
    test('[Req 8-A, 15-B, 15-J] read public cards, return to each list and challenge only a friend', async ({ page, request }) => {
      await resetDevDb(request);
      const me = await createSession(request, { telegramId: 6201, name: 'Cedar', lang });
      const friend = await createSession(request, { telegramId: 6202, name: 'Moss', username: 'private_handle' });
      await createSession(request, { telegramId: 6203, name: 'Birch' });
      for (const user of [me, friend]) await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
      const { player } = await api(request, friend.sessionKey, '/api/bootstrap');
      await api(request, me.sessionKey, '/api/friends/add-by-code', 'POST', { friendCode: player.friendCode });
      await page.addInitScript(locale => localStorage.setItem('mushroomPreferredLang', locale), lang);
      await login(page, me.sessionKey);
      await open(page, 'leaderboard');
      const url = page.url();
      const prefix = width + '-' + lang + '-public-';
      const card = page.locator('.grove-profile');
      const back = page.locator('dialog > header button');
      const send = page.locator('[data-send]');
      const posts = [];
      page.on('request', req => {
        if (req.method() === 'POST' && new URL(req.url()).pathname === inbox) posts.push(req.postDataJSON());
      });
      for (const source of ['leaderboard', 'friends']) {
        const ranked = source === 'leaderboard';
        if (!ranked) {
          await tab(page, source).click();
          await page.locator('.friends-add-input').fill('123');
        }
        const row = page.locator(ranked ? '.leaderboard-row' : '.friend-roster-entry').filter({ hasText: 'Moss' });
        await expect(row).toHaveAccessibleName(lang === 'ru' ? /Профиль игрока/ : /Player profile/);
        await expect(send).toHaveCount(ranked ? 0 : 1);
        await shot(page, prefix + source);
        const requests = [];
        const record = req => { if (new URL(req.url()).pathname.startsWith('/api/')) requests.push(req.url()); };
        page.on('request', record);
        if (ranked) await row.press('Enter');
        else await row.click();
        await expect(back).toBeFocused();
        await expect(card.locator('h3')).toHaveText(player.name);
        await expect(card.locator('h3')).toBeInViewport({ ratio: 1 });
        await expect(card.locator('dl')).toBeInViewport({ ratio: 1 });
        await expect(card.locator('dd')).toHaveText(ranked ? ['#2', '1000'] : ['1000']);
        await expect(card.locator('dt')).toHaveText(ranked
          ? (lang === 'ru' ? ['Место', 'Рейтинг'] : ['Place', 'Rating'])
          : [lang === 'ru' ? 'Рейтинг' : 'Rating']);
        await expect(card.locator('button, a')).toHaveCount(0);
        const html = await card.evaluate(el => el.outerHTML);
        for (const secret of [player.id, player.friendCode, 'private_handle', '6202', friend.sessionKey]) {
          expect(html).not.toContain(String(secret));
        }
        await shot(page, prefix + source + '-card');
        if (ranked) await page.keyboard.press('Escape');
        else await page.evaluate(() => window.telegramBack());
        await expect(row).toBeFocused();
        await expect(tab(page, source)).toHaveAttribute('aria-pressed', 'true');
        await expect(page).toHaveURL(url);
        page.off('request', record);
        expect(requests).toEqual([]);
      }
      await expect(page.locator('.friends-add-input')).toHaveValue('123');
      expect(posts).toEqual([]);
      await send.click();
      await expect(page.locator('.grove-invite')).toContainText(player.name);
      await expect(send).toHaveCount(0);
      await page.locator('.friend-roster-entry').click();
      await expect(card).toBeVisible();
      await page.goBack();
      await expect(page.locator('.friend-roster-entry')).toBeFocused();
      expect(posts).toEqual([{ friendPlayerId: player.id }]);
      expect((await api(request, friend.sessionKey, inbox)).invitations).toHaveLength(1);
    });
  });
}

test('[Req 8-A, 15-J] return to a friend after an incoming challenge moves the list, then accept once', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 540 });
  await resetDevDb(request);
  const me = await createSession(request, { telegramId: 6211, name: 'Cedar' });
  const sender = await createSession(request, { telegramId: 6212, name: 'Birch' });
  const other = await createSession(request, { telegramId: 6213, name: 'Moss' });
  for (const user of [me, sender, other]) {
    await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    if (user === me) continue;
    const { player } = await api(request, user.sessionKey, '/api/bootstrap');
    await api(request, me.sessionKey, '/api/friends/add-by-code', 'POST', { friendCode: player.friendCode });
  }
  await login(page, me.sessionKey);
  await open(page, 'friends');
  const row = page.locator('.friend-roster-entry').filter({ hasText: 'Moss' });
  await row.click();
  await expect(page.locator('.grove-profile')).toContainText('Moss');
  const invitation = await api(request, sender.sessionKey, inbox, 'POST', { friendPlayerId: me.player.id });
  const accept = page.locator('[data-accept]');
  await expect(accept).toHaveCount(1, { timeout: 12000 });
  await page.keyboard.press('Escape');
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  expect(await row.evaluate(el => el.closest('.field-panel').scrollTop)).toBeGreaterThan(0);
  await expect(page.locator('[data-send]')).toHaveCount(1);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const path = inbox + '/' + invitation.id + '/accept';
  await page.route('**' + path, async route => { await hold; await route.continue(); });
  const pending = page.waitForRequest('**' + path);
  const writes = [];
  page.on('request', req => { if (new URL(req.url()).pathname === path) writes.push(req.method()); });
  try {
    await accept.click();
    await pending;
    await expect(row).toBeDisabled();
    await expect(page.locator('.grove-profile')).toHaveCount(0);
  } finally { release(); }
  await waitForPrepReady(page);
  expect(writes).toEqual(['POST']);
  await expect(page.locator('dialog')).toHaveCount(0);
});
