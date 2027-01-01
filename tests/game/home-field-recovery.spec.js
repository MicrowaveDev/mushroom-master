import { overrideField } from './qa-conditions.js';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded } from './screenshot-capture.js';

const shots = path.join(repoRoot, '.agent/tasks/home-field-e2b/raw/screenshots');
const engine = /\/assets\/mountField-[\w-]+\.js/;
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const stage = page => page.getByTestId('home-field-stage');
const ready = page => expect(stage(page)).toHaveAttribute('aria-busy', 'false', { timeout: 6500 });

async function setup(page, request, overrides = {}, hero = 'thalla') {
  await resetDevDb(request);
  const user = await createSession(request, {});
  if (hero) await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: hero });
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    overrideField(page, json.data.homeField, { enabled: true, ...overrides });
    await route.fulfill({ response, json });
  });
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey', key);
    window.logs = [];
    const warn = console.warn;
    console.warn = (event, data, ...rest) => {
      if (String(event).startsWith('home_field_')) window.logs.push([event, data, performance.now()]);
      warn(event, data, ...rest);
    };
    new MutationObserver(() => {
      if (document.querySelector('[data-testid=home-field-stage]')) window.start ??= performance.now();
    }).observe(document, { childList: true, subtree: true });
  }, user.sessionKey);
  const urls = [];
  page.on('request', r => urls.push(r.url()));
  page.on('pageerror', error => console.error('Page error', error.message));
  return { urls, sessionKey: user.sessionKey };
}

async function setupActive(page, request, config) {
  const session = await setup(page, request, config);
  const run = await api(request, session.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  return { ...session, runId: run.id };
}

const starts = urls => urls.filter(url => new URL(url).pathname === '/api/game-run/start');

async function startRun(page, button) {
  const started = page.waitForResponse('**/api/game-run/start');
  await button.click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  const response = await started;
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  await waitForPrepReady(page);
  await expect(page).toHaveURL(`/game-run/${data.id}`);
  return data.id;
}

async function resume(page, request, { sessionKey, urls, runId }, expectedStarts = 0) {
  expect(runId).toBeTruthy();
  await expect(page.getByTestId('field-action')).toHaveText(/К арене|To the arena/);
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  await expect(page).toHaveURL(`/game-run/${runId}`);
  const fresh = await api(request, sessionKey, '/api/bootstrap');
  expect(fresh.activeGameRun.id).toBe(runId);
  expect(fresh.activeGameRuns.map(run => run.id)).toEqual([runId]);
  expect(starts(urls)).toHaveLength(expectedStarts);
}

async function staticField(page, reason, roots = process.env.HOME_FIELD_G2 !== 'false') {
  // Wait for the authoritative bootstrap before checking the fallback reason.
  if (reason) await page.waitForFunction(() => window.logs.length, null, { timeout: 6800 });
  else await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('field-static')).toBeVisible({ timeout: 6800 });
  for (const id of ['field-menu', 'field-squad', 'field-action', 'field-retry']) {
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId(id)).toBeEnabled();
  }
  await expect(page.getByTestId('home-screen')).toHaveCount(0);
  await expect(page.getByTestId('home-field-reopen')).toHaveCount(0);
  await expect(page).toHaveURL(/\/home$/);
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator('canvas:not(.roots-still)')).toHaveCount(0);
  await expect(page.locator('canvas.roots-still[aria-hidden=true]')).toHaveCount(roots ? 1 : 0);
  if (roots) await expect(page.getByTestId('wake-mushroom')).toBeVisible();
  const logs = await page.evaluate(() => window.logs.map(([event, data, time]) => [event, data, time - (window.start ?? time)]));
  console.log('static field', logs);
  expect(logs.map(row => row.slice(0, 2))).toEqual(reason ? [['home_field_fallback', { reason }]] : []);
  if (reason && reason !== 'forced') expect(logs[0][2]).toBeLessThan(5200);
  if (reason === 'timeout') expect(logs[0][2]).toBeGreaterThan(4850);
}

