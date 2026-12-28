import { BackpackSaleAction } from '@microwavedev/backpack-game-core/vue/components';

export const RunHud = {
  name: 'RunHud',
  components: { BackpackSaleAction },
  props: ['state', 't', 'interaction', 'desktop'],
  computed: {
    player() {
      return this.state.gameRun?.player || {};
    },
    lives() {
      return this.player.livesRemaining ?? this.player.lives ?? 0;
    },
    winsLabel() {
      const n = this.player.wins ?? 0;
      if (this.desktop) return (this.state.lang === 'ru' ? 'Побед' : this.t.wins) + ' ' + n;
      if (this.state.lang === 'en') return n + (n === 1 ? ' win' : ' wins');
      const form = new Intl.PluralRules('ru').select(n);
      return n + ' ' + ({ one: 'победа', few: 'победы' }[form] || 'побед');
    },
    coinUnit() {
      const n = this.player.coins || 0;
      if (this.state.lang === 'en') return n === 1 ? 'coin' : 'coins';
      const form = new Intl.PluralRules('ru').select(n);
      return { one: 'монета', few: 'монеты' }[form] || 'монет';
    },
  },
  template: `
    <div class="run-hud-wrap" data-tutorial-anchor="run-progress">
      <BackpackSaleAction v-if="interaction" :interaction="interaction" :labels="t.backpackInteraction" />
      <div class="run-hud">
        <span class="run-progress-group">
          <strong class="run-round-heading">{{ t.round }}&nbsp;{{ state.gameRun.currentRound }}</strong>
          <span class="run-hud-item run-hud-progress">{{ winsLabel }}</span>
        </span>
        <span class="run-hud-item run-hud-coins" data-tutorial-anchor="run-coins">{{ player.coins ?? 0 }} <span class="coin-unit">{{ coinUnit }}</span></span>
        <span class="run-hud-item" data-tutorial-anchor="run-lives">
          <span :class="{ 'life-label': lives <= 5 }">{{ state.lang === 'ru' ? 'Жизней' : t.lives }} {{ lives }}</span>
          <span v-if="lives <= 5" aria-hidden="true" class="life-hearts">
            <svg v-for="i in 5" :key="i" viewBox="0 0 20 20" :class="{ empty: i > lives }">
              <path d="M10 17.5 2.8 10C-2 4.5 5.3 -1 10 5 14.7 -1 22 4.5 17.2 10Z"/>
            </svg>
          </span>
        </span>
      </div>
    </div>
  `
};
