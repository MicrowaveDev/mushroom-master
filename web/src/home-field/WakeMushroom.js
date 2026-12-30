import { useId } from 'vue';
import { WakeGuide } from './ClearingSigns.js';

const copy = {
  ru: { action: 'Разбуди гриб', result: 'Гриб проснулся!' },
  en: { action: 'Wake the mushroom', result: 'The mushroom is awake!' }
};

export const WakeMushroom = {
  name: 'WakeMushroom',
  components: { WakeGuide },
  props: {
    clearing: Boolean,
    sleep: Boolean,
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    lang: { type: String, default: 'ru' },
    awake: Boolean,
    pending: Boolean,
    hint: Boolean,
    below: Boolean,
    reduced: Boolean
  },
  emits: ['wake'],
  setup() {
    const id = useId();
    return { id, paint: name => 'url(#' + id + '-' + name + ')' };
  },
  data: () => ({ blooming: false }),
  watch: {
    // A menu or a camera pass can mount an already open cap.
    awake(now, before) {
      this.blooming = this.clearing && now && !before && !this.reduced;
    },
    reduced(on) { if (on) this.blooming = false; },
    clearing(on) { if (!on) this.blooming = false; }
  },
  computed: {
    text() { return copy[this.lang] || copy.ru; }
  },
  template: `
    <div class="wake-mushroom" :lang="lang" :class="{ awake, reduced, clearing }"
      :style="{ '--wake-x': x + 'px', '--wake-y': y + 'px' }">
      <button type="button" data-testid="wake-mushroom"
        :aria-label="awake ? text.result : text.action"
        :aria-disabled="pending || awake" :aria-busy="pending"
        @pointerdown.stop @keydown.enter="$event.repeat && $event.preventDefault()"
        @click.stop="!pending && !awake && $emit('wake')">
        <svg aria-hidden="true" focusable="false" viewBox="0 0 64 64">
          <defs>
            <radialGradient :id="id + '-cap'" cx=".34" cy=".2" r=".79">
              <stop stop-color="#ffce88"/>
              <stop offset=".34" stop-color="#e58053"/>
              <stop offset=".72" stop-color="#ab4350"/>
              <stop offset="1" stop-color="#502942"/>
            </radialGradient>
            <radialGradient :id="id + '-light'">
              <stop stop-color="#fffdd5"/>
              <stop offset=".56" stop-color="#ffda71"/>
              <stop offset="1" stop-color="#db743a"/>
            </radialGradient>
            <linearGradient :id="id + '-stem'" x2=".28" y2="1">
              <stop stop-color="#ffac46"/>
              <stop offset=".38" stop-color="#fff2b0"/>
              <stop offset=".72" stop-color="#daa268"/>
              <stop offset="1" stop-color="#734552"/>
            </linearGradient>
            <radialGradient :id="id + '-wave'">
              <stop offset=".47" stop-color="#fffab4" stop-opacity="0"/>
              <stop offset=".82" stop-color="#fff19c" stop-opacity=".55"/>
              <stop offset=".9" stop-color="#fffedb"/>
              <stop offset="1" stop-color="#f8ffae" stop-opacity="0"/>
            </radialGradient>
            <g :id="id + '-bell'">
              <path fill="#31705c" stroke="#284131" d="M0 0Q-3-7 3-13Q0-8 2-4Q5-9 10-8Q8-2 0 0M0 0Q-8-1-9-6Q-3-6 0 0"/>
              <path fill="#c6ec7a" d="M1-1L9-8L5-3ZM-1-1L-8-5L-4-2Z"/>
              <path fill="#8fead9" stroke="#325953" d="M2-8Q-4-10-3-17L1-15L4-20L6-15L10-16Q9-9 2-8Z"/>
              <path fill="#fffdd5" d="M2-11L-2-16L2-14L4-19L5-14L9-15L5-11Z"/>
            </g>
          </defs>
          <ellipse v-if="blooming" class="wake-wave" cx="64" cy="55" rx="67" ry="25" :fill="paint('wave')"/>
          <path fill="#253025" opacity=".65" d="M10 55Q17 49 37 50T58 56Q48 62 25 60T10 55"/>
          <path :fill="paint('stem')" stroke="#502f39" stroke-width="1.5"
            d="M24 28Q33 41 23 50L19 55Q23 58 30 55Q34 61 46 55C35 49 39 40 36 27Z"/>
          <path fill="#69384d" opacity=".55" d="M34 34Q38 50 42 54Q34 52 34 34M32 44Q31 54 24 54Z"/>
          <path fill="#fff3ba" d="M31 38Q33 49 25 52Q30 46 31 38"/>
          <g class="wake-crown">
            <g transform="rotate(-7 32 30)">
              <path :fill="paint('light')" stroke="#6d3741" stroke-width="1.5"
                d="M4 28C3 40 24 40 31 35C39 41 61 39 60 28Q35 9 4 28"/>
              <path fill="#a24b39" opacity=".7"
                d="M30 31Q15 31 8 28Q14 33 30 31M27 32Q16 34 11 33Q17 36 27 32M28 32Q22 36 17 37Q24 37 28 32M31 32L25 37L29 36ZM33 31Q46 35 56 29Q44 32 33 31M34 32Q46 38 53 34Q44 35 34 32M33 32Q40 38 45 37Q39 35 33 32M32 32L36 37L39 37Z"/>
              <path :fill="paint('cap')" stroke="#57263a" stroke-width="1.6"
                d="M4 30C1 25 10 21 14 16C25 1 43 7 49 16C52 21 62 24 60 30C50 28 46 33 37 30Q29 28 22 31Q14 34 4 30Z"/>
              <path fill="#ffb766" d="M4 29Q9 30 15 26Q14 30 24 28Q33 25 39 29Q48 31 51 27Q56 28 60 30C50 28 46 33 37 30Q29 28 22 31Q14 34 4 30"/>
              <path fill="#fff5c3" d="M17 16Q24 7 35 10Q25 10 17 16M14 23Q15 18 21 19Q24 23 14 23M26 15Q30 11 34 14Q33 17 26 15M39 18Q44 16 46 21Q39 22 39 18"/>
              <path fill="#ffce86" d="M27 24l4-3 3 2-4 2ZM49 24l2-2 3 3Z"/>
            </g>
          </g>
          <path fill="#32432d" d="M28 58Q19 58 11 48L19 52L16 43L24 54L28 50ZM38 58L45 47L44 53L54 47L50 54Z"/>
          <path fill="#c1cd64" d="M14 50L22 54L23 56ZM18 47L24 54L23 55ZM42 56L51 49L47 54Z"/>
          <g v-if="clearing && awake" class="wake-flowers">
            <path fill="#314627" opacity=".58" d="M7 59Q18 54 41 57Q59 49 83 55Q79 61 61 60Q47 67 34 61Q13 64 7 59"/>
            <use :href="'#' + id + '-bell'" transform="translate(17 60) rotate(-32) scale(.8)"/>
            <use :href="'#' + id + '-bell'" transform="translate(44 62) rotate(-15) scale(.66)"/>
            <use :href="'#' + id + '-bell'" transform="translate(59 59) rotate(7) scale(1.13)"/>
            <use :href="'#' + id + '-bell'" transform="translate(72 56) rotate(23) scale(.71)"/>
          </g>
          <g v-if="blooming" class="wake-spores" fill="#ffffdd" @animationend.self="blooming = false">
            <circle cx="14" cy="24" r="2" style="--dx:-9px; --dy:-50px"/>
            <circle cx="27" cy="17" r="3" style="--dx:5px; --dy:-73px"/>
            <circle cx="42" cy="22" r="1.7" style="--dx:22px; --dy:-64px"/>
            <circle cx="51" cy="27" r="2.6" style="--dx:37px; --dy:-44px"/>
            <circle cx="54" cy="31" r="1.6" style="--dx:57px; --dy:-32px"/>
            <circle cx="47" cy="38" r="2.2" style="--dx:47px; --dy:-15px"/>
            <circle cx="35" cy="29" r="1.5" style="--dx:16px; --dy:-41px"/>
          </g>
        </svg>
        <span class="wake-sparks" aria-hidden="true"></span>
        <WakeGuide v-if="clearing && (hint || sleep) && !pending && !awake"
          :sleep="sleep" :lang="lang" :action="text.action" :reduced="reduced" />
        <span v-else-if="hint && !pending && !awake" class="wake-hint" :class="{ below: y < 82 || below }"
          aria-hidden="true">{{ text.action }}</span>
      </button>
      <span class="wake-result" role="status" aria-live="polite" aria-atomic="true">{{ awake ? text.result : '' }}</span>
    </div>
  `
};
