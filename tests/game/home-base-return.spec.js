import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';
import { useEstateArt } from './home-base-art.js';
import { open } from './home-base-fixture.js';

const raw = path.join(repoRoot, '.agent/tasks/base-8b/raw/return');
test.skip(process.env.HOME_BASE_PILOT !== '1' || process.env.HOME_FIELD_ENABLED !== 'true', 'Requires both pilot flags');
test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function visit(page, request, earned) {
  page.setDefaultTimeout(9000);
  if (process.env.HOME_BASE_ART === '1') await useEstateArt(page);
  const home = await open(page, request, earned);
  const { sessionKey, stage, ui } = home;
  const call = (url, method, data) => api(request, sessionKey, url, method, data);
  const balance = async () => {
    const b = await call('/api/bootstrap');
    return { xp: b.progression.thalla.mycelium, spores: b.wallet.balances.soft_coin };
  };
  const walk = async () => {
    await expect(page.getByTestId('field-hint')).toBeVisible();
    await expect(ui('invite')).toHaveCount(0);
    const b = await page.getByTestId('field-ring').boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.getByTestId('field-hint')).toHaveCount(0);
    await expect.poll(async () => (await home.frame()).target).toBeNull();
  };
  const trail = () => stage.evaluate(el => el.fieldGame.scene.scenes[0].children.getByName('lantern-trail')?.visible);
  const shot = name => captureScreenshot(page, raw, name + '.png', { description: 'First lantern · ' + name });
  return { ...home, call, balance, walk, trail, shot, arena: page.getByTestId('field-action') };
}

