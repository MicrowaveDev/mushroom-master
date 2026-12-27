import { HomeScreen as BaseHomeScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { getNextRunAchievementHint, getRunAchievementsByIds } from '../../../app/shared/run-achievements.js';
import { getSeasonProgressSummary } from '../../../app/shared/season-levels.js';
import { artifactFusionRecipes } from '../../../app/shared/artifact-fusions.js';
import { buildFriendInviteLink, shareTelegramText } from '../helpers/telegram-links.js';
import { arenaState } from '../home-field/ui/arena.js';
import { presentation, fallback, fieldSheet } from '../home-field/eligibility.js';
import { squadCopy } from '../home-field/squad-copy.js';
import { HomeField } from '../home-field/HomeField.js';

// A first-round run already exists even before its first completed battle.
const CoreHomeScreen = {
  extends: BaseHomeScreen,
  // Classic also receives cached bootstraps with a finite daily limit.
  computed: {
    battleLimitReached() { return false; },
    battleLimitText() { return ''; }
  },
  methods: {
    activeRunActionLabel(hero) {
      return hero?.activeRun ? this.t.resumeRun : this.t.startRun;
    }
  }
};

function normalizeProgression(progression = {}) {
  return Object.fromEntries(Object.entries(progression).map(([id, entry]) => [
    id,
    {
      ...entry,
      characterId: entry.characterId || entry.mushroomId || id,
      progressionCurrency: entry.progressionCurrency ?? entry.mycelium ?? 0,
      currentLevelProgressionCurrency: entry.currentLevelProgressionCurrency ?? entry.currentLevelMycelium ?? 0,
      nextLevelProgressionCurrency: entry.nextLevelProgressionCurrency ?? entry.nextLevelMycelium ?? null
    }
  ]));
}

export const HomeScreen = {
  name: 'HomeScreen',
  components: { CoreHomeScreen, HomeField },
  props: [
    'fieldActions', 'activityGroups', 'startFieldRun', 'resumeFieldRun', 'state', 't', 'activeMushroom', 'builderTotals',
    'renderArtifactFigure', 'getArtifact', 'getMushroom',
    'describeRun', 'formatDelta', 'formatArtifactBonus', 'portraitPosition', 'portraitPositionFor'
  ],
  emits: [
    'resume-run', 'start-run', 'abandon-run',
    'load-run-summary', 'go',
    'add-friend', 'challenge-friend',
    'accept-challenge', 'decline-challenge',
    'select-mushroom',
    'switch-portrait', 'purchase-portrait', 'switch-preset',
    'roll-asset-pack', 'burn-asset-pack', 'load-wallet-bundles', 'purchase-wallet'
  ],
  data() {
    return {
      fieldVersion: 0,
      homeAdapters: {
        getSeasonProgressSummary,
        getRunAchievementsByIds,
        getNextRunAchievementHint,
        buildFriendInviteLink,
        shareTelegramText,
        artifactFusionRecipes,
        compatibilityClasses: {
          row: 'home-mushroom-row',
          rowActive: 'home-mushroom-row--active',
          stats: 'home-mushroom-stats',
          statsOpen: 'home-mushroom-stats--open',
          statsPopover: 'home-mushroom-stats-popover',
          picker: 'home-mushroom-picker'
        }
      }
    };
  },
  computed: {
    fieldKey() {
      const bootstrap = this.normalizedState.bootstrap;
      return [bootstrap.player?.id, bootstrap.activeCharacterId, fieldSheet(bootstrap)?.key, this.fieldVersion].join(':');
    },
    policy() { return presentation(this.state); },
    mode() { return this.policy.mode; },
    normalizedState() {
      const source = this.state;
      const bootstrap = source.bootstrap || {};
      const normalizedBootstrap = {
        ...bootstrap,
        characters: bootstrap.characters || bootstrap.mushrooms || [],
        activeCharacterId: bootstrap.activeCharacterId || bootstrap.activeMushroomId || null,
        progression: normalizeProgression(bootstrap.progression),
        activeGameRuns: (bootstrap.activeGameRuns || []).map((run) => ({
          ...run,
          characterId: run.characterId || run.mushroomId
        }))
      };
      if (!this.policy?.immersive) {
        const { roles } = squadCopy[source.lang] || squadCopy.en;
        normalizedBootstrap.characters = normalizedBootstrap.characters.map(hero => ({
          ...hero, styleTag: roles[hero.styleTag] || hero.styleTag
        }));
      }
      return new Proxy(source, {
        get(target, key) {
          return key === 'bootstrap' ? normalizedBootstrap : target[key];
        },
        set(target, key, value) {
          target[key] = value;
          return true;
        }
      });
    },
    normalizedText() {
      return {
        ...this.t,
        progressionCurrency: this.t.progressionCurrency || this.t.mycelium,
        profileCurrency: this.t.profileCurrency || this.t.spore
      };
    }
  },
  watch: {
    mode: {
      immediate: true,
      handler(mode) {
        if (mode === 'forced') fallback('forced');
      }
    }
  },
  methods: {
    remountField(opener) {
      this.fieldVersion++;
      // The old dialog's focus target leaves the DOM along with the old map.
      if (opener) this.$nextTick(() => this.$refs.meadow?.$refs[opener]?.focus({ preventScroll: true }));
    },
    async performArena(intent, depart) {
      const { hero, run } = arenaState(this.normalizedState.bootstrap);
      if (!this.policy.immersive || this.state.startingRun ||
          !hero || hero.id !== intent.heroId || run?.id !== intent.run?.id) {
        throw new Error('Arena selection changed');
      }
      if (run && intent.type === 'resume-run') {
        if (await depart?.() === false) return;
        this.state.gameRun = run;
        return this.resumeFieldRun({ skipTransition: true });
      }
      if (!run && intent.type === 'start-run') {
        return this.startFieldRun('solo', {
          fieldHeroId: hero.id, skipTransition: true, throwOnError: true, beforePrep: depart
        });
      }
      throw new Error('Invalid Arena action');
    },
    async openRoster() {
      this.state.classicHome = true;
      await this.$nextTick();
      document.querySelector('.home-mushroom-row')?.focus();
    },
    resolveWalletSurface() {
      return globalThis.Telegram?.WebApp ? 'telegram_mini_app' : 'web';
    }
  },
  template: `
    <HomeField ref="meadow" :key="fieldKey" @remount="remountField" @base="state.bootstrap.homeBase = $event" v-if="policy.immersive" :t="normalizedText" :state="normalizedState"
      :get-mushroom="getMushroom" :portrait-position="portraitPosition"
      :activity-groups="activityGroups" :actions="fieldActions" :get-artifact="getArtifact"
      :resolve-wallet-surface="resolveWalletSurface" :perform-arena="performArena" @picker="openRoster" @classic="state.classicHome = true" />
    <button v-if="policy.canOpen && state.classicHome" type="button" class="secondary"
      data-testid="home-field-reopen" @click="state.classicHome = false">{{ t.homeFieldOpen }}</button>
    <CoreHomeScreen v-if="!policy.immersive"
      :state="normalizedState"
      :t="normalizedText"
      :active-character="activeMushroom"
      :builder-totals="builderTotals"
      :render-artifact-figure="renderArtifactFigure"
      :get-artifact="getArtifact"
      :get-character="getMushroom"
      :describe-run="describeRun"
      :format-delta="formatDelta"
      :format-artifact-bonus="formatArtifactBonus"
      :portrait-position="portraitPosition"
      :portrait-position-for="portraitPositionFor"
      :get-season-progress-summary="homeAdapters.getSeasonProgressSummary"
      :get-achievements-by-ids="homeAdapters.getRunAchievementsByIds"
      :get-next-achievement-hint="homeAdapters.getNextRunAchievementHint"
      :resolve-wallet-surface="resolveWalletSurface"
      :build-invite-link="homeAdapters.buildFriendInviteLink"
      :share-invite-value="homeAdapters.shareTelegramText"
      :fusion-recipes="homeAdapters.artifactFusionRecipes"
      progression-currency-icon="🍄"
      :compatibility-classes="homeAdapters.compatibilityClasses"
      @resume-run="$emit('resume-run')"
      @start-run="$emit('start-run', $event)"
      @abandon-run="$emit('abandon-run')"
      @load-run-summary="$emit('load-run-summary', $event)"
      @go="$emit('go', $event)"
      @add-friend="$emit('add-friend', $event)"
      @challenge-friend="$emit('challenge-friend', $event)"
      @accept-challenge="$emit('accept-challenge')"
      @decline-challenge="$emit('decline-challenge')"
      @select-character="$emit('select-mushroom', $event)"
      @switch-portrait="$emit('switch-portrait', $event)"
      @purchase-portrait="$emit('purchase-portrait', $event)"
      @switch-preset="$emit('switch-preset', $event)"
      @roll-asset-pack="$emit('roll-asset-pack', $event)"
      @burn-asset-pack="$emit('burn-asset-pack', $event)"
      @load-wallet-bundles="$emit('load-wallet-bundles', $event)"
      @purchase-wallet="$emit('purchase-wallet', $event)"
    />
  `
};
