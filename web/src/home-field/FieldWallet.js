import { skinOpensClassic } from './eligibility.js';
import { squadCopy } from './squad-copy.js';
import { GachaPackCard } from '@microwavedev/backpack-game-core/vue/components';
import {
  formatWalletBundlePrice, summarizeWalletPurchaseSurface, summarizeAssetRollPacks,
  shapeAssetPackCardRows, summarizeAssetRollFeedback
} from '@microwavedev/backpack-game-core/client-view-model';
import { framePrice } from './frame-copy.js';
import { defineAsyncComponent } from 'vue/dist/vue.esm-bundler.js';

const FieldCatalog = defineAsyncComponent(() => import('./FieldCatalog.js').then(module => module.FieldCatalog));

const copy = {
  ru: {
    funds: 'Баланс', missing: 'Не хватает',
    paymentFailed: 'Не удалось провести платёж.',
    packDetails: 'Облики · {count} · осталось {left} · Споры · {price}',
    duplicateDetails: 'Облики · {count} · возможны повторы · Споры · {price}',
    complete: 'Все облики получены.',
    note: 'Мицелий — прогресс бойца. Споры — валюта профиля.',
    topup: 'Пополнить споры', short: 'Не хватит', left: 'Останется', after: 'После покупки останется',
    separate: 'После пополнения подтвердите «Купить и надеть» отдельно.',
    separateOther: 'После пополнения подтвердите покупку отдельно.',
    changed: 'Предложение изменилось. Вернитесь и проверьте цену ещё раз.',
    unavailable: 'Этот способ оплаты недоступен.', provider: 'Способ оплаты',
    buy: 'Купить и надеть', pay: 'Перейти к оплате', cancel: 'Оплата отменена.',
    balance: 'Обновить баланс', low: 'Недостаточно спор', failed: 'Покупка не удалась.',
    stale: 'Не удалось обновить профиль.', done: 'Облик куплен и надет.', confirm: 'Подтвердить'
  },
  en: {
    funds: 'Balance', missing: 'Short by',
    paymentFailed: 'Payment unsuccessful.',
    packDetails: 'Skins · {count} · {left} left · {price} Spore',
    duplicateDetails: 'Skins · {count} · duplicates possible · {price} Spore',
    complete: 'All skins owned.',
    note: 'Mycelium tracks fighter progress. Spore is your profile currency.',
    topup: 'Top up Spore', short: 'Short by', left: 'Left', after: 'Left after purchase',
    separate: 'After topping up, confirm “Buy and equip” separately.',
    separateOther: 'After topping up, confirm the purchase separately.',
    changed: 'Offer changed. Go back and check the price again.',
    unavailable: 'Payment method unavailable.', provider: 'Payment method',
    buy: 'Buy and equip', pay: 'Continue to checkout', cancel: 'Payment cancelled.',
    balance: 'Refresh balance', low: 'Not enough Spore', failed: 'Purchase failed.',
    stale: 'Unable to refresh profile.', done: 'Skin purchased and equipped.', confirm: 'Confirm'
  }
};

