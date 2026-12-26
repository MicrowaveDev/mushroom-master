import { availableObjects, footprint, grid, placementError } from '../../../../app/shared/home-base/index.js';
import { change, saveBase } from './state.js';

const cells = /* @__PURE__ */ Array.from({ length: grid.cols * grid.rows }, (_, i) =>
  ({ col: i % grid.cols, row: Math.floor(i / grid.cols) }));

function covers(p, { col, row }) {
  const { cols, rows } = footprint(p.objectId);
  return col >= p.col && col < p.col + cols && row >= p.row && row < p.row + rows;
}

export const BaseEditor = {
  props: ['base', 'field', 'copy', 'sessionKey', 'bounds', 'firstLantern', 'shop', 'fitting'],
  emits: ['close', 'sync'],
  data: () => ({
    cells, covers, cursor: 0, selected: '', moving: false, target: null, message: '',
    pending: false, uncertain: null, returning: false, depth: 0
  }),
  computed: {
    trying() { return this.shop && !this.shop.offer.owned && this.selected === this.shop.offer.id; },
    stock() { return availableObjects(this.base); },
    placed() { return this.base.placements.find(p => p.objectId === this.selected); },
    aiming() { return this.selected && (!this.placed || this.moving); },
    remaining() { return this.base.placements.filter(p => p.objectId !== this.selected); },
    proposal() { return this.target ? [...this.remaining, this.target] : this.remaining; },
    problem() {
      if (this.target) return placementError(this.proposal, this.field.foot(), this.shop?.offer.id);
    },
    locked() { return this.pending || this.returning || !!this.uncertain || this.message === 'closed'; },
    hint() {
      if (this.pending) return this.copy.saving;
      if (this.trying) return this.shop.hint(this.message || this.problem);
      if (this.message) return this.copy[this.message];
      if (this.aiming && this.selected === 'mushroom_house' && ![0, grid.cols - 1].some(edge =>
        this.remaining.every(p => p.col === edge))) return this.copy.clearSpace;
      if (this.problem) return this.copy[this.problem] || this.copy.invalid;
      if (this.aiming && !this.target) return this.copy.aim;
      return this.copy[this.selected || (this.stock.length ? 'select' : 'empty')];
    }
  },
  mounted() {
    this.field.edit(true);
    this.token = performance.now();
    this.push();
    window.addEventListener('popstate', this.pop, true);
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.show();
    if (this.fitting && this.shop) {
      this.select(this.shop.offer.id);
      if (!this.placed) {
        const free = cells.findIndex((_, i) => !this.occupant(i));
        if (free >= 0) this.choose(free);
      }
    } else if (this.firstLantern && this.stock.includes('mushroom_lantern')) this.select('mushroom_lantern');
    else this.focusStart();
  },
  beforeUnmount() {
    this.disposed = true;
    window.removeEventListener('popstate', this.pop, true);
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    push() {
      try {
        history.pushState({ ...history.state, plot: this.token }, '');
        this.depth++;
      } catch { /* Escape and native controls still work in restricted WebViews. */ }
    },
    back() {
      if (this.pending || this.returning) return;
      if (this.depth && history.state?.plot === this.token) {
        this.returning = true;
        history.back();
      } else this.restore();
    },
    pop(event) {
      event.stopImmediatePropagation();
      this.depth = Math.max(0, this.depth - 1);
      if (this.pending) return this.push();
      this.returning = false;
      this.restore();
    },
    restore() {
      if (!this.selected) return this.$emit('close', this.message === 'closed');
      this.selected = '';
      this.moving = false;
      this.uncertain = this.target = null;
      this.field.preview(null);
      if (!['conflict', 'saved', 'closed'].includes(this.message)) this.message = '';
      this.focusStart();
    },
    focusStart() {
      this.$nextTick(() => {
        if (this.message === 'closed') this.$refs.back.focus();
        else (this.$refs.stock?.[0] || this.$refs.cell[this.cursor]).focus();
      });
    },
    occupant(i) { return this.base.placements.find(p => covers(p, cells[i])); },
    select(id) {
      if (this.locked) return;
      this.message = '';
      if (!this.selected) this.push();
      this.selected = id;
      this.moving = false;
      this.target = null;
      this.field.preview(null);
      this.$nextTick(() => (this.$refs.move || this.$refs.cell[this.cursor]).focus());
    },
    move() {
      this.moving = true;
      this.message = '';
      this.$nextTick(() => this.$refs.cell[this.cursor].focus());
    },
    choose(i) {
      if (this.locked) return;
      this.cursor = i;
      const item = this.occupant(i);
      if (!this.aiming) {
        if (item) this.select(item.objectId);
        return;
      }
      this.message = '';
      this.target = { objectId: this.selected, ...cells[i] };
      this.field.preview(this.problem === 'outside_grid' ? null : this.target);
    },
    arrow(event) {
      const { col, row } = cells[this.cursor];
      const next = { ArrowLeft: col && -1, ArrowRight: col < grid.cols - 1 && 1,
        ArrowUp: row && -grid.cols, ArrowDown: row < grid.rows - 1 && grid.cols }[event.key];
      if (!next || this.locked) return;
      event.preventDefault();
      this.cursor += next;
      this.$refs.cell[this.cursor].focus();
      if (this.aiming) this.choose(this.cursor);
    },
    async purchase() {
      if (this.locked || !this.trying || !this.shop.affordable || !this.target || this.problem) return;
      this.pending = true;
      const state = await this.shop.buy();
      if (this.disposed) return;
      this.pending = false;
      if (state) this.$emit('sync', state);
      this.message = state?.offer.owned ? 'bought' : state ? 'declined' : 'unknown';
      this.$nextTick(() => {
        if (this.placed || this.problem) this.back();
        else (this.$refs.confirm?.disabled ? this.$refs.back : this.$refs.confirm)?.focus();
      });
    },
    async save() {
      if (this.trying || this.pending || this.returning || this.problem || (this.aiming && !this.target)) return;
      const sent = this.uncertain || change(this.base, this.proposal);
      this.pending = true;
      const { result, state } = await saveBase(this.sessionKey, sent, !!this.uncertain);
      if (this.disposed) return;
      this.pending = false;
      this.uncertain = result === 'check' ? sent : null;
      this.message = result;
      if (result === 'saved' || result === 'conflict') this.$emit('sync', state);
      if (['saved', 'conflict', 'closed'].includes(result)) this.back();
      else this.$nextTick(() => this.$refs.confirm?.focus());
    }
  },
  template: `
    <section class="base-editor" data-testid="base-editor" :aria-label="copy.open" @keydown.enter="$event.repeat && $event.preventDefault()">
      <div class="base-frame"></div>
      <div class="base-grid" :style="bounds" @keydown="arrow">
        <button v-for="(c,i) in cells" :key="i" ref="cell" :tabindex="cursor === i ? 0 : -1"
          :data-testid="'base-cell-' + i" :aria-disabled="locked"
          :aria-label="copy.cell + ' ' + (c.col+1) + ', ' + (c.row+1) + ' · ' + (copy[occupant(i)?.objectId] || copy.free)"
          :class="{ mark: target && covers(target,c), invalid: problem, chosen: placed && !moving && covers(placed,c) }"
          @click="choose(i)"></button>
      </div>
      <div class="base-tray">
        <div role="status" data-testid="base-status">{{ hint }}</div>
        <div class="base-actions">
          <button v-if="uncertain" ref="confirm" data-testid="base-check" :disabled="pending" @click="save">{{ copy.verify }}</button>
          <button v-else-if="trying" ref="confirm" data-testid="base-buy" class="primary"
            :disabled="locked || !target || !!problem || !shop.affordable" @click="purchase">{{ shop.buyLabel }}</button>
          <template v-else-if="aiming">
            <button ref="confirm" class="primary" data-testid="base-place" :disabled="locked || !target || !!problem" @click="save">{{ copy.place }}</button>
          </template>
          <template v-else-if="placed">
            <button ref="move" data-testid="base-move" :disabled="locked" @click="move">{{ copy.move }}</button>
            <button ref="confirm" data-testid="base-store" :disabled="locked" @click="save">{{ copy.store }}</button>
          </template>
          <template v-else>
            <button v-for="id in stock" ref="stock" :key="id" :disabled="locked" :data-testid="'base-' + id" @click="select(id)">{{ copy[id] }}</button>
          </template>
          <button ref="back" data-testid="base-back" :disabled="pending || returning" @click="back">{{ selected ? copy.cancel : copy.done }}</button>
        </div>
      </div>
    </section>
  `
};
