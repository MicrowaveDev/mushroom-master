import { writeFile } from 'node:fs/promises';
import supertest from 'supertest';
import { once } from 'node:events';
import { test, expect } from '@playwright/test';
import { createApp } from '../../../app/server/create-app.js';
import { getDb, query } from '../../../app/server/db.js';
import { grantCurrencyForPlayer, spendCurrencyForPlayer } from '../../../app/server/services/wallet-service.js';
import { api, createSession, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { open } from '../../../tests/game/home-base-fixture.js';
import { useEstateArt } from '../../../tests/game/home-base-art.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import { endpoint, isolated, simulator } from './simulator.js';

const port = Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT);
const raw = import.meta.dirname + (port === 23818 ? '/../base-8b/raw/store' : '/raw');
const id = 'oyster_bench';
const order = { id, price: 5 };
const demo = process.env.BASE7_DEMO === '1';
const check = process.env.BASE7_CHECK === '1';
let server;

test.beforeAll(async () => {
  process.env.NODE_ENV = 'test-sqlite';
  if (!isolated()) throw Error('Require isolated SQLite');
  server = (await createApp({ testHomeShop: simulator })).listen(port, '127.0.0.1');
  await once(server, 'listening');
});
test.afterAll(async () => {
  if (!server?.listening) return;
  await new Promise(resolve => server.close(resolve));
  await (await getDb()).sequelize.close();
});

async function ready(page, request, amount, width, row = 1) {
  await useEstateArt(page, true);
  const fixture = await open(page, request);
  // The shared plot fixture mocks Arena. Let demo users reload freely.
  if (demo || check) await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => { delete window.fieldMock; }, { once:true });
  });
  const { sessionKey, stage, ui } = fixture;
  const bootstrap = () => api(request, sessionKey, '/api/bootstrap');
  const playerId = (await bootstrap()).player.id;
  await grantCurrencyForPlayer({ playerId, amount, reason: 'estate_seed', sourceType: 'test', sourceId: id });
  await api(request, sessionKey, '/api/home-base', 'PUT', {
    expectedRevision: 0, introduced: true, mapVersion: 2, placements: [
      { objectId: 'mushroom_house', col: 6, row: 0 }, { objectId: 'mushroom_lantern', col: 8, row: 1-row }
    ]
  });
  const reload = async () => {
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await page.evaluate(() => { delete window.fieldMock; });
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    await expect.poll(() => stage.evaluate(el =>
      el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
  };
  await reload();
  const button = name => page.getByTestId(name);
  const shop = async () => {
    await button('field-menu').tap();
    await button('field-shop').tap();
    await visible(button('catalog-estate'), button('catalog-skins'), button('catalog-frames'));
    await button('catalog-estate').tap();
    await expect(button('estate-fit')).toBeVisible();
  };
  const fit = async () => {
    await button('estate-fit').focus();
    await page.keyboard.press('Enter');
    await expect(ui('editor')).toBeVisible();
  };
  const shot = async name => {
    await page.mouse.move(0,0);
    if (demo || check) return;
    await captureScreenshot(page, raw, width + '-' + name + '.png', { description: 'Estate simulator · ' + name });
  };
  const headers = { 'X-Session-Key': sessionKey };
  const buy = (data = order) => request.post(endpoint, { headers, data });
  return { ...fixture, bootstrap, playerId, reload, button, shop, fit, shot, buy, headers };
}

async function visible(...buttons) {
  for (const button of buttons) {
    await expect(button).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => button.evaluate(el => {
      const b = el.getBoundingClientRect();
      return b.width >= 44 && b.height >= 44 && el.scrollWidth <= el.clientWidth &&
        el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    }), { message:String(button) }).toBe(true);
  }
}

function trackOrders(page) {
  const traffic = [];
  page.on('request', req => {
    if ([endpoint, '/api/home-base'].includes(new URL(req.url()).pathname)) traffic.push(req.method());
  });
  return traffic;
}

async function losePurchase(page) {
  await page.route('**' + endpoint, async route => {
    expect((await route.fetch()).status()).toBe(200);
    await route.abort();
  }, { times:1 });
  await page.route('**/api/home-base', route => route.abort(), { times:1 });
}

