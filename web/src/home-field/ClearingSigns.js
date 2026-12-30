import { useId } from 'vue';

// Build only the fixed SVG geometry here. Vue supplies localized text and
// instance-specific paint references, including when both gates are visible.
function gradient(name, ...colors) {
  return `<linearGradient :id="id + '-${name}'" x2="0" y2="1">
    ${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="#${color}"/>`).join('')}
  </linearGradient>`;
}
const metal = gradient('metal', 'fff6ad', 'e7a54a', '976026');
const nail = x => `<g transform="translate(${x} 0)">
  <circle cy="1" r="2.9" fill="#35190f"/><circle r="2.2" :fill="paint('metal')"/>
  <circle cx="-.5" cy="-.9" r=".75" fill="#fff3ba"/>
</g>`;
function loops(distance, y, h) {
  return [-distance, distance].map(x => `<g transform="translate(${x} ${y})">
    <path d="M0 0v${h}" stroke="#27170e" stroke-width="5"/>
    <path d="M0 0v${h}" stroke="#bf8547" stroke-width="2.4"/>
    <path d="M-2 2l4 -2 M-2 5l4 -2 M-2 ${h-2}l4 -2" stroke="#ffe89b"/>
  </g>`).join('');
}
function plank(w, size, key, dark = false) {
  const l = w / 2, h = size / 2 + 6;
  const shape = `M${-l+3} ${-h} Q-12 ${-h+1.6} ${l-2} ${-h} L${l} ${-h+4} L${l-2} -2 L${l} 0 ${l-1} ${h-1} Q15 ${h+1} ${-l+1} ${h} L${-l} 3 l6 -2 -5 -1 -1 ${-h+4}Z`;
  const grain = Array.from({ length: 10 }, (_, i) => {
    const x = -l + 3 + i * 29 % (w - 14), y = (i / 10 - .5) * (2 * h - 7);
    return `<path d="M${x} ${y}q8 ${i%3-1.6} ${Math.min(26,l-x-3)} -.4" stroke="${i%2?'#ffcd71':'#2b1008'}"/>`;
  }).join('');
  return `<g stroke-linejoin="round">
    <path d="${shape}" transform="translate(0 3)" fill="#502810" stroke="#23150e" stroke-width="3"/>
    <path d="${shape}" :fill="paint('${dark ? 'walnut' : 'oak'}')" stroke="#2f180f" stroke-width="2"/>
    <path d="M${-l+2} ${-h+2} Q-2 ${-h+3} ${l-3} ${-h+1.5} l1 3" stroke="#ffc96b" stroke-width="1.6" opacity=".8" fill="none"/>
    <path d="M${-l+2} ${h-2} Q-2 ${h-1} ${l-2} ${h-3}" stroke="#401d0f" stroke-width="2" fill="none"/>
    <g fill="none" opacity=".43" stroke-width=".9">${grain}</g>
    ${nail(-l+6)}${nail(l-6)}
  </g>
  <text fill="${dark ? '#ffce78' : '#fff1c0'}" y="${size*.33}" font-size="${size}" stroke="#3b180e"
    stroke-width="2.4" paint-order="stroke" textLength="${w-24}" lengthAdjust="spacingAndGlyphs">{{ t.${key} }}</text>`;
}

function setup() {
  const id = useId();
  return { id, paint: name => 'url(#' + id + '-' + name + ')' };
}

export const GateSign = {
  props: ['gate', 't'],
  setup,
  template: `
    <svg class="gate-sign" aria-hidden="true" focusable="false" :style="gate.sign" :viewBox="gate.id === 'arena' ? '-45 -3 90 54' : '-76 -24 152 84'"
      font-family="Georgia,serif" font-weight="bold" text-anchor="middle" stroke-linecap="round">
      <defs>
        ${metal}
        ${gradient('oak','bb7d40','884821','713316','884423')}
        ${gradient('walnut','7a4324','492316','633415')}
      </defs>
      <g v-if="gate.id === 'arena'" transform="rotate(-3)">
        ${loops(16, 0, 22)}
        <g transform="translate(0 27)">${plank(82, 19, 'fieldArena')}</g>
      </g>
      <g v-else transform="rotate(-5)">
        ${loops(29, 10, 19)}
        ${plank(143, 16, 'homeJourneyExit')}
        <g transform="translate(0 36) rotate(2)">${plank(76, 14, 'fieldSoon', true)}</g>
      </g>
    </svg>`
};

export const WakeGuide = {
  props: ['sleep', 'action', 'lang', 'reduced'],
  setup,
  template: `
    <svg class="wake-guide" :class="{ 'wake-zzz': sleep, 'wake-lesson': !sleep && !reduced }" aria-hidden="true" focusable="false"
      :viewBox="sleep ? '-8 -44 44 44' : lang === 'en' ? '-90 -44 180 44' : '-64 -44 128 44'"
      text-anchor="middle" stroke-linecap="round" stroke-linejoin="round">
      <defs>${metal}${gradient('cream','ffffea','fff2cb','ffdf92')}</defs>
      <g v-if="sleep" class="wake-sleep" font-family="Georgia,serif" font-weight="bold">
        <text v-for="i in [0,1,2]" :key="i" :transform="'translate(' + i*12 + ' ' + (-1-i*11) + ') rotate(' + (i%2?9:-9) + ')'"
          fill="#fff0bb" :font-size="14+i*4" stroke="#3b180e" stroke-width="2.4" paint-order="stroke"
          :textLength="9+3*i" lengthAdjust="spacingAndGlyphs">{{ i === 2 ? 'Z' : 'z' }}</text>
      </g>
      <template v-else>
        <g class="wake-title">
          <rect :x="lang === 'en' ? -90 : -64" y="-43" :width="lang === 'en' ? 180 : 128" height="28" fill="transparent"/>
          <text font-family="Woodland Alegreya" font-weight="800" font-size="17" y="-22"
            fill="#fff6c4" stroke="#27311b" stroke-width="4" paint-order="stroke">{{ action }}</text>
          <path v-for="s in [-1,1]" :key="s" :transform="'translate(' + s*(lang === 'en'?83:57) + ' ' + (s<0?-29:-25) + ') scale(' + (s < 0 ? .8 : .65) + ')'"
            d="M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7" fill="#fffbc1" stroke="#e9912a"/>
        </g>
        <g class="wake-arrow">
          <path d="M-9 -12L0 -1 9 -12 0 -9Z" :fill="paint('metal')" stroke="#422b12" stroke-width="2"/>
          <path d="M-6 -10L0 -8 6 -10" stroke="#fff9bd" fill="none"/>
        </g>
        <g v-if="!reduced" class="wake-hand">
          <g transform="translate(-12 -7) rotate(23)">
            <circle r="11" stroke="#fff5a2" stroke-width="1.5" fill="#fff3a243"/>
            <path d="M-5 -26L8 -26L9 -21Q15 -15 12 -7Q10 -3 8 -6Q6 -2 4 -5Q2 -1 0 -5L0 2Q-3 6 -5 2L-5 -10L-9 -8Q-15 -9 -11 -14L-5 -21Z" stroke="#432515" stroke-width="2" :fill="paint('cream')"/>
            <path d="M0 -5V-10M4 -5V-10M8 -6V-10" stroke="#986236" stroke-width="1.6"/>
            <rect x="-8" y="-29" width="19" height="8" rx="3" :fill="paint('metal')" stroke="#49260d" stroke-width="2"/>
          </g>
        </g>
      </template>
    </svg>`
};
