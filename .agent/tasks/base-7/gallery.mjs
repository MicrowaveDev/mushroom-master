import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const raw = join(import.meta.dirname, 'raw');
const files = readdirSync(raw);
let count = 0;
let html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>Поляна · BASE-7</title>
<style>body{background:#102f26;color:#fff4d8;font:16px/1.5 system-ui;margin:2rem}section{display:flex;flex-wrap:wrap;gap:1rem}figure{margin:0}img,video{max-width:min(100%,720px);max-height:620px}figcaption{padding:8px 0}a{color:#ffdc94}</style>
<h1>Скамья-вешенка · BASE-7</h1><p>Имитация покупки за тестовые споры. Кадр открывается в полном размере, подпись ведёт к проверке.</p>`;
function group(title, prefix, steps) {
  html += '<h2>' + title + '</h2><section>';
  for (const step of steps) {
    const name = prefix + step;
    const meta = JSON.parse(readFileSync(join(raw,name + '.json')));
    const png = readFileSync(join(raw,name + '.png'));
    const { width, height } = meta.viewport;
    if (meta.screenshot !== name + '.png' || meta.brokenImages.length || meta.overflowX ||
        meta.document.scrollY || meta.rawStatusTokens.length ||
        png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) throw Error(name);
    html += `<figure><figcaption><a href="${name}.json">${step} · ${width}×${height}</a></figcaption><a href="${name}.png"><img loading="lazy" src="${name}.png" alt="${step}"></a></figure>`;
    count++;
  }
  html += '</section>';
}
const videos = readdirSync(join(raw,'shop'), {recursive:true}).filter(file => file.endsWith('.webm'));
if (videos.length !== 15) throw Error('Expected 15 test recordings');
for (const width of [390,348,1440,375,1280]) {
  for (const lang of ['ru','en']) {
    const row = lang === 'ru' ? 1 : 0;
    const clip = videos.find(file => file.includes('at-' + width + '-row-' + row + '/'));
    if (!clip) throw Error('Missing recording ' + width + lang);
    const steps = ['shop','fit','bought','restored','walk'];
    if (width === 348) steps.push('rotate','edges');
    group(width + ' · ' + lang.toUpperCase() + ' · ' + (row ? 'передний ряд' : 'задний ряд'), width + '-' + lang + '-', steps);
    html += `<p><a href="${width}-${row}.json">Расстановка и размеры</a></p><video controls preload="metadata" src="shop/${clip}"></video>`;
  }
}
group('Недостаточно спор, повтор и восстановление','',['348-short-shop','348-blocked','retry-failure','retry-offline','bootstrap-hud']);
if (count !== files.filter(f => f.endsWith('.png')).length) throw Error('Unlisted screenshot');
writeFileSync(join(raw,'index.html'), html + '</html>');
const browser = await chromium.launch({ executablePath:process.env.PUPPETEER_EXECUTABLE_PATH });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(join(raw,'index.html')).href);
  await page.waitForFunction(() => [...document.querySelectorAll('video')].every(v => v.readyState && v.videoWidth));
  const result = await page.evaluate(async () => {
    const clip = document.querySelector('video');
    clip.muted = true;
    await clip.play();
    await new Promise(resolve => clip.onended = resolve);
    return { time:clip.currentTime, rate:clip.playbackRate, frames:clip.getVideoPlaybackQuality().totalVideoFrames };
  });
  if (result.frames < 10 || result.time < 1 || result.rate !== 1) throw Error('Playback failed');
  console.log(count, 'PNG + JSON,', videos.length, 'recordings, 10 embedded, first played at 1×',result);
} finally { await browser.close(); }
