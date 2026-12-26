import { SettingsScreen as CoreSettingsScreen } from '@microwavedev/backpack-game-core/vue/pages';
import {
  normalizeTutorialPreferences,
  scheduleTutorialReplay
} from '@microwavedev/backpack-game-core/modules/tutorial';

export const SettingsScreen = {
  name: 'MushroomSettingsScreen',
  components: { CoreSettingsScreen },
  props: ['state', 't', 'saving', 'draft'],
  emits: ['save-settings'],
  computed: {
    settings() { return this.draft || this.state.bootstrap.settings; },
    labels() {
      return {
        title: this.t.settings,
        language: this.t.language,
        reducedMotion: this.t.reducedMotion,
        battleSpeed: this.t.battleSpeed,
        tutorialReplay: this.t.tutorialReplay,
        tutorialReplayHint: this.t.tutorialReplayHint,
        mobileActionsMode: this.t.mobileActionsMode,
        mobileActionsAuto: this.t.mobileActionsAuto,
        mobileActionsAlways: this.t.mobileActionsAlways,
        mobileActionsSide: this.t.mobileActionsSide,
        mobileActionsMenu: this.t.mobileActionsMenu,
        save: this.t.save
      };
    }
  },
  methods: {
    updateLocale(value) {
      this.state.lang = value;
    },
    updateReducedMotion(value) {
      this.settings.reducedMotion = value;
    },
    updateBattleSpeed(value) {
      this.settings.battleSpeed = value;
    },
    updateMobileActionsMode(value) {
      this.state.mobileHomeActionsMode = value;
    },
    updateTutorialReplay(value) {
      const current = normalizeTutorialPreferences(this.settings.tutorial);
      this.settings.tutorial = value
        ? scheduleTutorialReplay(current)
        : { ...current, replayPending: false };
    }
  },
  template: `
    <core-settings-screen :saving="saving"
      :settings="settings"
      :locale="state.lang"
      :mobile-actions-mode="state.mobileHomeActionsMode"
      :tutorial-replay-pending="Boolean(settings.tutorial?.replayPending)"
      :labels="labels"
      @update:locale="updateLocale"
      @update:reduced-motion="updateReducedMotion"
      @update:battle-speed="updateBattleSpeed"
      @update:mobile-actions-mode="updateMobileActionsMode"
      @update:tutorial-replay-pending="updateTutorialReplay"
      @save="$emit('save-settings')"
    />
  `
};
