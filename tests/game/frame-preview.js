// Local Playwright entry only. No game shell, session, router, API or combat.
import { createApp } from 'vue/dist/vue.esm-bundler.js';
import '../../web/src/home-field/woodland-type.css';
import '../../web/src/styles.css';
import '../../web/src/home-field/field.css';
import { messages } from '../../web/src/i18n.js';
import { RunCompleteScreen } from '../../web/src/pages/RunCompleteScreen.js';

const lang = document.documentElement.lang;
const baseline = document.body.hasAttribute('data-before');
const live = location.hash === '#live';
const outcomes = ['max_rounds', 'max_losses', 'abandoned'];
const ru = lang === 'ru';
const labels = ru
  ? ['Примерка рамки окна итогов', 'Другой итог', 'Закрыть']
  : ['Results window frame preview', 'Next result', 'Close'];

function example(index) {
  const [wins, losses] = [[9,0],[1,5],[0,0]][index];
  return {
    lang, bootstrap: { characters: [{ id:'thalla', imagePath:'/portraits/thalla/default.png' }] },
    gameRunResult: {
      endReason: outcomes[index],
      lastRound: live && index < 2 ? { battleId:'preview' } : null,
      player: { mushroomId:'thalla', wins, losses, completedRounds:wins+losses },
      rounds: index === 2 ? [] : [{ rewards:{ mycelium:12, spore:3 } }],
      achievements: index === 2 ? [] : ['first_ring_crossed','season_bronze_spore']
    }
  };
}

const screen = {
  ...RunCompleteScreen,
  methods: { ...RunCompleteScreen.methods, emitGameFeelHooks() {}, reportTelegramGameScore() {} }
};
const components = { RunCompleteScreen:screen };
if (live) Object.assign(components, await import('../../web/src/home-field/RecapFrame.js'));
else if (!baseline) Object.assign(components, await import('../../web/src/home-field/RecapFramePreview.js'));
createApp({
  components,
  data: () => ({ open:baseline, index:0, labels, baseline, live }),
  computed: {
    state() { return example(this.index); },
    copy() {
      if (baseline || live) return messages[lang];
      return { ...messages[lang], playAgain:labels[1], recapRetry:labels[1], home:labels[2] };
    }
  },
  mounted() { window.addEventListener('popstate',this.close); },
  methods: {
    historyBack() { history.back(); },
    start() {
      history.pushState({ preview:true },'');
      this.index = 0;
      this.open = true;
    },
    close() {
      this.open = false;
      this.$nextTick(() => this.$refs.launch?.focus());
    }
  },
  template: `
    <main class="game-application" :class="{ 'frame-study': !baseline }">
      <button v-if="!open" ref="launch" @click="start">{{ labels[0] }}</button>
      <component v-else :is="baseline ? 'div' : live ? 'RecapFrame' : 'RecapFramePreview'" :class="{ 'live-recap-frame': live }" :locale="state.lang">
        <RunCompleteScreen :key="index" :state="state" :t="copy" :immersive="true"
          @go-home="historyBack" @play-again="index=(index+1)%3"/>
      </component>
    </main>`
}).mount('#app');