for (const [name, config] of Object.entries({
  disabled: { enabled: false }, forced: { enabled: false, forceFallback: true }, unsupported: { renderer: 'other' }
})) {
  test('[Req 15-L] pre-import ' + name, async ({ page, request }) => {
    const active = await setupActive(page, request, config);
    await page.goto('/home');
    await staticField(page, name === 'forced' ? 'forced' : null);
    expect(active.urls.some(url => engine.test(url))).toBe(false);
    await resume(page, request, active);
  });
}

test('[Req 15-L] retry respects forced fallback until the server re-enables rendering', async ({ page, request }) => {
  const config = { forceFallback: true };
  const active = await setupActive(page, request, config);
  await page.goto('/home');
  await staticField(page, 'forced');
  const retry = page.getByTestId('field-retry');
  const check = page.waitForResponse('**/api/bootstrap');
  await retry.click();
  await check;
  await expect(retry).toBeVisible();
  expect(active.urls.some(url => engine.test(url))).toBe(false);
  await expect(page.getByTestId('field-action')).toHaveText(/К арене|To the arena/);
  config.forceFallback = false;
  await retry.click();
  await ready(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  await resume(page, request, active);
});

test('[Req 15-L] forced fallback without an active run starts once from the static field', async ({ page, request }) => {
  const session = await setup(page, request, { forceFallback: true });
  await page.goto('/home');
  await staticField(page, 'forced');
  expect(session.urls.some(url => engine.test(url))).toBe(false);
  const runId = await startRun(page, page.getByTestId('field-action'));
  expect(starts(session.urls)).toHaveLength(1);
  const fresh = await api(request, session.sessionKey, '/api/bootstrap');
  expect(fresh.activeGameRun.id).toBe(runId);
});

test('[Req 15-L] forced rollback after field start resumes the same run', async ({ page, request }) => {
  const config = { enabled: true };
  const session = await setup(page, request, config);
  await page.goto('/home');
  await ready(page);
  const runId = await startRun(page, page.getByTestId('field-action'));
  config.forceFallback = true;
  const before = session.urls.length;
  await page.goto('/home');
  await staticField(page, 'forced');
  expect(session.urls.slice(before).some(url => engine.test(url))).toBe(false);
  await resume(page, request, { ...session, runId }, 1);
});

test('[Req 15-A] [Req 15-E] fresh empty roster and picker', async ({ page, request }) => {
  const { urls } = await setup(page, request, {}, null);
  await page.goto('/home');
  await ready(page);
  await expect(page.locator('.field-empty')).toBeVisible();
  await expect(page.getByTestId('gate-arena')).toHaveAccessibleName(await page.locator('#field-command').innerText());
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('squad-thalla')).toBeFocused();
  expect(urls.some(url => /game-run\/start|spritesheet/.test(url))).toBe(false);
});

test('[Req 15-A] [Req 15-K] switching back to an approved sheet restores the renderer', async ({ page, request }) => {
  const { urls } = await setup(page, request);
  await page.goto('/home');
  await ready(page);
  await page.getByTestId('gate-arena').click();
  await page.getByTestId('field-squad').click();
  await expect(page.getByTestId('squad-thalla')).toHaveAttribute('aria-current', 'true');
  await page.getByTestId('squad-lomie').click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('field-static')).toBeVisible();
  await expect(page.getByTestId('field-squad')).toContainText('Ломиэ');
  expect(starts(urls)).toHaveLength(0);
  urls.length = 0;
  await page.reload();
  await staticField(page);
  expect(urls.some(url => engine.test(url))).toBe(false);
  await page.getByTestId('field-squad').click();
  await expect(page.getByTestId('squad-lomie')).toHaveAttribute('aria-current', 'true');
  await page.getByTestId('squad-thalla').click();
  await page.getByTestId('squad-confirm').click();
  await ready(page);
  expect(urls.some(url => url.endsWith('/api/game-run/start'))).toBe(false);
});

