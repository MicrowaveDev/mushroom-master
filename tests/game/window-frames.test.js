import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import request from 'supertest';
import { freshDb, createPlayer } from './helpers.js';
import { createApp } from '../../app/server/create-app.js';
import { query } from '../../app/server/db.js';
import { createProfileFrames } from '../../app/server/services/window-frame-service.js';
import {
  getWalletState, grantCurrencyForPlayer, withWalletMutationLock
} from '../../app/server/services/wallet-service.js';

const c = 'frame.mushroom_edge';
const a = 'frame.mycelium';
const b = 'frame.amber_leaves';
const base = { assetId: c, access: 'default' };
const offer = (assetId, price) => ({ assetId, price, currencyCode: 'soft_coin', access: 'offer' });

async function setup(t) {
  for (const [key, value] of Object.entries({
    HOME_FIELD_ENABLED: 'true', HOME_FIELD_FORCE_FALLBACK: 'false', HOME_FIELD_FRAMES_ENABLED: 'true'
  })) {
    const old = process.env[key];
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    process.env[key] = value;
  }
  await freshDb();
  return [await createPlayer(), await createPlayer()];
}

async function listen(t, options) {
  const app = await createApp(options);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return server;
}

function api(app, login) {
  const auth = req => req.set('X-Session-Key', login.session.sessionKey);
  const post = (id, action, key, body) => {
    const req = auth(request(app).post('/api/assets/' + id + '/' + action));
    if (key) req.set('Idempotency-Key', key);
    return req.send(body);
  };
  return {
    get: () => auth(request(app).get('/api/assets/frames')),
    equip: (id, key, body) => post(id, 'equip', key, body),
    buy: (id, key, offerVersion, fields) => post(id, 'purchase', key, { offerVersion, ...fields })
  };
}

async function rows(table, playerId) {
  return (await query(`SELECT * FROM ${table} WHERE player_id = $1 ORDER BY 1`, [playerId])).rows;
}

async function state(playerId) {
  const result = {};
  for (const table of ['player_equipped_assets', 'player_asset_instances', 'player_wallet_balances',
    'player_wallet_transactions', 'player_mushrooms', 'game_run_players']) {
    result[table] = await rows(table, playerId);
  }
  return result;
}

test('[Req 14-I] AC9 profile reads, pilot guard, C only and portrait compatibility', async t => {
  const [one, two] = await setup(t);
  const app = await listen(t);
  const x = api(app, one);
  const id = one.player.id;
  const before = await state(id);
  await request(app).get('/api/assets/frames').expect(401);
  await request(app).post('/api/assets/' + c + '/equip').expect(401);
  const { body, headers } = await x.get().expect(200);
  assert.match(headers['cache-control'], /no-store/);
  assert.equal(body.data.selectedId, c);
  assert.deepEqual(body.data.items.map(item => [item.assetId, item.canEquip, item.canAcquire, item.owned]), [
    [c, true, false, true], [a, false, false, false], [b, false, false, false]
  ]);
  const forged = { playerId: two.player.id, price: 0, targetId: 'hero', url: '/fake', access: 'default', equip: true };
  for (const assetId of [a, b, c, 'frame.unknown']) {
    await x.buy(assetId, 'direct', 'fake', forged).expect(403);
    if (assetId !== c) await x.equip(assetId, 'direct', forged).expect(403);
  }
  assert.deepEqual(await state(id), before);
  const result = (await x.equip(c, 'reuse', forged).expect(200)).body.data;
  assert.equal(result.playerId, id);
  assert.equal(result.targetId, 'self');
  assert.equal(result.assetInstanceId, null);
  assert.equal('portraitId' in result, false);
  assert.equal((await rows('player_equipped_assets', two.player.id)).length, 0);
  const saved = await state(id);
  assert.deepEqual({ ...saved, player_equipped_assets: [] }, before);
  for (const [key, value] of [['HOME_FIELD_FRAMES_ENABLED', 'false'], ['HOME_FIELD_ENABLED', 'false'],
    ['HOME_FIELD_FORCE_FALLBACK', 'true']]) {
    const previous = process.env[key];
    process.env[key] = value;
    await x.get().query({ field: 1 }).expect(403);
    await x.equip(c, 'reuse').expect(403);
    await x.buy(a, 'reuse', 'fake').expect(403);
    process.env[key] = previous;
  }
  assert.deepEqual(await state(id), saved);
  const catalog = (await request(app).get('/api/assets/catalog').set('X-Session-Key', one.session.sessionKey).expect(200)).body.data;
  assert.ok(catalog.length && catalog.every(item => item.slot === 'portrait'));
  const portrait = catalog.find(item => item.price === 0);
  const applied = (await x.equip(portrait.assetId, 'reuse').expect(200)).body.data;
  assert.equal(applied.portraitId, portrait.variantId);
  assert.equal((await x.get()).body.data.selectedId, c);
});

