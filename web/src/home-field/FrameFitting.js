import { RecapFrame, recapFrames, defaultFrame } from './RecapFrame.js';
import { frameShop } from './frame-shop.js';
import { frameCopy, framePrice, frameStatus } from './frame-copy.js';
import './frame-fitting.css';

const outcomes = {
  win: new URL('./recap/thalla-cleared.png', import.meta.url).href,
  loss: new URL('./recap/thalla-eliminated.png', import.meta.url).href
};

export const FrameFitting = {
  components: { RecapFrame },
  props: ['state', 'actions', 't', 'spores', 'preview', 'checkout'],
  emits: ['review', 'topup'],
  data() {
    return { frames: recapFrames, outcomes, result: 'win', selected: this.preview.id,
      shop: frameShop(this.state, this.actions), missing: false, failed: [] };
  },
  computed: {
    lang() { return this.state.lang; },
    labels() { return frameCopy[this.lang]; },
    frame() { return this.frames.find(f => f.id === this.selected); },
    snapshot() { return this.state.bootstrap.windowFrames; },
    saved() { return this.snapshot?.selectedId || defaultFrame; },
    item() { return this.snapshot?.items?.find(i => i.assetId === this.selected); },
    status() {
      if (this.missing) return this.labels.missing;
      if (this.shop.stale || (this.snapshot && this.state.walletRefreshFailed)) return this.labels.stale;
      if (this.snapshot && !this.item) return this.labels.unavailable;
      if (this.offer) return this.checkout ? this.labels.title : this.labels.preview;
      return frameStatus(this.item, this.selected === this.saved, this.lang);
    },
    offer() {
      const row = this.item;
      return this.selected !== this.saved && row?.access === 'offer' && row.canAcquire && !row.owned && row.offerVersion &&
        row.currencyCode === 'soft_coin' && Number.isSafeInteger(row.price) && row.price >= 0;
    },
    busy() { return this.shop.busy || this.state.fieldPurchaseBusy; }
  },
  watch: {
    snapshot() {
      this.shop = frameShop(this.state, this.actions);
    }
  },
  mounted() {
    if (!this.checkout && this.snapshot) this.shop.read();
  },
  methods: {
    framePrice,
    async submit() {
      if (this.busy) return;
      if (this.offer && !this.checkout) return this.$emit('review', this.$refs.submit, {
        kind: 'frame', item: this.frame, title: this.labels.title, detail: this.frame[this.lang],
        cost: this.item.price, offerVersion: this.item.offerVersion
      });
      this.$refs.status.focus();
      if (this.offer) await this.shop.buy(this.item);
      else if (this.item?.canEquip && this.selected !== this.saved) await this.shop.apply(this.item);
    }
  },
  template: `
    <section class="catalog catalog-preview frame-fitting">
      <h3 v-if="!checkout">{{ labels.title }}</h3>
      <template v-if="!checkout">
        <div class="catalog-tabs" role="group" :aria-label="labels.title">
          <button v-for="(_, key) in outcomes" :key="key" :data-result="key"
            :aria-pressed="result===key" @click="result=key">{{ labels[key] }}</button>
        </div>
        <div class="catalog-sample">
          <RecapFrame :frame-id="selected" @fallback="missing=!!$event">
            <div class="catalog-win"><b>{{ labels[result] }}</b><img :src="outcomes[result]" alt=""></div>
          </RecapFrame>
        </div>
        <div class="frame-choices" role="group" :aria-label="labels.preview">
          <button v-for="f in frames" :key="f.id" :data-choice="f.art"
            :aria-pressed="selected===f.id" @click="selected=f.id">
            <RecapFrame v-if="!failed.includes(f.id)" :frame-id="f.id" @fallback="failed.push(f.id)">
              <span v-if="saved===f.id" :aria-label="labels.saved" role="img">✓</span>
            </RecapFrame>
            <small v-else>{{ labels.missing }}</small>
            <b>{{ f[lang] }}</b>
          </button>
        </div>
      </template>
      <div role="status" tabindex="-1" ref="status" class="frame-status">
        <strong>{{ frame[lang] }}</strong>
        <div>{{ status }}</div>
        <div v-if="busy">{{ t.loading }}</div>
        <div v-else-if="shop.target===selected && shop.error">{{ labels[shop.error] }}</div>
      </div>
      <button v-if="shop.stale || (snapshot && state.walletRefreshFailed)" :disabled="busy" @click="shop.read()">{{ labels.retry }}</button>
      <template v-else-if="!missing">
        <div v-if="checkout && offer" class="frame-bill">
          <div>{{ labels.balance }} · {{ t.profileCurrency }} <b>{{ spores }}</b></div>
          <div>{{ labels.cost }} <b>{{ item.price }}</b></div>
          <div>{{ spores >= item.price ? labels.left : labels.short }} <b>{{ Math.abs(spores-item.price) }}</b></div>
        </div>
        <p v-if="checkout && offer" class="purse-note">{{ labels.separate }}</p>
        <button v-if="checkout && offer && spores < item.price" class="squad-gold" data-testid="wallet-topup"
          :disabled="busy" @click="$emit('topup')">{{ labels.topup }}</button>
        <button v-else-if="offer || (item?.canEquip && item.owned && selected!==saved)"
          ref="submit" class="squad-gold" data-testid="frame-action" :disabled="busy" @click="submit">
          {{ !offer ? labels.apply : !item.price ? labels.claim : checkout ? labels.confirm : labels.buy }}
          <span v-if="offer && item.price" class="catalog-price">{{ framePrice(item.price, lang) }}</span>
        </button>
      </template>
    </section>`
};
