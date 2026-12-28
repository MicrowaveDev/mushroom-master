import path from 'path';
import { test, expect } from '@playwright/test';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow, assertAtTop } from './screenshot-capture.js';
import { resetDevDb, createSession, api, waitForPrepReady, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import { repoRoot } from '../../app/shared/repo-root.js';

const screenshotDir = path.join(repoRoot, '.agent/tasks/telegram-autobattler-v1/raw/screenshots/run');

const loadout = [
  { artifactId: 'spore_needle', x: 0, y: 0, width: 1, height: 1 },
  { artifactId: 'bark_plate', x: 1, y: 0, width: 1, height: 1 }
];

const saveShot = async (page, name, description = '') => {
  await captureScreenshot(page, screenshotDir, name, { description });
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
};

/**
 * Sell the container item identified by `artifactId` via the direct API.
 *
 * The alternative — using Playwright's `dragTo` to drop the container item
 * onto the sell zone — is flaky for HTML5 drag handlers in headless
 * Chromium: the synthesized mouse events don't reliably trigger the Vue
 * @dragstart/@drop handlers because the browser's DataTransfer isn't
 * populated the way the app expects. The *behavior* under test is "after a
 * reload, the bag persists in the container AND can still be sold"; that's
 * server-side state, not drag-and-drop ergonomics, and is best verified by
 * hitting the same endpoint the click path would hit.
 */
async function sellContainerItemViaApi(page, request, sessionKey, gameRunId, artifactId) {
  const response = await request.fetch(`/api/game-run/${gameRunId}/sell`, {
    method: 'POST',
    headers: { 'X-Session-Key': sessionKey, 'Content-Type': 'application/json' },
    data: { artifactId }
  });
  const json = await response.json();
  if (!json.success) throw new Error(`sell failed for ${artifactId}: ${JSON.stringify(json)}`);
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
}

/**
 * Deterministically put `artifactIds` into the current round's shop, then
 * reload so the UI picks up the new offer, then click the first entry to
 * buy it. Replaces the old `findAndBuyBag` polling loop that flaked on
 * cold Vite: instead of refreshing the shop up to 30 times hoping the
 * pity system eventually rolls the target, we overwrite the shop state
 * directly via a dev-only endpoint. See docs/flaky-tests.md.
 */
async function forceShopAndBuy(page, request, sessionKey, gameRunId, artifactId) {
  const response = await request.fetch(`/api/dev/game-run/${gameRunId}/force-shop`, {
    method: 'POST',
    headers: { 'X-Session-Key': sessionKey, 'Content-Type': 'application/json' },
    data: { artifactIds: [artifactId] }
  });
  const json = await response.json();
  if (!json.success) throw new Error(`force-shop failed for ${artifactId}: ${JSON.stringify(json)}`);
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await page.locator(`.shop-item[data-artifact-id="${artifactId}"]`).click();
  await expect(page.locator(`.artifact-container-zone .container-item[data-artifact-id="${artifactId}"]`))
    .toBeVisible({ timeout: 5000 });
  await page.getByTestId('workshop-return').click();
}

test('[Req 1-A, 4-B, 4-D, 4-F, 9-B, 11-B, 12-D, 13-A] solo game run: full journey with screenshots', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(MOBILE_VIEWPORT);

  const player = await createSession(request, { telegramId: 901, username: 'solo_runner', name: 'Solo Runner' });

  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 902, username: 'ghost_player', name: 'Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);

  // Home uses the same primary action in both rendering states.
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await expect(page.getByTestId('home-field')).toBeVisible();
  await expect(page.getByTestId('field-action')).toContainText(/to the arena|к арене/i);
  await assertImagesLoaded(page);
  await saveShot(page, 'solo-01-home-start-game.png');

  // --- Start game run → prep screen ---
  const startRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) startRequests.push(url.pathname);
  });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  expect(startRequests.filter(path => path === '/api/game-run/start')).toHaveLength(1);
  expect(startRequests).not.toContain('/api/bootstrap');
  expect(startRequests).not.toContain('/api/app-config');
  expect(startRequests).not.toContain('/api/characters');
  expect(startRequests).not.toContain('/api/artifacts');
  // Deterministic full-shop fold: a four-row vine mask and other large
  // previews must fit without clipping art or relying on a lucky offer.
  const foldBootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  await api(request, player.sessionKey, `/api/dev/game-run/${foldBootstrap.activeGameRun.id}/force-shop`, 'POST', {
    artifactIds: ['mycelium_vine', 'trefoil_sack', 'birchbark_hook', 'root_shell', 'burning_cap']
  });
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  const roundHeading = page.locator('.run-round-heading');
  await expect(roundHeading).toContainText('1');
  await assertImagesLoaded(page);
  await saveShot(page, 'solo-02-prep-round1.png', 'Preparation at round1 with deterministic five-card offer: Mycelium Vine four-row mask, Trefoil Sack, Birchbark Hook, Root Shell and Burning Cap; no persistent controls between panels; item and bag actions open contextually.');
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.prep-screen .shop-item')).toHaveCount(5);
  await expect(page.locator('.backpack-interaction-rail')).toHaveCount(0);
  const hudBox = await page.locator('.prep-topbar').boundingBox();
  const containerBox = await page.locator('.artifact-container-zone').boundingBox();
  const inventoryBox = await page.locator('.artifact-inventory-section').boundingBox();
  const shopBox = await page.locator('.artifact-shop').boundingBox();
  const readyBox = await page.locator('.prep-ready-btn').boundingBox();
  expect(hudBox && containerBox && inventoryBox && shopBox && readyBox, 'desktop prep landmarks must have bounding boxes').toBeTruthy();
  expect(hudBox.y + hudBox.height, 'desktop prep HUD should sit above both workspace columns').toBeLessThanOrEqual(Math.min(inventoryBox.y, shopBox.y));
  expect(Math.abs(shopBox.y - inventoryBox.y), 'desktop prep shop and left column should share a top edge').toBeLessThanOrEqual(8);
  expect(containerBox.y, 'desktop Stock should sit below the backpack').toBeGreaterThanOrEqual(inventoryBox.y + inventoryBox.height);
  expect(shopBox.x, 'desktop prep shop should sit to the right of inventory').toBeGreaterThan(inventoryBox.x + inventoryBox.width);
  expect(readyBox.y + readyBox.height, 'desktop prep Ready button should be visible without scroll').toBeLessThanOrEqual(DESKTOP_VIEWPORT.height);
  await expect(page.locator('.prep-ready-btn')).toBeVisible();
  await saveShot(page, 'solo-02-prep-round1-desktop.png', 'Preparation at round1 with five large shop cards including four-row Mycelium Vine mask; Stock below the board, shop on the right, and Start battle visible at 1280×800.');
  await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), 'full-shop-desktop.png', {
    description: 'Deterministic five-card offer: four-row Mycelium Vine mask, Trefoil Sack, Birchbark Hook, Root Shell, Burning Cap. Three shop columns preserve full art; controls, board and Ready fit1280×800.'
  });
  await page.setViewportSize(MOBILE_VIEWPORT);

  // --- Shop has items ---
  const shopItems = page.locator('.prep-screen .shop-item');
  const shopCount = await shopItems.count();
  expect(shopCount).toBeGreaterThan(0);

  // --- Buy first shop item ---
  const firstShopItem = shopItems.first();
  const firstItemId = await firstShopItem.getAttribute('data-artifact-id') || '';
  if (firstItemId) {
    await firstShopItem.click();
    await expect(page.locator(`.container-item[data-artifact-id="${firstItemId}"]`)).toHaveCount(1, { timeout: 5000 });
    await saveShot(page, 'solo-03-bought-item-in-container.png');
    await page.getByTestId('workshop-return').click();
  }

  // Sale lives in the selected item's menu or appears over the footer or shop while dragging.
  await expect(page.locator('.sell-zone')).toHaveCount(0);

  // --- Signal ready → replay autoplays → reward dialog ---
  // Spec: docs/user-flows.md Flow B Step 3. Post-Ready lands directly on
  // the replay screen (no intermediate round-result). The reward dialog
  // opens over the arena once the replay finishes, via the [data-testid="replay-rewards"]
  // element inside .replay-layout.
  await page.locator('.prep-ready-btn').click();
  await expect(page.locator('.replay-layout')).toBeVisible({ timeout: 30000 });
  await assertAtTop(page);
  await assertImagesLoaded(page);
  await saveShot(page, 'solo-04-round-replay.png');

  // Wait for the replay to finish and the reward dialog to appear.
  const replayContinueBtn = page.locator('.replay-result-button-full');
  await expect(replayContinueBtn).toBeVisible({ timeout: 30000 });
  await expect(page.locator('[data-testid="replay-rewards"]')).toBeVisible();
  await saveShot(page, 'solo-04b-round-rewards.png');

  // Name the next destination during an active run.
  const continueBtnLabel = (await replayContinueBtn.textContent())?.trim() || '';
  expect(continueBtnLabel).toMatch(/в мастерскую|to workshop/i);

  await replayContinueBtn.click();

  // After replay continue, we land on prep (round 2) or run complete
  const afterReplay = page.locator('.prep-screen, .run-complete-screen');
  await expect(afterReplay).toBeVisible({ timeout: 10000 });

  if (await page.locator('.prep-screen').isVisible()) {
    await expect(roundHeading).toContainText('2');

    // --- Shop has items after round 1 ---
    const round2ShopItems = page.locator('.prep-screen .shop-item');
    await expect(round2ShopItems.first()).toBeVisible({ timeout: 5000 });
    const round2ShopCount = await round2ShopItems.count();
    expect(round2ShopCount).toBeGreaterThan(0);
    await saveShot(page, 'solo-05-prep-round2.png');

    // --- Refresh shop ---
    const refreshBtn = page.locator('.prep-screen .artifact-shop-header button');
    if (await refreshBtn.isEnabled()) {
      await refreshBtn.click();
      await page.waitForTimeout(500);
      await saveShot(page, 'solo-06-shop-refreshed.png');
    }

    // --- Page refresh persistence ---
    await page.reload({ waitUntil: 'networkidle' });
    await waitForPrepReady(page);
    await expect(roundHeading).toContainText('2');
    await saveShot(page, 'solo-07-persisted-after-reload.png');

    // --- Play remaining rounds until run completes ---
    // Subsequent rounds: ready → replay (autoplay + reward dialog) →
    // Continue → next prep. We don't re-screenshot every round; the
    // canonical capture is round 1.
    for (let round = 0; round < 10; round++) {
      if (!(await page.locator('.prep-screen').isVisible().catch(() => false))) break;
      if (round === 0) await saveShot(page, 'solo-08-mid-round-prep.png');

      await page.locator('.prep-ready-btn').click();
      // Post-Ready lands on replay (or run-complete directly if run ended).
      const settled = await Promise.race([
        page.locator('.replay-layout').waitFor({ timeout: 30000 }).then(() => 'replay'),
        page.locator('.run-complete-screen').waitFor({ timeout: 30000 }).then(() => 'runComplete')
      ]);
      if (settled === 'runComplete') break;
      // Use the fastest playback for subsequent rounds after checking default autoplay.
      await page.locator('.arena .replay-speed-btn').last().click();
      await expect(page.locator('.replay-result-button-full')).toBeVisible({ timeout: 30000 });
      await page.locator('.replay-result-button-full').click();
      await expect(page.locator('.prep-screen, .run-complete-screen')).toBeVisible({ timeout: 15000 });
    }
  }

  // --- Run complete screen + completion bonus [Req 9-B] ---
  await expect(page.locator('.run-complete-screen')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.run-complete-card')).toBeVisible();
  // Verify the run record and completion actions are displayed.
  const completeCard = page.locator('.run-complete-card');
  await page.locator('.run-complete-screen .recap-stats').click();
  await expect(page.locator('.run-complete-screen .recap-record')).toBeVisible();
  await page.locator('.run-complete-screen .recap-stats').click();
  await expect(completeCard.getByRole('button', { name: /play again|играть снова|try again|ещё попытка/i })).toBeVisible();
  await expect(completeCard.getByRole('button', { name: /home|домой/i })).toBeVisible();
  await page.waitForTimeout(1400);
  await saveShot(page, 'solo-09-run-complete.png');

  // --- Go home ---
  await page.getByRole('button', { name: /home|домой/i }).click();
  await expect(page.getByTestId('home-field')).toBeVisible();
  await saveShot(page, 'solo-10-home-after-run.png');
});

