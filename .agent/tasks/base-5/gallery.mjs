import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raw = join(import.meta.dirname, 'raw');
const frames = [
  'zero', 'reward', 'continue', 'late-menu', 'recap', 'return', 'preview', 'placed', 'shared',
  'invite-348', 'english', 'invite-375', 'invite-620', 'invite-1280', 'invite-1440',
  'pending', 'pending-414', 'retry-ru', 'offline', 'retry', 'conflict'
];
const shots = frames.map(name => {
  const data = JSON.parse(readFileSync(join(raw, name + '.json')));
  if (data.brokenImages.length || data.overflowX || data.document.scrollY || data.rawStatusTokens.length) throw Error(name);
  if (!readFileSync(join(raw, name + '.png')).length) throw Error(name);
  const { width, height } = data.viewport;
  return `<figure><figcaption><a href="${name}.json">${name} · ${width}×${height}</a></figcaption><a href="${name}.png"><img alt="${name}" src="${name}.png"></a></figure>`;
});
const videos = readdirSync(join(raw, 'recordings'), { recursive: true }).filter(file => file.endsWith('.webm'));
if (!videos.length) throw Error('Missing local recordings');
writeFileSync(join(raw, 'index.html'), `<!doctype html><meta charset="utf-8"><title>BASE-5 · Первый фонарь</title>
<style>body{background:#10241f;color:#fff4ce;font:16px system-ui;margin:2rem}a{color:inherit}main{display:flex;flex-wrap:wrap;gap:20px}figure{margin:0}img,video{max-width:min(100%,720px);max-height:700px}figcaption{margin-bottom:6px}</style>
<h1>Первый фонарь · BASE-5</h1><p>Локальный прогон Chromium. Кадр открывается в полном размере, подпись ведёт к проверке страницы.</p>
<main>${shots.join('')}</main><h2>Записи</h2><main>${videos.map(file => `<figure><figcaption>${file.split('/')[0]}</figcaption><video controls preload="metadata" src="recordings/${file}"></video></figure>`).join('')}</main>`);
console.log('Verified', shots.length, 'frames and', videos.length, 'recordings');
