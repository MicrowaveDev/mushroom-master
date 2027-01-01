import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

const replayMs = Number(process.env.VITE_REPLAY_AUTOPLAY_MS || 320);
const shots = process.env.ARENA_SPEED_SHOTS || 'tmp/arena-speed';
const narrow = { width: 320, height: 568 };
test.use({ hasTouch: true, viewport: narrow });

async function capture(page, name) {
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureScreenshot(page, shots, name + '.png', { fullPage: false, preserveScroll: true });
}

test('[Req 13-E/G] slow down the first fight, return to workshop and restore the saved speed', async ({ page, request }) => {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, { telegramId: 10421 });
  const call = (url, method, data) => api(request, sessionKey, url, method, data);
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await call('/api/game-run/start', 'POST', { mode: 'solo' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    await route.fulfill({ response, json });
  });
  const writes = [];
  const decisions = [];
  page.on('request', r => {
    if (r.url().endsWith('/ready') && r.postDataJSON()?.action) decisions.push(r.postDataJSON().action);
    if (r.url().endsWith('/api/settings') && r.method() === 'POST') writes.push(r.postDataJSON().replaySpeed);
  });
  await page.goto('/prep');
  await waitForPrepReady(page);
  const start = Date.now();
  await page.clock.install({ time: new Date(start - 60000) });
  await page.clock.pauseAt(new Date(start));
  await page.locator('.prep-ready-btn').tap();
  const stage = page.locator('.arena-stage');
  const play = stage.locator('.arena-play');
  const active = stage.locator('.replay-speed-btn--active');
  const seek = stage.locator('.arena-seek');
  const log = stage.locator('.arena-log-toggle');
  await expect(active).toHaveText('2×');
  await expect(stage).toHaveAttribute('data-art', /sheets|portraits/);
  await log.tap();
  await expect(page.getByTestId('battle-log')).not.toContainText('1×');
  for (const viewport of [narrow, MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
    await page.setViewportSize(viewport);
    await page.clock.runFor(34);
    await expect(seek).toBeInViewport({ ratio: 1 });
    expect((await seek.boundingBox()).height).toBeGreaterThanOrEqual(46);
    await capture(page, 'log-' + viewport.width);
  }
  await page.keyboard.press('Escape');
  await expect(log).toBeFocused();
  await expect(active).toHaveAccessibleName(/1×/);
  await active.press('Enter');
  await expect(play).toHaveAccessibleName(/(Продолжить|Resume).*1×/);
  await expect(play).toContainText('1×');
  await expect(stage.locator('.replay-speed-btn').first()).toBeFocused();
  await expect(active).toHaveCount(0);
  for (const viewport of [DESKTOP_VIEWPORT, MOBILE_VIEWPORT, narrow]) {
    await page.setViewportSize(viewport);
    await page.clock.runFor(34);
    const boxes = await stage.locator('.arena-play,.replay-speed-btn,.arena-log-toggle,.arena-bags-toggle').evaluateAll(nodes =>
      nodes.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height, hit: el.contains(document.elementFromPoint(x + width/2, y + height/2)) };
      }).sort((a,b) => a.x - b.x));
    expect(boxes).toHaveLength(6);
    for (const [i, box] of boxes.entries()) {
      expect(box.hit).toBe(true);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(46);
      expect(box.y).toBeCloseTo(boxes[0].y);
      expect(box.x).toBeGreaterThanOrEqual(i ? boxes[i-1].x + boxes[i-1].width : 0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }
    await capture(page, 'paused-' + viewport.width);
  }
  await page.clock.runFor(replayMs * 2);
  await expect(stage).toHaveAttribute('data-replay-index', '0');
  await play.tap();
  await page.clock.runFor(replayMs - 1);
  await expect(stage).toHaveAttribute('data-replay-index', '0');
  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute('data-replay-index', '1');
  expect(writes).toEqual([]);
  await play.tap();
  for (const speed of [8, 2, 4]) {
    const saved = page.waitForResponse(r => r.url().endsWith('/api/settings') && r.ok());
    await stage.getByText(speed + '×', { exact: true }).tap();
    await saved;
    await expect(active).toHaveText(speed + '×');
  }
  await active.tap();
  await expect(play).toContainText('1×');
  // Choosing 8× while paused ended input even though the final toggle
  // returned to 1×. Wait for the real auto response before advancing the
  // browser clock by 20 frames (24s at normal tempo, past the 8s network limit).
  expect(decisions).toEqual([]);
  await play.tap();
  await expect(play).toHaveAccessibleName(/(Пауза|Pause).*1×/);
  expect(decisions).toEqual((process.env.BATTLE_REACTIONS || '1') === '1' ? ['auto'] : []);
  await expect.poll(async () => {
    await page.clock.runFor(replayMs * 20);
    return page.getByTestId('replay-rewards').isVisible();
  }, { intervals: [100], timeout: 10000 }).toBe(true);
  expect(writes).toEqual([8, 2, 4]);
  expect((await call('/api/bootstrap')).settings.replaySpeed).toBe(4);
  await page.locator('.round-sheet header button').tap();
  await log.tap();
  await expect(page.getByTestId('battle-log')).toBeVisible();
  await expect(seek).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByTestId('restore-result').tap();
  await page.locator('.replay-result-button-full').tap();
  await waitForPrepReady(page);
  await page.locator('.prep-ready-btn').tap();
  await expect(active).toHaveText('4×');
  await active.tap();
  await expect(play).toContainText('1×');
  await page.reload();
  await expect(active).toHaveText('4×');
  expect(writes).toEqual([8, 2, 4]);
});
