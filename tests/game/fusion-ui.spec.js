import { test, expect } from '@playwright/test';
import path from 'path';
import { repoRoot } from '../../app/shared/repo-root.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';
import { api, createSession, resetDevDb, waitForPrepReady, MOBILE_VIEWPORT, DESKTOP_VIEWPORT } from './e2e-helpers.js';
import {
  expectedFusionLabArtifactGridCount,
  expectedFusionPlayAllTimeoutMs,
  expectedFusionRecipeCount
} from './fusion-catalog-helpers.js';

test('[fusion] prep highlights ingredients and next shop entry reveals fused result', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(MOBILE_VIEWPORT);

  const player = await createSession(request, {
    telegramId: 9401,
    username: 'fusion_ui',
    name: 'Fusion UI'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = await api(request, player.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });

  await api(request, player.sessionKey, `/api/dev/game-run/${run.id}/force-shop`, 'POST', {
    artifactIds: ['sporeblade', 'mirrorloop_knot']
  });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/prep`, { waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  await expect(page.locator('.shop-item--fusion-candidate')).toHaveCount(2);
  await expect(page.locator('.shop-item--fusion-candidate[data-artifact-id="sporeblade"]')).toBeVisible();
  await expect(page.locator('.shop-item--fusion-candidate[data-artifact-id="mirrorloop_knot"]')).toBeVisible();
  const bottomRecipes = page.locator('.recipe-trigger.fusion-available');
  await expect(bottomRecipes).toBeVisible();
  await bottomRecipes.click();
  await expect(page.locator('.field-book')).toBeVisible();
  await page.getByTestId('book-recipes').click();
  await page.getByRole('combobox').selectOption('fusion');
  await expect(page.getByTestId('book-portal_cut_sickle')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.field-book')).toHaveCount(0);
  await expect(bottomRecipes).toBeFocused();

  const boughtBlade = await api(request, player.sessionKey, `/api/game-run/${run.id}/buy`, 'POST', {
    artifactId: 'sporeblade'
  });
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await expect(page.locator('.container-item[data-artifact-id="sporeblade"]')).toBeVisible();
  await expect(page.locator('.container-item--fusion-pending, .container-item--fusion-candidate')).toHaveCount(0);
  await expect(page.locator('.shop-item--fusion-candidate')).toHaveCount(0);

  await api(request, player.sessionKey, '/api/artifact-loadout', 'PUT', {
    items: [
      { id: boughtBlade.id, artifactId: 'sporeblade', x: 2, y: 0, width: 1, height: 1 }
    ]
  });
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);
  await expect(page.locator('.artifact-piece-wrap[data-artifact-id="sporeblade"]')).toBeVisible();
  await expect(page.locator('.shop-item--fusion-candidate[data-artifact-id="mirrorloop_knot"]')).toBeVisible();

  const boughtKnot = await api(request, player.sessionKey, `/api/game-run/${run.id}/buy`, 'POST', {
    artifactId: 'mirrorloop_knot'
  });
  await api(request, player.sessionKey, '/api/artifact-loadout', 'PUT', {
    items: [
      { id: boughtBlade.id, artifactId: 'sporeblade', x: 2, y: 0, width: 1, height: 1 },
      { id: boughtKnot.id, artifactId: 'mirrorloop_knot', x: 2, y: 1, width: 1, height: 1 }
    ]
  });
  await page.reload({ waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  await expect(page.locator('.container-item--fusion-pending')).toHaveCount(0);
  await expect(page.locator('.artifact-piece-wrap--fusion-pending[data-artifact-id="sporeblade"]')).toBeVisible();
  await expect(page.locator('.artifact-piece-wrap--fusion-pending[data-artifact-id="mirrorloop_knot"]')).toBeVisible();
  await expect(page.locator('.recipe-trigger.fusion-available')).toBeVisible();

  await page.locator('.prep-ready-btn').click();
  const replayContinue = page.locator('.replay-result-button-full');
  await expect(replayContinue).toBeVisible({ timeout: 30000 });
  await replayContinue.click();

  await waitForPrepReady(page);
  await expect(page.locator('.fusion-reveal')).toBeVisible({ timeout: 5000 });
  const revealBlocksShop = await page.evaluate(() => {
    const top = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    return !!top?.closest?.('.fusion-reveal');
  });
  expect(revealBlocksShop).toBe(true);
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="sporeblade"]')).toHaveCount(0);
  await expect(page.locator('.artifact-container-zone .container-item[data-artifact-id="mirrorloop_knot"]')).toHaveCount(0);
});

test('[Req 11-F] field library and recipes links list fusion artifacts', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(MOBILE_VIEWPORT);

  const player = await createSession(request, {
    telegramId: 9402,
    username: 'fusion_recipes',
    name: 'Fusion Recipes'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'lomie' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/home`, { waitUntil: 'networkidle' });

  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-wiki').click();
  await page.getByTestId('book-recipes').click();
  await page.getByRole('combobox').selectOption('fusion');
  await expect(page.getByTestId('book-portal_cut_sickle')).toBeVisible();
  await page.goto('/recipes');
  await expect(page.locator('.recipes-screen')).toBeVisible();
  await expect(page.locator('[data-testid="recipe-card"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="artifact-catalog-browser"]')).toBeVisible();
  await expect(page.locator('[data-testid="artifact-catalog-group"]')).toHaveCount(7);
  await expect(page.locator('[data-testid="artifact-catalog-browser"]')).not.toContainText(/description coming later|описание появится позже/i);
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="riftfang_comet"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="biostasis_crown_seed"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="reliquary_ash_crown"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="portal_vinegar_lens"]')).toBeVisible();
  await expect(page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="golden_thorn_aegis"]')).toBeVisible();

  const selectedDetail = page.locator('[data-testid="artifact-catalog-detail"]');
  await expect(selectedDetail).toHaveCount(0);
  await page.locator('[data-artifact-group="fusion"] .artifact-piece[data-artifact-id="portal_cut_sickle"]').click();
  await expect(page.locator('[data-testid="artifact-catalog-detail"][data-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await expect(page.locator('[data-testid="artifact-catalog-detail"]')).not.toContainText(/description coming later|описание появится позже/i);
  await expect(page.locator('[data-testid="artifact-catalog-selected-recipe"][data-selected-result-artifact-id="portal_cut_sickle"]')).toBeVisible();
  await expect(page.locator('[data-testid="artifact-catalog-detail"] .artifact-stat-summary .artifact-role-glyph--damage')).toBeVisible();
  await expect(page.locator('[data-testid="artifact-catalog-detail"] .artifact-inventory-stat-chip')).toHaveCount(3);
  await expect(page.locator('[data-testid="artifact-catalog-detail"] .artifact-inventory-stat-chip--positive')).toHaveCount(2);
  await expect(page.locator('[data-testid="artifact-catalog-detail"] .artifact-inventory-stat-chip--negative')).toHaveCount(1);
  await expect(page.locator('[data-testid="artifact-catalog-detail"] .artifact-inventory-stat-chip--zero')).toHaveCount(0);
});