for (const [name, failure] of Object.entries({
  schema: null, import: engine, atlas: /main\.json\?/, malformed: /main\.json\?/,
  corrupt: /spritesheet\.png\?/, gate: /arena_mushroom_arch\.png\?/, hero: /spritesheet\.png\?/, grass: /grass_base_01\.png\?/, renderer: null
})) {
  test('[Req 15-L] recover from ' + name, async ({ page, request }) => {
    const active = await setupActive(page, request, name === 'schema' ? { mapVersion: 'invalid' } : {});
    if (failure) await page.route(failure, route => {
      if (name === 'malformed') return route.fulfill({ json: {} });
      if (name === 'corrupt') return route.fulfill({ contentType: 'image/png', body: 'not an image' });
      return route.abort();
    });
    if (name === 'renderer') await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await page.goto('/home');
    await staticField(page, name === 'renderer' ? 'webgl' : name === 'schema' ? 'schema' : 'atlas');
    await resume(page, request, active);
  });
}

test('[Req 15-L] slow static Home keeps the saved run usable while fighter images load', async ({ page, request }) => {
  const active = await setupActive(page, request, { roots: true, forceFallback: true });
  const held = Promise.withResolvers();
  await page.route(/\/(?:assets\/thalla-[\w-]+|portraits\/thalla\/default)\.png/, async route => {
    await held.promise;
    await route.continue();
  });
  const images = page.locator('.roots-space img, .field-face img');
  try {
    await page.goto('/home', { waitUntil: 'domcontentloaded' });
    await expect(images).toHaveCount(2);
    for (const img of await images.all()) {
      await expect(img).toHaveCSS('visibility', 'hidden');
      expect(await img.evaluate(el => getComputedStyle(el.parentElement, '::before').content)).toMatch(/[ТT]/);
    }
    await page.getByTestId('field-action').click({ trial: true });
  } finally { held.resolve(); }
  for (const img of await images.all()) await expect(img).toBeVisible();
  await resume(page, request, active);
});

test('[Req 15-L] retry a lost scene module without reloading Home or replacing the saved run', async ({ page, request }) => {
  const config = { roots: false };
  const active = await setupActive(page, request, config);
  await page.route(engine, route => route.abort());
  await page.goto('/home');
  await staticField(page, 'atlas', false);
  const retry = page.getByTestId('field-retry');
  await page.unroute(engine);
  const imports = () => active.urls.filter(url => engine.test(url));
  const attempts = imports().length;
  config.forceFallback = true;
  await retry.click();
  await expect.poll(() => page.evaluate(() => window.logs.at(-1)?.[1]?.reason)).toBe('forced');
  expect(imports()).toHaveLength(attempts);
  config.forceFallback = false;
  config.roots = true;
  await retry.click();
  await ready(page);
  expect(imports().length).toBeGreaterThan(attempts);
  await expect(page.locator('.wake-title')).toBeVisible();
  await expect(page.getByTestId('field-ring')).toHaveCount(0);
  await expect(page.getByTestId('wake-mushroom')).toBeVisible();
  expect(await page.evaluate(() => window.logs[0][1].reason)).toBe('atlas');
  await resume(page, request, active);
});

test('[Req 15-L] retry restores the animated field without starting or replacing the active run', async ({ page, request }) => {
  const active = await setupActive(page, request);
  // The loader may retry a failed image before declaring the scene unavailable.
  const gate = /arena_mushroom_arch\.png\?/;
  await page.route(gate, route => route.abort());
  await page.goto('/home');
  await staticField(page, 'atlas');
  await page.getByTestId('field-menu').click();
  await expect(page.getByTestId('home-field-classic')).toHaveCount(0);
  await page.getByTestId('field-profile').click();
  await expect(page.locator('.profile-header')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-profile')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-menu')).toBeFocused();
  await page.unroute(gate);
  await page.getByTestId('field-retry').click();
  await ready(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.getByTestId('field-static')).toHaveCount(0);
  await resume(page, request, active);
});

