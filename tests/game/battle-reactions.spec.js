import { DatabaseSync } from 'node:sqlite';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const dir = '.agent/tasks/reactions/raw';
const enabled = (process.env.BATTLE_REACTIONS || '1') === '1';

function expectedResult(kind, lang) {
  if (kind === 'dodge') return lang === 'ru' ? 'Уворот! Сохранено 1 HP' : 'Dodge! 1 HP saved';
  return lang === 'ru' ? 'Мощный удар! +1 к урону' : 'Power strike! +1 damage';
}

async function setup(page, request, lang, reducedMotion = false, speed, playThalla = false) {
  await resetDevDb(request);
  const session = await createSession(request, { telegramId: 31701, username: 'reflex' });
  const call = (path, method, data) => api(request, session.sessionKey, path, method, data);
  await call('/api/active-character', 'PUT', { mushroomId: playThalla ? 'thalla' : 'lomie' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  if (enabled && !speed) {
    // Limit this isolated QA run to a defensive ghost. Short random fights
    // can legitimately end before the second scheduled attack.
    const id = process.env.MUSHROOM_CAPTURE_RUN;
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    const db = new DatabaseSync('.agent/cache/runtime/' + id + '/game.sqlite', { readOnly: false });
    try {
      expect(db.prepare('UPDATE game_runs SET ghost_roster_json = ? WHERE id = ?')
        .run(JSON.stringify(['lomie', 'thalla']), run.id).changes).toBe(1);
    } finally { db.close(); }
    const ghost = await createSession(request, { telegramId: 31702, username: 'guard' });
    const opponent = (path, method, data) => api(request, ghost.sessionKey, path, method, data);
    await opponent('/api/active-character', 'PUT', { mushroomId: playThalla ? 'lomie' : 'thalla' });
    const other = await opponent('/api/game-run/start', 'POST', { mode: 'solo' });
    for (const [player, game] of [[opponent, other], [call, run]]) {
      await player('/api/dev/game-run/'+game.id+'/force-shop','POST',{ artifactIds: ['loam_scale','bark_plate','sporeblade'] });
      await player('/api/game-run/'+game.id+'/buy','POST',{ artifactId:'loam_scale', placement:{ x:2, y:0, rotated:0 } });
    }
  }
  await page.addInitScript(({key, lang}) => {
    localStorage.setItem('sessionKey', key);
    localStorage.setItem('mushroomPreferredLang', lang);
  }, {key: session.sessionKey, lang});
  if (speed || reducedMotion) await call('/api/settings','POST',{replaySpeed:speed,reducedMotion});
  const bootstrap = await call('/api/bootstrap');
  expect(bootstrap.battleReactions).toBe(enabled);
  expect(bootstrap.settings.replaySpeed).toBe(speed ?? 2);
  await page.goto('/prep');
  await waitForPrepReady(page);
  return {call, run};
}

async function finishFast(page, result) {
  await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
  const settled = result.pendingReaction && page.waitForResponse(r =>
    r.url().endsWith('/ready') && r.request().postDataJSON().action === 'auto');
  await page.locator('.arena .replay-speed-btn').last().click();
  return settled ? (await (await settled).json()).data : result;
}

async function shot(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, dir, name + '.png', { fullPage: false, preserveScroll: true, description: name });
}

async function checkPad(pad, lang) {
  const dodge = await pad.getAttribute('data-kind') === 'dodge';
  const label = lang === 'ru'
    ? (dodge ? 'Пропустить уворот' : 'Пропустить усиление')
    : (dodge ? 'Skip dodge' : 'Skip power strike');
  const skip = pad.getByRole('button', { name: label, exact: true });
  const box = await skip.boundingBox();
  const down = await pad.getByTestId('reaction-down').boundingBox();
  expect(box.x).toBeGreaterThan(down.x + down.width);
  expect(box.height).toBe(48);
  const offsets = await pad.locator('.reaction-keys button').evaluateAll(keys => keys.map(key => {
    const icon = getComputedStyle(key, '::before');
    return [Math.abs(parseFloat(icon.marginLeft) - parseFloat(icon.marginRight)),
      Math.abs(parseFloat(icon.marginTop) - parseFloat(icon.marginBottom)), icon.position];
  }));
  expect(offsets).toHaveLength(4);
  for (const [horizontal, vertical, position] of offsets) {
    expect(position).toBe('absolute');
    // Chromium distributes fractional key widths in 1/64 CSS pixel increments.
    expect(Math.max(horizontal, vertical)).toBeLessThan(0.02);
  }
}

if (!enabled) {
  test('[Req 6-M] normal solo bypasses the pilot and goes straight to the replay', async ({page,request}) => {
    await setup(page,request,'ru');
    await page.locator('.prep-ready-btn').click();
    await expect(page.locator('.arena-stage')).toBeVisible();
    await expect(page.getByTestId('reaction-start')).toHaveCount(0);
    await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
  });
} else {
  for (const speed of [4,8]) {
    test('[Req 6-M] saved speed ' + speed + ' starts a rated automatic round directly', async ({page,request}) => {
      await setup(page,request,'en',false,speed);
      const ready = page.waitForResponse(r => r.url().endsWith('/ready'));
      await page.locator('.prep-ready-btn').click();
      const response = await ready;
      expect(response.request().postDataJSON()).toEqual({roundNumber:1,reactions:false});
      const {data} = await response.json();
      expect(data.battle.ratedScope).toBe('one_sided');
      expect(data.lastRound.ratingAfter).not.toBe(data.lastRound.ratingBefore);
      await expect(page.locator('.arena-stage')).toBeVisible();
      await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
    });
  }
  for (const [device, viewport, lang] of [['mobile', MOBILE_VIEWPORT, 'ru'], ['desktop', DESKTOP_VIEWPORT, 'en']]) {
    test.describe(device, () => {
      test.use({ viewport, hasTouch: device === 'mobile' });
      test('[Req 6-M] start directly, follow the three directions, revisit the recorded hit', async ({page,request}) => {
        const mobile = device === 'mobile';
        page.setDefaultTimeout(6000);
        if (!mobile) await page.emulateMedia({ reducedMotion: 'reduce' });
        const {call} = await setup(page,request,lang);
        await expect(page.locator('#entry-splash')).toHaveCount(0);
        await expect(page.locator('.prep-ready-btn')).toBeInViewport({ratio:1});
        await shot(page, 'workshop-' + device);
        const first = page.waitForRequest(r => r.url().endsWith('/ready'));
        await page.locator('.prep-ready-btn').click();
        expect((await first).postDataJSON()).toMatchObject({roundNumber:1,reactions:true,periodic:true});
        await expect(page.locator('.reaction-choice')).toHaveCount(0);
        const actors = page.locator('.arena-scene .arena-actor');
        await expect(actors).toHaveCount(2);
        const positions = () => actors.evaluateAll(nodes => nodes.map(n => [n.offsetLeft, n.offsetTop, n.offsetParent.getBoundingClientRect().bottom]));
        const before = await positions();
        const pad = page.getByTestId('reaction-pad');
        await expect(pad).toBeVisible({timeout:15000});
        const dirs = await pad.getByTestId('reaction-step').evaluateAll(nodes => nodes.map(n => n.dataset.direction));
        expect(dirs).toHaveLength(3);
        const kind = await pad.getAttribute('data-kind');
        expect(kind).toBe(dirs[0] === dirs[2] ? 'dodge' : 'attack');
        const layout = await pad.locator('button').evaluateAll(nodes => nodes.map(node => {
          const r = node.getBoundingClientRect();
          return [r.width >= 48, r.height >= 48, r.bottom <= innerHeight,
            node.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))];
        }));
        await checkPad(pad, lang);
        const hint = lang === 'ru' ? 'Повтори стрелки' : 'Repeat the arrows';
        await expect(pad).toContainText(hint);
        await shot(page, 'input-' + device);
        expect(await positions()).toEqual(before);
        const hero = await actors.first().boundingBox();
        const keys = await pad.locator('.reaction-keys').boundingBox();
        expect(Math.abs(keys.x + keys.width/2 - hero.x - hero.width/2)).toBeLessThan(2);
        expect(keys.y + keys.height).toBeLessThanOrEqual(hero.y);
        expect(layout).toEqual(Array(5).fill([true,true,true,true]));
        const response = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'answer', {timeout:5000});
        // Capture both values on the same DOM update. The 180 ms test clock
        // can advance between two separate Playwright round trips.
        await page.evaluate(() => {
          const observer = new MutationObserver(() => {
            const result = document.querySelector('[data-testid="reaction-result"]');
            if (!result || !result.checkVisibility()) return;
            window.firstReaction = {
              text: result.textContent.trim(),
              index: Number(result.closest('.arena-stage').dataset.replayIndex)
            };
            observer.disconnect();
          });
          observer.observe(document.body, {subtree:true, childList:true});
        });
        const visualState = () => pad.evaluate(el => {
          const steps = [...el.querySelectorAll('.reaction-steps span')];
          const next = steps.find(s => s.hasAttribute('aria-current')).dataset.direction;
          const button = el.querySelector('[data-testid="reaction-' + next + '"]');
          return {
            sizes: steps.map(s => getComputedStyle(s, '::before').width),
            highlighted: getComputedStyle(button).backgroundImage.startsWith('linear-gradient'),
            skipColor: getComputedStyle(el.querySelector('.reaction-skip')).color,
            lineColor: getComputedStyle(el.querySelector('.reaction-time i')).backgroundColor,
          };
        });
        for (const [index,d] of dirs.entries()) {
          const state = await visualState();
          expect(state.sizes).toEqual(['30px','30px','30px']);
          expect(state.highlighted).toBe(true);
          expect(state.skipColor).toBe(state.lineColor);
          if (index === 1) await shot(page, 'step-two-' + device);
          if (mobile) await page.getByTestId('reaction-'+d).tap();
          else await page.keyboard.press('Arrow'+d[0].toUpperCase()+d.slice(1));
        }
        const {data: {pendingReaction: next}} = await (await response).json();
        expect(next.sequence).toEqual([]);
        const hit = next.battle.events.find(e => e.reaction);
        expect(hit.reaction.kind).toBe(kind);
        await expect.poll(() => page.evaluate(() => window.firstReaction)).toEqual({
          text: expectedResult(kind, lang), index: next.startIndex
        });
        const stage = page.locator('.arena-stage');
        const play = stage.locator('.arena-play');
        await play.click();
        const paused = await stage.getAttribute('data-replay-index');
        await page.waitForTimeout(700);
        await expect(stage).toHaveAttribute('data-replay-index', paused);
        await play.click();
        await expect(pad).toBeVisible({timeout:20000});
        await checkPad(pad, lang);
        await expect(pad).not.toContainText(hint);
        await shot(page, 'second-input-' + device);
        const second = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'answer');
        const more = await pad.getByTestId('reaction-step').evaluateAll(nodes => nodes.map(n => n.dataset.direction));
        for (const d of more) {
          if (mobile) await page.getByTestId('reaction-'+d).tap();
          else await page.keyboard.press('Arrow'+d[0].toUpperCase()+d.slice(1));
        }
        const accepted = await second;
        expect(accepted.request().postDataJSON().windowId).toBe(next.windowId);
        const data = await finishFast(page, (await accepted.json()).data);
        expect(data.battle.events.filter(e => e.reaction)).toHaveLength(2);
        expect(data.battle.ratedScope).toBe('one_sided');
        expect(data.lastRound.ratingAfter).not.toBe(data.lastRound.ratingBefore);
        await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
        await expect(page.locator('.reward-values > div')).toHaveCount(3);
        await expect(page.locator('.replay-result-button-full')).toBeInViewport({ratio:1});
        await page.locator('.round-sheet').evaluate(el => Promise.all(el.getAnimations({subtree:true})
          .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
        await shot(page, 'rewards-' + device);
        expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
        await page.goto('/replay/'+data.battle.id);
        await page.reload();
        await expect.poll(async () => Number(await page.locator('.arena-stage').getAttribute('data-replay-index')), {timeout:15000}).toBeGreaterThanOrEqual(next.battle.events.indexOf(hit));
        await page.locator('.arena-log-toggle').click();
        await page.locator('.turn-stamp select').selectOption(String(next.battle.events.indexOf(hit)));
        await expect(page.getByTestId('reaction-log')).toContainText(hit.reaction.before+' → '+hit.damage);
        await expect(pad).toHaveCount(0);
        await shot(page, 'log-' + device);
      });
    });
  }

  test('[Req 6-M] return to a visible wind-up and answer after two timeouts', async ({page,request}) => {
    await page.setViewportSize({width:1498,height:775});
    const {call} = await setup(page,request,'ru',false,undefined,true);
    const pad = page.getByTestId('reaction-pad');
    const actions = [];
    page.on('request', request => {
      if (request.url().endsWith('/ready')) {
        const {action, windowId} = request.postDataJSON();
        if (action) actions.push({action, windowId});
      }
    });
    // Headless Chromium keeps every tab visible. Exercise the browser event
    // while letting the real timers, network and SQLite server keep running.
    const hide = hidden => page.evaluate(hidden => {
      Object.defineProperties(document, {
        hidden: {configurable:true, value:hidden},
        visibilityState: {configurable:true, value:hidden ? 'hidden' : 'visible'}
      });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const response = action => page.waitForResponse(r => r.url().endsWith('/ready') &&
      r.request().postDataJSON().action === action, {timeout:30000});
    const ready = response(undefined);
    await page.locator('.prep-ready-btn').click();
    let pending = (await (await ready).json()).data.pendingReaction;
    await hide(true);
    await expect(page.locator('.arena-stage')).toHaveAttribute('data-live', /attack|dodge/, {timeout:15000});
    await page.waitForTimeout(300); // past the 200 ms wind-up
    expect(actions).toEqual([]);
    await expect(pad).toHaveCount(0);
    for (let i = 0; i < 3; i++) {
      expect(pending.sequence).toEqual([]);
      const opening = response('open');
      if (!i) await hide(false);
      const opened = (await (await opening).json()).data.pendingReaction;
      expect(opened.windowId).toBe(pending.windowId);
      await expect(pad).toBeVisible();
      await expect.poll(() => pad.locator('button').evaluateAll(nodes => nodes.filter(node => {
        const r = node.getBoundingClientRect();
        return !document.hidden && !node.disabled && node.checkVisibility({opacityProperty:true}) &&
          r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
          node.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
      }).length)).toBe(5);
      const action = i < 2 ? 'timeout' : 'answer';
      const settled = response(action);
      if (i === 0) await shot(page,'visible-after-windup');
      if (i === 2) {
        const steps = pad.getByTestId('reaction-step');
        for (let j = 0; j < 3; j++) {
          const direction = await steps.nth(j).getAttribute('data-direction');
          await pad.getByTestId('reaction-' + direction).click();
          if (j === 0) {
            await hide(true);
            await hide(false);
            await expect(pad.locator('.done')).toHaveCount(1);
            await shot(page,'third-window-return');
          }
        }
      }
      const result = (await (await settled).json()).data;
      expect(actions.slice(2*i)).toEqual(['open',action].map(action => ({action,windowId:opened.windowId})));
      if (i < 2) pending = result.pendingReaction;
      else {
        const final = await finishFast(page,result);
        expect(final.battle.events[opened.eventIndex].reaction.kind).toBe(opened.kind);
        expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
      }
    }
  });

  test('[Req 6-M] recover a disconnected wind-up on a narrow phone and skip without replaying the input', async ({page,request}) => {
    await page.setViewportSize({width:320,height:568});
    page.setDefaultTimeout(8000);
    const {call,run} = await setup(page,request,'ru');
    let dropped = false;
    await page.route('**/ready', route => {
      if (!dropped && route.request().postDataJSON().action === 'open') {
        dropped = true;
        return route.abort('failed');
      }
      return route.continue();
    });
    await page.locator('.prep-ready-btn').click();
    await expect(page.getByTestId('reaction-retry')).toBeInViewport({ratio:1, timeout:15000});
    const pending = (await call('/api/bootstrap')).pendingReaction;
    expect(pending.gameRunId).toBe(run.id);
    await page.reload();
    await expect(page.getByTestId('reaction-pad')).toBeVisible({timeout:15000});
    const keys = await page.locator('.reaction-keys').boundingBox();
    const hud = await page.locator('.arena .duel-fighters').boundingBox();
    expect(keys.y).toBeGreaterThanOrEqual(hud.y+hud.height);
    await checkPad(page.getByTestId('reaction-pad'), 'ru');
    await shot(page,'input-narrow');
    const skipped = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'skip');
    await page.getByTestId('reaction-skip').click();
    const response = await skipped;
    expect(response.request().postDataJSON().reactionId).toBe(pending.id);
    const data = await finishFast(page, (await response.json()).data);
    expect(data.battle.events.some(e => e.reaction)).toBe(false);
    expect(data.battle.ratedScope).toBe('one_sided');
    expect(data.lastRound.ratingAfter).not.toBe(data.lastRound.ratingBefore);
    await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
    expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
  });

  test('[Req 6-M] a lost accepted answer joins the next prefix and 4× settles only once', async ({page,request}) => {
    const { call } = await setup(page,request,'en');
    const requests = [];
    let next;
    await page.route('**/ready', async route => {
      const body = route.request().postDataJSON();
      if (body.action === 'answer') {
        requests.push(body);
        if (!next) {
          next = (await (await route.fetch()).json()).data.pendingReaction;
          return route.abort('failed');
        }
      }
      return route.continue();
    });
    await page.locator('.prep-ready-btn').click();
    const pad = page.getByTestId('reaction-pad');
    await expect(pad).toBeVisible({timeout:15000});
    const dirs = await pad.getByTestId('reaction-step').evaluateAll(nodes => nodes.map(n => n.dataset.direction));
    for (const d of dirs) await page.keyboard.press('Arrow'+d[0].toUpperCase()+d.slice(1));
    await page.getByTestId('reaction-retry').click();
    await expect(page.getByTestId('reaction-result')).toBeVisible();
    expect(requests).toEqual([requests[0],requests[0]]);
    const response = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'auto');
    await page.locator('.arena .replay-speed-btn').nth(1).click();
    const auto = await response;
    expect(auto.request().postDataJSON().windowId).toBe(next.windowId);
    const {data} = await auto.json();
    expect(data.battle.events.filter(e => e.reaction)).toHaveLength(1);
    await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:40000});
    expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
  });

  for (const action of ['mistake','fast-forward']) {
    test('[Req 6-M] '+action+' continues the ordinary battle without a second chance', async ({page,request}) => {
      page.setDefaultTimeout(8000);
      const {call} = await setup(page,request,'en');
      await page.locator('.prep-ready-btn').click();
      const pad = page.getByTestId('reaction-pad');
      await expect(pad).toBeVisible({timeout:15000});
      const settled = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === (action === 'mistake' ? 'answer' : 'auto'));
      if (action === 'mistake') {
        const first = await pad.getByTestId('reaction-step').first().getAttribute('data-direction');
        await page.keyboard.press(first === 'left' ? 'KeyD' : 'KeyA');
      } else {
        await page.locator('.arena .replay-speed-btn').last().click();
      }
      const result = (await (await settled).json()).data;
      const data = action === 'mistake' ? await finishFast(page, result) : result;
      expect(data.battle.events.some(e => e.reaction)).toBe(false);
      expect(data.battle.ratedScope).toBe('one_sided');
      expect(data.lastRound.ratingAfter).not.toBe(data.lastRound.ratingBefore);
      await expect(pad).toHaveCount(0);

      await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
      expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
    });
  }
}

