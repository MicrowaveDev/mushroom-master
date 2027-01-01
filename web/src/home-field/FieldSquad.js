import { skinName } from './skin-name.js';
import { fieldMode, usesStaticMeadow } from './eligibility.js';
import { squadCopy } from './squad-copy.js';

export const FieldSquad = {
  name: 'FieldSquad',
  props: ['standalone', 'state', 'page', 'actions', 't'],
  emits: ['back', 'skins', 'shop'],
  data() {
    return { preview: this.page.entry || this.state.bootstrap.activeCharacterId || this.state.bootstrap.activeMushroomId || 'thalla', previousRowId: null, skin: null, pending: false, failed: false };
  },
  computed: {
    labels() { return squadCopy[this.state.lang]; },
    roster() { return this.state.bootstrap.characters || this.state.bootstrap.mushrooms || []; },
    hero() { return this.roster.find(h => h.id === this.preview) || this.roster[0]; },
    active() { return this.roster.find(h => h.id === (this.state.bootstrap.activeCharacterId || this.state.bootstrap.activeMushroomId)); },
    firstPick() { return !this.active; },
    current() { return this.hero.id === this.active?.id; },
    progress() { return this.state.bootstrap.progression[this.hero.id] || {}; },
    skins() { return this.progress.portraits || []; },
    fitting() { return this.page.name === 'skins'; },
    equipped() { return this.progress.activePortrait || 'default'; },
    selected() { return this.skins.find(p => p.id === (this.skin ?? this.equipped)); },
    note() {
      if (this.failed) return this.labels.failed;
      if (this.standalone) {
        const warning = this.warning && this.hasAnimatedChoice;
        if (this.firstPick || this.current) return warning ? this.labels.warning : '';
        return this.labels.switchHint(this.active.name[this.state.lang], warning);
      }
      if (this.current) return this.labels.hint;
      if (this.active) return this.labels.switchHint(this.active.name[this.state.lang], this.warning);
      return this.warning ? this.labels.warning : this.labels.hint;
    },
    caption() {
      if (this.pending) return this.labels.choosing;
      if (this.failed) return this.t.fieldReload;
      if (this.firstPick && this.standalone) return this.t.entryStart;
      return this.current ? this.labels.done : this.labels.choose;
    },
    hasAnimatedChoice() {
      return this.roster.some(({ id }) => fieldMode({ ...this.state.bootstrap, activeCharacterId: id, activeMushroomId: id }) === 'field');
    },
    warning() {
      const id = this.hero.id;
      if (this.fitting) return usesStaticMeadow(this.state.bootstrap, id, this.selected?.id);
      return !this.current && fieldMode({ ...this.state.bootstrap, activeCharacterId: id, activeMushroomId: id }) !== 'field';
    }
  },
  methods: {
    // At 320% zoom a 100px button needs 320 source pixels at 1x.
    // Keep full-size art for the large preview and unversioned snapshots.
    faceSources(url) {
      if (!url?.startsWith('/portraits/') || !url.includes('?v=')) return;
      return url + '&face=384 1x, ' + url + '&face=768 2x';
    },
    skinName,
    move(event) {
      if (this.pending || (!this.standalone && this.roster.length !== 7)) return;
      const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      if (!vertical && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const cells = [...event.currentTarget.children];
      const from = cells.indexOf(event.target);
      if (from < 0) return;
      let index;
      if (vertical) {
        // Both directions wrap between the two rows. At a half-step,
        // prefer the portrait we just left, otherwise the leftmost one.
        const boxes = cells.map(cell => cell.getBoundingClientRect());
        const origin = boxes[from];
        const center = box => box.left + box.width / 2;
        let nearest = Infinity;
        boxes.forEach((box, i) => {
          if (box.top < origin.bottom && box.bottom > origin.top) return;
          const distance = Math.abs(center(box) - center(origin));
          if (distance < nearest - 0.5 ||
              (Math.abs(distance - nearest) < 0.5 && this.roster[i].id === this.previousRowId)) {
            nearest = distance;
            index = i;
          }
        });
        if (index === undefined) return;
      } else {
        const step = event.key === 'ArrowLeft' ? -1 : 1;
        index = (from + step + cells.length) % cells.length;
      }
      this.previousRowId = vertical ? this.roster[from].id : null;
      this.preview = this.roster[index].id;
      this.failed = false;
      cells[index].focus();
    },
    forSale(item) {
      if (!item || item.unlocked || !item.purchaseAvailable || item.id === this.equipped) return false;
      const price = item.price ?? item.cost;
      return Number.isFinite(price) && price >= 0;
    },
    async confirm() {
      if (this.pending) return;
      if (this.current) return this.$emit('back');
      // FirstPick owns the whole pending screen and restores focus on failure.
      if (this.standalone && this.firstPick) return this.actions.saveCharacter(this.hero.id);
      this.failed = false;
      this.pending = true;
      const saved = await this.actions.saveCharacter(this.hero.id);
      this.pending = false;
      this.failed = !saved;
      if (saved && !this.standalone && this.$el?.isConnected) this.$emit('back');
    },
    async equip() {
      if (this.pending || !this.selected?.unlocked || this.selected.id === this.equipped) return;
      this.pending = true;
      const ok = await this.actions.switchPortrait({ mushroomId: this.hero.id, portraitId: this.selected.id });
      this.pending = false;
      this.failed = !ok;
      if (ok && this.$el?.isConnected) this.$emit('back');
    }
  },
  template: `
    <template v-if="hero">
      <slot v-if="standalone" name="preview" :hero="hero" :labels="labels"/>
      <div v-else class="squad-lead">
        <!-- Reuse the image so the browser keeps its current bitmap while the next portrait loads. -->
        <img class="forest-portrait"
          :src="selected?.path || progress.activePortraitUrl || hero.imagePath" :alt="hero.name[state.lang]" />
        <div class="squad-summary" aria-live="polite">
          <small v-if="!fitting" :class="{ 'squad-preview': !current }">{{ current ? labels.active : labels.viewing }}</small>
          <h3>{{ hero.name[state.lang] }}</h3>
          <template v-if="!fitting">
            <span>{{ labels.roles[hero.styleTag] }}</span>
            <span>{{ t.level }} {{ progress.level || 1 }}</span>
            <dl>
              <div v-for="(label, key) in labels.stats" :key="key">
                <dt>{{ label }}</dt><dd>{{ hero.baseStats[key] }}</dd>
              </div>
            </dl>
          </template>
          <template v-else>
            <p>{{ skinName(hero.id, selected, state.lang) || labels.empty }}</p>
            <small v-if="selected">{{ selected.id === equipped ? labels.equipped : labels.preview }}</small>
          </template>
        </div>
      </div>
      <template v-if="!fitting && !(standalone && state.startingFirstRun)">
        <div class="squad-row" :class="{ 'squad-seven': roster.length === 7 }" role="group" :aria-label="t.fieldSquad" @keydown="move">
          <button v-for="h in roster" :key="h.id" class="squad-face" :data-testid="'squad-' + h.id"
            :tabindex="standalone && h.id !== hero.id ? -1 : 0" :aria-pressed="hero.id === h.id" :aria-current="h.id === active?.id"
            :title="h.name[state.lang]" :aria-label="h.name[state.lang]" :disabled="pending" @click="preview = h.id; previousRowId = null; failed = false">
            <span :class="h.id"><img :srcset="faceSources(h.imagePath)" :src="h.imagePath" alt=""></span>
            <b v-if="standalone ? h.id === hero.id : h.id === active?.id" aria-hidden="true">✓</b>
          </button>
        </div>
        <slot v-if="standalone" name="details" :hero="hero" :labels="labels" :note="note" :failed="failed"
          :pending="pending" :confirm="confirm" :reserve="firstPick && hasAnimatedChoice"
          :caption="caption"/>
        <p v-else class="squad-note" :role="failed ? 'alert' : 'status'">{{ note }}</p>
        <div v-if="!standalone" class="squad-actions">
          <button :disabled="pending" data-testid="squad-skins" @click="$emit('skins', hero.id, $event.currentTarget)">{{ t.fieldSkins }}</button>
          <button class="squad-gold" data-testid="squad-confirm" :disabled="pending" @click="confirm">
            {{ caption }}
          </button>
        </div>
      </template>
      <template v-else-if="fitting">
        <div class="squad-skins">
          <button v-for="p in skins" :key="p.id" :data-testid="'skin-' + p.id"
            :aria-pressed="selected?.id === p.id" :disabled="pending || (!p.unlocked && !forSale(p))" @click="skin = p.id; failed = false">
            <img :src="p.path" :data-portrait="p.id" alt="">
            {{ p.id === equipped ? labels.equipped : p.unlocked ? labels.owned : forSale(p) ? labels.sale : labels.locked }}
            <span class="field-sr">{{ skinName(hero.id, p, state.lang) }}</span>
          </button>
        </div>
        <p v-if="failed" role="alert">{{ labels.retry }}</p>
        <p v-if="selected" class="squad-note" role="status">{{ warning ? labels.skinStatic : labels.portrait }}</p>
        <button v-if="forSale(selected)" class="squad-gold" data-testid="skin-shop"
          @click="$emit('shop', $event.currentTarget, { fighter: hero.id, skinId: selected.id })">
          {{ labels.shop(selected.price ?? selected.cost) }}
        </button>
        <button v-else class="squad-gold" data-testid="skin-equip" :disabled="pending || !selected?.unlocked || selected.id === equipped"
          @click="equip">{{ pending ? t.loading : selected?.id === equipped ? labels.equipped : labels.equip }}</button>
      </template>
    </template>
    <p v-else role="status">{{ t.fieldLoadFailed }}</p>
  `
};
