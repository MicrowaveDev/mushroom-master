import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { captureScreenshot } from './screenshot-capture.js';

for (const [width, height, menu] of [
  [1498, 774, false],
  [1498, 774, true],
  [375, 667, true],
  [320, 568, false],
  [1280, 800, true]
]) {
  test.describe(() => {
    test.use({ hasTouch: width < 861 });
    test(
      '[Req 2-G/K] Corven expands with Moss Pouch at ' + width + (menu ? ' menu' : ' footer'),
      async ({ page, request }) => {
        await resetDevDb(request);
        await page.setViewportSize({ width, height });
        if (width !== 1498) await page.emulateMedia({ reducedMotion: 'reduce' });
        const lang = width === 1280 ? 'en' : 'ru';
        const { sessionKey } = await createSession(request, { telegramId: 51045, tutorialEnabled: true });
        const call = (...args) => api(request, sessionKey, ...args);
        await call('/api/active-character', 'PUT', { mushroomId: 'corven' });
        await call('/api/settings', 'POST', { lang });
        const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
        const force = (artifactIds) => call('/api/dev/game-run/' + run.id + '/force-shop', 'POST', { artifactIds });
        const current = async () => (await call('/api/bootstrap')).activeGameRun;
        await force(['hyphae_corset_lace']);
        await page.addInitScript((key) => localStorage.setItem('sessionKey', key), sessionKey);
        const events = [];
        const errors = [],
          saves = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('request', (req) => {
          if (req.url().endsWith('/api/artifact-loadout')) saves.push(req.postDataJSON());
          if (req.url().endsWith('/api/client-events')) events.push(req.postDataJSON());
        });
        const activate = (button) =>
          width < 861 ? button.tap() : width === 1280 ? button.press('Enter') : button.click();
        const shot = async (name) => {
          await expect(page.locator('#entry-splash')).toHaveCount(0);
          await page.evaluate(() =>
            Promise.all(
              document
                .getAnimations()
                .filter(
                  (a) => a.effect?.target?.closest('.workshop-tutorial') && a.effect.getTiming().iterations === 1
                )
                .map((a) => a.finished.catch(() => {}))
            )
          );
          await captureScreenshot(page, '', name + '-' + width + '.png', { fullPage: false, preserveScroll: true });
        };
        const id = (name) => page.getByTestId(name);
        await page.goto('/prep');
        await waitForPrepReady(page);
        await page.locator('[data-backpack-shop-id=hyphae_corset_lace]').click();
        const footer = id('workshop-auto');
        const stock = page.locator('.container-item');
        const guide = id('menu-auto-guide');
        if (menu) {
          await activate(stock);
          await expect(guide).toContainText(lang === 'ru' ? 'Найди' : 'Find');
          await page.keyboard.press('Escape');
          await activate(stock);
          await activate(id('backpack-move'));
          await expect(guide).toHaveCount(0);
        }
        await activate(footer);
        await expect(page.locator('#tutorial-title-automatic_artifacts')).toBeVisible();
        await expect(page.locator('.container-item')).toHaveCount(0);
        await page.route(
          '**/refresh-shop',
          async (route) => {
            const response = await route.fetch();
            const json = await response.json();
            const offers = ['sporeblade', 'moss_pouch', 'spore_needle', 'root_shell', 'burning_cap'];
            await force(offers);
            json.data.shopOffer = offers;
            await route.fulfill({ response, json });
          },
          { times: 1 }
        );
        await page.locator('[data-tutorial-anchor=shop-refresh]').click();
        await page.locator('[data-backpack-shop-id=moss_pouch]').click();
        await expect(id('workshop-auto')).toBeVisible();
        const before = await current();
        const pouch = before.loadoutItems.find((row) => row.artifactId === 'moss_pouch');
        expect(before.player.coins).toBe(0);
        expect(pouch).toMatchObject({ active: false, x: -1, y: -1, width: 1, height: 2, rotated: 0 });
        const neighbours = (run) => run.loadoutItems.filter((row) => row.id !== pouch.id);
        expect(neighbours(before).map((row) => [row.artifactId, row.x, row.y])).toEqual([
          ['starter_bag', 0, 0],
          ['corven_last_note', 0, 0],
          ['sporeblade', 1, 0],
          ['hyphae_corset_lace', 0, 1]
        ]);
        const step = page.locator('#tutorial-body-place_bag');
        await expect(step).toContainText(/Авто|Auto/);
        const arrow = page.locator('.guide-tail');
        await expect(footer).toHaveAccessibleDescription(/Авто|Auto/);
        await expect
          .poll(async () => {
            const button = await footer.boundingBox();
            const tip = await arrow.boundingBox();
            if (width >= 1280) {
              return (
                tip &&
                Math.abs(tip.y + tip.height / 2 - button.y - button.height / 2) < 2 &&
                tip.x > button.x + button.width &&
                tip.x < button.x + button.width + 12
              );
            }
            return (
              tip &&
              Math.abs(tip.x + tip.width / 2 - button.x - button.width / 2) < 2 &&
              tip.y + tip.height <= button.y &&
              tip.y + tip.height >= button.y - 12
            );
          })
          .toBe(true);
        await expect(footer).toBeInViewport({ ratio: 1 });
        if (width === 1498 && !menu) {
          // The server must reject a forged overlap without consuming the owned row.
          await expect(
            call('/api/artifact-loadout', 'PUT', {
              gameRunId: run.id,
              roundNumber: 1,
              items: [{ ...pouch, x: 0, y: 0, active: 1 }]
            })
          ).rejects.toThrow(/overlap|occupied|collid/i);
          expect((await current()).loadoutItems).toEqual(before.loadoutItems);
        }
        await shot('footer');
        if (width === 1498 && !menu) {
          for (const w of [1024, 861, 1498]) {
            await page.setViewportSize({ width: w, height });
            await expect(footer).toBeInViewport({ ratio: 1 });
            await id('hint-got-it').click({ trial: true });
            await footer.click({ trial: true });
            await id('prep-book').click({ trial: true });
            const popup = page.locator('.workshop-tutorial');
            await expect(popup).toHaveAttribute(w === 861 ? 'data-above' : 'data-beside', '');
            if (w === 861) {
              const card = await popup.locator('.tutorial-popup').boundingBox();
              const button = await footer.boundingBox();
              expect(Math.abs(card.x + card.width / 2 - button.x - button.width / 2)).toBeLessThan(2);
              expect(button.y - card.y - card.height).toBeCloseTo(14, 0);
            }
            if (w !== width) await shot('resize-' + w);
          }
        }
        const action = menu ? id('backpack-auto-place') : footer;
        if (menu) {
          await page.reload();
          await waitForPrepReady(page);
          await expect(step).toContainText(/запасе|Stock/);
          await expect(step).not.toContainText(/Авто|Auto/);
          await shot('stock');
          await activate(stock);
          await expect(guide).toBeInViewport({ ratio: 1 });
          await expect(id('tutorial-popup')).toHaveCount(0);
          const hint = await guide.boundingBox();
          const target = await action.boundingBox();
          expect(hint.y + hint.height).toBeLessThan(target.y);
          expect(target.y - hint.y - hint.height).toBeLessThan(16);
          expect(Math.abs(hint.x + hint.width / 2 - target.x - target.width / 2)).toBeLessThan(2);
          await shot('menu');
        }
        await page.evaluate(() => {
          window.highlighted = [];
          const animate = Element.prototype.animate;
          Element.prototype.animate = function (frames, options) {
            if (options?.id === 'workshop-confirm' && this.matches('[data-cell-x]')) {
              window.highlighted.push([this.dataset.cellX, this.dataset.cellY]);
            }
            return animate.call(this, frames, options);
          };
        });
        const save = page.waitForResponse((r) => r.url().endsWith('/api/artifact-loadout'));
        await activate(action);
        const response = await save;
        expect(response.status()).toBe(200);
        const attemptId = response.headers()['x-request-id'];
        const pair = () => events.filter((e) => e.detail.attemptId === attemptId);
        await expect.poll(() => pair().length).toBe(2);
        const start = pair().find((e) => e.event === 'auto_start');
        expect(start).toMatchObject({ gameRunId: run.id, detail: { source: menu ? 'menu' : 'footer', round: 1 } });
        expect(start.detail.rows).toHaveLength(5);
        expect(start.detail.rows[start.detail.selected]).toEqual(['moss_pouch', -1, -1, 1, 2, 0, 0]);
        expect(pair().find((e) => e.event === 'auto_result').detail).toMatchObject({
          outcome: 'confirmed',
          x: 3,
          y: 0
        });
        expect(JSON.stringify(pair())).not.toContain(sessionKey);
        expect(saves).toHaveLength(2);
        expect(saves[1]).toMatchObject({ gameRunId: run.id, roundNumber: 1 });
        expect(saves[1].items.find((row) => row.id === pouch.id)).toMatchObject({ active: 1, x: 3, y: 0 });
        const verify = async () => {
          await expect(stock).toHaveCount(0);
          await expect(step).toHaveCount(0);
          await expect(guide).toHaveCount(0);
          await expect(footer).toHaveCount(0);
          await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
          await expect(page.locator('.artifact-inventory-grid .artifact-grid-cell--bag')).toHaveCount(2);
          for (const x of [3, 4]) {
            await expect(page.locator(`.artifact-inventory-grid [data-cell-x="${x}"][data-cell-y="0"]`)).toHaveClass(
              /artifact-grid-cell--bag/
            );
          }
          const result = await current();
          expect(result.id).toBe(run.id);
          expect(neighbours(result)).toEqual(neighbours(before));
          expect(result.loadoutItems.find((row) => row.id === pouch.id)).toEqual({
            ...pouch,
            active: true,
            x: 3,
            y: 0
          });
        };
        await verify();
        expect(await page.evaluate(() => window.highlighted)).toEqual(
          width === 1498
            ? [
                ['3', '0'],
                ['4', '0']
              ]
            : []
        );
        await expect
          .poll(async () => (await call('/api/bootstrap')).settings.tutorial.seenStepIds)
          .toContain('place_bag');
        await shot('clicked');
        await page.reload();
        await waitForPrepReady(page);
        await verify();
        await shot('restored');
        expect(errors).toEqual([]);
      }
    );
  });
}

