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
    <GameDialog v-else class="field-dialog round-sheet" :title="resultHero.title" :close-label="toggleLabel" @back="collapse">
      <template #close>⌄</template>
      <div class="round-body" data-testid="replay-rewards">
        <div class="reward-values">
          <div v-for="stat in rewardsPanel.stats" :key="stat.key">
            <img v-if="stat.key !== 'rating'" alt="" :src="stat.key === 'profileCurrency'
              ? '/achievements/last_spore.png' : '/achievements/season_silver_thread.png'">
            <b>{{ stat.value || '0' }}</b><small>{{ stat.label }}</small>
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
        <details>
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
