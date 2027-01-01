import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../app/server/create-app.js';
import { query } from '../../app/server/db.js';
import { pruneAutoPlacementEvents } from '../../app/server/lib/auto-placement-events.js';
import { freshDb, createPlayer } from './helpers.js';

test('[Req 2-G] Auto diagnostic snapshot stays in the database and expires independently of achievements', async () => {
  await freshDb();
  const app = await createApp();
  const { player, session } = await createPlayer();
  const post = (event, detail) => request(app).post('/api/client-events')
    .set('X-Session-Key', session.sessionKey).send({ event, detail, gameRunId: 'run_test' });
  const common = { attemptId: 'auto-123456', round: 1, source: 'menu' };
  const rows = [['moss_pouch', -1, -1, 1, 2, 0, 0]];
  await post('auto_start', { ...common, rows, selected: 1 }).expect(400);
  await post('auto_start', { ...common, rows, selected: 0, unwanted: 'discard' }).expect(200);
  await post('auto_result', { ...common, outcome: 'http_error', status: 409, rows }).expect(200);
  await post('achievement_unlock', { achievements: ['test'] }).expect(200);
  const read = async () => (await query('SELECT * FROM client_events WHERE player_id = $1', [player.id])).rows;
  const events = await read();
  assert.equal(events.length, 3);
  const start = events.find(row => row.event === 'auto_start');
  assert.equal(start.game_run_id, 'run_test');
  assert.deepEqual(JSON.parse(start.detail_json), { ...common, rows, selected: 0, truncated: false });
  assert.deepEqual(JSON.parse(events.find(row => row.event === 'auto_result').detail_json),
    { ...common, outcome: 'http_error', status: 409 });
  await pruneAutoPlacementEvents(Date.now() + 13 * 86400000);
  assert.equal((await read()).length, 3);
  await pruneAutoPlacementEvents(Date.now() + 15 * 86400000);
  assert.deepEqual((await read()).map(row => row.event), ['achievement_unlock']);
});