async function ledger(playerId) {
  const { rows } = await query(
    `SELECT (SELECT COUNT(*) FROM player_asset_instances WHERE player_id=$1 AND asset_id=$2) AS grants,
     (SELECT COUNT(*) FROM player_wallet_transactions WHERE player_id=$1 AND reason='estate_simulation') AS debits,
     spore AS balance FROM players WHERE id=$1`, [playerId, id]);
  return rows[0];
}

for (const [width, height] of [[348,620],[390,844],[1440,900],[375,667],[1280,800]]) {
  for (const row of [1,0]) {
    const en = row === 0;
    test('[Req 15-B7] fit and furnish at ' + width + ' row ' + row, async ({ page, request }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.emulateMedia({ reducedMotion: en ? 'reduce' : 'no-preference' });
      await page.setViewportSize({ width, height });
      const { button, ui, shop, fit, shot, bootstrap, read, reload, frame, stage, playerId } =
        await ready(page, request, 5, width, row);
      const before = await read();
      const snap = name => shot((en ? 'en-' : 'ru-') + name);
      if (en) {
        await button('field-menu').tap();
        await page.getByRole('button', { name: 'EN', exact: true }).click();
        await page.keyboard.press('Escape');
        await expect(ui('open')).toHaveText('Decorate');
      }
      await shop();
      await expect(button('catalog-balance')).toHaveText('5');
      await expect(button('catalog-estate')).toHaveText(en ? 'Glade' : 'Поляна');
      await expect(page.locator('.catalog')).toContainText(en ? 'Simulated purchase · 5 spores' : 'Имитация покупки · 5 спор');
      await visible(button('catalog-estate'), button('estate-fit'));
      await snap('shop');
      if (demo) {
        test.setTimeout(0);
        await page.pause();
        return;
      }
      await fit();
      await expect(page.getByTestId(/^base-cell-/)).toHaveCount(72);
      const cell = ui('cell-' + (2 + row * 6));
      const grid = [0,1,2,3,6,7,8,9].map(i => ui('cell-' + i));
      async function pickRow() {
        // With a lamp in the rear row the first free cell is to its right.
        if (row) {
          await expect(ui('cell-3')).toBeFocused();
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('ArrowLeft');
        }
      }
      await pickRow();
      await expect(cell).toBeFocused();
      await expect(ui('buy')).toBeEnabled();
      await visible(...grid, ui('buy'), ui('back'));
      await snap('fit');
      expect(await read()).toEqual(before);
      expect((await frame()).walls).not.toContain(id);
      await page.keyboard.press('ArrowLeft');
      await expect(ui('buy')).toBeDisabled();
      await expect(ui('status')).toContainText(en ? 'Space occupied' : 'Место занято');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      if (width === 348) {
        await page.setViewportSize({ width: 620, height: 348 });
        await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:54px;--tg-safe-area-inset-right:20px}' });
        await expect.poll(async () => (await grid[0].boundingBox()).x).toBeGreaterThanOrEqual(69);
        await visible(...grid, ui('buy'), ui('back'));
        await snap('rotate');
        await page.setViewportSize({ width, height });
        await page.addStyleTag({ content: 'html{--tg-safe-area-inset-left:0px;--tg-safe-area-inset-right:0px}' });
      }
      if (en) await page.goBack();
      else await page.evaluate(() => window.nativeBack());
      await expect(ui('buy')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(ui('open')).toBeFocused();
      expect(await read()).toEqual(before);
      expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:5 });
      await shop();
      await fit();
      await pickRow();
      await expect(cell).toBeFocused();
      if (en) {
        await page.keyboard.press('Tab');
        await expect(ui('buy')).toBeFocused();
        await page.keyboard.press('Enter');
      } else await ui('buy').tap();
      await expect(ui('place')).toBeEnabled();
      await expect(ui('status')).toContainText(en ? 'Bench purchased' : 'Скамья куплена');
      await expect(ui('back')).toHaveAccessibleName(en ? 'Keep in stock' : 'Оставить в запасе');
      await visible(...grid, ui('place'), ui('back'));
      expect((await ui('place').boundingBox()).y).toBeGreaterThanOrEqual(
        await ui('frame').evaluate(el => el.getBoundingClientRect().bottom));
      await snap('bought');
      const purchased = await bootstrap();
      expect(purchased.wallet.balance).toBe(0);
      expect(purchased.progression.thalla.mycelium).toBe(1);
      expect(purchased.homeBase).toEqual({ ...before, owned:[id], offer: { ...order, owned:true, balance:0 } });
      if (en) {
        await expect(ui('place')).toBeFocused();
        await page.keyboard.press('Enter');
      } else await ui('place').tap();
      await expect(ui('status')).toHaveText(/Сохранено|Saved/);
      await ui('back').tap();
      await reload();
      const saved = await read();
      expect(saved.placements).toEqual([...before.placements, { objectId:id, col:8, row }]);
      expect((await frame()).walls.slice(-3)).toEqual(saved.placements.map(p => p.objectId));
      await button('field-action').tap({ trial: true });
      await ui('open').tap();
      await expect(cell).toHaveAccessibleName(/Скамья|Bench/);
      await snap('restored');
      await ui('back').tap();
      await stage.evaluate(el => el.fieldGame.scene.scenes[0].walk.move({ x:1840, y:762 }));
      await expect.poll(async () => (await frame()).foot.x, { timeout:15000 }).toBe(1840);
      const props = await stage.evaluate(el => {
        const { children, view } = el.fieldGame.scene.scenes[0];
        return ['mushroom_house','mushroom_lantern','oyster_bench'].map(name => {
          const p = children.getByName(name);
          const sprite = p.list.find(child => child.texture?.key === name);
          return { name, x:p.x, y:p.y + sprite.y * p.scaleY, w:p.displayWidth * view.zoom,
            h:p.displayHeight * view.zoom, zoom:view.zoom, frame:sprite.frame.name, origin:sprite.displayOriginY };
        });
      });
      const [,lamp,bench] = props;
      expect(bench.frame).toBe('__BASE');
      expect(bench.origin).toBe(192);
      expect(bench.w).toBeCloseTo(Math.max(47, 123 * bench.zoom));
      const gap = Math.abs(bench.y - lamp.y) * bench.zoom - (row ? bench.h : lamp.h);
      if (!check) await writeFile(raw + '/' + width + '-' + row + '.json', JSON.stringify({ saved, props, gap },null,2));
      await snap('walk');
      expect(gap).toBeGreaterThanOrEqual(2.99);
      await shop();
      await expect(button('catalog-balance')).toHaveText('0');
      await expect(button('estate-fit')).toHaveText(/Decorate|Обустроить/);
      await fit();
      await expect(ui('move')).toBeFocused();
      await ui('store').tap();
      await expect(ui(id)).toBeVisible();
      await ui('back').tap();
      await reload();
      await ui('open').tap();
      await expect(ui(id)).toBeVisible();
      expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
      if (width === 348) {
        await ui('cell-0').tap();
        await ui('store').tap();
        await expect(ui('mushroom_house')).toBeVisible();
        await ui(id).tap();
        await ui('cell-0').tap();
        await ui('place').tap();
        await expect(ui('mushroom_house')).toBeVisible();
        await ui('mushroom_house').tap();
        await ui('cell-1').tap();
        await expect(ui('place')).toBeDisabled();
        await expect(ui('status')).toContainText(en ? 'Space occupied' : 'Место занято');
        await snap('edges');
        await ui('back').tap();
        await ui('cell-0').tap();
        await ui('move').tap();
        await cell.tap();
        await ui('place').tap();
        await expect(ui('mushroom_house')).toBeVisible();
        await ui('mushroom_house').tap();
        await ui('cell-0').tap();
        await expect(ui('place')).toBeEnabled();
      }
      if (check) {
        const starts = [];
        page.on('request', req => {
          if (new URL(req.url()).pathname === '/api/game-run/start') starts.push(req.postDataJSON().mode);
        });
        await ui('back').tap();
        await page.reload();
        await expect(stage).toHaveAttribute('aria-busy', 'false');
        await button('field-action').tap();
        await waitForPrepReady(page);
        expect(starts).toEqual(['solo']);
      }
      expect(errors).toEqual([]);
    });
  }
}

