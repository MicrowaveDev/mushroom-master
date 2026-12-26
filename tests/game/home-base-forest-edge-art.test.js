import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { bufferSha256 as sha, encodeDeterministicPng } from '@microwavedev/backpack-game-core/tooling/image';
import { repoRoot } from '../../app/shared/repo-root.js';
import { previewThalla } from '../../app/scripts/lib/home-field-preview-atlas.js';
import { forestEdgeArt, useForestEdgeArt, useEstateArt, verifiedArt } from './home-base-art.js';

const candidates = '.agent/home-field-workspace/candidates/';
const hero = candidates + 'art-q-v1/latest/C.png';
const grass = candidates + 'grass-c1/latest/d.png';
const trees = '.agent/tasks/base-8-trees/originals/';
const treeList = '.agent/tasks/base-8b/trees.sha256';
const png = (width, height) => encodeDeterministicPng({ width, height, rgba: Buffer.alloc(width * height * 4) });
const b3 = png(512, 256);

// No candidate files or global hash stubs. Hash the in-memory inputs once,
// then vary their bytes independently of the records the loader will read.
function fixture(t, sheet = png(1024, 512)) {
  const data = new Map([[hero, sheet], [grass, Buffer.from('C1')]]);
  const json = (file, value) => data.set('.agent/tasks/' + file, Buffer.from(JSON.stringify(value)));
  const item = file => {
    const bytes = Buffer.from(file);
    data.set(file, bytes);
    return { path: file, sha256: sha(bytes) };
  };
  const entry = id => ({ id, candidateOutput: item(candidates + 'home-base/latest/' + id + '.png') });
  const house = entry('mushroom_house');
  const lamp = entry('mushroom_lantern');
  const bench = entry('oyster_bench');
  const moss = { id: 'velvet_spore_mat', crop: [23, 84, 210, 93],
    candidateOutput: item(candidates + 'base-12/latest/velvet_spore_mat.png') };
  json('art-p/raw/base-4.json', { entries: [house, lamp] });
  json('art-p/raw/base-7.json', { entries: [bench] });
  json('art-p/raw/batch.json', Object.fromEntries([house, lamp, bench].map(e => [e.id, e.candidateOutput])));
  json('art-q/evidence.json', { root: path.posix.dirname(hero), assets: {
    A: { sha256: sha(b3) }, C: { cell: 128, frames: 32, sha256: sha(sheet) },
    house: house.candidateOutput, lamp: lamp.candidateOutput
  } });
  json('base-12/prep/candidate-evidence.manifest.json', { entries: [moss] });
  json('grass-c1/evidence.json', { sourceAndResponseSha256: sha(data.get(grass)) });
  const ids = ['birch_01', 'birch_02', 'spruce_01', 'spruce_02', 'willow_01', 'willow_02'];
  data.set(treeList, Buffer.from(ids.map(id => {
    const tree = item(trees + id + '.png');
    return tree.sha256 + '  ' + tree.path;
  }).join('\n')));

  const local = file => path.relative(repoRoot, file).split(path.sep).join('/');
  t.mock.method(fs, 'existsSync', file => data.has(local(file)));
  t.mock.method(fs, 'readFileSync', file => {
    if (!data.has(local(file))) throw Object.assign(new Error('Missing fixture'), { code: 'ENOENT' });
    return data.get(local(file));
  });
  const previous = process.env.HOME_BASE_FOREST;
  delete process.env.HOME_BASE_FOREST;
  t.after(() => {
    if (previous === undefined) delete process.env.HOME_BASE_FOREST;
    else process.env.HOME_BASE_FOREST = previous;
  });
  return data;
}

function pageStub() {
  const window = {};
  return {
    window,
    addInitScript(fn, arg) { runInNewContext('(' + fn + ')(arg)', { window, arg }); },
    route(pattern, handle) {
      assert.equal(pattern, '**/__estate__/*');
      this.get = url => handle({ request: () => ({ url: () => url }), fulfill: response => response, abort: () => null });
    }
  };
}

test('[Req 15-B4] Forest Edge installs all twelve verified buffers on loopback before navigation', async t => {
  const data = fixture(t);
  const files = forestEdgeArt();
  const expected = new Map([...data].filter(([file]) => file.endsWith('.png')).map(([file, bytes]) => [path.basename(file), bytes]));
  assert.equal(files.size, 12);
  assert.deepEqual(files, expected);
  const page = pageStub();
  assert.deepEqual(await useForestEdgeArt(page), files);
  assert.deepEqual(page.window, {
    estateArt: true, estateForest: true, estateShop: true, estateMoss: true, estateFiles: [...files.keys()]
  });
  for (const [name, body] of files) {
    assert.ok(Buffer.isBuffer(body));
    assert.deepEqual(page.get('http://127.0.0.1/__estate__/' + name), { contentType: 'image/png', body });
  }
  assert.equal(page.get('http://example.org/__estate__/C.png'), null);
  assert.equal(page.get('http://127.0.0.1/__estate__/B.png'), null);
});

