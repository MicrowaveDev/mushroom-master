import { GachaPackCard } from '@microwavedev/backpack-game-core/vue/components';
import {
  formatWalletBundlePrice, summarizeWalletPurchaseSurface, summarizeAssetRollPacks,
  shapeAssetPackCardRows, summarizeAssetRollFeedback
} from '@microwavedev/backpack-game-core/client-view-model';
import { replayPortraitConfig } from '../replay-portrait-config.js';

const copy = {
  ru: {
    paymentFailed: 'Не удалось провести платёж.',
    packDetails: 'Облики · {count} · осталось {left} · Споры · {price}',
    duplicateDetails: 'Облики · {count} · возможны повторы · Споры · {price}',
    complete: 'Все облики получены.',
    note: 'Споры остаются в профиле. Монеты забега тратятся только в лавке предметов.',
    unavailable: 'Этот способ оплаты недоступен.', provider: 'Способ оплаты', fighter: 'Боец', owned: 'В наличии', equipped: 'Надет', locked: 'Закрыт',
    random: 'Из набора', buy: 'Купить и надеть', pay: 'Перейти к оплате', cancel: 'Оплата отменена.',
    balance: 'Обновить баланс', low: 'Недостаточно спор', failed: 'Покупка не удалась.',
    stale: 'Не удалось обновить профиль.', done: 'Облик куплен и надет.', confirm: 'Подтвердить',
    hint: 'Доступные облики можно надеть в отряде.', empty: 'Нет доступных обликов'
  },
  en: {
    paymentFailed: 'Payment unsuccessful.',
    packDetails: 'Skins · {count} · {left} left · {price} Spore',
    duplicateDetails: 'Skins · {count} · duplicates possible · {price} Spore',
    complete: 'All skins owned.',
    note: 'Spore stays in your profile. Run coins are only for the item shop.',
    unavailable: 'Payment method unavailable.', provider: 'Payment method', fighter: 'Fighter', owned: 'Owned', equipped: 'Equipped', locked: 'Locked',
    random: 'From a pack', buy: 'Buy and equip', pay: 'Continue to checkout', cancel: 'Payment cancelled.',
    balance: 'Refresh balance', low: 'Not enough Spore', failed: 'Purchase failed.',
    stale: 'Unable to refresh profile.', done: 'Skin purchased and equipped.', confirm: 'Confirm',
    hint: 'Equip owned skins in Squad.', empty: 'No skins available'
  }
};

