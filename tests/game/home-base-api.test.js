import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import request from 'supertest';
import { createApp } from '../../app/server/create-app.js';
import { getDb, query } from '../../app/server/db.js';
import { selectActiveMushroom, startGameRun } from '../../app/server/services/game-service.js';
import { createPlayer, earnMycelium } from './helpers.js';

const endpoint = '/api/home-base';
const lamp = { objectId: 'mushroom_lantern', col: 0, row: 1 };
const house = { objectId: 'mushroom_house', col: 1, row: 0 };
const save = (expectedRevision, placements) => ({ mapVersion: 1, expectedRevision, introduced: false, placements });

function api(app, login) {
  const auth = { 'x-session-key': login.session.sessionKey };
  return {
    get: (code = 200) => request(app).get(endpoint).set(auth).expect(code).then(r => r.body.data),
    put: body => request(app).put(endpoint).set(auth).send(body),
    bootstrap: () => request(app).get('/api/bootstrap').set(auth).expect(200).then(r => r.body.data)
  };
}

async function setup(t) {
  // Unlike :memory:, a file gives concurrent transactions distinct connections.
  const file = /^tmp\/playwright-e2e-\d+\.sqlite$/.test(process.env.SQLITE_STORAGE)
    ? process.env.SQLITE_STORAGE : 'tmp/home-base-' + randomUUID() + '.sqlite';
  const env = {
    NODE_ENV: 'test-sqlite', DATABASE_URL: '', SQLITE_STORAGE: file,
    HOME_BASE_PILOT: '1', HOME_FIELD_ENABLED: 'true', HOME_FIELD_FORCE_FALLBACK: 'false',
    HOME_FIELD_RENDERER: 'phaser'
  };
  await writeFile(file, '', { flag: 'wx' });
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key];
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    process.env[key] = value;
  }
  const { sequelize } = await getDb();
  t.after(async () => {
    await sequelize.close();
    await rm(file);
  });
  const app = await createApp();
  const server = app.listen(Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 0), '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return server;
}

test('BASE-2: first reward → two tabs → move → re-login → store → rollback and recover', async t => {
  const app = await setup(t);
  const login = await createPlayer({ telegramId: 912345 });
  const id = login.player.id;
  const one = api(app, login);
  const secondLogin = await createPlayer();
  const other = api(app, secondLogin);
  const empty = { mapVersion: 1, revision: 0, placements: [], introduced: false, level: 0 };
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
    { ...first, playerId: secondLogin.player.id }, { ...first, level: 1 }, { ...first, mapVersion: 2 },
    { ...first, expectedRevision: '0' }, { ...first, introduced: 1 }, save(0, null),
    save(0, [lamp, lamp]), save(0, [house, { ...lamp, col: 2 }]), save(0, [{ ...lamp, col: -1 }]),
    save(0, [{ ...lamp, row: 0.1 }]), save(0, [{ ...lamp, objectId: 'oyster_bench' }]),
    save(0, [{ ...lamp, playerId: id }])
  ]) await one.put(body).expect(400);
  assert.equal((await query('SELECT * FROM player_home_state')).rowCount, 0);

  const two = api(app, await createPlayer({ telegramId: 912345 }));
  async function race(revision, a, b) {
    const candidates = [a, b];
    const results = await Promise.all([one.put(save(revision, a)), two.put(save(revision, b))]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const winner = results.findIndex(r => r.status === 200);
    assert.equal(results[1 - winner].body.error, 'home_base_conflict');
    const expected = { mapVersion: 1, revision: revision + 1, level: 1, introduced: true, placements: candidates[winner] };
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
  const moved = (await one.put(save(2, [{ ...house, col: 0 }, { ...lamp, col: 3 }])).expect(200)).body.data;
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
  for (const change of ['map_version=2', "map_version=1, placements_json='{'", "placements_json='[{}]'"]) {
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
  assert.equal((await one.get()).revision, 4);
  assert.deepEqual(await progress(), before);
});