test('[Req 1-F] solo game run: abandon mid-game with screenshots', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 903, username: 'abandoner', name: 'Abandoner' });

  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });

  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  await saveShot(page, 'solo-abandon-01-prep.png');

  await page.getByTestId('workshop-menu').click();
  await page.getByTestId('workshop-abandon').click();
  await expect(page.locator('[data-page=abandon]')).toBeVisible();
  await expect(page.locator('.confirm-penalty')).toContainText(/penalty|штраф/i);
  await page.locator('[data-page=abandon] .confirm-danger').click();
  await expect(page.locator('.run-complete-card')).toBeVisible({ timeout: 10000 });
  await saveShot(page, 'solo-abandon-02-confirmed-penalty.png');
  await page.getByRole('button', { name: /home|домой/i }).click();
  await expect(page.getByTestId('home-field')).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('field-action')).toContainText(/to the arena|к арене/i);
  await saveShot(page, 'solo-abandon-03-home-no-resume.png');
});

test('[Req 5-A, 5-C, 2-B, 12-D] bag activation, expansion, and reload persistence', async ({ page, request, baseURL }) => {
  // Merged: former "bag activation persists across reload" (polling) +
  // "amber satchel activates & expands grid" (deterministic). Uses
  // forceShopAndBuy for deterministic bag injection instead of polling.
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 920, username: 'bag_tester', name: 'Bag Tester' });

  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 921, username: 'bag_ghost', name: 'Bag Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);

  // Start a game run
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  // Unified grid: BAG_COLUMNS × BAG_ROWS = 6×6 = 36 cells when no bag has
  // been activated yet. The base inventory occupies the top-left 3×3 (9
  // cells); the remaining 27 cells are empty bag area (visible drop
  // targets for bag-chip drag).
  const inventoryGrid = page.locator('.artifact-inventory-grid .artifact-grid-background');
  const baseCells = await inventoryGrid.locator('> *').count();
  expect(baseCells).toBe(36);
  expect(await inventoryGrid.locator('.artifact-grid-cell--base-inv').count()).toBe(9);

  // Deterministically place amber_satchel in the shop, then buy it.
  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  await forceShopAndBuy(page, request, player.sessionKey, bootstrap.activeGameRun.id, 'amber_satchel');

  // Verify it appeared in the container
  const containerItem = page.locator('.artifact-container-zone .container-item').last();
  await expect(containerItem).toBeVisible({ timeout: 3000 });
  const containerCountBefore = await page.locator('.artifact-container-zone .container-item').count();

  // Click the bag in container to activate it
  await containerItem.click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-auto-place').click();

  // Bag should NOT be in container anymore
  const containerCountAfter = await page.locator('.artifact-container-zone .container-item').count();
  expect(containerCountAfter).toBe(containerCountBefore - 1);

  // Bag should be active: chip bar visible with 1 bag
  await expect(page.locator('.active-bags-bar')).toBeVisible();
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);

  // Bag cells (= 4 slot cells for amber_satchel 2x2) appear in the grid.
  // amber anchors at (3, 0) under the unified packer — alongside the base
  // inventory — so the total cell count stays at 18 (no row added).
  const bagCells = inventoryGrid.locator('.artifact-grid-cell--bag');
  const bagCellCount = await bagCells.count();
  expect(bagCellCount).toBe(4);

  await saveShot(page, 'solo-bag-01-activated.png');

  // --- Reload persistence (formerly separate test) ---
  const cellsBefore = await page.locator('.artifact-grid-cell, .artifact-grid-cell--bag').count();
  const placedBefore = await page.locator('.inventory-pieces .artifact-piece').count();

  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  // Bag state survived reload
  await expect(page.locator('.active-bags-bar')).toBeVisible();
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);
  expect(await page.locator('.artifact-grid-cell--bag').count()).toBe(bagCellCount);
  expect(await page.locator('.artifact-grid-cell, .artifact-grid-cell--bag').count()).toBe(cellsBefore);
  expect(await page.locator('.inventory-pieces .artifact-piece').count()).toBe(placedBefore);

  await saveShot(page, 'solo-bag-02-after-reload.png');
});