test('[Req 14-I] AC10–11 stale terms, concurrent acquisition, reconciliation, ownership and switching', async t => {
  const [one, two] = await setup(t);
  const id = one.player.id;
  let price = 8;
  let freePrice = 0;
  const testFrameCatalog = () => [offer(a, price), offer(b, freePrice), base];
  const app = await listen(t, { testFrameCatalog });
  const x = api(app, one), y = api(app, two);
  await grantCurrencyForPlayer({ playerId: id, amount: 20, reason: 'test_wallet_grant', sourceType: 'test' });
  const before = await state(id);
  const [original, free] = (await x.get()).body.data.items;
  await x.equip(b).expect(403);
  await x.buy(a, null, original.offerVersion).expect(400);
  const missing = await x.buy(a, 'intent').expect(409);
  assert.equal(missing.body.offer.offerVersion, original.offerVersion);
  price = 9;
  const stale = await x.buy(a, 'intent', original.offerVersion).expect(409);
  const version = stale.body.offer.offerVersion;
  assert.equal(stale.body.offer.price, price);
  assert.deepEqual(await state(id), before);

  // Concurrent tabs, including a second key. Discard the successful response
  // as a client would after losing the connection. Reconcile before retrying.
  await Promise.all(['intent', 'intent', 'other'].map(key => x.buy(a, key, version, {
    equip: true, playerId: two.player.id, currencyCode: 'fake', price: 0, url: '/fake'
  }).expect(200)));
  const after = await state(id);
  const [grant] = after.player_asset_instances;
  assert.equal(after.player_asset_instances.length, 1);
  const intent = JSON.parse(grant.metadata_json).frameIntent;
  assert.ok(['intent', 'other'].includes(intent));
  const ledger = after.player_wallet_transactions.filter(row => row.reason === 'asset_purchase');
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].delta, -9);
  assert.equal(ledger[0].id, grant.acquisition_source_id);
  assert.equal(ledger[0].idempotency_key, 'asset_purchase:' + a + ':' + intent);
  assert.equal((await getWalletState(id)).balance, 11);
  const again = await createPlayer({ telegramId: one.player.telegram_id });
  assert.equal(again.player.id, id);
  assert.notEqual(again.session.sessionKey, one.session.sessionKey);
  const reconnect = api(app, again);
  const current = (await reconnect.get()).body.data;
  assert.ok(current.items[0].owned);
  assert.equal(current.selectedId, c);
  assert.ok((await reconnect.buy(a, intent, version).expect(200)).body.data.purchase.alreadyOwned);
  await x.buy(b, intent, free.offerVersion).expect(409);
  await x.equip(a).expect(200);
  await y.equip(a).expect(403);
  await y.buy(a, intent, version).expect(400);
  assert.equal((await rows('player_asset_instances', two.player.id)).length, 0);
  await y.buy(b, intent, free.offerVersion).expect(200);
  await x.buy(b, 'free', free.offerVersion).expect(200);
  await x.equip(b).expect(200);
  price = 12;
  freePrice = 25;
  const repriced = api(app, await createPlayer({ telegramId: one.player.telegram_id }));
  assert.equal((await repriced.get()).body.data.selectedId, b);
  await Promise.all([a, b, c].map(assetId => repriced.equip(assetId).expect(200)));
  assert.equal((await rows('player_equipped_assets', id)).length, 1);
  await repriced.equip(c).expect(200);
  assert.equal((await repriced.get()).body.data.selectedId, c);
  await repriced.equip(a).expect(200);
  assert.equal((await reconnect.get()).body.data.selectedId, a);
  assert.equal((await y.get()).body.data.selectedId, c);
  const final = await state(id);
  assert.equal(final.player_asset_instances.length, 2);
  assert.deepEqual(final.player_wallet_transactions, after.player_wallet_transactions);
  assert.deepEqual(final.player_mushrooms, before.player_mushrooms);
  assert.deepEqual(final.game_run_players, before.game_run_players);
  assert.equal((await getWalletState(id)).balance, 11);
});

