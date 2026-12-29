import { HeroPreview } from './HeroPreview.js';
import { FieldSquad } from './FieldSquad.js';

// Approved south-facing idle, packed before the field sheet's 64px resize.
export function pose(id) { return new URL(`./pick/${id}.png`, import.meta.url).href; }

export const FirstPick = {
  components: { FieldSquad, HeroPreview },
  props: ['state', 't', 'actions'],
  emits: ['back'],
  computed: {
    savedHero() {
      const id = this.state.firstRunFailure?.heroId;
      return id && this.state.bootstrap.mushrooms.find(hero => hero.id === id);
    }
  },
  watch: {
    'state.startingFirstRun': {
      flush: 'post',
      handler(starting) {
        if (starting) this.telegram?.hide();
        else this.focusChoice();
      }
    }
  },
  mounted() {
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.focusChoice();
  },
  beforeUnmount() {
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    pose,
    focusChoice() {
      if (this.state.bootstrap?.activeMushroomId) this.telegram?.show();
      this.$el.querySelector('[aria-pressed=true], [data-testid=first-run-retry]')?.focus({ preventScroll: true });
    },
    back() {
      if (this.state.startingFirstRun) return;
      if (this.$refs.details?.open) this.$refs.details.close();
      else if (this.state.bootstrap?.activeMushroomId) this.$emit('back');
    },
    openDetails() {
      this.$refs.details.showModal();
      this.telegram?.show();
    },
    closed() {
      if (!this.state.bootstrap?.activeMushroomId) this.telegram?.hide();
      // Native focus restoration and another Tab can precede the close event.
      if (document.activeElement === document.body || this.$refs.details?.contains(document.activeElement)) {
        this.$refs.info?.focus({ preventScroll: true });
      }
    }
  },
  template: `
    <section v-if="savedHero" class="entry panel pick-recovery" @keydown.esc.prevent="back">
      <h2>{{ savedHero.name[state.lang] }}</h2>
      <img :src="pose(savedHero.id)" alt="">
      <p role="alert">{{ state.firstRunFailure.check ? t.entryUnconfirmed : t.entryStartFailed }}</p>
      <button class="primary" data-testid="first-run-retry" @click="actions.saveCharacter(savedHero.id)">
        {{ state.firstRunFailure.check ? t.fieldCheckRun : t.entryRetryStart }}
      </button>
      <button class="secondary" @click="back">{{ t.fieldMeadow }}</button>
    </section>
    <section v-else class="entry entry-layout entry-pick field-panel" data-page="squad"
      :data-testid="state.startingFirstRun ? 'first-run-starting' : null" @keydown.esc.prevent="back">
      <h2>{{ state.startingFirstRun ? t.startingRun : t.entryPick }}</h2>
      <field-squad :standalone="true" :page="{ name: 'squad', entry: state.retryFighter }" @back="back" :state="state" :t="t" :actions="actions">
        <template #preview="{ hero }">
          <div class="pick-stage">
            <hero-preview :confirmed="state.startingFirstRun" :src="pose(hero.id)" :hero="hero" :lang="state.lang" />
          </div>
          <div v-if="state.startingFirstRun" class="pick-summary pick-start" role="status">
            <h3>{{ hero.name[state.lang] }}</h3>
            <span class="field-sr">{{ t.startingRun }}</span>
          </div>
        </template>
        <template #details="{ hero, labels, pending, caption, confirm, failed, note, reserve }">
          <div class="pick-summary" aria-live="polite" aria-atomic="true">
            <h3>{{ hero.name[state.lang] }}</h3>
            <p>{{ t.entrySummary[hero.id] }}</p>
          </div>
          <div class="squad-actions">
            <button class="pick-info" ref="info" aria-haspopup="dialog" :disabled="pending" @click="openDetails">
              {{ t.entryDetails }} <span aria-hidden="true">›</span>
            </button>
            <p v-if="reserve || note" class="squad-note" :role="failed ? 'alert' : 'status'">{{ note }}</p>
            <button class="squad-gold" data-testid="squad-confirm" :disabled="pending" @click="confirm">{{ caption }}</button>
          </div>
          <dialog class="pick-details" ref="details" aria-labelledby="pick-name" @close="closed">
            <button class="pick-close" autofocus :aria-label="t.close" @click="back">×</button>
            <h3 id="pick-name">{{ hero.name[state.lang] }}<template v-if="labels.roles[hero.styleTag]"> · {{ labels.roles[hero.styleTag] }}</template></h3>
            <dl>
              <div v-for="(label, key) in labels.stats" :key="key">
                <dt>{{ label }}</dt><dd>{{ hero.baseStats[key] }}</dd>
              </div>
            </dl>
            <div class="pick-skills">
              <p v-for="(skill, index) in [hero.passive, hero.active]" :key="index">
                <small>{{ t.entrySkills[index] }}</small>
                <strong>{{ skill.name[state.lang] }}</strong>{{ skill.description[state.lang] }}
              </p>
            </div>
            <p v-if="note" class="pick-warning">{{ note }}</p>
            <button class="squad-gold" :disabled="pending" @click="back(); confirm()">{{ caption }}</button>
          </dialog>
        </template>
      </field-squad>
    </section>
  `
};
