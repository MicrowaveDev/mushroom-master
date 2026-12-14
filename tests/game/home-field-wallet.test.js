import test from 'node:test';
import assert from 'node:assert/strict';
import { reactive } from 'vue/dist/vue.esm-bundler.js';
import { frameShop } from '../../web/src/home-field/frame-shop.js';

test('[Req 14-I] an old frame POST cannot block or release a new session’s checkout', async t => {
  const snapshot = () => ({
    selectedId: 'frame.mushroom_edge',
    items: [{ assetId: 'frame.mycelium', owned: true, canEquip: true }]
  });
  const state = reactive({ sessionKey: 'one', bootstrap: { windowFrames: snapshot() } });
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => state.sessionKey }
  });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  const pending = [];
  const reads = [];
  t.mock.method(globalThis, 'fetch', async (path, { method, headers }) => {
    if (method === 'POST') {
      await new Promise(resolve => pending.push(resolve));
      return Response.json({ success: true, data: {} });
    }
    reads.push(headers['X-Session-Key']);
    return Response.json({ success: true, data: { ...snapshot(), selectedId: 'frame.mycelium' } });
  });
  const apply = () => frameShop(state, {}).apply(state.bootstrap.windowFrames.items[0]);
  const first = apply();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, 1);
  assert.ok(state.fieldPurchaseBusy);
  state.sessionKey = '';
  state.bootstrap = null;
  state.sessionKey = 'two';
  state.bootstrap = { windowFrames: snapshot() };
  assert.ok(!state.fieldPurchaseBusy);
  const second = apply();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, 2);
  pending[0]();
  await first;
  assert.ok(state.fieldPurchaseBusy);
  assert.deepEqual(reads, []);
  assert.equal(state.bootstrap.windowFrames.selectedId, 'frame.mushroom_edge');
  pending[1]();
  await second;
  assert.deepEqual(reads, ['two']);
  assert.ok(!state.fieldPurchaseBusy);
  assert.equal(state.bootstrap.windowFrames.selectedId, 'frame.mycelium');
});
