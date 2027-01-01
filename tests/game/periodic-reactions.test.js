import test from 'node:test';
import assert from 'node:assert/strict';
import { query } from '../../app/server/db.js';
import { runRuntimeService } from '../../app/server/services/run-runtime-service.js';
import { sweepReactions } from '../../app/server/services/battle-reactions.js';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import { bootRun, freshDb, seedRunLoadout, getCoins } from './helpers.js';

async function setup(t) {
  await freshDb();
  const { playerId, run } = await bootRun({ mushroomId: 'lomie' });
  const ghost = await bootRun({ mushroomId: 'thalla' });
  await query('UPDATE game_runs SET ghost_roster_json=$1 WHERE id=$2', [JSON.stringify(['lomie','thalla']), run.id]);
  for (const [id, runId] of [[playerId, run.id], [ghost.playerId, ghost.run.id]]) {
    await seedRunLoadout(id, runId, [0,1,2].map(x => ({ artifactId: 'loam_scale', x, y: 0 })));
  }
  const clock = { now: Date.now() };
  t.mock.method(Date, 'now', () => clock.now);
  const ready = input => runRuntimeService.resolveRound(playerId, run.id, input);
  const start = { reactions: true, periodic: true, roundNumber: 1 };
  const { pendingReaction: first } = await ready(start);
  const read = async () => JSON.parse((await query('SELECT state_json FROM battle_reactions WHERE id=$1', [first.id])).rows[0].state_json);
  const progress = async () => ({
    coins: await getCoins(run.id, playerId),
    rewards: (await query("SELECT delta FROM player_wallet_transactions WHERE player_id=$1 AND reason='run_round_reward'", [playerId])).rows,
    mycelium: (await query("SELECT mycelium FROM player_mushrooms WHERE player_id=$1 AND mushroom_id='lomie'", [playerId])).rows[0].mycelium,
    rounds: (await query('SELECT battle_id FROM game_rounds WHERE game_run_id=$1', [run.id])).rows.length,
    rated: (await query('SELECT rated_battle_count FROM players WHERE id=$1', [playerId])).rows[0].rated_battle_count
  });
  const send = (window, action, input) => ready({ reactionId: first.id, windowId: window.windowId, action, input });
  return { first, read, progress, send, clock, restart: () => ready(start) };
}

test('[Req 6-M, 10-A] four ordered windows, stale requests, last millisecond answer and one reward', async t => {
  const { first, read, progress, send, clock, restart } = await setup(t);
  const before = await progress();
  const { schedule, spreadLongBattles } = await read();
  assert.equal(spreadLongBattles, true);
  let current = first;
  let previous = [];
  const reactions = [];
  for (let i = 0; i < 4; i++) {
    assert.equal(current.battle.events.length, current.eventIndex);
    assert.deepEqual(current.battle.events.slice(0, previous.length), previous);
    assert.deepEqual(current.sequence, []);
    assert.equal(current.battle.winnerSide, undefined);
    assert.equal(current.battle.battleSeed, undefined);
    assert.equal((await restart()).pendingReaction.windowId, current.windowId);
    assert.deepEqual((await read()).schedule, schedule);
    assert.deepEqual(await progress(), before);
    await assert.rejects(send(current, 'answer', []), /not opened/);
    const opened = (await send(current, 'open')).pendingReaction;
    assert.equal(opened.expiresAt, clock.now + 5650);
    clock.now += 5649;
    assert.equal((await send(current, 'open')).pendingReaction.expiresAt, opened.expiresAt);
    const { eventIndex, kind } = opened;
    reactions.push({ eventIndex, kind });
    const result = await send(current, 'answer', opened.sequence);
    const retry = await send(current, 'answer', opened.sequence);
    previous = current.battle.events;
    if (i < 3) {
      assert.notEqual(current.windowId, result.pendingReaction.windowId);
      assert.equal(retry.pendingReaction.windowId, result.pendingReaction.windowId);
      assert.equal((await send(current, 'auto')).pendingReaction.expiresAt, null);
      current = result.pendingReaction;
      assert.equal(current.startIndex, eventIndex);
      assert.equal(current.battle.events[eventIndex].reaction.kind, kind);
    } else {
      const { battle } = result;
      assert.equal(battle.events.filter(e => e.reaction).length, 4);
      assert.deepEqual(battle.events, JSON.parse(JSON.stringify(simulateBattle(battle.snapshots, battle.battleSeed, { reactions }).events)));
      assert.equal(retry.battle.id, battle.id);
      const after = await progress();
      assert.equal(after.rounds, 1);
      assert.equal(after.rewards.length, 1);
      assert.ok(after.mycelium > before.mycelium);
      assert.equal(after.rated, before.rated + 1);
      assert.equal((await restart()).battle.id, battle.id);
      assert.deepEqual(await progress(), after);
      assert.deepEqual((await read()).windows.map(w => w.outcome), Array(4).fill('success'));
    }
  }
});

