import { arenaState } from '../home-field/ui/arena.js';
import { fieldMode, fieldSheet } from '../home-field/eligibility.js';
import { HomeField } from '../home-field/HomeField.js';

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
  components: { HomeField },
  props: [
    'fieldActions', 'activityGroups', 'startFieldRun', 'resumeFieldRun', 'state', 't', 'getArtifact', 'getMushroom', 'portraitPosition'
  ],
  data: () => ({ fieldVersion: 0, heldKey: null }),
  // A change of fighter remounts Phaser but does not end this Home visit.
  provide() { return { rootsSession: { awakeFor: null, greeted: null } }; },
  computed: {
    fieldKey() {
      const bootstrap = this.normalizedState.bootstrap;
      return [bootstrap.player?.id, bootstrap.activeCharacterId, fieldMode(bootstrap), bootstrap.homeField?.roots === true, fieldSheet(bootstrap)?.key, this.fieldVersion].join(':');
    },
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
  methods: {
    // Keep the paused meadow and dialog stack alive while changing fighters
    // on the road. Rebuild the scene for the new sheet only on return.
    holdField(hold) {
      if (hold) this.heldKey ??= this.fieldKey;
      else {
        const changed = this.heldKey !== this.fieldKey;
        this.heldKey = null;
        if (changed) this.$nextTick(() => this.$refs.meadow?.$refs.action?.focus({ preventScroll: true }));
      }
    },
    remountField(opener) {
      this.fieldVersion++;
      // The old dialog's focus target leaves the DOM along with the old map.
      if (opener) this.$nextTick(() => this.$refs.meadow?.$refs[opener]?.focus({ preventScroll: true }));
    },
    async performArena(intent, depart) {
      const { hero, run } = arenaState(this.normalizedState.bootstrap);
      if (this.state.startingRun ||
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
    resolveWalletSurface() {
      return globalThis.Telegram?.WebApp ? 'telegram_mini_app' : 'web';
    }
  },
  template: `
    <HomeField ref="meadow" :key="heldKey ?? fieldKey" @hold="holdField" @remount="remountField" @base="state.bootstrap.homeBase = $event" :t="normalizedText" :state="normalizedState"
      :get-mushroom="getMushroom" :portrait-position="portraitPosition"
      :activity-groups="activityGroups" :actions="fieldActions" :get-artifact="getArtifact"
      :resolve-wallet-surface="resolveWalletSurface" :perform-arena="performArena" />
  `
};
