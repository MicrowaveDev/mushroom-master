import { fieldSheet } from './eligibility.js';
import './arena-road.css';

export const ArenaRoad = {
  props: ['heroId', 'bootstrap'],
  computed: {
    sprite() {
      const sheet = fieldSheet(this.bootstrap || { activeCharacterId: this.heroId, characters: [{ id: this.heroId }] });
      if (!sheet) return '';
      return sheet.pilot ? '/home-field/characters/thalla/spritesheet.png' : sheet.url + '?v=' + sheet.hash;
    }
  },
  template: `
    <div class="arena-road" data-testid="arena-road" aria-hidden="true">
      <div v-if="sprite" :key="sprite" class="road-hero">
        <img :src="sprite" alt="" @error="$event.target.hidden = true">
      </div>
    </div>
  `
};
