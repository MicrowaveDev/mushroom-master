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
    // A live reaction renders the arena before a round result exists.
    const live = this.step === 'battle' && !!state.currentBattle?.liveReaction;
    const number = live ? state.gameRun?.currentRound : round?.roundNumber;
    const first = number === 1 && state.gameRun?.mode === 'solo' &&
      !gameRunHistory?.length && shouldStartTutorial(settings?.tutorial);
    const key = 'firstRound:' + player.id + ':' + this.step;
    const visible = first && !authStorage.getItem(key);
    if (visible) authStorage.setItem(key, 'seen');
    return { visible, live };
  },
  computed: {
    text() { return firstRunCopy(this.replayView.state.lang); }
  },
  template: `
    <aside v-if="visible" class="round-hint" :data-testid="'hint-' + step">
      <span>{{ live ? text.reaction : text[step] }}</span>
      <button type="button" @click="visible = false">{{ text.dismiss }}</button>
    </aside>
  `
};
