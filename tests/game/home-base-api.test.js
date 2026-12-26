import { benchId, expandedIds, fence, moss, openings, yard } from './home-base-yard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { rm, writeFile } from 'node:fs/promises';
import request from 'supertest';
import { Sequelize } from 'sequelize';
import { createApp } from '../../app/server/create-app.js';
import { getDb, query } from '../../app/server/db.js';
import { selectActiveMushroom, startGameRun } from '../../app/server/services/game-service.js';
import { readHomeBase, saveHomeBase } from '../../app/server/services/home-base-service.js';
import { createPlayer, earnMycelium } from './helpers.js';

const endpoint = '/api/home-base';
const lamp = { objectId: 'mushroom_lantern', col: 6, row: 1 };
const house = { objectId: 'mushroom_house', col: 7, row: 0 };
const save = (expectedRevision, placements) => ({ mapVersion: 2, expectedRevision, introduced: false, placements });

function api(app, login) {
  const auth = { 'x-session-key': login.session.sessionKey };
  return {
    get: (code = 200) => request(app).get(endpoint).set(auth).expect(code).then(r => r.body.data),
    put: body => request(app).put(endpoint).set(auth).send(body),
    bootstrap: () => request(app).get('/api/bootstrap').set(auth).expect(200).then(r => r.body.data)
  };
}

const cleanup = [];
test.after(async () => {
  for (const close of cleanup.reverse()) await close();
});
test.before(async () => {
  // Unlike :memory:, a file gives concurrent transactions distinct connections.
  const file = /^tmp\/playwright-e2e-\d+\.sqlite$/.test(process.env.SQLITE_STORAGE)
    ? process.env.SQLITE_STORAGE : join(process.env.TMPDIR || 'tmp', 'home-base-' + randomUUID() + '.sqlite');
  const env = {
    NODE_ENV: 'test-sqlite', DATABASE_URL: '', SQLITE_STORAGE: file,
    HOME_BASE_PILOT: '1', HOME_FIELD_ENABLED: 'true', HOME_FIELD_FORCE_FALLBACK: 'false',
    HOME_FIELD_RENDERER: 'phaser'
  };
  await writeFile(file, '', { flag: 'wx' });
  cleanup.push(() => rm(file));
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key];
    cleanup.push(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    process.env[key] = value;
  }
  // Start with the actual five-column pilot schema. sync() alone does not
  // add columns to existing tables.
  const legacy = new Sequelize({ dialect: 'sqlite', storage: file, logging: false });
  await legacy.query(`CREATE TABLE player_home_state (
    player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    map_version INTEGER NOT NULL, revision INTEGER NOT NULL,
    introduced BOOLEAN NOT NULL, placements_json TEXT NOT NULL)`);
  await legacy.close();
  const { sequelize } = await getDb();
  cleanup.push(() => sequelize.close());
});