test('[Req 14-I] AC11 wallet lock, rollback after debit and failed selection', async t => {
  const [one] = await setup(t);
  const id = one.player.id;
  const service = createProfileFrames(() => [base, offer(a, 3)]);
  await grantCurrencyForPlayer({ playerId: id, amount: 10, reason: 'test_wallet_grant', sourceType: 'test' });
  const request = { idempotencyKey: 'rollback', offerVersion: (await service.getState(id)).items[1].offerVersion };
  const before = await state(id);
  await query(`CREATE TRIGGER reject_grant BEFORE INSERT ON player_asset_instances
    BEGIN SELECT RAISE(ABORT, 'reject grant'); END`);
  await assert.rejects(service.acquire(id, a, request), error => error.parent.message.includes('reject grant'));
  assert.deepEqual(await state(id), before);
  await query('DROP TRIGGER reject_grant');
  let pending;
  await withWalletMutationLock(id, async () => {
    pending = service.acquire(id, a, request);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(await state(id), before);
  });
  await pending;
  await service.equip(id, c);
  const owned = await state(id);
  await query(`CREATE TRIGGER reject_choice BEFORE UPDATE ON player_equipped_assets
    BEGIN SELECT RAISE(ABORT, 'reject choice'); END`);
  await assert.rejects(service.equip(id, a), error => error.parent.message.includes('reject choice'));
  assert.deepEqual(await state(id), owned);
  await query('DROP TRIGGER reject_choice');
  await service.equip(id, a);
  assert.equal((await service.getState(id)).selectedId, a);
  assert.equal((await getWalletState(id)).balance, 7);
});

test('[Req 14-I] bootstrap and profile follow the account across devices, heroes and rollback', async t => {
  const [one, two] = await setup(t);
  let broken = false;
  const app = await listen(t, { testFrameCatalog: () => {
    if (broken) throw new Error('fixture offline');
    return [offer(a, 0), offer(b, 0), base];
  } });
  const read = async (login, expected) => {
    for (const path of ['/api/bootstrap', '/api/profile']) {
      const { body } = await request(app).get(path).set('X-Session-Key', login.session.sessionKey).expect(200);
      assert.equal(body.data.windowFrames?.selectedId, expected, path);
      if (expected) assert.deepEqual(body.data.windowFrames, (await api(app, login).get()).body.data);
    }
  };
  await read(one, c);
  await read(two, c);
  assert.deepEqual(await rows('player_equipped_assets', one.player.id), []);
  assert.deepEqual(await rows('player_asset_instances', one.player.id), []);

  const key = one.session.sessionKey;
  const hero = mushroomId => request(app).put('/api/active-character')
    .set('X-Session-Key', key).send({ mushroomId }).expect(200);
  await hero('thalla');
  const device = await createPlayer({ telegramId: one.player.telegram_id });
  assert.equal(device.player.id, one.player.id);
  assert.notEqual(device.session.sessionKey, key);
  const x = api(app, one);
  for (const id of [a, b]) {
    const item = (await x.get()).body.data.items.find(entry => entry.assetId === id);
    await x.buy(id, 'fixture-' + id, item.offerVersion).expect(200);
    await x.equip(id).expect(200);
    await read(device, id);
    await read(two, c);
  }
  await hero('kirt');
  await read(one, b);
  await hero('thalla');
  await read(device, b);
  const saved = await rows('player_equipped_assets', one.player.id);
  broken = true;
  await read(one, undefined);
  broken = false;
  for (const [name, value] of [['HOME_FIELD_FORCE_FALLBACK','true'], ['HOME_FIELD_FRAMES_ENABLED','false'],
    ['HOME_FIELD_ENABLED','false']]) {
    const previous = process.env[name];
    process.env[name] = value;
    await read(one, undefined);
    process.env[name] = previous;
  }
  assert.deepEqual(await rows('player_equipped_assets', one.player.id), saved);
  await read(one, b);
  await api(app, device).equip(c).expect(200);
  await read(one, c);
});

test('[Req 14-I] logout clears the client frame and a late bootstrap cannot restore it', async t => {
  const { useAuth } = await import('../../web/src/composables/useAuth.js');
  const state = { sessionKey:'first', screen:'profile', bootstrapFailed:false };
  const storage = new Map([['sessionKey', 'first']]);
  for (const name of ['window','localStorage','fetch']) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    });
  }
  globalThis.window = { location:{pathname:'/profile'} };
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    getItem:key=>storage.get(key), removeItem:key=>storage.delete(key)
  } });
  const started = Promise.withResolvers(), gate = Promise.withResolvers();
  const first = { player:{id:'first'}, settings:{lang:'ru'}, windowFrames:{selectedId:a} };
  globalThis.fetch = async url => {
    if (url !== '/api/bootstrap') return Response.json({success:true,data:{}});
    started.resolve();
    await gate.promise;
    return Response.json({success:true,data:first});
  };
  const auth = useAuth(state, undefined, {});
  auth.applyBootstrapData(first);
  assert.equal(state.bootstrap.windowFrames.selectedId, a);
  const late = auth.refreshBootstrap();
  await started.promise;
  await auth.logout();
  assert.equal(state.bootstrap, null);
  assert.equal(state.gameRunResult, null);
  state.sessionKey = 'second';
  storage.set('sessionKey', 'second');
  auth.applyBootstrapData({player:{id:'second'},settings:{lang:'ru'}});
  gate.resolve();
  assert.equal(await late, false);
  assert.equal(state.bootstrap.player.id, 'second');
  assert.equal(state.bootstrap.windowFrames, undefined);
});
