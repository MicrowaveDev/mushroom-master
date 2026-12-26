// Home-field-test only. The preview borrows the actual editor and its Back stack.
import './shop.css';
import { markRaw } from 'vue';
import { createMushroomGameApiClient } from '../../api.js';
import { baseCopy } from './copy.js';

const labels = {
  ru: {
    tab: 'Поляна', oyster_bench: 'Скамья', name: 'Скамья-вешенка', fit: 'Примерить на поляне',
    demo: 'Имитация покупки', owned: 'В наличии', buy: 'Купить', unit: 'спор', short: 'Не хватает спор',
    bought: 'Скамья куплена. Поставить здесь?', declined: 'Покупка не прошла. Проверьте баланс',
    unknown: 'Нет ответа. Повтор безопасен', clearSpace: 'Соберите предметы с одного края для домика'
  },
  en: {
    tab: 'Glade', oyster_bench: 'Bench', name: 'Oyster Bench', fit: 'Preview in glade',
    demo: 'Simulated purchase', owned: 'Owned', buy: 'Buy', unit: 'spores', short: 'Not enough spores',
    bought: 'Bench purchased. Place it here?', declined: 'Purchase failed. Check your balance',
    unknown: 'No response. Safe to retry', clearSpace: 'Group items along one edge for the house'
  }
};

const product = markRaw({
  props: ['shop'],
  template: `
    <h3>{{ shop.copy.name }}</h3>
    <img width="130" height="130" style="margin:auto" src="/__estate__/oyster_bench.png" alt="">
    <span>{{ shop.copy.demo }} · {{ shop.offer.owned ? shop.copy.owned : shop.cost }}</span>
    <span v-if="!shop.offer.owned && !shop.affordable" role="status">{{ shop.copy.short }}</span>
    <button data-testid="estate-fit" @click="shop.fit">{{ shop.offer.owned ? shop.copy.open : shop.copy.fit }}</button>`
});

export function createShop(home) {
  return {
    product,
    get copy() { return { ...baseCopy[home.state.lang], ...labels[home.state.lang] }; },
    get offer() { return home.state.bootstrap.homeBase.offer; },
    get affordable() { return home.spores >= this.offer.price; },
    get cost() { return this.offer.price + ' ' + this.copy.unit; },
    get buyLabel() { return this.copy.buy + ' · ' + this.cost; },
    hint(problem) {
      return this.copy.demo + ' · ' + (this.copy[problem] || (this.affordable ? this.copy.name : this.copy.short));
    },
    fit() {
      home.fitting = true;
      home.$refs.windows.home();
    },
    async buy() {
      const session = home.state.sessionKey;
      const api = createMushroomGameApiClient(session);
      const { id, price } = this.offer;
      let state;
      try {
        state = await api.request('/api/local-tests/estate', {
          method: 'POST', body: { id, price }, signal: AbortSignal.timeout(8000)
        });
      } catch {
        try {
          state = await api.request('/api/home-base', { signal: AbortSignal.timeout(8000) });
        } catch { return; }
      }
      if (session !== home.state.sessionKey || state?.offer?.id !== id) return;
      // The ownership and balance snapshot comes from the same SQLite read.
      // No second bootstrap request can strand the editor after a commit.
      const { balance } = state.offer;
      const { player, wallet } = home.state.bootstrap;
      wallet.balance = wallet.balances[wallet.currencyCode] = player.spore = balance;
      return state;
    }
  };
}