test('round transitions: replay → continue → next prep (not home) while lives remain', async ({ page, request, baseURL }) => {
  // Covers the "after a round I see Home instead of Continue" scenario.
  // Verifies that after finishing a battle replay:
  //   - While lives > 0 and rounds < max → next prep screen appears (new round HUD)
  //   - When run ends (lives=0 or max rounds) → RunCompleteScreen with Home button
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 970, username: 'round_tx', name: 'Round TX' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 971, username: 'round_ghost', name: 'Round Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  const hud = page.locator('.run-hud');
  const roundHeading = page.locator('.run-round-heading');
  await expect(roundHeading).toContainText('1'); // round 1

  // --- Round 1: signal ready → replay autoplays → reward dialog → Continue → round 2 prep ---
  // Spec: docs/user-flows.md Flow B Step 3. Post-Ready lands directly on
  // the replay screen, which autoplays then renders the reward dialog.
  await page.locator('.prep-ready-btn').click();
  await expect(page.locator('.replay-layout')).toBeVisible({ timeout: 30000 });

  // Wait for the replay to finish — the reward dialog appears alongside
  // the Continue button.
  const replayActionBtn = page.locator('.replay-result-button-full');
  await expect(replayActionBtn).toBeVisible({ timeout: 30000 });
  await expect(page.locator('[data-testid="replay-rewards"]')).toBeVisible();

  // The action returns to the workshop while the run is still live
  // (lives > 0, rounds < max). onReplayFinish routes to runComplete automatically
  // for the final battle — that case is covered by the outer loop below.
  const btnLabel = (await replayActionBtn.textContent())?.trim();
  expect(btnLabel).toMatch(/в мастерскую|to workshop/i);

  await replayActionBtn.click();

  // Should be on prep screen for round 2 — NOT runComplete or results
  await waitForPrepReady(page);
  await expect(roundHeading).toContainText('2');
  await expect(page.locator('.run-complete-screen')).toHaveCount(0);
  await expect(page.locator('.results-screen')).toHaveCount(0);

  // --- Play out remaining rounds until run completes ---
  // Every subsequent round: ready → replay → Continue → next prep, OR
  // if this was the final battle, Ready resolves directly to runComplete
  // via onReplayFinish. Outcomes are non-deterministic; loop until
  // RunComplete or safety counter expires.
  let safetyCounter = 0;
  while (safetyCounter++ < 15) {
    const currentRoundText = await hud.textContent().catch(() => '?');
    const readyBtn = page.locator('.prep-ready-btn');
    if (!(await readyBtn.isVisible().catch(() => false))) {
      throw new Error(`No ready button visible on iteration ${safetyCounter}, HUD=${currentRoundText}`);
    }
    await readyBtn.click();

    // Post-Ready lands on replay (or run-complete directly if the run ended).
    const settled = await Promise.race([
      page.locator('.replay-layout').waitFor({ timeout: 30000 }).then(() => 'replay'),
      page.locator('.run-complete-screen').waitFor({ timeout: 30000 }).then(() => 'runComplete')
    ]);

    if (settled === 'runComplete') {
      const homeBtn = page.locator('.run-complete-screen').getByRole('button', { name: /home|домой/i });
      await expect(homeBtn).toBeVisible();
      return;
    }

    // Replay screen: wait for Continue, click it.
    await expect(page.locator('.replay-result-button-full')).toBeVisible({ timeout: 30000 });
    await page.locator('.replay-result-button-full').click();
    await page.waitForTimeout(500);

    if (await page.locator('.prep-screen').isVisible().catch(() => false)) continue;
    if (await page.locator('.run-complete-screen').isVisible().catch(() => false)) {
      const homeBtn = page.locator('.run-complete-screen').getByRole('button', { name: /home|домой/i });
      await expect(homeBtn).toBeVisible();
      return;
    }

    // Unexpected screen — log what we see
    const visibleSections = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('section, .results-screen, .run-complete-screen, .prep-screen, .replay-layout'))
        .filter(el => el.offsetParent !== null)
        .map(el => el.className);
    });
    throw new Error(`Unexpected screen after iteration ${safetyCounter} (HUD=${currentRoundText}) — got sections: ${JSON.stringify(visibleSections)}`);
  }
  throw new Error('Run did not complete within safety limit');
});

