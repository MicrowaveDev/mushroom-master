import { skinOpensClassic } from './eligibility.js';
import { squadCopy } from './squad-copy.js';
import { skinName } from './skin-name.js';
import { FrameFitting } from './FrameFitting.js';
import { frameCopy, framePrice, frameStatus } from './frame-copy.js';
import { RecapFrame, recapFrames, defaultFrame } from './RecapFrame.js';
import './catalog.css';

const copy = {
  ru: { frames: 'Рамки', preview: 'Примерить', equip: 'Надеть', retry: 'Не удалось надеть облик', buy: 'Проверить цену', short: 'Не хватает', note: 'Примерка бесплатна. «Купить и надеть» сменит портрет бойца.', fighter: 'Боец',
    empty: 'Нет доступных обликов',
    owned: 'В наличии', equipped: 'Надет', random: 'Из набора', locked: 'Закрыт', missing: 'Рамка не загрузилась' },
  en: { frames: 'Frames', preview: 'Preview', equip: 'Equip', retry: 'Could not equip skin', buy: 'Check price', short: 'Short by', note: 'Preview for free. “Buy and equip” changes the fighter’s portrait.', fighter: 'Fighter',
    empty: 'No skins available',
    owned: 'Owned', equipped: 'Equipped', random: 'From a pack', locked: 'Locked', missing: 'Frame failed to load' }
};