// Keep the normal server-backed suite above at its short CI intervals. These
// frames require the production clock and a known attacker, order and damage.
const productionTempo = process.env.VITE_REPLAY_AUTOPLAY_MS === '1200' &&
  process.env.VITE_REPLAY_AUTOPLAY_FAST_MS === '600';

async function fixture(page, kind, scenario) {
  const attack = kind === 'attack';
  const zero = scenario === 'minimum';
  const eventIndex = zero ? 5 : attack ? 2 : 3;
  const sequence = ['left', 'up', attack ? 'right' : 'left'];
  const fighter = mushroomId => ({
    playerId: mushroomId, mushroomId, portraitId: 'default', activePortrait: 'default',
    loadout: { items: [0,1,2].map(y => ({ artifactId: 'sporeblade', x: 0, y, width: 2, height: 1 })) }
  });
  const snapshots = { left: fighter('thalla'), right: fighter('lomie') };
  if (zero) {
    snapshots.left = fighter('lomie');
    snapshots.left.loadout.items = [0,1,2].map(x => ({artifactId:'loam_scale',x,y:0,width:1,height:1}));
    snapshots.right = fighter('thalla');
    snapshots.right.loadout.items = [];
  }
  const ordinary = simulateBattle(snapshots, 'seed-0').events;
  const reaction = { eventIndex, kind };
  const { events } = simulateBattle(snapshots, 'seed-0', zero ? {reactions:[reaction]} : reaction);
  const hit = events[eventIndex];
  expect(hit.reaction.kind).toBe(kind);
  const pending = {
    ...(['minimum','wrong','timeout','late','skip'].includes(scenario) ? {windowId:scenario} : {}),
    id: 'reaction-motion', eventIndex, kind, sequence: [], serverNow: 0, expiresAt: null,
    battle: { id: 'reaction-motion', snapshots, events: ordinary.slice(0, eventIndex) }
  };
  const gate = Promise.withResolvers();
  let round;
  const actions = [];
  await page.route('**/ready', async route => {
    const body = route.request().postDataJSON();
    const send = data => route.fulfill({ json: { success: true, data } });
    if (!body.action) {
      // Use a real Ready envelope. Only this browser sees the fixed fight.
      round = (await (await route.fetch({ postData: { ...body, reactions: false } })).json()).data;
      return send({ pendingReaction: pending });
    }
    actions.push(body.action);
    if (body.action === 'open') return send({ pendingReaction: { ...pending, sequence, expiresAt: 5400 } });
    if (body.action === 'answer' && scenario === 'wrong') expect(body.input).toEqual([]);
    else if (body.action === 'answer') {
      expect(body.input).toEqual(sequence);
      if (scenario === 'retry' && actions.length === 2) return route.abort('failed');
      await gate.promise;
    }
    const resolved = body.action === 'answer' && !['late','wrong'].includes(scenario) ? events : ordinary;
    const finalSnapshots = scenario === 'portrait'
      ? { ...snapshots, left: { ...snapshots.left, activePortrait: 'unregistered' } } : snapshots;
    return send({ ...round, battle: { ...round.battle, snapshots: finalSnapshots, events: resolved } });
  });
  return { hit, eventIndex, actions, release: gate.resolve };
}

