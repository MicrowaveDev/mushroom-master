import path from 'node:path';
import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/home-field-e2a-dev/raw');

async function open(page, request, preference) {
  await resetDevDb(request);
  const user = await createSession(request, {});
  await api(request, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
  if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
  if (preference === 'app') await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.settings.reducedMotion = true;
    await route.fulfill({ response, json });
  });
  await page.goto('/home?field=1');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
  await stage.evaluate(el => {
    const scene = el.fieldGame.scene.scenes[0];
    const player = scene.children.getByName('player');
    const shadow = scene.children.getByName('shadow');
    el.frames = [];
    scene.events.on('postupdate', () => {
      const { x, y, facing } = scene.walk.foot;
      const rendered = scene.view.worldY(y);
      const b = scene.view.bounds(player.getBounds());
      el.frames.push({
        x, y, facing, frame: player.frame.name, key: player.texture.key,
        target: !!scene.walk.target, height: b.height * 56 / 64,
        anchored: player.visible && player.x === x && player.y === rendered && player.depth === rendered &&
          player.displayOriginY === 62 && shadow.visible && shadow.x === x && shadow.y === rendered && shadow.depth < rendered
      });
    });
  });
  return stage;
}

for (const [size, viewport] of Object.entries({ mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } })) {
  test('[Req 15-A] [Req 15-G] lantern idle, redirect, stop and resume ' + size, async ({ page, request }) => {
    await page.setViewportSize(viewport);
    const stage = await open(page, request);
    const wait = async fn => page.waitForFunction(fn, await stage.elementHandle());
    const shot = name => captureScreenshot(page, path.join(raw, 'screenshots'), size + '-' + name + '.png',
      { description: 'Thalla B · ' + size + ' · ' + name });
    await expect(stage).toBeInViewport({ ratio: 1 });
    await wait(el => [8, 9].every(i => el.frames.some(f => f.frame === i)));
    await shot('idle');
    await page.keyboard.down('ArrowRight');
    await wait(el => el.frames.at(-1).frame === 27);
    await shot('walk');
    await wait(el => el.frames.some(f => f.frame === 31));
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowLeft');
    await wait(el => el.frames.at(-1).frame === 19);
    await shot('reverse');
    await page.keyboard.up('ArrowLeft');
    await wait(el => el.frames.at(-1).frame === 16);
    await shot('stop');
    for (const [key, first] of [['ArrowUp', 10], ['ArrowDown', 2]]) {
      await page.keyboard.down(key);
      await wait(first === 10 ? el => el.frames.at(-1).frame === 10 : el => el.frames.at(-1).frame === 2);
      await page.keyboard.up(key);
      await expect.poll(() => stage.evaluate(el => el.frames.at(-1).frame)).toBe(first - 2);
    }
    const frames = await stage.evaluate(el => el.frames);
    await fs.writeFile(path.join(raw, size + '.json'), JSON.stringify(frames));
    for (const f of frames) {
      expect(f.key).toBe('thalla-draft');
      expect(f.anchored).toBe(true);
      expect(Math.abs(f.height - 80)).toBeLessThan(4);
      expect(['down', 'up', 'left', 'right'][Math.floor(f.frame / 8)]).toBe(f.facing);
      expect(f.frame % 8 >= 2).toBe(f.target);
    }
    expect(frames.map(f => f.frame)).toEqual(expect.arrayContaining([26, 27, 28, 29, 30, 31]));
  });
}

for (const preference of ['system', 'app']) {
  test('[Req 15-I] still pose and one-step travel · ' + preference, async ({ page, request }) => {
    const stage = await open(page, request, preference);
    await page.waitForFunction(el => el.frames.length > 50, await stage.elementHandle());
    await stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.move({ x: 1050, y: 760 }));
    await expect.poll(() => stage.evaluate(el => el.frames.at(-1).x)).toBe(1050);
    const frames = await stage.evaluate(el => el.frames);
    expect(frames.every(f => !f.target && (f.x === 896 && f.frame === 8 || f.x === 1050 && f.frame === 24))).toBe(true);
  });
}

test('[Req 15-A] [Req 15-K] switch during Arena walk drops draft and pending action', async ({ page, request }) => {
  const stage = await open(page, request);
  const starts = [];
  page.on('request', r => { if (r.url().endsWith('/api/game-run/start')) starts.push(r.method()); });
  await page.getByTestId('gate-arena').click();
  await page.waitForFunction(el => el.frames.some(f => f.target && f.key === 'thalla-draft'), await stage.elementHandle());
  await page.getByTestId('field-menu').click();
  await page.getByTestId('home-field-classic').click();
  const refresh = page.waitForResponse('**/api/bootstrap');
  await page.locator('.home-mushroom-row:not(.home-mushroom-row--active)').first().click();
  expect((await (await refresh).json()).data.activeMushroomId).not.toBe('thalla');
  await page.getByTestId('home-field-reopen').click();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  expect(await stage.evaluate(el => {
    const s = el.fieldGame.scene.scenes[0];
    return [s.children.getByName('player').texture.key, s.textures.exists('thalla-draft'), s.walk.target];
  })).toEqual(['mushroom_cap_red_spotted', false, null]);
  expect(starts).toEqual([]);
});
