import RoundHint from './RoundHint.js';
import RoundRewards from './RoundRewards.js';
import './field.css';
import { loadArenaSheets, prepareFinalPose } from './arena-sheets.js';
import ArenaStage from './ArenaStage.js';

export default {
  name: 'Arena',
  components: { RoundHint, RoundRewards, ArenaStage },
  inheritAttrs: false,
  inject: ['replayView'],
  props: ['finished', 'logRows', 'resultCollapsed'],
  emits: ['go-results', 'toggle-result', 'select-log-row'],
  // undefined while decoding, null for a stable two-portrait scene.
  data() {
    const { state } = this.replayView;
    const frame = state.reactionFrame;
    state.reactionFrame = null;
    const resume = frame && frame.request === state.replayRequest && frame.index === state.replayIndex;
    return { sheets: undefined, frame: resume ? frame : null };
  },
  computed: {
    t() { return this.replayView.t; },
    round() {
      const { state, round } = this.replayView;
      return state.currentBattle.liveReaction ? state.gameRun.currentRound : round?.roundNumber || state.currentBattle.roundResult?.roundNumber;
    },
    step() {
      // Keep the same two-line header on the opening frame, during input
      // and when the server swaps in the settled battle.
      return this.logRows.find(row => row.step)?.step ?? (this.replayView.state.currentBattle.liveReaction ? 1 : null);
    },
    wearLabel() {
      if (!this.logRows.some(row => row.armorWear > 0)) return '';
      return this.replayView.state.lang === 'ru' ? ' · Броня слабеет' : ' · Armor weakens';
    },
    showResult() { return !!this.result && !this.resultCollapsed; },
    result() { return this.finished && this.replayView.round; }
  },
  watch: {
    'replayView.state.currentBattle': {
      immediate: true,
      async handler(battle, previous) {
        if (previous) this.frame = null;
        const frame = this.frame;
        if (frame?.sheets && ['left', 'right'].every(side =>
          ['characterId', 'mushroomId', 'portraitId', 'activePortrait'].every(key =>
            frame.snapshots[side][key] === battle.snapshots?.[side]?.[key]))) {
          this.sheets = frame.sheets;
          if (battle.liveReaction) battle.liveReaction.sheets = frame.sheets;
          return;
        }
        this.sheets = undefined;
        if (!battle?.snapshots) return;
        const sheets = await loadArenaSheets(battle.snapshots);
        if (battle !== this.replayView.state.currentBattle) return;
        this.sheets = sheets;
        if (battle.liveReaction) battle.liveReaction.sheets = sheets;
        if (sheets) {
          prepareFinalPose(this.sheets.left);
          prepareFinalPose(this.sheets.right);
        }
      }
    },
    finished(done) {
      if (done && !this.result) this.$nextTick(() => this.$el?.querySelector('.replay-result-button-full')?.focus({ preventScroll: true }));
    }
  },
  template: `
    <section class="arena replay-layout arena-full" :class="{ 'arena-result': showResult }">
      <div :inert="showResult">
        <header>
          <h1>{{ t.fieldArena }}</h1>
          <strong v-if="round">{{ t.round }} {{ round }}</strong>
          <span v-if="step && !showResult">{{ t.step }} {{ step }}{{ wearLabel }}</span>
        </header>
        <RoundHint v-if="!finished" step="battle" />
        <ArenaStage :key="replayView.state.currentBattle.id" :full="true" :pair="sheets" :frame="frame" :log-rows="logRows" :finished="finished" @select-log-row="$emit('select-log-row', $event)">
          <slot name="battle-stage" />
        </ArenaStage>
        <button v-if="finished && !result" class="primary replay-result-button-full" @click="$emit('go-results')">{{ t.home }}</button>
      </div>
      <RoundRewards v-if="result" :key="replayView.state.currentBattle.id" v-bind="$attrs" :result-collapsed="resultCollapsed"
        @toggle-result="$emit('toggle-result')" @go-results="$emit('go-results')" />
    </section>
  `
};
