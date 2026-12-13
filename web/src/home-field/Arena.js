import RoundRewards from './RoundRewards.js';
import './field.css';
import './arena.css';

export default {
  name: 'Arena',
  components: { RoundRewards },
  inheritAttrs: false,
  inject: ['replayView'],
  provide: { arena: true },
  props: ['finished', 'logRows', 'resultCollapsed'],
  emits: ['go-results', 'toggle-result', 'select-log-row'],
  data() { return { panel: '' }; },
  computed: {
    t() { return this.replayView.t; },
    round() { return this.replayView.round?.roundNumber || this.replayView.state.currentBattle.roundResult?.roundNumber; },
    eventText() {
      const row = this.logRows[0];
      if (this.panel === 'log') return row?.text;
      const last = this.logRows.find(event => !['battle_start', 'step_start'].includes(event.type));
      return last?.text || (this.replayView.state.lang === 'ru' ? 'Начало боя' : 'Battle begins');
    },
    step() { return this.logRows.find(row => row.step)?.step; },
    result() { return this.finished && this.replayView.round; }
  },
  watch: {
    finished(done) {
      if (done && !this.result) this.$nextTick(() => this.$el?.querySelector('.replay-result-button-full')?.focus({ preventScroll: true }));
    }
  },
  methods: {
    toggle(name) {
      this.panel = this.panel === name ? '' : name;
      if (this.panel) this.$nextTick(() => this.$el.querySelector(this.panel === 'log' ? '.arena-log' : '.duel-loadout-side')?.scrollIntoView({ block:'nearest' }));
    }
  },
  template: `
    <section class="arena replay-layout">
      <div :inert="!!result && !resultCollapsed">
        <header>
          <h1>{{ t.fieldArena }}</h1>
          <strong v-if="round">{{ t.round }} {{ round }}</strong>
          <span v-if="step">{{ t.step }} {{ step }}</span>
        </header>
        <div class="journal-duel" :class="{ 'show-bags': panel === 'bags' }">
          <slot name="battle-stage" />
          <p class="arena-event">{{ eventText }}</p>
          <button class="arena-log-toggle" :aria-expanded="panel === 'log'" @click="toggle('log')">{{ t.journalLog }}</button>
          <button class="arena-bags-toggle" :aria-expanded="panel === 'bags'" @click="toggle('bags')">{{ t.backpack }}</button>
          <section v-if="panel === 'log'" class="arena-log" :aria-label="t.journalLog" data-testid="battle-log">
            <ol v-if="finished"><li v-for="row in logRows" :key="row.replayIndex">{{ row.text }}</li></ol>
            <button v-else v-for="row in logRows" :key="row.replayIndex" :aria-current="row.active"
              @click="$emit('select-log-row', { row })">{{ row.text }}</button>
          </section>
        </div>
        <button v-if="finished && !result" class="primary replay-result-button-full" @click="$emit('go-results')">{{ t.home }}</button>
      </div>
      <RoundRewards v-if="result" v-bind="$attrs" :result-collapsed="resultCollapsed"
        @toggle-result="$emit('toggle-result')" @go-results="$emit('go-results')" />
    </section>
  `
};