export const FieldCatalog = {
  inject: { estateShop: { default: () => null } },
  components: { RecapFrame, FrameFitting },
  props: ['state', 't', 'hero', 'portraits', 'progress', 'preview', 'actions', 'spores', 'checkout', 'selectedId'],
  emits: ['select', 'fighter', 'preview', 'buy', 'review', 'topup'],
  data: () => ({ victory: new URL('./recap/thalla-cleared.png', import.meta.url).href, frames: recapFrames, category: 'skins', failed: [], pending: false, error: false }),
  watch: { category() { this.failed = []; } },
  computed: {
    estate() { return this.estateShop(); },
    lang() { return this.state.lang; },
    labels() { return copy[this.lang]; },
    equipped() { return this.progress.activePortrait || 'default'; },
    selected() {
      return this.products.find(item => item.id === this.selectedId)
        || this.products.find(item => this.available(item)) || this.products[0];
    },
    deficit() {
      const item = this.selected;
      const delta = (item.price ?? item.cost) - this.spores;
      return delta > 0 ? this.labels.short + ' ' + framePrice(delta, this.lang) : '';
    },
    skinWarning() {
      return this.canEquip && skinOpensClassic(this.state.bootstrap, this.hero.id, this.selected.id)
        ? squadCopy[this.lang].skinClassic : '';
    },
    canEquip() { return this.selected?.unlocked && this.selected.id !== this.equipped; },
    frameTitle() { return frameCopy[this.lang].title; },
    products() {
      if (this.category === 'frames') return this.frames;
      return [...this.portraits].sort((a,b) => Number(a.id === 'default') - Number(b.id === 'default'));
    }
  },
  methods: {
    choose(item) {
      this.error = false;
      this.$emit('select', item.id);
    },
    async act(origin) {
      const item = this.selected;
      if (this.pending || this.state.fieldPurchaseBusy || !item) return;
      if (this.available(item)) {
        this.choose(item);
        return this.$emit('buy', origin, item, this.name(item));
      }
      if (!this.canEquip) return;
      this.pending = true;
      try {
        this.error = !await this.actions.switchPortrait({ mushroomId: this.hero.id, portraitId: item.id });
      } catch {
        this.error = true;
      } finally {
        this.pending = false;
      }
    },
    name(item) {
      return item[this.lang] || skinName(this.hero.id, item, this.lang);
    },
    available(item) {
      const cost = item.price ?? item.cost;
      return item.id !== this.equipped && !item.unlocked && item.purchaseAvailable && Number.isFinite(cost) && cost >= 0;
    },
    status(item) {
      if (item.art) {
        const snapshot = this.state.bootstrap.windowFrames;
        const row = snapshot?.items?.find(i => i.assetId === item.id);
        if (snapshot && !row) return frameCopy[this.lang].unavailable;
        return frameStatus(row, item.id === (snapshot?.selectedId || defaultFrame), this.lang);
      }
      if (item.id === (this.progress.activePortrait || 'default')) return this.labels.equipped;
      if (item.unlocked) return this.labels.owned;
      return item.rollAvailable ? this.labels.random : this.labels.locked;
    }
  },
  template: `
    <FrameFitting v-if="preview?.art" :preview="preview" :checkout="checkout" :state="state" :t="t"
      :actions="actions" :spores="spores" @review="(origin,entry) => $emit('review',origin,entry)" @topup="$emit('topup')" />
    <section v-else class="catalog showcase" :class="{ 'catalog-preview': preview }">
      <div v-if="!preview" class="catalog-tabs" :class="{ 'with-plot': estate }" role="group" :aria-label="t.shop">
        <button v-for="key in ['skins','frames']" :key="key" :data-testid="'catalog-'+key"
          :disabled="pending" :aria-pressed="category===key" @click="category=key">{{ key==='skins' ? t.fieldSkins : labels.frames }}</button>
        <button v-if="estate" data-testid="catalog-estate" :disabled="pending" :aria-pressed="category==='estate'"
          @click="category='estate'">{{ estate.copy.tab }}</button>
        <label v-if="category==='skins'">
          <span class="squad-face" aria-hidden="true"><span :class="hero.id"><img :src="hero.imagePath" alt=""></span></span>
          <select :value="hero.id" :aria-label="labels.fighter" :disabled="pending" @change="error=false; $emit('fighter',$event.target.value)">
            <option v-for="h in state.bootstrap.characters" :value="h.id" :key="h.id">{{ name(h) }}</option>
          </select>
        </label>
      </div>
      <component v-if="category==='estate' && estate" :is="estate.product" :shop="estate" />
      <template v-else-if="category==='frames'">
        <h3>{{ frameTitle }}</h3>
        <div class="catalog-grid">
          <article v-for="item in frames" :key="item.id">
            <div class="catalog-sample">
              <p v-if="failed.includes(item.id)" role="alert">{{ labels.missing }}</p>
              <RecapFrame v-else :frame-id="item.id" @fallback="failed.push(item.id)">
                <div class="catalog-win"><img :src="victory" alt=""></div>
              </RecapFrame>
            </div>
            <h3>{{ name(item) }}</h3>
            <button class="catalog-view" :aria-label="labels.preview+' · '+name(item)"
              @click="$emit('preview',$event.currentTarget,item)">{{ labels.preview }}</button>
            <strong>{{ status(item) }}</strong>
          </article>
        </div>
      </template>
      <template v-else>
        <div v-if="preview && selected" class="skin-stage">
          <img class="forest-portrait" :src="selected.path" :alt="name(selected)">
          <h3>{{ name(hero) }} · {{ name(selected) }}</h3>
        </div>
        <div v-if="!preview && selected" class="skin-line">
          <h3>{{ name(selected) }}</h3>
          <button class="catalog-view" :disabled="pending"
            @click="$emit('preview',$event.currentTarget,selected)">{{ labels.preview }}</button>
        </div>
        <div class="skin-grid" :aria-label="t.fieldSkins" role="group">
          <article v-for="item in products" :key="hero.id + item.id">
            <button class="skin-tile" :aria-pressed="selected.id===item.id" :aria-current="equipped===item.id"
              :data-skin="item.id" :disabled="pending" @click="choose(item)">
              <img :class="preview ? 'skin-thumb' : 'forest-portrait'" :data-portrait="item.id" :src="item.path" alt="">
              <strong :class="{ 'field-sr':preview }">{{ name(item) }}</strong>
              <span v-if="equipped===item.id" class="skin-active">{{ labels.equipped }}</span>
              <span v-else-if="available(item)" class="skin-cost"><img src="/achievements/last_spore.png" :alt="t.profileCurrency">{{ item.price ?? item.cost }}</span>
              <span v-else>{{ status(item) }}</span>
            </button>
          </article>
        </div>
        <p v-if="!products.length">{{ labels.empty }}</p>
        <p v-if="!preview && selected && available(selected)" class="purse-note">{{ labels.note }}</p>
        <slot v-if="!preview"/>
        <div v-if="selected" class="skin-command">
          <p v-if="available(selected) && deficit && !state.walletRefreshFailed" class="purse-estimate" role="status">{{ deficit }}</p>
          <p v-if="skinWarning" role="status" class="purse-note">{{ skinWarning }}</p>
          <p v-if="error" role="alert">{{ labels.retry }}</p>
          <button data-testid="skin-action" :class="{ 'squad-gold': available(selected) || canEquip }"
            :aria-disabled="pending || (!available(selected) && !canEquip)" @click="act($event.currentTarget)">
            <template v-if="available(selected)">
              <span>{{ labels.buy }}</span>
              <span class="catalog-price"><img src="/achievements/last_spore.png" :alt="t.profileCurrency">{{ selected.price ?? selected.cost }}</span>
            </template>
            <template v-else>{{ pending ? t.loading : canEquip ? labels.equip : status(selected) }}</template>
          </button>
        </div>
      </template>
    </section>`
};
