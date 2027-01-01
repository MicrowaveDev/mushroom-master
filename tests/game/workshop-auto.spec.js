import { mushrooms } from '../../app/server/game-data.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true });
const wrap = 'mycelium_wrap';
const shot = async (page, name, description) => {
  await assertNoHorizontalOverflow(page);
  if (process.env.WORKSHOP_OUTPUT) await captureScreenshot(page, process.env.WORKSHOP_OUTPUT,
    name + '.png', { fullPage: false, preserveScroll: true, description });
};

async function purchase(page, request, width, height, { full = false, extraStock = false } = {}) {
  await resetDevDb(request);
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  const { sessionKey } = await createSession(request, { telegramId: 51039 });
  const call = (path, method, data) => api(request, sessionKey, path, method, data);
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  const buy = '/api/game-run/' + run.id + '/buy';
  const force = artifactIds => call('/api/dev/game-run/' + run.id + '/force-shop', 'POST', { artifactIds });
  const current = async () => (await call('/api/bootstrap')).activeGameRun.loadoutItems;
  // Two starters on row zero and two horizontal wraps leave only column two.
  for (const y of [1, 2]) {
    await force([wrap]);
    await call(buy, 'POST', { artifactId: wrap, placement: { x: 0, y, rotated: 0 } });
  }
  if (full) {
    await force(['spore_needle']);
    await call(buy, 'POST', { artifactId: 'spore_needle', placement: { x: 2, y: 1, rotated: 0 } });
  }
  if (extraStock) {
    await force([wrap]);
    await call(buy, 'POST', { artifactId: wrap });
  }
  await force([wrap, 'spore_needle']);
  const before = await current();
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  const saves = [], purchases = [];
  page.on('request', req => {
    if (req.url().endsWith('/api/artifact-loadout') && req.method() === 'PUT') saves.push(req.postDataJSON().items);
    if (req.url().endsWith(buy)) purchases.push(req.postDataJSON());
  });
  await page.goto('/prep');
  await waitForPrepReady(page);
  const offer = page.locator('[data-backpack-shop-id=mycelium_wrap]');
  if (width > 860) await offer.click();
  else await offer.tap();
  const auto = page.getByTestId('workshop-auto');
  await expect(auto).toBeFocused();
  const stock = page.locator('.container-item[aria-pressed=true]');
  const id = await stock.getAttribute('data-backpack-row-id');
  const cell = (x, y) => page.locator('.artifact-inventory-grid [data-cell-x="' + x + '"][data-cell-y="' + y + '"]');
  const mine = row => String(row.id) === id;
  const verify = async (writes = 1) => {
    await expect(auto).toHaveCount(0);
    await page.reload();
    await waitForPrepReady(page);
    await expect(page.locator('.artifact-inventory-grid [data-backpack-row-id="' + id + '"]').first()).toBeVisible();
    const rows = await current();
    expect(purchases).toHaveLength(1);
    expect(saves).toHaveLength(writes);
    const placed = { artifactId: wrap, x: 2, y: 0, width: 1, height: 2, rotated: 1 };
    expect(saves.at(-1).filter(mine)).toMatchObject([placed]);
    expect(rows.filter(mine)).toMatchObject([placed]);
    expect(rows.filter(row => !mine(row))).toEqual(before);
    console.log(width, id, purchases.length, saves.length, JSON.stringify(rows.filter(mine)));
  };
  return { run, auto, cell, id, saves, stock, verify, current, mine, call, purchases };
}

