import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const raw = join(import.meta.dirname, 'raw');
const pages = [];
for (const dir of ['', 'pilot/', 'store/']) {
  const files = readdirSync(join(raw, dir)).filter(f => f.endsWith('.png')).sort();
  assert(files.length);
  pages.push('<h2>' + (dir || 'BASE-9') + '</h2><section>');
  for (const file of files) {
    const json = dir + file.replace(/\.png$/, '.json');
    const meta = JSON.parse(readFileSync(join(raw, json)));
    assert.equal(meta.screenshot, file);
    assert.deepEqual(meta.brokenImages, [], file);
    assert.equal(meta.overflowX, false, file);
    assert.deepEqual(meta.rawStatusTokens, [], file);
    assert(meta.description);
    const img = dir + file;
    pages.push(`<figure><a href="${img}"><img loading="lazy" src="${img}"></a>
      <figcaption><a href="${json}">${file}</a> · ${meta.description}</figcaption></figure>`);
  }
  pages.push('</section>');
  console.log(dir || 'editor', files.length, 'PNG + JSON');
}
writeFileSync(join(raw, 'index.html'), `<!doctype html><meta charset="utf-8"><title>BASE-9</title>
<style>body{background:#102f26;color:#fff4d2;font:16px system-ui;margin:3vw}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:20px}
figure{margin:0}img{width:100%;max-height:620px;object-fit:contain;object-position:top}
a{color:#ffdc81}</style><h1>BASE-9</h1>${pages.join('')}`);
