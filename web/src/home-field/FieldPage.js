import { ActivityFeed, WalletPanel } from '@microwavedev/backpack-game-core/vue/components';
import { CharactersScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { createMushroomGameApiClient } from '../api.js';
import { FriendsScreen } from '../pages/FriendsScreen.js';
import { LeaderboardScreen } from '../pages/LeaderboardScreen.js';
import { RecipesScreen } from '../pages/RecipesScreen.js';
import { SettingsScreen } from '../pages/SettingsScreen.js';
import { WikiScreen } from '../pages/WikiScreen.js';
import { WikiDetailScreen } from '../pages/WikiDetailScreen.js';

export const FieldPage = {
  name: 'FieldPage',
  components: { ActivityFeed, WalletPanel, CharactersScreen, FriendsScreen, LeaderboardScreen,
    RecipesScreen, SettingsScreen, WikiScreen, WikiDetailScreen },
  props: ['page', 'state', 't', 'actions', 'activityGroups', 'stats', 'spores',
    'resolveWalletSurface', 'getArtifact', 'portraitPosition'],
  emits: ['article', 'artifact', 'back'],
  data() {
    return { loading: false, failed: false, selectedWiki: null };
  },
  computed: {
    list() {
      return { wiki: 'wikiHome', friends: 'friends', leaderboard: 'leaderboard' }[this.page.name];
    }
  },
  mounted() {
    if (this.page.name === 'article') this.load();
    else if (this.list) this.failed = !!this.state.homeListErrors?.[this.list];
  },
  methods: {
    async load() {
      this.loading = true;
      this.failed = false;
      try {
        if (this.page.entry) {
          const [section, slug] = this.page.entry;
          this.selectedWiki = await createMushroomGameApiClient(this.state.sessionKey).getRoute('wikiEntry', { section, slug });
        } else {
          await this.actions.loadHomeList(this.list);
          this.failed = this.state.homeListErrors[this.list];
        }
      } catch {
        this.failed = true;
      } finally {
        this.loading = false;
      }
    },
    article(entry) {
      this.$emit('article', entry, document.activeElement);
    },
    artifact(id) {
      if (id !== this.page.entry) this.$emit('artifact', id, document.activeElement);
    },
    select(id) {
      if (id !== this.state.bootstrap.activeCharacterId) this.actions.saveCharacter(id);
      this.$emit('back');
    }
  },
  template: `
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <template v-else-if="failed">
      <p role="alert">{{ t.fieldLoadFailed }}</p>
      <button @click="load">{{ t.fieldReload }}</button>
    </template>
    <CharactersScreen v-else-if="page.name === 'squad'" native-buttons :characters="state.bootstrap.characters"
      :locale="state.lang" :portrait-position="portraitPosition" @select-character="select" />
    <template v-else-if="page.name === 'wallet'">
      <div class="field-values">
        <div>{{ t.progressionCurrency }} <b>{{ stats.progressionCurrency || 0 }}</b></div>
        <div>{{ t.profileCurrency }} <b>{{ spores }}</b></div>
      </div>
      <WalletPanel :state="state" :t="t" :resolve-wallet-surface="resolveWalletSurface" :retry-label="t.fieldReload"
        @load-wallet-bundles="actions.loadBundles" @purchase-wallet="actions.purchase" />
    </template>
    <FriendsScreen v-else-if="page.name === 'friends'" :state="state" :t="t"
      @add-friend="actions.addFriend" @challenge-friend="actions.challengeFriend"
      @accept-challenge="actions.acceptChallenge" @decline-challenge="actions.declineChallenge" />
    <template v-else-if="page.name === 'leaderboard'">
      <LeaderboardScreen v-if="state.leaderboard.length" :state="state" :t="t" />
      <p v-else>{{ t.fieldNoRanks }}</p>
    </template>
    <ActivityFeed v-else-if="page.name === 'notifications'" :activity-groups="activityGroups" :t="t" />
    <WikiScreen v-else-if="page.name === 'wiki'" :state="state" :t="t" @open-wiki="article" />
    <WikiDetailScreen v-else-if="selectedWiki" embedded :state="{ selectedWiki, lang: state.lang }"
      :t="t" @open-wiki="article" />
    <RecipesScreen v-else-if="page.name === 'recipes' || page.name === 'artifact'"
      :open-artifact="artifact" :initial-artifact-id="page.entry" :state="state" :t="t" :get-artifact="getArtifact" />
    <SettingsScreen v-else-if="page.name === 'settings'" :state="state" :t="t" @save-settings="actions.saveSettings" />
    <p v-if="state.error" role="alert">{{ state.error }}</p>
  `
};
