import { FieldCommunity } from './FieldCommunity.js';
import { FieldWallet } from './FieldWallet.js';
import { FieldSquad } from './FieldSquad.js';

export const FieldPage = {
  name: 'FieldPage',
  components: { FieldWallet, FieldSquad, FieldCommunity },
  props: ['page', 'state', 't', 'actions', 'activityGroups', 'stats', 'spores',
    'resolveWalletSurface', 'getArtifact'],
  emits: ['player-card', 'back', 'skins', 'checkout', 'shop', 'preview', 'topup'],
  template: `
    <FieldSquad v-if="page.name === 'squad' || page.name === 'skins'" :page="page"
      :state="state" :actions="actions" :t="t" @back="$emit('back')"
      @shop="(origin, entry) => $emit('shop', origin, entry)"
      @skins="(id, origin) => $emit('skins', id, origin)" />
    <FieldWallet v-else-if="['wallet','checkout','shop','preview'].includes(page.name)" :page="page" :state="state" :t="t"
      :stats="stats" :spores="spores" :surface="resolveWalletSurface()" :actions="actions"
      :key="page.name" @topup="$emit('topup')" @shop="origin => $emit('shop', origin)" @preview="(origin, entry) => $emit('preview',origin,entry)"
      @checkout="(origin, entry) => $emit('checkout', origin, entry)" />
    <FieldCommunity v-else-if="['friends','leaderboard','notifications','settings'].includes(page.name)"
      @player-card="(origin, entry) => $emit('player-card', origin, entry)"
      :page="page" :state="state" :t="t" :actions="actions" :activity-groups="activityGroups" />
    <p v-if="state.error && !['shop','preview','skins','wallet','checkout'].includes(page.name)" role="alert">{{ state.error }}</p>
  `
};
