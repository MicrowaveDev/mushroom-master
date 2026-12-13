import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

for (const [dir, expected] of [['web/dist', false], ['tmp/catalog-pilot/dist', true]]) {
  const files = readdirSync(dir + '/assets');
  const matches = files.filter(file => /^(FieldCatalog-|[ABC]-|thalla-cleared-)/.test(file));
  const sources = files.filter(f => /\.(js|css)$/.test(f))
    .map(f => readFileSync(dir + '/assets/' + f, 'utf8')).join('\n');
  console.log(dir, matches);
  assert.equal(matches.length > 0, expected);
  for (const marker of ['.catalog-grid', 'catalog-preview', 'recap-trim', 'catalog-win']) {
    assert.equal(sources.includes(marker), expected, dir + ' ' + marker);
  }
}
