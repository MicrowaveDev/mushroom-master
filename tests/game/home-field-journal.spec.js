import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const shots = path.join(repoRoot, process.env.JOURNAL_SHOTS || 'tmp/journal-frames');

async function capture(page, name) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const metrics = await dialog.evaluate(el => {
    const box = el.getBoundingClientRect();
    const panel = el.querySelector('.field-panel:not([style*="display: none"])');
    const controls = [...el.querySelectorAll('button,select,summary')].filter(node => node.getClientRects().length);
    const blocked = controls.filter(node => {
      const r = node.getBoundingClientRect();
      const scroll = node.closest('.field-scroll,.field-panel,dialog').getBoundingClientRect();
      if (r.top < scroll.top - 1 || r.bottom > scroll.bottom + 1) return false;
      return r.height < 45 || r.width < 45 || !node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    });
    return { blocked: blocked.map(n => n.className), overflow: [panel,...panel.querySelectorAll('.field-scroll')]
      .some(n => n.scrollWidth > n.clientWidth+1), top: box.top, bottom: innerHeight-box.bottom,
      side: Math.min(box.left,innerWidth-box.right), scrollY,
      glass: getComputedStyle(el).backgroundColor, opacity: getComputedStyle(el).opacity,
      portraits: [...panel.querySelectorAll('.forest-portrait,.fighter-portrait')].map(n => getComputedStyle(n).backgroundColor) };
  });
  console.log(name, metrics);
  await captureScreenshot(page, shots, name+'.png', { fullPage:false, description:'Field journal '+name });
  expect(metrics).toMatchObject({ blocked:[], overflow:false, scrollY:0, opacity:'1' });
  expect(metrics.top).toBeGreaterThanOrEqual(34);
  expect(metrics.bottom).toBeGreaterThanOrEqual(22);
  expect(metrics.side).toBeGreaterThanOrEqual(14);
  for (const fill of metrics.portraits) expect(fill).toBe('rgb(250, 244, 223)');
}

