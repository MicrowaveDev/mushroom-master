import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../app/server/create-app.js';
import { query } from '../../app/server/db.js';
import { selectActiveMushroom, startGameRun, simulateBattle } from '../../app/server/services/game-service.js';
import { freshDb, createPlayer, seedRunLoadout } from './helpers.js';

test('[Req 6-M] solo reaction survives reconnect, two tabs settle once and expiry restores ordinary damage', async t => {
  const previous = process.env.BATTLE_REACTIONS;
  t.after(() => {
    if (previous == null) delete process.env.BATTLE_REACTIONS;
    else process.env.BATTLE_REACTIONS = previous;
  });
  delete process.env.BATTLE_REACTIONS;
  await freshDb();
  const app = await createApp();
  const player = await createPlayer();
  const other = await createPlayer();
  const playerId = player.player.id;
  await selectActiveMushroom(playerId, 'axilin');
  const run = await startGameRun(playerId, 'solo');
  // Keep the first strike eligible even against armored ghosts.
  await seedRunLoadout(playerId, run.id, [0, 1, 2].map(x => ({ artifactId: 'sporeblade', x, y: 0 })));
  const auth = who => ({ 'X-Session-Key': who.session.sessionKey });
  const base = '/api/game-run/' + run.id;
  const post = (body, who = player) => request(app).post(base + '/ready').set(auth(who)).send(body);
  const ready = async body => {
    const response = await post(body);
    assert.equal(response.status, 200, JSON.stringify(response.body.error));
    return response.body.data;
  };
  const bootstrap = async () => (await request(app).get('/api/bootstrap').set(auth(player)).expect(200)).body.data;
  const rounds = async () => (await query('SELECT * FROM game_rounds WHERE game_run_id=$1', [run.id])).rows;
  const stats = async () => (await query('SELECT rating, rated_battle_count FROM players WHERE id=$1', [playerId])).rows[0];
  const initial = await stats();

  // Phase 1. Only a prefix is sent, and a second ready cannot reroll it.
  assert.equal((await bootstrap()).battleReactions, true);
  const start = { reactions: true, roundNumber: 1 };
  const { pendingReaction: pending } = await ready(start);
  assert.ok(pending);
  assert.equal(pending.battle.events.length, pending.eventIndex);
  assert.deepEqual(pending.sequence, []);
  assert.equal(pending.battle.battleSeed, undefined);
  assert.equal(pending.battle.winnerSide, undefined);
  assert.equal((await ready(start)).pendingReaction.id, pending.id);
  assert.equal((await bootstrap()).pendingReaction.id, pending.id);
  assert.equal((await rounds()).length, 0);
  const open = { reactionId: pending.id, action: 'open' };
  assert.ok((await post(open, other)).status >= 400);
  assert.ok((await post({ ...open, action: 'answer', input: [] })).status >= 400);
  assert.ok((await request(app).post(base+'/abandon').set(auth(player)).send({})).status >= 400);

  // Phase 2. Resume cannot extend the window. Race two valid submissions.
  const beforeOpen = Date.now();
  const window = (await ready(open)).pendingReaction;
  assert.equal(window.sequence.length, 3);
  assert.ok(window.expiresAt >= beforeOpen + 5400 + 250);
  assert.ok(window.expiresAt <= window.serverNow + 5400 + 250);
  assert.equal((await ready(open)).pendingReaction.expiresAt, window.expiresAt);
  const answer = { ...open, action: 'answer', input: window.sequence };
  const [a,b] = await Promise.all([ready(answer), ready(answer)]);
  assert.equal(a.battle.id, b.battle.id);
  assert.equal(a.battle.ratedScope, 'one_sided');
  assert.equal((await ready(start)).battle.id, a.battle.id);
  assert.deepEqual(a.battle.events.slice(0,pending.eventIndex), pending.battle.events);
  const hit = a.battle.events[pending.eventIndex];
  assert.equal(hit.reaction.kind, pending.kind);
  assert.equal(hit.damage, hit.reaction.before + (pending.kind === 'attack' ? 1 : -1));
  assert.equal((await rounds()).length, 1);
  assert.equal(a.lastRound.ratingBefore, initial.rating);
  assert.notEqual(a.lastRound.ratingAfter, initial.rating);
  assert.deepEqual(await stats(), { rating: a.lastRound.ratingAfter, rated_battle_count: initial.rated_battle_count + 1 });
  assert.ok(!(await bootstrap()).pendingReaction);

  // Phase 3. A correct answer after the deadline cannot earn a bonus.
  const second = (await ready({ ...start, roundNumber: 2 })).pendingReaction;
  assert.ok(second);
  const opened = (await ready({ reactionId: second.id, action: 'open' })).pendingReaction;
  await new Promise(resolve => setTimeout(resolve, opened.expiresAt - opened.serverNow + 60));
  const expired = await ready({ reactionId: second.id, action: 'answer', input: opened.sequence });
  const ordinary = simulateBattle(expired.battle.snapshots, expired.battle.battleSeed);
  assert.deepEqual(expired.battle.events, JSON.parse(JSON.stringify(ordinary.events)));
  assert.equal((await rounds()).length, 2);
  const receipts = await query('SELECT state_json FROM battle_reactions WHERE game_run_id=$1 ORDER BY round_number', [run.id]);
  const metrics = receipts.rows.map(r => JSON.parse(r.state_json));
  assert.deepEqual(metrics.map(m => m.outcome), ['success','skipped']);
  for (const metric of metrics) {
    assert.ok(metric.elapsedMs >= metric.responseMs);
    assert.ok(!metric.sequence && !metric.draft);
  }
  assert.equal(expired.lastRound.ratingBefore, a.lastRound.ratingAfter);
  assert.equal((await ready(answer)).battle.id, a.battle.id);
  assert.deepEqual(await stats(), { rating: expired.lastRound.ratingAfter, rated_battle_count: initial.rated_battle_count + 2 });
});