test('[Req 15-B7] four spores, forged save and ordinary server refuse without writes', async ({ page, request }) => {
  await page.setViewportSize({ width:348, height:620 });
  const { shop, fit, ui, button, shot, playerId, read, buy, headers, bootstrap, frame } = await ready(page, request, 4, 348);
  const before = await read();
  const walls = (await frame()).walls;
  const xp = (await bootstrap()).progression.thalla.mycelium;
  const traffic = trackOrders(page);
  await shop();
  await expect(button('catalog-balance')).toHaveText('4');
  await expect(page.locator('.catalog [role=status]')).toHaveText('Не хватает 1 споры');
  await visible(button('estate-fit'));
  await shot('short-shop');
  await fit();
  await expect(ui('status')).toContainText('Не хватает 1 споры');
  await expect(ui('buy')).toBeDisabled();
  await shot('blocked');
  await ui('back').tap();
  await expect(ui('buy')).toHaveCount(0);
  await expect(ui(id)).toHaveCount(0);
  expect(traffic).toEqual([]);
  expect((await frame()).walls).toEqual(walls);
  expect((await bootstrap()).progression.thalla.mycelium).toBe(xp);
  expect((await buy()).status()).toBe(400);
  const data = { mapVersion:2, expectedRevision:1, introduced:true, placements:[{ objectId:id, col:8, row:1 }] };
  expect((await request.put('/api/home-base', { headers, data })).status()).toBe(403);
  const regular = supertest(await createApp());
  await regular.post(endpoint).set(headers).send(order).expect(404);
  await regular.put('/api/home-base').set(headers).send(data).expect(400);
  expect((await regular.get('/api/home-base').set(headers)).body.data).not.toHaveProperty('offer');
  expect(await read()).toEqual(before);
  expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:4 });
});