export const FieldWallet = {
  name: 'FieldWallet',
  components: { GachaPackCard },
  props: ['page', 'state', 't', 'actions', 'stats', 'spores', 'surface'],
  emits: ['checkout'],
  data() {
    return { skins: false, fighter: this.state.bootstrap.activeCharacterId, provider: '',
      submitted: false, bought: false, refreshing: false };
  },
  computed: {
    labels() { return copy[this.state.lang]; },
    order() { return this.page.entry; },
    wallet() {
      const { state: s, surface, t } = this;
      const status = s.walletPurchaseStatus;
      const failure = s.walletCancelled ? this.labels.cancel
        : s.walletUnavailable ? this.labels.unavailable : this.labels.paymentFailed;
      return summarizeWalletPurchaseSurface({
        ...s.bootstrap, surface, bundles: s.walletBundles, bundleSurface: s.walletBundlesSurface,
        status, support: s.appConfig?.paymentSupport || {},
        labels: { support: t.walletSupport, terms: t.walletTerms, status: {
          [status]: status === 'failed' ? failure : t['walletPayment_' + status]
        } }
      });
    },
    providers() { return [...new Set(this.wallet.bundles.map(b => b.provider))]; },
    method() { return this.providers.includes(this.provider) ? this.provider : this.providers[0]; },
    bundles() { return this.wallet.bundles.filter(b => b.provider === this.method); },
    hero() {
      const roster = this.state.bootstrap.characters;
      return roster.find(h => h.id === this.fighter) || roster[0];
    },
    progress() { return this.state.bootstrap.progression[this.hero?.id] || {}; },
    portraits() { return this.progress.portraits || []; },
    packs() {
      const { t, state: { bootstrap } } = this;
      if (!bootstrap.assetAcquisition?.gachaEnabled) return [];
      const ownedAssetIds = Object.values(bootstrap.progression).flatMap(p =>
        (p.portraits || []).filter(s => s.owned).map(s => s.assetId));
      const summaries = summarizeAssetRollPacks({
        portraits: this.portraits, packs: bootstrap.assetPacks, ownedAssetIds,
        packName: p => this.local(p.name), rarityLabel: this.rarity,
        labels: {
          invalid: t.portraitPackInvalid, disabled: t.portraitPackUnavailable, unavailable: t.portraitPackUnavailable,
          future: t.portraitPackFuture, expired: t.portraitPackExpired, guaranteeTemplate: t.portraitPackGuarantee,
          pityTemplate: t.portraitPackPity, pityReadyTemplate: t.portraitPackPityReady,
          duplicateTemplate: t.portraitPackDuplicateCopies
        }
      });
      return shapeAssetPackCardRows(summaries, { labels: {
        copiesCompleteTemplate: t.portraitPackCopiesComplete, completeTemplate: this.labels.complete,
        detailsDuplicateMultiTemplate: t.portraitPackDetailsDuplicateMulti, detailsDuplicateTemplate: this.labels.duplicateDetails,
        detailsMultiTemplate: t.portraitPackDetailsMulti, detailsTemplate: this.labels.packDetails,
        oddsTemplate: t.portraitPackOdds, rollAction: t.portraitPackRollAction, burnActionTemplate: t.portraitPackBurnAction
      } });
    },
    feedback() {
      const { state, t } = this;
      return summarizeAssetRollFeedback({
        status: state.assetRollStatus, result: state.assetRollResult, localizeName: this.local, rarityLabel: this.rarity,
        labels: {
          multiResultTitleTemplate: t.portraitRollResultsTitle, resultTitle: t.portraitRollResultTitle,
          resultTemplate: t.portraitRollResult, burnResultTitle: t.portraitBurnResultTitle,
          burnResultTemplate: t.portraitBurnResult, problemTitle: t.portraitRollProblemTitle,
          errors: { complete: t.portraitRollErrorComplete, burn_unavailable: t.portraitBurnErrorUnavailable,
            insufficient: this.labels.low, unavailable: t.portraitRollErrorUnavailable,
            disabled: t.portraitRollErrorDisabled, invalid: t.portraitRollErrorInvalid, failed: t.portraitRollErrorFailed }
        }
      });
    },
    busy() { return this.state.fieldPurchaseBusy || this.refreshing; }
  },
  mounted() {
    if (!this.order && !this.providers.length) this.load();
  },
  methods: {
    price: formatWalletBundlePrice,
    replayPortraitConfig,
    local(value) { return typeof value === 'string' ? value : value?.[this.state.lang] || value?.en; },
    rarity(id) { return this.t['rarity_' + id] || id; },
    load() { if (!this.state.walletBundlesLoading) this.actions.loadBundles({ surface: this.surface }); },
    async refresh() {
      this.refreshing = true;
      await this.actions.refreshWallet();
      this.refreshing = false;
    },
    skinLabel(p) {
      if (p.id === (this.progress.activePortrait || 'default')) return this.labels.equipped;
      if (p.unlocked) return this.labels.owned;
      if (p.purchaseAvailable) return (p.price ?? p.cost) + ' · ' + this.t.profileCurrency;
      return p.rollAvailable ? this.labels.random : this.labels.locked;
    },
    selectSkin(origin, p) {
      this.$emit('checkout', origin, { kind: 'buy', payload: { assetId: p.assetId }, portrait: p,
        title: this.local(this.hero.name), detail: this.local(p.name), cost: p.price ?? p.cost });
    },
    selectPack(origin, pack, action) {
      this.$emit('checkout', origin, { ...action, title: pack.title, detail: action.label,
        cost: action.kind === 'roll' ? pack.price : null });
    },
    selectBundle(origin, bundle) {
      this.$emit('checkout', origin, { kind: 'purchase', bundle, payload: {
        bundleId: bundle.id, provider: bundle.provider, surface: this.surface
      } });
    },
    async submit() {
      if (this.busy || this.submitted || this.order.cost > this.spores || this.state.walletRefreshFailed) return;
      this.submitted = true;
      this.$nextTick(() => this.$refs.result?.focus({ preventScroll: true }));
      this.state.fieldPurchaseBusy = true;
      try {
        this.bought = await this.actions[this.order.kind](this.order.payload);
      } finally {
        this.state.fieldPurchaseBusy = false;
      }
    }
  },
  template: `
    <div v-if="!order" class="field-values">
      <div><img src="/achievements/season_silver_thread.png" alt="">{{ t.progressionCurrency }}<b>{{ stats.progressionCurrency || 0 }}</b></div>
      <div><img src="/achievements/last_spore.png" alt="">{{ t.profileCurrency }}<b data-testid="wallet-balance">{{ spores }}</b></div>
    </div>
    <p v-if="!order" class="purse-note">{{ labels.note }}</p>
    <div v-if="!order" role="group" :aria-label="t.fieldWallet" class="purse-tabs">
      <button :aria-pressed="!skins" @click="skins = false">{{ t.walletShopTitle }}</button>
      <button data-testid="wallet-skins" :aria-pressed="skins" @click="skins = true">{{ t.fieldSkins }}</button>
    </div>
    <template v-if="order">
      <div class="purse-review">
        <img v-if="order.portrait" class="forest-portrait" :src="order.portrait.path" :alt="order.detail">
        <img v-else :src="order.bundle ? '/achievements/last_spore.png' : '/artifacts/opening_bell_spore.png'" alt="">
        <div v-if="order.bundle">
          <h3>+{{ order.bundle.walletAmount }} · {{ t.profileCurrency }}</h3>
          {{ t['walletProvider_' + order.bundle.provider] }} · {{ price(order.bundle) }}
        </div>
        <div v-else>
          <h3>{{ order.title }}</h3>{{ order.detail }}
          <strong v-if="order.cost != null">{{ t.profileCurrency }} · {{ order.cost }}</strong>
        </div>
      </div>
      <p>{{ t.profileCurrency }} · {{ spores }}</p>
      <p v-if="order.bundle" class="purse-note">{{ t.walletPaymentNote }}</p>
      <p v-if="!submitted && order.cost > spores" role="status">{{ labels.low }}</p>
      <button v-if="!submitted" class="squad-gold" data-testid="wallet-confirm"
        :disabled="busy || order.cost > spores || state.walletRefreshFailed" @click="submit">
        {{ order.bundle ? labels.pay : order.portrait ? labels.buy : labels.confirm }}
      </button>
      <p v-else ref="result" tabindex="-1" role="status" class="purse-result">
        <template v-if="busy">{{ t.loading }}</template>
        <template v-else-if="order.bundle">{{ wallet.statusText }}</template>
        <template v-else-if="order.portrait">{{ bought ? labels.done : labels.failed }}</template>
        <template v-else>{{ feedback?.title }} · {{ feedback?.text }}</template>
      </p>
    </template>
    <template v-else-if="skins">
      <label v-if="hero">{{ labels.fighter }}
        <select v-model="fighter"><option v-for="h in state.bootstrap.characters" :value="h.id" :key="h.id">{{ local(h.name) }}</option></select>
      </label>
      <div v-if="portraits.length" class="purse-skins">
        <button v-for="p in portraits" :key="hero.id + p.id" :data-skin="p.id"
          :aria-disabled="p.unlocked || !p.purchaseAvailable" @click="!p.unlocked && p.purchaseAvailable && selectSkin($event.currentTarget, p)">
          <img class="forest-portrait" :style="{ objectPosition: replayPortraitConfig(hero.id, p.id).imagePosition }" :src="p.path" alt="">
          {{ local(p.name) }}<strong>{{ skinLabel(p) }}</strong>
        </button>
      </div>
      <p class="purse-note">{{ portraits.length ? labels.hint : labels.empty }}</p>
      <GachaPackCard v-for="pack in packs" :key="pack.id" :pack="pack" card-class="purse-pack">
        <template #actions="{ actions: choices }">
          <button v-for="choice in choices" :key="choice.kind" :data-pack-action="choice.kind"
            @click="selectPack($event.currentTarget, pack, choice)">{{ choice.label }}</button>
        </template>
      </GachaPackCard>
    </template>
    <template v-else>
      <p v-if="state.walletBundlesLoading" role="status">{{ t.loading }}</p>
      <template v-else-if="bundles.length">
        <label>{{ labels.provider }}
          <select :value="method" @change="provider = $event.target.value">
            <option v-for="id in providers" :key="id" :value="id">{{ t['walletProvider_' + id] }}</option>
          </select>
        </label>
        <div class="purse-bundles">
          <button v-for="bundle in bundles" :key="bundle.provider + bundle.id" class="home-wallet-bundle"
            @click="selectBundle($event.currentTarget, bundle)">
            <strong>+{{ bundle.walletAmount }}</strong>{{ price(bundle) }}
          </button>
        </div>
      </template>
      <template v-else>
        <p role="status">{{ t.walletBundlesUnavailable }}</p>
        <button @click="load">{{ t.fieldReload }}</button>
      </template>
      <p role="status" class="purse-note">{{ wallet.statusText || t.walletPaymentNote }}</p>
      <div v-if="wallet.supportEntries.length" class="purse-links">
        <a v-for="link in wallet.supportEntries" :key="link.label" :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
      </div>
    </template>
    <p v-if="state.walletRefreshFailed" role="alert">{{ labels.stale }}</p>
    <button v-if="state.walletRefreshFailed || ((!order && !skins || submitted && order.bundle) && ['pending','opened','confirmed'].includes(state.walletPurchaseStatus))"
      :disabled="busy" @click="refresh">{{ labels.balance }}</button>
  `
};
