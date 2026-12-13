import { LeaderboardScreen as CoreLeaderboardScreen } from '@microwavedev/backpack-game-core/vue/pages';

export const LeaderboardScreen = {
  name: 'MushroomLeaderboardScreen',
  components: { CoreLeaderboardScreen },
  props: ['state', 't', 'currentPlayerId'],
  template: `
    <core-leaderboard-screen :current-player-id="currentPlayerId"
      :entries="state.leaderboard"
      :title="t.leaderboard"
    />
  `
};