for (const [width, height] of [[320, 568], [375, 667], [1280, 800]]) {
  test('[Req 2-A/I/K] rejected tap then footer Auto rotates one owned row at ' + width, async ({ page, request }) => {
    const { auto, cell, saves, verify } = await purchase(page, request, width, height);
    await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
    await expect(page.locator('.artifact-inventory-grid .artifact-grid-cell--preview-valid')).toHaveCount(2);
    for (const y of [0, 1]) await expect(cell(2, y)).toHaveClass(/preview-valid/);
    await shot(page, 'suggest-' + width,
      'The horizontal stock item has a two-cell vertical suggestion in the third column and Auto is available.');
    const activate = element => width > 860 ? element.click() : element.tap();
    await activate(cell(5, 5));
    await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
    expect(saves).toHaveLength(0);
    await expect(auto).toBeInViewport({ ratio: 1 });
    await expect(auto).toBeEnabled();
    expect(await auto.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return rect.width >= 44 && rect.height >= 44 &&
        button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await shot(page, 'retry-' + width,
      'After an invalid cell tap, the rejection menu and the footer Auto action are both visible.');
    await activate(auto);
    await verify();
    await shot(page, 'placed-' + width,
      'After reload the item is vertical in the third column and the placement footer has closed.');
  });
}

for (const [width, height] of [[320, 568], [375, 667], [1280, 800]]) {
  test('[Req 2-I/K] switch Stock copies and use footer Auto at ' + width, async ({ page, request }) => {
    const { auto, stock, id, saves, verify } = await purchase(page, request, width, height, { extraStock: true });
    const activate = element => width > 860 ? element.click() : element.tap();
    const centerExposed = element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    };
    const other = page.locator('.container-item:not([aria-pressed=true])');
    const first = await other.getAttribute('data-backpack-row-id');
    expect(first).toBeTruthy();
    expect(first).not.toBe(id);
    const select = async rowId => {
      await activate(page.locator('.container-item[data-backpack-row-id="' + rowId + '"]'));
      await expect(stock).toHaveAttribute('data-backpack-row-id', rowId);
      await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
      await expect(auto).toBeInViewport({ ratio: 1 });
      await expect(auto).toBeEnabled();
      expect(await other.evaluate(centerExposed)).toBe(true);
    };
    await select(first);
    await activate(page.getByTestId('workshop-return'));
    await expect(auto).toHaveCount(0);
    await select(first);
    const offer = page.locator('[data-backpack-shop-id=spore_needle]');
    expect(await offer.evaluate(centerExposed)).toBe(true);
    await select(id);
    await select(first);
    await select(id);
    const menu = await page.getByTestId('backpack-context-menu').boundingBox();
    expect(menu.x + menu.width).toBeLessThanOrEqual((await stock.boundingBox()).x);
    await expect(page.locator('.artifact-inventory-grid .cell')).toHaveCount(36);
    await expect(page.getByTestId('prep-ready')).toBeInViewport();
    for (const action of ['move', 'rotate', 'auto-place', 'sell']) {
      await expect(page.getByTestId('backpack-' + action)).toBeEnabled();
    }
    expect(saves).toHaveLength(0);
    await shot(page, 'switch-' + width, 'Second Stock copy selected with context actions, shop and footer Auto.');
    await activate(auto);
    await verify();
    await expect(page.locator('.container-item[data-backpack-row-id="' + first + '"]')).toBeVisible();
    await shot(page, 'switch-reload-' + width, 'After reload the first copy remains in Stock and the second is vertical.');
  });
}

test('[Req 2-A/I] inventory review covers both seeded variants of every fighter', async ({ page, request }) => {
  await resetDevDb(request);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { sessionKey } = await createSession(request, { telegramId: 51040 });
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), sessionKey);
  const review = page.waitForResponse(r => r.url().endsWith('/api/dev/inventory-review'), { timeout: 8000 });
  await page.goto('/inventory-review');
  const samples = (await (await review).json()).data;
  expect(samples.map(sample => sample.id).sort()).toEqual(
    mushrooms.flatMap(({ id }) => [id + ':0', id + ':1']).sort()
  );
  const cards = page.locator('.inventory-review-grid > article');
  await expect(cards).toHaveCount(samples.length);
  await expect(page.locator('#entry-splash')).toHaveCount(0);
  const geometry = await cards.evaluateAll(nodes => nodes.map(card => {
    const grid = card.querySelector('.artifact-grid-board');
    const bounds = grid.getBoundingClientRect();
    const pieces = Array.from(grid.querySelectorAll('.artifact-piece-wrap'));
    return { cells: grid.querySelectorAll('.cell').length, pieces: pieces.length,
      inside: pieces.every(piece => {
        const rect = piece.getBoundingClientRect();
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
          && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
      }) };
  }));
  console.log('inventory', geometry);
  if (process.env.WORKSHOP_OUTPUT) await captureScreenshot(page, process.env.WORKSHOP_OUTPUT, 'inventory.png', {
    fullPage: true, description: 'Backend inventory samples show two loadouts per fighter on six-by-six boards.'
  });
  for (const card of geometry) {
    expect(card.cells).toBe(36);
    expect(card.pieces).toBeGreaterThan(0);
    expect(card.inside).toBe(true);
  }
});