export const FieldWallet = {
  name: 'FieldWallet',
  components: { GachaPackCard, FieldCatalog },
  props: ['page', 'state', 't', 'actions', 'stats', 'spores', 'surface'],
  emits: ['checkout','preview','shop','topup'],
  data() {
    const entry = this.page.entry;
    return { choice: entry?.choice || { id: entry?.skinId ?? null },
      fighter: entry?.fighter || this.state.bootstrap.activeCharacterId, provider: '',
      submitted: false, bought: false, refreshing: false };
  },
  computed: {
    labels() { return copy[this.state.lang]; },
    order() { return this.page.name === 'checkout' && this.page.entry; },
    topup() { return this.page.entry?.topup; },
    product() { return this.topup || this.order?.source || this.order; },
    skin() {
      const product = this.product;
      return this.state.bootstrap?.progression[product.fighter]?.portraits?.find(p => p.assetId === product.portrait?.assetId);
    },
    skinWarning() {
      return this.order?.portrait && skinOpensClassic(this.state.bootstrap, this.order.fighter, this.order.portrait.id)
        ? squadCopy[this.state.lang].skinClassic : '';
    },
    changed() {
      const product = this.product;
      if (product.portrait && (!this.skin?.purchaseAvailable || this.skin.unlocked ||
          (this.skin.price ?? this.skin.cost) !== product.cost)) return true;
      if (product.kind === 'frame' && !this.order?.item) {
        const current = this.state.bootstrap.windowFrames?.items?.find(i => i.assetId === product.item.id);
        if (!current?.canAcquire || current.price !== product.cost || current.offerVersion !== product.offerVersion) return true;
      }
      const bundle = this.order?.bundle;
      return bundle && !this.wallet.bundles.some(b => b.id === bundle.id && b.provider === bundle.provider &&
        b.walletAmount === bundle.walletAmount && this.price(b) === this.price(bundle));
    },
    walletPage() { return this.page.name === 'wallet'; },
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
    if (this.walletPage && !this.providers.length) this.load();
  },
  methods: {
    price: formatWalletBundlePrice,
    amount(value) { return framePrice(value, this.state.lang); },
    estimate(bundle) {
      const delta = this.spores + bundle.walletAmount - this.product.cost;
      return (delta < 0 ? this.labels.short : this.labels.left) + ' ' + Math.abs(delta);
    },
    local(value) { return typeof value === 'string' ? value : value?.[this.state.lang] || value?.en; },
    rarity(id) { return this.t['rarity_' + id] || id; },
    load() { if (!this.state.walletBundlesLoading) this.actions.loadBundles({ surface: this.surface }); },
    async refresh() {
      this.refreshing = true;
      await this.actions.refreshWallet();
      this.refreshing = false;
    },
    selectSkin(origin, p, label) {
      this.$emit('checkout', origin, { kind: 'buy', fighter: this.hero.id, payload: { assetId: p.assetId }, portrait: p,
        title: this.local(this.hero.name), detail: label, cost: p.price ?? p.cost });
    },
    selectPack(origin, pack, action) {
      this.$emit('checkout', origin, { ...action, title: pack.title, detail: action.label,
        cost: action.kind === 'roll' ? pack.price : null });
    },
    selectBundle(origin, bundle) {
      this.$emit('checkout', origin, { kind: 'purchase', bundle, source: this.topup, payload: {
        bundleId: bundle.id, provider: bundle.provider, surface: this.surface
      } });
    },
    async submit() {
      if (this.busy || this.submitted || this.changed || this.order.cost > this.spores || this.state.walletRefreshFailed) return;
      this.submitted = true;
      this.$nextTick(() => this.$refs.result?.focus({ preventScroll: true }));
      this.state.fieldPurchaseBusy = true;
      try {
        const order = this.order;
        this.bought = await this.actions[order.kind](order.payload);
        // A dropped response can follow a successful debit. Refresh both ownership
        // and balance under the purchase lock before allowing a fresh checkout.
        if (order.portrait && !this.bought) {
          await this.actions.refreshWallet();
          this.bought = this.skin?.owned && this.state.bootstrap?.progression[order.fighter]?.activePortrait === this.skin.id;
        } else if (order.bundle && this.state.walletPurchaseStatus === 'failed' && !this.state.walletUnavailable) {
          await this.actions.refreshWallet();
        }
      } finally {
        this.state.fieldPurchaseBusy = false;
      }
    }
  },
  template: `
    <template v-if="walletPage && !topup">
      <div class="field-values">
        <div><img src="/achievements/season_silver_thread.png" alt="">{{ t.progressionCurrency }}<b>{{ stats.progressionCurrency || 0 }}</b></div>
        <div><img src="/achievements/last_spore.png" alt="">{{ t.profileCurrency }}<b data-testid="wallet-balance">{{ spores }}</b></div>
      </div>
      <p class="purse-note">{{ labels.note }}</p>
      <div role="group" :aria-label="t.fieldWallet" class="purse-tabs">
        <button data-testid="wallet-skins" @click="$emit('shop',$event.currentTarget)">{{ t.shop }} · {{ t.fieldSkins }} · {{ state.lang==='ru' ? 'Рамки' : 'Frames' }}</button>
      </div>
    </template>
    <template v-if="topup || (order && order.kind!=='frame' && !order.bundle)">
      <div class="purse-review">
        <img v-if="product.portrait" class="forest-portrait" :src="product.portrait.path" :alt="product.detail">
        <img v-else-if="!product.item" src="/artifacts/opening_bell_spore.png" alt="">
        <div>
          {{ product.title }}<h3>{{ product.detail }}</h3>
          <strong v-if="product.cost != null">{{ amount(product.cost) }}</strong>
        </div>
      </div>
      <p v-if="!topup && !product.portrait">{{ labels.funds }} · {{ amount(spores) }}</p>
      <p v-if="!submitted && product.cost != null && !state.walletRefreshFailed" class="purse-estimate" role="status">
        {{ product.cost > spores ? labels.missing : labels.after }} {{ amount(Math.abs(spores - product.cost)) }}
      </p>
    </template>
    <p v-if="(order || topup) && !submitted && changed" role="alert">{{ labels.changed }}</p>
    <template v-if="order && order.kind!=='frame'">
      <template v-if="order.bundle">
        <div class="purse-review">
          <img src="/achievements/last_spore.png" alt="">
          <div>
            <h3>+{{ amount(order.bundle.walletAmount) }}</h3>
            {{ t['walletProvider_' + order.bundle.provider] }} · {{ price(order.bundle) }}
          </div>
        </div>
        <p>{{ labels.funds }} · {{ amount(spores) }}</p>
        <p v-if="order.source && !submitted && !state.walletRefreshFailed">{{ product.detail }} · {{ amount(product.cost) }} · {{ estimate(order.bundle) }}</p>
        <p class="purse-note">{{ t.walletPaymentNote }}</p>
      </template>
      <p v-if="!submitted && !changed && skinWarning" class="purse-note" role="status">{{ skinWarning }}</p>
      <template v-if="!submitted && !changed && order.cost > spores">
        <p class="purse-note">{{ order.portrait ? labels.separate : labels.separateOther }}</p>
        <button class="squad-gold" data-testid="wallet-topup" :disabled="busy || state.walletRefreshFailed"
          @click="$emit('topup')">{{ labels.topup }}</button>
      </template>
      <button v-else-if="!submitted && !changed" class="squad-gold" data-testid="wallet-confirm"
        :disabled="busy || state.walletRefreshFailed" @click="submit">
        {{ order.bundle ? labels.pay + ' · ' + price(order.bundle) : order.portrait ? labels.buy : labels.confirm }}
      </button>
      <p v-else-if="submitted" ref="result" tabindex="-1" role="status" class="purse-result">
        <template v-if="busy">{{ t.loading }}</template>
        <template v-else-if="order.bundle">{{ wallet.statusText }}</template>
        <template v-else-if="order.portrait">{{ bought ? labels.done : labels.failed }}</template>
        <template v-else>{{ feedback?.title }} · {{ feedback?.text }}</template>
      </p>
    </template>
    <FieldCatalog v-else-if="!walletPage" :state="state" :t="t" :hero="hero" :portraits="portraits"
      :actions="actions" :spores="spores" :checkout="order?.kind==='frame'"
      @review="(origin,entry) => $emit('checkout',origin,entry)" @topup="$emit('topup')"
      :progress="progress" :preview="page.entry?.item" :selected-id="choice.id"
      @select="choice.id=$event" @fighter="fighter=$event; choice.id=null"
      @preview="(origin,item) => $emit('preview',origin,{fighter:hero.id,item,choice})" @buy="selectSkin">
      <GachaPackCard v-for="pack in packs" :key="pack.id" :pack="pack" card-class="purse-pack">
        <template #actions="{ actions: choices }">
          <button v-for="choice in choices" :key="choice.kind" :data-pack-action="choice.kind"
            @click="selectPack($event.currentTarget, pack, choice)">{{ choice.label }}</button>
        </template>
      </GachaPackCard>
    </FieldCatalog>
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
            :disabled="busy || (topup && changed) || state.walletRefreshFailed" @click="selectBundle($event.currentTarget, bundle)">
            <strong>+{{ bundle.walletAmount }}</strong>{{ price(bundle) }}
            <small v-if="topup && !state.walletRefreshFailed">{{ estimate(bundle) }}</small>
          </button>
        </div>
      </template>
      <template v-else>
        <p role="status">{{ t.walletBundlesUnavailable }}</p>
        <button @click="load">{{ t.fieldReload }}</button>
      </template>
      <p v-if="topup" class="purse-note">{{ topup.portrait ? labels.separate : labels.separateOther }}</p>
      <p role="status" class="purse-note">{{ wallet.statusText || t.walletPaymentNote }}</p>
      <div v-if="wallet.supportEntries.length" class="purse-links">
        <a v-for="link in wallet.supportEntries" :key="link.label" :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
      </div>
    </template>
    <p v-if="!page.entry?.item?.art && state.walletRefreshFailed" role="alert">{{ labels.stale }}</p>
    <button v-if="(!page.entry?.item?.art && state.walletRefreshFailed) || ((walletPage || submitted && order.bundle) && ['pending','opened','confirmed'].includes(state.walletPurchaseStatus))"
      :disabled="busy" @click="refresh">{{ labels.balance }}</button>
  `
};
