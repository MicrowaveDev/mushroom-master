import path from 'path';
import { test, expect } from '@playwright/test';
import {
  captureElementScreenshot,
  captureScreenshot,
  assertImagesLoaded,
  assertNoHorizontalOverflow
} from './screenshot-capture.js';
import { resetDevDb, createSession, api, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { PORTRAIT_VARIANTS } from '../../app/server/game-data.js';
import {
  expectedFusionLabArtifactGridCount,
  expectedFusionRecipeCount
} from './fusion-catalog-helpers.js';

const screenshotDir = path.join(repoRoot, '.agent/tasks/telegram-autobattler-v1/raw/screenshots');
const debugScreens = process.env.PLAYWRIGHT_SCREEN_DEBUG === '1';
const portraitVariantCount = Object.values(PORTRAIT_VARIANTS).reduce((sum, variants) => sum + variants.length, 0);

const saveShot = async (page, name) => {
  await captureScreenshot(page, screenshotDir, name);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
};

function debugLog(message, details = undefined) {
  if (!debugScreens) {
    return;
  }
  if (details === undefined) {
    console.log(`[screenshots] ${message}`);
    return;
  }
  console.log(`[screenshots] ${message}`, details);
}

async function installSession(page, sessionKey) {
  await page.addInitScript((key) => {
    localStorage.setItem('sessionKey', key);
    localStorage.setItem('mushroomPreferredLang', 'en');
  }, sessionKey);
}

async function setupHome(request, page, {
  telegramId,
  username
}) {
  await resetDevDb(request);
  const player = await createSession(request, {
    telegramId,
    username,
    name: username,
    lang: 'en'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await installSession(page, player.sessionKey);
  return player;
}

async function expectInsideViewport(locator, label) {
  const bounds = await locator.evaluate((element) => {
    element.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight
    };
  });
  expect(bounds.left, `${label} should not overflow left`).toBeGreaterThanOrEqual(0);
  expect(bounds.top, `${label} should not overflow top`).toBeGreaterThanOrEqual(0);
  expect(bounds.right, `${label} should not overflow right`).toBeLessThanOrEqual(bounds.viewportWidth);
  expect(bounds.bottom, `${label} should not overflow bottom`).toBeLessThanOrEqual(bounds.viewportHeight);
}

async function expectStackedWithoutOverlap(page, upperSelector, lowerSelector, label) {
  const bounds = await page.evaluate(({ upperSelector: first, lowerSelector: second }) => {
    const upper = document.querySelector(first)?.getBoundingClientRect();
    const lower = document.querySelector(second)?.getBoundingClientRect();
    if (!upper || !lower) return null;
    return { upperBottom: upper.bottom, lowerTop: lower.top };
  }, { upperSelector, lowerSelector });
  expect(bounds, `${label} elements should exist`).toBeTruthy();
  expect(bounds.lowerTop, `${label} lower block should sit after upper block`).toBeGreaterThanOrEqual(bounds.upperBottom - 1);
}

async function captureWalletSurface(page, name) {
  const panel = page.locator('dialog[open]');
  await expect(panel).toBeVisible();
  await panel.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
  await expectInsideViewport(panel, name);
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  await captureElementScreenshot(page, screenshotDir, 'dialog[open]', name);
}

test('[Req 4-Z, 14-F] wallet and pack state screenshots have stable layout', async ({ page, request, baseURL }) => {
  const player = await setupHome(request, page, {
    telegramId: 7201,
    username: 'wallet_pack_screens'
  });

  for (const [viewport, suffix] of [
    [MOBILE_VIEWPORT, 'mobile'],
    [DESKTOP_VIEWPORT, 'desktop']
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseURL}/home`);
    await page.getByTestId('field-wallet').click();
    await expect(page.locator('dialog select option')).toHaveCount(3);
    await expect(page.locator('.purse-bundles button')).toHaveCount(3);
    await expect(page.locator('.purse-links a[href="https://support.example/pay"]')).toBeVisible();
    await expect(page.locator('.purse-links a[href="https://terms.example/pay"]')).toBeVisible();
    await page.locator('dialog select').selectOption('nowpayments');
    await captureWalletSurface(page, `02e-home-wallet-bundles-${suffix}.png`);
    await page.locator('.purse-bundles button').first().click();
    await page.getByTestId('wallet-confirm').click();
    await expect(page.locator('.purse-result')).toHaveText(/method unavailable/i);
    await captureWalletSurface(page, `02e-home-wallet-shop-${suffix}.png`);
  }

  const bootstrap = await api(request, player.sessionKey, '/api/bootstrap');
  const paidPortraits = bootstrap.progression.thalla.portraits.filter((portrait) => portrait.id !== 'default');
  expect(paidPortraits.length).toBeGreaterThan(1);
  const [rollPortrait, ownedPortrait] = paidPortraits;
  await page.route('**/api/bootstrap', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.progression.thalla.portraits = json.data.progression.thalla.portraits.map((portrait) => {
      if (portrait.id === rollPortrait.id) {
        return {
          ...portrait,
          owned: false,
          unlocked: false,
          purchaseAvailable: false,
          rollAvailable: true,
          packId: 'active_pack',
          price: 10,
          cost: 10
        };
      }
      if (portrait.id === ownedPortrait.id) {
        return {
          ...portrait,
          owned: true,
          unlocked: true,
          purchaseAvailable: false,
          rollAvailable: false,
          packId: 'complete_pack'
        };
      }
      return portrait;
    });
    json.data.assetAcquisition.gachaEnabled = true;
    json.data.wallet.balances.soft_coin = 100;
    json.data.assetPacks = [
      {
        id: 'active_pack',
        name: { en: 'Active Odds Pack', ru: 'Активный пак' },
        status: 'active',
        rollPriceAmount: 10,
        rollPriceCurrencyCode: 'soft_coin',
        rollSize: 2,
        nextRollItemCount: 2,
        guarantees: {
          rules: [
            { id: 'one_rare_plus', minRarity: 'rare', count: 1 }
          ]
        },
        pity: {
          rules: [
            { id: 'epic_pity', minRarity: 'epic', threshold: 5, remaining: 3, active: false }
          ]
        },
        items: [
          { assetId: rollPortrait.assetId, rarity: 'rare', dropWeight: 30 },
          { assetId: ownedPortrait.assetId, rarity: 'common', dropWeight: 70 }
        ]
      },
      {
        id: 'complete_pack',
        name: { en: 'Complete Pack', ru: 'Полный пак' },
        status: 'active',
        rollPriceAmount: 10,
        rollPriceCurrencyCode: 'soft_coin',
        items: [
          { assetId: ownedPortrait.assetId, rarity: 'rare', dropWeight: 100 }
        ]
      },
      {
        id: 'capped_pack',
        name: { en: 'Capped Copy Pack', ru: 'Пак с лимитом копий' },
        status: 'active',
        rollPriceAmount: 10,
        rollPriceCurrencyCode: 'soft_coin',
        duplicatePolicy: { enabled: true, mode: 'allow_duplicates', maxCopiesPerAsset: 2 },
        duplicateCopies: 1,
        rollableCount: 0,
        complete: true,
        uniqueComplete: true,
        copyComplete: true,
        items: [
          { assetId: ownedPortrait.assetId, rarity: 'common', dropWeight: 100, ownedCopies: 2, copyLimit: 2, copyCapped: true }
        ]
      },
      {
        id: 'future_pack',
        name: { en: 'Future Pack', ru: 'Будущий пак' },
        status: 'active',
        startsAt: '2999-01-01T00:00:00.000Z',
        rollPriceAmount: 10,
        rollPriceCurrencyCode: 'soft_coin',
        items: [
          { assetId: rollPortrait.assetId, rarity: 'common', dropWeight: 100 }
        ]
      },
      {
        id: 'expired_pack',
        name: { en: 'Expired Pack', ru: 'Завершённый пак' },
        status: 'active',
        endsAt: '2000-01-01T00:00:00.000Z',
        rollPriceAmount: 10,
        rollPriceCurrencyCode: 'soft_coin',
        items: [
          { assetId: rollPortrait.assetId, rarity: 'rare', dropWeight: 100 }
        ]
      }
    ];
    await route.fulfill({
      status: response.status(),
      headers: {
        ...response.headers(),
        'content-type': 'application/json'
      },
      body: JSON.stringify(json)
    });
  });
  await page.route('**/api/assets/packs/active_pack/roll', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          roll: {
            id: 'roll-screenshot-1',
            packId: 'active_pack',
            resultAssetIds: [rollPortrait.assetId],
            selectedAssetId: rollPortrait.assetId,
            resultInstanceId: 'asset-screenshot-1'
          },
          rollResult: {
            rollId: 'roll-screenshot-1',
            packId: 'active_pack',
            packName: 'Active Odds Pack',
            assetId: rollPortrait.assetId,
            assetName: rollPortrait.name,
            assetPath: rollPortrait.path,
            rarity: 'rare',
            resultInstanceId: 'asset-screenshot-1',
            count: 2,
            items: [
              {
                assetId: rollPortrait.assetId,
                assetName: rollPortrait.name,
                assetPath: rollPortrait.path,
                rarity: 'rare',
                resultInstanceId: 'asset-screenshot-1'
              },
              {
                assetId: ownedPortrait.assetId,
                assetName: ownedPortrait.name,
                assetPath: ownedPortrait.path,
                rarity: 'common',
                resultInstanceId: 'asset-screenshot-2'
              }
            ]
          },
          alreadyProcessed: false
        }
      })
    });
  });

  for (const [viewport, suffix] of [
    [MOBILE_VIEWPORT, 'mobile'],
    [DESKTOP_VIEWPORT, 'desktop']
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseURL}/home`);
    await page.getByTestId('field-wallet').click();
    await page.getByTestId('wallet-skins').click();
    const rollableSwatch = page.locator(`[data-skin="${rollPortrait.id}"]`);
    await expect(rollableSwatch).toBeVisible();
    await expect(page.locator('.purse-pack', { hasText: 'Active Odds Pack' })).toContainText(/Odds:.*Common 70%.*Rare 30%/);
    await expect(page.locator('.purse-pack', { hasText: 'Active Odds Pack' })).toContainText('Guarantee: 1 Rare+');
    await expect(page.locator('.purse-pack', { hasText: 'Active Odds Pack' })).toContainText('Epic+ pity in 3 opens');
    await expect(page.locator('.purse-pack', { hasText: 'Complete Pack' })).toContainText('All skins owned.');
    await expect(page.locator('.purse-pack', { hasText: 'Capped Copy Pack' })).toContainText('Copy limit reached for 1 skins.');
    await expect(page.locator('.purse-pack', { hasText: 'Capped Copy Pack' })).toContainText('Duplicates: 1');
    await expect(page.locator('.purse-pack', { hasText: 'Future Pack' })).toContainText('Pack opens later.');
    await expect(page.locator('.purse-pack', { hasText: 'Expired Pack' })).toContainText('Pack ended.');
    const rollResponsePromise = page.waitForResponse((response) =>
      response.url().includes('/api/assets/packs/active_pack/roll')
    );
    await expectStackedWithoutOverlap(page, '.skin-grid', '.purse-pack', 'Packs follow the skin grid');
    const roll = page.locator('[data-pack-id=active_pack] [data-pack-action=roll]');
    await roll.scrollIntoViewIfNeeded();
    await captureWalletSurface(page, `02f-home-pack-offers-${suffix}.png`);
    await roll.click();
    await page.getByTestId('wallet-confirm').click();
    await rollResponsePromise;
    await expect(page.locator('.purse-result')).toContainText(/2 skins unlocked|Открыто образов: 2/);
    await captureWalletSurface(page, `02f-home-pack-states-${suffix}.png`);
  }
});

test('[Req 2-A, 4-D, 13-A] capture key v1 screens (dual viewport)', async ({ page, request, baseURL }) => {
  debugLog('starting screenshot capture run', { baseURL });
  await page.setViewportSize(MOBILE_VIEWPORT);
  debugLog('resetting dev db');
  await resetDevDb(request);
  debugLog('creating dev sessions');
  const player = await createSession(request, { telegramId: 701, username: 'screen_a', name: 'Screen A' });
  const opponent = await createSession(request, { telegramId: 702, username: 'screen_b', name: 'Screen B' });

  const playerBoot = await api(request, player.sessionKey, '/api/bootstrap');
  const opponentBoot = await api(request, opponent.sessionKey, '/api/bootstrap');

  debugLog('seeding player and opponent state');
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await api(request, opponent.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'kirt' });
  await api(request, player.sessionKey, '/api/friends/add-by-code', 'POST', {
    friendCode: opponentBoot.player.friendCode
  });
  await api(request, opponent.sessionKey, '/api/friends/add-by-code', 'POST', {
    friendCode: playerBoot.player.friendCode
  });

  // Create a real battle in history by playing one round of a solo game run.
  // Legacy POST /api/battles + /api/artifact-loadout pre-seed were deleted
  // 2026-04-13; the only path to a battle now is through a game run.
  const ghostRun = await api(request, player.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
  const ghostRound = await api(request, player.sessionKey, `/api/game-run/${ghostRun.id}/ready`, 'POST', {});
  const ghostBattle = { id: ghostRound.lastRound?.battleId };
  await api(request, player.sessionKey, `/api/game-run/${ghostRun.id}/abandon`, 'POST', {});

  // Create a pending friend (run) challenge so the friends screen has
  // something to show. Don't accept it — we want the pending state.
  const challenge = await api(request, player.sessionKey, '/api/friends/challenges', 'POST', {
    friendPlayerId: opponent.player.id
  });

  await page.goto(baseURL);
  debugLog('capturing auth gate');
  await saveShot(page, '01-auth-gate.png');
  await assertImagesLoaded(page);
  await expect(page.locator('.entry .auth-portrait')).toHaveCount(1);
  await expect(page.locator('.auth-portrait[data-character-id="mushrooms"]')).toBeVisible();
  await expect(page.locator('.auth-title')).toBeVisible();
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await expect(page.getByRole('button', { name: /Telegram/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /играть в браузере|play in browser/i })).toBeVisible();
  await expect(page.locator('.auth-browser-note')).toBeVisible();
  await expect(page.getByRole('button', { name: /локальная сессия|local session/i })).toBeVisible();
  await expect(page.locator('.auth-lang-row')).toBeVisible();
  await saveShot(page, '01-auth-gate-desktop.png');

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.setViewportSize(MOBILE_VIEWPORT);
  await page.goto(`${baseURL}/home`);
  debugLog('capturing home');
  await expect(page.getByTestId('field-action')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('field-action')).toBeEnabled();
  await expect(page.getByTestId('field-wallet')).toBeVisible();
  await saveShot(page, '02-home.png');
  await page.getByTestId('field-squad').click();
  await expect(page.locator('.squad-row button')).toHaveCount(6);
  await expect(page.locator('.squad-summary')).toBeVisible();
  await saveShot(page, '02-home-stats-popover.png');

  await page.goto(`${baseURL}/profile`);
  await page.waitForSelector('.profile-screen');
  await expect(page.locator('.achievement-journal')).toBeVisible();

  await page.goto(`${baseURL}/recipes`);
  await page.waitForSelector('.recipes-screen');
  await expect(page.locator('[data-testid="recipe-card"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="artifact-catalog-browser"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await assertImagesLoaded(page);
  await saveShot(page, '02c-recipes.png');
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(`${baseURL}/recipes`);
  await page.waitForSelector('.recipes-screen');
  await expect(page.locator('[data-testid="recipe-card"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="artifact-catalog-browser"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await assertImagesLoaded(page);
  await saveShot(page, '02c-recipes-desktop.png');

  await page.goto(`${baseURL}/fusion-lab`);
  await page.waitForSelector('[data-testid="fusion-lab-screen"]');
  await expect(page.locator('[data-testid="fusion-lab-recipe-card"]')).toHaveCount(expectedFusionRecipeCount);
  await expect(page.locator('.fusion-lab-list .artifact-grid-board--catalog')).toHaveCount(expectedFusionLabArtifactGridCount);
  await assertImagesLoaded(page);
  await saveShot(page, '02d-fusion-lab-desktop.png');
  await page.setViewportSize(MOBILE_VIEWPORT);

  await page.goto(`${baseURL}/fusion-lab`);
  await page.waitForSelector('[data-testid="fusion-lab-screen"]');
  await expect(page.locator('[data-testid="fusion-lab-recipe-card"]')).toHaveCount(expectedFusionRecipeCount);
  await assertImagesLoaded(page);
  await saveShot(page, '02d-fusion-lab.png');
  await page.getByTestId('fusion-lab-replay').click();
  await expect(page.locator('.fusion-reveal')).toBeVisible({ timeout: 1500 });
  await page.waitForTimeout(1350);
  await saveShot(page, '02d-fusion-lab-reveal.png');

  await page.goto(`${baseURL}/home`);
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-friends').click();
  await expect(page.locator('.friends-code-pill')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-wallet')).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await saveShot(page, '02-home-desktop.png');

  for (const [viewport, suffix] of [[DESKTOP_VIEWPORT, '-desktop'], [MOBILE_VIEWPORT, '']]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseURL}/home`);
    await page.getByTestId('field-wallet').click();
    await page.getByTestId('wallet-skins').click();
    await expect(page.locator('.skin-tile .skin-cost').first()).toBeVisible();
    await expect(page.locator('.skin-tile[aria-current=true]')).toHaveCount(1);
    await saveShot(page, `02b-home-skin-picker${suffix}.png`);
    await page.goto(`${baseURL}/characters`);
    await expect(page.locator('.squad-row button')).toHaveCount(6);
    await expect(page.getByTestId('squad-confirm')).toBeVisible();
    await saveShot(page, `03-characters${suffix}.png`);
  }

  await page.goto(`${baseURL}/bubble-review`);
  await page.waitForSelector('.bubble-review-stage');
  await expect(page.locator('.bubble-review-stage')).toHaveCount(portraitVariantCount);
  await expect(page.locator('.fighter-speech-bubble')).toHaveCount(portraitVariantCount);
  const bubbleLayoutFailures = await page.locator('.bubble-review-stage').evaluateAll((stages) => stages.map((stage) => {
    const wrap = stage.querySelector('.fighter:first-child .fighter-portrait-wrap');
    const bubble = stage.querySelector('.fighter:first-child .fighter-speech-bubble');
    const portrait = stage.querySelector('.fighter:first-child .fighter-portrait');
    const name = stage.querySelector('.fighter:first-child .fighter-name-overlay');
    const label = stage.querySelector('.fighter:first-child .fighter-name')?.textContent?.trim() || 'unknown';
    if (!wrap || !bubble || !portrait || !name) return `${label}: missing review elements`;
    const wrapRect = wrap.getBoundingClientRect();
    const bubbleRect = bubble.getBoundingClientRect();
    const portraitRect = portrait.getBoundingClientRect();
    const nameRect = name.getBoundingClientRect();
    const style = window.getComputedStyle(wrap);
    const faceTop = Number(style.getPropertyValue('--portrait-face-top')) || 18;
    const faceBottom = Number(style.getPropertyValue('--portrait-face-bottom')) || 38;
    const faceTopLine = portraitRect.top + portraitRect.height * (faceTop / 100);
    const faceBottomLine = portraitRect.top + portraitRect.height * (faceBottom / 100);
    const tailEdge = style.getPropertyValue('--bubble-tail-edge').trim() || 'top';
    const tailTipTop = tailEdge === 'bottom' ? bubbleRect.bottom + 10 : bubbleRect.top - 10;
    const bubbleAboveFace = tailEdge === 'bottom'
      ? tailTipTop <= faceTopLine - 4
      : bubbleRect.bottom <= faceTopLine;
    const bubbleBelowFace = tailEdge === 'bottom'
      ? bubbleRect.top >= faceBottomLine + 4
      : tailTipTop >= faceBottomLine + 4;
    const checks = [
      [Math.abs(portraitRect.width - portraitRect.height) <= 2, 'portrait is not square'],
      [bubbleAboveFace || bubbleBelowFace, `bubble or tail crowds face band (${Math.round(tailTipTop - portraitRect.top)}-${Math.round(bubbleRect.bottom - portraitRect.top)}px vs ${Math.round(faceTopLine - portraitRect.top)}-${Math.round(faceBottomLine - portraitRect.top)}px)`],
      [bubbleRect.top >= portraitRect.top + 6, 'bubble is above portrait image'],
      [bubbleRect.bottom <= portraitRect.bottom - 36, 'bubble is outside or too low in portrait image'],
      [bubbleRect.left >= wrapRect.left - 1, 'bubble overflows left'],
      [bubbleRect.right <= wrapRect.right + 1, 'bubble overflows right'],
      [bubbleRect.bottom < nameRect.top, 'bubble overlaps name overlay']
    ];
    const failed = checks.filter(([ok]) => !ok).map(([, message]) => message);
    return failed.length ? `${label}: ${failed.join('; ')}` : null;
  }).filter(Boolean));
  expect(bubbleLayoutFailures).toEqual([]);
  await saveShot(page, '04-bubble-review.png');
  await page.addStyleTag({ content: '.app-header { display: none !important; }' });
  for (const mushroomId of Object.keys(PORTRAIT_VARIANTS)) {
    await captureElementScreenshot(
      page,
      screenshotDir,
      `.bubble-review-character[data-mushroom-id="${mushroomId}"]`,
      `04-bubble-review-${mushroomId}.png`
    );
  }

  // Legacy artifact and battle-prep screenshots removed: ArtifactsScreen
  // and BattlePrepScreen were deleted with the rest of the legacy
  // single-battle flow on 2026-04-13. The current prep flow is captured
  // by solo-run.spec.js (`solo-02-prep-round1`).

  // Freeze the first attack with an item before inspecting the action overlays.
  const start = Date.now();
  await page.clock.install({ time: new Date(start - 60000) });
  await page.clock.pauseAt(new Date(start));
  const battleRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/battles/' + ghostBattle.id) battleRequests.push(request.method());
  });
  await page.goto(`${baseURL}/replay/${ghostBattle.id}`);
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-art', 'sheets');
  await expect(page.locator('.arena .fighter-hp')).toHaveCount(2);
  await expect(page.locator('.arena-sprite')).toHaveCount(2);
  const attack = page.locator('.arena-stage[data-target]:has(.arena-bonuses img):has(.arena-loss)');
  for (let i = 0; i < 200 && !(await attack.count()); i++) await page.clock.runFor(40);
  await expect(attack).toBeVisible();
  await page.locator('.arena-play').click();
  await expect(page.locator('.arena-stage')).toHaveAttribute('data-paused', 'true');
  await page.clock.resume();
  await expect(page.locator('.arena-bonuses img').first()).toBeVisible();
  await expect(page.locator('.arena-loss').first()).toBeVisible();
  const overlap = await page.locator('.arena-stage').evaluate(stage => {
    const overlays = [...stage.querySelectorAll('.arena-tags, .arena-quote, .arena-loss, .arena-bonuses')];
    const protectedElements = stage.querySelectorAll('.arena-face, .fighter-hp, .arena-play');
    return overlays.some(node => {
      const a = node.getBoundingClientRect();
      return Array.from(protectedElements).some(el => {
        const b = el.getBoundingClientRect();
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      });
    });
  });
  expect(overlap).toBe(false);
  const stage = page.locator('.arena-stage');
  const index = await stage.getAttribute('data-replay-index');
  const expectPausedAttack = async () => {
    await expect(stage).toHaveAttribute('data-replay-index', index);
    await expect(stage).toHaveAttribute('data-paused', 'true');
    expect(battleRequests).toEqual(['GET']);
  };
  await page.locator('.arena-bags-toggle').click();
  for (const side of ['left', 'right']) {
    await page.locator('.bag-switch button').nth(side === 'left' ? 0 : 1).click();
    await expect(page.locator(`.bag-view[data-side="${side}"] .artifact-grid-cell--base-inv`)).toHaveCount(9);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectPausedAttack();
  await page.locator('.arena-log-toggle').click();
  await expect(page.locator('.arena-history .arena-row[data-event=action]').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectPausedAttack();
  await page.goForward();
  await expectPausedAttack();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectPausedAttack();
  debugLog('capturing replay');
  await assertImagesLoaded(page);
  await saveShot(page, '06-replay.png');
  await page.locator('.arena-play').click();

  // [Req 13-D] standalone replay (outside run) shows "Домой" button, not "Продолжить"
  await expect(page.getByRole('button', { name: /Home|Домой/i })).toBeVisible({ timeout: 40000 });
  debugLog('capturing replay complete state');
  await saveShot(page, '07-replay-complete.png');

  await page.goto(`${baseURL}/history`);
  // History screen lists game runs (one row per run, per Req 1-A) using
  // .run-card; clicking a card opens the run summary which links to per-round
  // battle replays (Req 13-B drill-down).
  await page.waitForSelector('.run-card');
  debugLog('capturing history');
  await saveShot(page, '08-history.png');

  await page.goto(`${baseURL}/friends/${challenge.id}`);
  await page.waitForSelector('text=/Challenge|Вызов/i');
  debugLog('capturing friends');
  await saveShot(page, '09-friends.png');

  await page.goto(`${baseURL}/leaderboard`);
  await page.waitForSelector('.leaderboard-row');
  debugLog('capturing leaderboard');
  await saveShot(page, '10-leaderboard.png');

  await page.goto(`${baseURL}/wiki`);
  await page.waitForSelector('.log-entry');
  debugLog('capturing wiki home');
  await saveShot(page, '11-wiki-home.png');
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(`${baseURL}/wiki`);
  await page.waitForSelector('.log-entry');
  await saveShot(page, '11-wiki-home-desktop.png');
  await page.setViewportSize(MOBILE_VIEWPORT);
  await page.goto(`${baseURL}/wiki`);
  await page.waitForSelector('.log-entry');

  await page.locator('.log-entry').first().click();
  await page.waitForSelector('h2');
  debugLog('capturing wiki detail');
  await saveShot(page, '12-wiki-detail.png');

  await page.goto(`${baseURL}/profile`);
  await page.waitForSelector('.profile-screen');
  await expect(page.locator('.profile-screen h2')).toBeVisible();
  debugLog('capturing profile');
  await saveShot(page, '13-profile.png');
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(`${baseURL}/profile`);
  await page.waitForSelector('.profile-screen');
  await saveShot(page, '13-profile-desktop.png');
  await page.setViewportSize(MOBILE_VIEWPORT);

  await page.goto(`${baseURL}/settings`);
  await page.waitForSelector('.setting-row');
  debugLog('capturing settings');
  await saveShot(page, '14-settings.png');

});
