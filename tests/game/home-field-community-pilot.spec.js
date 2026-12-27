import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

const folder = process.env.COMMUNITY_CAPTURE_DIR || 'tmp/community-frames';

for (const [width, height] of [[348,620], [390,844], [1440,900]]) {
  test.describe(String(width), () => {
    test.use({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' });
    for (const lang of ['ru', 'en']) {
      test(`[Req 15-B, 15-I] ${lang} check friends, retry inbox, save and reopen preferences`, async ({ page, request }) => {
        await resetDevDb(request);
        const { sessionKey } = await createSession(request, { name: 'Cedar', lang, tutorialEnabled: false });
        const call = (...args) => api(request, sessionKey, ...args);
        await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
        await page.addInitScript(([key, locale]) => {
          localStorage.setItem('mushroomPreferredLang', locale);
          localStorage.setItem('sessionKey', key);
          window.Telegram = { WebApp: { BackButton: {
            show() {}, hide() {}, onClick(fn) { window.telegramBack = fn; }, offClick() { window.telegramBack = null; }
          } } };
        }, [sessionKey, lang]);
        const long = (lang === 'ru' ? 'Путешественница' : 'WanderingMushroom').repeat(4);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/api/bootstrap', async route => {
          const response = await route.fetch();
          const json = await response.json();
          json.data.homeField.enabled = true;
          json.data.gameRunHistory = [{
            id: 'example', mode: 'solo', mushroomId: 'thalla', endedAt: new Date().toISOString(),
            status: 'completed', endReason: 'max_rounds', livesRemaining: 3, wins: 7, losses: 2, completedRounds: 9
          }];
          await route.fulfill({ response, json });
        });
        await page.route('**/api/friends', route => route.fulfill({ json: { success: true, data: [{ id: 'birch', name: long }] } }));
        await page.route('**/api/leaderboard', route => route.fulfill({ json: { success: true, data: [] } }), { times: 1 });
        const field = name => page.getByTestId('field-' + name);
        const close = page.locator('dialog > header button');
        const tab = name => page.locator('[data-tab=' + name + ']');
        const save = page.locator('.setting-save');
        const selects = page.locator('.setting-select');
        const checks = page.locator('.setting-toggle input');
        const alert = page.locator('dialog [role=alert]');
        const ready = async () => {
          await expect(page).toHaveURL(/\/home$/);
          await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
          await page.addStyleTag({ content: ':root {font-size:125%; --tg-content-safe-area-inset-top:24px; --tg-safe-area-inset-bottom:12px}' });
        };
        const shot = async name => {
          await expect(page.getByRole('dialog')).toHaveCount(1);
          await expect(close).toBeInViewport({ ratio: 1 });
          await expect(page.locator('canvas')).toHaveCount(1);
          expect(await page.getByTestId('home-field-stage').evaluate(el => el.fieldGame.isPaused)).toBe(true);
          await assertImagesLoaded(page);
          await assertNoHorizontalOverflow(page);
          expect(await page.locator('.grove').evaluate(el => el.parentElement.scrollWidth - el.parentElement.clientWidth)).toBe(0);
          await captureScreenshot(page, folder, width+'-'+lang+'-'+name+'.png', { fullPage: false, description: name });
        };
        await page.goto('/home');
        await ready();
        await field('menu').tap();
        await field('friends').tap();
        await expect(close).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(tab('friends')).toBeFocused();
        const friend = page.locator('.friend-roster-entry strong');
        await expect(friend).toHaveText(long);
        await page.locator('.friend-roster-entry').scrollIntoViewIfNeeded();
        expect(await friend.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await shot('friend');
        const panel = page.locator('.field-panel[data-page=friends]');
        const scroll = () => panel.evaluate(el => el.scrollTop);
        const position = await scroll();
        await friend.tap();
        await expect(page.locator('.grove-profile h3')).toHaveText(long);
        await expect(page.locator('.grove-profile dd')).toHaveCount(0);
        await close.tap();
        await expect(page.locator('.friend-roster-entry')).toBeFocused();
        expect(await scroll()).toBe(position);
        await tab('leaderboard').tap();
        await expect(page.locator('.grove-player')).toContainText('Cedar');
        await expect(page.locator('.grove')).toContainText(lang === 'ru' ? 'пока нет игроков' : 'No players ranked');
        await shot('empty');
        let release;
        const wait = new Promise(resolve => { release = resolve; });
        await page.route('**/api/friends/challenges', async route => { await wait; await route.abort(); }, { times: 1 });
        await tab('notifications').tap();
        try {
          await expect(page.locator('.grove [role=status]')).toBeVisible();
          await shot('loading');
        } finally { release(); }
        await expect(alert).toBeVisible();
        await shot('retry');
        await page.locator('.grove > button').click();
        await expect(tab('notifications')).toBeFocused();
        await expect(page.locator('.home-activity-item strong')).toContainText(lang === 'ru' ? 'Победа, 9' : 'Victory, 9');
        await expect(page.locator('.home-activity-item p')).toContainText(lang === 'ru' ? 'Тхалла' : 'Thalla');
        await shot('feed');
        await page.evaluate(() => window.telegramBack());
        await expect(field('friends')).toBeFocused();
        await field('settings').tap();
        await expect(selects.first()).toHaveValue(lang);
        let rejectSave;
        const pending = new Promise(resolve => { rejectSave = resolve; });
        await page.route('**/api/settings', async route => { await pending; await route.abort(); }, { times: 1 });
        await save.click();
        try {
          await expect(save).toBeDisabled();
          await expect(page.locator('.settings-panel')).toHaveAttribute('inert', '');
        } finally { rejectSave(); }
        await expect(alert).toContainText(lang === 'ru' ? 'Не удалось сохранить' : 'Could not save');
        await expect(alert).toBeInViewport({ ratio: 1 });
        await expect(save).toBeFocused();
        await shot('failure');
        await checks.first().check();
        await checks.last().check();
        await selects.nth(1).selectOption('2x');
        await selects.last().selectOption('always');
        await save.click();
        await expect(page.locator('.grove [role=status]')).toHaveText(lang === 'ru' ? 'Сохранено' : 'Saved');
        await shot('saved');
        expect((await call('/api/bootstrap')).settings).toMatchObject({ lang, reducedMotion: true, battleSpeed: '2x', tutorial: { replayPending: true } });
        await page.goBack();
        await expect(field('settings')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(field('menu')).toBeFocused();
        await page.reload();
        await ready();
        await field('menu').tap();
        await field('leaderboard').tap();
        await expect(page.locator('.leaderboard-row[aria-current]')).toContainText('Cedar');
        await shot('current');
        await page.keyboard.press('Escape');
        await expect(field('leaderboard')).toBeFocused();
        await field('settings').tap();
        await expect(checks.first()).toBeChecked();
        await expect(checks.last()).toBeChecked();
        await expect(selects.nth(1)).toHaveValue('2x');
        await expect(selects.last()).toHaveValue('always');
        await expect(page.locator('html')).toHaveClass(/reduced-motion/);
        await shot('restored');
        await page.keyboard.press('Escape');
        await expect(field('settings')).toBeFocused();
        await page.setViewportSize({ width: 375, height: 667 });
        await page.evaluate(() => { document.documentElement.style.fontSize = '100%'; });
        // Read-only inbox fixture. No invitation or challenge writes.
        await page.route('**/api/friends/challenges', route => route.fulfill({ json: {
          success: true, data: { invitations: [{ incoming: true, name: 'Birch', id: 'example', opponentId: 'birch' }] }
        } }));
        await field('friends').click();
        await expect(page.locator('[data-accept]')).toBeEnabled();
        await expect(page.locator('[data-decline]')).toBeVisible();
        await expect(page.locator('.friend-roster-entry')).toBeEnabled();
        await expect(page.locator('[data-send]')).toHaveCount(0);
        await shot('incoming');
        expect(errors).toEqual([]);
      });
    }
  });
}
