import { breakdown, remainingTags } from './duel/feedback.js';
import ArenaScene from './ArenaScene.js';
import { replayContributions } from '../replay/contributions.js';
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
  components: { ArenaScene },
  provide() { return { arena: this }; },
  props: ['logRows','finished','sheets'],
  emits: ['select-log-row'],
  data() {
    const { state } = this.replayView;
    return { panel: '', animate: !!state.replayEntrance && state.replayIndex === 0, seeking: false };
  },
  created() {
    // Both routes own a single interval on their respective replay state.
    const { state, getMushroom } = this.replayView;
    const { stopReplay, autoplayReplay, timing } = useReplay(state, null, getMushroom);
    this.playback = { stopReplay, autoplayReplay, timing };
  },
  computed: {
    t() { return this.replayView.t; },
    paused() { return !this.finished && !this.replayView.state.replayTimer; },
    state() { return this.replayView.state; },
    ru() { return this.state.lang === 'ru'; },
    timing() { return this.playback.timing(); },
    fast() { return this.timing.speed >= 8; },
    motion() {
      if (!this.animate || this.paused || this.fast || this.timing.delay < 220 ||
          this.state.bootstrap?.settings?.reducedMotion) return 'still';
      return this.timing.speed >= 4 || this.timing.delay < 450 ? 'short' : 'full';
    },
    groups() {
      return replayContributions(this.replayView.activeEvent, this.replayView.getArtifact, this.state.lang);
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
      if (this.sheets) {
        const row = this.logRows[0];
        if (row?.type !== 'action') return this.narration(row);
        const block = row.blockedDamage ? (this.ru ? 'Блок ' : 'Block ') + row.blockedDamage + ' · ' : '';
        return this.names.left + (row.targetSide === 'right' ? ' → ' : ' ← ') + this.names.right +
          '\n' + block + '−' + row.damage + ' HP';
      }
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
  watch: {
    'state.replayIndex'(index, before) {
      this.animate = !!this.sheets && !this.seeking && index === before + 1;
      this.seeking = false;
    },
    'state.replaySpeed'() { this.animate = false; },
    paused() { this.animate = false; }
  },
  methods: {
    nickname(side) {
      const snapshot = this.state.currentBattle.snapshots[side];
      const player = this.state.bootstrap?.player;
      return snapshot.displayName || snapshot.username ||
        (snapshot.playerId === player?.id && player?.username) || this.names[side];
    },
    role(side) {
      const snapshots = this.state.currentBattle.snapshots;
      const playerId = this.state.bootstrap?.player?.id;
      if (playerId && snapshots[side].playerId === playerId) return this.ru ? 'Вы' : 'You';
      if (playerId && Object.values(snapshots).some(s => s.playerId === playerId)) return this.ru ? 'Соперник' : 'Opponent';
      return this.names[side];
    },
    select(row) {
      // Core changes the index synchronously. A seek across a boost threshold
      // also needs a fresh interval using the newly selected event's timing.
      this.seeking = row.replayIndex !== this.state.replayIndex;
      this.animate = false;
      this.$emit('select-log-row', { row });
      if (this.sheets && !this.paused) this.playback.autoplayReplay();
    },
    closeDetails() {
      if (this.panel !== 'details') return;
      this.panel = '';
      this.$refs.detailsButton.focus();
    },
    togglePlayback() {
      if (this.panel === 'details') this.panel = '';
      if (this.paused) this.playback.autoplayReplay();
      else this.playback.stopReplay();
    },
    narration(row) {
      // The roll can succeed on a knockout, but there is no turn to skip.
      const lethal = row?.stunned && row.state?.[row.targetSide]?.currentHealth === 0;
      const localEffects = this.sheets && row?.type === 'action' && row.effectTags?.length;
      if (!lethal && !localEffects) return row?.text;
      const { state, getMushroom } = this.replayView;
      return formatReplayEvent({
        ...row, stunned: lethal ? false : row.stunned,
        effectTags: localEffects ? remainingTags(row) : row.effectTags
      }, state.currentBattle,
        id => getMushroom(id)?.name?.[state.lang] || getMushroom(id)?.name?.en,
        id => getMushroom(id)?.active?.name?.[state.lang], state.lang).logText;
    },
    summary(row) { return row && describe(row, this.names, this.replayView.state.lang === 'ru'); },
    details(row) {
      return breakdown(row, this.state.currentBattle, this.names, this.replayView.getArtifact, this.state.lang);
    },
    toggle(name) {
      if (name === 'details') {
        if (this.panel === name) return this.closeDetails();
        this.playback.stopReplay();
        this.panel = name;
        this.$nextTick(() => this.$refs.details?.focus());
        return;
      }
      this.panel = this.panel === name ? '' : name;
      if (this.panel) this.$nextTick(() => this.$el.querySelector(this.panel === 'log' ? '.arena-log' : '.duel-loadout-side')?.scrollIntoView({ block:'nearest' }));
    }
  },
  template: `
    <div class="journal-duel arena-stage" :class="{ 'show-bags': panel === 'bags' }"
      @keydown.esc="closeDetails" :data-fast="fast" :data-paused="paused" :data-target="strike?.targetSide"
      :data-replay-index="logRows[0]?.replayIndex"
      :data-lethal="replayView.activeReplayState?.[replayView.activeEvent?.targetSide]?.currentHealth === 0">
      <slot />
      <ArenaScene v-if="sheets" :key="state.currentBattle.id + '-' + state.replayIndex"
        :sheets="sheets" :names="names" :event="replayView.activeEvent" :speech="replayView.activeSpeech"
        :motion="motion" :delay="timing.delay" :groups="groups" />
      <template v-else>
        <div v-for="side in ['left','right']" :key="side" class="arena-feedback" :data-side="side">
          <span v-if="strike?.targetSide === side" :key="logRows[0]?.replayIndex" class="arena-impact" aria-hidden="true">
            <span>{{ side === 'right' ? '→' : '←' }}</span>−{{ strike.damage }} HP
          </span>
          <span v-if="pendingStuns.includes(side)" class="arena-stun" :data-side="side">{{ t.artifactFamily_stun }}</span>
        </div>
      </template>
      <button v-if="sheets" ref="detailsButton" class="arena-details-toggle"
        :aria-expanded="panel === 'details'" @click="toggle('details')">{{ ru ? 'Разбор' : 'Details' }}</button>
      <section v-if="panel === 'details'" ref="details" class="arena-details" tabindex="-1"
        :aria-label="ru ? 'Разбор' : 'Details'">
        <strong>{{ summary(logRows[0]) }}</strong>
        <p v-if="strike">{{ narration(logRows[0]) }}</p>
        <div>{{ details(logRows[0]) }}</div>
      </section>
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
            <span v-if="sheets && row.type === 'action'" class="arena-log-details">{{ details(row) }}</span>
          </li>
        </ol>
        <button v-else v-for="row in logRows" :key="row.replayIndex" :aria-current="row.active"
          @click="select(row)">
          <strong v-if="row.type === 'action'">{{ summary(row) }}</strong>{{ narration(row) }}
          <span v-if="sheets && row.type === 'action'" class="arena-log-details">{{ details(row) }}</span>
        </button>
      </section>
    </div>
  `
};