test('[Req 15-B5/C/K/N, 9-A] earn mycelium, finish rewards, place a lantern and resume a new run', async ({ page, request }) => {
  test.setTimeout(180000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const starts = [];
  page.on('request', r => { if (r.url().endsWith('/game-run/start')) starts.push(r.postDataJSON().mode); });
  const { stage, ui, walk, read, arena, balance, shot, call, trail } = await visit(page, request, false);
  await page.evaluate(() => { delete window.fieldMock; });
  const before = await balance();
  expect(before.xp).toBe(0);
  expect((await read()).level).toBe(0);
  await walk();
  await expect(ui('open')).toHaveCount(0);
  await expect(ui('invite')).toHaveCount(0);
  await shot('zero');
  await arena.tap();
  await waitForPrepReady(page);
  const run = (await call('/api/bootstrap')).activeGameRun;
  for (let round = 1; round <= 9; round++) {
    await waitForPrepReady(page);
    await page.locator('.prep-ready-btn').tap();
    await expect(page.getByTestId('replay-rewards')).toBeVisible({ timeout: 30000 });
    await expect(stage).toHaveCount(0);
    const data = await call('/api/game-run/' + run.id);
    console.log('round', round, data.status, data.player.wins, data.player.losses, await balance());
    if (round === 1) {
      expect((await balance()).xp).toBeGreaterThan(0);
      expect(await read()).toMatchObject({ level: 1, introduced: false, placements: [] });
      await shot('reward');
    }
    await page.locator('.replay-result-button-full').tap();
    if (data.status === 'completed') break;
  }
  await expect(page.locator('.recap .secondary')).toBeVisible();
  await expect(stage).toHaveCount(0);
  const after = await balance();
  expect(after.xp).toBeGreaterThan(0);
  await expect(page.getByTestId('run-earnings').locator('b').first()).toHaveText('+' + after.xp);
  await shot('recap');
  await page.locator('.recap .secondary').tap();
  await expect(ui('first')).toHaveText('Поставить первый фонарь');
  await expect(page.getByTestId('field-wallet').locator('b')).toHaveText([String(after.xp), String(after.spores)]);
  expect(await trail()).toBe(true);
  await targets(page);
  await shot('return');
  await ui('first').tap();
  await expect(ui('cell-0')).toBeFocused();
  await ui('cell-6').tap();
  await shot('preview');
  await ui('place').tap();
  await expect(ui('status')).toHaveText('Сохранено');
  await shot('placed');
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  expect(await trail()).toBe(false);
  await page.reload();
  await expect(ui('open')).toBeEnabled();
  await expect(ui('invite')).toHaveCount(0);
  expect(await read()).toMatchObject({ introduced: true, placements: [{ objectId: 'mushroom_lantern', col: 6, row: 1 }] });
  expect(await balance()).toEqual(after);
  await page.evaluate(() => { delete window.fieldMock; });
  await arena.tap();
  await waitForPrepReady(page);
  await page.goBack();
  await expect(arena).toHaveAccessibleName('Продолжить');
  await arena.tap();
  await waitForPrepReady(page);
  expect(starts).toEqual(['solo', 'solo']);
});

async function targets(page) {
  const boxes = [];
  for (const id of ['base-first', 'base-skip', 'field-notifications', 'field-menu', 'field-action', 'base-open', 'gate-journey', 'gate-arena']) {
    const button = page.getByTestId(id);
    await expect(button).toBeInViewport({ ratio: 0.99 });
    const box = await button.evaluate(el => {
      const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
      return { left, top, right, bottom, width, height, fits: el.scrollWidth <= el.clientWidth,
        hit: el.contains(document.elementFromPoint(left + width / 2, top + height / 2)) };
    });
    expect(box.hit, id).toBeTruthy();
    if (!id.startsWith('gate')) {
      expect(box.fits, id).toBeTruthy();
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(44);
    }
    for (const b of boxes) expect(box.left >= b.right || box.right <= b.left ||
      box.top >= b.bottom || box.bottom <= b.top, id + ' vs ' + b.id).toBe(true);
    boxes.push({ id, ...box });
  }
}

test('[Req 15-B5/I/J/M] returning player can cancel, skip offline, check and retry across hero changes', async ({ page, request }) => {
  const { call, stage, walk, trail, ui, shot, read, balance, arena } = await visit(page, request, true);
  await call('/api/settings', 'POST', { reducedMotion: true });
  await page.reload();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('html')).toHaveClass(/reduced-motion/);
  const before = await balance();
  await walk();
  await expect(ui('first')).toBeVisible();
  expect(await trail()).toBe(true);
  for (const [width, height] of [[375,667], [1280,800], [1440,900], [348,620], [620,348]]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: 'html{font-size:' + (width === 348 || height === 348 ? 125 : 100) +
      '%!important;--tg-content-safe-area-inset-top:18px;--tg-safe-area-inset-bottom:12px;--tg-safe-area-inset-left:' +
      (height === 348 ? 54 : 5) + 'px;--tg-safe-area-inset-right:6px}' });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await shot('invite-' + width);
    await targets(page);
  }
  await page.setViewportSize({ width: 348, height: 620 });
  await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:5px}' });
  await page.getByTestId('field-menu').tap();
  await expect(ui('invite')).toHaveCount(0);
  await page.getByRole('button', { name: 'EN', exact: true }).tap();
  await page.keyboard.press('Escape');
  await expect(ui('first')).toHaveAccessibleName('Place your first lantern');
  await targets(page);
  await shot('english');
  await ui('first').press('Enter');
  await expect(ui('cell-0')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ui('mushroom_lantern')).toBeFocused();
  await page.evaluate(() => window.nativeBack());
  await expect(ui('open')).toBeFocused();
  expect((await read()).introduced).toBe(false);
  const endpoint = '**/api/home-base';
  await page.route(endpoint, r => r.abort());
  await ui('skip').tap();
  await expect(ui('skip')).toHaveText('Offline. Check');
  await targets(page);
  await expect(arena).toBeEnabled();
  await shot('offline');
  await page.unroute(endpoint);
  await ui('skip').tap();
  await expect(ui('skip')).toHaveText('Not saved. Retry skip');
  await targets(page);
  await shot('retry');
  await ui('skip').press('Enter');
  await expect(ui('open')).toBeFocused();
  expect(await read()).toMatchObject({ revision: 1, introduced: true, placements: [] });
  expect(await trail()).toBe(false);
  for (const mushroomId of ['kirt', 'thalla']) {
    await call('/api/active-character', 'PUT', { mushroomId });
    expect((await read()).level).toBe(1);
    await page.reload();
    if (mushroomId === 'kirt') await expect(page.getByTestId('field-static')).toBeVisible();
    else await expect(ui('open')).toBeEnabled();
    await expect(ui('invite')).toHaveCount(0);
  }
  expect(await balance()).toEqual(before);
});

