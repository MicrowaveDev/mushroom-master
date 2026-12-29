import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const dir = '.agent/tasks/reactions/raw';
const enabled = process.env.BATTLE_REACTIONS === '1';

async function setup(page, request, lang) {
  await resetDevDb(request);
  const session = await createSession(request, { telegramId: 31701, username: 'reflex' });
  const call = (path, method, data) => api(request, session.sessionKey, path, method, data);
  await call('/api/active-character', 'PUT', { mushroomId: 'axilin' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  if (enabled) {
    await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{ artifactIds: ['sporeblade'] });
    await call('/api/game-run/'+run.id+'/buy','POST',{ artifactId:'sporeblade', placement:{ x:2, y:0, rotated:0 } });
  }
  await page.addInitScript(({key, lang}) => {
    localStorage.setItem('sessionKey', key);
    localStorage.setItem('mushroomPreferredLang', lang);
  }, {key: session.sessionKey, lang});
  await page.route('**/api/bootstrap', async route => {
    const json = await (await route.fetch()).json();
    json.data.homeField.enabled = true;
    await route.fulfill({ json });
  });
  await page.goto('/prep');
  await waitForPrepReady(page);
  await page.locator('.prep-ready-btn').click();
  return {call, run};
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
    await expect(page.locator('.arena-stage')).toBeVisible();
    await expect(page.getByTestId('reaction-start')).toHaveCount(0);
    await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
  });
} else {
  for (const [device, viewport, lang] of [['mobile', MOBILE_VIEWPORT, 'ru'], ['desktop', DESKTOP_VIEWPORT, 'en']]) {
    test.describe(device, () => {
      test.use({ viewport, hasTouch: device === 'mobile' });
      test('[Req 6-M] choose reactions, follow the three directions, revisit the recorded hit', async ({page,request}) => {
        const mobile = device === 'mobile';
        page.setDefaultTimeout(6000);
        if (!mobile) await page.emulateMedia({ reducedMotion: 'reduce' });
        const {call} = await setup(page,request,lang);
        for (const id of ['reaction-auto','reaction-start','reaction-start-1']) {
          await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
        }
        await shot(page, 'choice-' + device);
        await page.getByTestId(mobile ? 'reaction-start' : 'reaction-start-1').click();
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
        await shot(page, 'input-' + device);
        expect(await positions()).toEqual(before);
        const hero = await actors.first().boundingBox();
        const keys = await pad.locator('.reaction-keys').boundingBox();
        expect(Math.abs(keys.x + keys.width/2 - hero.x - hero.width/2)).toBeLessThan(2);
        expect(keys.y + keys.height).toBeLessThanOrEqual(hero.y);
        expect(layout).toEqual(Array(5).fill([true,true,true,true]));
        const response = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'answer', {timeout:5000});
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
        const {data} = await (await response).json();
        const hit = data.battle.events.find(e => e.reaction);
        expect(hit.reaction.kind).toBe(kind);
        await expect(page.getByTestId('reaction-result')).toContainText(hit.reaction.before+' → '+hit.damage);
        await page.locator('.arena .replay-speed-btn').last().click();
        await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
        expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
        await page.goto('/replay/'+data.battle.id);
        await page.reload();
        await expect.poll(async () => Number(await page.locator('.arena-stage').getAttribute('data-replay-index'))).toBeGreaterThanOrEqual(data.battle.events.indexOf(hit));
        await page.locator('.arena-log-toggle').click();
        await page.locator('.turn-stamp select').selectOption(String(data.battle.events.indexOf(hit)));
        await expect(page.getByTestId('reaction-log')).toContainText(hit.reaction.before+' → '+hit.damage);
        await expect(pad).toHaveCount(0);
        await shot(page, 'log-' + device);
      });
    });
  }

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
    await page.getByTestId('reaction-start').click();
    await expect(page.getByTestId('reaction-retry')).toBeInViewport({ratio:1});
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
    const {data} = await response.json();
    expect(data.battle.events.some(e => e.reaction)).toBe(false);
    expect(data.lastRound.ratingAfter).toBe(data.lastRound.ratingBefore);
    await expect(page.getByTestId('reaction-pad')).toHaveCount(0);
    expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
  });

  for (const action of ['mistake','fast-forward']) {
    test('[Req 6-M] '+action+' continues the ordinary battle without a second chance', async ({page,request}) => {
      page.setDefaultTimeout(8000);
      const {call} = await setup(page,request,'en');
      await page.getByTestId('reaction-start').click();
      const pad = page.getByTestId('reaction-pad');
      await expect(pad).toBeVisible({timeout:15000});
      const settled = page.waitForResponse(r => r.url().endsWith('/ready') && r.request().postDataJSON().action === 'skip');
      if (action === 'mistake') {
        const first = await pad.getByTestId('reaction-step').first().getAttribute('data-direction');
        await page.keyboard.press(first === 'left' ? 'KeyD' : 'KeyA');
      } else {
        await page.locator('.arena .replay-speed-btn').last().click();
      }
      const { data } = await (await settled).json();
      expect(data.battle.events.some(e => e.reaction)).toBe(false);
      expect(data.lastRound.ratingAfter).toBe(data.lastRound.ratingBefore);
      await expect(pad).toHaveCount(0);
      if (action === 'mistake') await page.locator('.arena .replay-speed-btn').last().click();
      await expect(page.getByTestId('replay-rewards')).toBeVisible({timeout:30000});
      expect((await call('/api/bootstrap')).activeGameRun.currentRound).toBe(2);
    });
  }
}
