import { FieldSquad } from './FieldSquad.js';

export const FirstPick = {
  components: { FieldSquad },
  props: ['state', 't', 'actions'],
  emits: ['back'],
  mounted() {
    if (this.state.bootstrap.activeMushroomId) {
      this.telegram = window.Telegram?.WebApp?.BackButton;
      this.telegram?.onClick(this.back);
      this.telegram?.show();
    }
    this.$el.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  },
  beforeUnmount() {
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    back() {
      if (this.state.bootstrap.activeMushroomId) this.$emit('back');
    },
    // Approved south-facing idle, packed before the field sheet's 64px resize.
    pose(id) { return new URL(`./pick/${id}.png`, import.meta.url).href; }
  },
  template: `
    <section class="entry entry-pick field-panel" data-page="squad" @keydown.esc.prevent="back">
      <h2>{{ t.entryPick }}</h2>
      <field-squad :standalone="true" :page="{ name: 'squad', entry: state.retryFighter }" @back="back" :state="state" :t="t" :actions="actions">
        <template #preview="{ hero, labels }">
          <div class="pick-stage">
            <img :key="hero.id" :src="pose(hero.id)" :alt="hero.name[state.lang]">
          </div>
          <div class="pick-details" aria-live="polite" aria-atomic="true">
            <h3>{{ hero.name[state.lang] }} <span>· {{ labels.roles[hero.styleTag] }}</span></h3>
            <dl>
              <div v-for="(label, key) in labels.stats" :key="key">
                <dt>{{ label }}</dt><dd>{{ hero.baseStats[key] }}</dd>
              </div>
            </dl>
            <div class="pick-skills">
              <p v-for="skill in [hero.passive, hero.active]" :key="skill.name[state.lang]">
                <strong>{{ skill.name[state.lang] }}.</strong> {{ skill.description[state.lang] }}
              </p>
            </div>
          </div>
        </template>
      </field-squad>
    </section>
  `
};