for (const [width,height] of [[375,667],[390,844],[1440,900],[1280,800]]) {
  test.describe(String(width), () => {
    const touch = width < 720;
    test.use({ hasTouch:touch, viewport:{ width,height }, reducedMotion:width === 375 ? 'reduce' : 'no-preference' });
    test('[Req 9-G, 13-B–G, 15-M] journal → run → round, Back restores the filtered list and Home exits', async ({ page, request }) => {
      page.setDefaultTimeout(7000);
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      await resetDevDb(request);
      const user = await createSession(request, { username:'grove', name:'Grove' });
      const call = (url, method, data) => api(request,user.sessionKey,url,method,data);
      await call('/api/active-character','PUT',{ mushroomId:'thalla' });
      await page.addInitScript(key => {
        if (location.protocol === 'about:') return;
        localStorage.setItem('sessionKey',key);
        window.Telegram = { WebApp:{ BackButton:{
          onClick(fn) { window.back = fn; }, offClick() {}, show() {}, hide() {}
        } } };
      },user.sessionKey);
      // Only enable the local test server gate. Exercise the normal pilot URL.
      await page.route('**/api/bootstrap', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.data.homeField.enabled = true;
        await route.fulfill({ response, json });
      });
      const visit = async () => {
        await page.goto('/home');
        expect(new URL(page.url()).search).toBe('');
        await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
        await page.addStyleTag({content:':root { --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px; --tg-content-safe-area-inset-left:4px; --tg-safe-area-inset-right:4px }'});
      };
      const id = name => page.getByTestId(name);
      const menu = id('field-menu'), journal = id('field-profile'), list = id('journal-list');
      const press = node => touch ? node.tap() : node.press('Enter');
      const tab = key => press(id('journal-'+key));
      const close = page.locator('dialog > header button');
      await visit();
      await press(menu);
      await press(journal);
      await tab('History');
      await expect(list.locator('p')).toHaveText(/.+/);
      await capture(page,width+'-empty');
      await page.goto('about:blank');
      const run = await call('/api/game-run/start','POST',{ mode:'solo' });
      const route = '/api/game-run/'+run.id;
      for (let i=0; i<3; i++) await call(route+'/ready','POST',{});
      await call(route+'/abandon','POST',{});
      for (let i=0; i<9; i++) {
        const next = await call('/api/game-run/start','POST',{ mode:'solo' });
        await call('/api/game-run/'+next.id+'/abandon','POST',{});
      }
      const before = await call('/api/bootstrap');
      expect(before.gameRunHistory).toHaveLength(10);
      expect(before.season.achievements.length).toBeGreaterThan(0);
      page.on('request', req => {
        const url = new URL(req.url()).pathname;
        if (url.startsWith('/api/') && req.method() !== 'GET' && url !== '/api/settings') writes.push(url);
      });
      await visit();
      const stage = id('home-field-stage');
      await stage.evaluate(n => { window.initial = n.fieldGame; });
      for (const lang of ['ru','en']) {
        const shot = key => capture(page,width+'-'+lang+'-'+key);
        await press(menu);
        if (lang === 'en') {
          const saved = page.waitForResponse('**/api/settings');
          await press(page.getByRole('dialog').getByText('EN',{exact:true}));
          await saved;
        }
        await press(journal);
        await expect(close).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(id('journal-Overview')).toBeFocused();
        await expect(page.locator('#field-stats b')).toHaveCount(3);
        await shot('overview');
        await press(page.locator('.field-record summary:visible'));
        await expect(page.locator('.profile-character-name')).toContainText(lang === 'ru' ? 'Тхалла' : 'Thalla');
        const tabY = () => id('journal-Overview').evaluate(el => el.getBoundingClientRect().top);
        const initialY = await tabY();
        for (const key of ['Season','Awards','History','Overview','Awards','History','Overview']) {
          await tab(key);
          expect(Math.abs(await tabY() - initialY)).toBeLessThanOrEqual(2);
        }
        await tab('Season');
        await expect(page.locator('dialog progress')).toBeVisible();
        await expect(page.locator('.journal-rank')).toContainText(lang === 'ru' ? /\d+ очк/ : /\d+ point/);
        const theme = page.locator('dialog summary:visible');
        await press(theme);
        await expect(theme.locator('..').locator('p')).toBeVisible();
        await shot('season');
        await tab('Awards');
        await expect(page.locator('[data-earned=true]').first()).toBeVisible();
        await expect(page.locator('[data-earned=false]').first()).toBeVisible();
        await expect(page.locator('.award-rule:visible').first()).toHaveText(/.+/);
        await shot('awards');
        await tab('History');
        await expect(list.locator('button')).toHaveCount(10);
        const filter = page.locator('dialog select');
        await filter.selectOption('challenge');
        await expect(list.locator('button')).toHaveCount(0);
        await expect(list.locator('h3')).toHaveText(/Нет игр в этом режиме|No runs in this mode/);
        await filter.selectOption('solo');
        const record = list.locator('[data-run="'+run.id+'"]');
        await record.scrollIntoViewIfNeeded();
        await record.focus();
        const scroll = () => list.evaluate(el => el.scrollTop);
        const y = await scroll();
        expect(y).toBeGreaterThan(0);
        await expect(record.locator('.journal-score b')).toHaveText(/\d+ : \d+/);
        await shot('history');
        if (lang === 'ru') {
          const release = Promise.withResolvers();
          await page.route('**'+route,async r => { await release.promise; await r.fulfill({status:503,body:'{}'}); },{times:1});
          await press(record);
          try {
            await expect(page.locator('dialog [role=status]')).toBeVisible();
            await expect(page.locator('.journal-context')).toContainText('Тхалла');
            await shot('loading');
          }
          finally { release.resolve(); }
          await expect(page.locator('dialog [role=alert]')).toBeVisible();
          await shot('retry');
          await press(page.locator('[data-page=record] button'));
        } else await press(record);
        const round = page.locator('[data-round]').last();
        await expect(page.locator('[data-round]')).toHaveCount(3);
        await expect(close).toBeFocused();
        await shot('record');
        if (lang === 'en') {
          await page.setViewportSize({width:390,height:740});
          await expect(close).toBeFocused();
          await expect(round).toBeInViewport({ratio:1});
          await page.setViewportSize({width,height});
        }
        if (lang === 'en') {
          await page.route('**/api/battles/*',r => r.fulfill({json:{success:true,data:null}}),{times:1});
          await press(round);
          await expect(page.locator('dialog [role=alert]')).toBeVisible();
          await shot('unavailable');
          await press(page.locator('[data-page=playback] button'));
        } else await press(round);
        await expect(close).toBeFocused();
        await expect(page.locator('dialog > header h2')).toHaveText(/Повтор · Раунд 3|Replay · Round 3/);
        await expect(page.locator('.fighter-hp')).toHaveText([/\d+ \/ \d+/,/\d+ \/ \d+/]);
        await page.evaluate(()=>document.fonts.ready);
        // A step marker can replace the speech between two Playwright calls.
        // Find and measure in one frame, waiting for a speaking fighter.
        const sample = await page.waitForFunction(() => {
          const el = document.querySelector('.journal-duel');
          const bubble = el?.querySelector('.fighter-speech-bubble');
          if (!bubble?.getClientRects().length) return false;
          const fighter = bubble.closest('.fighter');
          const image = fighter.querySelector('img').getBoundingClientRect();
          const rect = bubble.getBoundingClientRect();
          const css = getComputedStyle(fighter);
          const face = edge => image.top + image.height * Number(css.getPropertyValue('--portrait-face-'+edge))/100;
          const name = fighter.querySelector('.fighter-name-overlay').getBoundingClientRect();
          const tail = getComputedStyle(bubble,'::after');
          const matrix = new DOMMatrix(tail.transform);
          const size = parseFloat(tail.height);
          const radius = (Math.abs(matrix.b)*parseFloat(tail.width) + Math.abs(matrix.d)*size)/2;
          // Measure the outer tip conservatively from the bubble border.
          const extension = radius - size/2 - parseFloat(tail.bottom) - parseFloat(tail.marginBottom);
          const bottom = rect.bottom + extension;
          const bars = [...el.querySelectorAll('.fighter-hp')].map(n => n.getBoundingClientRect().y);
          const card = fighter.getBoundingClientRect();
          return { inside: rect.left>=image.left && rect.right<=image.right && rect.bottom<=image.bottom && rect.top>=card.top,
            faceClear: bottom <= face('top')-4,
            tailInside: extension > 0 && bottom <= image.top,
            aboveName: bottom < name.top,
            aligned: Math.abs(bars[0]-bars[1])<10 };
        });
        const geometry = await sample.jsonValue();
        await sample.dispose();
        expect(geometry).toEqual({ inside:true,faceClear:true,tailInside:true,aboveName:true,aligned:true });
        console.log(width, lang, geometry);
        await expect(page.locator('.arena-event')).toBeInViewport({ratio:1});
        await shot('replay');
        await press(page.locator('.replay-speed-btn').last());
        await press(page.locator('.arena-log-toggle'));
        await expect(id('battle-log')).toBeVisible();
        await expect(id('journal-home')).toBeVisible({timeout:15000});
        await expect(id('journal-home')).toHaveText(lang === 'ru' ? 'Домой' : 'Home');
        await expect(id('replay-rewards')).toHaveCount(0);
        await expect(id('journal-home')).toBeInViewport({ratio:1});
        await shot('finish');
        await press(page.locator('.arena-bags-toggle'));
        await expect(page.locator('.duel-loadout-side').first()).toBeVisible();
        await expect(page.locator('.arena-bags-toggle')).toBeInViewport({ratio:1});
        await shot('bags');
        await page.goBack();
        await expect(round).toBeFocused();
        await page.evaluate(() => window.back());
        await expect(record).toBeFocused();
        await expect(filter).toHaveValue('solo');
        expect(await scroll()).toBe(y);
        await expect(id('journal-History')).toHaveAttribute('aria-pressed','true');
        expect(await stage.evaluate(n => n.fieldGame === window.initial && n.fieldGame.isPaused)).toBe(true);
        await press(record);
        // Observe intervals created by this viewing only. Pausing identifies
        // the replay interval without relying on minified callback names.
        await page.evaluate(() => {
          const start = window.setInterval, stop = window.clearInterval;
          const active = window.viewingIntervals = new Map();
          window.setInterval = (...args) => {
            const id = start(...args);
            active.set(id,args[1]);
            return id;
          };
          window.clearInterval = id => { active.delete(id); stop(id); };
          window.restoreIntervals = () => { window.setInterval=start; window.clearInterval=stop; };
        });
        await press(round);
        const event = page.locator('button.arena-event');
        await expect(event).toBeVisible();
        const intervals = () => page.evaluate(() => [...window.viewingIntervals.keys()]);
        const playing = await intervals();
        await press(event);
        await expect(page.locator('.arena-stage')).toHaveAttribute('data-paused','true');
        const paused = await intervals();
        expect(playing.filter(id => !paused.includes(id))).toHaveLength(1);
        await press(event);
        const resumed = (await intervals()).filter(id => !paused.includes(id));
        expect(resumed).toHaveLength(1);
        await page.keyboard.press('Escape');
        await expect(round).toBeFocused();
        expect(await intervals()).not.toContain(resumed[0]);
        await page.evaluate(() => window.restoreIntervals());
        // Only the last viewing uses an extended fixture. The first playback
        // and both Back paths above exercise the original server response.
        if (lang === 'ru') await page.route('**/api/battles/*',async r => {
          const response = await r.fetch();
          const json = await response.json();
          const events = json.data.events;
          while (events.length < 50) events.splice(-1,0,events[1]);
          await r.fulfill({response,json});
        },{times:1});
        await press(round);
        await press(page.locator('.replay-speed-btn').last());
        if (lang === 'ru') {
          await expect(id('journal-home')).toBeVisible({timeout:15000});
          const boost = page.locator('.replay-speed-boost');
          await expect(boost).toHaveText(/[234]x/);
          await expect(boost).toHaveCSS('color','rgb(255, 223, 145)');
          await expect(boost).toHaveCSS('opacity','1');
          await expect(boost).toBeInViewport({ratio:1});
          await shot('boost');
        }
        await press(id('journal-home'));
        await expect(menu).toBeFocused();
        await expect(page.locator('dialog')).toHaveCount(0);
        expect(await stage.evaluate(n => n.fieldGame === window.initial && !n.fieldGame.isPaused)).toBe(true);
      }
      expect(writes).toEqual([]);
      expect((await call('/api/bootstrap')).season.achievements).toEqual(before.season.achievements);
      await page.goto('/run-summary/'+run.id);
      await expect(id('run-summary')).toBeVisible();
      await expect(page.locator('.run-summary-round-item')).toHaveCount(3);
      await page.locator('.run-summary-round-item').first().click();
      await expect(page.locator('.replay-layout')).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}

test('[Req 13-B/D, 15-M] mixed history keeps the challenge filter through a round and Back', async ({ page, request }) => {
  await resetDevDb(request);
  const a = await createSession(request, { telegramId: 9717, username: 'ash' });
  const b = await createSession(request, { telegramId: 9718, username: 'elm' });
  for (const [me, peer] of [[a, b], [b, a]]) {
    await api(request, me.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    const { player } = await api(request, peer.sessionKey, '/api/bootstrap');
    await api(request, me.sessionKey, '/api/friends/add-by-code', 'POST', { friendCode: player.friendCode });
  }
  const call = (path, method, data) => api(request, a.sessionKey, path, method, data);
  const challengeIds = [];
  for (let i = 0; i < 6; i++) {
    const invite = await call('/api/game-run/challenge', 'POST', { friendPlayerId: b.player.id });
    const run = await api(request, b.sessionKey, '/api/friends/challenges/' + invite.id + '/accept', 'POST', {});
    challengeIds.push(run.id);
    const path = '/api/game-run/' + run.id;
    if (i === 0) {
      await call(path + '/ready', 'POST', {});
      await api(request, b.sessionKey, path + '/ready', 'POST', {});
    }
    await call(path + '/abandon', 'POST', {});
  }
  const solo = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  await call('/api/game-run/' + solo.id + '/abandon', 'POST', {});

  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), a.sessionKey);
  const writes = [];
  page.on('request', req => {
    if (req.method() !== 'GET' && req.url().includes('/api/game-run/')) writes.push(req.url());
  });
  await page.goto('/home?field=1');
  const id = name => page.getByTestId(name);
  await id('field-menu').click();
  await id('field-profile').click();
  await id('journal-History').click();
  const list = id('journal-list');
  const filter = page.locator('dialog select');
  await expect(list.locator('button')).toHaveCount(challengeIds.length + 1);
  await filter.selectOption('solo');
  await expect(list.locator('button')).toHaveCount(1);
  await expect(list.locator('button')).toHaveAttribute('data-run', solo.id);
  await filter.selectOption('challenge');
  await expect(list.locator('button')).toHaveCount(challengeIds.length);
  const record = list.locator('[data-run="' + challengeIds[0] + '"]');
  await record.scrollIntoViewIfNeeded();
  await record.focus();
  const scroll = () => list.evaluate(el => el.scrollTop);
  const top = await scroll();
  expect(top).toBeGreaterThan(0);
  await record.press('Enter');
  const round = page.locator('[data-round]');
  await round.click();
  await expect(page.locator('.fighter-hp')).toHaveCount(2);
  await page.goBack();
  await expect(round).toBeFocused();
  await page.goBack();
  await expect(record).toBeFocused();
  await expect(filter).toHaveValue('challenge');
  expect(await scroll()).toBe(top);
  expect(writes).toEqual([]);
});