test('game run loadout budget scales with current round (not legacy 5-coin cap)', async ({ request }) => {
  // API-level integration test verifying that the coin budget grows with each round
  // instead of being capped at the legacy MAX_ARTIFACT_COINS (5). Walks through 5
  // rounds, accumulating purchases, and verifies each ready/save call succeeds
  // with the budget matching sum(ROUND_INCOME[0..currentRound]).
  const ROUND_INCOME = [5, 5, 5, 6, 6, 7, 7, 8, 8];

  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 960, username: 'api_budget', name: 'API Budget' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 961, username: 'api_ghost', name: 'API Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  const findArtifact = (id) => bootstrap.artifacts.find((a) => a.id === id);

  // Start game run — player starts with 5 coins (round 1 income)
  const run = await api(request, player.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  expect(run.player?.coins).toBe(ROUND_INCOME[0]);

  const owned = [];

  // Walk through 5 rounds, buying as many items as possible each round and verifying
  // budget/save/ready all succeed as purchases accumulate.
  for (let round = 1; round <= 5; round++) {
    const runBefore = await api(request, player.sessionKey, `/api/game-run/${run.id}`);
    const coinsBefore = runBefore.players.find((p) => p.playerId === player.player.id)?.coins
      ?? runBefore.players[0]?.coins;

    // Buy items greedily: refresh shop until no affordable items remain or we cap at 4 buys
    let boughtThisRound = 0;
    for (let i = 0; i < 4; i++) {
      const state = await api(request, player.sessionKey, `/api/game-run/${run.id}`);
      const affordable = state.shopOffer.find((id) => {
        const art = findArtifact(id);
        const remaining = state.players.find((p) => p.playerId === player.player.id)?.coins ?? 0;
        return art && art.price <= remaining;
      });
      if (!affordable) break;
      try {
        await api(request, player.sessionKey, `/api/game-run/${run.id}/buy`, 'POST', { artifactId: affordable });
        owned.push(affordable);
        boughtThisRound++;
      } catch { break; }
    }

    const runAfterBuys = await api(request, player.sessionKey, `/api/game-run/${run.id}`);
    const coinsAfterBuys = runAfterBuys.players.find((p) => p.playerId === player.player.id)?.coins
      ?? runAfterBuys.players[0]?.coins;
    expect(coinsAfterBuys).toBeLessThanOrEqual(coinsBefore);

    // Compute total cost of everything owned — this is what the server validates
    const totalOwnedCost = owned.reduce((sum, id) => sum + (findArtifact(id)?.price || 0), 0);

    // Expected budget for this round: cumulative income up to and including this round
    const expectedBudget = ROUND_INCOME.slice(0, round).reduce((sum, c) => sum + c, 0);

    // Sanity check: server's budget must cover what the player actually owns
    expect(totalOwnedCost).toBeLessThanOrEqual(expectedBudget);

    // Save loadout with all owned items in the container (x=-1, y=-1)
    const items = owned.map((id) => {
      const art = findArtifact(id);
      return { artifactId: id, x: -1, y: -1, width: art.width, height: art.height };
    });
    // This call uses the round-scaled budget on the server. In round 2+, totalOwnedCost
    // routinely exceeds the legacy 5-coin cap — used to 500 with "Loadout exceeds 5-coin budget".
    await api(request, player.sessionKey, '/api/artifact-loadout', 'PUT', {
      mushroomId: 'thalla',
      items
    });

    // Resolve the round — uses getActiveSnapshot which also applies the round-scaled budget.
    const result = await api(request, player.sessionKey, `/api/game-run/${run.id}/ready`, 'POST');
    expect(result.lastRound).toBeTruthy();
    expect(['win', 'loss']).toContain(result.lastRound.outcome);

    // After the round resolves, the server advances current_round and adds next round income.
    // If the run ends (all lives lost), stop early.
    if (result.status === 'completed' || result.status === 'abandoned') break;

    // Verify coins incremented by the next round's income
    const nextRoundIncome = ROUND_INCOME[round] || 0;
    const expectedCoinsNext = coinsAfterBuys + nextRoundIncome;
    expect(result.player.coins).toBe(expectedCoinsNext);
  }
});

test('items, bags, and sell state all survive page reload', async ({ page, request, baseURL }) => {
  // Merged: former "multiple items survive reload" + "sell bag from container
  // after reload" + "sell 2nd bag when another active". One setup, all
  // reload-persistence scenarios in sequence.
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 980, username: 'reload_tester', name: 'Reload' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 981, username: 'reload_ghost', name: 'Reload Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  const bs = await api(request, player.sessionKey, '/api/bootstrap');
  const runId = bs.activeGameRun.id;

  // --- Part 1: base items survive reload ---
  const placedBefore = await page.locator('.inventory-pieces .artifact-piece').count();
  const placedIdsBefore = await page.locator('.inventory-pieces .artifact-piece').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-artifact-id')).sort()
  );
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  expect(await page.locator('.inventory-pieces .artifact-piece').count()).toBe(placedBefore);
  expect(
    await page.locator('.inventory-pieces .artifact-piece').evaluateAll(
      (els) => els.map((el) => el.getAttribute('data-artifact-id')).sort()
    )
  ).toEqual(placedIdsBefore);

  await saveShot(page, 'solo-reload-items-persist.png');

  // --- Part 2: buy moss_pouch, activate, buy amber_satchel (leave in container), reload ---
  await forceShopAndBuy(page, request, player.sessionKey, runId, 'moss_pouch');
  await page.locator('.artifact-container-zone .container-item[data-artifact-id="moss_pouch"]').click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-auto-place').click();
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);

  await forceShopAndBuy(page, request, player.sessionKey, runId, 'amber_satchel');
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="amber_satchel"]')).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  // 1 active bag (moss_pouch), 1 container bag (amber_satchel)
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="amber_satchel"]')).toBeVisible();

  await saveShot(page, 'solo-two-bags-sell-after-reload.png');

  // --- Part 3: sell container bag after reload, active bag stays ---
  const bs2 = await api(request, player.sessionKey, '/api/bootstrap');
  await sellContainerItemViaApi(page, request, player.sessionKey, bs2.activeGameRun.id, 'amber_satchel');
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="amber_satchel"]')).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);

  await saveShot(page, 'solo-bag-sell-after-reload.png');
});

