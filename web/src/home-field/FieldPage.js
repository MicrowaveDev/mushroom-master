import { FieldCommunity } from './FieldCommunity.js';
import { WalletPanel } from '@microwavedev/backpack-game-core/vue/components';
import { FieldSquad } from './FieldSquad.js';

export const FieldPage = {
  name: 'FieldPage',
  components: { WalletPanel, FieldSquad, FieldCommunity },
  props: ['page', 'state', 't', 'actions', 'activityGroups', 'stats', 'spores',
    'resolveWalletSurface', 'getArtifact'],
  emits: ['back', 'skins'],
  template: `
    <FieldSquad v-if="page.name === 'squad' || page.name === 'skins'" :page="page"
      :state="state" :actions="actions" :t="t" @back="$emit('back')"
      @skins="(id, origin) => $emit('skins', id, origin)" />
    <template v-else-if="page.name === 'wallet'">
      <div class="field-values">
        <div>{{ t.progressionCurrency }} <b>{{ stats.progressionCurrency || 0 }}</b></div>
        <div>{{ t.profileCurrency }} <b>{{ spores }}</b></div>
      </div>
      <WalletPanel :state="state" :t="t" :resolve-wallet-surface="resolveWalletSurface" :retry-label="t.fieldReload"
        @load-wallet-bundles="actions.loadBundles" @purchase-wallet="actions.purchase" />
    </template>
    <FieldCommunity v-else-if="['friends','leaderboard','notifications','settings'].includes(page.name)"
      :page="page" :state="state" :t="t" :actions="actions" :activity-groups="activityGroups" />
    <p v-if="state.error && page.name !== 'skins'" role="alert">{{ state.error }}</p>
  `
};
