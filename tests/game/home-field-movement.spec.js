import path from 'node:path';
import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/home-field-b/raw');
test.use({ hasTouch: true });

async function open(page, request, mobile, debug = false) {
  await resetDevDb(request);
  const user = await createSession(request, { telegramId: 6403, username: 'walker', name: 'Walker' });
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey', key);
    // Keep observing dwell frames after arrival. Real navigation is covered by E1.
    window.fieldMock = async () => {};
  }, user.sessionKey);
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto('/home?field=1' + (debug ? '&fieldDebug=1' : ''));
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await stage.evaluate(el => {
    const game = el.fieldGame;
    const scene = game.scene.scenes[0];
    el.trace = { frames: [], events: [] };
    for (const name of ['field-target', 'field-entry', 'field-cancel']) {
      game.events.on(name, data => el.trace.events.push({ name, ...data, frame: el.trace.frames.length }));
    }
    scene.events.on('postupdate', () => {
      const player = scene.children.getByName('player');
      const b = scene.view.bounds(player.getBounds());
      const canvas = game.canvas;
      const rect = canvas.getBoundingClientRect();
      const stage = el.getBoundingClientRect();
      if (b.x < 0 || b.y < 0 || b.x + b.width > canvas.width || b.y + b.height > canvas.height ||
          rect.left < stage.left || rect.right > stage.right || rect.top < stage.top || rect.bottom > stage.bottom) {
        el.trace.clipped = { b, width: canvas.width, height: canvas.height, rect, stage };
      }
      el.trace.frames.push({ ...scene.walk.foot, target: scene.walk.target });
    });
  });
  const calls = [];
  page.on('request', r => {
    const { pathname } = new URL(r.url());
    // HomeField refreshes the bell every 8 s, even when the player stands still.
    if (r.method() === 'GET' && pathname === '/api/friends/challenges') return;
    if (pathname.startsWith('/api/')) calls.push(r.method() + ' ' + pathname);
  });
  const handle = await stage.elementHandle();
  const wait = condition => page.waitForFunction(condition, handle, { timeout: 7000 });
  await wait(el => el.trace.frames.length > 0);
  const point = (x, y) => stage.evaluate((el, p) => {
    const b = el.getBoundingClientRect();
    const screen = el.fieldGame.scene.scenes[0].view.project(p);
    return [b.x + screen.x, b.y + screen.y];
  }, { x, y });
  async function save(name) {
    const trace = await stage.evaluate(el => el.trace);
    await fs.mkdir(raw, { recursive: true });
    await fs.writeFile(path.join(raw, name + '.json'), JSON.stringify(trace));
    expect(calls).toEqual([]);
    expect(trace.clipped).toBeFalsy();
    expect(trace.frames.some(p => map.collision.some(r =>
      Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h)) <= 28))).toBe(false);
    return trace;
  }
  return { stage, wait, point, save };
}

async function capture(page, stage, name, description) {
  const canvas = stage.locator('canvas');
  const exit = page.getByTestId('field-menu');
  await expect(canvas).toBeInViewport({ ratio: 1 });
  await expect(exit).toBeInViewport({ ratio: 1 });
  await exit.click({ trial: true });
  const box = await canvas.boundingBox();
  expect(box).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  const player = await stage.evaluate(el => {
    const scene = el.fieldGame.scene.scenes[0];
    return scene.view.bounds(scene.children.getByName('player').getBounds());
  });
  for (const id of ['arena', 'journey']) {
    const gate = page.getByTestId('gate-' + id);
    await gate.click({ trial: true });
    const label = gate.locator('span');
    await expect(label).toBeInViewport({ ratio: 1 });
    const b = await label.boundingBox();
    expect(b.y + b.height <= box.y + player.y || b.y >= box.y + player.y + player.height ||
      b.x + b.width <= box.x + player.x || b.x >= box.x + player.x + player.width).toBe(true);
  }
  await captureScreenshot(page, path.join(raw, 'screenshots'), name + '.png', { description });
}