test('[Req 15-B5/C/K] ignore the invitation, continue directly, keep the offer unconsumed', async ({ page, request }) => {
  const { arena, walk, ui, read, stage } = await visit(page, request, true);
  await walk();
  await expect(ui('invite')).toBeVisible();
  await page.evaluate(() => { delete window.fieldMock; });
  await arena.tap();
  await waitForPrepReady(page);
  await page.goBack();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(ui('invite')).toHaveCount(0);
  await expect(arena).toHaveAccessibleName('Продолжить');
  await arena.tap();
  await waitForPrepReady(page);
  expect(await read()).toMatchObject({ revision: 0, introduced: false, placements: [] });
});

test('[Req 15-B5/J/K] pending and retried skip preserves a concurrent placement on a narrow phone', async ({ page, request }) => {
  await page.setViewportSize({ width: 348, height: 620 });
  const { call, ui, walk, read, frame, shot, balance, arena } = await visit(page, request, true);
  const before = await balance();
  await page.addStyleTag({ content: 'html{font-size:125%!important;--tg-safe-area-inset-left:5px;--tg-safe-area-inset-right:6px}' });
  await walk();
  const endpoint = '**/api/home-base';
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  let writes = 0;
  await page.route(endpoint, async r => {
    if (r.request().method() === 'GET') return r.continue();
    writes++;
    await delayed;
    await r.abort();
  });
  await ui('skip').tap();
  await expect(ui('skip')).toHaveText('Сохраняем…');
  await targets(page);
  await shot('pending');
  await page.setViewportSize({ width: 414, height: 896 });
  await expect(ui('skip')).toHaveText('Сохраняем…');
  await targets(page);
  await shot('pending-414');
  await page.setViewportSize({ width: 348, height: 620 });
  await expect(arena).toBeEnabled();
  await ui('skip').evaluate(el => el.click());
  release();
  await expect(ui('skip')).toHaveText('Ошибка. Повторить');
  expect(writes).toBe(1);
  await targets(page);
  await shot('retry-ru');
  await page.unroute(endpoint);
  const save = (expectedRevision, placements) => call('/api/home-base', 'PUT',
    { mapVersion: 2, expectedRevision, introduced: false, placements });
  await save(0, []);
  await ui('skip').tap();
  await expect.poll(async () => (await read()).revision).toBe(1);
  await expect(ui('skip')).toHaveAttribute('aria-disabled', 'false');
  await targets(page);
  await shot('conflict');
  const actual = await save(1, [{ objectId: 'mushroom_house', col: 7, row: 0 }]);
  await ui('skip').tap();
  await expect(ui('invite')).toHaveCount(0);
  expect((await frame()).walls).toContain('mushroom_house');
  await page.reload();
  await expect(ui('open')).toBeEnabled();
  await expect(ui('invite')).toHaveCount(0);
  expect(await read()).toEqual(actual);
  expect(await balance()).toEqual(before);
});

