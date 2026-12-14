import { skinName } from './skin-name.js';
import { replayPortraitConfig } from '../replay-portrait-config.js';
import { fieldMode } from './eligibility.js';
import { squadCopy } from './squad-copy.js';
if (import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test' || import.meta.env?.MODE === 'closed-pilot') {
  import('./field-squad.css');
}

export const FieldSquad = {
  name: 'FieldSquad',
  props: ['firstPick', 'state', 'page', 'actions', 't'],
  emits: ['back', 'skins'],
  data() {
    return { preview: this.page.entry || this.state.bootstrap.activeCharacterId, skin: null, pending: false, failed: false };
  },
  computed: {
    labels() { return squadCopy[this.state.lang]; },
    roster() { return this.state.bootstrap.characters || this.state.bootstrap.mushrooms || []; },
    hero() { return this.roster.find(h => h.id === this.preview) || this.roster[0]; },
    active() { return this.roster.find(h => h.id === this.state.bootstrap.activeCharacterId); },
    current() { return this.hero.id === this.state.bootstrap.activeCharacterId; },
    progress() { return this.state.bootstrap.progression[this.hero.id] || {}; },
    skins() { return this.progress.portraits || []; },
    fitting() { return this.page.name === 'skins'; },
    equipped() { return this.progress.activePortrait || 'default'; },
    selected() { return this.skins.find(p => p.id === (this.skin ?? this.equipped)); },
    note() {
      if (this.firstPick) return this.warning ? this.t.entryClassic : this.t.entryHint;
      if (this.current) return this.labels.hint;
      if (this.active) return this.labels.switchHint(this.active.name[this.state.lang], this.warning);
      return this.warning ? this.labels.warning : this.labels.hint;
    },
    warning() {
      return !this.current && fieldMode({ ...this.state.bootstrap, activeCharacterId: this.hero.id }) !== 'field';
    }
  },
  methods: {
    replayPortraitConfig,
    skinName,
    confirm() {
      if (!this.current) this.actions.saveCharacter(this.hero.id);
      if (!this.firstPick) this.$emit('back');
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
      <div class="squad-lead">
        <img class="forest-portrait" :key="hero.id + (selected?.path || '')"
          :src="selected?.path || progress.activePortraitUrl || hero.imagePath" :alt="hero.name[state.lang]">
        <div class="squad-summary" aria-live="polite">
          <small v-if="!fitting" :class="{ 'squad-preview': !current }">{{ current ? labels.active : labels.preview }}</small>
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
      <template v-if="!fitting">
        <div class="squad-row" role="group" :aria-label="t.fieldSquad">
          <button v-for="h in roster" :key="h.id" class="squad-face" :data-testid="'squad-' + h.id"
            :aria-pressed="hero.id === h.id" :aria-current="h.id === state.bootstrap.activeCharacterId"
            :title="h.name[state.lang]" :aria-label="h.name[state.lang]" @click="preview = h.id">
            <span :class="h.id"><img :src="h.imagePath" alt=""></span>
            <b v-if="h.id === state.bootstrap.activeCharacterId" aria-hidden="true">✓</b>
          </button>
        </div>
        <p class="squad-note" role="status">{{ note }}</p>
        <div class="squad-actions">
          <button v-if="firstPick" @click="$emit('back')">{{ t.fieldBack }}</button>
          <button v-else data-testid="squad-skins" @click="$emit('skins', hero.id, $event.currentTarget)">{{ t.fieldSkins }}</button>
          <button class="squad-gold" data-testid="squad-confirm" @click="confirm">{{ firstPick ? t.entryStart : current ? labels.done : labels.choose }}</button>
        </div>
      </template>
      <template v-else>
        <div class="squad-skins">
          <button v-for="p in skins" :key="p.id" :data-testid="'skin-' + p.id"
            :aria-pressed="selected?.id === p.id" :disabled="!p.unlocked || pending" @click="skin = p.id; failed = false">
            <img :src="p.path" :style="{ objectPosition: replayPortraitConfig(hero.id, p.id).imagePosition }" alt="">
            {{ p.id === equipped ? labels.equipped : p.unlocked ? labels.owned : labels.locked }}
            <span class="field-sr">{{ skinName(hero.id, p, state.lang) }}</span>
          </button>
        </div>
        <p v-if="failed" role="alert">{{ labels.retry }}</p>
        <button class="squad-gold" data-testid="skin-equip" :disabled="pending || !selected?.unlocked || selected.id === equipped"
          @click="equip">{{ pending ? t.loading : labels.equip }}</button>
      </template>
    </template>
    <p v-else role="status">{{ t.fieldLoadFailed }}</p>
  `
};
