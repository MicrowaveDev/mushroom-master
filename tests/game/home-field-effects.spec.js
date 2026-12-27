import path from 'node:path';
import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

const raw = path.join(repoRoot, '.agent/tasks/home-field-e2a/raw');
const save = (name, data) => fs.writeFile(path.join(raw, name + '.json'), JSON.stringify(data));

async function holdDeparture(page) {
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const effect = animate.apply(this, args);
      if (this.matches('.arena-road')) {
        Element.prototype.animate = animate;
        effect.pause();
        effect.currentTime = 115;
        window.roadExit = effect;
      }
      return effect;
    };
  });
}

async function open(page, request, preference) {
  await fs.mkdir(raw, { recursive: true });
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
  await page.goto('/home?field=1', { waitUntil: 'domcontentloaded' });
  return observe(page);
}

async function observe(page) {
  const stage = page.getByTestId('home-field-stage');
  await page.waitForFunction(() => document.querySelector('[data-testid=home-field-stage]')?.getAttribute('aria-busy') === 'false');
  const el = await stage.elementHandle();
  await el.evaluate(host => {
    const game = host.fieldGame;
    const scene = game.scene.scenes[0];
    const get = name => scene.children.getByName(name);
    const hero = get('player');
    const shadow = get('shadow');
    const sprout = get('sprout_spawn');
    host.frames = [];
    scene.events.on('postupdate', (time, delta) => {
      const { x, y, facing } = scene.walk.foot;
      const rendered = scene.view.worldY(y);
      const frame = hero.frame.name;
      host.frames.push({
        time, delta, x, y, facing, frame, walking: !!scene.walk.target,
        grounded: hero.x === x && hero.y === rendered && hero.depth === rendered && hero.displayOriginY === 62 &&
          shadow.visible && shadow.x === x && shadow.y === rendered && shadow.depth < rendered,
        behind: hero.depth < sprout.depth && Math.abs(x - sprout.x) < 32 && Math.abs(rendered - sprout.y) < 50,
        blink: get('blink').visible, opacity: hero.alpha, stretch: hero.scaleY / hero.scaleX,
        veil: get('veil').alpha, pulse: get('arena-light').displayWidth, journey: get('journey-light').x,
        gather: get('spore-0').alpha, mote: get('spore-10').y, sway: sprout.rotation,
        ripple: get('ripple').visible ? get('ripple').alpha : 0
      });
      if (host.freeze?.(host.frames.at(-1))) {
        host.freeze = null;
        game.events.once('postrender', () => game.pause());
      }
    });
  });
  const frames = () => el.evaluate(host => host.frames);
  const wait = fn => page.waitForFunction(fn, el, { timeout: 6000 });
  const click = async (x, y) => {
    const pos = await el.evaluate((host, p) => {
      const point = host.fieldGame.scene.scenes[0].view.project(p);
      const box = host.getBoundingClientRect();
      return [point.x + box.left, point.y + box.top];
    }, { x, y });
    await page.mouse.click(...pos);
  };
  return { el, frames, wait, click };
}

for (const [size, viewport] of Object.entries({ mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } })) {
  test('[Req 15-A] [Req 15-G] [Req 15-K] arrival, depth, blink, portals and return ' + size, async ({ page, request }) => {
    await page.setViewportSize(viewport);
    const { el, wait, frames, click } = await open(page, request);
    const shot = async name => {
      await captureScreenshot(page, path.join(raw, 'screenshots'), size + '-' + name + '.png',
        { description: 'Thalla B · ' + name + ' · ' + size });
      if (name !== 'behind-left') await el.evaluate(host => host.fieldGame.resume());
    };
    await wait(h => h.frames.at(-1)?.gather > 0.45);
    await shot('arrival');
    await wait(h => h.frames.some(f => f.pulse > 210) && h.frames.at(-1).pulse < 178);
    await shot('idle');
    const arrival = await frames();
    expect(arrival.some(f => f.stretch < 0.98)).toBe(true);
    expect(arrival.some(f => f.opacity < 1)).toBe(true);
    expect(new Set(arrival.map(f => f.mote)).size).toBeGreaterThan(10);
    expect(new Set(arrival.map(f => f.sway)).size).toBeGreaterThan(10);
    // Approach the leaf horizontally. A direct diagonal from spawn faces
    // down on tall phones because the camera stretches the lower lane.
    const leaf = map.layers.find(l => l.id === 'objects').objects.find(o => o.id === 'sprout_spawn');
    await click(900, leaf.y - 4);
    await wait(h => !h.frames.at(-1).walking && h.frames.at(-1).facing === 'down');
    await el.evaluate((h, x) => { h.freeze = f => f.behind && f.x <= x && f.facing === 'left'; }, leaf.x);
    await click(leaf.x - 10, leaf.y - 4);
    await wait(h => h.fieldGame.isPaused);
    await shot('behind-left');
    await el.evaluate(h => { h.freeze = f => f.behind && f.facing === 'right'; });
    await click(900, leaf.y - 4);
    await el.evaluate(h => h.fieldGame.resume());
    await wait(h => h.fieldGame.isPaused);
    await shot('behind-right');
    await wait(h => !h.frames.at(-1).walking);
    await el.evaluate(h => { h.freeze = f => f.blink; });
    await click(900, 850);
    await wait(h => h.fieldGame.isPaused);
    await shot('blink');
    await wait(h => !h.frames.at(-1).blink);
    await shot('open-eyes');
    await page.getByTestId('gate-journey').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await wait(h => h.frames.some(f => Math.abs(f.journey - 612) > 3));
    await holdDeparture(page);
    await page.getByTestId('field-action').click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await page.waitForFunction(() => window.roadExit);
    await shot('transition');
    await page.evaluate(() => window.roadExit.finish());
    await waitForPrepReady(page);
    const trace = await frames();
    await save(size, trace);
    for (const f of trace) {
      expect(f.grounded).toBe(true);
      expect(['down', 'up', 'left', 'right'][Math.floor(f.frame / 8)]).toBe(f.facing);
      expect(f.frame % 8 >= 2).toBe(f.walking);
    }
    expect(trace.filter(f => f.behind).map(f => f.facing)).toEqual(expect.arrayContaining(['left', 'right']));
    await page.goBack();
    const back = await observe(page);
    await back.wait(h => h.frames.some(f => f.pulse > 210) && h.frames.at(-1).pulse < 178);
    const repeat = await back.frames();
    expect(repeat.at(-1).time - repeat[0].time).toBeLessThan(800);
    await save(size + '-back', repeat);
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(await back.el.evaluate(h => h.fieldGame.scene.scenes[0].children.list.filter(c => c.name.startsWith('spore-')).length)).toBe(18);
    await page.getByTestId('field-action').click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    for (const host of [el, back.el]) {
      await page.waitForFunction(h => !h.fieldGame.loop.running, host);
      const n = await host.evaluate(h => h.frames.length);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await host.evaluate(h => h.frames.length)).toBe(n);
    }
  });
}