for (const mode of ['skip', 'disabled', 'manual']) {
  test('[Req 2-G/K] Mouse placement after ' + mode, async ({ page, request }) => {
    await resetDevDb(request);
    await page.setViewportSize({ width: 1498, height: 774 });
    const { sessionKey } = await createSession(request, { telegramId: 51045, tutorialEnabled: true });
    const call = (...args) => api(request, sessionKey, ...args);
    await call('/api/active-character', 'PUT', { mushroomId: 'corven' });
    const seenStepIds = ['buy_first_item', 'place_artifact', 'automatic_artifacts'];
    if (mode === 'disabled') seenStepIds.push('bags_add_space');
    await call('/api/settings', 'POST', {
      lang: 'ru',
      tutorial: {
        versionSeen: mode === 'disabled' ? 3 : 0,
        disabled: mode === 'disabled',
        replayPending: false,
        seenStepIds
      }
    });
    const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
    const path = '/api/game-run/' + run.id;
    const force = (artifactIds) => call('/api/dev/game-run/' + run.id + '/force-shop', 'POST', { artifactIds });
    const current = async () => (await call('/api/bootstrap')).activeGameRun.loadoutItems;
    await force(['hyphae_corset_lace']);
    await call(path + '/buy', 'POST', { artifactId: 'hyphae_corset_lace', placement: { x: 0, y: 1, rotated: 0 } });
    await call(path + '/refresh-shop', 'POST', {});
    await force(['moss_pouch']);
    if (mode === 'disabled') await call(path + '/buy', 'POST', { artifactId: 'moss_pouch' });
    await page.addInitScript((key) => localStorage.setItem('sessionKey', key), sessionKey);
    await page.goto('/prep');
    await waitForPrepReady(page);
    const id = (name) => page.getByTestId(name);
    const stock = page.locator('.container-item');
    const saved = () => page.waitForResponse((r) => r.url().endsWith('/api/artifact-loadout'), { timeout: 10000 });
    let action;
    if (mode === 'disabled') {
      await expect(id('tutorial-popup')).toHaveCount(0);
      await stock.click();
      await expect(id('menu-auto-guide')).toHaveCount(0);
      action = id('backpack-auto-place');
    } else {
      await expect(page.locator('#tutorial-title-bags_add_space')).toBeVisible();
      await page.locator('[data-backpack-shop-id=moss_pouch]').click();
      await expect(page.locator('#tutorial-title-place_bag')).toBeVisible();
      if (mode === 'skip') {
        await page.locator('.hint-options').click();
        await page.locator('.tutorial-popup-skip').click();
        action = id('workshop-auto');
      } else {
        await id('hint-got-it').click();
        action = page.locator('.artifact-inventory-grid [data-cell-x="0"][data-cell-y="3"]');
      }
    }
    const [response] = await Promise.all([saved(), action.click()]);
    expect(response.status()).toBe(200);
    await expect(stock).toHaveCount(0);
    await page.reload();
    await waitForPrepReady(page);
    await expect(stock).toHaveCount(0);
    await expect(page.locator('.artifact-inventory-grid .artifact-grid-cell--bag')).toHaveCount(2);
    expect((await current()).find((row) => row.artifactId === 'moss_pouch')).toMatchObject({
      active: true,
      x: mode === 'manual' ? 0 : 3,
      y: mode === 'manual' ? 3 : 0
    });
  });
}