// Playwright's clock controls event progression. Sample Chromium's separate
// CSS timeline at precise offsets, including the delay of each animation.
async function sample(stage, ms) {
  return stage.evaluate((el, ms) => {
    for (const animation of el.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = ms;
    }
    return [...el.querySelectorAll('.arena-actor')].map(node => {
      const sprite = node.querySelector('.arena-sprite');
      const box = sprite.getBoundingClientRect();
      const lane = node.parentElement.getBoundingClientRect();
      return {
        x: box.x + box.width / 2 - lane.x - lane.width / 2,
        y: box.y + box.height / 2 - lane.bottom + node.offsetHeight / 2,
        filter: getComputedStyle(sprite).filter,
        animations: node.getAnimations().map(a => a.animationName)
      };
    });
  }, ms);
}

async function windup(page,speed,kind,eventIndex) {
  const now = Date.now();
  await page.clock.install({time:new Date(now - 1000)});
  await page.clock.pauseAt(new Date(now));
  await page.locator('.prep-ready-btn').click();
  const stage = page.locator('.arena-stage');
  const pad = page.getByTestId('reaction-pad');
  await expect(stage).toHaveAttribute('data-art','sheets');
  // 1× is a per-battle toggle, never a saved preference.
  if (speed === 1) await stage.locator('.replay-speed-btn').first().click();
  const interval = 1200 / speed;
  await expect(stage.locator('.arena-scene')).toHaveCSS('--duration', interval + 'ms');
  await page.clock.runFor(interval * eventIndex);
  await expect(stage).toHaveAttribute('data-live',kind);
  return {stage,pad,interval};
}

