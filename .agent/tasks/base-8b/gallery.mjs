import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('./raw/', import.meta.url));
const scenes = [
  ['walk', 'start', 'У ворот'], ['art', 'plot', 'Домик и фонарь'], ['art', 'editor', 'Редактор'],
  ['walk', 'east', 'Правая граница'], ['walk', 'corner', 'Юго-восток'], ['walk', 'garden', 'Нижний сад'],
  ['walk', 'south', 'Поворот к центру'], ['walk', 'return', 'Возвращение'], ['walk', 'gate', 'Путешествие']
];
const sizes = [390, 348, 1440];
function shot(path, title) {
  const meta = JSON.parse(readFileSync(join(dir, path + '.json')));
  if (meta.overflowX || meta.brokenImages?.length || !existsSync(join(dir, path + '.png'))) throw Error(path);
  return `<figure><a href="${path}.png"><img loading="lazy" src="${path}.png" alt="${title}"></a><figcaption>${title}</figcaption></figure>`;
}
const sections = sizes.map(w => {
  const clip = existsSync(join(dir,'journey')) && readdirSync(join(dir,'journey')).find(d => d.includes('at-' + w));
  const link = clip && existsSync(join(dir,'journey',clip,'video.webm')) ? ` · <a href="journey/${clip}/video.webm">Запись прогулки</a>` : '';
  return `<section id="w${w}"><h2>${w} px${link}</h2><div class="grid ${w===1440?'wide':''}">${scenes.map(([sub,id,title])=>shot(sub+'/'+w+'-'+id,title)).join('')}</div></section>`;
});
writeFileSync(join(dir,'index.html'), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Лесная опушка · Mushroom Battles</title>
<style>body{background:#0b241e;color:#ffe7ab;font:16px/1.5 system-ui;max-width:1160px;margin:auto;padding:20px}a{color:#bcdfbe}nav a{margin-right:20px}img{width:100%;border-radius:14px;display:block}figure{margin:0}figcaption{padding:8px 0}.grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(100%,295px),1fr))}.wide{grid-template-columns:1fr}h1,h2{font-family:Georgia,serif}section{margin-top:42px}</style>
<h1>Лесная опушка</h1><p>Локальная примерка в Phaser · 72 клетки · 2 × 2 для дома</p><nav>${sizes.map(w=>`<a href="#w${w}">${w} px</a>`).join('')}<a href="#world">Вся карта</a></nav>
${sections.join('')}<section id="world">${shot('walk/world','Обзор мира со скрытым интерфейсом')}</section></html>`);
