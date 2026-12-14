import { useReplay } from '../composables/useReplay.js';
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
  created() {
    // Both routes own a single interval on their respective replay state.
    const { state, getMushroom } = this.replayView;
    const { stopReplay, autoplayReplay } = useReplay(state, null, getMushroom);
    this.playback = { stopReplay, autoplayReplay };
  },
  computed: {
    t() { return this.replayView.t; },
    paused() { return !this.finished && !this.replayView.state.replayTimer; },
    fast() {
      const { state, longBattleSpeedBoost } = this.replayView;
      return state.replaySpeed * (longBattleSpeedBoost || 1) >= 8;
    },
    strike() {
      const e = this.replayView.activeEvent;
      return e?.type === 'action' && e.targetSide !== this.replayView.activeSpeech?.side ? e : null;
    },
    playbackLabel() {
      const ru = this.replayView.state.lang === 'ru';
      return this.paused ? (ru ? 'Продолжить' : 'Resume') : (ru ? 'Пауза' : 'Pause');
    },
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
      return ['left', 'right'].filter(side => activeReplayState?.[side]?.stunned && activeReplayState[side].currentHealth > 0 &&
        side !== activeSpeech?.side && !(activeEvent?.targetSide === side && activeEvent.stunned));
    }
  },
  methods: {
    togglePlayback() {
      if (this.paused) this.playback.autoplayReplay();
      else this.playback.stopReplay();
    },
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
      :data-fast="fast" :data-paused="paused" :data-target="strike?.targetSide"
      :data-replay-index="logRows[0]?.replayIndex"
      :data-lethal="replayView.activeReplayState?.[replayView.activeEvent?.targetSide]?.currentHealth === 0">
      <slot />
      <div v-for="side in ['left','right']" :key="side" class="arena-feedback" :data-side="side">
        <span v-if="strike?.targetSide === side" :key="logRows[0]?.replayIndex" class="arena-impact" aria-hidden="true">
          <span>{{ side === 'right' ? '→' : '←' }}</span>−{{ strike.damage }} HP
        </span>
        <span v-if="pendingStuns.includes(side)" class="arena-stun" :data-side="side">{{ t.artifactFamily_stun }}</span>
      </div>
      <p v-if="finished" class="arena-event">{{ event }}</p>
      <button v-else class="arena-event" :title="playbackLabel" :aria-label="playbackLabel + ' · ' + event"
        @click="togglePlayback">{{ event }}</button>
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