test('[Req 2-F, 2-G, 2-H] unified grid packs bags alongside the base inventory', async ({ page, request, baseURL }) => {
  // Phase 1 of bag-grid-unification: the prep panel is one unified grid
  // (BAG_COLUMNS=6 wide). The base inventory occupies (0..2, 0..2) as a
  // virtual obstacle; activated bags pack into the first free cell the
  // 2D first-fit packer can find — including alongside the base inventory
  // in cols 3..5 of rows 0..2. Two bags totalling 5 coins (moss 2c +
  // amber 3c) fit the round-1 budget. Under the legacy stacked layout
  // amber would have anchored below moss; under the unified packer it
  // anchors at (3, 1) — alongside the base inv, below moss in row 1.
  // The chip-lock contract (data-bag-locked + tooltip) is covered by
  // tests/web/use-shop.test.js [Req 2-H] tests.
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 940, username: 'bag_packer', name: 'Bag Packer' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  const ghost = await createSession(request, { telegramId: 941, username: 'bag_packer_ghost', name: 'Bag Packer Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  // Force both bags into the shop and buy them. Total cost = 2 + 3 = 5
  // (matches MAX_ARTIFACT_COINS for round 1).
  await forceShopAndBuy(page, request, player.sessionKey, bootstrap.activeGameRun.id, 'moss_pouch');
  await forceShopAndBuy(page, request, player.sessionKey, bootstrap.activeGameRun.id, 'amber_satchel');

  // Activate both bags by clicking their container slots.
  await page.locator('.artifact-container-zone .container-item[data-artifact-id="moss_pouch"]').first().click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-auto-place').click();
  await expect(page.locator('.active-bag-chip[data-bag-row-id]')).toHaveCount(1);
  await page.locator('.artifact-container-zone .container-item[data-artifact-id="amber_satchel"]').first().click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-auto-place').click();
  await expect(page.locator('.active-bag-chip[data-bag-row-id]')).toHaveCount(2);

  // The unified grid renders one block (no separate inventory + bag-zone
  // sections). Selector targets it via the data-testid the renderer adds.
  const grid = page.locator('[data-testid="unified-grid"]');
  await expect(grid).toBeVisible();
  // BAG_COLUMNS × BAG_ROWS = 6×6 = 36 cells minimum (more if a bag pushes
  // the grid downward, which doesn't happen for moss + amber here).
  const cellCount = await grid.locator('.artifact-grid-cell').count();
  expect(cellCount, 'unified grid must render a 6×6 minimum').toBeGreaterThanOrEqual(36);

  // Alongside packing: moss anchors at (3, 0), amber at (3, 1). amber's
  // first slot is virtual (3, 1). Under the legacy bag-zone-local stack
  // amber would have lived at (0, 4). Asserting the unified-coord cell
  // exists as a real slot (not --bag-disabled / --bag-empty / --base-inv)
  // discriminates the two layouts.
  const mossFirstSlot = grid.locator(`.artifact-grid-cell[data-cell-x="3"][data-cell-y="0"]`);
  await expect(mossFirstSlot).toHaveCount(1);
  await expect(mossFirstSlot).toHaveClass(/artifact-grid-cell--bag(?!-)/);
  const amberFirstSlot = grid.locator(`.artifact-grid-cell[data-cell-x="3"][data-cell-y="1"]`);
  await expect(amberFirstSlot).toHaveCount(1);
  await expect(amberFirstSlot).toHaveClass(/artifact-grid-cell--bag(?!-)/);

  // Base-inventory cell at (0, 0) must NOT be a bag cell — it's the starter
  // preset slot, marked with the base-inv class only.
  const baseInvCell = grid.locator(`.artifact-grid-cell[data-cell-x="0"][data-cell-y="0"]`);
  await expect(baseInvCell).toHaveClass(/artifact-grid-cell--base-inv/);

  // Chips select bags; shared pointer handling replaces native HTML drag.
  const mossChip = page.locator('.active-bag-chip[data-bag-row-id]', { hasText: /moss|пакет|мох/i }).first();
  const amberChip = page.locator('.active-bag-chip[data-bag-row-id]', { hasText: /amber|сумка|янтар/i }).first();
  await expect(mossChip).toHaveAttribute('draggable', 'false');
  await expect(mossChip).toHaveAttribute('data-bag-locked', 'false');
  await expect(amberChip).toHaveAttribute('draggable', 'false');
  await expect(amberChip).toHaveAttribute('data-bag-locked', 'false');

  await page.setViewportSize(MOBILE_VIEWPORT);
  await saveShot(page, 'bag-zone-01-alongside-mobile.png');
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await saveShot(page, 'bag-zone-02-alongside-desktop.png');

  // --- Reload persistence: bags re-pack to the same alongside layout ---
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await expect(page.locator('.active-bag-chip[data-bag-row-id]')).toHaveCount(2);
  await expect(grid).toBeVisible();
  // Server preserves bag declaration order (sort_order); the projection's
  // 2D first-fit packer re-derives the same anchors deterministically.
  const amberSlotAfterReload = grid.locator(`.artifact-grid-cell[data-cell-x="3"][data-cell-y="1"]`);
  await expect(amberSlotAfterReload).toHaveClass(/artifact-grid-cell--bag(?!-)/);
  await saveShot(page, 'bag-zone-03-after-reload-desktop.png');
});

test('[Req 2-F] tetromino-bag mask gaps render visibly (no hidden grid holes)', async ({ page, request, baseURL }) => {
  // Regression: activating a T-tetromino (trefoil_sack) left the bottom-left
  // and bottom-right corners of its bounding box as `visibility: hidden`
  // cells, creating visual holes in the unified grid. The user's screenshot
  // showed trefoil at anchor (3, 0) with row 1 cols 3 and 5 completely
  // blank. Contract after the fix: the two mask-gap cells still classify
  // as --bag-disabled at the JS layer (per grid-cell-classification.test.js
  // "tetromino mask gap inside bbox"), but the CSS renders them with the
  // same faint dashed style as --bag-empty cells so the grid stays visually
  // intact.
  await resetDevDb(request);
  const player = await createSession(request, { telegramId: 950, username: 'tetro', name: 'Tetro' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const ghost = await createSession(request, { telegramId: 951, username: 'tetro_ghost', name: 'Tetro Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  // trefoil_sack costs 3 and fits the round-1 budget alongside the 2-coin
  // starter preset (5 total). Activates at (3, 0) via the first-fit packer.
  await forceShopAndBuy(page, request, player.sessionKey, bootstrap.activeGameRun.id, 'trefoil_sack');
  await page.locator('.artifact-container-zone .container-item[data-artifact-id="trefoil_sack"]').first().click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-auto-place').click();
  await expect(page.locator('.active-bag-chip[data-bag-row-id]')).toHaveCount(1);

  const grid = page.locator('[data-testid="unified-grid"]');
  // trefoil shape [[1,1,1],[0,1,0]] at anchor (3, 0): slots at
  //   row 0: cols 3, 4, 5
  //   row 1: col 4 only
  // Mask gaps at (3, 1) and (5, 1) — both must be --bag-disabled in the
  // DOM (functional classification) AND render visibly (computed
  // visibility !== 'hidden').
  for (const [cx, cy] of [[3, 0], [4, 0], [5, 0], [4, 1]]) {
    const slot = grid.locator(`.artifact-grid-cell[data-cell-x="${cx}"][data-cell-y="${cy}"]`);
    await expect(slot).toHaveClass(/artifact-grid-cell--bag(?!-)/, { timeout: 2000 });
  }
  for (const [cx, cy] of [[3, 1], [5, 1]]) {
    const gapCell = grid.locator(`.artifact-grid-cell[data-cell-x="${cx}"][data-cell-y="${cy}"]`);
    await expect(gapCell).toHaveClass(/artifact-grid-cell--bag-disabled/);
    // The cell MUST be visible — regression was `visibility: hidden`
    // creating holes in the grid. Computed style check catches CSS-only
    // regressions that a class-based assertion would miss.
    const visibility = await gapCell.evaluate((el) => getComputedStyle(el).visibility);
    expect(visibility, `mask-gap cell (${cx}, ${cy}) must render visibly`).not.toBe('hidden');
  }

  await saveShot(page, 'bag-zone-04-tetromino-mask-gaps-desktop.png');
});

test('backpack tall bag preview does not overlap its caption', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(DESKTOP_VIEWPORT);

  const player = await createSession(request, { telegramId: 960, username: 'tall_bag_caption', name: 'Tall Bag Caption' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const ghost = await createSession(request, { telegramId: 961, username: 'tall_bag_caption_ghost', name: 'Tall Bag Ghost' });
  await api(request, ghost.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);

  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  await forceShopAndBuy(page, request, player.sessionKey, bootstrap.activeGameRun.id, 'mycelium_vine');

  async function expectTallBagCaptionClear() {
    const tallBag = page.locator('.artifact-container-zone .container-item[data-artifact-id="mycelium_vine"]').first();
    await expect(tallBag).toBeVisible();
    const geometry = await tallBag.evaluate((card) => {
      const visual = card.querySelector('.container-item-visual')?.getBoundingClientRect();
      const caption = card.querySelector('.container-item-copy strong')?.getBoundingClientRect();
      if (!visual || !caption) return null;
      return {
        verticalGap: caption.top - visual.bottom,
        horizontalGap: caption.left - visual.right,
        visualFits: visual.left >= card.getBoundingClientRect().left
          && visual.right <= card.getBoundingClientRect().right
          && visual.top >= card.getBoundingClientRect().top
          && visual.bottom <= card.getBoundingClientRect().bottom
      };
    });

    expect(geometry).not.toBeNull();
    if (page.viewportSize().width === MOBILE_VIEWPORT.width) {
      // The narrow Stock rail keeps names for screen readers alongside icon-only buttons.
      await expect(tallBag).toHaveAccessibleName(/Грибная Лоза|Mycelium Vine/i);
      await expect(tallBag.locator('.container-item-copy')).toHaveCSS('clip-path', 'inset(50%)');
    } else {
      expect(Math.max(geometry.verticalGap, geometry.horizontalGap), 'tall bag art and caption separation').toBeGreaterThanOrEqual(4);
    }
    expect(geometry.visualFits, 'full tall bag preview should stay inside its card').toBe(true);
  }

  await expectTallBagCaptionClear();
  await saveShot(page, 'bag-zone-05-tall-bag-caption-desktop.png');

  await page.setViewportSize(MOBILE_VIEWPORT);
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await expectTallBagCaptionClear();
  await saveShot(page, 'bag-zone-05-tall-bag-caption-mobile.png');
});

test.describe('backpack input journey', () => {
  test.use({ hasTouch: true });

test('backpack controls: select, place, move bag by pointer, reject and persist', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(MOBILE_VIEWPORT);
  const player = await createSession(request, { telegramId: 970, username: 'backpack_ux', name: 'Backpack UX' });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript((key) => localStorage.setItem('sessionKey', key), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
  await page.getByTestId('field-action').click();
  await expect(page.getByTestId('arena-road')).toBeVisible();
  await page.getByTestId('field-action').press('Enter');
  await waitForPrepReady(page);
  const initial = await api(request, player.sessionKey, '/api/bootstrap');
  const runId = initial.activeGameRun.id;
  const rows = async () => (await api(request, player.sessionKey, '/api/bootstrap')).activeGameRun.loadoutItems;
  const grid = page.locator('[data-testid="unified-grid"]');
  const cell = (x, y) => grid.locator(`[data-cell-x="${x}"][data-cell-y="${y}"]`);

  // Tapping a placed instance selects it without silently removing it.
  const before = await rows();
  const item = before.find((row) => row.artifactId !== 'starter_bag' && row.x === 0 && row.y === 0);
  expect(item).toBeTruthy();
  await grid.locator(`.artifact-piece[data-artifact-id="${item.artifactId}"]`).first().scrollIntoViewIfNeeded();
  const originBeforeSelection = await cell(0, 0).boundingBox();
  const itemBox = await grid.locator(`.artifact-piece[data-artifact-id="${item.artifactId}"]`).first().boundingBox();
  await page.touchscreen.tap(itemBox.x + itemBox.width / 2, itemBox.y + itemBox.height / 2);
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  expect(await cell(0, 0).boundingBox()).toEqual(originBeforeSelection);
  expect((await rows()).find((row) => row.id === item.id).x).toBe(0);
  if (await page.getByTestId('backpack-move').isVisible()) await page.getByTestId('backpack-move').click();
  await cell(0, 1).click();
  await expect(page.getByTestId('backpack-context-menu')).toBeHidden();
  await expect.poll(async () => (await rows()).find((row) => row.id === item.id).y).toBe(1);

  // A purchased bag is also selected first; its destination is explicit.
  await forceShopAndBuy(page, request, player.sessionKey, runId, 'moss_pouch');
  await page.locator('.container-item[data-artifact-id="moss_pouch"]').click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await expect(page.locator('.container-item[data-artifact-id="moss_pouch"]')).toBeVisible();
  if (await page.getByTestId('backpack-move').isVisible()) await page.getByTestId('backpack-move').click();
  await cell(3, 0).click();
  await expect(page.getByTestId('backpack-context-menu')).toBeHidden();
  await expect(page.locator('.active-bag-chip')).toHaveCount(1);
  const bag = (await rows()).find((row) => row.artifactId === 'moss_pouch');

  // Put the initial item into the pouch before dragging its free second cell.
  await grid.locator(`.artifact-piece[data-artifact-id="${item.artifactId}"]`).first().click();
  if (await page.getByTestId('backpack-move').isVisible()) await page.getByTestId('backpack-move').click();
  await cell(3, 0).click();
  await expect.poll(async () => (await rows()).find((row) => row.id === item.id).x).toBe(3);

  // Move the bag on the board, grabbing its second cell rather than its
  // anchor. Actual pointer events must keep that grabbed-cell offset.
  await grid.scrollIntoViewIfNeeded();
  await expect(cell(4, 0)).toBeInViewport({ ratio: 1 });
  const from = await cell(4, 0).boundingBox();
  const to = await cell(4, 3).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  const ghost = page.getByTestId('backpack-drag-visual');
  await expect(ghost).toBeVisible();
  await expect(ghost.locator('.artifact-figure-bitmap')).toHaveCount(1);
  await expect(ghost).toHaveCSS('pointer-events', 'none');
  const visual = await ghost.boundingBox();
  // Workshop sizes cells with viewport units. Chromium rounds pointer coordinates.
  expect(Math.abs(visual.x + visual.width - (to.x + to.width))).toBeLessThan(1);
  expect(Math.abs(visual.y - to.y)).toBeLessThan(1);
  await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), `drag-bag-${page.viewportSize().width < 680 ? 'mobile' : 'desktop'}.png`, { preserveScroll: true, description: 'Moss Pouch art follows pointer grabbed at second cell4,0, now at4,3. Snapped valid target cells3,3 and4,3 remain visible; art overlay does not intercept input.' });
  await expect(grid.locator('.artifact-grid-cell--preview-valid')).toHaveCount(2);
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect(page.getByTestId('backpack-context-menu')).toBeHidden();
  await expect.poll(async () => {
    const saved = (await rows()).find((row) => row.id === bag.id);
    return [saved.x, saved.y];
  }).toEqual([3, 3]);

  // A quarter-turn followed by another save validates the canonical revision
  // across rotated bag dimensions as well as a preceding purchased instance.
  const bagContext = page.getByTestId('backpack-bag-context').filter({ hasText: /moss|пакет|мох/i });
  await bagContext.click();
  await page.getByTestId('backpack-rotate').click();
  await expect.poll(async () => (await rows()).find((row) => row.id === bag.id).rotated).toBe(1);
  await bagContext.click();
  await page.getByTestId('backpack-rotate').click();
  await expect.poll(async () => (await rows()).find((row) => row.id === bag.id).rotated).toBe(2);
  await bagContext.click();
  await page.getByTestId('backpack-rotate').click();
  await expect.poll(async () => (await rows()).find((row) => row.id === bag.id).rotated).toBe(3);
  await bagContext.click();
  await page.getByTestId('backpack-rotate').click();
  await expect.poll(async () => (await rows()).find((row) => row.id === bag.id).rotated).toBe(0);

  await page.locator(`.container-item[data-backpack-row-id="${item.id}"]`).click();
  if (await page.getByTestId('backpack-move').isVisible()) await page.getByTestId('backpack-move').click();
  await cell(5, 5).scrollIntoViewIfNeeded();
  const originBeforeInvalid = await cell(0, 0).boundingBox();
  const scrollBeforeInvalid = await page.evaluate(() => window.scrollY);
  await cell(5, 5).click();
  await expect(page.getByTestId('backpack-placement-reason')).toBeVisible();
  await expect(page.getByTestId('backpack-placement-reason')).not.toHaveText('');
  const originAfterInvalid = await cell(0, 0).boundingBox();
  const scrollAfterInvalid = await page.evaluate(() => window.scrollY);
  expect({ ...originAfterInvalid, y: originAfterInvalid.y + scrollAfterInvalid }).toEqual({ ...originBeforeInvalid, y: originBeforeInvalid.y + scrollBeforeInvalid });
  expect((await rows()).find((row) => row.id === item.id).y).toBe(-1);
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.keyboard.press('Escape');

  // Verify accessible controls outside the grid, both current layouts,
  // and persisted geometry after refresh.
  for (const [name, viewport] of [['mobile', MOBILE_VIEWPORT], ['desktop', DESKTOP_VIEWPORT]]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await assertAtTop(page);
    await expect(page.locator('.backpack-interaction-rail')).toHaveCount(0);
    await page.locator(`.container-item[data-backpack-row-id="${item.id}"]`).click();
    const contextMenu = page.getByTestId('backpack-context-menu');
    await expect(contextMenu).toBeVisible();
    const menuBox = await contextMenu.boundingBox();
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.y).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width);
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(viewport.height);
    expect(await contextMenu.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), `context-menu-${name}.png`, { preserveScroll: true, fullPage: false, description: `${name}: clicking an item in Storage opens Move, Rotate, Storage, Auto-place, priced Sell in a floating rounded menu. No persistent action rail; all menu edges are inside the viewport.` });
    await expect(page.getByTestId('backpack-cancel')).toHaveCount(0);
    await page.keyboard.press('Escape');
    if (name === 'desktop') {
      const source = await page.locator(`.container-item[data-backpack-row-id="${item.id}"]`).boundingBox();
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(source.x + source.width / 2 + 32, source.y + source.height / 2 + 12);
      const sale = page.getByTestId('backpack-sell-drop-zone');
      await expect(sale).toBeVisible();
      const saleBox = await sale.boundingBox();
      const shop = await page.locator('.prep-shop-column').boundingBox();
      expect(saleBox.x + saleBox.width / 2).toBeCloseTo(shop.x + shop.width / 2, 0);
      expect(saleBox.y + saleBox.height / 2).toBeCloseTo(shop.y + shop.height / 2, 0);
      await expect(page.locator('.workshop-title h2')).toBeVisible();
      await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), 'drag-sale-desktop.png', { preserveScroll: true, fullPage: false, description: 'Dragging a Storage item shows its art under the pointer and a priced sale target centered over the dimmed shop.' });
      await page.keyboard.press('Escape');
      await page.mouse.up();
    }

    await expect(page.getByTestId('backpack-bag-mode')).toHaveCount(0);
    const board = await grid.boundingBox();
    const trigger = page.getByTestId('workshop-menu');
    const recipe = page.locator('.recipe-trigger');
    for (const button of [trigger, recipe]) {
      const box = await button.boundingBox();
      expect(box.y + box.height <= board.y || box.y >= board.y + board.height).toBe(true);
    }
    await trigger.click();
    for (const button of [trigger, recipe, ...['notifications', 'friends', 'settings'].map(action => page.getByTestId('workshop-' + action))]) {
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    if (name === 'desktop') {
      const grab = await cell(4, 3).boundingBox();
      const destination = await cell(4, 4).boundingBox();
      await page.mouse.move(grab.x + 18, grab.y + 18);
      await page.mouse.down();
      await page.mouse.move(destination.x + 18, destination.y + 18, { steps: 5 });
      await expect(page.getByTestId('backpack-drag-visual')).toBeVisible();
      await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), 'drag-bag-desktop.png', { preserveScroll: true, description: 'Desktop1280×800: held Moss Pouch art under pointer at4,4, grabbed by its second cell4,3. Snapped cells3,4 and4,4 show the target; Escape cancels without saving.' });
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await expect(page.getByTestId('backpack-drag-visual')).toHaveCount(0);
      expect((await rows()).find((row) => row.id === bag.id)).toMatchObject({ x: 3, y: 3 });
      const ready = await page.locator('.prep-ready-btn').boundingBox();
      expect(ready.y + ready.height).toBeLessThanOrEqual(viewport.height);
      const stableOrigin = await cell(0, 0).boundingBox();
      await page.locator(`.container-item[data-backpack-row-id="${item.id}"]`).click();
      expect(await cell(0, 0).boundingBox()).toEqual(stableOrigin);
      if (await page.getByTestId('backpack-move').isVisible()) await page.getByTestId('backpack-move').click();
      await cell(5, 5).click();
      await expect(page.getByTestId('backpack-placement-reason')).toBeVisible();
      await expect(page.getByTestId('backpack-placement-reason')).not.toHaveText('');
      expect(await cell(0, 0).boundingBox()).toEqual(stableOrigin);
      await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expect(grid.locator('.artifact-grid-cell')).toHaveCount(36);
    await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), `backpack-${name}.png`, { description: `Confirmed Moss Pouch at3,3; its former contents are in Storage. Invalid item placement was rejected without mutation. ${name === 'desktop' ? 'Idle has no actions toolbar or mode switch; Workshop menu and Ready above fold.' : 'Idle has no actions toolbar; Workshop menu and full grid.'}` });
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
  }
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await expect(cell(3, 3)).toHaveClass(/artifact-grid-cell--bag(?!-)/);
  expect((await rows()).find((row) => row.id === item.id).y).toBe(-1);
  await page.locator(`.container-item[data-backpack-row-id="${item.id}"]`).click();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await page.getByTestId('backpack-sell').click();
  await expect.poll(async () => (await rows()).some((row) => row.id === item.id)).toBe(false);
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  expect((await rows()).some((row) => row.id === item.id)).toBe(false);
});

});

