import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { useGameRun } from '../../web/src/composables/useGameRun.js';

function setup(t) {
  const state = { sessionKey: 'one', screen: 'home' };
  const pending = [];
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => pending.push(resolve)));
  const game = useGameRun(state, screen => { state.screen = screen; });
  return { state, pending, open: game.loadRunComplete };
}

const result = (id, status = 'completed') => Response.json({ success: true, data: { id, status, rounds: [] } });

for (const [name, late] of [
  ['completed', () => result('a')],
  ['active', () => result('a', 'active')],
  ['failed', () => new Response(null, { status: 503 })]
]) {
  test('[Req 13-B] a late ' + name + ' response cannot replace a newer recap or redirect it', async t => {
    const { state, pending, open } = setup(t);
    const first = open('a');
    const second = open('b');
    await setImmediate();
    pending[1](result('b'));
    await second;
    assert.equal(state.gameRunResult.id, 'b');
    pending[0](late());
    await first;
    assert.equal(state.screen, 'runComplete');
    assert.equal(state.gameRun.id, 'b');
    assert.equal(state.gameRunResult.id, 'b');
    assert.equal(state.failedRecap, '');
  });
}

test('[Req 12-A, 13-B] changing sessions invalidates a pending recap', async t => {
  const { state, pending, open } = setup(t);
  const old = open('a');
  await setImmediate();
  state.sessionKey = 'two';
  pending[0](result('a'));
  await old;
  assert.equal(state.gameRunResult, null);
  assert.equal(state.failedRecap, '');
});

test('[Req 13-B] a mismatched recap ID offers retry for the requested run', async t => {
  const { state, pending, open } = setup(t);
  const first = open('a');
  await setImmediate();
  pending[0](result('b', 'active'));
  await first;
  assert.equal(state.screen, 'runComplete');
  assert.equal(state.failedRecap, 'a');
  assert.equal(state.gameRunResult, null);
  const retry = open('a');
  await setImmediate();
  pending[1](result('a', 'active'));
  await retry;
  assert.equal(state.failedRecap, '');
  assert.equal(state.screen, 'prep');
  assert.equal(state.gameRun.id, 'a');
});