for (const late of ['import', 'image']) {
  test('[Req 15-L] single startup deadline and late ' + late, async ({ page, request }) => {
    const active = await setupActive(page, request);
    const release = Promise.withResolvers();
    let pending = false;
    const pattern = late === 'import' ? engine : /spritesheet\.png\?/;
    if (late === 'image') await page.route(engine, async route => {
      await new Promise(resolve => setTimeout(resolve, 1300));
      await route.continue();
    });
    await page.route(pattern, async route => {
      pending = true;
      await release.promise;
      await route.continue();
    });
    await page.goto('/home', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => pending).toBe(true);
    const host = await stage(page).elementHandle();
    if (late === 'image') expect(await host.evaluate(el => !!el.fieldGame?.loop.running)).toBe(true);
    await staticField(page, 'timeout');
    const done = page.waitForResponse(pattern, { timeout: 3000 }).catch(() => null);
    release.resolve();
    const response = await done;
    if (late === 'import') {
      await page.evaluate(async url => {
        await import(url);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, response.url());
    }
    await expect.poll(() => host.evaluate(el => !el.querySelector('canvas') && !el.fieldGame?.loop.running)).toBe(true);
    if (late === 'import') expect(await host.evaluate(el => !!el.fieldGame)).toBe(false);
    await staticField(page, 'timeout');
    await resume(page, request, active);
  });
}

test('[Req 15-L] missing decoration once on Canvas', async ({ page, request }) => {
  await setup(page, request, { roots: false });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await page.route(/leaf_sprout_01.png\?/, route => route.abort());
  await page.goto('/home');
  await ready(page);
  expect(await stage(page).evaluate(el => el.fieldGame.renderer.type)).toBe(1);
  await page.getByTestId('gate-journey').press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => window.logs.map(row => row.slice(0, 2)))).toEqual([
    ['home_field_asset_failed', { assetId: 'leaf_sprout_01', path: '/home-field/props/leaf_sprout_01.png' }]
  ]);
});

for (const [size, viewport] of Object.entries(sizes)) {
  test('[Req 15-B] [Req 15-L] versioned field and working static fallback ' + size, async ({ page, request }) => {
    const session = await setup(page, request, { roots: false });
    const { urls } = session;
    await page.setViewportSize(viewport);
    await page.goto('/home');
    await ready(page);
    const resources = urls.filter(url => url.includes('/home-field/')).map(url => new URL(url));
    // The interactive home loads versioned assets. Workshop decor belongs to a later screen.
    expect(resources.filter(url => !url.search).map(url => url.pathname)).toEqual([]);
    const assets = resources.filter(url => url.search);
    expect(new Set(assets.map(url => url.pathname)).size).toBe(14);
    expect(assets).toHaveLength(14);
    const version = assets[0].searchParams.get('v');
    expect(version).toMatch(/^[a-f0-9]{8}-[a-f0-9]{16}$/);
    expect(assets.every(url => url.searchParams.get('v') === version)).toBe(true);
    console.log(size, assets.map(url => url.pathname + url.search));
    const boxes = [];
    for (const id of ['gate-arena', 'gate-journey', 'field-action', 'field-menu']) {
      const node = page.getByTestId(id);
      await expect(node).toBeInViewport({ ratio: 1 });
      await node.click({ trial: true });
      const b = await node.boundingBox();
      for (const a of boxes) expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      boxes.push(b);
    }
    await page.keyboard.press('Tab');
    await assertImagesLoaded(page);
    await captureScreenshot(page, shots, size + '-field.png', { description: 'Eligible pilot Home' });
    await page.route(/journey_gate_under_construction.png\?/, route => route.abort());
    await page.reload();
    await staticField(page, 'atlas', false);
    await assertImagesLoaded(page);
    const start = page.getByTestId('field-action');
    await start.scrollIntoViewIfNeeded();
    await expect(start).toBeInViewport({ ratio: 1 });
    await captureScreenshot(page, shots, size + '-static.png', { description: 'Static field after missing gate' });
    const runId = await startRun(page, start);
    await page.goto('/home');
    await staticField(page, 'atlas', false);
    await resume(page, request, { ...session, runId }, 1);
  });
}
