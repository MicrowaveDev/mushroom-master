// Rendered by Vite and the Google callback before the client bundle is available.
import { domainMark } from './auth-brand.js';

const threads = [
  'M0 -62 L24 -57 43 -43 55 -24 33 -19 12 -18 0 -19',
  'M0 -62 L18 -44 12 -18 11 1 16 18 0 23',
  'M18 -44 L33 -19 M0 -62 L12 -18',
  'M16 18 L43 26 69 18 99 26 122 20',
  'M43 26 L56 41 76 45',
  'M0 23 L20 35 27 58',
  'M20 35 L13 48'
];
const half = threads.map(d => `<path d="${d}"/>`).join('');
const spores = Array.from({ length: 28 }, (_, i) =>
  `<circle cx="${(17 + i * 37) % 101}" cy="${(3 + i * i * 17) % 103}" r="${i % 3 ? .17 : .32}"/>`
).join('');

export function entrySplash({ nonce = '', callback = false } = {}) {
  const attr = nonce ? ` nonce="${nonce}"` : '';
  return `<style${attr}>
html:has(#entry-splash){background:#091d24}
#entry-splash{position:fixed;inset:0;z-index:2147483647;overflow:hidden;text-align:center;
  background:radial-gradient(ellipse at 50% 49%,#104847,#04292f 47%,#02121c 94%);
  color:#fff4d5;font:800 clamp(18px,min(3.3dvh,6.6vw),34px)/1.2 'Woodland Alegreya',Georgia,serif}
#entry-splash .brand{position:absolute;left:50%;top:18%;transform:translateX(-50%);width:min(87vw,52dvh,540px)}
#entry-splash img{display:block;width:100%;height:auto}
#entry-splash .auth-domain{position:absolute;top:94%;left:0;width:100%;font-size:40px;letter-spacing:1.25px;filter:drop-shadow(0 2px 2px #00131c)}
#entry-splash .sky{position:absolute;inset:0;width:100%;height:100%;fill:#ffde89;opacity:.65}
#entry-splash .roots{position:absolute;left:50%;top:59%;width:min(78vw,38dvh,400px);transform:translate(-50%,-50%);filter:drop-shadow(0 0 4px #ffae36) drop-shadow(0 0 9px #ffba5080)}
#entry-splash .rays{stroke:#ffd377;stroke-width:.85;fill:none;marker-mid:url(#seed);marker-end:url(#seed)}
#entry-splash .light{stroke:#fffacd;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:3 160;fill:none}
#entry-splash .message{position:absolute;left:3%;right:3%;top:78%}
#entry-splash a{display:inline-block;margin-top:12px;padding:12px 20px;border-radius:16px;background:#ffdb87;color:#47260e;font-size:18px}
#entry-splash:has(a) .message{top:51%;font-size:clamp(16px,3dvh,24px)}
#entry-splash:has(a) .roots{display:none}
@media(prefers-reduced-motion:no-preference){
  #entry-splash .light{animation:root-light 3.8s linear infinite}
  #entry-splash .sky{animation:spore-rise 8s ease-in-out infinite alternate}
  #entry-splash .sky circle:nth-child(3n){animation:spore-glow 2.4s ease-in-out infinite alternate}
}
@keyframes root-light{to{stroke-dashoffset:-163}}
@keyframes spore-rise{to{transform:translateY(-7%)}}
@keyframes spore-glow{to{opacity:.13}}
</style>
<div id="entry-splash" role="status">
<svg class="sky" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${spores}</svg>
<div class="brand"><img width="1200" height="400" alt="">${domainMark('boot')}</div>
<svg class="roots" viewBox="-136 -80 272 160" aria-hidden="true">
  <defs>
    <marker id="seed" markerUnits="userSpaceOnUse" markerWidth="6" markerHeight="6" refX="3" refY="3">
      <circle cx="3" cy="3" r="1.85" fill="#ffeb9d"/>
    </marker>
    <path id="spark" fill="#fff5c3" d="M0 -9 1.4 -1.5 7 0 1.4 1.5 0 9 -1.4 1.5 -7 0 -1.4 -1.5Z"/>
    <g id="strand">${half}</g>
    <g id="network"><use href="#strand"/><use href="#strand" transform="scale(-1 1)"/></g>
  </defs>
  <use href="#network" class="rays"/><use href="#network" class="light"/>
  <use href="#spark" y="-62"/><use href="#spark" y="-37"/><use href="#spark" y="23"/>
  <use href="#spark" x="-122" y="20"/><use href="#spark" x="122" y="20"/>
</svg>
<div class="message"></div>
<script${attr}>
{
  const splash = document.getElementById('entry-splash');
  let en = false;
  try { en = localStorage.getItem('mushroomPreferredLang') === 'en'; } catch {}
  splash.lang = en ? 'en' : 'ru';
  splash.querySelector('img').src = en ? '/brand/logo-en.webp' : '/brand/logo-ru.webp';
  splash.querySelector('.message').textContent = ${callback
    ? "en ? 'Returning to the game…' : 'Возвращаемся в игру…'"
    : "en ? 'Loading the game…' : 'Загружаем игру…'"};
}
</script>
<noscript>Для игры нужен JavaScript / Please enable JavaScript.</noscript>
</div>`;
}