for (const { id, approach } of map.hotspots) {
  for (const mode of ['tap', 'hold', 'mouse', 'keys']) {
    test(`[Req 15-G] [Req 15-H] ${mode} to ${id} from spawn`, async ({ page, request }) => {
      const mobile = mode === 'tap' || mode === 'hold';
      const { stage, point, wait, save } = await open(page, request, mobile);
      const gate = page.getByTestId('gate-' + id);
      const frames = (mode === 'tap' || mode === 'mouse') && id === 'arena';
      const size = mobile ? 'mobile' : 'desktop';
      if (frames) await capture(page, stage, size + '-1', 'Both gates and the marker at spawn before selecting Arena.');
      if (mode === 'keys') {
        const side = id === 'arena' ? 'ArrowRight' : 'a';
        const up = id === 'arena' ? 'ArrowUp' : 'w';
        await page.keyboard.down(side);
        await wait(el => Math.abs(el.trace.frames.at(-1).x - 896) >= 278);
        await page.keyboard.up(side);
        await page.keyboard.down(up);
        await wait(el => el.fieldGame.isPaused);
        await page.keyboard.up(up);
      } else if (mode === 'hold') {
        const client = await page.context().newCDPSession(page);
        const touch = (type, [x, y] = []) => client.send('Input.dispatchTouchEvent', {
          type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
        });
        await touch('touchStart', await point(896, 630));
        await wait(el => el.trace.frames.at(-1).y < 720);
        await touch('touchMove', await point(approach.x, 320));
        await wait(el => el.trace.events.some(e => e.name === 'field-entry'));
        await touch('touchEnd');
      } else {
        if (mobile) await gate.tap();
        else await gate.click();
        if (frames) {
          await wait(el => el.trace.frames.at(-1).x > 980);
          await capture(page, stage, size + '-2', 'Marker walking diagonally from spawn toward Arena.');
        }
      }
      await wait(el => !el.trace.frames.at(-1).target && el.trace.events.some(e => e.name === 'field-entry'));
      if (id === 'journey') {
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
      } else {
        await expect(page.getByTestId('arena-road')).toBeVisible();
        await page.getByTestId('arena-road-back').click();
        await expect(page.getByTestId('arena-road')).toBeHidden();
      }
      await wait(el => el.trace.frames.length > el.trace.events.find(e => e.name === 'field-entry').frame + 30);
      if (frames) await capture(page, stage, size + '-3', 'Marker resting at the Arena approach below the arch.');
      const trace = await save(mode + '-' + id);
      const p = trace.frames.at(-1);
      // Free steering and Journey stop at first contact with the hotspot.
      if (id === 'journey' || mode === 'keys') {
        const { rect } = map.hotspots.find(h => h.id === id);
        expect(p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h).toBe(true);
        expect(p).toEqual(trace.frames[trace.events.find(e => e.name === 'field-entry').frame]);
      } else expect(Math.hypot(p.x - approach.x, p.y - approach.y)).toBeLessThan(0.01);
      const entries = trace.events.filter(e => e.name === 'field-entry');
      expect(entries).toEqual([expect.objectContaining({ gate: id, heroId: 'thalla', requestId: expect.any(Number) })]);
      if (mode !== 'keys') expect(trace.events.find(e => e.name === 'field-target').requestId).toBe(entries[0].requestId);
    });
  }
}

test('[Req 15-H] blocked tap, redirect behind bush, replace Arena with Journey and dwell', async ({ page, request }) => {
  const { stage, point, wait, save } = await open(page, request, true, true);
  const tap = async (x, y) => page.touchscreen.tap(...await point(x, y));
  await tap(896, 880);
  await wait(el => el.trace.events.some(e => e.reason === 'collision'));
  expect(await stage.evaluate(el => el.trace.frames.at(-1))).toMatchObject({ facing: 'down', target: null });
  await capture(page, stage, 'debug', 'Yellow foot collider stopped above the bottom bush. Red solids, cyan triggers and white movement limits.');
  await tap(700, 880);
  await wait(el => !el.trace.frames.at(-1).target && el.trace.frames.at(-1).x < 720);
  await tap(1100, 880);
  await wait(el => el.trace.frames.at(-1).y < 850);
  await page.getByTestId('gate-arena').tap();
  await wait(el => el.trace.frames.at(-1).x > 840);
  await page.getByTestId('gate-journey').tap();
  await wait(el => el.trace.events.some(e => e.gate === 'journey' && e.name === 'field-entry'));
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await wait(el => el.trace.frames.length > el.trace.events.at(-1).frame + 45);
  const trace = await save('redirect');
  expect(trace.events.filter(e => e.name === 'field-entry').map(e => e.gate)).toEqual(['journey']);
  const arena = trace.events.find(e => e.gate === 'arena');
  expect(trace.events).toContainEqual(expect.objectContaining({ reason: 'redirect', requestId: arena.requestId }));
});

test('[Req 15-B] [Req 15-H] phone edges, rotation and Squad cancels walk before changing fighters', async ({ page, request }) => {
  const { stage, wait, save } = await open(page, request, true);
  await page.keyboard.down('ArrowLeft');
  await wait(el => el.trace.events.some(e => e.reason === 'collision'));
  await page.keyboard.up('ArrowLeft');
  expect(await stage.evaluate(el => el.trace.frames.at(-1).x)).toBe(map.walkBounds.x);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width === el.clientWidth)).toBe(true);
  await page.keyboard.down('ArrowRight');
  await wait(el => el.trace.events.filter(e => e.reason === 'collision').length === 2);
  await page.keyboard.up('ArrowRight');
  expect(await stage.evaluate(el => el.trace.frames.at(-1).x)).toBe(map.walkBounds.x + map.walkBounds.w);
  await page.getByTestId('gate-journey').click();
  await wait(el => el.trace.frames.at(-1).y < 730);
  const old = await stage.elementHandle();
  await save('bounds');
  await page.getByTestId('field-squad').click();
  await page.getByTestId('squad-lomie').click();
  await page.getByTestId('squad-confirm').click();
  await expect(page.getByTestId('field-static')).toBeVisible();
  await expect(stage).toHaveCount(0);
  expect(await old.evaluate(el => el.trace.events.at(-1).reason)).toBe('controls');
});
