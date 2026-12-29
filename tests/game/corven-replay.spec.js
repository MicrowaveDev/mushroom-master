import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

// Use the real replay route with a short recorded-event fixture until the
// seventh hero and its battle engine ship together.
for (const lang of ['ru', 'en']) {
  test('Corven mirror · inspect Echo, revisit the grant and resume · ' + lang, async ({ page, request }) => {
    page.setDefaultTimeout(10000);
    await page.route('https://**', route => route.abort());
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await resetDevDb(request);
    const user = await createSession(request, { telegramId: 10101, username: 'grove' });
    const call = (path, method, data) => api(request, user.sessionKey, path, method, data);
    await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
    const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
    const { lastRound } = await call('/api/game-run/' + run.id + '/ready', 'POST', {});
    const battle = await call('/api/battles/' + lastRound.battleId);
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey: user.sessionKey, lang });
    const hero = {
      id: 'corven', name: { ru: 'Корвен', en: 'Corven' }, imagePath: '/portraits/corven/default.png',
      active: { name: { ru: 'Чёрный Реквием', en: 'Black Requiem' } }
    };
    await page.route('**/api/bootstrap', async route => {
      const json = await (await route.fetch()).json();
      const data = json.data;
      data.homeField.enabled = true;
      if (!data.mushrooms.some(m => m.id === hero.id)) data.mushrooms.push(hero);
      data.characters = data.mushrooms;
      await route.fulfill({ json });
    });
    for (const fighter of Object.values(battle.snapshots)) {
      Object.assign(fighter, { mushroomId: hero.id, characterId: hero.id, imagePath: hero.imagePath,
        portraitId: 'default', activePortrait: 'default', loadout: { items: [] } });
    }
    const hp = currentHealth => ({ currentHealth, maxHealth: 75, mushroomId: 'corven' });
    const state = right => ({ left: hp(48), right: hp(right) });
    const hit = { type: 'action', actorSide: 'left', targetSide: 'right', actionName: 'Black Requiem' };
    const echo = { sourceSide: 'right', characterId: 'corven', skill: 'echo_of_ash', amount: 2 };
    battle.events = [
      { type: 'battle_start', state: state(44) },
      { ...hit, step: 4, damage: 11, blockedDamage: 4, state: state(33), stunned: true,
        characterEffects: [{ ...echo, phase: 'grant' }] },
      { type: 'skip', step: 4, actorSide: 'right', state: state(33) },
      { ...hit, step: 5, damage: 10, blockedDamage: 6, state: state(23), characterEffects: [
        { characterId: 'corven', sourceSide: 'left', skill: 'black_requiem', phase: 'attack', amount: 1 },
        { ...echo, phase: 'consume', absorbed: 2 }
      ] },
      { type: 'battle_end', step: 5, winnerSide: 'left', endReason: 'step_cap', state: state(23) }
    ];
    await page.route('**/api/battles/*', r => r.fulfill({ json: { success: true, data: battle } }));
    const now = Date.now();
    await page.clock.install({ time: new Date(now - 60000) });
    await page.clock.pauseAt(new Date(now));
    await page.goto('/replay/' + lastRound.battleId);
    const stage = page.locator('.arena-stage');
    await expect(stage).toHaveAttribute('data-art', /portraits|sheets/);
    const delay = await page.locator('.arena-scene').evaluate(el => parseFloat(el.style.getPropertyValue('--duration')));
    await page.clock.runFor(delay * 3);
    await expect(stage).toHaveAttribute('data-replay-index', '3');
    await page.locator('.arena-log-toggle').press('Enter');
    const log = page.getByTestId('battle-log');
    const attack = log.locator('[data-owner=left]');
    const defense = log.locator('[data-owner=right]');
    await expect(attack).toContainText(hero.active.name[lang]);
    await expect(attack).toContainText(lang === 'ru' ? '+1 к урону до брони' : '+1 damage before armor');
    await expect(defense).toContainText(lang === 'ru' ? 'поглощено 2 из 2' : 'absorbed 2 of 2');
    await expect(defense).toContainText('33 → 23 HP');
    await expect(log.locator('.turn-bonus,.arena-gear,button.turn-node')).toHaveCount(0);
    for (const [width, height] of [[320, 568], [375, 667], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      const seek = page.locator('.arena-seek');
      await expect(seek).toBeInViewport({ ratio: 1 });
      await expect(defense).toBeInViewport({ ratio: 1 });
      const box = await defense.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual((await seek.boundingBox()).y);
      await captureScreenshot(page, process.env.ARENA_SHOTS || 'tmp/arena-frames',
        'corven-' + lang + '-' + width + '.png', { fullPage: false, preserveScroll: true });
    }
    const select = page.locator('.turn-stamp select');
    await select.selectOption('2');
    await expect(log).not.toContainText(/Эхо Пепла|Echo of Ash/);
    await select.selectOption('1');
    await expect(defense).toContainText(lang === 'ru' ? '+2 брони на следующий удар' : '+2 armor against the next hit');
    await expect(attack).not.toContainText('+1');
    await expect(stage).toHaveAttribute('data-replay-index', '3');
    await page.locator('.arena-seek').press('Enter');
    await expect(stage).toHaveAttribute('data-replay-index', '1');
    await expect(log).toBeHidden();
    await page.locator('.arena-play').press('Enter');
    await page.clock.runFor(delay * 4);
    await page.getByTestId('round-details').press('Enter');
    await expect(page.locator('.round-comparison article b')).toHaveText(['21', '1', '0', '0', '0', '10']);
    await page.clock.resume();
    await call('/api/game-run/' + run.id + '/abandon', 'POST', {});
    await page.goto('/home');
    await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
    for (const id of ['field-menu', 'field-profile', 'journal-History']) await page.getByTestId(id).press('Enter');
    await page.locator('[data-run="' + run.id + '"]').press('Enter');
    await page.locator('[data-round="' + lastRound.battleId + '"]').press('Enter');
    await expect(page.getByTestId('journal-home')).toBeVisible();
    await page.locator('.arena-log-toggle').press('Enter');
    const entry = log.locator('li').filter({ hasText: /поглощено|absorbed/ });
    await expect(entry).toContainText(hero.active.name[lang]);
    await expect(entry).toContainText(lang === 'ru' ? 'поглощено 2 из 2' : 'absorbed 2 of 2');
    for (const [width, height] of [[375, 667], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await entry.scrollIntoViewIfNeeded();
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await expect(entry).toBeInViewport({ ratio: 0.99 });
      expect(await log.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await captureScreenshot(page, process.env.ARENA_SHOTS || 'tmp/arena-frames',
        'journal-' + lang + '-' + width + '.png', { fullPage: false, preserveScroll: true });
    }
  });
}
