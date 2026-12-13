import { FieldCommunity } from './FieldCommunity.js';
import { FieldWallet } from './FieldWallet.js';
import { FieldSquad } from './FieldSquad.js';

const frames = [
  { src: new URL('./woodland/frames/C.png', import.meta.url).href, ru: 'Грибная кромка', en: 'Mushroom Edge' },
  { src: new URL('./woodland/frames/A.png', import.meta.url).href, ru: 'Мицелий', en: 'Mycelium' },
  { src: new URL('./woodland/frames/B.png', import.meta.url).href, ru: 'Листья и янтарь', en: 'Amber Leaves' }
];

export const FieldPage = {
  name: 'FieldPage',
  data: () => ({ frames }),
  components: { FieldWallet, FieldSquad, FieldCommunity },
  props: ['page', 'state', 't', 'actions', 'activityGroups', 'stats', 'spores',
    'resolveWalletSurface', 'getArtifact'],
  emits: ['back', 'skins', 'checkout'],
  template: `
    <FieldSquad v-if="page.name === 'squad' || page.name === 'skins'" :page="page"
      :state="state" :actions="actions" :t="t" @back="$emit('back')"
      @skins="(id, origin) => $emit('skins', id, origin)" />
    <FieldWallet v-else-if="['wallet','checkout'].includes(page.name)" :page="page" :state="state" :t="t"
      :stats="stats" :spores="spores" :surface="resolveWalletSurface()" :actions="actions"
      @checkout="(origin, entry) => $emit('checkout', origin, entry)" />
    <div v-else-if="page.name === 'shop'" class="field-frames">
      <h3>{{ state.lang === 'ru' ? 'Рамки для итогов забега' : 'Run summary frames' }}</h3>
      <p>{{ state.lang === 'ru' ? 'Предпросмотр · Выбор рамки скоро появится' : 'Preview · Frame selection coming soon' }}</p>
      <figure v-for="frame in frames" :key="frame.src">
        <img :src="frame.src" alt="">
        <figcaption>{{ frame[state.lang] }}</figcaption>
      </figure>
    </div>
    <FieldCommunity v-else-if="['friends','leaderboard','notifications','settings'].includes(page.name)"
      :page="page" :state="state" :t="t" :actions="actions" :activity-groups="activityGroups" />
    <p v-if="state.error && !['shop','skins','wallet','checkout'].includes(page.name)" role="alert">{{ state.error }}</p>
  `
};
