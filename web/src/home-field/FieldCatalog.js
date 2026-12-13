import { RecapFrame, recapFrames, defaultFrame } from './RecapFrame.js';
import { replayPortraitConfig } from '../replay-portrait-config.js';
import './catalog.css';

const copy = {
  ru: { frames: 'Рамки', preview: 'Примерка', buy: 'Купить', fighter: 'Боец', default: 'По умолчанию',
    soon: 'Скоро', result: 'Итоги забега', only: 'Только примерка', empty: 'Нет доступных обликов',
    hint: 'Сменить облик можно в отряде', owned: 'В наличии', equipped: 'Надет', random: 'Из набора', locked: 'Закрыт', missing: 'Рамка не загрузилась' },
  en: { frames: 'Frames', preview: 'Preview', buy: 'Buy', fighter: 'Fighter', default: 'Default',
    soon: 'Coming soon', result: 'Run summary', only: 'Preview only', empty: 'No skins available',
    hint: 'Change skins in Squad', owned: 'Owned', equipped: 'Equipped', random: 'From a pack', locked: 'Locked', missing: 'Frame failed to load' }
};

export const FieldCatalog = {
  components: { RecapFrame },
  props: ['state', 't', 'spores', 'hero', 'portraits', 'progress', 'preview'],
  emits: ['fighter', 'preview', 'buy'],
  data: () => ({ victory: new URL('./recap/thalla-cleared.png', import.meta.url).href, frames: recapFrames, defaultFrame, category: 'skins', failed: [] }),
  watch: { category() { this.failed = []; } },
  computed: {
    lang() { return this.state.lang; },
    labels() { return copy[this.lang]; },
    products() {
      if (this.preview?.art) return [this.preview];
      if (this.preview) return this.portraits.filter(p => p.id === this.preview.id);
      if (this.category === 'frames') return this.frames;
      return [...this.portraits].sort((a,b) => Number(a.id === 'default') - Number(b.id === 'default'));
    }
  },
  methods: {
    replayPortraitConfig,
    name(item) { return item[this.lang] || item.name?.[this.lang] || item.name?.en || item.name; },
    available(item) { return !item.unlocked && item.purchaseAvailable && Number.isFinite(item.price ?? item.cost) && (item.price ?? item.cost) >= 0; },
    status(item) {
      if (item.art) return item.id === defaultFrame ? this.labels.default : this.labels.soon;
      if (item.id === (this.progress.activePortrait || 'default')) return this.labels.equipped;
      if (item.unlocked) return this.labels.owned;
      return item.rollAvailable ? this.labels.random : this.labels.locked;
    }
  },
  template: `
    <section class="catalog" :class="{ 'catalog-preview': preview }">
      <template v-if="!preview">
        <div class="catalog-tabs" role="group" :aria-label="t.shop">
          <button v-for="key in ['skins','frames']" :key="key" :data-testid="'catalog-'+key"
            :aria-pressed="category===key" @click="category=key">{{ key==='skins' ? t.fieldSkins : labels.frames }}</button>
          <span><img src="/achievements/last_spore.png" :alt="t.profileCurrency"> {{ spores }}</span>
        </div>
        <label v-if="category==='skins'">{{ labels.fighter }}
          <select :value="hero.id" @change="$emit('fighter',$event.target.value)">
            <option v-for="h in state.bootstrap.characters" :value="h.id" :key="h.id">{{ name(h) }}</option>
          </select>
        </label>
        <h3 v-else>{{ labels.result }}</h3>
      </template>
      <div class="catalog-grid">
        <article v-for="item in products" :key="hero.id + item.id">
          <div v-if="item.art" class="catalog-sample">
            <p v-if="failed.includes(item.id)" role="alert">{{ labels.missing }}</p>
            <RecapFrame v-else :frame-id="item.id" @fallback="failed.push(item.id)">
              <div class="catalog-win"><b v-if="preview">{{ lang==='ru' ? 'Победа' : 'Victory' }}</b><img :src="victory" alt=""></div>
            </RecapFrame>
          </div>
          <img v-else class="forest-portrait" :style="{objectPosition: replayPortraitConfig(hero.id,item.id).imagePosition}"
            :src="item.path" :alt="name(item)">
          <h3>{{ name(item) }}</h3>
          <small v-if="preview">{{ item.art ? labels.only : name(hero) }}</small>
          <button v-if="!preview" class="catalog-view" :aria-label="labels.preview+' · '+name(item)"
            @click="$emit('preview',$event.currentTarget,item)">{{ labels.preview }}</button>
          <button v-if="!item.art" :class="{ 'squad-gold': available(item) }" :data-skin="item.id"
            :aria-disabled="!available(item)" :aria-label="name(item)+' · '+(available(item) ? labels.buy+' · '+(item.price ?? item.cost)+' '+t.profileCurrency : status(item))"
            @click="available(item) && $emit('buy',$event.currentTarget,item)">
            <template v-if="available(item)">{{ labels.buy }} <span><img src="/achievements/last_spore.png" alt="">{{ item.price ?? item.cost }}</span></template>
            <template v-else>{{ status(item) }}</template>
          </button>
          <strong v-else>{{ status(item) }}</strong>
        </article>
      </div>
      <p v-if="!products.length">{{ labels.empty }}</p>
      <p v-if="preview && !preview.art && products[0]?.unlocked" class="purse-note">{{ labels.hint }}</p>
      <slot v-if="!preview && category==='skins'"/>
    </section>`
};