if (enabled && productionTempo) {
  test('[Req 6-M] minimum damage dodge shows zero separately from armor', async ({page,request}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await setup(page,request,'ru',true);
    const { eventIndex, release, hit } = await fixture(page,'dodge','minimum');
    const { stage, pad } = await windup(page,2,'dodge',eventIndex);
    await page.clock.runFor(200);
    await expect(pad).toBeVisible();
    release();
    for (const key of ['KeyA','KeyW','KeyA']) await page.keyboard.press(key);
    await expect(page.getByTestId('reaction-result')).toHaveText('Уворот! Сохранено 1 HP');
    await expect(stage.locator('.arena-loss span')).toHaveText('0');
    await expect(stage.locator('.arena-block')).toHaveText(String(hit.blockedDamage));
    await shot(page,'dodge-zero');
  });

  for (const [width, height, speed] of [[320,568,2], [375,667,1], [1280,800,2], [375,667,2]]) {
    for (const kind of ['attack','dodge']) {
      const name = 'motion-' + kind + '-' + width + '-x' + speed;
      test('[Req 6-M] ' + name + ' wind-up, delayed confirmation, contact and recovery', async ({page,request}) => {
        page.setDefaultTimeout(5000);
        await page.setViewportSize({width,height});
        const lang = width === 1280 ? 'en' : 'ru';
        await setup(page,request,lang);
        const {hit,eventIndex,actions,release} = await fixture(page,kind);
        const {stage,pad,interval} = await windup(page,speed,kind,eventIndex);
        // Chromium drops finished non-filling animations from getAnimations().
        // Freeze at creation so sampling also sees the brief strike on busy workers.
        await page.addStyleTag({ content: '.arena-stage[data-release] .arena-scene * { animation-play-state: paused !important; }' });
        const actor = kind === 'attack' ? 0 : 1;
        const mid = (await sample(stage,100))[actor];
        const wind = (await sample(stage,200))[actor];
        expect(Math.abs(mid.x)).toBeGreaterThan(Math.abs(wind.x) * .55);
        expect(Math.abs(mid.x)).toBeLessThan(Math.abs(wind.x));
        await shot(page,name + '-wind');
        await page.clock.runFor(200);
        await expect(pad).toBeVisible();
        await checkPad(pad,lang);
        const prompt = pad.getByRole('status');
        await expect(prompt).toContainText(lang === 'ru' ? 'Повтори стрелки' : 'Repeat the arrows');
        const title = await prompt.boundingBox();
        const steps = await pad.locator('.reaction-steps').boundingBox();
        expect(title.y + title.height).toBeLessThanOrEqual(steps.y);
        expect(title.y).toBeGreaterThanOrEqual((await pad.boundingBox()).y - 1);
        await shot(page,name + '-input');
        // Observe the two rings synchronously so even a busy screenshot
        // worker cannot miss their 110 ms lifetime or the final pad teardown.
        await stage.evaluate(el => {
          window.pulses = [];
          new MutationObserver(records => {
            for (const record of records) for (const node of record.addedNodes) {
              if (!node.classList?.contains('reaction-pulse')) continue;
              const {left,top,width,height} = node.getBoundingClientRect();
              window.pulses.push([left + width/2, top + height/2, getComputedStyle(node).pointerEvents]);
            }
          }).observe(el, {childList:true});
        });
        const press = async (direction,key) => {
          const points = await pad.evaluate((pad,dir) => {
            return [pad.querySelector('[data-testid=reaction-' + dir + ']'), pad.querySelector('[aria-current]')].map(n => {
              const r = n.getBoundingClientRect();
              return [r.left + r.width/2,r.top + r.height/2];
            });
          },direction);
          await page.keyboard.press(key);
          const rings = await page.evaluate(() => window.pulses.splice(0));
          expect(rings).toHaveLength(2);
          for (const [i,[x,y,pointer]] of rings.entries()) {
            expect(pointer).toBe('none');
            expect(Math.abs(x-points[i][0])).toBeLessThan(1);
            expect(Math.abs(y-points[i][1])).toBeLessThan(1);
          }
        };
        await press('left','KeyA');
        await expect(pad.locator('.done')).toHaveCount(1);
        await shot(page,name + '-step');
        await press('up','ArrowUp');
        if (kind === 'attack') await press('right','KeyD');
        else await press('left','KeyA');
        await expect(page.getByTestId('reaction-sent')).toBeVisible();
        await page.clock.runFor(900);
        await expect(stage).toHaveAttribute('data-replay-index',String(eventIndex-1));
        await expect(page.getByTestId('reaction-result')).toHaveCount(0);
        await expect(stage.locator('.reaction-pulse')).toHaveCount(0);
        await shot(page,name + '-waiting');
        release();
        await expect(stage).toHaveAttribute('data-release',kind);
        await expect(page.getByTestId('reaction-result')).toHaveText(expectedResult(kind, lang));
        await expect(page.getByTestId('reaction-result')).toBeInViewport({ratio:1});
        expect(actions).toEqual(['open','answer']);
        const impact = interval * .4;
        const start = await sample(stage,0);
        const releasePath = [];
        for (const time of [24,48,80,120,150]) releasePath.push((await sample(stage,time))[actor].x);
        expect(Math.abs(releasePath[0] - wind.x)).toBeLessThan(2);
        expect(Math.abs(releasePath.at(-1) - wind.x)).toBeGreaterThan(0.5);
        const approaching = await sample(stage,impact - 100);
        const contact = await sample(stage,impact);
        expect(start[actor].x).toBeCloseTo(wind.x,0);
        expect(start[actor].animations).not.toContain('arena-lunge');
        expect(Math.abs(approaching[actor].x)).toBeGreaterThan(10);
        expect(Math.abs(contact[actor].x)).toBeGreaterThan(Math.abs(approaching[actor].x));
        await expect(stage.locator('.arena-loss')).toBeVisible();
        const notice = await page.getByTestId('reaction-result').boundingBox();
        const counters = await stage.locator('.arena-bonuses button').evaluateAll(nodes =>
          nodes.map(n => n.getBoundingClientRect().top));
        expect(notice.y + notice.height).toBeLessThanOrEqual(Math.min(...counters));
        await shot(page,name + '-contact');
        const held = await sample(stage,impact + 50);
        expect(held[actor].x).toBeCloseTo(contact[actor].x,1);
        const bounce = await sample(stage,impact + 115);
        if (kind === 'dodge') {
          const defender = stage.locator('.arena-lane[data-side=left]');
          await expect(defender).toHaveAttribute('data-action','idle');
          await expect(defender.locator('.arena-sprite')).toHaveCSS('background-position-x','0%');
          await expect(defender.locator('.arena-loss span')).toHaveText('−' + hit.damage);
          await expect(defender.locator('[data-fx=contact]')).toHaveCSS('opacity','0');
          expect(bounce[0].animations).not.toContain('arena-react');
          expect(bounce[0].x).toBeLessThan(-10);
          expect(bounce[0].y).toBeLessThan(-8);
          expect(bounce[0].filter).toContain('drop-shadow');
          await shot(page,name + '-hop');
        } else {
          expect(approaching[0].filter).toContain('drop-shadow');
          expect(contact[0].filter).toContain('drop-shadow');
          const flash = stage.locator('[data-side=right] [data-fx=contact]');
          await sample(stage,impact - 1);
          await expect(flash).toHaveCSS('opacity','0');
          await sample(stage,impact);
          await expect(flash).toHaveCSS('opacity','1');
          await expect(flash.locator('circle')).toBeVisible();
        }
        const end = await sample(stage,interval - 1);
        for (const pose of end) {
          expect(Math.abs(pose.x)).toBeLessThan(1);
          expect(Math.abs(pose.y)).toBeLessThan(1);
        }
        console.log(name, JSON.stringify({wind,releasePath,approaching,contact,held,bounce,end}));
        await expect(page.getByTestId('reaction-result')).toHaveCSS('pointer-events','none');
        if (width === 375) {
          await page.locator('.arena-play').click();
          await expect(stage.locator('.arena-scene')).toHaveAttribute('data-motion','still');
          await page.locator('.arena-play').click();
          await expect(stage).not.toHaveAttribute('data-release',kind);
        }
        await page.clock.runFor(interval);
        await expect(stage).not.toHaveAttribute('data-release',kind);
        await expect(page.getByTestId('reaction-result')).toHaveCount(0);
      });
    }
  }
}

