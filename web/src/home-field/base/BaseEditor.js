import { availableObjects, footprint, grid, isPlotCell, placementError } from '../../../../app/shared/home-base/index.js';
import { change, saveBase } from './state.js';

export const cells = Array.from({ length: grid.cols * grid.rows }, (_, i) =>
  ({ col: i % grid.cols, row: Math.floor(i / grid.cols) })).filter(c => isPlotCell(c.col, c.row));

// Move along the same axis across a path, never wrapping into the next row.
export function adjacentCell(index, key) {
  const { col, row } = cells[index];
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  if (!direction) return index;
  const [dx, dy] = direction;
  for (let x = col + dx, y = row + dy; x >= 0 && x < grid.cols && y >= 0 && y < grid.rows; x += dx, y += dy) {
    const next = cells.findIndex(c => c.col === x && c.row === y);
    if (next !== -1) return next;
  }
  return index;
}

function covers(p, { col, row }) {
  const { cols, rows } = footprint(p.objectId);
  return col >= p.col && col < p.col + cols && row >= p.row && row < p.row + rows;
}

export const BaseEditor = {
  props: ['base', 'field', 'copy', 'sessionKey', 'bounds', 'firstLantern', 'shop', 'fitting'],
  emits: ['close', 'sync'],
  data: () => ({
    cells, covers, grid, cursor: 0, selected: '', moving: false, target: null, message: '',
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
      if (this.problem) return this.copy[this.problem] || this.copy.invalid;
      if (this.aiming && !this.target) return this.copy.aim;
      return this.copy[this.selected || (this.stock.length ? 'select' : 'empty')];
    }
  },
  mounted() {
    this.field.edit(true);
    this.resize = new ResizeObserver(() => {
      this.pointer = null;
      this.$nextTick(() => {
        if (!this.disposed && (this.selected || this.$refs.frame.contains(document.activeElement))) this.reveal();
      });
    });
    this.resize.observe(this.$refs.frame);
    this.token = performance.now();
    this.push();
    window.addEventListener('popstate', this.pop, true);
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.show();
    if (this.fitting && this.shop) {
      this.select(this.shop.offer.id);
      if (this.placed) {
        this.cursor = cells.findIndex(c => covers(this.placed, c));
        this.$nextTick(this.reveal);
      } else {
        const free = cells.findIndex(c => !placementError([...this.remaining, { objectId: this.selected, ...c }],
          this.field.foot(), this.shop.offer.id));
        if (free >= 0) this.choose(free);
      }
    } else if (this.firstLantern && this.stock.includes('mushroom_lantern')) this.select('mushroom_lantern');
    else this.focusStart();
  },
  beforeUnmount() {
    this.disposed = true;
    this.resize.disconnect();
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
    startPan(event) {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      event.target.setPointerCapture(event.pointerId);
      this.dragged = false;
      this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    pan(event) {
      if (this.pointer?.id !== event.pointerId) return;
      const dx = event.clientX - this.pointer.x;
      const dy = event.clientY - this.pointer.y;
      if (!this.dragged && Math.hypot(dx, dy) < 6) return;
      this.dragged = true;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.field.pan(dx, dy);
    },
    endPan(event) {
      if (this.pointer?.id === event.pointerId) this.pointer = null;
    },
    reveal() {
      const area = this.$refs.frame.getBoundingClientRect();
      const cell = this.$refs.cell[this.cursor].getBoundingClientRect();
      // Shift+Tab can return to the grid without starting a move. Once
      // focus leaves the selected object, follow the cursor independently.
      const saved = this.placed;
      const item = this.target || (saved && !this.moving && covers(saved, cells[this.cursor]) ? saved : null);
      const { cols, rows } = item && this.problem !== 'outside_grid' ? footprint(item.objectId) : { cols: 1, rows: 1 };
      const { col, row } = cells[this.cursor];
      const x = cell.x + ((item?.col ?? col) - col) * cell.width;
      // Keep the paired northern rows together when a phone rotates.
      const north = row < 2 && area.height >= cell.height * 2 + 12;
      const y = cell.y + ((north ? 0 : item?.row ?? row) - row) * cell.height;
      const shift = (start, end, lower, upper) => Math.max(0, lower + 6 - start) + Math.min(0, upper - 6 - end);
      const dx = shift(x, x + cols * cell.width, area.left, area.right);
      const dy = shift(y, y + (north ? 2 : rows) * cell.height, area.top, area.bottom);
      if (dx || dy) this.field.pan(dx, dy);
    },
    focusCell() {
      const button = this.$refs.cell[this.cursor];
      if (button === document.activeElement) this.reveal();
      else button.focus({ preventScroll: true });
    },
    focusStart() {
      this.$nextTick(() => {
        if (this.message === 'closed') this.$refs.back.focus();
        else if (this.$refs.stock?.length) this.$refs.stock[0].focus();
        else this.focusCell();
      });
    },
    occupant(i) { return this.base.placements.find(p => covers(p, cells[i])); },
    cellStyle(i) {
      const c = cells[i];
      const style = { gridColumn: c.col + 1, gridRow: c.row + 1 };
      const saved = this.occupant(i);
      // Keep each square interactive, but don't draw seams over the saved roof.
      if (saved && !(this.target && covers(this.target, c))) {
        const { cols, rows } = footprint(saved.objectId);
        if (c.col > saved.col) style.borderLeftWidth = 0;
        if (c.col < saved.col + cols - 1) style.borderRightWidth = 0;
        if (c.row > saved.row) style.borderTopWidth = 0;
        if (c.row < saved.row + rows - 1) style.borderBottomWidth = 0;
      }
      return style;
    },
    select(id) {
      if (this.locked) return;
      this.message = '';
      if (!this.selected) this.push();
      this.selected = id;
      this.moving = false;
      this.target = null;
      this.field.preview(null);
      this.$nextTick(() => this.$refs.move ? this.$refs.move.focus() : this.focusCell());
    },
    move() {
      this.moving = true;
      this.message = '';
      this.$nextTick(this.focusCell);
    },
    choose(i, event) {
      if (this.locked || (event?.detail && this.dragged)) return;
      this.cursor = i;
      const item = this.occupant(i);
      if (!this.aiming) {
        if (item) this.select(item.objectId);
        this.focusCell();
        return;
      }
      this.message = '';
      this.target = { objectId: this.selected, ...cells[i] };
      this.field.preview(this.problem === 'outside_grid' ? null : this.target);
      if (event) this.focusCell();
    },
    arrow(event) {
      if (!event.key.startsWith('Arrow')) return;
      event.preventDefault();
      if (this.locked) return;
      this.cursor = adjacentCell(this.cursor, event.key);
      if (this.aiming) this.choose(this.cursor);
      this.focusCell();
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
      <div class="base-frame" data-testid="base-frame" ref="frame" @pointerdown="startPan" @pointermove="pan"
        @pointerup="endPan" @pointercancel="endPan">
        <div class="base-grid" :style="[bounds, { '--cols': grid.cols, '--rows': grid.rows }]" @keydown="arrow">
          <button v-for="(c,i) in cells" :key="i" ref="cell" :tabindex="cursor === i ? 0 : -1"
            :style="cellStyle(i)" :data-testid="'base-cell-' + i" :aria-disabled="locked"
            :aria-label="copy.cell + ' ' + (c.col+1) + ', ' + (c.row+1) + ' · ' + (copy[occupant(i)?.objectId] || copy.free)"
            :class="{ mark: target && covers(target,c), invalid: problem, chosen: placed && !moving && covers(placed,c) }"
            @focus="cursor === i && reveal()" @click="choose(i, $event)"></button>
        </div>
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
