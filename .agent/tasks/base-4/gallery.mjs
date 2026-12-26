import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, 'raw');
const json = name => JSON.parse(readFileSync(join(root, name + '.json')));
function shot(name, caption) {
  const { brokenImages, document, overflowX, rawStatusTokens } = json(name);
  if (brokenImages.length || overflowX || document.scrollY || rawStatusTokens.length) throw Error(name);
  return `<figure><figcaption>${caption} · <a href="${name}.json">QA</a></figcaption><a href="${name}.png"><img loading="lazy" src="${name}.png" alt="${caption}"></a></figure>`;
}
let html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>BASE-4 · Лесная усадьба</title>
<style>body{background:#14231d;color:#fff4d8;font:17px/1.5 system-ui;margin:2rem}section{display:flex;flex-wrap:wrap;gap:1rem}figure{margin:0 0 1rem}figcaption{padding:8px 0}img,video{max-width:min(100%,1440px);vertical-align:top}a{color:#fdd679}</style>
<h1>Лесная усадьба · BASE-4</h1><p>Локальная примерка. Откройте кадр для просмотра в полном размере. После подхода в каждой записи есть 60 секунд покоя. В плотной сцене второй фонарь только нарисован.</p>`;
for (const width of [348,390,1440]) {
  html += `<h2>${width}px${width === 348 ? ' · текст 125%' : ''}</h2><section>`;
  html += shot('../../base-0/raw/' + width + '-estate-plot', 'Эскиз');
  html += shot('../../art-p/raw/' + width + '-pair', 'Примерка ART-P');
  for (const [id,label] of Object.entries({plot:'В игре',approach:'Подход',editor:'Установка',journal:'Журнал',
    'house-behind':'За домом','house-front':'Перед домом','lamp-behind':'За фонарём','lamp-front':'Перед фонарём'})) {
    html += shot(width + '-' + id, label);
  }
  const editor = 'regression/base-3/raw/' + width + '-';
  if (existsSync(join(root,editor + 'move.png'))) html += shot(editor+'home','Старт') + shot(editor+'plot','Выбор') + shot(editor+'move','Перенос');
  html += '</section>';
  if (width === 348) continue;
  for (const density of ['sparse','dense']) {
    const id = width + '-' + density;
    const { duration, events } = json(id + '-events');
    if (!existsSync(join(root,id + '.webm')) || duration < 60000 || events.some(e => e.active.length > 1)) throw Error(id);
    html += `<h3>${density === 'sparse' ? 'Один фонарь' : 'Полный двор'}</h3>
      <video controls preload="metadata" src="${id}.webm"></video>
      <p><a href="${id}-events.json">События с начала покоя</a> · ${events.filter(e => e.active.length).map(e => (e.now/1000).toFixed(1)+' с '+e.active).join(' · ')}</p>`;
  }
}
html += '<section>' + shot('firefly','Светлячок') + (existsSync(join(root,'fly.png')) ? shot('fly','Снятая мушка') : '') + '</section>';
writeFileSync(join(root, 'index.html'), html + '</html>');
