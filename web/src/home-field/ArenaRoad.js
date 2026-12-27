import { fieldSheet } from './eligibility.js';

// This pose is larger than a walk cell. Use the same reviewed north idle
// at its original resolution, loading only the selected hero on this screen.
const poses = import.meta.env?.ROAD_POSES || {};

export const ArenaRoad = {
  props: ['bootstrap'],
  computed: {
    sheet() { return fieldSheet(this.bootstrap); },
    pose() { return this.sheet && poses[this.sheet.id]; }
  },
  methods: {
    async depart() {
      if (document.hidden || document.documentElement.classList.contains('reduced-motion') ||
          matchMedia('(prefers-reduced-motion: reduce)').matches || !this.$el.animate) return;
      const fade = this.$el.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.05)' }],
        { duration: 230, easing: 'ease-in', fill: 'forwards' });
      const finish = () => fade.finish();
      document.addEventListener('visibilitychange', finish);
      try { await fade.finished; }
      catch { /* Leaving Home cancels the effect. The caller verifies the screen. */ }
      finally { document.removeEventListener('visibilitychange', finish); }
    }
  },
  template: `
    <div class="arena-road" data-testid="arena-road" aria-hidden="true">
      <div v-if="pose || sheet?.pilot" :key="sheet.id" class="road-hero">
        <img v-if="pose" :src="pose" alt="" @error="$event.target.hidden = true">
        <img v-else class="pilot-cell" src="/home-field/characters/thalla/spritesheet.png" alt="" @error="$event.target.hidden = true">
      </div>
    </div>
  `
};
