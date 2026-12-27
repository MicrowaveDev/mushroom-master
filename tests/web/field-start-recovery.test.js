import assert from 'node:assert/strict';
import test from 'node:test';
import { useGameRun } from '../../web/src/composables/useGameRun.js';

function setup(t, respond) {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let key = 'session-A';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => key } });
  t.after(() => {
    if (local) Object.defineProperty(globalThis, 'localStorage', local);
    else delete globalThis.localStorage;
  });
  const state = {
    sessionKey: key,
    bootstrap: { player: { id: 'A' }, activeMushroomId: 'thalla', activeGameRuns: [], battleLimit: { used: 0 } }
  };
  const run = {
    id: 'run-A', mode: 'solo', status: 'active', player: { playerId: 'A' }, mushroomId: 'thalla',
    shopOffer: ['one'], loadoutItems: [], rounds: []
  };
  const snapshot = { ...state.bootstrap, activeGameRuns: [run], activeGameRun: run, battleLimit: { used: 4, limit: null, unlimited: true } };
  const calls = [], screens = [];
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    calls.push(url);
    const data = await respond(url, snapshot, signal);
    return Response.json({ success: true, data });
  });
  const game = useGameRun(state, screen => screens.push(screen));
  const start = beforePrep => game.startNewGameRun('solo', { fieldHeroId: 'thalla', throwOnError: true, beforePrep });
  return { state, start, calls, screens, switchTab: () => { key = 'session-B'; } };
}

for (const change of ['session', 'storage', 'player', 'hero', 'server player', 'run owner', 'challenge', 'wrong hero']) {
  test('[Req 15-K] field recovery rejects changed ' + change, async t => {
    const { state, calls, screens, start, switchTab } = setup(t, async (url, fresh) => {
      if (url.endsWith('start')) throw new Error('lost');
      if (change === 'session') state.sessionKey = 'session-B';
      if (change === 'storage') switchTab();
      if (change === 'player') state.bootstrap.player = { id: 'B' };
      if (change === 'hero') state.bootstrap.activeMushroomId = 'kirt';
      if (change === 'server player') fresh.player = { id: 'B' };
      if (change === 'run owner') fresh.activeGameRun.player.playerId = 'B';
      if (change === 'challenge') fresh.activeGameRun.mode = 'challenge';
      if (change === 'wrong hero') fresh.activeGameRun.mushroomId = 'kirt';
      return fresh;
    });
    await assert.rejects(start(), /changed|Inconsistent/);
    assert.deepEqual(calls, ['/api/game-run/start', '/api/bootstrap']);
    assert.equal(state.gameRun, undefined);
    assert.deepEqual(state.bootstrap.activeGameRuns, []);
    assert.deepEqual(screens, []);
    assert.equal(state.startingRun, false);
  });
}

test('[Req 15-K] failed reads keep Retry read-only and preserve the authoritative counter', async t => {
  let reads = 0;
  const { start, calls, state, screens } = setup(t, async (url, fresh) => {
    if (url.endsWith('start') || ++reads < 3) throw new Error('offline');
    return fresh;
  });
  await assert.rejects(start(), { unconfirmedStart: true });
  await assert.rejects(start(), { unconfirmedStart: true });
  await Promise.all([start(), start()]);
  assert.deepEqual(calls, ['/api/game-run/start', '/api/bootstrap', '/api/bootstrap', '/api/bootstrap']);
  assert.deepEqual(screens, ['prep']);
  assert.equal(state.bootstrap.battleLimit.used, 4);
  assert.deepEqual(state.gameRunShopOffer, ['one']);
});

test('[Req 15-K] refuse a late start after account switch', async t => {
  const { start, state, screens } = setup(t, async (url, fresh) => {
    state.sessionKey = 'session-B';
    return fresh.activeGameRun;
  });
  await assert.rejects(start(), /changed/);
  assert.equal(state.gameRun, undefined);
  assert.deepEqual(screens, []);
});

test('[Req 15-K] do not navigate if the account switches during departure', async t => {
  const { start, switchTab, screens } = setup(t, async (url, fresh) => fresh.activeGameRun);
  await start(async () => { switchTab(); });
  assert.deepEqual(screens, []);
});

test('[Req 15-K] an empty success body also requires a server read', async t => {
  const { start, calls, state, screens } = setup(t, async (url, fresh) => url.endsWith('start') ? null : fresh);
  await start();
  assert.deepEqual(calls, ['/api/game-run/start', '/api/bootstrap']);
  assert.deepEqual(screens, ['prep']);
  assert.equal(state.gameRun.id, 'run-A');
});

test('[Req 15-K] timed-out POST recovers the committed run and ignores a late response', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const held = Promise.withResolvers();
  let post;
  const { start, calls, state, screens } = setup(t, (url, fresh, signal) => {
    if (!url.endsWith('start')) return fresh;
    post = signal;
    return held.promise; // A WebView transport may ignore abort.
  });
  const attempt = start();
  await start();
  t.mock.timers.tick(7999);
  assert.equal(state.startingRun, true);
  assert.deepEqual(calls, ['/api/game-run/start']);
  t.mock.timers.tick(1);
  assert.equal(post.aborted, true);
  await attempt;
  held.resolve({ id: 'late' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['/api/game-run/start', '/api/bootstrap']);
  assert.deepEqual(screens, ['prep']);
  assert.equal(state.gameRun.id, 'run-A');
  assert.equal(state.startingRun, false);
});

test('[Req 15-K] hung reconciliation releases the lock and retries the read before any new POST', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const reading = Promise.withResolvers();
  let reads = 0;
  const { start, calls, state, screens } = setup(t, (url, fresh, signal) => {
    if (url.endsWith('start')) throw Error('lost');
    if (++reads > 1) return fresh;
    reading.resolve(signal);
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('aborted'))));
  });
  const attempt = assert.rejects(start(), { unconfirmedStart: true });
  const signal = await reading.promise;
  await start();
  t.mock.timers.tick(8000);
  assert.equal(signal.aborted, true);
  await attempt;
  assert.equal(state.startingRun, false);
  assert.deepEqual(screens, []);
  await Promise.all([start(), start()]);
  assert.deepEqual(calls, ['/api/game-run/start', '/api/bootstrap', '/api/bootstrap']);
  assert.deepEqual(screens, ['prep']);
});

test('[Req 15-K] Check run confirms absence without starting again until an explicit retry', async t => {
  const post = '/api/game-run/start', get = '/api/bootstrap';
  const { start, calls, state, screens } = setup(t, (url, fresh) => {
    if (calls.length <= 2) throw Error('offline');
    if (url === get) return { ...fresh, activeGameRuns: [], activeGameRun: null };
    return fresh.activeGameRun;
  });

  await assert.rejects(start(), { unconfirmedStart: true });
  assert.deepEqual(calls, [post, get]);

  await assert.rejects(start(), error => !error.unconfirmedStart && error.message === 'No active run');
  assert.deepEqual(calls, [post, get, get]);
  assert.equal(state.startingRun, false);
  assert.equal(state.bootstrap.battleLimit.used, 0);
  assert.deepEqual(screens, []);

  await start();
  assert.deepEqual(calls, [post, get, get, post]);
  assert.equal(state.bootstrap.battleLimit.used, 1);
  assert.deepEqual(screens, ['prep']);
  assert.equal(state.gameRun.id, 'run-A');
});