test('[Req 15-B7] price, access, transaction rollback and concurrent retries', async ({ page, request }) => {
  const { buy, playerId, read, headers } = await ready(page, request, 5, 'race');
  const before = await read();
  for (const bad of [{ id, price:4 },{ ...order, playerId },{ ...order, id:'mushroom_house' }]) {
    expect((await buy(bad)).status()).toBe(400);
  }
  expect((await request.post(endpoint, { data:order })).status()).toBe(401);
  const other = await createSession(request, { telegramId:63807, username:'visitor', name:'Visitor' });
  const visitor = { 'X-Session-Key': other.sessionKey };
  expect((await request.post(endpoint, { data:order, headers:visitor })).status()).toBe(403);
  process.env.HOME_BASE_PILOT = '0';
  try {
    expect((await buy()).status()).toBe(403);
  } finally { process.env.HOME_BASE_PILOT = '1'; }
  await query("CREATE TRIGGER reject_bench BEFORE INSERT ON player_asset_instances WHEN NEW.asset_id='oyster_bench' BEGIN SELECT RAISE(ABORT,'test failure'); END");
  try {
    expect((await buy()).status()).toBe(500);
  } finally { await query('DROP TRIGGER reject_bench'); }
  expect(await read()).toEqual(before);
  expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:5 });
  const ordinary = supertest(await createApp());
  await ordinary.post(endpoint).set(headers).send(order).expect(404);
  const generic = await ordinary.post('/api/assets/' + id + '/purchase').set(headers).send({});
  expect([400,403,404]).toContain(generic.status);
  expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:5 });
  const results = await Promise.all([buy(),buy(),buy()]);
  expect(results.map(r => r.status())).toEqual([200,200,200]);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
  const visitorId = (await api(request, other.sessionKey, '/api/bootstrap')).player.id;
  await query("UPDATE player_mushrooms SET mycelium=1 WHERE player_id=$1 AND mushroom_id='thalla'", [visitorId]);
  expect((await api(request, other.sessionKey, '/api/home-base')).offer.owned).toBe(false);
  const duplicate = { objectId:id,col:8,row:1 };
  expect((await request.put('/api/home-base', { headers:visitor, data: {
    mapVersion:2, expectedRevision:0, introduced:true, placements:[duplicate]
  } })).status()).toBe(403);
  expect((await request.put('/api/home-base', { headers, data: {
    mapVersion:2, expectedRevision:1, introduced:true, placements:[duplicate,duplicate]
  } })).status()).toBe(400);
  expect((await read()).placements).toEqual(before.placements);
});