test('[Req 15-G] first live tap interrupts arrival and keeps its route', async ({ page, request }) => {
  const { wait, frames, click } = await open(page, request);
  await wait(h => h.frames.at(-1)?.gather > 0);
  await click(1100, 760);
  await wait(h => h.frames.at(-1).x > 1095);
  const trace = await frames();
  await save('interrupt', trace);
  const start = trace.findIndex(f => f.ripple > 0);
  expect(start).toBeGreaterThan(0);
  expect(trace[start - 1].gather).toBeGreaterThan(0);
  expect(trace[start].x).toBeGreaterThan(896);
  expect(trace.slice(start).every(f => !f.gather && !f.veil && f.opacity === 1 && f.pulse < 180)).toBe(true);
});

for (const source of ['app', 'system']) {
  test('[Req 15-I] instant movement, no ambient or input effects ' + source, async ({ page, request }) => {
    const { wait, frames, click } = await open(page, request, source);
    await wait(h => h.frames.length >= 30);
    await click(1080, 760);
    await wait(h => h.frames.at(-1).x > 1075);
    await wait(h => h.frames.length >= 70);
    const trace = await frames();
    await save(source, trace);
    expect(trace.every(f => !f.walking && !f.blink && !f.ripple && !f.veil && !f.gather && !f.sway &&
      f.opacity === 1 && f.stretch === 1 && f.pulse === 164 && f.mote === trace[0].mote &&
      (f.x === 896 && f.frame === 8 || Math.abs(f.x - 1080) < 4 && f.frame === 24))).toBe(true);
    await page.getByTestId('field-action').click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    expect((await frames()).every(f => !f.veil && f.pulse === 164)).toBe(true);
  });
}

for (const phase of ['start', 'resume', 'late-response']) {
  test('[Req 15-K] [Req 15-L] leaving during Arena cannot redirect Settings · ' + phase, async ({ page, request }) => {
    let scene = await open(page, request);
    const action = page.getByTestId('field-action');
    if (phase === 'resume') {
      await action.click();
      await expect(page.getByTestId('arena-road')).toBeVisible();
      await page.getByTestId('field-action').press('Enter');
      await waitForPrepReady(page);
      await page.goBack();
      scene = await observe(page);
      await expect(action).toHaveAccessibleName('К арене');
    }
    const { el, wait } = scene;
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    if (phase === 'late-response') {
      await page.route('**/api/game-run/start', async route => {
        const response = await route.fetch();
        held.resolve();
        await release.promise;
        await route.fulfill({ response });
      });
    } else {
      await holdDeparture(page);
    }
    await action.click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await action.press('Enter');
    if (phase === 'late-response') await held.promise;
    else await page.waitForFunction(() => window.roadExit);
    // Field Home has no shell navigation. Exercise a live history transition
    // while the Arena action owns the lock, without reloading the app.
    await page.evaluate(() => {
      history.pushState({}, '', '/settings');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page.getByTestId('home-field-stage')).toHaveCount(0);
    if (phase === 'late-response') {
      const done = page.waitForResponse('**/api/game-run/start');
      release.resolve();
      await (await done).finished();
    }
    await wait(h => !h.fieldGame.loop.running);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('.settings-panel')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/settings');
  });
}
