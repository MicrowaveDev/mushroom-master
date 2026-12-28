export const domainMark = (prefix = 'auth') => `<svg class="auth-domain" viewBox="0 0 600 100" aria-hidden="true">
  <defs>
    <linearGradient id="${prefix}-gold" x2="0" y2="1">
      <stop stop-color="#fffad5"/>
      <stop offset=".52" stop-color="#ffdf90"/>
      <stop offset="1" stop-color="#eda344"/>
    </linearGradient>
    <g id="${prefix}-sprig">
      <path d="M5 38L62 36V40Z M62 38l7 -7 7 7 -7 7Z"/>
      <path transform="translate(55 38) scale(-1 1)" d="M0 0Q15 -16 32 -9Q18 2 0 0M0 1Q18 14 26 5Q17 0 0 1"/>
    </g>
  </defs>
  <g fill="url(#${prefix}-gold)">
    <use href="#${prefix}-sprig"/>
    <use href="#${prefix}-sprig" transform="translate(600) scale(-1 1)"/>
    <text x="300" y="51" text-anchor="middle" textLength="405" lengthAdjust="spacingAndGlyphs" stroke="#291712" stroke-width="6"
      stroke-linejoin="round" paint-order="stroke">mushroombattles.com</text>
  </g>
</svg>`;
