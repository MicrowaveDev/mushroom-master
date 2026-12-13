import { FieldPage } from './FieldPage.js';
import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';
import { FieldJournal, JournalDetail } from './FieldJournal.js';

const illustrations = Object.freeze({
  profile: new URL('./woodland/journal.png', import.meta.url).href,
  friends: new URL('./woodland/friends.png', import.meta.url).href,
  leaderboard: '/season-ranks/gold.png',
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
  components: { GameDialog, FieldJournal, JournalDetail, FieldPage },
  props: ['state', 't', 'getMushroom', 'portraitPosition', 'status', 'stats', 'journey',
    'actions', 'activityGroups', 'spores', 'getArtifact', 'resolveWalletSurface'],
  emits: ['cover', 'classic', 'rustle'],
  data() {
    return { illustrations, pages: [], returning: false };
  },
  computed: {
    top() { return this.pages.at(-1)?.name; },
    entries() {
      return {
        profile: this.t.fieldJournal, friends: this.t.friends, leaderboard: this.t.leaderboard,
        notifications: this.t.notifications, wiki: this.t.fieldLibrary, recipes: this.t.fieldRecipes
      };
    },
    title() {
      return {
        ...this.entries, settings: this.t.settings, menu: this.t.fieldMenu, squad: this.t.fieldSquad, skins: this.t.fieldSkins,
        wallet: this.t.fieldWallet, article: this.t.fieldLibrary, artifact: this.t.fieldRecipes,
        record: this.t.gameSummaryTitle, playback: this.t.journalReplay, journey: this.journey, limit: this.t.homeArenaDailyLimit
      }[this.pages.at(-1)?.tab || this.top];
    }
  },
  mounted() {
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.hide();
    window.addEventListener('popstate', this.pop, true);
  },
  beforeUnmount() {
    window.removeEventListener('popstate', this.pop, true);
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    open(name, origin = document.activeElement, entry) {
      if (this.returning || (!['article','artifact'].includes(name) && this.pages.some(page => page.name === name))) return;
      if (!this.pages.length) {
        this.source = location.href;
        this.$emit('cover', name);
        this.telegram?.show();
      }
      const token = performance.timeOrigin + performance.now();
      let pushed = false;
      try {
        history.pushState({ ...history.state, meadow: token }, '', this.source);
        pushed = true;
      } catch {
        // Restricted WebViews may reject history writes. Keep local Back usable.
      }
      this.pages.push({ name, origin, token, entry, pushed, icons: illustrations });
      this.$nextTick(() => this.$refs.sheet?.focusStart());
    },
    home() {
      if (this.returning) return;
      const depth = this.pages.filter(page => page.pushed).length;
      if (!depth) return this.restore(0);
      this.returning = true;
      history.go(-depth);
    },
    back() {
      if (!this.top || this.returning) return;
      this.returning = true;
      if (history.state?.meadow === this.pages.at(-1).token) history.back();
      else this.restore(this.pages.length - 1);
    },
    pop(event) {
      if (!this.top || location.href !== this.source) return;
      event.stopImmediatePropagation();
      const depth = this.pages.findIndex(page => page.token === event.state?.meadow) + 1;
      this.restore(depth);
    },
    restore(depth) {
      if (depth >= this.pages.length) return;
      const [{ origin }] = this.pages.splice(depth);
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
        if (origin?.isConnected) origin.focus({ preventScroll: true });
        else this.$refs.sheet?.focusStart();
      });
    },
    classic() {
      this.leave = true;
      this.back();
    }
  },
  template: `
    <GameDialog v-if="top" ref="sheet" id="field-panel" class="field-dialog"
      :class="{ 'journal-open': pages.some(p => p.name === 'profile'), 'field-large': ['wiki','article','recipes'].includes(top), 'field-index': top === 'menu' }"
      :title="title" :close-label="pages.length > 1 ? t.fieldBack : t.close" @back="back">
      <template #close>{{ pages.length > 1 ? '←' : '×' }}</template>
      <div v-for="page in pages" :key="page.token" v-show="page === pages.at(-1)" class="field-panel" :data-page="page.name">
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
            <button data-testid="home-field-classic" @click="classic">
              <img :src="illustrations.classic" alt="">{{ t.fieldClassic }}
            </button>
          </div>
        </template>
        <FieldPage v-else-if="!['profile','record','playback','journey','limit'].includes(page.name)"
          :page="page" :state="state" :t="t" :actions="actions" :activity-groups="activityGroups"
          :stats="stats" :spores="spores" :resolve-wallet-surface="resolveWalletSurface"
          :get-artifact="getArtifact"
          @skins="(id, origin) => open('skins', origin, id)"
          @artifact="(id, origin) => open('artifact', origin, id)"
          @article="(entry, origin) => open('article', origin, entry)" @back="back" />
        <FieldJournal v-if="page.name === 'profile'" :state="state" :t="t" :get-mushroom="getMushroom"
          :portrait-position="portraitPosition" :describe-run="actions.describeRun" :journey="journey"
          :status="status" :stats="stats" @journey="origin => { $emit('rustle'); open('journey', origin) }"
          @record="(id, origin) => open('record', origin, id)" />
        <JournalDetail v-if="['record','playback'].includes(page.name)" :page="page" :state="state" :t="t"
          :get-mushroom="getMushroom" :portrait-position="portraitPosition" :get-artifact="getArtifact"
          :actions="actions" @play="(id, origin) => open('playback', origin, id)" @home="home"
          @focus-start="$refs.sheet?.focusStart()" />
        <p v-if="page.name === 'journey' || page.name === 'limit'" id="field-message">
          {{ page.name === 'journey' ? t.homeJourneyUnderConstruction : t.fieldLimit }}
        </p>
      </div>
    </GameDialog>
  `
};
