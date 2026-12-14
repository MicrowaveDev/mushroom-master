import { reactive, watch } from 'vue/dist/vue.esm-bundler.js';
import { createMushroomGameApiClient } from '../api.js';

// Share a pending intent across Back and re-entry, never across sessions.
// A late response may update the same profile even if checkout is gone.
const shops = new WeakMap();

// Closing the fitting room does not cancel an in-flight debit. Logout
// releases its lock immediately, even if the request has not settled.
function lockWallet(state) {
  const owner = Symbol('frame checkout');
  state.fieldPurchaseBusy = owner;
  function release() {
    stop();
    if (state.fieldPurchaseBusy === owner) state.fieldPurchaseBusy = false;
  }
  const stop = watch(() => state.sessionKey, release, { flush: 'sync' });
  return release;
}

export function frameShop(state, actions) {
  const key = state.sessionKey;
  // HomeScreen projects a fresh bootstrap wrapper after wallet refreshes.
  // Keep the shared reactive subtree that also drives the live recap.
  const profile = state.bootstrap.windowFrames;
  if (!profile) return { busy: false };
  const previous = shops.get(profile);
  if (previous?.key === key) return previous.shop;
  const api = createMushroomGameApiClient(key);
  const current = () => state.sessionKey === key && localStorage.getItem('sessionKey') === key &&
    state.bootstrap?.windowFrames === profile;
  const shop = reactive({ busy: false, stale: false, error: '', target: '' });
  const intents = new Map();
  async function reconcile(wallet) {
    if (wallet || state.walletRefreshFailed) await actions.refreshWallet();
    if (!current()) return;
    const data = await api.get('/api/assets/frames', { signal: AbortSignal.timeout(12000) });
    if (!current()) return;
    if (!Array.isArray(data?.items) || state.walletRefreshFailed) throw Error('Incomplete profile');
    Object.assign(profile, data);
    shop.stale = false;
  }
  async function transact(item, operation) {
    if (!current() || shop.busy || state.fieldPurchaseBusy) return;
    const buy = operation === 'purchase';
    if (operation && (shop.stale || state.walletRefreshFailed ||
        !profile.items.includes(item) || !(buy ? item.canAcquire : item.canEquip))) return;
    shop.busy = true;
    shop.error = '';
    const release = operation && lockWallet(state);
    try {
      if (operation) {
        const { assetId, offerVersion } = item;
        shop.target = assetId;
        const options = { signal: AbortSignal.timeout(12000) };
        if (buy) {
          if (!intents.has(offerVersion)) intents.set(offerVersion, crypto.randomUUID());
          options.headers = { 'Idempotency-Key': intents.get(offerVersion) };
        }
        try {
          await api.post('/api/assets/' + assetId + '/' + operation, buy ? { offerVersion } : {}, options);
        } catch {
          // A lost response can follow a committed debit. Only reads decide the outcome.
        }
        if (!current()) return;
      }
      await reconcile(buy || shop.stale);
      if (!current() || !item) return;
      const updated = profile.items.find(row => row.assetId === item.assetId);
      if (buy && !updated?.owned) shop.error = updated?.offerVersion !== item.offerVersion ? 'changed' : 'failed';
      if (!buy && profile.selectedId !== item.assetId) shop.error = 'refused';
    } catch {
      shop.stale = true;
    } finally {
      release?.();
      shop.busy = false;
    }
  }
  shop.read = () => transact();
  shop.buy = item => transact(item, 'purchase');
  shop.apply = item => transact(item, 'equip');
  shops.set(profile, { key, shop });
  return shop;
}
