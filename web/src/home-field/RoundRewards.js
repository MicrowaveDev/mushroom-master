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
  computed: {
    t() { return this.replayView.t; },
    scope() {
      const { state } = this.replayView;
      const copy = firstRunCopy(state.lang);
      const status = state.gameRunResult?.status ?? state.gameRun?.status;
      return status === 'completed' || status === 'abandoned' ? copy.ended : copy.round;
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
    mark() {
      this.telegram?.show();
      if (!history.state?.roundSheet) history.pushState({ ...history.state, roundSheet:true }, '', this.source);
    },
    expand() {
      this.mark();
      this.$emit('toggle-result');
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
      this.pending = false;
      this.telegram?.hide();
      this.$emit('toggle-result');
      this.$nextTick(() => this.$refs.restore?.focus({ preventScroll:true }));
    }
  },
  template: `
    <button v-if="resultCollapsed" ref="restore" class="restore-result" data-testid="restore-result"
      @click="expand">{{ toggleLabel }} · {{ resultHero.title }}</button>
    <GameDialog v-else class="field-dialog round-sheet" :data-tone="resultHero.tone" :title="resultHero.title" :close-label="toggleLabel" @back="collapse">
      <template #close>
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" fill="none">
          <path d="m5 9 8 7 8-7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </template>
      <div class="round-body" data-testid="replay-rewards">
        <div class="round-scope">
          {{ scope }}<span v-if="lives?.value != null"> · {{ lives.label }} {{ lives.value }}</span>
        </div>
        <div class="reward-values">
          <div v-for="stat in rewardsPanel.stats" :key="stat.key">
            <b :class="stat.className">{{ stat.value || '0' }}</b>
            <small>{{ stat.label }}</small>
          </div>
        </div>
        <div v-if="after" class="round-level" data-testid="replay-rank">
          <b :data-testid="before && before.tier !== after.tier ? 'tier-change-toast' : null">{{ t['tier_' + after.tier] }}</b>
          <span :data-testid="levelUp ? 'level-up-toast' : null">{{ levelUp ? t.levelUp.replace('{level}',after.level) : t.level + ' ' + after.level }}</span>
          <span>{{ after.current }}{{ after.next ? ' / ' + after.next : '' }}</span>
          <div aria-hidden="true"><i :class="{ promotion:levelUp }" :style="{
            '--start': before?.next ? before.current / before.next : 0,
            '--end': after.next ? after.current / after.next : 1
          }"></i></div>
        </div>
        <RoundHint step="rewards" />
        <details @toggle="$event.target.open && $event.target.scrollIntoView({ block: 'nearest' })">
          <summary tabindex="0">{{ battleSummary.title }}</summary>
          <div class="round-comparison">
            <article v-for="row in battleSummary.rows" :key="row.key">
              <strong>{{ row.name }}</strong>
              <p v-for="metric in row.metrics" :key="metric.key">{{ metric.label }} <b>{{ metric.value }}</b></p>
            </article>
          </div>
        </details>
      </div>
      <template #actions>
        <button class="primary replay-result-button-full" @click="leave(true)">{{ continueLabel }}</button>
      </template>
    </GameDialog>
  `
};