test('[fusion] local animation lab demonstrates every recipe with the production reveal', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(DESKTOP_VIEWPORT);

  const player = await createSession(request, {
    telegramId: 9410,
    username: 'fusion_animation_lab',
    name: 'Fusion Animation Lab'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/fusion-lab`, { waitUntil: 'networkidle' });

  await expect(page.getByTestId('fusion-lab-screen')).toBeVisible();
  await expect(page.getByTestId('fusion-lab-recipe-card')).toHaveCount(expectedFusionRecipeCount);
  await expect(page.locator('.fusion-lab-list .artifact-grid-board--catalog')).toHaveCount(expectedFusionLabArtifactGridCount);
  await expect(page.locator('.fusion-lab-stage-card[data-result-artifact-id="portal_cut_sickle"]')).toBeVisible();

  await page.getByTestId('fusion-lab-play-all').click();
  await expect(page.locator('.fusion-reveal')).toBeVisible({ timeout: 1500 });
  await expect(page.locator('.fusion-lab-card--active[data-result-artifact-id="ramaria_throne_snare"]')).toBeVisible({
    timeout: expectedFusionPlayAllTimeoutMs()
  });
  await expect(page.locator('.fusion-reveal')).toHaveCount(0, { timeout: 4000 });

  await page.locator('.fusion-lab-card[data-result-artifact-id="riftfang_comet"]').click();
  await expect(page.locator('.fusion-reveal')).toBeVisible({ timeout: 1500 });
  await expect(page.locator('.fusion-lab-stage-card[data-result-artifact-id="riftfang_comet"]')).toBeVisible();
  const revealResultAspect = await page.locator('.fusion-reveal-result .artifact-figure-grid').evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return rect.width / rect.height;
  });
  expect(revealResultAspect).toBeGreaterThan(1.7);
});

test('[Req 11-F] workshop recipes remain available after battle without obscuring rewards', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(DESKTOP_VIEWPORT);

  const player = await createSession(request, {
    telegramId: 9403,
    username: 'fusion_recipes_runtime',
    name: 'Fusion Recipes Runtime'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'morra' });
  await api(request, player.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });

  await page.addInitScript((sessionKey) => localStorage.setItem('sessionKey', sessionKey), player.sessionKey);
  await page.goto(`${baseURL}/prep`, { waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  await page.getByTestId('prep-book').click();
  await page.getByTestId('book-recipes').click();
  await page.getByRole('combobox').selectOption('fusion');
  const list = page.locator('.book-list:visible');
  await expect(list.getByRole('button')).toHaveCount(expectedFusionRecipeCount);
  const recipe = page.getByTestId('book-portal_cut_sickle');
  await expect(recipe.locator('img').first()).toHaveAttribute('src', /portal_cut_sickle\.png$/);
  await expect(recipe.locator('.book-mini')).toHaveCount(2);
  await recipe.click();
  const detail = page.getByTestId('book-artifact').filter({ visible: true });
  await expect(detail.locator('.book-hero img')).toHaveAttribute('src', /portal_cut_sickle\.png$/);
  await expect(detail.getByTestId('book-ingredients').getByRole('button')).toHaveCount(2);
  const stats = detail.locator('.book-stat strong');
  await expect(stats).toHaveCount(3);
  const values = await stats.allTextContents();
  expect(values.filter(text => text.includes('+'))).toHaveLength(2);
  expect(values.filter(text => /[−-]/.test(text))).toHaveLength(1);
  for (const [name, viewport] of [['desktop', DESKTOP_VIEWPORT], ['mobile', MOBILE_VIEWPORT]]) {
    await page.setViewportSize(viewport);
    await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/backpack-ux/raw'), `recipes-${name}.png`, {
      description: 'Workshop library with ingredients and signed recipe stats.'
    });
    await assertImagesLoaded(page);
    await assertNoHorizontalOverflow(page);
  }
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.getByTestId('book-collapse').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);

  await page.locator('.prep-ready-btn').click();
  const replayContinue = page.locator('.replay-result-button-full');
  await expect(replayContinue).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('prep-book')).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await replayContinue.click();
  await waitForPrepReady(page);
  await page.getByTestId('prep-book').click();
  await expect(page.locator('.field-book')).toBeVisible();
  await page.getByTestId('book-recipes').click();
  await page.getByRole('combobox').selectOption('fusion');
  await expect(list.getByRole('button')).toHaveCount(expectedFusionRecipeCount);
});

test('[Req 11-F] mobile library tabs stay docked while recipes scroll', async ({ page, request, baseURL }) => {
  await resetDevDb(request);
  await page.setViewportSize(MOBILE_VIEWPORT);

  const player = await createSession(request, {
    telegramId: 9404,
    username: 'fusion_recipes_mobile_dock',
    name: 'Fusion Recipes Mobile Dock'
  });
  await api(request, player.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'morra' });
  await api(request, player.sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });

  await page.addInitScript((sessionKey) => {
    localStorage.setItem('sessionKey', sessionKey);
    localStorage.setItem('mobileHomeActionsMode', 'auto');
  }, player.sessionKey);
  await page.goto(`${baseURL}/prep`, { waitUntil: 'networkidle' });
  await waitForPrepReady(page);

  await page.getByTestId('prep-book').click();
  await page.getByTestId('book-recipes').click();
  await page.getByRole('combobox').selectOption('fusion');
  const list = page.locator('.book-list:visible');
  await expect(list.getByRole('button')).toHaveCount(expectedFusionRecipeCount);
  const dock = page.locator('.book-index nav');
  const before = await dock.boundingBox();
  const scrolled = await list.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  await expect(dock).toBeInViewport({ ratio: 1 });
  expect(Math.abs((await dock.boundingBox()).y - before.y)).toBeLessThanOrEqual(1);
  await page.getByTestId('book-wiki').click();
  await expect(page.getByTestId('book-thalla')).toBeVisible();
});