test('[Req 15-B7] lost response and failed read allow only a check after Back', async ({ page, request }) => {
  await page.setViewportSize({ width:348, height:620 });
  const { shop, fit, ui, button, playerId, shot, read, reload } = await ready(page, request, 8, 348);
  const before = await read();
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await losePurchase(page);
  await ui('buy').tap();
  await expect(ui('status')).toContainText('Нет ответа');
  await expect(ui('buy')).toHaveCount(0);
  await expect(ui('verify')).toHaveAccessibleName('Проверить покупку');
  await expect(ui('verify')).toBeFocused();
  await visible(ui('verify'), ui('back'));
  await shot('offline');
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:3 });
  await page.evaluate(() => window.nativeBack());
  await expect(ui('buy')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(ui('open')).toBeFocused();
  await button('field-action').tap({ trial:true });
  await shop();
  await expect(page.locator('.catalog [role=status]')).toContainText('Нет ответа');
  await visible(button('estate-fit'));
  await shot('review');
  await fit();
  await expect(ui('buy')).toHaveCount(0);
  await expect(ui('verify')).toHaveAccessibleName('Проверить покупку');
  await page.route('**/api/home-base', route => route.abort(), { times:1 });
  await ui('verify').tap();
  await expect(ui('verify')).toBeFocused();
  await expect(ui('status')).toContainText('Нет ответа');
  // A network stall should not trap the player until the timeout.
  const gate = Promise.withResolvers();
  await page.route('**/api/home-base', async route => {
    await gate.promise;
    await route.abort();
  }, { times:1 });
  await ui('verify').tap();
  await expect(ui('status')).toHaveText('Проверяем покупку…');
  await expect(ui('verify')).toBeDisabled();
  await page.goBack();
  await expect(ui('verify')).toHaveCount(0);
  gate.resolve();
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  await button('field-menu').tap();
  await page.getByRole('button', { name:'EN', exact:true }).tap();
  await page.keyboard.press('Escape');
  await shop();
  await expect(page.locator('.catalog [role=status]')).toContainText('Purchase unconfirmed');
  await fit();
  await expect(ui('verify')).toHaveAccessibleName('Check purchase');
  await page.keyboard.press('Tab');
  await expect(ui('verify')).toBeFocused();
  await shot('en-check');
  await page.keyboard.press('Enter');
  await expect(ui('place')).toBeFocused();
  expect(traffic).toEqual(['POST','GET','GET','GET','GET']);
  await ui('place').tap();
  await expect(ui('status')).toHaveText('Saved');
  expect(traffic).toEqual(['POST','GET','GET','GET','GET','PUT']);
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('3');
  await shop();
  await expect(button('catalog-balance')).toHaveText('3');
  await expect(button('estate-fit')).toHaveText('Decorate');
  await reload();
  expect((await read()).placements).toEqual([...before.placements, { objectId:id, col:9, row:0 }]);
  await ui('open').tap();
  await expect(ui('installed-' + id)).toHaveCount(1);
  await expect(ui(id)).toHaveCount(0);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:3 });
});

test('[Req 15-B7] purchase and Back are independent of failed bootstrap', async ({ page, request }) => {
  const { shop, fit, ui, button, shot, reload, playerId } = await ready(page, request, 5, 'bootstrap');
  await shop();
  await fit();
  const traffic = trackOrders(page);
  let requests = 0;
  await page.route('**/api/bootstrap', route => { requests++; return route.fulfill({ status:500 }); });
  await ui('buy').tap();
  await expect(ui('place')).toBeEnabled({ timeout:3000 });
  await page.evaluate(() => window.nativeBack());
  await expect(ui(id)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ui('open')).toBeFocused();
  const hud = button('field-wallet').locator('b').last();
  await expect(hud).toHaveText('0');
  await shot('hud');
  await shop();
  await expect(button('catalog-balance')).toHaveText('0');
  await expect(button('estate-fit')).toHaveText('Обустроить');
  expect(traffic).toEqual(['POST']);
  expect(requests).toBe(0);
  await page.unroute('**/api/bootstrap');
  await reload();
  await expect(hud).toHaveText('0');
  await ui('open').tap();
  await expect(ui(id)).toBeVisible();
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
});

