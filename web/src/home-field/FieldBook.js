import { RecipesScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { shapeRecipeCatalog } from '@microwavedev/backpack-game-core/client-view-model';
import { artifactFusionRecipes } from '../../../app/shared/artifact-fusions.js';
import { artifactBitmapPath } from '../artifacts/render.js';
import { ArtifactStatSummary } from '../components/ArtifactStatSummary.js';
import { ArtifactCatalogBrowser } from '../components/ArtifactCatalogBrowser.js';
import { WikiScreen } from '../pages/WikiScreen.js';
import { WikiDetailScreen } from '../pages/WikiDetailScreen.js';
import { createMushroomGameApiClient } from '../api.js';

const Article = {
  components: { WikiDetailScreen },
  props: ['state', 'entry', 't'],
  emits: ['read'],
  data() { return { loading: true, selectedWiki: null }; },
  mounted() { this.load(); },
  methods: {
    async load() {
      const [section, slug] = this.entry;
      this.loading = true;
      try {
        this.selectedWiki = await createMushroomGameApiClient(this.state.sessionKey).getRoute('wikiEntry', { section, slug });
      } catch {
        this.selectedWiki = null;
      } finally {
        this.loading = false;
      }
    }
  },
  template: `
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <WikiDetailScreen v-else-if="selectedWiki?.title_ru || selectedWiki?.title_en" embedded
      :state="{ selectedWiki, lang: state.lang }" :t="t"
      @portrait="(origin, entry) => $emit('read', 'portrait', origin, entry)"
      @open-wiki="(entry, origin) => $emit('read', 'article', origin, entry)" />
    <template v-else>
      <p role="alert">{{ t.fieldLoadFailed }}</p>
      <button @click="load">{{ t.fieldReload }}</button>
    </template>
  `
};

// Share the Classic library's locale, category, portrait and search policies.
const LibraryIndex = {
  extends: WikiScreen,
  props: ['state', 't', 'selected'],
  emits: ['read','open-wiki'],
  template: `
    <div class="book-tools">
      <input type="search" v-model="query" :aria-label="t.bookSearch" :placeholder="t.bookSearch">
      <select v-model="activeCategory" :aria-label="t.bookFilter">
        <option v-for="cat in categories" :value="cat.key">{{ label(cat) }} · {{ cat.entries.length }}</option>
      </select>
    </div>
    <div class="book-list" :key="query + activeCategory">
      <button v-for="entry in filteredEntries" :key="entry.section + entry.slug" class="book-row"
        :data-testid="'book-' + entry.slug" :aria-current="selected?.[0] === entry.section && selected[1] === entry.slug"
        @click="$emit('read', 'article', $event.currentTarget, [entry.section, entry.slug])">
        <i v-if="entry.imagePath && entry.section === 'characters'" class="squad-face">
          <span :class="entry.slug"><img :src="entry.imagePath" alt=""></span>
        </i>
        <img v-else-if="entry.imagePath" :src="entry.imagePath" alt="">
        <span><small v-if="activeCategory === 'all'">{{ categoryName(entry.section) }}</small>{{ title(entry) }}</span>
      </button>
      <p v-if="!filteredEntries.length" role="status">{{ t.bookEmpty }}</p>
    </div>
  `
};

const RecipeLeaf = {
  components: { ArtifactStatSummary },
  props: ['item','catalog','state','t'],
  emits: ['read'],
  methods: {
    image: artifactBitmapPath,
    ...Object.fromEntries(['artifactName','artifactDescription','footprintLabel','previewOrientation','familyLabel','priceLabel']
      .map(key => [key, ArtifactCatalogBrowser.methods[key]])),
    availability({ counts }) {
      const places = Object.entries(counts);
      return places.filter(([, count]) => count).map(([place, count]) => this.t[place] + ' ×' + count).join(' · ')
        || (places.length ? this.t.bookAbsent : '');
    }
  },
  template: `
    <article v-if="item?.artifact" data-testid="book-artifact">
      <header class="book-hero">
        <img :src="image(item.artifact)" alt="">
        <div>
          <small>{{ item.ingredients.length ? t.recipeFusionOnly : familyLabel(item.artifact) }}</small>
          <h3>{{ artifactName(item.artifact) }}</h3>
          {{ t.artifactCatalogFootprint }} {{ footprintLabel(item.artifact) }}
          <template v-if="item.artifact.family === 'bag'"> · {{ t.artifactCatalogSlots }} {{ item.artifact.slotCount }}</template>
          <template v-else-if="!item.ingredients.length && !item.artifact.starterOnly && !item.artifact.characterItem">
            · {{ t.artifactCatalogPrice }} {{ priceLabel(item.artifact) }}
          </template>
        </div>
      </header>
      <ArtifactStatSummary root-class="book-stats" :aria-label="artifactName(item.artifact)" :artifact="item.artifact" :lang="state.lang">
        <template #items="{ items }">
          <span v-for="stat in items" class="book-stat">{{ stat.label }} <strong>{{ stat.text }}</strong></span>
        </template>
      </ArtifactStatSummary>
      <p>{{ artifactDescription(item.artifact) }}</p>
      <small v-if="!item.ingredients.length">{{ availability(item) }}</small>
      <template v-for="kind in ['ingredients','results']">
        <section v-if="item[kind].length" :data-testid="'book-' + kind">
          <h4>{{ kind === 'ingredients' ? t.recipeIngredients : t.bookUsed }}</h4>
          <button v-for="id in item[kind]" class="book-row" :disabled="!catalog.get(id)?.artifact"
            @click="$emit('read', 'artifact', $event.currentTarget, id)">
            <template v-if="catalog.get(id)?.artifact">
              <img :src="image(catalog.get(id).artifact)" alt="">
              <span>{{ artifactName(catalog.get(id).artifact) }}<small>{{ availability(catalog.get(id)) }}</small></span>
            </template>
            <template v-else>{{ t.bookMissing }}</template>
          </button>
        </section>
      </template>
      <p v-if="item.ingredients.length">{{ t.bookRule }}</p>
    </article>
    <p v-else role="status">{{ t.bookMissing }}</p>
  `
};

export const FieldBook = {
  components: { RecipesScreen, LibraryIndex, RecipeLeaf, Article },
  props: ['state','t','page','details','actions','prep'],
  emits: ['read','collapse','index'],
  data() { return { query: '', filter: 'all', loading: false, wide: false, visitedRecipes: this.page.name === 'recipes' }; },
  mounted() {
    this.spread = matchMedia('(min-width: 761px)');
    this.wide = this.spread.matches;
    this.spread.addEventListener('change', this.resize);
  },
  beforeUnmount() { this.spread.removeEventListener('change', this.resize); },
  watch: {
    tab(value) { if (value === 'recipes') this.visitedRecipes = true; }
  },
  computed: {
    tab() { return this.page.tab || this.page.name; },
    catalog() {
      const s = this.state;
      const hero = s.bootstrap.activeCharacterId || s.bootstrap.activeMushroomId;
      const run = s.gameRun;
      const current = run?.status === 'active' && (run.characterId || run.mushroomId) === hero;
      return shapeRecipeCatalog({
        artifacts: s.bootstrap.artifacts || [], recipes: artifactFusionRecipes,
        sources: current ? {
          bookGrid: [...s.builderItems, ...s.activeBags].map(row => row.artifactId),
          bookStorage: s.containerItems.map(row => row.artifactId),
          bookShop: s.gameRunShopOffer
        } : {}
      });
    },
    matches() {
      const needle = this.query.trim().toLowerCase();
      const results = artifactFusionRecipes.map(r => this.catalog.get(r.resultArtifactId));
      const others = [...this.catalog.values()].filter(item => !item.ingredients.length && item.artifact);
      return [...results, ...others].filter(item => {
        if (this.filter === 'fusion' && !item.ingredients.length) return false;
        if (!['all','fusion'].includes(this.filter) && item.artifact?.family !== this.filter) return false;
        return !needle || [item, ...item.ingredients.map(id => this.catalog.get(id))].some(row =>
          Object.values(row?.artifact?.name || {}).some(name => name.toLowerCase().includes(needle)));
      });
    }
  },
  methods: {
    image: artifactBitmapPath,
    name: ArtifactCatalogBrowser.methods.artifactName,
    resize(event) { this.wide = event.matches; },
    read(...args) { this.$emit('read', ...args); },
    async reload() {
      this.loading = true;
      try { await this.actions.loadHomeList('wikiHome'); }
      finally { this.loading = false; }
    }
  },
  template: `
    <div class="field-book woodland-library" :class="{ reading: details.length }">
      <div v-for="detail in details" :key="detail.token" v-show="detail === details.at(-1)"
        class="book-paper" tabindex="0" :data-page="detail.name">
        <Article v-if="detail.name === 'article'" :entry="detail.entry" :state="state" :t="t" @read="read"/>
        <RecipeLeaf v-else :item="catalog.get(detail.entry)" :state="state" :t="t" :catalog="catalog" @read="read"/>
      </div>
      <aside class="book-index">
        <nav>
          <button v-for="key in ['wiki','recipes']" :aria-pressed="tab === key" :data-testid="'book-' + key"
            @click="$emit('index', key, $event.currentTarget)">
            <img :src="page.icons[key]" alt="">{{ key === 'wiki' ? t.fieldLibrary : t.fieldRecipes }}
          </button>
        </nav>
        <div v-show="tab === 'wiki'" class="book-column">
          <p v-if="loading" role="status">{{ t.loading }}</p>
          <template v-else-if="state.homeListErrors?.wikiHome || !state.wikiHome">
            <p role="alert">{{ t.fieldLoadFailed }}</p>
            <button @click="reload">{{ t.fieldReload }}</button>
          </template>
          <LibraryIndex v-else :selected="details.at(-1)?.entry" :state="state" :t="t" @read="read" />
        </div>
        <RecipesScreen v-if="visitedRecipes" v-show="tab === 'recipes'" class="book-column">
          <template #catalog>
            <div class="book-tools">
              <input type="search" v-model="query" :placeholder="t.bookFind" :aria-label="t.bookFind">
              <select v-model="filter" :aria-label="t.bookFilter">
                <option value="all">{{ t.artifactCatalogAll }}</option>
                <option value="fusion">{{ t.artifactGroupFusion }}</option>
                <option v-for="key in ['damage','armor','stun','bag']" :value="key">{{ t['artifactFamily_' + key] }}</option>
              </select>
            </div>
            <div class="book-list" :key="query + filter">
              <button class="book-row" v-for="item in matches" :key="item.id" :data-testid="'book-' + item.id"
                :aria-current="wide && (details.at(-1)?.entry ?? matches[0]?.id) === item.id" :disabled="!item.artifact"
                @click="read('artifact', $event.currentTarget, item.id)">
                <img v-if="item.artifact" :src="image(item.artifact)" alt="">
                <span>
                  {{ item.artifact ? name(item.artifact) : t.bookMissing }}
                  <span v-if="item.ingredients.length" class="book-formula">
                    <b aria-hidden="true">=</b>
                    <template v-for="(id, index) in item.ingredients">
                      <b v-if="index" aria-hidden="true">+</b>
                      <img v-if="catalog.get(id)?.artifact" class="book-mini" :src="image(catalog.get(id).artifact)"
                        :alt="name(catalog.get(id).artifact)">
                      <b v-else role="img" :aria-label="t.bookMissing">?</b>
                    </template>
                  </span>
                </span>
              </button>
              <p v-if="!matches.length" role="status">{{ t.bookEmpty }}</p>
            </div>
          </template>
        </RecipesScreen>
      </aside>
      <div v-if="wide" v-show="!details.length" :key="tab === 'recipes' && matches[0]?.id" class="book-paper book-preview">
        <RecipeLeaf v-if="tab === 'recipes' && matches.length" :item="matches[0]" :state="state" :t="t" :catalog="catalog" @read="read"/>
        <div v-else class="book-cover"><img :src="page.icons[tab]" alt="">{{ tab === 'wiki' ? t.bookIntro : t.bookEmpty }}</div>
      </div>
      <button v-if="prep" data-testid="book-collapse" class="book-collapse" @click="$emit('collapse')">{{ t.bookFold }}</button>
    </div>
  `
};
