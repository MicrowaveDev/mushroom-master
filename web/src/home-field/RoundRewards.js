import { STARTING_LIVES } from '../constants.js';
import win from './woodland/sprig.svg';
import loss from './woodland/fallen-mushroom.svg';
import draw from './woodland/grey-caps.svg';
import { firstRunCopy } from '../firstRunCopy.js';
import RoundHint from './RoundHint.js';
import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';

// The public replay layout supplies formatted stats and both fighters' metrics.
// A same-URL entry lets Back uncover the stopped duel without reloading it.
export default {
  components: { RoundHint, GameDialog },
  inject: ['replayView'],
  props: ['resultHero', 'rewardsPanel', 'continueLabel', 'toggleLabel', 'battleSummary', 'resultCollapsed'],
  emits: ['toggle-result', 'go-results'],
  inheritAttrs: false,
  // This instance belongs to one battle. Hiding or removing the reward
  // nodes would otherwise restart their CSS animations on return.
  data() {
    return {
      summaryOpen: false,
      reveal: !this.resultCollapsed && !document.documentElement.classList.contains('reduced-motion')
        && !matchMedia('(prefers-reduced-motion: reduce)').matches
    };
  },
  computed: {
    copy() { return firstRunCopy(this.replayView.state.lang); },
    seal() { return { win, loss, draw }[this.resultHero.tone]; },
    maxLives() { return STARTING_LIVES; },
    t() { return this.replayView.t; },
    ended() {
      const { state } = this.replayView;
      const status = state.gameRunResult?.status ?? state.gameRun?.status;
      return status === 'completed' || status === 'abandoned';
    },
    destination() {
      if (this.ended) return this.copy.toRecap;
      return this.replayView.state.gameRun ? this.copy.toWorkshop : this.continueLabel;
    },
    lives() { return this.rewardsPanel.runStatus?.find(item => item.key === 'lives'); },
    before() { return this.replayView.round.progressBefore; },
    after() { return this.replayView.round.progressAfter; },
    levelUp() { return this.before && this.after?.level > this.before.level; }
  },
  mounted() {
    this.source = location.href;
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.collapse);
    window.addEventListener('popstate', this.pop, true);
    this.mark();
  },
  beforeUnmount() {
    window.removeEventListener('popstate', this.pop, true);
    this.telegram?.offClick(this.collapse);
    this.telegram?.hide();
  },
  methods: {
    rewardIcon(key) {
      return {
        profileCurrency: '/achievements/last_spore.png',
        progressionCurrency: '/achievements/season_silver_thread.png',
        rating: '/season-ranks/bronze.png'
      }[key];
    },
    mark() {
      this.telegram?.show();
      if (!history.state?.roundSheet) history.pushState({ ...history.state, roundSheet:true }, '', this.source);
    },
    expand() {
      this.mark();
      this.$emit('toggle-result');
    },
    toggleSummary() {
      this.reveal = false;
      this.summaryOpen = !this.summaryOpen;
    },
    collapse() { this.leave(false); },
    leave(advance) {
      if (this.pending || this.resultCollapsed) return;
      this.pending = true;
      this.advance = advance;
      history.back();
    },
    pop(event) {
      if (location.href !== this.source) return;
      event.stopImmediatePropagation();
      if (event.state?.roundSheet) {
        if (this.resultCollapsed) this.expand();
        return;
      }
      if (this.resultCollapsed) return;
      if (this.advance) return this.$emit('go-results');
      this.reveal = false;
      this.summaryOpen = false;
      this.pending = false;
      this.telegram?.hide();
      this.$emit('toggle-result');
      this.$nextTick(() => this.$refs.restore?.focus({ preventScroll:true }));
    }
  },
  template: `
    <button v-if="resultCollapsed" ref="restore" class="restore-result" data-testid="restore-result"
      @click="expand">{{ toggleLabel }} · {{ resultHero.title }}</button>
    <template v-else>
    <aside class="round-banner" :class="{ reveal }" aria-hidden="true" :data-tone="resultHero.tone">
      <svg class="ribbon" viewBox="0 0 360 112" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="#f4c276" stroke-width="1.5" stroke-linejoin="round">
      <path fill="var(--fold)" d="M66 42L2 52 21 75 4 108 69 95 69 70H291V95L356 108 339 75 358 52 294 42Z"/>
      <path fill="#281927" d="M35 86L69 95V65H291V95L325 86Z"/>
      <path fill="var(--silk)" d="M29 22Q180 -11 331 22L325 86Q180 56 35 86Z"/>
      <path fill="none" d="M36 26Q180 -4 324 26L320 80Q180 51 40 80Z"/>
      </g>
      <g fill="#ffe5a0"><path id="leaf" d="M47 54Q46 42 57 40Q58 50 47 54M48 57Q59 49 65 54Q56 62 48 57M46 59Q57 60 58 68Q49 67 46 59"/><use href="#leaf" transform="translate(360) scale(-1 1)"/></g>
      </svg>
      <strong>{{ resultHero.title }}</strong>
      <img :src="seal" alt="">
    </aside>
    <GameDialog class="field-dialog round-sheet" :class="{ 'round-reading': summaryOpen, reveal }"
      :data-tone="resultHero.tone" :title="summaryOpen ? battleSummary.title : resultHero.title" :close-label="toggleLabel" @back="collapse">
      <template #close>
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" fill="none">
          <path d="m5 9 8 7 8-7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </template>
      <div class="round-body" data-testid="replay-rewards">
        <div v-show="!summaryOpen">
          <div class="reward-values">
            <div v-for="(stat,index) in rewardsPanel.stats" :key="stat.key" :style="{ '--order':index }">
              <img :src="rewardIcon(stat.key)" alt="">
              <b :class="stat.className">{{ stat.value || '0' }}</b>
              <small>{{ stat.label }}</small>
            </div>
          </div>
          <div class="round-scope">
            <span v-if="ended">{{ copy.ended }}</span>
            <span v-else-if="lives?.value != null">{{ lives.label }} {{ lives.value }} {{ copy.of }} {{ maxLives }}</span>
            <span v-else>{{ copy.round }}</span>
            <span v-if="lives?.value != null" class="round-hearts" aria-hidden="true">
              <svg v-for="n in maxLives" :key="n" viewBox="0 0 20 20" :fill="n <= lives.value ? 'currentColor' : 'none'">
                <path d="M10 18C-7 6 5-2 10 5C15-2 27 6 10 18Z" stroke="currentColor" stroke-width="1.5"/>
              </svg>
            </span>
          </div>
          <div v-if="after" class="round-level" data-testid="replay-rank">
            <b v-if="before && before.tier !== after.tier" data-testid="tier-change-toast">{{ t['tier_' + after.tier] }}</b>
            <span :data-testid="levelUp ? 'level-up-toast' : null">{{ levelUp ? t.levelUp.replace('{level}',after.level) : t.level + ' ' + after.level }}</span>
            <span>{{ t.mycelium }} {{ after.current }}{{ after.next ? ' / ' + after.next : '' }}</span>
            <div aria-hidden="true"><i :class="{ promotion:levelUp }" :style="{
              '--start': before?.next ? before.current / before.next : 0,
              '--end': after.next ? after.current / after.next : 1
            }"></i></div>
          </div>
          <RoundHint step="rewards" />
        </div>
        <div v-if="summaryOpen" class="round-comparison" aria-live="polite">
            <article v-for="row in battleSummary.rows" :key="row.key">
              <strong>{{ row.name }}</strong>
              <p v-for="metric in row.metrics" :key="metric.key">{{ metric.label }} <b>{{ metric.value }}</b></p>
            </article>
        </div>
      </div>
      <template #actions>
        <button class="round-details" data-testid="round-details" :aria-expanded="summaryOpen" @click="toggleSummary">
          {{ summaryOpen ? copy.backToRewards : battleSummary.title }}
        </button>
        <button class="primary replay-result-button-full" @click="leave(true)">{{ destination }}</button>
      </template>
    </GameDialog>
    </template>
  `
};
