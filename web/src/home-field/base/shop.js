// Home-field-test only. The preview borrows the actual editor and its Back stack.
import './shop.css';
import { markRaw, shallowRef } from 'vue';
import { createMushroomGameApiClient } from '../../api.js';
import { validHomeBase } from '../../../../app/shared/home-base/index.js';
import { baseCopy } from './copy.js';

// Leaving home unmounts the field without refreshing the profile. Keep the one
// unconfirmed order in this test-only module until a matching snapshot arrives.
const outstanding = shallowRef(null);

const labels = {
  ru: {
    tab: 'Поляна', oyster_bench: 'Скамья', velvet_spore_mat: 'Мох', name: 'Скамья-вешенка', fit: 'Примерить на поляне',
    demo: 'Имитация покупки', owned: 'В наличии', buy: 'Купить', unit: 'спор',
    short: n => 'Не хватает ' + n + ' ' + (n === 1 ? 'споры' : 'спор'),
    bought: 'Скамья куплена. Поставить здесь?', declined: 'Покупка не прошла',
    unknown: 'Нет ответа. Покупка не подтверждена', review: 'Узнать результат', verifyBuy: 'Проверить покупку',
    benchStock: 'Участок изменён. Скамья в запасе', benchPlaced: 'Участок изменён. Скамья на поляне',
    checking: 'Проверяем покупку…', buying: 'Покупаем скамью…', keep: 'Оставить в запасе'
  },
  en: {
    tab: 'Glade', oyster_bench: 'Bench', velvet_spore_mat: 'Moss', name: 'Oyster Bench', fit: 'Preview in glade',
    demo: 'Simulated purchase', owned: 'Owned', buy: 'Buy', unit: 'spores',
    short: n => n + (n === 1 ? ' more spore needed' : ' more spores needed'),
    bought: 'Bench purchased. Place it here?', declined: 'Purchase failed',
    unknown: 'No response. Purchase unconfirmed', review: 'Review purchase', verifyBuy: 'Check purchase',
    benchStock: 'Plot changed. Bench in stock', benchPlaced: 'Plot changed. Bench on the glade',
    checking: 'Checking purchase…', buying: 'Buying bench…', keep: 'Keep in stock'
  }
};

const product = markRaw({
  props: ['shop'],
  template: `
    <h3>{{ shop.copy.name }}</h3>
    <img width="130" height="130" style="margin:auto" src="/__estate__/oyster_bench.png" alt="">
    <span>{{ shop.copy.demo }} · {{ shop.offer.owned ? shop.copy.owned : shop.cost }}</span>
    <span v-if="shop.unresolved" role="status">{{ shop.copy.unknown }}</span>
    <span v-else-if="!shop.offer.owned && !shop.affordable" role="status">{{ shop.shortfall }}</span>
    <button data-testid="estate-fit" @click="shop.fit">{{ shop.offer.owned ? shop.copy.open : shop.unresolved ? shop.copy.review : shop.copy.fit }}</button>`
});

function validSnapshot(state, id) {
  const offer = state?.offer;
  return offer?.id === id && state.level === 1 && validHomeBase(state) &&
    typeof offer.owned === 'boolean' && Number.isSafeInteger(offer.balance) &&
    offer.balance >= 0 && Number.isSafeInteger(offer.price) && offer.price > 0;
}

export function createShop(home) {
  return {
    product,
    get unresolved() {
      const order = outstanding.value;
      return !!this.offer && !!order && order.session === home.state.sessionKey && order.id === this.offer.id && !this.offer.owned;
    },
    get copy() { return { ...baseCopy[home.state.lang], ...labels[home.state.lang] }; },
    get offer() { return home.state.bootstrap.homeBase?.offer; },
    get affordable() { return home.spores >= this.offer.price; },
    get shortfall() { return this.copy.short(this.offer.price - home.spores); },
    get cost() { return this.offer.price + ' ' + this.copy.unit; },
    get buyLabel() { return this.copy.buy + ' · ' + this.cost; },
    hint(problem) {
      if (this.unresolved) return this.copy.unknown;
      if (problem === 'declined' && !this.affordable) return this.copy.declined + ' · ' + this.shortfall;
      return this.copy.demo + ' · ' + (this.copy[problem] || (this.affordable ? this.copy.name : this.shortfall));
    },
    fit() {
      home.fitting = true;
      home.$refs.windows.home();
    },
    async purchase(verifyOnly, signal) {
      if (!this.offer || verifyOnly !== this.unresolved || this.offer.owned || (!verifyOnly && !this.affordable)) return;
      const session = home.state.sessionKey;
      const api = createMushroomGameApiClient(session);
      const { id, price } = this.offer;
      const current = () => !signal.aborted && !home.controller.signal.aborted && session === home.state.sessionKey &&
        home.state.bootstrap.homeBase?.offer?.id === id;
      let state;
      if (!verifyOnly) {
        try {
          state = await api.request('/api/local-tests/estate', {
            method: 'POST', body: { id, price }, signal: AbortSignal.timeout(8000)
          });
        } catch { /* Reconcile before offering another purchase. */ }
      }
      if (!current()) return;
      if (!validSnapshot(state, id)) {
        outstanding.value = { session, id };
        try {
          state = await api.request('/api/home-base', { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
        } catch { return; }
      }
      if (current() && validSnapshot(state, id)) return state;
    },
    // Even an unrelated plot save can reveal a purchase made before Back.
    // Apply the matching balance synchronously with ownership, without bootstrap.
    syncWallet(state) {
      if (!this.offer || !validSnapshot(state, this.offer.id)) return;
      if (this.unresolved) outstanding.value = null;
      const { balance } = state.offer;
      const { player, wallet } = home.state.bootstrap;
      wallet.balance = wallet.balances[wallet.currencyCode] = player.spore = balance;
    }
  };
}
