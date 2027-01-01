import { REACTION_INPUT_MS } from '../../../app/shared/battle-reaction-timing.js';
import { BattleReactionPad } from '@microwavedev/backpack-game-core/vue/components';
import ArenaPanel from './ArenaPanel.js';
import ArenaScene from './ArenaScene.js';
import { replayContributions } from '../replay/contributions.js';
import { useReplay } from '../composables/useReplay.js';
import { formatReplayEvent } from '../replay/format.js';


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
  return [`${names.left} ${arrow} ${names.right}  ·  ${row.damage ? '−' + row.damage : '0'} HP`, details.join(' · ')].filter(Boolean).join('\n');
}

export default {
  name: 'ArenaStage',
  inject: ['replayView'],
  components: { ArenaScene, ArenaPanel, BattleReactionPad },
  provide() { return { arena: this }; },
  props: ['logRows','finished','full','pair','frame'],
  emits: ['select-log-row'],
  data() {
    const { state } = this.replayView;
    const continuing = !!this.frame && !!this.pair;
    return {
      reactionDuration: REACTION_INPUT_MS,
      panel: '', awaitingStart: false, seeking: false, continuing,
      animate: continuing || (!!state.replayEntrance && state.replayIndex === 0),
      pulseId: 0,
      pulses: (this.frame?.pulses || []).filter(p => performance.now() - p.start < 110)
        .map(p => ({ ...p, style: { ...p.style, animationDelay: (p.start - performance.now()) + 'ms' } }))
    };
  },
  created() {
    // Both routes own a single interval on their respective replay state.
    const { state, getMushroom } = this.replayView;
    const { stopReplay, autoplayReplay, timing } = useReplay(state, null, getMushroom);
    this.playback = { stopReplay, autoplayReplay, timing };
    // Keep event zero for a full interval after decode, including a failed pair.
    if (this.full && this.pair === undefined && state.replayIndex === 0 && state.replayTimer) {
      this.awaitingStart = true;
      stopReplay();
    }
  },
  mounted() {
    // A paused or inspected prefix stays live. Never renew an input deadline.
    if (this.full && this.state.currentBattle?.liveReaction?.windowId) {
      this.lease = setInterval(() => this.state.currentBattle?.liveReaction?.keepalive(), 30000);
    }
    // Listen before RoundRewards, including when a finished battle is reloaded
    // and its sheets are still decoding.
    window.addEventListener('popstate', this.popPanel, true);
    document.addEventListener('visibilitychange', this.reconnect);
    window.addEventListener('online', this.reconnect);
  },
  beforeUnmount() {
    clearInterval(this.lease);
    window.removeEventListener('popstate', this.popPanel, true);
    document.removeEventListener('visibilitychange', this.reconnect);
    window.removeEventListener('online', this.reconnect);
  },
  computed: {
    release() {
      return this.continuing && this.motion === 'full' && this.strike
        ? this.strike.reaction?.kind || 'normal' : null;
    },
    live() {
      const live = this.full && this.state.currentBattle?.liveReaction;
      return live && live.phase !== 'prefix' ? live : null;
    },
    missLabel() {
      if (!this.frame || this.state.replayIndex !== this.frame.index || this.strike?.reaction) return '';
      if (this.frame.miss === 'wrong') return this.ru ? 'Не та стрелка' : 'Wrong arrow';
      if (this.frame.miss === 'timeout') return this.ru ? 'Время вышло' : 'Time’s up';
      if (this.frame.answered) return this.ru ? 'Реакция не засчитана' : 'Reaction not applied';
      return '';
    },
    labels() {
      const dodge = this.live.kind === 'dodge';
      const hint = this.live.firstPrompt ? (this.ru ? 'Повтори стрелки' : 'Repeat the arrows') + '\n' : '';
      return this.ru
        ? { prompt: hint + (dodge ? 'Уклонись' : 'Усиль удар'), skip: dodge ? 'Пропустить уворот' : 'Пропустить усиление', up: 'Вверх', right: 'Вправо', down: 'Вниз', left: 'Влево' }
        : { prompt: hint + (dodge ? 'Dodge' : 'Power strike'), skip: dodge ? 'Skip dodge' : 'Skip power strike', up: 'Up', right: 'Right', down: 'Down', left: 'Left' };
    },
    t() { return this.replayView.t; },
    paused() { return !this.finished && !this.awaitingStart && !this.state.replayTimer; },
    sheets() {
      if (!this.full) return null; // FieldJournal retains its compact layout.
      if (this.pair) return this.pair;
      const portrait = side => ({ src: this.portrait(side).imagePath });
      return { left: portrait('left'), right: portrait('right') };
    },
    state() { return this.replayView.state; },
    ru() { return this.state.lang === 'ru'; },
    timing() { return this.playback.timing(); },
    fast() { return this.timing.speed >= 8; },
    motion() {
      if ((this.continuing || this.replayView.activeEvent?.reaction) &&
          (this.timing.speed >= 4 || this.timing.delay < 450)) return 'still';
      if (!this.pair || !this.animate || this.paused || this.fast || this.timing.delay < 220 ||
          this.state.bootstrap?.settings?.reducedMotion) return 'still';
      return this.timing.speed >= 4 || this.timing.delay < 450 ? 'short' : 'full';
    },
    healthLoss() {
      if (this.motion !== 'full' || !this.strike?.damage) return null;
      const side = this.strike.targetSide;
      const previous = this.state.currentBattle.events[this.state.replayIndex - 1]?.state?.[side];
      const current = this.strike.state?.[side];
      if (!previous?.maxHealth || !(previous.currentHealth > current?.currentHealth)) return null;
      return { side, previous };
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
    pair(value) {
      if (value !== undefined && this.awaitingStart) {
        this.awaitingStart = false;
        this.playback.autoplayReplay();
      }
    },
    'state.replayIndex'(index, before) {
      this.continuing = false;
      this.animate = !!this.sheets && !this.seeking && index === before + 1;
      this.seeking = false;
    },
    'state.replaySpeed'() { this.animate = false; },
    paused() { this.animate = false; }
  },
  methods: {
    skipReaction(reason) {
      this.live.miss = reason;
      if (this.live.windowId && reason === 'wrong') return this.live.send('answer', []);
      this.live.send(this.live.windowId && reason === 'timeout' ? 'timeout' : 'skip');
    },
    step(direction) {
      this.live.step();
      if (this.state.bootstrap.settings?.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      // The third step closes the pad in this same tick. Measure before
      // Vue patches aria-current and keep both rings independent of the pad.
      const stage = this.$el.getBoundingClientRect();
      const start = performance.now();
      for (const selector of ['[data-testid="reaction-' + direction + '"]', '.reaction-steps [aria-current]']) {
        const element = this.$el.querySelector(selector);
        if (!element) continue;
        const { left, top, width, height } = element.getBoundingClientRect();
        this.pulses.push({ start, id: ++this.pulseId, style: {
          left: left - stage.left + 'px', top: top - stage.top + 'px',
          width: width + 'px', height: height + 'px'
        } });
      }
      this.live.pulses = this.pulses;
    },
    reactionResult({ kind, before, after }) {
      if (kind === 'dodge') {
        const saved = before - after;
        return this.ru ? `Уворот! Сохранено ${saved} HP` : `Dodge! ${saved} HP saved`;
      }
      const bonus = after - before;
      return this.ru ? `Мощный удар! +${bonus} к урону` : `Power strike! +${bonus} damage`;
    },
    reactionLabel(reaction) {
      const title = reaction.kind === 'dodge' ? (this.ru ? 'Уворот' : 'Dodge') : (this.ru ? 'Усиление' : 'Power strike');
      return title + ' · ' + reaction.before + ' → ' + reaction.after;
    },
    reconnect() {
      const live = this.live;
      if (document.hidden || !live) return;
      if (live.phase === 'windup' && live.openPending) live.send('open');
      // Keep the mounted pad and its partial input until the original deadline.
      // Its first animation frame after backgrounding also checks expiry.
      if (live.phase === 'retry') live.send('resume');
    },
    showEvent(origin, index, effect, owner) {
      const row = this.logRows.find(item => item.replayIndex === index);
      if (row) this.$refs.controls.open('log', origin, row, effect, owner);
    },
    popPanel(event) { this.$refs.controls?.pop(event); },
    portrait(side) {
      const snapshot = this.state.currentBattle.snapshots[side];
      return this.replayView.buildReplayFighter(snapshot.characterId || snapshot.mushroomId, {
        portraitId: snapshot.portraitId || snapshot.activePortrait,
        imagePath: snapshot.imagePath
      });
    },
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
      // A manual seek changes the index synchronously without replaying the hit.
      this.seeking = row.replayIndex !== this.state.replayIndex;
      this.animate = false;
      this.$emit('select-log-row', { row });
    },
    pause() {
      this.awaitingStart = false;
      this.playback.stopReplay();
    },
    togglePlayback() {
      if (!this.paused) return this.pause();
      if (this.full && this.pair === undefined) this.awaitingStart = true;
      else this.playback.autoplayReplay();
    },
    narration(row) {
      // The roll can succeed on a knockout, but there is no turn to skip.
      const lethal = row?.stunned && row.state?.[row.targetSide]?.currentHealth === 0;
      if (!lethal) return row?.text;
      const { state, getMushroom } = this.replayView;
      return formatReplayEvent({
        ...row, stunned: false
      }, state.currentBattle,
        id => getMushroom(id)?.name?.[state.lang] || getMushroom(id)?.name?.en,
        id => getMushroom(id)?.active?.name?.[state.lang], state.lang).logText;
    },
    journalEntry(row) {
      const notes = row.display?.characterNotes;
      const text = this.narration(row) + (row.reaction ? ' · ' + this.reactionLabel(row.reaction) : '');
      if (!notes) return text;
      return text + ' ' + [notes[row.actorSide], notes[row.targetSide]].filter(Boolean).join(' · ');
    },
    summary(row) { return row && describe(row, this.names, this.replayView.state.lang === 'ru'); },
    toggle(name) {
      this.panel = this.panel === name ? '' : name;
      if (this.panel) this.$nextTick(() => this.$el.querySelector(this.panel === 'log' ? '.arena-log' : '.duel-loadout-side')?.scrollIntoView({ block:'nearest' }));
    }
  },
  template: `
    <div class="journal-duel arena-stage" :class="{ 'show-bags': panel === 'bags' }"
      :data-art="full ? (pair === undefined ? 'loading' : pair ? 'sheets' : 'portraits') : null"
      :data-left-bow="pair?.left.bow" :data-right-bow="pair?.right.bow"
      :data-live="live?.kind" :data-release="release" :data-reaction="replayView.activeEvent?.reaction?.kind"
      :data-fast="fast" :data-paused="paused" :data-target="strike?.targetSide"
      :data-replay-index="logRows[0]?.replayIndex"
      :data-lethal="replayView.activeReplayState?.[replayView.activeEvent?.targetSide]?.currentHealth === 0">
      <slot />
      <div class="arena-space">
      <ArenaScene v-if="sheets" :key="state.currentBattle.id + '-' + state.replayIndex"
        :sheets="sheets" :names="names" :event="replayView.activeEvent" :speech="replayView.activeSpeech"
        :index="state.replayIndex" @show-event="showEvent" :motion="motion" :delay="timing.delay" :groups="groups" />
      <template v-else>
        <div v-for="side in ['left','right']" :key="side" class="arena-feedback" :data-side="side">
          <span v-if="strike?.targetSide === side" :key="logRows[0]?.replayIndex" class="arena-impact" aria-hidden="true">
            <span>{{ side === 'right' ? '→' : '←' }}</span>−{{ strike.damage }} HP
          </span>
          <span v-if="pendingStuns.includes(side)" class="arena-stun" :data-side="side">{{ t.artifactFamily_stun }}</span>
        </div>
      </template>
      <BattleReactionPad v-if="live?.phase === 'input'" :sequence="live.sequence" :data-kind="live.kind" :data-first="live.firstPrompt"
        :labels="labels" :duration="reactionDuration" :deadline="live.deadline"
        @step="step" @answer="live.send('answer', $event)" report-reason @skip="skipReaction" />
      <div v-else-if="live" class="reaction-wait" role="status">
        <button v-if="live.phase === 'retry'" data-testid="reaction-retry" @click="live.send('resume')">
          {{ ru ? 'Связь прервалась. Продолжить бой' : 'Connection lost. Resume battle' }}
        </button>
        <strong v-else-if="live.answering" data-testid="reaction-sent">{{ ru ? '3/3 · Проверяем…' : '3/3 · Checking…' }}</strong>
        <strong v-else>{{ ru ? 'Замедление…' : 'Slow motion…' }}</strong>
      </div>
      </div>
      <output v-if="!live && full && replayView.activeEvent?.reaction" class="reaction-result" data-testid="reaction-result">
        {{ reactionResult(replayView.activeEvent.reaction) }}
      </output>
      <output v-else-if="!live && full && missLabel" class="reaction-result" data-testid="reaction-miss">{{ missLabel }}</output>
      <i v-for="pulse in pulses" :key="pulse.id" class="reaction-pulse" aria-hidden="true"
        :style="pulse.style" @animationend="pulses.splice(pulses.indexOf(pulse), 1)" />
      <ArenaPanel v-if="sheets" ref="controls" />
      <template v-else>
        <p v-if="finished" class="arena-event">{{ event }}</p>
        <button v-else class="arena-event" :title="playbackLabel" :aria-label="playbackLabel + ' · ' + event"
          @click="togglePlayback">{{ event }}</button>
        <button class="arena-log-toggle" :aria-expanded="panel === 'log'" @click="toggle('log')">{{ t.journalLog }}</button>
        <button class="arena-bags-toggle" :aria-expanded="panel === 'bags'" @click="toggle('bags')">{{ t.backpack }}</button>
        <slot name="exit" />
        <section v-if="panel === 'log'" class="arena-log" tabindex="0" :aria-label="t.journalLog" data-testid="battle-log">
          <ol v-if="finished">
            <li v-for="row in logRows" :key="row.replayIndex">
              <strong v-if="row.type === 'action'">{{ summary(row) }}</strong>{{ journalEntry(row) }}
            </li>
          </ol>
          <button v-else v-for="row in logRows" :key="row.replayIndex" :aria-current="row.active"
            @click="select(row)">
            <strong v-if="row.type === 'action'">{{ summary(row) }}</strong>{{ journalEntry(row) }}
          </button>
        </section>
      </template>
    </div>
  `
};
