import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// store.sh generates the spec in base-9 and redirects the original BASE-8B captures there.
const raw = join(import.meta.dirname, 'raw');
const source = join(import.meta.dirname, '../base-9/raw/store');
const start = Number(readFileSync(join(raw, 'start'), 'utf8')) * 1000;
const output = join(raw, 'store');
mkdirSync(output, { recursive:true });
function collect(name) {
  const file = join(source, name);
  assert(statSync(file).mtimeMs >= start, 'Stale capture: ' + name);
  copyFileSync(file, join(output, name));
  return readFileSync(file);
}

const names = [
  '348-short-shop', '348-blocked', '348-offline', '348-review', '348-en-check',
  '390-failure', '390-owned', '390-taken', '390-conflict', 'bootstrap-hud'
];
for (const width of [348,390,1440,375,1280]) {
  for (const [row, lang] of [[1,'ru'],[0,'en']]) {
    const prefix = width + '-' + row;
    const { saved } = JSON.parse(collect(prefix + '.json'));
    assert.equal(saved.mapVersion, 2);
    assert.equal(saved.offer.owned, true);
    assert.deepEqual(saved.placements.filter(p => p.objectId === 'oyster_bench'),
      [{ objectId:'oyster_bench', col:8, row }]);
    const cards = JSON.parse(collect(prefix + '-cards.json'));
    assert.equal(cards.length, 3);
    const steps = ['shop','fit','bought','restored','walk'];
    if (width === 348) steps.push('rotate','edges');
    names.push(...steps.map(step => width + '-' + lang + '-' + step));
  }
}

const frames = names.map(name => {
  const meta = JSON.parse(collect(name + '.json'));
  assert.equal(meta.screenshot, name + '.png');
  assert.deepEqual(meta.brokenImages, [], name);
  assert.deepEqual(meta.rawStatusTokens, [], name);
  assert.equal(meta.document.scrollY, 0, name);
  assert.equal(meta.overflowX, false, name);
  const bytes = collect(meta.screenshot);
  const { width, height } = meta.viewport;
  assert.equal(bytes.readUInt32BE(16), width, name);
  assert.equal(bytes.readUInt32BE(20), height, name);
  return `<figure><a href="store/${name}.png"><img loading="lazy" src="store/${name}.png" alt="${name}"></a>
    <figcaption><a href="store/${name}.json">${name} · ${width}×${height}</a></figcaption></figure>`;
});
writeFileSync(join(raw, 'index.html'), `<!doctype html><html lang="ru"><meta charset="utf-8"><title>BASE-10</title>
<style>body{background:#102f26;color:#fff4d2;font:16px system-ui;margin:3vw}
section{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0}img{max-width:min(100%,660px);max-height:620px}
a{color:#ffdc81}</style><h1>Проверка покупки · BASE-10</h1>
<p>Локальная симуляция. Откройте снимок в полном размере или выберите подпись для проверки JSON.</p>
<section>${frames.join('')}</section></html>`);
console.log(frames.length, 'fresh PNG + JSON pairs, 10 v2 layouts and card measurements');
