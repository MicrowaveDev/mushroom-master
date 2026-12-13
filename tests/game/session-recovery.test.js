import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuth } from '../../web/src/composables/useAuth.js';

for (const status of [200, 401, 503]) {
  test(`[Req 12-A] late ${status} cannot replace a newer bootstrap for the same key`, async t => {
    const state = { sessionKey: 'current', screen: 'profile', bootstrapFailed: false };
    const storage = new Map([['sessionKey', state.sessionKey]]);
    const original = ['window', 'localStorage', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
    t.after(() => {
      for (const [key, descriptor] of original) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    });
    globalThis.window = { location: { pathname: '/profile' } };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: key => storage.get(key), removeItem: key => storage.delete(key)
    } });
    let started, release;
    const pending = new Promise(resolve => { started = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    let reads = 0;
    globalThis.fetch = async url => {
      if (url !== '/api/bootstrap') return Response.json({ success: true, data: {} });
      const id = ++reads;
      if (id === 1) {
        started();
        await gate;
        if (status !== 200) return Response.json({ success: false }, { status });
      }
      return Response.json({ success: true, data: {
        player: { id }, settings: { lang: 'ru' }, activeMushroomId: 'thalla'
      } });
    };
    const auth = useAuth(state, undefined, {});
    const old = auth.refreshBootstrap();
    await pending;
    assert.equal(await auth.refreshBootstrap(), true);
    release();
    assert.equal(await old, false);
    assert.equal(state.bootstrap.player.id, 2);
    assert.equal(state.screen, 'profile');
    assert.equal(state.bootstrapReady, true);
    assert.equal(state.bootstrapFailed, false);
    assert.equal(storage.get('sessionKey'), 'current');
  });
}