test('[Req 15-B7] read committed purchase after losing its response, without repeating POST', async ({ page, request }) => {
  const { shop, fit, ui, button, playerId, reload } = await ready(page, request, 5, 'reconcile');
  await shop();
  await fit();
  let posts = 0;
  await page.route('**' + endpoint, async route => {
    posts++;
    expect((await route.fetch()).status()).toBe(200);
    await route.abort();
  });
  await ui('buy').tap();
  await expect(ui('place')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(ui(id)).toBeFocused();
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('0');
  await reload();
  await ui('open').tap();
  await expect(ui(id)).toBeVisible();
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
  expect(posts).toBe(1);
});

test('[Req 15-B7] check absence and funds before a new explicit order, then keep in stock', async ({ page, request }) => {
  const { shop, fit, ui, playerId, read, shot, button, reload, stage, frame } = await ready(page, request, 8, 390);
  const refreshes = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/bootstrap') refreshes.push(req.method());
  });
  const before = await read();
  await shop();
  await expect(button('catalog-balance')).toHaveText('8');
  await fit();
  const traffic = trackOrders(page);
  await page.route('**' + endpoint, route => route.fulfill({ status:503 }), { times:1 });
  await page.route('**/api/home-base', route => route.abort(), { times:1 });
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  await ui('verify').tap();
  await expect(ui('status')).toContainText('Покупка не прошла');
  await expect(ui('buy')).toHaveAccessibleName('Купить · 5 спор');
  await expect(ui('buy')).toBeFocused();
  expect(traffic).toEqual(['POST','GET','GET']);
  expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:8 });
  await shot('failure');
  await ui('buy').tap();
  await expect(ui('place')).toBeEnabled();
  await expect(ui('back')).toHaveAccessibleName('Оставить в запасе');
  await ui('back').tap();
  await expect(ui(id)).toBeFocused();
  await expect(ui('installed-' + id)).toHaveCount(0);
  expect(await stage.evaluate(el => !!el.fieldGame.scene.scenes[0].children.getByName('preview-oyster_bench'))).toBe(false);
  expect((await frame()).walls).not.toContain(id);
  expect(traffic).toEqual(['POST','GET','GET','POST']);
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('3');
  await shop();
  await expect(button('catalog-balance')).toHaveText('3');
  await expect(button('estate-fit')).toHaveText('Обустроить');
  await shot('owned');
  expect(refreshes).toEqual([]);
  await reload();
  await ui('open').tap();
  await expect(ui(id)).toHaveCount(1);
  expect(await read()).toEqual({ ...before, owned:[id], offer: { ...order, owned:true, balance:3 } });
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:3 });
});

test('[Req 15-B7] reconciliation uses the current wallet when another action spent spores', async ({ page, request }) => {
  const { shop, fit, ui, playerId, button } = await ready(page, request, 5, 390);
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await page.route('**' + endpoint, route => route.abort(), { times:1 });
  await page.route('**/api/home-base', route => route.abort(), { times:1 });
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  await spendCurrencyForPlayer({
    playerId, amount:1, reason:'test_wallet_spend', sourceType:'test', sourceId:'other', idempotencyKey:'other'
  });
  await ui('verify').tap();
  await expect(ui('buy')).toBeDisabled();
  await expect(ui('status')).toContainText('Не хватает 1 споры');
  await expect(ui('back')).toBeFocused();
  await ui('back').tap();
  await expect(ui('buy')).toHaveCount(0);
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('4');
  await shop();
  await expect(page.locator('.catalog [role=status]')).toHaveText('Не хватает 1 споры');
  expect(traffic).toEqual(['POST','GET','GET']);
  expect(await ledger(playerId)).toEqual({ grants:0, debits:0, balance:4 });
});

