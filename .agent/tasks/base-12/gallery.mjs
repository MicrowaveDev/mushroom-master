import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { verifiedArt } from '../../../tests/game/home-base-art.js';
import { moss, yard } from '../../../tests/game/home-base-yard.js';

const root = import.meta.dirname + '/raw' + (process.argv.includes('--verify') ? '/verify' : '');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = file => readFileSync(root + '/' + file);
const json = file => JSON.parse(read(file + '.json'));
const pngs = verifiedArt(true, true, true);
const labels = {
  start: 'Вход', before: 'До установки', yard: 'После перезагрузки', stock: 'Запас',
  overlap: 'Занятая клетка', preview: 'Примерка', installed: 'Подтверждение',
  after: 'После установки', moss: 'Шаг по мху', door: 'У двери'
};
const files = {};
function frame(file, label, width) {
  const shot = json(file);
  assert.equal(shot.viewport.width, width);
  assert.equal(shot.screenshot, file + '.png');
  assert.equal(shot.document.scrollY, 0);
  assert.equal(shot.overflowX, false);
  assert.deepEqual(shot.rawStatusTokens, []);
  assert.deepEqual(shot.brokenImages, []);
  files[shot.screenshot] = sha(read(shot.screenshot));
  return '<figure><figcaption>' + label + '</figcaption><a href="' + shot.screenshot + '"><img width="' +
    width + '" src="' + shot.screenshot + '" alt="' + label + '" loading="lazy"></a></figure>';
}
const sizes = [348,390,1440,375,1280];
const sections = sizes.map(width => {
  const { loaded, scene, confirmed, saved, rhythm } = json(width + '-proof');
  for (const [file, bytes] of pngs) assert.equal(loaded[file], sha(bytes));
  assert.deepEqual(confirmed.placements, yard);
  assert.equal(confirmed.revision, 2);
  assert.equal(saved.length, 1);
  assert.equal(scene.bounds.length, 4);
  assert.equal(scene.depth, 0);
  assert.equal(scene.reduced, !rhythm.length);
  const title = width + ' px' + (width === 348 ? ' · текст 125%' : '') + ' · DPR ' + scene.dpr;
  return '<h2 id="w' + width + '">' + title + '</h2><p>Мох занимает ' +
    (scene.zoom * scene.size[0]).toFixed(1) + ' CSS px по ширине. ' +
    (scene.reduced ? 'Движение уменьшено.' : 'Обычные эффекты.') + '</p><section>' +
    Object.entries(labels).map(([step, label]) => frame(width + '-' + step, label, width)).join('') + '</section>';
});
sections.push('<h2>Северный край</h2>' + frame('north', 'Предупреждение о закрытом выходе', 390));
const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Двор А · Лесная опушка</title>
<style>
body{background:#f8f2de;color:#1b3c2b;font:17px/1.5 system-ui;margin:2vw auto;width:min(96vw,1440px)}
h1,h2{font-family:Georgia,serif;margin:1.3em 0 0}h1{font-size:clamp(30px,5vw,52px)}
nav{display:flex;flex-wrap:wrap;gap:12px}nav a{color:inherit;padding:12px 3px}
section{display:flex;gap:16px;flex-wrap:wrap}figure{max-width:100%;margin:0}figcaption{padding:10px 0}
img{display:block;max-width:100%;height:auto}
</style><main><h1>Лесная опушка · Двор А</h1>
<p>Домик, фонарь, скамья и бархатный мох на семи клетках. Локальная примерка в Chromium с тестовым владением.</p>
<nav>${sizes.map(w => '<a href="#w' + w + '">' + w + ' px</a>').join('')}</nav>
${sections.join('')}</main></html>`;
writeFileSync(root + '/index.html', html);
writeFileSync(root + '/frames.json', JSON.stringify({ id: moss, sha256: sha(pngs.get(moss + '.png')), files }, null, 2) + '\n');
console.log(Object.keys(files).length, 'clean frames,', pngs.size, 'verified PNGs at', sizes.length, 'widths');
