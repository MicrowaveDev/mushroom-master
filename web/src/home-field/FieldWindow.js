import { FieldBook } from './FieldBook.js';
import { FieldPage } from './FieldPage.js';
import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';
import { FieldJournal, JournalDetail } from './FieldJournal.js';

export const illustrations = Object.freeze({
  profile: new URL('./woodland/journal.png', import.meta.url).href,
  friends: new URL('./woodland/friends.png', import.meta.url).href,
  leaderboard: '/season-ranks/gold.png',
  shop: '/artifacts/starter_bag.png',
  notifications: '/artifacts/opening_bell_spore.png',
  wiki: new URL('./woodland/library.png', import.meta.url).href,
  recipes: '/artifacts/ferment_phial.png',
  settings: new URL('./woodland/settings.png', import.meta.url).href,
  classic: new URL('./woodland/classic.png', import.meta.url).href
});

// Same-document history belongs to this visit to the meadow only.
// Never reconstruct a scene or player data from a browser history entry.
export const FieldWindow = {
  name: 'FieldWindow',
  components: { FieldBook, GameDialog, FieldJournal, JournalDetail, FieldPage },
  props: ['prep', 'state', 't', 'getMushroom', 'portraitPosition', 'status', 'stats',
    'actions', 'activityGroups', 'spores', 'getArtifact', 'resolveWalletSurface'],
  emits: ['cover', 'classic', 'rustle'],
  data() {
    return { illustrations, slide: null, pages: [], parked: [], folded: false, returning: false };
  },
  computed: {
    visible() { return !!this.top && !this.folded; },
    book() { return this.pages.find(p => ['wiki','recipes'].includes(p.name)); },
    panels() { return this.pages.filter(p => !['article','artifact','portrait'].includes(p.name)); },
    portrait() { return this.top === 'portrait' ? this.pages.at(-1).entry : null; },
    top() { return this.pages.at(-1)?.name; },
    entries() {
      return {
        profile: this.t.fieldJournal, friends: this.t.friends, leaderboard: this.t.leaderboard,
        shop: this.t.shop, wiki: this.t.fieldLibrary, recipes: this.t.fieldRecipes
      };
    },
    title() {
      if (this.portrait) return this.t.fieldLibrary;
      const entry = this.pages.at(-1)?.entry;
      if (entry?.topup) return this.state.lang === 'ru' ? 'Пополнение' : 'Top up';
      if (entry?.kind === 'buy') return this.state.lang === 'ru' ? 'Цена облика' : 'Skin price';
      return {
        ...this.entries, playerCard: this.t.fieldPlayerProfile, notifications: this.t.notifications, abandon: this.t.abandonConfirmTitle, settings: this.t.settings, menu: this.t.fieldMenu, squad: this.t.fieldSquad, skins: this.t.fieldSkins,
        preview: this.state.lang === 'ru' ? 'Примерка' : 'Preview', wallet: this.t.fieldWallet, checkout: this.t.fieldConfirm, article: this.t.fieldLibrary, artifact: this.t.fieldRecipes,
        record: this.t.gameSummaryTitle, playback: [this.t.journalReplay, entry?.numberLabel].filter(Boolean).join(' · '),
        journey: this.t.homeJourneyExit, limit: this.t.homeArenaDailyLimit
      }[this.pages.at(-1)?.tab || this.top];
    }
  },
  watch: {
    'pages.length'(depth, previous) {
      this.slide?.cancel();
      // Book details fade in place. Keep the catalog and its back button still.
      if (this.book && previous >= this.panels.length) return;
      if (!depth || !this.visible || document.documentElement.classList.contains('reduced-motion') ||
          matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.$nextTick(() => {
        const sheet = this.$refs.sheet?.$el;
        const start = previous ? 'translateX(' + (depth > previous ? 18 : -18) + 'px)'
          : matchMedia('(max-width: 720px)').matches ? 'translateY(22px)' : 'translateX(22px)';
        this.slide = sheet?.animate([{ transform: start }, { transform: 'none' }],
          { duration: previous ? 150 : 180, easing: 'ease-out' });
      });
    },
    'state.sessionKey'() { this.closeStore(); },
    // Keep the current step in the tutorial controller across nested pages.
    visible(open) { this.actions.setWindowOpen(open); }
  },
  mounted() {
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.hide();
    window.addEventListener('storage', this.sessionChanged);
    window.addEventListener('popstate', this.pop, true);
  },
  beforeUnmount() {
    this.slide?.cancel();
    if (this.visible) this.actions.setWindowOpen(false);
    window.removeEventListener('storage', this.sessionChanged);
    window.removeEventListener('popstate', this.pop, true);
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    // Reduced motion can open either gate sheet between a gate tap and its synthetic click.
    // Only a new press on this backdrop should dismiss the sheet.
    backdropClick(event) {
      if (['journey', 'limit'].includes(this.top) && event.target === event.currentTarget &&
          event.detail && this.backdropPress !== event.currentTarget) {
        event.stopImmediatePropagation();
      }
      this.backdropPress = null;
    },
    sessionChanged(event) {
      if ((!event.key || event.key === 'sessionKey') && event.newValue !== this.state.sessionKey) this.closeStore();
    },
    closeStore() {
      if (this.pages.some(page => page.name === 'shop')) this.home();
    },
    // Minimize the native sheet while retaining its live pages and their scroll.
    // Remove its history markers until the user reopens it from preparation.
    collapse() {
      if (this.returning) return;
      this.folding = true;
      this.home();
    },
    resume(origin) {
      if (!this.folded) return this.open('recipes', origin);
      this.folded = false;
      this.pages[0].origin = origin;
      for (const page of this.pages) page.pushed = this.push(page.token);
      this.$refs.sheet.$el.showModal();
      this.$refs.sheet.focusStart();
      this.telegram?.show();
    },
    push(token) {
      try {
        history.pushState({ ...history.state, meadow: token }, '', this.source);
        return true;
      } catch {
        return false;
      }
    },
    open(name, origin = document.activeElement, entry) {
      if (this.returning || (!['article','artifact'].includes(name) && this.pages.some(page => page.name === name))) return;
      // A minimized recipe stays mounted while another workshop tool uses the sheet.
      if (this.folded) {
        this.parked = this.pages;
        this.pages = [];
        this.folded = false;
        this.$refs.sheet.$el.showModal();
      }
      if (!this.pages.length) {
        this.source = location.href;
        this.$emit('cover', name);
        this.telegram?.show();
      }
      const token = performance.timeOrigin + performance.now();
      const pushed = this.push(token);
      this.pages.push({ name, origin, token, entry, pushed, icons: illustrations });
      if (name !== 'portrait') this.$nextTick(() => this.$refs.sheet?.focusStart());
    },
    topup() {
      if (this.returning || this.top !== 'checkout') return;
      // Reuse the review's history slot. Back returns to the selected product,
      // including when the original wallet is still mounted under the shop.
      const page = this.pages.at(-1);
      Object.assign(page, { name: 'wallet', entry: { topup: page.entry } });
      this.$nextTick(() => this.$refs.sheet?.focusStart());
    },
    read(name, origin, entry) {
      if (this.returning || this.portrait) return;
      // Following a backlink should revisit the original leaf, including its scroll.
      const index = this.pages.findIndex(p => p.name === name && (name === 'article'
        ? p.entry[0] === entry[0] && p.entry[1] === entry[1]
        : p.entry === entry));
      if (index < 0) return this.open(name, origin, entry);
      if (index + 1 < this.pages.length) this.returnToBook(index + 1);
    },
    index(tab, origin) {
      if (this.returning) return;
      this.book.tab = tab;
      const depth = this.panels.length;
      if (depth === this.pages.length) return;
      this.pages[depth].origin = origin;
      this.returnToBook(depth);
    },
    returnToBook(depth) {
      const steps = this.pages.slice(depth).filter(p => p.pushed).length;
      if (!steps) return this.restore(depth);
      this.returning = true;
      history.go(-steps);
    },
    home() {
      if (this.returning) return;
      const depth = this.pages.filter(page => page.pushed).length;
      if (!depth) return this.restore(0);
      this.returning = true;
      history.go(-depth);
    },
    back() {
      if (this.folded || !this.top || this.returning) return;
      this.returning = true;
      if (history.state?.meadow === this.pages.at(-1).token) history.back();
      else this.restore(this.pages.length - 1);
    },
    pop(event) {
      if (this.folded || !this.top || location.href !== this.source) return;
      event.stopImmediatePropagation();
      const depth = this.pages.findIndex(page => page.token === event.state?.meadow) + 1;
      this.restore(depth);
    },
    restore(depth) {
      if (depth >= this.pages.length) return;
      if (this.pages[depth].entry?.topup && this.pages[depth - 1]?.entry?.item?.art) {
        this.actions.refreshWallet();
      }
      const { origin, name } = this.pages[depth];
      this.folded = this.folding && depth === 0;
      this.folding = false;
      if (this.folded) this.$refs.sheet.$el.close();
      else this.pages.splice(depth);
      if (!depth && this.parked.length) {
        this.pages = this.parked;
        this.parked = [];
        this.folded = true;
        this.$refs.sheet.$el.close();
      }
      this.returning = false;
      if (!depth) {
        this.telegram?.hide();
        this.$emit('cover', '');
        if (this.leave) {
          this.leave = false;
          this.$emit('classic');
          return;
        }
      }
      this.$nextTick(() => {
        if (!origin?.getClientRects().length) return this.$refs.sheet?.focusStart();
        origin.focus({ preventScroll: true });
        // A new invitation above the roster can move the opener while the card is open.
        if (name === 'playerCard') {
          const panel = origin.closest('.field-panel').getBoundingClientRect();
          const row = origin.getBoundingClientRect();
          if (row.top < panel.top || row.bottom > panel.bottom) origin.scrollIntoView({ block: 'nearest' });
        }
      });
    },
    classic() {
      this.leave = true;
      this.back();
    }
  },
  template: `
    <GameDialog v-if="top" ref="sheet" id="field-panel" class="field-dialog"
      @keydown.capture="slide?.cancel()" @pointerdown.capture="slide?.cancel(); backdropPress = $event.target" @click.capture="backdropClick"
      :class="{ 'journal-open': pages.some(p => p.name === 'profile'), 'field-large': book, 'prep-book': prep, 'field-index': top === 'menu' }"
      :title="title" :close-label="pages.length > 1 ? t.fieldBack : t.close" @back="back">
      <template #close><svg v-if="pages.length > 1" class="field-back" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 4.5 7.5 12 15 19.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg><span v-else>×</span></template>
      <Teleport v-if="top === 'shop' || pages.at(-1)?.entry?.topup || pages.at(-1)?.entry?.kind === 'buy'" to="#field-panel > header">
        <span class="catalog-balance" data-testid="catalog-balance">
          <img src="/achievements/last_spore.png" :alt="t.profileCurrency">
          {{ spores }}
        </span>
      </Teleport>
      <div v-for="page in [...parked.slice(0, 1), ...panels]" :key="page.token" v-show="page === panels.at(-1)" class="field-panel" :data-page="page.name">
        <template v-if="page.name === 'menu'">
          <nav class="field-links" :aria-label="t.fieldMenu">
            <button v-for="(label, name) in entries" :key="name" :data-testid="'field-' + name"
              @click="open(name, $event.currentTarget)">
              <img :src="illustrations[name]" alt="">{{ label }}
            </button>
          </nav>
          <div class="field-tools">
            <button data-testid="field-settings" @click="open('settings', $event.currentTarget)">
              <img :src="illustrations.settings" alt="">{{ t.settings }}
            </button>
            <div role="group" :aria-label="t.language">
              <button v-for="lang in ['ru','en']" :key="lang" :aria-pressed="state.lang === lang"
                @click="state.lang = lang">{{ lang.toUpperCase() }}</button>
            </div>
            <button v-if="!prep" data-testid="field-logout" :disabled="state.loading" @click="actions.logout()">
              {{ t.logout }}
            </button>
            <button data-testid="home-field-classic" :title="t.fieldClassicScreen" @click="classic">
              <img :src="illustrations.classic" alt="">{{ t.fieldClassic }}
            </button>
          </div>
        </template>
        <slot v-else-if="page.name === 'abandon'" name="abandon" />
        <FieldBook v-else-if="page === book || page === parked[0]" :page="page" :state="state" :actions="actions" :t="t"
          :details="page === parked[0] ? parked.slice(1) : pages.slice(panels.length, portrait ? -1 : undefined)"
          :prep="prep" @read="read" @index="index" @collapse="collapse" />
        <article v-else-if="page.name === 'playerCard'" class="grove community-grid grove-profile">
          <h3 dir="auto">{{ page.entry.name }}</h3>
          <dl>
            <div v-if="page.entry.rank != null">
              <dt>{{ t.fieldRankPlace }}</dt><dd>#{{ page.entry.rank }}</dd>
            </div>
            <div v-if="page.entry.rating != null">
              <dt>{{ t.rating }}</dt><dd>{{ page.entry.rating }}</dd>
            </div>
          </dl>
        </article>
        <FieldPage v-else-if="!['profile','record','playback','journey','limit'].includes(page.name)"
          :page="page" :state="state" :t="t" :actions="actions" :activity-groups="activityGroups"
          :stats="stats" :spores="spores" :resolve-wallet-surface="resolveWalletSurface"
          :get-artifact="getArtifact"
          @player-card="(origin, entry) => open('playerCard', origin, entry)"
          @topup="topup" @shop="(origin, entry) => open('shop', origin, entry)" @preview="(origin, entry) => open('preview',origin,entry)"
          @checkout="(origin, entry) => open('checkout', origin, entry)"
          @skins="(id, origin) => open('skins', origin, id)"
          @back="back" />
        <FieldJournal v-if="page.name === 'profile'" :state="state" :t="t" :get-mushroom="getMushroom"
          :portrait-position="portraitPosition" :describe-run="actions.describeRun"
          :status="status" :stats="stats" @journey="origin => { $emit('rustle'); open('journey', origin) }"
          @record="(id, origin) => open('record', origin, id)" />
        <JournalDetail v-if="['record','playback'].includes(page.name)" :page="page" :state="state" :t="t"
          :get-mushroom="getMushroom" :portrait-position="portraitPosition" :get-artifact="getArtifact"
          :actions="actions" @play="(id, origin) => open('playback', origin, id)" @home="home"
          @focus-start="$refs.sheet?.focusStart()" />
        <template v-if="page.name === 'journey' || page.name === 'limit'">
          <div class="field-route">
            <img :src="page.name === 'journey' ? '/artifacts/ginger_star_compass.png' : illustrations.profile" alt="">
            <h3 v-if="page.name === 'journey'">{{ t.fieldClosed }}</h3>
            <p id="field-message">{{ page.name === 'journey' ? t.homeJourneyUnderConstruction : t.fieldLimit }}</p>
          </div>
          <button class="squad-gold" @click="back">{{ pages.length > 1 ? t.fieldToJournal : t.fieldMeadow }}</button>
        </template>
      </div>
      <GameDialog v-if="portrait" class="field-dialog book-viewer" :title="portrait.title" :close-label="t.close"
        @back="back" @keydown.tab.stop>
        <img :src="portrait.image" :alt="portrait.title">
      </GameDialog>
    </GameDialog>
  `
};
