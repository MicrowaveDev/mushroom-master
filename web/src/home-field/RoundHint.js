import { shouldStartTutorial } from '@microwavedev/backpack-game-core/modules/tutorial';
import { firstRunCopy } from '../firstRunCopy.js';

export default {
  name: 'RoundHint',
  inject: ['replayView'],
  props: ['step'],
  data() {
    const { state, round } = this.replayView;
    const { player, settings, gameRunHistory } = state.bootstrap;
    const first = round?.roundNumber === 1 && state.gameRun?.mode === 'solo' &&
      !gameRunHistory?.length && shouldStartTutorial(settings?.tutorial);
    const key = 'firstRound:' + player.id + ':' + this.step;
    let visible = false;
    if (first) {
      try {
        visible = !localStorage.getItem(key);
        if (visible) localStorage.setItem(key, 'seen');
      } catch {
        // A blocked preference store must never interrupt playback.
      }
    }
    return { visible };
  },
  computed: {
    text() { return firstRunCopy(this.replayView.state.lang); }
  },
  template: `
    <aside v-if="visible" class="round-hint" :data-testid="'hint-' + step">
      <span>{{ text[step] }}</span>
      <button type="button" @click="visible = false">{{ text.skip }}</button>
    </aside>
  `
};
