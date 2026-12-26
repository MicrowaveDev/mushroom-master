import { RunHud as CoreRunHud, BackpackSaleAction } from '@microwavedev/backpack-game-core/vue/components';

export const RunHud = {
  name: 'RunHud',
  components: { CoreRunHud, BackpackSaleAction },
  props: ['workshop', 'state', 't', 'interaction'],
  computed: {
    player() {
      return this.state.gameRun?.player || {};
    },
    lives() {
      return this.player.livesRemaining ?? this.player.lives ?? 0;
    },
    balance() {
      const n = this.runCurrency.amount;
      if (this.state.lang === 'en') return n + (n === 1 ? ' coin' : ' coins');
      const form = new Intl.PluralRules('ru').select(n);
      return n + ' ' + ({ one: 'монета', few: 'монеты' }[form] || 'монет');
    },
    labels() {
      return {
        wins: this.t?.wins,
        lives: this.t?.lives
      };
    },
    runCurrency() {
      return {
        amount: this.player.coins || 0,
        icon: this.workshop ? this.t.coins : '\uD83E\uDE99'
      };
    }
  },
  template: `
    <div v-if="workshop" class="run-hud-wrap" data-tutorial-anchor="run-progress">
      <BackpackSaleAction v-if="interaction" :interaction="interaction" :labels="t.backpackInteraction" />
      <div class="run-hud">
        <span class="run-hud-item run-hud-coins" data-tutorial-anchor="run-coins">{{ balance }}</span>
        <span class="run-hud-item run-hud-progress">{{ state.lang === 'ru' ? 'Побед' : t.wins }} {{ player.wins ?? 0 }}</span>
        <span class="run-hud-item" data-tutorial-anchor="run-lives">
          <span :class="{ 'life-label': lives > 0 && lives <= 5 }">{{ state.lang === 'ru' ? 'Жизней' : t.lives }} {{ lives }}</span>
          <span v-if="lives > 0 && lives <= 5" aria-hidden="true" class="life-hearts">{{ '♥'.repeat(lives) }}</span>
        </span>
      </div>
    </div>
    <CoreRunHud v-else
      :player="player"
      :labels="labels"
      :run-currency="runCurrency"
      currency-class="run-hud-item run-hud-coins"
    >
      <template #currency-action><BackpackSaleAction v-if="interaction" :interaction="interaction" :labels="t.backpackInteraction" /></template>
    </CoreRunHud>
  `
};