test('[Req 15-B4] missing C1, B3 instead of C and damaged trees fail before setup and allow a retry', async t => {
  const data = fixture(t);
  const page = pageStub();
  const good = forestEdgeArt();
  for (const [file, replacement] of [[grass], [hero, b3], [trees + 'willow_02.png'], [trees + 'birch_01.png', b3]]) {
    const original = data.get(file);
    if (replacement) data.set(file, replacement);
    else data.delete(file);
    await assert.rejects(useForestEdgeArt(page), error => {
      assert.ok(error.message.includes(file) && error.message.includes(sha(original)), error.message);
      assert.ok(error.message.includes(replacement ? sha(replacement) : 'ENOENT'), error.message);
      if (file === hero) assert.match(error.message, /B3/);
      return true;
    });
    assert.deepEqual(page.window, {});
    assert.equal(page.get, undefined);
    data.set(file, original);
  }
  assert.deepEqual(await useForestEdgeArt(page), good);
});

test('[Req 15-B4] every selected file is checked even when it still has the expected name', t => {
  const data = fixture(t);
  const wrong = Buffer.from('different bytes');
  for (const [file, original] of data) {
    if (!file.endsWith('.png')) continue;
    data.set(file, wrong);
    assert.throws(forestEdgeArt, ({ message }) =>
      message.includes(file) && message.includes(sha(original)) && message.includes(sha(wrong)), file);
    data.set(file, original);
  }
});

test('[Req 15-B4] a matching hash cannot excuse a 64px sheet in the 128px slot', t => {
  fixture(t, b3);
  assert.throws(forestEdgeArt, /C\.png.*8×4.*128×128.*512×256/);
});

test('[Req 15-B4] six rows with a duplicate tree cannot stand in for the six edge trees', t => {
  const data = fixture(t);
  const rows = data.get(treeList).toString().split('\n');
  rows[5] = rows[0];
  data.set(treeList, Buffer.from(rows.join('\n')));
  assert.throws(forestEdgeArt, /duplicate.*trees\.sha256.*birch_01\.png/);
});

test('[Req 15-B4] BASE-12 omits C1 from its manifest and legacy pages retain optional grass and trees', async t => {
  const data = fixture(t);
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(verifiedArt().size, 3);
  const base = verifiedArt(true, true, true);
  assert.equal(base.size, 11);
  assert.equal(base.has('d.png'), false);
  const shop = pageStub();
  assert.equal(await useEstateArt(shop, true), undefined);
  assert.equal(shop.window.estateFiles.length, 5);
  assert.equal(shop.window.estateForest, undefined);
  assert.equal(warn.mock.callCount(), 0);

  data.delete(grass);
  process.env.HOME_BASE_FOREST = '1';
  const fallback = pageStub();
  await useEstateArt(fallback, true, true);
  assert.equal(fallback.window.estateForest, true);
  assert.deepEqual(fallback.window.estateFiles, [...base.keys()]);
  assert.equal(warn.mock.callCount(), 1);
  assert.ok(warn.mock.calls[0].arguments[0].includes(grass));
  data.set(grass, Buffer.from('wrong ground'));
  await assert.rejects(useEstateArt(pageStub()), /Unexpected SHA-256.*grass-c1/);
});

test('[11-G] standalone sketches check the actual atlas copy independently of scenery', t => {
  const data = fixture(t);
  const copy = '.agent/duel/thalla.png';
  data.set(copy, data.get(hero));
  data.delete(hero);
  data.delete(grass);
  assert.throws(() => previewThalla(), /ENOENT.*Restore.*C.png.*SHA-256/);
  const { bytes, source, width, height, cell, frames } = previewThalla(copy);
  assert.equal(bytes, data.get(copy));
  assert.deepEqual([source, width, height, cell, frames], [copy, 1024, 512, 128, 32]);
  data.set(copy, b3);
  assert.throws(() => previewThalla(copy), /pilot B3 instead of Thalla C/);
  data.set(copy, png(1024, 512).subarray(0, -1));
  assert.throws(() => previewThalla(copy), /Unexpected SHA-256/);
});
