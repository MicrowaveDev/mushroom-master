import { settledReadyResponse } from './e2e-helpers.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 375, height: 667 } });

const outcomes = [
  { tone: 'loss', winner: 'right', ru: 'Поражение', en: 'Defeat', delta: -8 },
  { tone: 'draw', winner: null, ru: 'Ничья', en: 'Draw', delta: 0 },
  { tone: 'win', winner: 'left', ru: 'Победа!', en: 'Victory!', delta: 8 }
];

// Keep the real Ready flow, fixing the last event and rewards in the client
// response so rare draws and both directions of the rating change are covered.
async function fixResult(route, { tone, winner, delta }, final) {
  const response = await settledReadyResponse(route);
  const json = await response.json();
  const { battle, lastRound, player } = json.data;
  const start = battle.events[0];
  const end = battle.events.at(-1);
  const state = structuredClone(start.state);
  if (winner) state[winner === 'left' ? 'right' : 'left'].currentHealth = 0;
  battle.events = [start, { ...end, winnerSide: winner, step: 16, state }];
  const win = tone === 'win';
  Object.assign(lastRound, {
    outcome: tone, ratingBefore: 1000, ratingAfter: 1000 + delta,
    rewards: { spore: win ? 2 : 1, mycelium: win ? 15 : 5 }
  });
  lastRound.progressAfter.current = lastRound.rewards.mycelium;
  if (tone === 'draw') delete player.livesRemaining;
  else player.livesRemaining = final ? 0 : 2;
  if (final) Object.assign(json.data, { status: 'completed', endReason: 'max_losses' });
  await route.fulfill({ response, json });
}

