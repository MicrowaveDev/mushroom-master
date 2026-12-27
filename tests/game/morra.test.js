import test from 'node:test';
import assert from 'node:assert/strict';
import { getDb, query } from '../../app/server/db.js';
import { migrateMorra, readMorraSnapshot } from '../../app/server/lib/morra.js';
import { getMushroomById, portraitUrl } from '../../app/server/game-data.js';
import { selectActiveMushroom } from '../../app/server/services/game-service.js';
import { freshDb, bootRun } from './helpers.js';

test('Morra keeps legacy progression, active run and equipped portrait across restarts', async () => {
  await freshDb();
  const { playerId, run } = await bootRun({ mushroomId: 'morga' });
  const { sequelize } = await getDb();
  const one = async sql => (await query(sql, [playerId])).rows[0];
  const selection = 'SELECT mushroom_id FROM player_active_character WHERE player_id = $1';
  assert.equal((await one(selection)).mushroom_id, 'morra');
  for (const table of ['player_mushrooms', 'player_active_character', 'game_run_players']) {
    await query(`UPDATE ${table} SET mushroom_id = 'morga' WHERE player_id = $1 AND mushroom_id = 'morra'`, [playerId]);
  }
  await query("UPDATE player_mushrooms SET mycelium = 431 WHERE player_id = $1 AND mushroom_id = 'morga'", [playerId]);
  await query(`INSERT INTO player_equipped_assets
    (id, player_id, slot, target_type, target_id, asset_id, equipped_at)
    VALUES ('legacy', $1, 'portrait', 'character', 'morga', 'portrait.morga.default', '2026-01-01')`, [playerId]);
  await migrateMorra(sequelize);
  await migrateMorra(sequelize);
  assert.equal((await one(selection)).mushroom_id, 'morra');
  assert.equal((await one("SELECT mycelium FROM player_mushrooms WHERE player_id=$1 AND mushroom_id='morra'")).mycelium, 431);
  assert.equal((await one("SELECT game_run_id FROM game_run_players WHERE player_id=$1 AND mushroom_id='morra'")).game_run_id, run.id);
  assert.equal((await one("SELECT asset_id FROM player_equipped_assets WHERE player_id=$1 AND target_id='morra' AND id='legacy'")).asset_id, 'portrait.morra.default');
  await selectActiveMushroom(playerId, 'morga');
  assert.equal((await one(selection)).mushroom_id, 'morra');
  assert.equal(getMushroomById('morga').name.ru, 'Морра');
  assert.match(portraitUrl('morga'), /^\/portraits\/morra\//);
  await query("INSERT INTO player_mushrooms (player_id,mushroom_id,mycelium) VALUES ($1,'morga',78)", [playerId]);
  await assert.rejects(migrateMorra(sequelize), /unique|validation/i);
  assert.equal((await one("SELECT mycelium FROM player_mushrooms WHERE player_id=$1 AND mushroom_id='morga'")).mycelium,78);
  assert.equal((await one("SELECT mycelium FROM player_mushrooms WHERE player_id=$1 AND mushroom_id='morra'")).mycelium,431);
});

test('Old replays keep item IDs and player names when adapting character fields', () => {
  const snapshot = { name:'morga', mushroomId:'morga', imagePath:'/portraits/morga/default.png?v=1',
    state: { left:{ mushroomId:'morga' } }, items:[{id:'morga_flash_seed'}] };
  assert.deepEqual(readMorraSnapshot(snapshot), { name:'morga', mushroomId:'morra',
    imagePath:'/portraits/morra/default.png?v=1', state:{left:{mushroomId:'morra'}}, items:[{id:'morga_flash_seed'}] });
});
