import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readPngRgba } from '../../../app/scripts/lib/bitmap-image-toolkit.js';
import artQ from '../art-q/evidence.json' with { type: 'json' };
import refs from './references.json' with { type: 'json' };

export const workspace = '.agent/home-field-workspace';
export const latest = workspace + '/candidates/home-base/latest';
export const grass = ['grass_base_01', 'grass_base_02', 'grass_flowers_01'];
export const props = {
  mushroom_house: { control: 'house', side: 512, height: 100, cells: [3, 2] },
  mushroom_lantern: { control: 'lamp', side: 256, height: 56, cells: [1, 1] },
  oyster_bench: { side: 256, height: 34, maxWidth: 47, cells: [1, 1] }
};
export const sha = data => createHash('sha256').update(data).digest('hex');
export const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export function verify(file, hash) {
  assert.equal(sha(fs.readFileSync(file)), hash, 'SHA-256 mismatch ' + file);
}

export function importControls(root) {
  const inputs = {};
  for (const id of ['house', 'lamp', 'C']) {
    const { source, sourceHash, sha256 } = artQ.assets[id];
    const file = path.resolve(root, artQ.root, id + '.png');
    const original = path.resolve(root, source);
    verify(file, sha256);
    verify(original, sourceHash);
    const meta = json(original.replace('.png', '.json'));
    assert.equal(meta.transparent_background, true);
    assert.ok(Object.values(meta.sha256).includes(sourceHash));
    inputs[id] = { file, sha256, original, sourceHash };
    if (id === 'C') continue;
    fs.mkdirSync(path.dirname(source), { recursive: true });
    if (!fs.existsSync(source)) fs.copyFileSync(original, source, fs.constants.COPYFILE_EXCL);
    verify(source, sourceHash);
    const target = latest + '/' + path.basename(source);
    if (!fs.existsSync(target)) fs.copyFileSync(file, target, fs.constants.COPYFILE_EXCL);
    verify(target, sha256);
  }
  return inputs;
}

function inspect(file, side, terrain) {
  const { width, height, rgba } = readPngRgba(file);
  assert.deepEqual([width, height], [side, side], file);
  const alpha = { zero: 0, near: 0, intermediate: 0, solid240plus: 0, opaque: 0 };
  let l = side, r = -1, t = side, b = -1;
  for (let i = 0; i < side * side; i++) {
    const a = rgba[i * 4 + 3];
    if (a >= 240) alpha.solid240plus++;
    alpha[a === 0 ? 'zero' : a < 8 ? 'near' : a === 255 ? 'opaque' : 'intermediate']++;
    if (a <= 16) continue;
    const x = i % side, y = Math.floor(i / side);
    l = Math.min(l, x); r = Math.max(r, x);
    t = Math.min(t, y); b = Math.max(b, y);
  }
  if (terrain) assert.equal(alpha.opaque, side * side, file);
  else {
    assert.ok(alpha.zero && alpha.intermediate && alpha.solid240plus, file + ' expected soft RGBA');
    assert.ok(l > 0 && t > 0 && r < side - 1 && b < side - 1, file + ' clipped');
  }
  return { alpha, crop: [l, t, r - l + 1, b - t + 1] };
}

export function batch(manifest, overrides = {}) {
  for (const [file, hash] of Object.entries(refs.sha256)) verify(file, hash);
  const rows = {};
  if (manifest) {
    assert.equal(manifest.policy.candidateMode, true);
    assert.equal(manifest.source.path, workspace + '/raw/grass_family_meadow.source.png');
    assert.ok(manifest.source.width >= 1024 && manifest.source.height >= 768);
    verify(manifest.source.path, manifest.source.sha256);
    assert.deepEqual(manifest.outputs.map(o => o.id).sort(), grass);
  }
  for (const id of grass) {
    const file = 'web/public/home-field/terrain/' + id + '.png';
    const target = manifest?.outputs.find(o => o.id === id);
    if (target) assert.equal(target.writtenPath, workspace + '/candidates/grass-family/latest/' + file);
    rows[id] = {
      file: target?.writtenPath ?? file, sha256: target?.sha256 ?? refs.sha256[file],
      source: manifest?.source.path ?? file, sourceHash: manifest?.source.sha256 ?? refs.sha256[file]
    };
  }
  for (const id of Object.keys(overrides)) assert.ok(Object.hasOwn(props, id), id);
  for (const [id, spec] of Object.entries(props)) {
    const entry = overrides[id] ?? artQ.assets[spec.control];
    if (!entry) continue;
    assert.equal(entry.source, workspace + '/raw/' + (overrides[id] ? 'home-base/' : 'art-q-v1/') + id + '.png');
    rows[id] = { file: latest + '/' + id + '.png', source: entry.source,
      sourceHash: entry.sourceHash, sha256: entry.sha256, ...spec };
  }
  for (const [id, row] of Object.entries(rows)) {
    verify(row.source, row.sourceHash);
    verify(row.file, row.sha256);
    Object.assign(row, inspect(row.file, row.side ?? 256, grass.includes(id)));
    if (id === 'oyster_bench') {
      // Same anchors as the 348px fixture. scene.spec.js checks actual draw bounds too.
      const [house, prop] = json('.agent/tasks/art-0/raw/348-pair.json').boxes;
      const ratio = row.crop[2] / row.crop[3];
      const height = Math.min(row.height, row.maxWidth / ratio);
      const width = height * ratio;
      assert.ok(width <= 47 && height <= 34);
      const home = rows.mushroom_house;
      const homeWidth = home.height * home.crop[2] / home.crop[3];
      const gap = house.anchor.x - prop.anchor.x - (homeWidth + width) / 2;
      assert.ok(gap > 3, 'bench clearance at 348: ' + gap);
    }
    row.url = grass.includes(id) ? '/home-field/terrain/' + id + '.png' : '/__estate_review__/' + id + '.png';
  }
  return rows;
}