for (const lang of ['ru', 'en']) for (const outcome of outcomes) {
  const { tone, delta } = outcome;
  test(`[Req 9-A, 10-A, 13-C] inspect round, collapse and reopen · ${tone} ${lang}`, async ({ page, request }) => {
    await resetDevDb(request);
    const user = await createSession(request, { telegramId: 6107, tutorialEnabled: true });
    const call = (...args) => api(request, user.sessionKey, ...args);
    await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
    await call('/api/settings', 'POST', { lang });
    await call('/api/game-run/start', 'POST', { mode: 'solo' });
    await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
    const final = tone === 'loss' && lang === 'en';
    await page.route('**/ready', route => fixResult(route, outcome, final));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/prep');
    await waitForPrepReady(page);
    await page.locator('.prep-ready-btn').tap();
    const sheet = page.locator('.round-sheet');
    await expect(sheet).toHaveAttribute('data-tone', tone, { timeout: 15000 });
    await expect(sheet.locator('h2')).toHaveText(outcome[lang]);
    const scope = lang === 'ru' ? 'Итог раунда' : 'Round result';
    const lives = lang === 'ru' ? 'Жизни 2 из 5' : 'Lives 2 of 5';
    await expect(sheet.locator('.round-scope')).toHaveText(final ? 'Run ended'
      : tone === 'draw' ? scope : lives);
    await expect(sheet.locator('.primary')).toHaveText(final ? 'Run recap' : lang === 'ru' ? 'В мастерскую' : 'To workshop');
    await expect(page.locator('.round-banner strong')).toHaveText(outcome[lang]);
    await expect(sheet.locator('.reward-values img')).toHaveCount(3);
    await expect(sheet.locator('.round-hearts svg')).toHaveCount(tone === 'draw' ? 0 : 5);
    await expect(sheet.locator('.round-details')).toHaveAccessibleName(lang === 'ru' ? 'Сводка боя' : 'Battle Summary');
    await expect(sheet.locator('.round-details')).toHaveCSS('width','50px');
    await sheet.locator('.primary').hover();
    await expect(sheet.locator('.primary')).toHaveCSS('background-color', 'rgb(255, 222, 134)');
    await page.mouse.move(0,0);
    await expect(page.locator('.duel-fighters')).toBeHidden();
    await expect(sheet.locator('.reward-values b')).toHaveText(delta > 0 ? ['+2','+15','+8'] : ['+1','+5',String(delta)]);
    await expect(page.locator('.arena-full > div > header span')).toHaveCount(0);
    await expect(page.locator('.arena-lane[data-side=left]')).toHaveAttribute('data-result', tone);
    await expect(page.locator('.arena-lane[data-side=right]')).toHaveAttribute('data-result',
      tone === 'win' ? 'loss' : tone === 'loss' ? 'win' : 'draw');
    const endings = page.locator('.arena-lane[data-result] .arena-sprite');
    const expectFinals = async () => {
      await expect(endings).toHaveCount(2);
      for (const sprite of await endings.all()) {
        const outcome = await sprite.evaluate(el => el.closest('[data-result]').dataset.result);
        await expect(sprite).toHaveCSS('background-size', '300% 100%');
        await expect(sprite).toHaveCSS('background-position-x', { win:'0%', loss:'50%', draw:'100%' }[outcome]);
      }
    };
    await expectFinals();
    await expect(page.locator('.replay-speed-controls')).toBeHidden();
    for (const [width, height] of [[1280,800],[390,844],[348,620],[375,667]]) {
      console.log(lang, tone, width);
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      const top = (await sheet.boundingBox()).y;
      // The sand occupies the middle of the bottom half of the 3:2 cavern.
      const heights = await page.locator('.game-application').evaluate(app => {
        const scene = getComputedStyle(app, '::before');
        const top = parseFloat(scene.backgroundPositionY);
        const height = parseFloat(scene.backgroundSize.split(' ')[1]);
        return [...app.querySelectorAll('.arena-actor')].map(actor => {
          const box = actor.getBoundingClientRect();
          return (box.y + box.height * .96 - top) / height;
        });
      });
      expect(heights).toHaveLength(2);
      for (const height of heights) {
        expect(height).toBeGreaterThan(.56);
        expect(height).toBeLessThan(.86);
      }
      const fighters = page.locator('.arena-actor');
      await expect(fighters).toHaveCount(2);
      for (const el of await fighters.all()) {
        const box = await el.boundingBox();
        expect(box.y + box.height).toBeLessThan(top);
        expect(box.y).toBeGreaterThan((await page.locator('.round-banner').boundingBox()).y + (await page.locator('.round-banner').boundingBox()).height - 1);
      }
      for (const el of await sheet.locator('button,summary').all()) {
        await expect(el).toBeInViewport({ ratio: .99 });
        expect(await el.evaluate(node => {
          const box = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2));
        })).toBe(true);
      }
      for (const cell of await sheet.locator('.reward-values > div').all()) {
        const value = await cell.locator('b').boundingBox();
        const label = await cell.locator('small').boundingBox();
        expect(Math.abs(value.x + value.width/2 - label.x - label.width/2)).toBeLessThan(1);
      }
      await captureScreenshot(page, 'tmp/round-result', lang+'-'+tone+'-'+width+'.png',
        { fullPage:false, preserveScroll:true, description:'Final poses, HP, signed rewards and level progress' });
    }
    await sheet.locator('.round-hint button').tap();
    await sheet.locator('.round-details').tap();
    await expect(page.locator('.round-summary .round-comparison article')).toHaveCount(2);
    await expect(page.locator('.round-summary .round-comparison')).toBeInViewport({ ratio: .99 });
    await captureScreenshot(page, 'tmp/round-result', lang+'-'+tone+'-summary.png',
      { fullPage:false, preserveScroll:true, description:'Modal comparison over rewards' });
    if (lang === 'ru') await page.locator('.round-summary header button').tap();
    else await page.keyboard.press('Escape');
    await expect(sheet.locator('.round-details')).toBeFocused();
    if (lang === 'ru') await sheet.locator('header button').tap();
    else await page.keyboard.press('Escape');
    await expect(page.getByTestId('restore-result')).toBeFocused();
    await expectFinals();
    await expect(page.locator('.duel-fighters')).toBeVisible();
    await expect(page.locator('.arena-log-toggle')).toBeVisible();
    await expect(page.locator('.replay-speed-controls')).toBeVisible();
    await expect(page.locator('.arena-full > div > header span')).toBeVisible();
    await page.getByTestId('restore-result').tap();
    await expect(sheet.locator('header button')).toBeFocused();
    await expect(sheet.locator('.round-hint')).toHaveCount(0);
    if (!final) {
      await sheet.locator('.primary').tap();
      await waitForPrepReady(page);
    }
  });
}
