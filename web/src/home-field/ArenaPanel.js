import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';
import { shapeGridBoardCells } from '@microwavedev/backpack-game-core/client-view-model';
import { BAG_COLUMNS, INVENTORY_COLUMNS, INVENTORY_ROWS } from '../constants.js';
import { ArtifactGridBoard } from '../components/ArtifactGridBoard.js';
import { prepareGridProps, projectLoadoutItems } from '../composables/loadout-projection.js';
import { artifactBitmapPath } from '../artifacts/render.js';
import { breakdown } from './duel/feedback.js';

const Face = {
  inject: ['arena'],
  props: ['side'],
  computed: {
    portrait() { return this.arena.portrait(this.side); }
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
    return { panel: '', bagSide: 'left', expanded: null, journal: new URL('./woodland/journal.png', import.meta.url).href };
  },
  computed: {
    t() { return this.replayView.t; },
    ru() { return this.arena.ru; },
    normalSpeed() { return this.arena.state.replaySpeed === 1; },
    playbackLabel() { return this.arena.playbackLabel + (this.normalSpeed ? ' · 1×' : ''); },
    bagsLabel() { return this.ru ? 'Рюкзаки' : 'Backpacks'; },
    battle() { return this.arena.state.currentBattle; },
    round() { return this.replayView.round?.roundNumber || this.battle.roundResult?.roundNumber; },
    details() {
      const row = this.arena.logRows.find(r => r.replayIndex === this.expanded);
      return row?.type === 'action' && breakdown(row, this.replayView.getArtifact, this.arena.state.lang);
    },
    bag() {
      const { getArtifact } = this.replayView;
      const items = this.battle.snapshots[this.bagSide].loadout?.items || [];
      const ids = new Set(items.filter(item => getArtifact(item.artifactId)?.family === 'bag').map(item => item.artifactId));
      const { bagRows, totalRows } = prepareGridProps(items, ids, getArtifact);
      // The workshop projection retains the saved orientation of each piece.
      const { builderItems } = projectLoadoutItems(items, ids, getArtifact);
      const baseRect = { cols: INVENTORY_COLUMNS, rows: INVENTORY_ROWS };
      const cells = shapeGridBoardCells({
        columns: BAG_COLUMNS, rows: totalRows, bagRows, items: builderItems, baseRect
      });
      // Omit unused outer space only. Never repack items or close holes in a bag.
      const visible = cells.filter(c => c.baseInventory || c.bagSlot || c.occupied);
      const columns = Math.max(...visible.map(c => c.x)) + 1;
      const rows = Math.max(...visible.map(c => c.y)) + 1;
      const slots = visible.filter(c => c.baseInventory || c.bagSlot);
      return {
        grid: { items: builderItems, bagRows, inventoryColumns: columns, inventoryRows: rows, totalRows: rows },
        used: slots.filter(c => c.occupied).length, slots: slots.length
      };
    },
    countLabel() {
      const n = this.bag.grid.items.length;
      const forms = this.ru ? { one:'предмет', few:'предмета', many:'предметов' } : { one:'item', other:'items' };
      return n + ' ' + forms[new Intl.PluralRules(this.ru ? 'ru' : 'en').select(n)];
    }
  },
  beforeUnmount() { this.release(); },
  methods: {
    icon(item) { return artifactBitmapPath(this.replayView.getArtifact(item.artifactId)); },
    title(row) {
      if (row.type === 'battle_start') return this.ru ? 'Начало боя' : 'Battle begins';
      return this.arena.narration(row);
    },
    actionName(row) {
      return row.display?.speechParts?.find(part => part.kind === 'action')?.text || row.actionName || (this.ru ? 'Атака' : 'Attack');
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
      this.arena.pause();
      this.origin = origin;
      if (panel === 'bags') this.bagSide = 'left';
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
      this.$nextTick(() => {
        // Seeking replaces the keyed scene, including the original hit button.
        const target = this.origin?.isConnected ? this.origin :
          this.arena.$el.querySelector('.arena-hit') || this.$refs.book;
        target?.focus({ preventScroll:true });
      });
    },
    selectNormalSpeed() {
      this.replayView.$emit('set-speed', 1);
      this.back();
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
    <button v-if="!arena.finished" class="arena-play" :aria-label="playbackLabel" :title="playbackLabel"
      @click="arena.togglePlayback">
      <span aria-hidden="true">{{ arena.paused ? '▶' : 'Ⅱ' }}<small v-if="normalSpeed">1×</small></span>
    </button>
    <button ref="book" class="arena-log-toggle" :title="t.journalLog" :aria-label="t.journalLog" aria-haspopup="dialog"
      @click="open('log', $event.currentTarget)"><img :src="journal" alt=""></button>
    <button class="arena-bags-toggle" :title="bagsLabel" :aria-label="bagsLabel" aria-haspopup="dialog"
      @click="open('bags', $event.currentTarget)"><img src="/artifacts/starter_bag.png" alt=""></button>
    <GameDialog v-if="panel" class="arena-panel" :title="panel === 'log' ? t.journalLog : bagsLabel" :close-label="t.close" @back="back">
      <article v-if="panel === 'log'" ref="list" class="arena-history" data-testid="battle-log">
        <div class="arena-log-heading">
          <h3 v-if="round">{{ t.round }} {{ round }}</h3>
          <button v-if="!arena.finished" class="arena-once" data-testid="replay-once" @click="selectNormalSpeed">
            {{ ru ? '1× на этот просмотр' : '1× for this replay only' }}
          </button>
        </div>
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
              <p>{{ arena.names[row.actorSide] }} · {{ actionName(row) }}</p>
              <div v-for="(item,i) in details.items" :key="i" class="arena-gear" :data-trigger="item.tag?.trigger">
                <Face :side="item.owner" />
                <img v-if="icon(item)" :src="icon(item)" :alt="item.name" :title="item.name">
                <span v-else aria-hidden="true"></span>
                <span>
                  <small>{{ item.name }}</small>
                  <b v-if="item.tag">{{ item.tag.label }} {{ item.tag.trigger === 'block' ? (ru ? 'при блоке' : 'on block') : (ru ? 'при ударе' : 'on hit') }}</b>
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
      <article v-else class="arena-backpacks">
        <div class="bag-switch" role="group" :aria-label="bagsLabel">
          <button v-for="side in ['left','right']" :key="side" :aria-pressed="bagSide === side"
            :aria-label="arena.names[side]" @click="bagSide = side">
            <Face :side="side" />{{ arena.names[side] }}
          </button>
        </div>
        <div :data-side="bagSide" class="bag-view" :style="{ '--cols': bag.grid.inventoryColumns, '--rows': bag.grid.inventoryRows }">
          <ArtifactGridBoard :key="bagSide" variant="inventory" class="artifact-inventory-grid" v-bind="bag.grid"
            :get-artifact="replayView.getArtifact" />
        </div>
        <p aria-live="polite"><b>{{ countLabel }}</b> · {{ ru ? 'Занято' : 'Used' }} {{ bag.used }} {{ ru ? 'из' : 'of' }} {{ bag.slots }}</p>
      </article>
    </GameDialog>
  `
};