test('[Req 6-M] wrong and late answers leave damage unchanged through the fourth window', async t => {
  const { first, send, read, clock } = await setup(t);
  let current = first;
  for (const action of ['timeout','answer','timeout']) {
    await send(current,'open');
    current = (await send(current,action,[])).pendingReaction;
    assert.ok(current);
  }
  const opened = (await send(current,'open')).pendingReaction;
  clock.now = opened.expiresAt;
  const late = await send(current,'answer',opened.sequence);
  assert.ok(!late.battle.events.some(e => e.reaction));
  assert.deepEqual((await read()).windows.map(w => w.outcome), ['timeout','wrong','timeout','timeout']);
});

test('[Req 6-M, 10-A] paused prefix renews without opening, disconnected input settles through the sweeper', async t => {
  const { first, read, send, clock, progress } = await setup(t);
  const sweep = () => sweepReactions(runRuntimeService.resolveRound, { error: assert.fail });
  clock.now += 110000;
  await send(first,'keepalive');
  clock.now += 110000;
  await sweep();
  assert.equal((await read()).expiresAt, null);
  const opened = (await send(first, 'open')).pendingReaction;
  clock.now = opened.expiresAt;
  await sweep();
  const next = (await send(first, 'resume')).pendingReaction;
  assert.notEqual(first.windowId, next.windowId);
  assert.equal(next.expiresAt, null);
  clock.now += 120001;
  await sweep();
  await sweep();
  assert.equal((await progress()).rounds, 1);
  assert.equal((await progress()).rated, 1);
  assert.ok((await send(first,'resume')).battle);
  assert.deepEqual((await read()).windows.map(w => w.outcome), ['timeout','automatic']);
});

test('[Req 6-M] answer the third prompt after two expiries and settle the round once', async t => {
  const { first, read, send, clock } = await setup(t);
  const a = (await send(first, 'open')).pendingReaction;
  clock.now = a.expiresAt;
  const second = (await send(a, 'resume')).pendingReaction;
  const b = (await send(second, 'open')).pendingReaction;
  clock.now = b.expiresAt;
  const third = (await send(b, 'resume')).pendingReaction;
  assert.deepEqual(third.sequence, []);
  assert.equal(third.expiresAt, null);
  assert.equal((await send(b, 'timeout')).pendingReaction.windowId, third.windowId);
  const c = (await send(third, 'open')).pendingReaction;
  const fourth = (await send(c, 'answer', c.sequence)).pendingReaction;
  const { battle } = await send(fourth, 'auto');
  assert.equal(battle.events[c.eventIndex].reaction.kind, c.kind);
  assert.equal((await send(c, 'answer', c.sequence)).battle.id, battle.id);
  assert.deepEqual((await read()).windows.map(w => w.outcome), ['timeout','timeout','success','automatic']);
});