test('[Req 2-I/K] cancel, Move and tap rotated suggestion without writing the preview', async ({ page, request }) => {
  const { auto, cell, id, saves, current, mine, verify } = await purchase(page, request, 375, 667);
  await page.getByTestId('workshop-return').tap();
  await expect(auto).toHaveCount(0);
  expect((await current()).filter(mine)).toMatchObject([{ x: -1, y: -1, width: 2, height: 1 }]);
  await page.locator('.container-item[data-backpack-row-id="' + id + '"]').press('Enter');
  await page.getByTestId('backpack-move').press('Enter');
  await expect(auto).toBeVisible();
  expect(saves).toHaveLength(0);
  await cell(2, 0).tap();
  await verify();
});

test('[Req 2-I/K] rejected stock drag retains Auto and same row', async ({ page, request }) => {
  const { auto, stock, cell, saves, id, verify } = await purchase(page, request, 1280, 800);
  const from = await stock.boundingBox();
  const to = await cell(5, 5).boundingBox();
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, to.y + 10, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByTestId('backpack-placement-reason')).toBeVisible();
  await expect(stock).toHaveAttribute('data-backpack-row-id', id);
  expect(saves).toHaveLength(0);
  await auto.click();
  await verify();
});

test('[Req 2-I/K] explicit rotation keeps stock for keyboard context Auto', async ({ page, request }) => {
  const { auto, stock, id, saves, verify } = await purchase(page, request, 375, 667);
  await stock.tap();
  await page.getByTestId('backpack-rotate').press('Enter');
  await expect(page.getByTestId('backpack-auto-place')).toBeEnabled();
  await expect(stock).toHaveAttribute('data-backpack-row-id', id);
  await expect(auto).toBeVisible();
  expect(saves[0].find(row => String(row.id) === id)).toMatchObject({ rotated: 1, x: -1, y: -1 });
  await page.getByTestId('backpack-auto-place').press('Enter');
  await verify(2);
});

test('[Req 2-I/K] no space retains stock with zero writes and supports Escape', async ({ page, request }) => {
  const { auto, stock, saves, current, mine, id, purchases } = await purchase(page, request, 375, 667, { full: true });
  await expect(page.locator('.artifact-inventory-grid .artifact-grid-cell--preview-valid')).toHaveCount(0);
  await expect(page.locator('.artifact-inventory-header')).toContainText(/Нет места|No space/);
  await auto.tap();
  await expect(page.getByTestId('backpack-placement-reason')).toContainText(/Нет подходящего|No suitable/);
  await expect(stock).toBeVisible();
  await shot(page, 'full',
      'The blocked middle cell prevents both orientations. The item stays in stock and Auto remains available.');
  await page.keyboard.press('Escape');
  await expect(auto).toHaveCount(0);
  await page.locator('.container-item[data-backpack-row-id="' + id + '"]').tap();
  await auto.tap();
  await expect(page.getByTestId('backpack-placement-reason')).toContainText(/Нет подходящего|No suitable/);
  const reason = page.getByTestId('backpack-context-menu').locator('.backpack-context-reason');
  await expect(reason).toContainText(/Нет подходящего|No suitable/);
  await expect(reason).toBeInViewport({ ratio: 1 });
  await expect(stock).toHaveAttribute('data-backpack-row-id', id);
  await expect(auto).toBeInViewport({ ratio: 1 });
  await shot(page, 'full-menu', 'Footer Auto keeps the selected Stock item and no-space reason in the open menu.');
  await page.keyboard.press('Escape');
  await expect(auto).toHaveCount(0);
  expect(saves).toHaveLength(0);
  const rows = await current();
  expect(rows.filter(mine)).toMatchObject([{ x: -1, y: -1 }]);
  const blocker = rows.find(row => row.x === 2 && row.y === 1);
  await page.locator('.artifact-inventory-grid [data-backpack-row-id="' + blocker.id + '"]').first().tap();
  await page.getByTestId('backpack-storage').tap();
  await expect(page.getByTestId('prep-ready')).toBeEnabled();
  await page.locator('.container-item[data-backpack-row-id="' + id + '"]').tap();
  await page.getByTestId('backpack-move').tap();
  await expect(page.locator('.artifact-inventory-header')).toContainText(/свободную клетку|free cell/);
  await auto.tap();
  await expect(auto).toHaveCount(0);
  await page.reload();
  await waitForPrepReady(page);
  expect((await current()).filter(mine)).toMatchObject([{ x: 2, y: 0, rotated: 1 }]);
  expect(saves).toHaveLength(2);
  expect(purchases).toHaveLength(1);
});