for (const [name, viewport] of [['desktop', DESKTOP_VIEWPORT], ['mobile', MOBILE_VIEWPORT], ['short', { width: 375, height: 440 }]]) {
  test(`[Req 4-AA, 2-H] shop bag drag ${name}: preview price, buy directly and reload`, async ({ page, request, baseURL }) => {
    await resetDevDb(request);
    await page.setViewportSize(viewport);
    const player = await createSession(request, { telegramId: name === 'desktop' ? 9711 : 9712, username: `shop_drag_${name}` });
    await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    await page.addInitScript(key => localStorage.setItem('sessionKey', key), player.sessionKey);
    await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });
    await page.getByTestId('field-action').click();
    await expect(page.getByTestId('arena-road')).toBeVisible();
    await page.getByTestId('field-action').press('Enter');
    await waitForPrepReady(page);
    const before = (await api(request, player.sessionKey, '/api/bootstrap')).activeGameRun;
    await api(request, player.sessionKey, `/api/dev/game-run/${before.id}/force-shop`, 'POST', { artifactIds: ['moss_pouch'] });
    await page.reload({ waitUntil: 'networkidle' });
    await waitForPrepReady(page);
    const grid = page.getByTestId('unified-grid');
    const target = grid.locator('[data-cell-x="3"][data-cell-y="3"]');
    const source = page.locator('[data-backpack-shop-id="moss_pouch"] .artifact-grid-board');
    await source.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const start = await source.boundingBox();
    let touch;
    if (name !== 'desktop') {
      touch = await page.context().newCDPSession(page);
      const previousScroll = await page.evaluate(() => window.scrollY);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x + 5, y: start.y + 5 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 30 }] });
      if (name === 'short') {
        await expect(page.getByTestId('backpack-drag-visual')).toBeVisible();
        expect(previousScroll).toBeGreaterThan(0);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(previousScroll);
      }
      await expect(target).toBeInViewport({ ratio: 1 });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: viewport.height / 2 }] });
      await expect.poll(() => page.evaluate(() => new Promise(resolve => {
        const before = window.scrollY;
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY === before)));
      }))).toBe(true);
    } else {
      await page.mouse.move(start.x + 5, start.y + 5);
      await page.mouse.down();
    }
    const box = await target.boundingBox();
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x - 3, y: point.y - 3 }] });
      const settled = await target.boundingBox();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: settled.x + settled.width / 2, y: settled.y + settled.height / 2 }] });
    } else await page.mouse.move(point.x, point.y, { steps: 6 });
    await expect(page.getByTestId('backpack-drag-visual')).toBeVisible();
    await expect(page.getByTestId('backpack-sell-drop-zone')).toHaveCount(0);
    const cost = page.getByTestId('backpack-purchase-cost');
    await expect(cost).toBeVisible();
    await expect(cost).toContainText('−');
    const badge = await cost.boundingBox();
    const currentBox = await target.boundingBox();
    expect(badge.x + badge.width).toBeCloseTo(currentBox.x + currentBox.width, 0);
    expect(badge.y).toBeGreaterThanOrEqual(currentBox.y + currentBox.height);
    expect(Number(await cost.evaluate(el => getComputedStyle(el).zIndex))).toBeGreaterThan(Number(await page.getByTestId('backpack-drag-visual').evaluate(el => getComputedStyle(el).zIndex)));
    expect(badge.y + badge.height).toBeLessThan(viewport.height);
    await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), `shop-price-preview-${name}.png`, { preserveScroll: true, fullPage: false,
      description: `${name}: dragging an unowned shop Moss Pouch onto Backpack3,3 shows its art and a coin debit badge below the target cell right corner. Short phones use edge scrolling while holding the item.` });
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    await expect(page.getByTestId('backpack-drag-visual')).toHaveCount(0);
    await expect(page.getByTestId('backpack-purchase-cost')).toHaveCount(0);
    await expect.poll(async () => (await api(request, player.sessionKey, '/api/bootstrap')).activeGameRun.loadoutItems.find(row => row.artifactId === 'moss_pouch')?.x).toBe(3);
    await expect(target).toHaveClass(/artifact-grid-cell--bag(?!-)/);
    await expect(page.locator('.container-item[data-artifact-id="moss_pouch"]')).toHaveCount(0);
    const after = (await api(request, player.sessionKey, '/api/bootstrap')).activeGameRun;
    expect(after.player.coins).toBeLessThan(before.player.coins);
    expect(after.loadoutItems.find(row => row.artifactId === 'moss_pouch')).toMatchObject({ x: 3, y: 3, active: true });
    await page.reload({ waitUntil: 'networkidle' });
    await waitForPrepReady(page);
    expect((await api(request, player.sessionKey, '/api/bootstrap')).activeGameRun.loadoutItems.find(row => row.artifactId === 'moss_pouch')).toMatchObject({ x: 3, y: 3, active: true });
  });
}