test('[Req 15-B3/B5/B6] first reward → two tabs → move → re-login → store → rollback and recover', async t => {
  const app = (await createApp()).listen(Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 0), '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const login = await createPlayer({ telegramId: 912345 });
  const id = login.player.id;
  const one = api(app, login);
  const secondLogin = await createPlayer();
  const other = api(app, secondLogin);
  const empty = { mapVersion: 2, revision: 0, placements: [], introduced: false, level: 0 };
  await request(app).get(endpoint).expect(401);
  await request(app).put(endpoint).send(save(0, [lamp])).expect(401);
  await selectActiveMushroom(id, 'kirt');
  assert.deepEqual((await one.bootstrap()).homeBase, empty);
  await one.put(save(0, [lamp])).expect(403);

  // A real reward on another fighter unlocks the plot for Thalla.
  const run = await startGameRun(id, 'solo');
  await earnMycelium(id, run.id, 1);
  await selectActiveMushroom(id, 'thalla');
  const opened = await one.bootstrap();
  assert.deepEqual(opened.homeBase, { ...empty, level: 1 });
  assert.equal(opened.activeMushroomId, 'thalla');
  const progress = async () => (await query(
    `SELECT mushroom_id, mycelium, spore, currency_code, balance FROM player_mushrooms m
     JOIN players p ON p.id=m.player_id LEFT JOIN player_wallet_balances w ON w.player_id=p.id
     WHERE p.id=$1 ORDER BY mushroom_id, currency_code`, [id])).rows;
  const before = await progress();
  assert.ok(before.some(r => r.mushroom_id === 'kirt' && r.mycelium > 0));
  assert.ok(before.some(r => r.mushroom_id === 'thalla' && r.mycelium === 0));

  // Reject spoofing, malformed placements and unowned future items before any insert.
  const first = save(0, [lamp]);
  for (const body of [
    { ...first, playerId: secondLogin.player.id }, { ...first, level: 1 }, { ...first, mapVersion: 1 }, { ...first, mapVersion: 3 },
    { ...first, expectedRevision: '0' }, { ...first, introduced: 1 }, save(0, null),
    save(0, [lamp, lamp]), save(0, [house, { ...lamp, col: 8 }]), save(0, [{ ...lamp, col: -1 }]),
    save(0, [{ ...lamp, row: 0.1 }]), save(0, [{ ...lamp, objectId: 'oyster_bench' }]),
    save(0, [{ ...lamp, playerId: id }]), save(0, [{ ...lamp, col: 0, row: 0 }]),
    save(0, [{ ...house, row: 1 }]), save(0, [{ ...house, row: 3 }, { ...lamp, col: 7, row: 5 }])
  ]) await one.put(body).expect(400);
  assert.equal((await query('SELECT * FROM player_home_state')).rowCount, 0);

  const two = api(app, await createPlayer({ telegramId: 912345 }));
  async function race(revision, a, b) {
    const candidates = [a, b];
    const results = await Promise.all([one.put(save(revision, a)), two.put(save(revision, b))]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const winner = results.findIndex(r => r.status === 200);
    assert.equal(results[1 - winner].body.error, 'home_base_conflict');
    const expected = { mapVersion: 2, revision: revision + 1, level: 1, introduced: true, placements: candidates[winner] };
    assert.deepEqual(results[winner].body.data, expected);
    assert.deepEqual(await one.get(), expected);
    assert.deepEqual(await two.get(), expected);
  }
  await race(0, [lamp], [house]);
  await race(1, [lamp, house], [{ ...lamp, row: 0 }, house]);
  assert.deepEqual(await other.get(), empty);
  await other.put(save(2, [])).expect(403);
  // SQLite FAIL preserves the statement's changes until the enclosing transaction rolls back.
  const snapshotBeforeFailure = await one.get();
  await query(`CREATE TRIGGER reject_plot AFTER UPDATE ON player_home_state
    BEGIN SELECT RAISE(FAIL, 'test plot write failed'); END`);
  await one.put(save(2, [])).expect(500);
  await query('DROP TRIGGER reject_plot');
  assert.deepEqual(await two.get(), snapshotBeforeFailure);
  const moved = (await one.put(save(2, [{ ...house, col: 0, row: 7 }, { ...lamp, col: 11, row: 9 }])).expect(200)).body.data;
  assert.equal(moved.revision, 3);
  assert.deepEqual((await api(app, await createPlayer({ telegramId: 912345 })).bootstrap()).homeBase, moved);
  await two.put(save(2, [])).expect(409);
  assert.deepEqual(await two.get(), moved);

  // A rollback must hide both endpoints and preserve the old record.
  for (const [key, value] of Object.entries({
    HOME_BASE_PILOT: '0', HOME_FIELD_ENABLED: 'false', HOME_FIELD_FORCE_FALLBACK: 'true', HOME_FIELD_RENDERER: 'other'
  })) {
    const old = process.env[key];
    process.env[key] = value;
    assert.equal('homeBase' in await one.bootstrap(), false);
    await one.get(403);
    await one.put(save(3, [])).expect(403);
    process.env[key] = old;
    assert.deepEqual(await one.get(), moved);
  }

  // Simulate a future map and malformed storage. No empty fallback writes.
  for (const change of ['map_version=3', "map_version=2, placements_json='{'", "placements_json='[{}]'"]) {
    await query('UPDATE player_home_state SET ' + change + ' WHERE player_id=$1', [id]);
    const snapshot = await one.bootstrap();
    assert.equal(snapshot.activeMushroomId, 'thalla');
    assert.equal('homeBase' in snapshot, false);
    await one.get(409);
    await one.put(save(3, [])).expect(409);
  }
  await query('UPDATE player_home_state SET placements_json=$1 WHERE player_id=$2', [JSON.stringify(moved.placements), id]);
  assert.deepEqual(await one.get(), moved);
  await one.put(save(3, [])).expect(200);
  assert.deepEqual(await two.get(), { ...empty, introduced: true, level: 1, revision: 4 });
  // Existing player exactly at the boundary, skipping the hint without placing an item.
  await selectActiveMushroom(secondLogin.player.id, 'thalla');
  await query('UPDATE player_mushrooms SET mycelium=1 WHERE player_id=$1 AND mushroom_id=$2',
    [secondLogin.player.id, 'thalla']);
  await other.put({ ...save(0, []), introduced: true }).expect(200);
  assert.deepEqual(await other.get(), { ...empty, introduced: true, level: 1, revision: 1 });
  // An old account opens through the public API without a silent write.
  const legacy = JSON.stringify([{ ...house, col: 1 }, { ...lamp, col: 0 }]);
  await query('UPDATE player_home_state SET map_version=1, placements_json=$1 WHERE player_id=$2',
    [legacy, secondLogin.player.id]);
  const converted = { ...empty, introduced: true, level: 1, revision: 1, placements: [house, lamp] };
  assert.deepEqual((await other.bootstrap()).homeBase, converted);
  assert.deepEqual(await other.get(), converted);
  await other.put({ ...save(1, []), mapVersion: 1 }).expect(400);
  const old = await query('SELECT map_version, placements_json, v1_backup_json FROM player_home_state WHERE player_id=$1',
    [secondLogin.player.id]);
  assert.deepEqual(old.rows, [{ map_version: 1, placements_json: legacy, v1_backup_json: null }]);
  await other.put(save(1, [house])).expect(200);
  assert.deepEqual(await other.get(), { ...converted, revision: 2, placements: [house] });
  assert.equal((await one.get()).revision, 4);
  assert.deepEqual(await progress(), before);
});

test('[Req 15-B6/B7] reopen a v1 estate, preserve the bench, edit once, roll back and restore', async () => {
  const login = await createPlayer();
  const id = login.player.id;
  await selectActiveMushroom(id, 'thalla');
  const run = await startGameRun(id, 'solo');
  await earnMycelium(id, run.id, 1);
  const offer = { id: 'oyster_bench', owned: true, price: 5, balance: 0 };
  const owned = [offer.id];
  const shop = { inventory: async () => ({ owned, offer }) };
  const read = () => readHomeBase(id, undefined, shop);
  const row = async () => (await query('SELECT * FROM player_home_state WHERE player_id=$1', [id])).rows[0];
  const replace = placements => query('UPDATE player_home_state SET placements_json=$1 WHERE player_id=$2',
    [JSON.stringify(placements, null, 2), id]);
  await query(`INSERT INTO player_home_state (player_id, map_version, revision, introduced, placements_json)
    VALUES ($1,1,7,false,'[]')`, [id]);
  const start = { level: 1, revision: 7, introduced: false, placements: [], mapVersion: 2, owned, offer };
  assert.deepEqual(await read(), start);
  await query('UPDATE player_home_state SET introduced=true WHERE player_id=$1', [id]);

  // Enumerate all v1 layouts, including stock-only, partial and full plots.
  const sites = Array.from({ length: 8 }, (_, i) => ({ col: i % 4, row: Math.floor(i / 4) }));
  let count = 0;
  for (const home of [null, { ...house, col: 0 }, { ...house, col: 1 }]) {
    const free = [null, ...sites.filter(p => !home || p.col < home.col || p.col >= home.col + 3)];
    for (const a of free) for (const b of free) {
      if (a && a === b) continue;
      const placed = [a && { objectId: lamp.objectId, ...a }, home, b && { objectId: offer.id, ...b }].filter(Boolean);
      await replace(placed);
      const before = await row();
      assert.deepEqual(await read(), { ...start, introduced: true, placements: placed.map(p => ({ ...p, col: p.col + 6 })) });
      assert.deepEqual(await row(), before);
      count++;
    }
  }
  assert.equal(count, 87);

  // Invalid old data must not accidentally become valid in the wider grid.
  const home = { ...house, col: 0 };
  for (const invalid of [[{ ...lamp, col: 4 }], [{ ...house, col: 2 }], [home, { ...lamp, col: 2 }],
    [{ ...lamp, col: 0, row: 3 }], [{ ...lamp, col: 1, extra: true }], [null]]) {
    await replace(invalid);
    const before = await row();
    await assert.rejects(read(), /home_base_unreadable/);
    await assert.rejects(saveHomeBase(id, save(7, []), shop), /home_base_unreadable/);
    assert.deepEqual(await row(), before);
  }

  const bench = { objectId: offer.id, col: 3, row: 0 };
  await replace([home, bench, { ...lamp, col: 3 }]);
  const original = await row();
  assert.equal(original.map_version, 1);
  assert.equal(original.v1_backup_json, null);
  await assert.rejects(readHomeBase(id), /home_base_unreadable/);
  await assert.rejects(readHomeBase(id, undefined, { inventory: async () => ({ owned: [] }) }),
    /home_base_unreadable/);
  const moved = [{ ...house, col: 0, row: 8 }, { ...bench, col: 11, row: 9 }, lamp];
  await assert.rejects(saveHomeBase(id, save(6, moved), shop), /home_base_conflict/);
  await query(`CREATE TRIGGER reject_conversion AFTER UPDATE ON player_home_state
    BEGIN SELECT RAISE(FAIL, 'test conversion failure'); END`);
  await assert.rejects(saveHomeBase(id, save(7, moved), shop), err => /test conversion failure/.test(err.parent?.message));
  await query('DROP TRIGGER reject_conversion');
  await query(`CREATE TRIGGER skip_conversion BEFORE UPDATE ON player_home_state
    BEGIN SELECT RAISE(IGNORE); END`);
  await assert.rejects(saveHomeBase(id, save(7, moved), shop), /home_base_conflict/);
  await query('DROP TRIGGER skip_conversion');
  assert.deepEqual(await row(), original);

  const first = await saveHomeBase(id, save(7, moved), shop);
  assert.deepEqual(first, { ...start, introduced: true, revision: 8, placements: moved });
  await assert.rejects(saveHomeBase(id, save(7, []), shop), /home_base_conflict/);
  const backup = (await row()).v1_backup_json;
  assert.deepEqual(JSON.parse(backup), { revision: 7, introduced: true, placements_json: original.placements_json });
  const next = await saveHomeBase(id, save(8, moved.slice(0, 2)), shop);
  const stored = await row();
  assert.equal(stored.map_version, 2);
  assert.equal(stored.v1_backup_json, backup);
  process.env.HOME_BASE_PILOT = '0';
  try {
    await assert.rejects(read(), /home_base_disabled/);
    await assert.rejects(saveHomeBase(id, save(9, []), shop), /home_base_disabled/);
    assert.deepEqual(await row(), stored);
  } finally {
    process.env.HOME_BASE_PILOT = '1';
  }
  assert.deepEqual(await read(), next);
});

test('[Req 15-B2/B3/B6/B7] delist a bench, keep the yard, reject spoofed rights and a closed fence', async t => {
  const owner = await createPlayer();
  const visitor = await createPlayer();
  for (const { player: { id } } of [owner, visitor]) {
    await selectActiveMushroom(id, 'thalla');
    const run = await startGameRun(id, 'solo');
    await earnMycelium(id, run.id, 1);
  }
  // Test-only snapshots, including two obstacles without inventory grants.
  let listed = true;
  let rights = [benchId];
  const shop = {
    mount() {},
    async inventory(id) {
      const owned = id === owner.player.id ? rights : [];
      const offer = { id: benchId, owned: owned.includes(benchId), price: 5, balance: 0 };
      return listed ? { owned, offer } : { owned };
    }
  };
  const app = (await createApp({ testHomeShop: shop })).listen(Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 0), '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const one = api(app, owner);
  const other = api(app, visitor);
  const unowned = async (client, body) => {
    const result = await client.put(body).expect(403);
    assert.equal(result.body.error, 'home_base_unowned');
  };
  await unowned(one, save(0, yard));
  await unowned(other, save(0, [yard[2]]));
  await other.put({ ...save(0, yard), owned: [benchId, moss] }).expect(400);
  await other.put({ ...save(0, yard), offer: { id: moss, owned: true } }).expect(400);
  await other.put(save(0, [{ ...yard[3], owned: true }])).expect(400);
  assert.equal((await other.get()).revision, 0);
  await one.put(save(0, yard.slice(0, 3))).expect(200);
  listed = false;
  const hidden = (await one.bootstrap()).homeBase;
  assert.equal('offer' in hidden, false);
  assert.deepEqual(hidden.owned, [benchId]);
  assert.deepEqual(hidden.placements, yard.slice(0, 3));
  await one.put(save(1, yard.slice(0, 2))).expect(200);
  assert.deepEqual((await one.get()).owned, [benchId]);
  rights = [benchId, moss];
  await one.put(save(2, yard)).expect(200);
  await one.put(save(2, [])).expect(409);
  await unowned(other, save(0, yard));
  assert.deepEqual((await one.bootstrap()).homeBase.placements, yard);
  await one.put(save(3, [yard[3], { ...yard[3], objectId: benchId }])).expect(400);
  rights = [...expandedIds, moss];
  let revision = 3;
  for (const opened of openings) {
    const before = await one.get();
    const result = await one.put(save(revision, fence)).expect(400);
    assert.equal(result.body.error, 'blocked_path');
    assert.deepEqual(await one.get(), before);
    await one.put(save(revision++, opened)).expect(200);
    assert.deepEqual((await one.bootstrap()).homeBase.placements, opened);
  }
});