test('[Req 2-H/K] rollback, explicit retry and delayed double action', async ({ page, request }) => {
  const { auto, id, stock, verify, saves } = await purchase(page, request, 375, 667);
  await page.route('**/api/artifact-loadout', route => route.abort(), { times: 1 });
  await auto.tap();
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  await expect(stock).toHaveAttribute('data-backpack-row-id', id);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/artifact-loadout', async route => { await gate; await route.continue(); }, { times: 1 });
  try {
    await auto.tap();
    await expect(auto).toBeDisabled();
    const box = await auto.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    expect(saves).toHaveLength(2);
  } finally { release(); }
  await verify(2);
});

for (const conflict of ['placed', 'sold']) {
  test('[Req 2-H/K] stale Auto reconciles ' + conflict + ' instance on 409', async ({ page, request }) => {
    const { run, auto, id, stock, saves, purchases, call, current, mine } = await purchase(page, request, 375, 667);
    if (conflict === 'placed') {
      const items = (await current()).map(row => mine(row)
        ? { ...row, width: 1, height: 2, x: 2, y: 1, rotated: 1 } : row);
      await call('/api/artifact-loadout', 'PUT', { items });
    } else await call('/api/game-run/' + run.id + '/sell', 'POST', { id, artifactId: wrap });
    const error = page.waitForResponse(r => r.url().endsWith('/api/artifact-loadout'));
    await auto.tap();
    expect((await error).status()).toBe(409);
    await expect(auto).toHaveCount(0);
    await expect(stock).toHaveCount(0);
    await expect(page.getByTestId('backpack-context-menu')).toHaveCount(0);
    expect(saves).toHaveLength(1);
    expect(purchases).toHaveLength(1);
    expect((await current()).filter(mine)).toMatchObject(conflict === 'placed' ? [{ x: 2, y: 1 }] : []);
  });
}

test('[Req 2-I/K] keyboard rotation overrides the old suggested anchor', async ({ page, request }) => {
  const { auto, cell, saves, current, mine } = await purchase(page, request, 1280, 800);
  for (const turn of [1, 2]) {
    const saved = page.waitForResponse(r => r.url().endsWith('/api/artifact-loadout'));
    await page.keyboard.press('r');
    expect((await saved).ok()).toBe(true);
    await expect(auto).toBeEnabled();
    expect(saves.at(-1).find(mine)).toMatchObject({ rotated: turn, x: -1 });
  }
  await cell(2, 0).press('Enter');
  await expect(page.getByTestId('backpack-context-menu')).toBeVisible();
  expect(saves).toHaveLength(2);
  await auto.press('Enter');
  await expect(auto).toHaveCount(0);
  await page.reload();
  await waitForPrepReady(page);
  expect((await current()).filter(mine)).toMatchObject([{ x: 2, y: 0, rotated: 3 }]);
  expect(saves).toHaveLength(3);
});

test('[Req 2-I/K, 4-G] hovering inside Recipes preserves the rotated stock preview', async ({ page, request }) => {
  const { auto, cell, id, stock, saves, verify } = await purchase(page, request, 1280, 800);
  const checkPreview = async () => {
    for (const y of [0, 1]) await expect(cell(2, y)).toHaveClass(/preview-valid/);
    await expect(stock).toHaveAttribute('data-backpack-row-id', id);
    expect(saves).toHaveLength(0);
  };
  await checkPreview();
  const book = page.getByTestId('prep-book');
  await book.press('Enter');
  await expect(page.locator('.prep-book[open]')).toBeVisible();
  const point = await cell(4, 3).evaluate(node => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
  await page.mouse.move(point.x, point.y);
  expect(await page.evaluate(({ x, y }) =>
    !!document.elementFromPoint(x, y)?.closest('.prep-book[open]'), point)).toBe(true);
  await checkPreview();
  await page.keyboard.press('Escape');
  await expect(book).toBeFocused();
  await checkPreview();
  await auto.click();
  await verify();
});
