import { authStorage } from '../composables/authStorage.js';
import { shouldStartTutorial } from '@microwavedev/backpack-game-core/modules/tutorial';
import { firstRunCopy } from '../firstRunCopy.js';

export default {
  name: 'RoundHint',
  inject: ['replayView'],
  props: ['step'],
  data() {
    const { state, round } = this.replayView;
    const { player, settings, gameRunHistory } = state.bootstrap;
    const number = round?.roundNumber;
    const first = number === 1 && state.gameRun?.mode === 'solo' &&
      !gameRunHistory?.length && shouldStartTutorial(settings?.tutorial);
    const key = 'firstRound:' + player.id + ':' + this.step;
    const visible = first && !authStorage.getItem(key);
    if (visible) authStorage.setItem(key, 'seen');
    return { visible };
  },
  computed: {
    text() { return firstRunCopy(this.replayView.state.lang); }
  },
  template: `
    <aside v-if="visible" class="round-hint" :data-testid="'hint-' + step">
      <span>{{ text[step] }}</span>
      <button type="button" @click="visible = false">{{ text.dismiss }}</button>
    </aside>
  `
};
