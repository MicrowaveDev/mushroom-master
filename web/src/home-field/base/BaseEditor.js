import { availableObjects, covers, footprint, grid, isPlotCell, placementError } from '../../../../app/shared/home-base/index.js';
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

// Match the two pilot silhouettes when the private art fixture is absent.
function emblem(body) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" ' +
    'fill="#ffdb73" stroke="#643a20" stroke-width="2">' + body + '</svg>';
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
const emblems = {
  mushroom_house: emblem('<rect x="9" y="18" width="30" height="25" rx="6"/>' +
    '<path fill="#68351f" d="M19 43V32a5 5 0 0 1 10 0v11Z"/><path fill="#b64925" d="M3 20Q24-12 45 20Q24 27 3 20Z"/>'),
  mushroom_lantern: emblem('<rect x="16" y="13" width="16" height="28" rx="5"/>' +
    '<ellipse cx="24" cy="12" rx="14" ry="7" fill="#b64925"/><path d="M12 41H36"/>')
};

export const BaseEditor = {
  props: ['base', 'field', 'copy', 'sessionKey', 'bounds', 'firstLantern', 'shop', 'fitting'],
  emits: ['close', 'sync'],
  data: () => ({
    cells, covers, grid, cursor: 0, selected: '', moving: false, target: null, message: '',
    conflictItem: '', flash: null, pending: false, uncertain: null, returning: false, depth: 0
  }),
  computed: {
    trying() { return this.shop?.offer && !this.shop.offer.owned && this.selected === this.shop.offer.id; },
    verifying() { return this.trying && this.shop.unresolved; },
    backLocked() { return this.returning || (this.pending && !this.verifying); },
    keepInStock() {
      return this.fitting && this.shop?.offer?.owned && this.selected === this.shop.offer.id && !this.placed && !this.uncertain;
    },
    stock() { return availableObjects(this.base); },
    previewIds() {
      const owned = this.base.owned || [];
      return this.trying ? [...owned, this.selected] : owned;
    },
    outlines() {
      if (!this.target) return this.base.placements;
      return this.base.placements.filter(item => !cells.some(c => covers(item, c) && covers(this.target, c)));
    },
    inventory() { return [...this.stock, ...this.base.placements.map(p => p.objectId)]; },
    available() {
      if (!this.aiming) return [];
      const foot = this.field.foot();
      return cells.map(c => !placementError([...this.remaining, { objectId: this.selected, ...c }],
        foot, this.previewIds));
    },
    warning() {
      return this.verifying || !!this.problem || ['conflict', 'retry', 'check', 'closed', 'declined'].includes(this.message);
    },
    placed() { return this.base.placements.find(p => p.objectId === this.selected); },
    aiming() { return this.selected && (!this.placed || this.moving); },
    remaining() { return this.base.placements.filter(p => p.objectId !== this.selected); },
    proposal() { return this.target ? [...this.remaining, this.target] : this.remaining; },
    problem() {
      if (this.target) return placementError(this.proposal, this.field.foot(), this.previewIds);
    },
    locked() { return this.pending || this.returning || !!this.uncertain || this.message === 'closed'; },
    hint() {
      if (this.pending && this.trying) return this.verifying ? this.copy.checking : this.copy.buying;
      if (this.pending) return this.copy.saving;
      if (this.trying) return this.shop.hint(this.message || this.problem);
      if (this.message === 'conflict' && this.shop?.offer?.owned && this.conflictItem === this.shop.offer.id) {
        return this.stock.includes(this.shop.offer.id) ? this.copy.benchStock : this.copy.benchPlaced;
      }
      if (this.message) return this.copy[this.message];
      if (this.problem) return this.copy[this.problem] || this.copy.invalid;
      if (this.aiming && !this.target) return this.copy.aim;
      return this.copy[this.selected || (this.stock.length ? 'select' : 'empty')];
    }
  },
  mounted() {
    this.field.edit(true);
    this.resize = new ResizeObserver(() => {
      this.cancelDrag();
      this.$nextTick(() => {
        if (!this.disposed && (this.selected || this.$refs.frame.contains(document.activeElement))) this.reveal();
      });
    });
    this.resize.observe(this.$refs.frame);
    // Phaser may publish the new zoom after the safe frame has resized.
    // Observe the projected size too. Panning only changes left/top.
    this.resize.observe(this.$refs.grid);
    this.token = performance.now();
    this.push();
    window.addEventListener('popstate', this.pop, true);
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.show();
    if (this.fitting && this.shop?.offer) {
      this.select(this.shop.offer.id);
      if (this.placed) {
        this.cursor = cells.findIndex(c => covers(this.placed, c));
        this.$nextTick(this.reveal);
      } else {
        const free = cells.findIndex(c => !placementError([...this.remaining, { objectId: this.selected, ...c }],
          this.field.foot(), this.previewIds));
        if (free >= 0) this.choose(free);
      }
    } else if (this.firstLantern && this.stock.includes('mushroom_lantern')) this.select('mushroom_lantern');
    else this.focusStart();
  },
  beforeUnmount() {
    this.disposed = true;
    this.purchaseController?.abort();
    clearTimeout(this.flashTimer);
    this.resize.disconnect();
    window.removeEventListener('popstate', this.pop, true);
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    icon(id) { return this.field.icon(id) || emblems[id]; },
    push() {
      try {
        history.pushState({ ...history.state, plot: this.token }, '');
        this.depth++;
      } catch { /* Escape and native controls still work in restricted WebViews. */ }
    },
    back() {
      if (this.backLocked) return;
      if (this.pointer?.object && this.dragged) return this.cancelDrag();
      if (this.depth && history.state?.plot === this.token) {
        this.returning = true;
        history.back();
      } else this.restore();
    },
    pop(event) {
      event.stopImmediatePropagation();
      this.depth = Math.max(0, this.depth - 1);
      if (this.pointer?.object && this.dragged) {
        this.push();
        return this.cancelDrag();
      }
      if (this.pending && !this.verifying) return this.push();
      this.returning = false;
      this.restore();
    },
    restore() {
      if (!this.selected) return this.$emit('close', this.message === 'closed');
      // A slow read may be dismissed. The shop still requires a check on return.
      if (this.pending && this.verifying) {
        this.purchaseController.abort();
        this.pending = false;
      }
      this.pointer = null;
      this.selected = '';
      this.moving = false;
      this.uncertain = this.target = null;
      this.field.preview(null);
      if (!['conflict', 'saved', 'closed'].includes(this.message)) this.message = '';
      this.focusStart();
    },
    startPan(event, card) {
      if (!event.isPrimary || event.button !== 0 || this.pointer) return;
      event.preventDefault();
      const cell = event.target.closest('[data-cell]');
      const index = cell ? Number(cell.dataset.cell) : -1;
      const item = index >= 0 && this.occupant(index);
      const id = card || (item && (!this.aiming || item.objectId === this.selected) && item.objectId);
      this.dragged = false;
      this.pointer = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        object: !this.locked && id,
        original: { selected: this.selected, moving: this.moving, cursor: this.cursor,
          message: this.message, target: this.target },
        focus: document.activeElement?.dataset.testid,
        col: item ? cells[index].col - item.col : 0,
        row: item ? cells[index].row - item.row : 0
      };
      event.target.setPointerCapture(event.pointerId);
    },
    pan(event) {
      const p = this.pointer;
      if (p?.id !== event.pointerId) return;
      const dx = event.clientX - p.x;
      const dy = event.clientY - p.y;
      if (!this.dragged && Math.hypot(dx, dy) < 7) return;
      if (!this.dragged && p.object) {
        // The card disappears on selection. Keep the gesture on the stable root.
        this.$el.setPointerCapture(p.id);
        if (!this.selected || this.selected !== p.object) this.select(p.object, true);
        this.moving = !!this.placed;
      }
      this.dragged = true;
      p.x = event.clientX;
      p.y = event.clientY;
      if (!p.object) return this.field.pan(dx, dy);
      const hit = document.elementFromPoint(p.x, p.y)?.closest('[data-cell]');
      const cell = hit && cells[Number(hit.dataset.cell)];
      const i = cell ? cells.findIndex(c => c.col === cell.col - p.col && c.row === cell.row - p.row) : -1;
      if (i >= 0) {
        if (this.cursor !== i || !this.target) this.choose(i);
      } else {
        this.target = null;
        this.field.preview(null);
      }
    },
    cancelDrag() {
      const p = this.pointer;
      this.pointer = null;
      if (!p?.object || !this.dragged) return;
      Object.assign(this, p.original);
      this.$nextTick(() => {
        if (this.disposed) return;
        const previous = [...this.$el.querySelectorAll('button')].find(el => el.dataset.testid === p.focus);
        previous?.focus({ preventScroll: true });
      });
      this.field.preview(this.problem === 'outside_grid' ? null : this.target);
    },
    endPan(event) {
      if (this.pointer?.id !== event.pointerId) return;
      if (event.type === 'pointercancel') return this.cancelDrag();
      if (this.dragged && this.pointer.object) {
        this.pan(event);
        if (!this.target) return this.cancelDrag();
        // Only a completed drop adds a Back step. Cancellation restores the
        // old draft without an asynchronous history traversal.
        if (!this.pointer.original.selected) this.push();
        this.$nextTick(this.focusCell);
      }
      this.pointer = null;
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
        else if (this.stock.length) this.$el.querySelector('.base-card').focus();
        else this.focusCell();
      });
    },
    occupant(i) { return this.base.placements.find(p => covers(p, cells[i])); },
    cellStyle(i) {
      const c = cells[i];
      return { gridColumn: c.col + 1, gridRow: c.row + 1 };
    },
    outline(item) {
      const { cols, rows } = footprint(item.objectId);
      return {
        gridColumn: (item.col + 1) + ' / span ' + Math.min(cols, grid.cols - item.col),
        gridRow: (item.row + 1) + ' / span ' + Math.min(rows, grid.rows - item.row)
      };
    },
    select(id, dragging = false) {
      if (this.locked) return;
      this.flash = null;
      this.message = '';
      if (!this.selected && !dragging) this.push();
      this.selected = id;
      this.moving = false;
      this.target = null;
      this.field.preview(null);
      if (dragging) return;
      if (this.placed) {
        this.cursor = cells.findIndex(c => covers(this.placed, c));
        this.$nextTick(this.reveal);
      }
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
    sync(state) {
      this.shop?.syncWallet(state);
      this.$emit('sync', state);
    },
    async purchase(verifyOnly) {
      if (this.locked || !this.trying || verifyOnly !== this.verifying) return;
      if (!verifyOnly && (!this.shop.affordable || !this.target || this.problem)) return;
      this.pending = true;
      const controller = this.purchaseController = new AbortController();
      const state = await this.shop.purchase(verifyOnly, controller.signal);
      if (this.disposed || controller.signal.aborted) return;
      this.pending = false;
      if (state) {
        this.sync(state);
        this.message = state.offer.owned ? 'bought' : 'declined';
      }
      this.$nextTick(() => {
        // Re-evaluate the preview against the returned plot before offering Place.
        if (state && (this.placed || this.problem)) {
          this.conflictItem = this.selected;
          this.message = 'conflict';
          this.back();
        } else (this.$refs.confirm?.disabled ? this.$refs.back : this.$refs.confirm)?.focus();
      });
    },
    async save() {
      if (this.trying || this.pending || this.returning || this.problem || (this.aiming && !this.target)) return;
      const sent = this.uncertain || change(this.base, this.proposal);
      this.pending = true;
      const session = this.sessionKey;
      const { result, state } = await saveBase(session, sent, !!this.uncertain);
      if (this.disposed) return;
      this.pending = false;
      if (session !== this.sessionKey) return;
      this.uncertain = result === 'check' ? sent : null;
      this.message = result;
      if (result === 'saved' && this.target) {
        clearTimeout(this.flashTimer);
        this.flash = this.target;
        this.flashTimer = setTimeout(() => { this.flash = null; }, 850);
      }
      if (result === 'conflict') this.conflictItem = this.selected;
      if (result === 'saved' || result === 'conflict') this.sync(state);
      if (['saved', 'conflict', 'closed'].includes(result)) this.back();
      else this.$nextTick(() => this.$refs.confirm?.focus());
    }
  },
  template: `
    <section class="base-editor" data-testid="base-editor" @pointermove="pan" @pointerup="endPan" @pointercancel="endPan"
      @lostpointercapture.self="cancelDrag" :aria-label="copy.open" @keydown.enter="$event.repeat && $event.preventDefault()">
      <div class="base-frame" data-testid="base-frame" ref="frame" @pointerdown="startPan($event)">
        <div class="base-grid" ref="grid" :style="[bounds, { '--cols': grid.cols, '--rows': grid.rows }]" @keydown="arrow">
          <button v-for="(c,i) in cells" :key="i" ref="cell" :tabindex="cursor === i ? 0 : -1"
            :data-cell="i" :style="cellStyle(i)" :data-testid="'base-cell-' + i" :aria-disabled="locked"
            :aria-label="copy.cell + ' ' + (c.col+1) + ', ' + (c.row+1) + ' · ' + (copy[occupant(i)?.objectId] || copy.free)"
            :class="{ mark: target && covers(target,c), occupied: occupant(i), available: available[i] }"
            @focus="cursor === i && reveal()" @click="choose(i, $event)"></button>
          <span v-for="item in outlines" :key="item.objectId" class="base-outline" :data-object="item.objectId"
            :class="{ chosen: item === placed && !moving, flash: flash?.objectId === item.objectId }"
            :style="outline(item)"></span>
          <span v-if="target" class="base-outline draft" :data-object="target.objectId" :class="{ invalid: problem }" :style="outline(target)"></span>
        </div>
      </div>
      <div class="base-tray" :class="{ warning }">
        <div role="status" data-testid="base-status">{{ hint }}</div>
        <div class="base-actions">
          <div v-if="selected" class="base-current" :title="copy[selected]">
            <img :src="icon(selected)" :alt="copy[selected]" draggable="false">
          </div>
          <button v-if="uncertain" ref="confirm" data-testid="base-check" :disabled="pending" @click="save">{{ copy.verify }}</button>
          <button v-else-if="verifying" ref="confirm" data-testid="base-verify" class="primary"
            :disabled="locked" @click="purchase(true)">{{ copy.verifyBuy }}</button>
          <button v-else-if="trying" ref="confirm" data-testid="base-buy" class="primary"
            :disabled="locked || !target || !!problem || !shop.affordable" @click="purchase(false)">{{ shop.buyLabel }}</button>
          <template v-else-if="aiming">
            <button ref="confirm" class="primary" data-testid="base-place" :disabled="locked || !target || !!problem" @click="save">{{ copy.place }}</button>
          </template>
          <template v-else-if="placed">
            <button ref="move" class="primary" data-testid="base-move" :disabled="locked" @click="move">{{ copy.move }}</button>
            <button ref="confirm" data-testid="base-store" :disabled="locked" @click="save">{{ copy.store }}</button>
          </template>
          <template v-else>
            <button v-for="id in inventory" :key="id" :disabled="locked" class="base-card"
              :class="{ installed: !stock.includes(id) }" :aria-label="copy[id] + ' · ' + (stock.includes(id) ? copy.stock : copy.onPlot)"
              :data-testid="(stock.includes(id) ? 'base-' : 'base-installed-') + id"
              @pointerdown="startPan($event, id)" @click="select(id)">
              <img :src="icon(id)" alt="" draggable="false">{{ copy[id] }}
            </button>
          </template>
          <button ref="back" :class="{ primary: !selected }" data-testid="base-back" :disabled="backLocked" @click="back">{{ keepInStock ? copy.keep : selected ? copy.cancel : copy.done }}</button>
        </div>
      </div>
    </section>
  `
};