test('[Req 15-B7/B3] another tab occupies the preview, then places the bench before confirmation', async ({ page, request }) => {
  const { shop, fit, ui, playerId, read, shot, frame } = await ready(page, request, 5, 390);
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await losePurchase(page);
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  const other = await page.context().newPage();
  await useEstateArt(other, true);
  await other.goto('/home');
  const second = name => other.getByTestId('base-' + name);
  await second('open').tap();
  await second('cell-2').tap();
  await second('move').tap();
  await second('cell-3').tap();
  await second('place').tap();
  await expect(second('status')).toHaveText('Сохранено');
  await ui('verify').tap();
  await expect(ui('status')).toContainText('Участок изменён. Скамья в запасе');
  await expect(ui(id)).toBeFocused();
  await expect(ui('cell-3')).toHaveAccessibleName(/Фонарь/);
  expect((await frame()).walls).not.toContain(id);
  expect(traffic).toEqual(['POST','GET','GET']);
  await shot('taken');
  await ui(id).tap();
  await ui('cell-2').tap();
  await second(id).tap();
  await second('cell-8').tap();
  await second('place').tap();
  await expect(second('status')).toHaveText('Сохранено');
  const saved = await read();
  expect(saved.placements.at(-1)).toEqual({ objectId:id, col:8, row:1 });
  const conflict = page.waitForResponse(r => r.url().endsWith('/api/home-base') && r.status() === 409);
  await ui('place').tap();
  await conflict;
  await expect(ui('status')).toContainText('Участок изменён. Скамья на поляне');
  await expect(ui('cell-8')).toHaveAccessibleName(/Скамья/);
  await expect(ui('installed-' + id)).toHaveCount(1);
  await expect(ui(id)).toHaveCount(0);
  expect((await frame()).walls.filter(key => key === id)).toHaveLength(1);
  await shot('conflict');
  expect(await read()).toEqual(saved);
  expect(traffic).toEqual(['POST','GET','GET','PUT','GET']);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
  await other.close();
});

test('[Req 15-B7] ignore a late purchase check after switching sessions', async ({ page, request }) => {
  const { shop, fit, ui, playerId, button } = await ready(page, request, 5, 390);
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await losePurchase(page);
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  const visitor = await createSession(request, { telegramId:63808, username:'guest', name:'Guest' });
  await page.route('**/api/home-base', async route => {
    const response = await route.fetch();
    expect((await response.json()).data.offer.owned).toBe(true);
    // Rotate only the live session key while keeping the component mounted.
    await page.evaluate(key => { document.querySelector('#app')._vnode.component.proxy.state.sessionKey = key; },
      visitor.sessionKey);
    await route.fulfill({ response });
  }, { times:1 });
  await ui('verify').tap();
  await expect(ui('buy')).toBeEnabled();
  await expect(ui('status')).not.toContainText(/куплена|не прошла|Нет ответа/);
  await ui('back').tap();
  await expect(ui('buy')).toHaveCount(0);
  await expect(ui(id)).toHaveCount(0);
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('5');
  expect(traffic).toEqual(['POST','GET','GET']);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:0 });
});

test('[Req 15-B7] after Back a confirmed lantern move also refreshes the newly owned bench and balance', async ({ page, request }) => {
  const { shop, fit, ui, button, playerId, read } = await ready(page, request, 8, 390);
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await losePurchase(page);
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  await ui('back').tap();
  await expect(ui('verify')).toHaveCount(0);
  await ui('cell-2').tap();
  await ui('move').tap();
  await ui('cell-3').tap();
  await ui('place').tap();
  await expect(ui('status')).toHaveText('Сохранено');
  await expect(ui(id)).toBeVisible();
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('3');
  await shop();
  await expect(button('catalog-balance')).toHaveText('3');
  await expect(button('estate-fit')).toHaveText('Обустроить');
  expect(traffic).toEqual(['POST','GET','PUT']);
  expect((await read()).placements.map(p => p.objectId)).toEqual(['mushroom_house','mushroom_lantern']);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:3 });
});

test('[Req 15-B7] Classic and reopen preserve the pending purchase until a read confirms it', async ({ page, request }) => {
  const { shop, fit, ui, button, stage, playerId } = await ready(page, request, 8, 390);
  await shop();
  await fit();
  const traffic = trackOrders(page);
  await losePurchase(page);
  await ui('buy').tap();
  await expect(ui('verify')).toBeEnabled();
  await ui('back').tap();
  await expect(ui('verify')).toHaveCount(0);
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  await button('field-menu').tap();
  await button('home-field-classic').tap();
  await expect(stage).toHaveCount(0);
  await button('home-field-reopen').tap();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await shop();
  await fit();
  expect(traffic).toEqual(['POST','GET']);
  await expect(ui('buy')).toHaveCount(0);
  await expect(ui('verify')).toHaveAccessibleName('Проверить покупку');
  await ui('verify').tap();
  await expect(ui('place')).toBeFocused();
  await ui('back').tap();
  await expect(ui(id)).toBeFocused();
  await ui('back').tap();
  await expect(button('field-wallet').locator('b').last()).toHaveText('3');
  expect(traffic).toEqual(['POST','GET','GET']);
  expect(await ledger(playerId)).toEqual({ grants:1, debits:1, balance:3 });
});