if (enabled && productionTempo) {
  test('[Req 6-M] motion-rapid accepts three consecutive presses once in one frame', async ({page,request}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await setup(page,request,'ru');
    const {eventIndex,actions,release} = await fixture(page,'dodge');
    const {pad} = await windup(page,2,'dodge',eventIndex);
    await page.clock.runFor(200);
    await expect(pad).toBeVisible();
    await pad.evaluate(() => {
      for (const code of ['KeyA','KeyW','KeyA','KeyD']) {
        for (const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{code}));
      }
    });
    await expect(page.getByTestId('reaction-sent')).toBeVisible();
    release();
    await expect(page.getByTestId('reaction-result')).toHaveText(expectedResult('dodge','ru'));
    expect(actions).toEqual(['open','answer']);
  });

  test('[Req 6-M] motion-retry resends only the submitted combination after a lost answer', async ({page,request}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await setup(page,request,'ru');
    const {eventIndex,actions,release} = await fixture(page,'attack','retry');
    const {stage,pad} = await windup(page,2,'attack',eventIndex);
    await page.clock.runFor(200);
    await expect(pad).toBeVisible();
    for (const key of ['KeyA','KeyW','KeyD']) await page.keyboard.press(key);
    const retry = page.getByTestId('reaction-retry');
    await expect(retry).toBeInViewport({ratio:1});
    await expect(pad).toHaveCount(0);
    await expect(page.getByTestId('reaction-result')).toHaveCount(0);
    await retry.click();
    await expect(page.getByTestId('reaction-sent')).toBeVisible();
    release();
    await expect(stage).toHaveAttribute('data-release','attack');
    await expect(page.getByTestId('reaction-result')).toHaveText('Мощный удар! +1 к урону');
    expect(actions).toEqual(['open','answer','answer']);
  });

  for (const variant of ['skip','wrong','timeout','late','wrong-ru','timeout-ru','late-ru','4x','8x','system','setting','portrait']) {
    const [scenario,lang = 'en'] = variant.split('-');
    test('[Req 6-M] motion-' + variant + ' settles once with the correct feedback', async ({page,request}) => {
      page.setDefaultTimeout(5000);
      if (scenario === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(lang === 'ru' ? MOBILE_VIEWPORT : DESKTOP_VIEWPORT);
      await setup(page,request,lang,scenario === 'setting');
      const {eventIndex,actions,release} = await fixture(page,'attack',scenario);
      const {stage,pad} = await windup(page,2,'attack',eventIndex);
      const spores = () => stage.locator('.arena-actor').first().evaluate(n => getComputedStyle(n,'::after').content);
      const reduced = ['system','setting'].includes(scenario);
      if (reduced) expect(await spores()).toBe('none');
      await page.clock.runFor(200);
      await expect(pad).toBeVisible();
      const fast = ['4x','8x'].includes(scenario);
      const answer = reduced || ['portrait','late'].includes(scenario);
      if (fast) await stage.locator('.replay-speed-btn').nth(scenario === '4x' ? 1 : 2).click();
      else if (scenario === 'wrong') await page.keyboard.press('KeyD');
      else if (scenario === 'timeout') {
        await page.clock.runFor(5399);
        await expect(pad).toBeVisible();
        await page.clock.runFor(20);
      } else if (answer) {
        release();
        await page.keyboard.press('KeyA');
        await page.keyboard.press('KeyW');
        await page.keyboard.press('KeyD');
      } else await page.getByTestId('reaction-skip').click();
      await expect(stage).toHaveAttribute('data-replay-index',String(eventIndex));
      const action = scenario === 'timeout' ? 'timeout' : (answer || scenario === 'wrong') ? 'answer' : 'skip';
      expect(actions).toEqual(['open',action]);
      await expect(pad).toHaveCount(0);
      await expect(page.getByTestId('reaction-sent')).toHaveCount(0);
      const miss = page.getByTestId('reaction-miss');
      const messages = lang === 'ru'
        ? {wrong:'Не та стрелка',timeout:'Время вышло',late:'Реакция не засчитана'}
        : {wrong:'Wrong arrow',timeout:'Time’s up',late:'Reaction not applied'};
      if (messages[scenario]) {
        await expect(miss).toHaveText(messages[scenario]);
        await expect(miss).toBeInViewport({ratio:1});
      } else await expect(miss).toHaveCount(0);
      if (messages[scenario] || ['skip','setting'].includes(scenario)) await shot(page,'motion-' + variant);
      if (reduced || scenario === 'portrait') {
        await expect(page.getByTestId('reaction-result')).toHaveText('Power strike! +1 damage');
        if (reduced) {
          expect(await spores()).toBe('none');
          await expect(stage.locator('.reaction-pulse')).toHaveCount(0);
        } else await expect(stage).toHaveAttribute('data-art','portraits');
      } else await expect(page.getByTestId('reaction-result')).toHaveCount(0);
      if (fast || reduced || scenario === 'portrait') {
        expect(await stage.locator('.arena-actor').evaluateAll(nodes =>
          nodes.flatMap(n => n.getAnimations({subtree:true}).map(a => a.animationName)))).toEqual([]);
      } else {
        await expect(stage).toHaveAttribute('data-release','normal');
        expect((await sample(stage,240))[0].x).toBeGreaterThan(30);
        expect((await sample(stage,590))[0].x).toBeCloseTo(0,0);
      }
    });
  }
}
