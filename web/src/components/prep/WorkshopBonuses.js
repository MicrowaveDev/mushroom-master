import { ArtifactStatSummary } from '../ArtifactStatSummary.js';

export const WorkshopBonuses = {
  name: 'WorkshopBonuses',
  components: { ArtifactStatSummary },
  props: ['totals', 'lang', 'ariaLabel'],
  data: () => ({ active: null }),
  mounted() {
    document.addEventListener('pointerdown', this.outside, true);
    document.addEventListener('focusin', this.outside, true);
    window.addEventListener('keydown', this.escape, true);
  },
  beforeUnmount() {
    document.removeEventListener('pointerdown', this.outside, true);
    document.removeEventListener('focusin', this.outside, true);
    window.removeEventListener('keydown', this.escape, true);
  },
  methods: {
    outside(event) {
      if (!this.$el.contains(event.target)) this.active = null;
    },
    escape(event) {
      if (event.key !== 'Escape' || !this.active) return;
      // Leave the tutorial and any pending placement intact.
      event.preventDefault();
      event.stopPropagation();
      this.active = null;
    }
  },
  template: `
    <artifact-stat-summary :totals="totals" :lang="lang" :include-zeroes="false"
      data-backpack-context-action role="group" :aria-label="ariaLabel" root-class="workshop-bonuses">
      <template #items="{ items }">
        <span v-for="item in items" :key="item.id" class="workshop-bonus">
          <button type="button" :aria-label="item.label + ' ' + item.text"
            :aria-expanded="active === item.id" :class="{ negative: item.value < 0 }"
            @focus="active = $event.target.matches(':focus-visible') ? item.id : null"
            @blur="active = null"
            @click.stop="active = active === item.id ? null : item.id">
            <span aria-hidden="true" class="stat-icon" :data-stat="item.id"></span>
            <b>{{ item.text.replace('-', '−') }}</b>
          </button>
          <span v-if="active === item.id" role="tooltip">{{ item.label }}</span>
        </span>
      </template>
    </artifact-stat-summary>
  `
};
