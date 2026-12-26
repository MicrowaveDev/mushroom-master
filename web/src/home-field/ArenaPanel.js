import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';
import { ArtifactGridBoard } from '../components/ArtifactGridBoard.js';
import { prepareGridProps, projectLoadoutItems } from '../composables/loadout-projection.js';
import { artifactBitmapPath } from '../artifacts/render.js';
import { breakdown } from './duel/feedback.js';

const Face = {
  inject: ['arena', 'replayView'],
  props: ['side'],
  computed: {
    portrait() {
      const snapshot = this.arena.state.currentBattle.snapshots[this.side];
      return this.replayView.buildReplayFighter(snapshot.characterId || snapshot.mushroomId, {
        portraitId: snapshot.portraitId || snapshot.activePortrait,
        imagePath: snapshot.imagePath
      });
    }
  },
  template: `
    <span class="log-face" :data-side="side" :title="arena.names[side]">
      <img :src="portrait.imagePath" :alt="arena.names[side]" :style="portrait.bubbleStyle">
    </span>
  `
};

export default {
  name: 'ArenaPanel',
  components: { GameDialog, Face, ArtifactGridBoard },
  inject: ['arena', 'replayView'],
  data() {
    return { panel: '', expanded: null, journal: new URL('./woodland/journal.png', import.meta.url).href };
  },
  computed: {
    t() { return this.replayView.t; },
    ru() { return this.arena.ru; },
    bagsLabel() { return this.ru ? 'Рюкзаки' : 'Backpacks'; },
    battle() { return this.arena.state.currentBattle; },
    round() { return this.replayView.round?.roundNumber || this.battle.roundResult?.roundNumber; },
    current() { return this.arena.logRows[0]; },
    step() { return this.arena.logRows.find(row => row.step)?.step; },
    details() {
      const row = this.arena.logRows.find(r => r.replayIndex === this.expanded);
      return row?.type === 'action' && breakdown(row, this.replayView.getArtifact, this.arena.state.lang);
    },
    bags() {
      const { getArtifact } = this.replayView;
      const grid = side => {
        const items = this.battle.snapshots[side].loadout?.items || [];
        const ids = new Set(items.filter(item => getArtifact(item.artifactId)?.family === 'bag').map(item => item.artifactId));
        // Core prepares bag masks and anchors but drops piece rotations.
        // The workshop projection keeps the saved orientation of each piece.
        const props = prepareGridProps(items, ids, getArtifact);
        return { ...props, items: projectLoadoutItems(items, ids, getArtifact).builderItems };
      };
      return { left: grid('left'), right: grid('right') };
    }
  },
  beforeUnmount() { this.release(); },
  methods: {
    icon(item) { return artifactBitmapPath(this.replayView.getArtifact(item.artifactId)); },
    title(row) {
      if (row.type === 'battle_start') return this.ru ? 'Начало боя' : 'Battle begins';
      return this.arena.narration(row);
    },
    stats(row) {
      const hp = side => row.state?.[side]?.currentHealth;
      if (row.type === 'battle_start' && hp('left') != null && hp('right') != null) return hp('left') + ' / ' + hp('right') + ' HP';
      if (row.type !== 'action') return '';
      const before = this.battle.events[row.replayIndex - 1]?.state?.[row.targetSide]?.currentHealth;
      const after = hp(row.targetSide);
      return after == null ? '' : (before == null ? '' : before + ' → ') + after + ' HP';
    },
    open(panel, origin, row) {
      if (this.panel) return;
      this.arena.playback.stopReplay();
      this.origin = origin;
      this.expanded = row?.replayIndex ?? null;
      this.panel = panel;
      this.source = location.href;
      this.telegram = window.Telegram?.WebApp?.BackButton;
      this.telegram?.onClick(this.back);
      this.telegram?.show();
      try {
        this.token = performance.timeOrigin + performance.now();
        history.pushState({ ...history.state, arenaPanel:this.token }, '', this.source);
      } catch { this.token = null; }
    },
    back() {
      if (this.closing || !this.panel) return;
      if (!this.token || history.state?.arenaPanel !== this.token) return this.dismiss();
      this.closing = true;
      history.back();
    },
    pop(event) {
      if (!this.panel || location.href !== this.source) return;
      event.stopImmediatePropagation();
      this.dismiss();
    },
    release() {
      this.telegram?.offClick(this.back);
      this.telegram?.hide();
      this.telegram = null;
    },
    dismiss() {
      this.release();
      this.panel = '';
      this.closing = false;
      this.$nextTick(() => this.origin?.focus({ preventScroll:true }));
    },
    seek(row) {
      if (this.arena.finished) return;
      this.arena.select(row);
      this.back();
    },
    expand(row, button) {
      this.expanded = this.expanded === row.replayIndex ? null : row.replayIndex;
      this.$nextTick(() => {
        const list = this.$refs.list;
        if (!list) return;
        const top = button.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (top < 0 || top + button.offsetHeight > list.clientHeight / 2) list.scrollTop += top - 4;
      });
    }
  },
  template: `
    <div class="arena-current">
      <button v-if="!arena.finished" class="arena-play" :aria-label="arena.playbackLabel" :title="arena.playbackLabel"
        @click="arena.togglePlayback"><span aria-hidden="true">{{ arena.paused ? '▶' : 'Ⅱ' }}</span></button>
      <button class="arena-hit" :aria-label="t.journalLog + ' · ' + arena.event" aria-haspopup="dialog" @click="open('log', $event.currentTarget, current)">
        <span>{{ arena.event }}</span><b>{{ step && current?.type !== 'step_start' ? t.step + ' ' + step : t.journalLog }} ›</b>
      </button>
    </div>
    <button class="arena-log-toggle" :title="t.journalLog" :aria-label="t.journalLog" aria-haspopup="dialog"
      @click="open('log', $event.currentTarget)"><img :src="journal" alt=""></button>
    <button class="arena-bags-toggle" :title="bagsLabel" :aria-label="bagsLabel" aria-haspopup="dialog"
      @click="open('bags', $event.currentTarget)"><img src="/artifacts/starter_bag.png" alt=""></button>
    <GameDialog v-if="panel" class="arena-panel" :title="panel === 'log' ? t.journalLog : bagsLabel" :close-label="t.close" @back="back">
      <article v-if="panel === 'log'" ref="list" class="arena-history" data-testid="battle-log">
        <h3 v-if="round">{{ t.round }} {{ round }}</h3>
        <div v-for="row in arena.logRows" :key="row.replayIndex">
          <button class="arena-row" :data-event="row.type" :aria-current="row.active" :aria-expanded="expanded === row.replayIndex"
            @click="expand(row, $event.currentTarget)">
            <template v-if="row.type === 'action'">
              <span class="arena-duo"><Face :side="row.actorSide" />→<Face :side="row.targetSide" /></span>
              <span class="arena-hp-change">{{ stats(row) }}<small v-if="row.blockedDamage">{{ ru ? 'Блок' : 'Block' }} {{ row.blockedDamage }}</small></span>
            </template>
            <span v-else>{{ title(row) }}<small>{{ stats(row) }}</small></span>
            <b><template v-if="row.type === 'action'">−{{ row.damage }} HP </template>{{ expanded === row.replayIndex ? '▴' : '▾' }}</b>
          </button>
          <div v-if="expanded === row.replayIndex" class="arena-expanded">
            <template v-if="details">
              <div v-for="(item,i) in details.items" :key="i" class="arena-gear" :data-trigger="item.tag?.trigger">
                <Face :side="item.owner" />
                <img v-if="icon(item)" :src="icon(item)" :alt="item.name" :title="item.name">
                <span v-else>{{ item.name }}</span>
                <span>
                  <b v-if="item.tag">{{ item.tag.label }}<template v-if="item.tag.trigger === 'block'">{{ ru ? ' при блоке' : ' on block' }}</template></b>
                  <small v-if="item.stat">{{ item.stat }}</small>
                </span>
                <span v-if="item.tag" class="arena-duo">→<Face :side="item.tag.targetSide" /></span>
              </div>
              <p v-if="details.other">{{ details.other }}</p>
            </template>
            <p v-else-if="row.state">
              <template v-for="side in ['left','right']" :key="side">
                <Face :side="side" /> {{ row.state[side]?.currentHealth }} HP
              </template>
            </p>
            <button v-if="!arena.finished" class="arena-seek" @click="seek(row)">{{ ru ? 'Перейти к событию' : 'Jump to event' }}</button>
          </div>
        </div>
      </article>
      <article v-else class="arena-backpacks" tabindex="0">
        <div v-for="side in ['left','right']" :key="side" :data-side="side">
          <h3>{{ arena.names[side] }}</h3>
          <ArtifactGridBoard variant="inventory" class="artifact-inventory-grid" v-bind="bags[side]"
            :get-artifact="replayView.getArtifact" :render-artifact-figure="replayView.renderArtifactFigure" />
        </div>
      </article>
    </GameDialog>
  `
};
