import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { portraitAssets } from '../../web/portrait-build.js';
import { mushroomsForResponse, portraitVariantsForResponse } from '../../app/server/game-data.js';
import { portraitVersion, servePortraits } from '../../app/server/lib/portrait-delivery.js';
import { repoRoot } from '../../app/shared/repo-root.js';

function fixture(t, root) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'portrait-test-'));
  t.after(() => fs.rmSync(dist, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dist, 'portrait-webp'));
  const app = express();
  app.use('/portraits', servePortraits(root ?? dist, dist));
  return { dist, get: url => request(app).get(url).set('Accept', 'image/webp,image/*') };
}

test('roster budgets, full-size dimensions and every portrait variant', async t => {
  const { dist, get } = fixture(t, path.join(repoRoot, 'web/public/portraits'));
  for await (const asset of portraitAssets()) fs.writeFileSync(path.join(dist, asset.fileName), asset.source);
  let bytes = 0;
  const faces = { 384: 0, 768: 0 };
  const roster = mushroomsForResponse();
  assert.equal(roster.length, 7);
  for (const { imagePath } of roster) {
    const { body } = await get(imagePath).expect(200).expect('Content-Type', 'image/webp')
      .expect('Vary', /Accept/).expect('Cache-Control', /immutable/);
    const original = await get(imagePath).set('Accept', 'image/png').expect('Content-Type', 'image/png');
    const before = await sharp(original.body).metadata();
    const after = await sharp(body).metadata();
    assert.deepEqual([after.width, after.height], [before.width, before.height]);
    bytes += body.length;
    for (const width of [384, 768]) {
      const face = await get(imagePath + '&face=' + width).expect('Content-Type', 'image/webp');
      const info = await sharp(face.body).metadata();
      assert.equal(info.width, width);
      assert.equal(info.height, Math.round(width * before.height / before.width));
      faces[width] += face.body.length;
    }
  }
  assert.ok(faces[384] < 150_000, String(faces[384]));
  assert.ok(faces[768] < 520_000, String(faces[768]));
  assert.ok(bytes < 4_000_000, String(bytes));
  for (const variant of Object.values(portraitVariantsForResponse()).flat()) {
    await get(variant.path).expect(200).expect('Cache-Control', /immutable/);
  }
});

test('same-size replacement with restored mtime invalidates the alias, URL and built derivative', async t => {
  const { dist, get } = fixture(t);
  fs.mkdirSync(path.join(dist, 'morra'));
  const file = path.join(dist, 'morra/default.png');
  function replace(body) {
    fs.writeFileSync(file + '.new', body);
    fs.utimesSync(file + '.new', 1000, 1000);
    fs.renameSync(file + '.new', file);
    return portraitVersion(file);
  }
  const first = replace('old');
  fs.writeFileSync(path.join(dist, 'portrait-webp', first.key + '.webp'), 'small');
  const url = '/portraits/morga/default.png';
  const stamped = url + '?v=' + first.version;
  const cached = await get(stamped).expect('Content-Type', 'image/webp').expect('Cache-Control', /immutable/);
  await get(stamped).set('If-None-Match', cached.headers.etag).expect(304);
  const png = await get(stamped).set('Accept', 'image/png').set('If-None-Match', cached.headers.etag)
    .expect(200).expect('Content-Type', 'image/png');
  assert.equal(png.body.toString(), 'old');
  const second = replace('new');
  assert.notEqual(first.version, second.version);
  for (const legacy of [url, stamped, url + '?v=bad']) {
    const response = await get(legacy).set('If-None-Match', png.headers.etag).expect(200).expect('Cache-Control', /no-store/);
    assert.equal(response.body.toString(), 'new');
  }
  const current = await get(url + '?v=' + second.version).expect('Cache-Control', /immutable/);
  assert.equal(current.body.toString(), 'new');
  fs.unlinkSync(file);
  await get(stamped).expect(404);
});
