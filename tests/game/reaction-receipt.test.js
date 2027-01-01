import test from 'node:test';
import assert from 'node:assert/strict';
import { query } from '../../app/server/db.js';
import { reactionStore, sweepReactions } from '../../app/server/services/battle-reactions.js';
import { runRuntimeService } from '../../app/server/services/run-runtime-service.js';
import { selectActiveMushroom, simulateBattle } from '../../app/server/services/game-service.js';
import { bootRun, freshDb, seedRunLoadout } from './helpers.js';

test('[Req 6-M] retry a pilot round without an eligible strike after opting out', async t => {
  await freshDb();
  const { playerId, run } = await bootRun({ mushroomId: 'lomie' });
  const ready = input => runRuntimeService.resolveRound(playerId, run.id, input);
  const rating = async () => (await query('SELECT rating, rated_battle_count FROM players WHERE id = $1', [playerId])).rows[0];
  const before = await rating();
  const pilot = { reactions: true, roundNumber: 1 };

  // No suitable strike. A completed rated battle must still have a receipt.
  const enabled = t.mock.method(reactionStore, 'enabled', () => true);
  t.mock.method(reactionStore, 'select', () => null);
  const result = await ready(pilot);
  assert.equal(result.battle.ratedScope, 'one_sided');
  assert.equal(result.currentRound, 2);
  assert.deepEqual(await rating(), { rating: result.lastRound.ratingAfter, rated_battle_count: before.rated_battle_count + 1 });

  // The response was lost. Retry after the flag changed, then try a new opt-in.
  enabled.mock.mockImplementation(() => false);
  assert.deepEqual(await ready(pilot), result);
  await assert.rejects(ready({ ...pilot, roundNumber: 2 }), /disabled/);
  const rounds = await query('SELECT battle_id FROM game_rounds WHERE game_run_id = $1', [run.id]);
  assert.deepEqual(rounds.rows, [{ battle_id: result.battle.id }]);
  assert.deepEqual(await rating(), { rating: result.lastRound.ratingAfter, rated_battle_count: before.rated_battle_count + 1 });

  // Explicit automatic play on the next round also counts exactly once.
  const automatic = await ready({ roundNumber: 2 });
  assert.equal(automatic.lastRound.roundNumber, 2);
  assert.equal(automatic.battle.ratedScope, 'one_sided');
  assert.equal((await rating()).rated_battle_count, before.rated_battle_count + 2);
});

test('[Req 6-M] a disconnected pilot round settles on its original hero after shutdown of the pilot', async t => {
  await freshDb();
  const { playerId, run } = await bootRun({ mushroomId: 'axilin' });
  await seedRunLoadout(playerId, run.id, [0, 1, 2].map(x => ({ artifactId: 'sporeblade', x, y: 0 })));
  const prior = process.env.BATTLE_REACTIONS;
  t.after(() => {
    if (prior == null) delete process.env.BATTLE_REACTIONS;
    else process.env.BATTLE_REACTIONS = prior;
  });
  process.env.BATTLE_REACTIONS = '1';
  const ready = input => runRuntimeService.resolveRound(playerId, run.id, input);
  const { pendingReaction } = await ready({ reactions: true, roundNumber: 1 });
  assert.ok(pendingReaction);
  await assert.rejects(runRuntimeService.refreshShop(playerId, run.id), /reaction pending/);

  // The hero selection changes in another tab. The first client never opens the window.
  await selectActiveMushroom(playerId, 'thalla');
  process.env.BATTLE_REACTIONS = '0';
  await sweepReactions(runRuntimeService.resolveRound, { error: assert.fail });
  const rows = await query('SELECT battle_id FROM game_rounds WHERE game_run_id = $1', [run.id]);
  assert.equal(rows.rowCount, 1);

  // A later reload must see the original fallback, even if reactions are enabled again.
  process.env.BATTLE_REACTIONS = '1';
  const result = await ready({ reactionId: pendingReaction.id, action: 'resume' });
  assert.equal(result.battle.id, rows.rows[0].battle_id);
  assert.equal(result.lastRound.mushroomId, 'axilin');
  const normal = simulateBattle(result.battle.snapshots, result.battle.battleSeed);
  assert.deepEqual(result.battle.events, JSON.parse(JSON.stringify(normal.events)));
});

test('[Req 6-M] a background read joins the in-progress development database reset', async () => {
  const { getDb, resetDb } = await import('../../app/server/db.js');
  await freshDb();
  const [reset, reader] = await Promise.all([resetDb(), getDb()]);
  assert.equal(reset.sequelize, reader.sequelize);
  assert.equal((await query('SELECT * FROM battle_reactions')).rowCount, 0);
});