test('[Req 15-B5/A/N] Kirt earns the unlock, Thalla keeps her own HUD and a lost skip response is recovered', async ({ page, request }) => {
  const { call, stage, ui, walk, read, shot } = await visit(page, request, false);
  await call('/api/active-character', 'PUT', { mushroomId: 'kirt' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  await call('/api/game-run/' + run.id + '/ready', 'POST', {});
  await call('/api/game-run/' + run.id + '/abandon', 'POST', {});
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const before = await call('/api/bootstrap');
  expect(before.progression.kirt.mycelium).toBeGreaterThan(0);
  expect(before.progression.thalla.mycelium).toBe(0);
  await page.reload();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await walk();
  await expect(ui('first')).toBeVisible();
  await expect(page.getByTestId('field-wallet').locator('b')).toHaveText(['0', String(before.wallet.balances.soft_coin)]);
  await shot('shared');
  const methods = [];
  await page.route('**/api/home-base', async r => {
    methods.push(r.request().method());
    if (r.request().method() === 'GET') return r.continue();
    await r.fetch();
    await r.abort();
  });
  await ui('skip').tap();
  await expect(ui('invite')).toHaveCount(0);
  expect(methods).toEqual(['PUT', 'GET']);
  expect(await read()).toMatchObject({ introduced: true, revision: 1, placements: [] });
  const after = await call('/api/bootstrap');
  expect(after.wallet.balances).toEqual(before.wallet.balances);
  for (const id of ['thalla', 'kirt']) expect(after.progression[id].mycelium).toBe(before.progression[id].mycelium);
});

async function firstRound(page, request) {
  const home = await visit(page, request, false);
  const { walk, arena, call } = home;
  await walk();
  await page.evaluate(() => { delete window.fieldMock; });
  await arena.tap();
  await waitForPrepReady(page);
  const run = (await call('/api/bootstrap')).activeGameRun;
  await page.locator('.prep-ready-btn').tap();
  await expect(page.getByTestId('replay-rewards')).toBeVisible({ timeout: 30000 });
  await page.locator('.replay-result-button-full').tap();
  await waitForPrepReady(page);
  return { ...home, run };
}

async function backToField(page, { stage, arena, ui, run }) {
  await page.goBack();
  if (new URL(page.url()).pathname === '/game-run/' + run.id) await page.goBack();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(arena).toHaveAccessibleName('Продолжить');
  await expect(ui('invite')).toHaveCount(0);
}

async function resumedRound(page, { call, run, read }) {
  await waitForPrepReady(page);
  await expect(page.locator('.run-round-heading')).toContainText('2');
  expect((await call('/api/bootstrap')).activeGameRun.id).toBe(run.id);
  expect((await read()).introduced).toBe(false);
}

test('[Req 15-B5/C/N] returning mid-run after the first reward keeps Continue and the new balance', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const home = await firstRound(page, request);
  const { ui, arena, shot, balance } = home;
  await backToField(page, home);
  const after = await balance();
  await expect(page.getByTestId('field-wallet').locator('b')).toHaveText([String(after.xp), String(after.spores)]);
  await expect(ui('open')).toBeEnabled();
  await shot('continue');
  await arena.tap();
  await resumedRound(page, home);
});

for (const action of ['Continue', 'Menu']) {
  test('[Req 15-B5/C/M/N] delayed unlock during ' + action, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const home = await firstRound(page, request);
    const { arena, ui, stage, shot, balance } = home;
    const after = await balance();
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      await held;
      await route.fulfill({ response });
    }, { times: 1 });
    await backToField(page, home);
    await expect(ui('open')).toHaveCount(0);
    const wallet = page.getByTestId('field-wallet').locator('b');
    if (action === 'Continue') {
      // Separate arrival from departure. Release the real response only after
      // the exit veil starts rising, then observe when the new HUD is painted.
      await expect.poll(() => stage.evaluate(el =>
        el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
      await stage.evaluate(el => {
        const observer = new MutationObserver(() => {
          if (el.querySelector('canvas') && document.querySelector('.field-values b')?.textContent !== '0') {
            window.awardDuringExit = el.fieldGame.scene.scenes[0].children.getByName('veil').alpha;
            observer.disconnect();
          }
        });
        observer.observe(el.closest('.field-shell'), { subtree: true, characterData: true, childList: true });
      });
      await arena.tap();
      await page.waitForFunction(() => {
        const game = document.querySelector('[data-testid=home-field-stage]')?.fieldGame;
        return game?.scene.scenes[0].children.getByName('veil').alpha > 0;
      }, null, { timeout: 1500 });
      release();
      await resumedRound(page, home);
      const veil = await page.evaluate(() => window.awardDuringExit);
      expect(veil).toBeGreaterThan(0);
      expect(veil).toBeLessThan(1);
      console.log('Balance visible during departure, veil opacity', veil);
    } else {
      const menu = page.getByTestId('field-menu');
      await menu.tap();
      await expect(page.getByTestId('field-profile')).toBeVisible();
      release();
      await expect(wallet).toHaveText([String(after.xp), String(after.spores)]);
      await expect(page.getByTestId('field-profile')).toBeVisible();
      await expect(ui('open')).toHaveCount(0);
      await shot('late-menu');
      await page.keyboard.press('Escape');
      await expect(ui('open')).toBeEnabled();
      await expect(menu).toBeFocused();
      await arena.tap();
      await resumedRound(page, home);
    }
  });
}
