import './scene-lights.css';

// Landmarks measured on 900 × 720 previews of the two 1402 × 1122 paintings.
const windows = [
  [82, 286], [108, 439], [187, 340], [258, 346], [298, 341],
  [387, 342], [425, 346], [476, 257], [549, 307], [613, 279],
  [666, 370], [714, 324], [774, 320], [780, 460], [839, 477]
];
const spores = [
  [89, 366], [156, 258], [199, 470], [254, 391], [289, 243],
  [309, 513], [332, 300], [365, 237], [394, 552], [432, 280],
  [459, 394], [490, 218], [532, 565], [573, 248], [607, 487],
  [633, 367], [682, 258], [722, 518], [770, 396], [811, 303],
  [325, 595], [369, 647], [425, 614], [473, 654], [521, 617],
  [577, 643], [613, 584], [452, 497], [289, 419], [598, 333]
];

export const SceneLights = {
  props: { camp: Boolean },
  setup: () => ({ windows, spores }),
  template: `
    <svg class="scene-lights" viewBox="0 0 900 720" preserveAspectRatio="none" focusable="false">
      <defs>
        <radialGradient id="auth-amber">
          <stop stop-color="#fff5a2"/>
          <stop offset=".26" stop-color="#ffac32" stop-opacity=".75"/>
          <stop offset="1" stop-color="#ff6a0a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="auth-aqua">
          <stop stop-color="#edffff"/>
          <stop offset=".24" stop-color="#66fffc" stop-opacity=".85"/>
          <stop offset="1" stop-color="#00baff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g v-if="camp" fill="url(#auth-amber)">
        <circle class="camp-lantern" cx="411" cy="408" r="31"/>
        <ellipse class="camp-fire" cx="453" cy="426" rx="43" ry="36"/>
        <g v-for="i in 11" :key="i" class="camp-ember"
          :style="{ animationDelay: -i * .71 + 's', animationDuration: 2 + i % 4 * .42 + 's',
            '--wind': (i * 13 % 35 - 17) + 'px', '--rise': -(66 + i * 19 % 92) + 'px' }">
          <circle :cx="439 + i * 7 % 28" cy="431" r="5"/>
          <ellipse :cx="439 + i * 7 % 28" cy="431" rx="1" ry="1.85" fill="#ffda66"/>
        </g>
      </g>
      <g v-else>
        <circle class="valley-gate" cx="472" cy="290" r="24" fill="url(#auth-aqua)"/>
        <circle v-for="([x,y], i) in windows" :key="i" class="valley-light"
          :cx="x" :cy="y" :r="y > 360 ? 12 : 7" fill="url(#auth-amber)"
          :style="{ animationDelay: -i * 1.37 + 's', animationDuration: 2 + i % 5 * .43 + 's' }"/>
      </g>
      <g v-for="([x,y], i) in spores" :key="i" class="scene-spore"
        :style="{ animationDelay: -i * 3.17 + 's', animationDuration: (camp ? 8 : 13) + i % 6 + 's',
          '--wind': (i % 2 ? 24 : -32) + 'px' }">
        <circle :cx="x" :cy="y" :r="5 + i % 5" :fill="camp ? 'url(#auth-amber)' : 'url(#auth-aqua)'"/>
        <circle :cx="x" :cy="y" :r="1 + i % 3 * .4" fill="#ffffdf"/>
      </g>
    </svg>
  `
};
