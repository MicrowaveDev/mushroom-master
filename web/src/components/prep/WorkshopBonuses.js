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
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#392321"
              stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round">
              <g v-if="item.id === 'damage'">
                <path fill="#ceeefa" d="M8 16 6 12 16 2 22 1 21 7 11 17Z"/>
                <path fill="#689cca" stroke="none" d="m21 2-1 5-10 9-2-2Z"/>
                <path fill="#ae4830" d="m2 19 5-6 4 4-6 5-3-1Z"/>
                <path fill="#ffbf49" d="m3 11 2-2 10 10-2 2-3-4-3-2Z"/>
                <circle cx="3.3" cy="20.7" r="2.1" fill="#ffdb75"/>
              </g>
              <g v-if="item.id === 'armor'">
                <path fill="#f3b44c" d="M2 5 12 1 22 5Q22 18 12 23 2 18 2 5Z"/>
                <path fill="#4689b2" d="M5 7 12 4 19 7Q19 15 12 19 5 15 5 7Z"/>
                <path fill="#83d6f1" stroke="none" d="M6 7.5 12 5v13Q6 14 6 7.5Z"/>
                <path fill="#ffe185" d="m12 7 3.4 4-3.4 4-3.4-4Z"/>
              </g>
              <g v-if="item.id === 'speed'">
                <path fill="#ed9347" d="M7 3h10v10c4-1 6 1 6 5l-8 3H5L7 12Z"/>
                <path fill="#ad4829" stroke="none" d="m7 16 7-5-1 5 9-1-2 3-13 2Z"/>
                <path fill="#ffda72" d="M6 1.8h12v4H6Z"/>
                <path fill="#ffcf70" d="M5 19h9l9-2v3l-8 2H5Z"/>
                <path fill="#aff7fa" d="M12 14Q10 7 1 6q0 4 4 6l-4-1q2 6 9 5Z"/>
                <path stroke="#37869b" fill="none" d="m5 10 5 4"/>
              </g>
              <g v-if="item.id === 'stunChance'">
                <path fill="#ffac23" d="M11 1h10l-7 8h7L5 23l4-10H2Z"/>
                <path fill="#fff486" stroke="none" d="M11.5 2H18l-8 9h6L7 20l3.5-8H4Z"/>
              </g>
            </svg>
            <b>{{ item.text.replace('-', '−') }}</b>
          </button>
          <span v-if="active === item.id" role="tooltip">{{ item.label }}</span>
        </span>
      </template>
    </artifact-stat-summary>
  `
};
