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
    return { panel: '', bagSide: 'left', expanded: null, effect: null, owner: null, journal: new URL('./woodland/journal.png', import.meta.url).href };
  },
  computed: {
    t() { return this.replayView.t; },
    ru() { return this.arena.ru; },
    speedLabel() {
      const { speed, selectedSpeed, boost, baseDelay, delay } = this.arena.timing;
      if (boost === 1 && selectedSpeed !== 1) return '';
      // The minimum timer interval can cap very fast recordings.
      const actual = delay > Math.round(baseDelay / speed) ? baseDelay / delay : speed;
      return actual + '×';
    },
    playbackLabel() { return this.arena.playbackLabel + (this.speedLabel ? ' · ' + this.speedLabel : ''); },
    bagsLabel() { return this.ru ? 'Рюкзаки' : 'Backpacks'; },
    battle() { return this.arena.state.currentBattle; },
    round() { return this.replayView.round?.roundNumber || this.battle.roundResult?.roundNumber; },
    chronicle() { return this.ru ? 'Хроника боя' : 'Battle chronicle'; },
    row() { return this.arena.logRows.find(r => r.replayIndex === this.expanded) || this.arena.logRows[0]; },
    stamp() {
      const step = this.row?.step;
      return [this.round && this.t.round + ' ' + this.round, step && this.t.step + ' ' + step].filter(Boolean).join(' · ');
    },
    details() {
      return this.row?.type === 'action' && breakdown(this.row, this.replayView.getArtifact, this.arena.state.lang);
    },
    effects() {
      const items = this.details?.items || [];
      return ['hit', 'block'].map(trigger => ({
        trigger, items: items.filter(item => item.tag?.trigger === trigger)
      })).filter(group => group.items.length);
    },
    selected() {
      const tag = this.effect;
      if (!tag) return [];
      return this.effects.flatMap(group => group.items).filter(item =>
        item.tag.id === tag.id && item.tag.targetSide === tag.targetSide &&
        (!tag.sourceArtifactId || (item.artifactId === tag.sourceArtifactId && item.owner === tag.owner)));
    },
    heading() {
      if (this.panel === 'bags') return this.bagsLabel;
      return this.selected[0]?.tag.label || this.chronicle;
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
    optionName(row) {
      const prefix = row.replayIndex + 1 + ' · ';
      if (row.type !== 'action') return prefix + this.title(row);
      const turn = row.step ? this.t.step + ' ' + row.step + ' · ' : '';
      return prefix + turn + this.arena.names[row.actorSide] + ' · ' + this.actionName(row);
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
    open(panel, origin, row, effect, owner) {
      if (this.panel) return;
      this.arena.pause();
      this.origin = origin;
      if (panel === 'bags') this.bagSide = 'left';
      this.expanded = row?.replayIndex ?? this.arena.logRows[0]?.replayIndex;
      this.effect = effect || null;
      this.owner = owner || null;
      this.returnIndex = -1;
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
    triggerName(trigger) {
      if (trigger === 'block') return this.ru ? 'Ответ при блоке' : 'On block';
      return this.ru ? 'При ударе' : 'On hit';
    },
    responseName(side) {
      const name = this.arena.names[side];
      if (!this.ru) return name + ' responds on block';
      return 'Ответ ' + name.replace(/а$/, 'ы').replace(/ар$/, 'ара') + ' при блоке';
    },
    targetName(side) {
      const name = this.arena.names[side];
      if (!this.ru) return name;
      return name.replace(/а$/, 'у').replace(/ар$/, 'ара');
    },
    effectTitle(tag) {
      const name = this.arena.names[tag.targetSide];
      if (!this.ru) return tag.label + ' on ' + name;
      if (tag.id === 'freeze') return tag.label + ' · ' + name;
      return tag.label + ' на ' + name.replace(/а$/, 'е').replace(/ар$/, 'аре');
    },
    cause(tag) {
      const owner = this.arena.names[tag.owner];
      const target = this.targetName(tag.targetSide);
      const block = tag.trigger === 'block';
      if (!this.ru) return owner + (block ? ' blocks the attack and applies ' : ' hits and applies ') + tag.label + ' to ' + target + '.';
      const verb = { burn: 'поджигает', freeze: 'замораживает', biostasis: 'накладывает биостаз на' }[tag.id];
      return owner + (block ? ' блокирует удар и в ответ ' : ' при попадании ') + verb + ' ' + target + '.';
    },
    bonuses(side) {
      return this.details.items.filter(item => item.owner === side && !item.tag);
    },
    toggleItems(side) {
      if (this.bonuses(side).length) this.owner = this.owner === side ? null : side;
    },
    choose(index) {
      this.expanded = index;
      this.owner = null;
      this.$refs.list.scrollTop = 0;
    },
    inspect(tag, button) {
      this.returnIndex = [...this.$refs.list.querySelectorAll('.arena-gear')].indexOf(button);
      this.effect = tag;
      this.$nextTick(() => {
        this.$refs.list.scrollTop = 0;
        this.$refs.modal.focusStart();
      });
    },
    wholeTurn() {
      this.effect = null;
      this.$nextTick(() => {
        const node = this.$refs.list.querySelectorAll('.arena-gear')[this.returnIndex];
        if (node) node.focus();
        else this.$refs.modal.focusStart();
      });
    },
    seek(row) {
      if (this.arena.finished) return;
      this.arena.select(row);
      this.back();
    }
  },
  template: `
    <button v-if="!arena.finished" :disabled="!!arena.live" class="arena-play" :aria-label="playbackLabel" :title="playbackLabel"
      @click="arena.togglePlayback">
      <span aria-hidden="true">{{ arena.paused ? '▶' : 'Ⅱ' }}<small v-if="speedLabel">{{ speedLabel }}</small></span>
    </button>
    <button ref="book" :disabled="!!arena.live" class="arena-log-toggle" :title="chronicle" :aria-label="chronicle" aria-haspopup="dialog"
      @click="open('log', $event.currentTarget)"><img :src="journal" alt=""></button>
    <button :disabled="!!arena.live" class="arena-bags-toggle" :title="bagsLabel" :aria-label="bagsLabel" aria-haspopup="dialog"
      @click="open('bags', $event.currentTarget)"><img src="/artifacts/starter_bag.png" alt=""></button>
    <GameDialog v-if="panel" ref="modal" class="arena-panel" :class="{ chronicle: panel === 'log' }"
      :title="heading" :close-label="t.close" @back="back">
      <template v-if="panel === 'log' && row">
        <div class="turn-stamp">
          {{ stamp || (ru ? 'События боя' : 'Battle events') }}<span v-if="!selected.length && arena.logRows.length > 1" aria-hidden="true"> ▾</span>
          <select v-if="!selected.length && arena.logRows.length > 1" :aria-label="ru ? 'Выбрать событие' : 'Choose event'"
            :value="row.replayIndex" @change="choose(Number($event.target.value))">
            <option v-for="r in arena.logRows" :key="r.replayIndex" :value="r.replayIndex" :data-event="r.type">
              {{ optionName(r) }}
            </option>
          </select>
        </div>
        <article ref="list" class="arena-history" data-testid="battle-log" :class="{ 'turn-motion': !arena.state.bootstrap?.settings?.reducedMotion }">
          <div v-if="selected.length" class="turn-card" :data-effect="effect.id">
            <div class="turn-target">
              <i class="turn-icon" :data-kind="effect.id"></i>
              {{ ru ? 'Цель' : 'Target' }} · {{ arena.names[effect.targetSide] }} <Face :side="effect.targetSide" />
            </div>
            <div v-for="(item,i) in selected" :key="i">
              <h3>{{ triggerName(item.tag.trigger) }}</h3>
              <div class="turn-source">
                <img v-if="icon(item)" :src="icon(item)" alt="">
                <strong>{{ item.name }}</strong>
              </div>
              <p>{{ cause(item.tag) }}</p>
              <div v-if="item.stat" class="turn-stat"><i class="stat-icon" :data-stat="item.statKey"></i>{{ item.stat }}</div>
              <small v-if="item.statKey === 'stunChance' && !row.stunned">{{ ru ? 'Оглушение не сработало.' : 'Stun did not trigger.' }}</small>
            </div>
          </div>
          <div v-else :key="row.replayIndex" class="arena-expanded" :data-event="row.type" :aria-current="row.active" aria-live="polite">
            <template v-if="details">
              <h3>{{ arena.names[row.actorSide] }} {{ ru ? 'бьёт' : 'hits' }} {{ targetName(row.targetSide) }}</h3>
              <strong v-if="row.reaction" data-testid="reaction-log">{{ arena.reactionLabel(row.reaction) }}</strong>
              <div class="turn-line">
                <template v-for="side in [row.actorSide, row.targetSide]" :key="side">
                  <component :is="bonuses(side).length ? 'button' : 'div'" class="turn-node" :data-owner="side"
                    :title="bonuses(side).length ? (ru ? 'Вклад предметов' : 'Item contributions') : null"
                    :aria-expanded="bonuses(side).length ? owner === side : null" @click="toggleItems(side)">
                    <span class="turn-medal"><i class="turn-icon" :data-kind="side === row.actorSide ? 'damage' : 'shield'"></i></span>
                    <span>
                      <template v-if="side === row.actorSide">
                        <strong>{{ actionName(row) }}</strong>
                        <small>{{ ru ? 'Сила удара' : 'Attack power' }} · {{ (row.reaction?.before ?? row.damage) + (row.blockedDamage || 0) }}</small>
                      </template>
                      <template v-else>
                        <strong>{{ arena.names[side] }}<template v-if="row.blockedDamage"> · {{ ru ? 'Блок' : 'Block' }} {{ row.blockedDamage }}</template></strong>
                        <small><b>{{ row.damage ? '−' + row.damage : '0' }} HP</b>{{ stats(row) ? ' · ' + stats(row) : '' }}</small>
                      </template>
                      <small v-if="row.display?.characterNotes?.[side]">{{ row.display.characterNotes[side] }}</small>
                    </span>
                    <Face :side="side" />
                  </component>
                  <template v-if="owner === side">
                    <div v-for="(item,i) in bonuses(side)" :key="i" class="turn-bonus">
                      <img v-if="icon(item)" :src="icon(item)" :alt="item.name">
                      <span>{{ item.name }}<small>{{ item.stat }}</small></span>
                    </div>
                  </template>
                </template>
                <div v-if="details.other" class="turn-other">{{ details.other }}</div>
                <template v-for="group in effects" :key="group.trigger">
                  <h3 v-if="group.trigger === 'block'">{{ responseName(row.targetSide) }}</h3>
                  <button v-for="(item,i) in group.items" :key="i" class="turn-node arena-gear"
                    :data-kind="item.tag.id" :data-trigger="group.trigger" @click="inspect(item.tag, $event.currentTarget)">
                    <span class="turn-medal"><i class="turn-icon" :data-kind="item.tag.id"></i></span>
                    <span><strong>{{ effectTitle(item.tag) }}</strong><small>{{ item.name }}</small></span>
                    <img v-if="icon(item)" :src="icon(item)" alt="">
                  </button>
                </template>
              </div>
            </template>
            <template v-else>
              <h3>{{ title(row) }}</h3>
              <div v-if="row.state" class="turn-target">
                <template v-for="side in ['left','right']" :key="side">
                  <Face :side="side" /> {{ row.state[side]?.currentHealth }} HP
                </template>
              </div>
            </template>
          </div>
        </article>
        <div v-if="selected.length || !arena.finished" class="turn-actions">
          <button v-if="selected.length" class="whole-turn" @click="wholeTurn">{{ ru ? 'Весь ход' : 'Whole turn' }}</button>
          <button v-else class="arena-seek" @click="seek(row)">{{ ru ? 'К этому ходу' : 'Jump to turn' }}</button>
        </div>
      </template>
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
