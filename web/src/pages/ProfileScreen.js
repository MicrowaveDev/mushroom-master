import { ProfileScreen as CoreProfileScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { getAllRunAchievements } from '../../../app/shared/run-achievements.js';
import { getSeasonProgressSummary } from '../../../app/shared/season-levels.js';

export const ProfileScreen = {
  name: 'ProfileScreen',
  components: { CoreProfileScreen },
  props: ['state', 't', 'getMushroom', 'portraitPosition', 'target'],
  emits: ['home'],
  computed: {
    ownProfile() {
      // Only the signed-in player's profile is available in Mushroom.
      const player = this.state.bootstrap?.player;
      return !this.target || [player?.friendCode, player?.username, player?.id]
        .some(value => value != null && String(value) === this.target);
    },
    seasonSummary() {
      const season = this.state.bootstrap?.season || {};
      return getSeasonProgressSummary(
        season.totalPoints || 0,
        this.state.lang || 'en',
        0,
        season.peakPoints || season.totalPoints || 0
      );
    },
    achievementCatalog() {
      return getAllRunAchievements(this.state.lang || 'en');
    }
  },
  methods: {
    getCharacter(characterId) {
      return this.getMushroom?.(characterId);
    },
    normalizeProgressionEntry(entry, fallbackId) {
      return {
        ...entry,
        characterId: entry?.mushroomId || entry?.characterId || fallbackId,
        levelProgressValue: entry?.currentLevelMycelium || 0,
        nextLevelProgressValue: entry?.nextLevelMycelium,
        progressionValue: entry?.mycelium || 0
      };
    }
  },
  template: `
    <section v-if="!ownProfile" class="route-loading-screen" data-testid="profile-unavailable">
      <div class="panel route-loading-card profile-unavailable">
        <h2 role="status">{{ t.profileUnavailable }}</h2>
        <button class="primary" data-testid="profile-home" @click="$emit('home')">{{ t.home }}</button>
      </div>
    </section>
    <CoreProfileScreen v-else
      :state="state"
      :t="t"
      :get-character="getCharacter"
      :portrait-position="portraitPosition"
      :season-summary="seasonSummary"
      :achievement-catalog="achievementCatalog"
      :normalize-progression-entry="normalizeProgressionEntry"
    >
      <template v-if="$slots.content" #content="model"><slot name="content" v-bind="model" /></template>
    </CoreProfileScreen>
  `
};
