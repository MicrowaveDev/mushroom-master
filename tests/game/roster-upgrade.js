// Separate processes exercise actual startup migrations and persisted sessions.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { authenticateRequest } from '../../app/server/auth.js';
import { getDb, query } from '../../app/server/db.js';
import { mushrooms } from '../../app/server/game-data.js';
import { shuffleWithRng } from '../../app/server/services/battle-engine.js';
import { createRng } from '../../app/server/lib/utils.js';
import { getPlayerState, resolveRound, selectActiveMushroom, startGameRun, switchPortrait } from '../../app/server/services/game-service.js';
import { grantCurrencyForPlayer } from '../../app/server/services/wallet-service.js';
import { purchaseAsset, portraitAssetId } from '../../app/server/services/asset-service.js';
import { createPlayer } from './helpers.js';

const [, , phase, dir] = process.argv;
const file = join(dir, 'session.json');
assert.equal(process.env.DATABASE_URL, '');
assert.equal(process.env.SQLITE_STORAGE, join(dir, 'profile.sqlite'));
const ids = mushrooms.map(m => m.id);
const added = ids.at(-1);
const oldCycle = ['dalamar', 'kirt', 'morra', 'lomie', 'axilin'];
const newCycle = shuffleWithRng(ids.filter(id => id !== 'thalla'),
  createRng('run_00000000000040008000000000000002:ghost-order'));

async function start(playerId, n) {
  const uuid = crypto.randomUUID;
  crypto.randomUUID = () => {
    crypto.randomUUID = uuid;
    return '00000000-0000-4000-8000-00000000000' + n;
  };
  const run = await startGameRun(playerId, 'solo');
  assert.equal(run.id, 'run_0000000000004000800000000000000' + n);
  await query('UPDATE game_run_players SET lives_remaining = 9 WHERE game_run_id = $1', [run.id]);
  return run.id;
}

async function preserved() {
  const tables = ['players', 'player_mushrooms', 'player_active_character', 'player_wallet_balances',
    'player_asset_instances', 'player_equipped_assets', 'game_run_players', 'game_run_loadout_items', 'game_run_shop_states'];
  const state = {};
  for (const table of tables) {
    const { rows } = await query('SELECT * FROM ' + table + ' ORDER BY 1, 2');
    state[table] = table === 'player_mushrooms' ? rows.filter(r => r.mushroom_id !== added)
      : table === 'player_equipped_assets' ? rows.filter(r => r.target_id !== added) : rows;
  }
  return state;
}

async function round(playerId, runId, expected, donor = null) {
  const { lastRound } = await resolveRound(playerId, runId);
  const { rows } = await query('SELECT side, mushroom_id, player_id FROM battle_snapshots WHERE battle_id = $1 ORDER BY side', [lastRound.battleId]);
  assert.equal(rows[0].mushroom_id, 'thalla');
  assert.equal(rows[1].mushroom_id, expected, runId + ' round ' + lastRound.roundNumber);
  assert.equal(rows[1].player_id, donor);
  return lastRound.rewards.mycelium;
}

async function seed() {
  const { player: { id }, session } = await createPlayer();
  await selectActiveMushroom(id, 'thalla');
  await grantCurrencyForPlayer({ playerId: id, amount: 700, reason: 'test', sourceType: 'test', sourceId: 'upgrade' });
  await purchaseAsset(id, portraitAssetId('thalla', '1'));
  await switchPortrait(id, 'thalla', '1');
  const old = await start(id, 1);
  await query('UPDATE game_runs SET ghost_roster_json = NULL WHERE id = $1', [old]);
  await round(id, old, oldCycle[0]);
  writeFileSync(file, JSON.stringify({ id, session, old }));
}

async function makeLegacyProfile() {
  const { id, session, old } = JSON.parse(readFileSync(file));
  await query('DELETE FROM player_equipped_assets WHERE player_id = $1 AND target_id = $2', [id, added]);
  await query('DELETE FROM player_mushrooms WHERE player_id = $1 AND mushroom_id = $2', [id, added]);
  await query('ALTER TABLE game_runs DROP COLUMN ghost_roster_json');
  writeFileSync(file, JSON.stringify({ id, session, old, before: await preserved() }));
}

async function resume() {
  const data = JSON.parse(readFileSync(file));
  const { id, session, old, before } = data;
  const { rows } = await query('SELECT ghost_roster_json FROM game_runs WHERE id = $1', [old]);
  assert.equal(rows[0].ghost_roster_json, null);
  const req = { header: key => key === 'x-session-key' ? session.sessionKey : undefined };
  await authenticateRequest(req, {}, () => {});
  assert.equal(req.session.id, session.id);
  assert.equal(req.user.id, id);
  const state = await getPlayerState(id);
  assert.deepEqual(Object.keys(state.progression).sort(), [...ids].sort());
  if (phase !== 'resume') {
    assert.deepEqual(JSON.parse(JSON.stringify(await preserved())), before);
    assert.equal(state.activeMushroomId, 'thalla');
    assert.equal(state.progression.thalla.activePortrait, '1');
    assert.ok(state.progression.thalla.mycelium > 0);
    const fresh = state.progression[added];
    assert.equal(fresh.mycelium, 0);
    assert.equal(fresh.activePreset, 'default');
    assert.equal(fresh.activePortrait, 'default');
    assert.ok(fresh.portraits[0].unlocked);
    assert.ok(fresh.activePortraitUrl.includes('/' + added + '/default'));
    if (phase === 'upgrade') return;

    await selectActiveMushroom(id, added);
    const parallel = await startGameRun(id, 'solo');
    const xp = await round(id, old, oldCycle[1]);
    const after = await getPlayerState(id);
    assert.equal(after.progression.thalla.mycelium, state.progression.thalla.mycelium + xp);
    assert.equal(after.progression[added].mycelium, 0);
    for (const target of [...oldCycle.slice(2), ...oldCycle.slice(0, 4)]) await round(id, old, target);
    const { lastRound } = await resolveRound(id, parallel.id);
    assert.ok(lastRound.rewards.mycelium > 0);
    assert.equal((await getPlayerState(id)).progression[added].mycelium, lastRound.rewards.mycelium);

    const donor = (await createPlayer({ telegramId: 999777 })).player.id;
    await selectActiveMushroom(donor, newCycle[0]);
    const source = await startGameRun(donor, 'solo');
    await resolveRound(donor, source.id);
    await selectActiveMushroom(donor, 'thalla');
    await selectActiveMushroom(id, 'thalla');
    data.next = await start(id, 2);
    const { rows } = await query('SELECT ghost_roster_json FROM game_runs WHERE id = $1', [data.next]);
    assert.deepEqual(JSON.parse(rows[0].ghost_roster_json), ids);
    await round(id, data.next, newCycle[0], donor);
    data.cycle = newCycle;
    writeFileSync(file, JSON.stringify(data));
    return;
  }
  await selectActiveMushroom(id, added);
  for (const target of [...data.cycle.slice(1), data.cycle[0]]) await round(id, data.next, target);
}

const { sequelize } = await getDb();
try {
  if (phase === 'prepare') await seed();
  else if (phase === 'seed') await makeLegacyProfile();
  else await resume();
  console.log(phase, sequelize.getDialect(), ids, 'PASS');
} finally {
  await sequelize.close();
}
