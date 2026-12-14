import { formatReplayEvent } from '../replay/format.js';

if (import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test' || import.meta.env?.MODE === 'closed-pilot') {
  import('./arena.css');
}
// The simulation has already applied armor. Never infer HP or subtract the
// attribution chips from damage again, including on a lethal hit.
function describe(row, names, ru) {
  if (row.type !== 'action') return row.text;
  const target = row.targetSide;
  const hp = row.state?.[target]?.currentHealth;
  const details = [];
  if (hp != null) details.push(ru ? `Осталось ${hp} HP` : `${hp} HP left`);
  if (row.blockedDamage > 0) details.push(ru ? `Блок ${row.blockedDamage}` : `${row.blockedDamage} blocked`);
  if (row.stunned && hp !== 0) details.push(ru ? 'Оглушение' : 'Stunned');
  const arrow = target === 'right' ? '→' : '←';
  return [`${names.left} ${arrow} ${names.right}  ·  −${row.damage} HP`, details.join(' · ')].filter(Boolean).join('\n');
}

export default {
  name: 'ArenaStage',
  inject: ['replayView'],
  provide: { arena: true },
  props: ['logRows','finished'],
  emits: ['select-log-row'],
  data() { return { panel: '' }; },
  computed: {
    t() { return this.replayView.t; },
    names() {
      const { state, getMushroom } = this.replayView;
      const name = side => {
        const snapshot = state.currentBattle.snapshots[side];
        const id = snapshot.characterId || snapshot.mushroomId;
        const labels = getMushroom(id)?.name;
        return labels?.[state.lang] || labels?.en || id;
      };
      return { left: name('left'), right: name('right') };
    },
    event() {
      if (this.panel === 'log') return this.narration(this.logRows[0]);
      const last = this.logRows.find(row => !['battle_start', 'step_start'].includes(row.type));
      return this.summary(last) || (this.replayView.state.lang === 'ru' ? 'Начало боя' : 'Battle begins');
    },
    pendingStuns() {
      const { activeReplayState, activeEvent, activeSpeech } = this.replayView;
      return ['left', 'right'].filter(side => activeReplayState?.[side]?.stunned &&
        side !== activeSpeech?.side && !(activeEvent?.targetSide === side && activeEvent.stunned));
    }
  },
  methods: {
    narration(row) {
      // The roll can succeed on a knockout, but there is no turn to skip.
      if (!row?.stunned || row.state?.[row.targetSide]?.currentHealth !== 0) return row?.text;
      const { state, getMushroom } = this.replayView;
      return formatReplayEvent({ ...row, stunned: false }, state.currentBattle,
        id => getMushroom(id)?.name?.[state.lang] || getMushroom(id)?.name?.en,
        id => getMushroom(id)?.active?.name?.[state.lang], state.lang).logText;
    },
    summary(row) { return row && describe(row, this.names, this.replayView.state.lang === 'ru'); },
    toggle(name) {
      this.panel = this.panel === name ? '' : name;
      if (this.panel) this.$nextTick(() => this.$el.querySelector(this.panel === 'log' ? '.arena-log' : '.duel-loadout-side')?.scrollIntoView({ block:'nearest' }));
    }
  },
  template: `
    <div class="journal-duel arena-stage" :class="{ 'show-bags': panel === 'bags' }"
      :data-replay-index="logRows[0]?.replayIndex"
      :data-lethal="replayView.activeReplayState?.[replayView.activeEvent?.targetSide]?.currentHealth === 0">
      <slot />
      <span v-for="side in pendingStuns" :key="side" class="arena-stun" :data-side="side">{{ t.artifactFamily_stun }}</span>
      <p class="arena-event">{{ event }}</p>
      <button class="arena-log-toggle" :aria-expanded="panel === 'log'" @click="toggle('log')">{{ t.journalLog }}</button>
      <button class="arena-bags-toggle" :aria-expanded="panel === 'bags'" @click="toggle('bags')">{{ t.backpack }}</button>
      <slot name="exit" />
      <section v-if="panel === 'log'" class="arena-log" tabindex="0" :aria-label="t.journalLog" data-testid="battle-log">
        <ol v-if="finished">
          <li v-for="row in logRows" :key="row.replayIndex">
            <strong v-if="row.type === 'action'">{{ summary(row) }}</strong>{{ narration(row) }}
          </li>
        </ol>
        <button v-else v-for="row in logRows" :key="row.replayIndex" :aria-current="row.active"
          @click="$emit('select-log-row', { row })">
          <strong v-if="row.type === 'action'">{{ summary(row) }}</strong>{{ narration(row) }}
        </button>
      </section>
    </div>
  `
};
