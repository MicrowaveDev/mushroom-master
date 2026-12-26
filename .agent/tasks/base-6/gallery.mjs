import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raw = join(import.meta.dirname, 'raw');
const files = readdirSync(raw, { recursive: true });
const json = name => JSON.parse(readFileSync(join(raw, name + '.json')));
const stage = n => 'regression/base-' + n + '/raw/';
const frames = files.filter(f => f.endsWith('.png') && (!f.includes('/') || f.startsWith('regression/')));
for (const file of frames) {
  const meta = json(file.slice(0, -4));
  const png = readFileSync(join(raw, file));
  if (meta.screenshot !== file.split('/').pop() || meta.brokenImages.length || meta.overflowX ||
      meta.document.scrollY || meta.rawStatusTokens.length ||
      png.readUInt32BE(16) !== meta.viewport.width || png.readUInt32BE(20) !== meta.viewport.height) throw Error(file);
}
let html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>Лесная усадьба · BASE-6</title>
<style>body{background:#152c26;color:#fff4d8;font:16px/1.5 system-ui;margin:2rem}section{display:flex;flex-wrap:wrap;gap:1rem}figure{margin:0}img,video{max-width:min(100%,720px);max-height:680px}figcaption{padding:8px 0}a{color:#ffdc94}</style>
<h1>Лесная усадьба · BASE-6</h1><p>Тестовая версия. Нажмите на кадр для просмотра в полном размере. Подпись открывает результаты проверки.</p>`;
function group(title, prefix, names) {
  html += '<h2>' + title + '</h2><section>';
  for (const id of names.split(' ')) {
    const name = prefix + id;
    if (!frames.includes(name + '.png')) throw Error(name);
    const { width, height } = json(name).viewport;
    html += `<figure><figcaption><a href="${name}.json">${id} · ${width}×${height}</a></figcaption><a href="${name}.png"><img loading="lazy" src="${name}.png" alt="${id}"></a></figure>`;
  }
  html += '</section>';
}
group('Начало и первая награда', stage(5), 'zero reward recap return preview placed continue late-menu');
group('Отказ и восстановление', stage(5), 'invite-348 english invite-620 pending-414 offline retry-ru conflict');
group('Камера, поворот и лимит на контрольной сцене', stage(1), '390-start 390-entrance 390-edge 390-turned 390-yard 390-en');
group('Повторное обустройство', '', 'reopen overlap stock restored-plot');
group('Откат и возврат', '', 'enabled disabled future restored limit');
group('Узкий экран и поворот', stage(3), '348-home 348-plot 348-turn 348-move blocked offline conflict door');
for (const width of [348,390,1440]) {
  group('Подход, перекрытия и журнал · ' + width, stage(4),
    ['approach','plot','editor','house-front','house-behind','lamp-front','lamp-behind','journal'].map(n => width+'-'+n).join(' '));
}
html += '<h2>Покой после подхода</h2><p>В плотной сцене второй фонарь только нарисован. Отсчёт событий начинается после остановки героя и снимка сцены, когда тест запускает запись событий.</p>';
for (const clip of json('playback')) {
  const name = stage(4) + clip.name;
  const { events, duration } = json(name + '-events');
  if (duration < 60000 || !events.length || events.some(e => e.active.length > 1) ||
      !files.includes(name + '.webm') || clip.rate !== 1) throw Error(name);
  html += `<h3><a href="${name}-events.json">${clip.name}</a></h3>
    <video controls preload="metadata" src="${name}.webm"></video>
    <p>${events.filter(e => e.active.length).map(e => (e.now/1000).toFixed(1)+' с '+e.active).join(' · ')}</p>`;
}
html += '<h2>Повторное редактирование, откат, лимит и бой</h2>';
const video = files.find(f => f.startsWith('acceptance/') && f.endsWith('.webm'));
if (!video) throw Error('Missing acceptance video');
html += `<video controls preload="metadata" src="${video}"></video></html>`;
writeFileSync(join(raw, 'index.html'), html);
console.log('Verified', frames.length, 'PNG files and sidecars');
