import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { readPngRgba } from '../../../../app/scripts/lib/bitmap-image-toolkit.js';
import { json, sha, verify, workspace } from '../../art-0/batch.js';

const root = '.agent/tasks/base-12';
const dir = root + '/prep';
const id = 'velvet_spore_mat';
const candidateRoot = workspace + '/candidates/base-12/latest';
const target = candidateRoot + '/' + id + '.png';
const source = root + '/generator/' + id + '.source.png';
const manifest = dir + '/candidate-evidence.manifest.json';
const record = file => ({ path: file, sha256: sha(fs.readFileSync(file)) });
const data = file => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const writeOnce = (file, bytes) => {
  if (!fs.existsSync(file)) fs.writeFileSync(file, bytes, { flag: 'wx' });
  verify(file, sha(bytes));
};

// Pin the reviewed request and all four original attachments. The clone may move.
const refs = json('.agent/tasks/art-0/references.json');
const request = root + '/generator/request.json';
const log = root + '/generator/generation.json';
const job = json(request);
assert.equal(job.id, id);
assert.equal(job.tool, 'image_gen.imagegen');
assert.equal(job.request.transparent_background, true);
assert.equal(job.promptFile, root + '/prompt/prompt.txt');
assert.equal(job.promptSha256, '0064ecbb1d2a5983af05b2cc8dcf8a3837926b09e7172cbe700633c91e8e8bba');
verify(job.promptFile, job.promptSha256);
assert.equal(job.request.prompt, fs.readFileSync(job.promptFile, 'utf8'));
assert.deepEqual(json(root + '/prompt/refs.json'), refs.objects);
assert.deepEqual(job.attachments, refs.objects.map(record));
const refRoot = job.request.referenced_image_paths[0].slice(0, -refs.objects[0].length);
assert.deepEqual(job.request.referenced_image_paths, refs.objects.map(file => refRoot + file));
const grass = refs.grass[0];
for (const file of [...refs.objects, grass]) verify(file, refs.sha256[file]);

function inspect(file) {
  const { width, height, rgba } = readPngRgba(file);
  const alpha = { zero: 0, near1to7: 0, mid8to254: 0, opaque: 0, solid240plus: 0 };
  let l = width, r = -1, t = height, b = -1;
  for (let i = 0; i < width * height; i++) {
    const a = rgba[i * 4 + 3];
    if (a >= 240) alpha.solid240plus++;
    alpha[a === 0 ? 'zero' : a < 8 ? 'near1to7' : a < 255 ? 'mid8to254' : 'opaque']++;
    // Alpha threshold is for measuring the visible bounds only.
    if (a <= 16) continue;
    const x = i % width, y = Math.floor(i / width);
    l = Math.min(l, x); r = Math.max(r, x);
    t = Math.min(t, y); b = Math.max(b, y);
  }
  assert.ok(alpha.zero && alpha.mid8to254 && alpha.solid240plus, 'Expected soft alpha in ' + file);
  assert.ok(l > 0 && t > 0 && r < width - 1 && b < height - 1, 'Clipped ' + file);
  // One connected silhouette and one connected exterior, including both notches.
  const mask = Uint8Array.from({ length: width * height }, (_, i) => rgba[i * 4 + 3] > 16);
  let regions = 0;
  for (let i = 0; i < mask.length; i++) {
    const value = mask[i];
    if (value === 2) continue;
    const queue = [i];
    mask[i] = 2;
    regions++;
    for (const n of queue) {
      const col = n % width;
      for (const next of [n - width, n + width, col > 0 ? n - 1 : -1, col + 1 < width ? n + 1 : -1]) {
        if (mask[next] !== value) continue;
        mask[next] = 2;
        queue.push(next);
      }
    }
  }
  assert.equal(regions, 2, 'Detached pixels or enclosed holes in ' + file);
  return { width, height, alpha, crop: [l, t, r - l + 1, b - t + 1], anchor: [(l + r + 1) / 2, b + 1] };
}

const generation = json(log);
assert.equal(generation.id, id);
assert.equal(generation.requestFile, request);
assert.equal(generation.promptSha256, job.promptSha256);
assert.equal(generation.source.path, source);
assert.equal(generation.source.sha256, generation.originalSha256);
assert.equal(generation.originalSha256, 'b3d8dfdaa14ef14bcb35fd2a5f1c7e3a311bc84a1c7b4dbb7296a034e1ed23a2');
verify(source, generation.source.sha256);
const raw = inspect(source);
assert.deepEqual([raw.width, raw.height], [1704, 923]);
process.env.TMPDIR = path.resolve(dir);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const encoded = await page.evaluate(async src => {
    const img = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'premultiply' });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const height = img.height * 256 / img.width;
    ctx.drawImage(img, 0, (256 - height) / 2, 256, height);
    return canvas.toDataURL().split(',')[1];
  }, data(source));
  await page.close();
  fs.mkdirSync(candidateRoot, { recursive: true });
  writeOnce(target, Buffer.from(encoded, 'base64'));
  const props = inspect(target);
  assert.deepEqual([props.width, props.height], [256, 256]);
  assert.deepEqual(props.crop, [23, 84, 210, 93]);
  assert.deepEqual(props.anchor, [128, 177]);
  // Both bays must be open to the meadow, with moss on either side.
  const { rgba } = readPngRgba(target);
  const a = (x, y) => rgba[(y * props.width + x) * 4 + 3];
  for (let x = 0; x <= 55; x++) assert.ok(a(x, 135) <= 16);
  assert.ok(a(50, 124) >= 240 && a(50, 143) >= 240);
  for (let y = 154; y < 256; y++) assert.ok(a(169, y) <= 16);
  assert.ok(a(152, 160) >= 240 && a(191, 160) >= 240);
  assert.ok(a(128, 173) >= 240 && a(128, 177) <= 16);
  const [, , w, h] = props.crop;
  const factor = Math.min(136 / w, 74 / h);
  const entry = {
    id, type: 'prop', cells: [1, 1], walkable: true, world: [w * factor, h * factor],
    rawSource: record(source), candidateOutput: record(target), raw, ...props
  };
  console.log(entry);

  const reviewEvidence = [];
  for (const dpr of [1, 2]) {
    const sheet = await browser.newPage({ deviceScaleFactor: dpr });
    for (const scale of [1, 2, 4]) {
      const result = await sheet.evaluate(async ({ images, grass, scale }) => {
        const dpr = devicePixelRatio;
        const canvas = document.createElement('canvas');
        const w = 240 * scale, h = 156 * scale;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.cssText = 'width:' + w + 'px;height:' + h + 'px';
        document.body.replaceChildren(canvas);
        const ctx = canvas.getContext('2d');
        ctx.scale(scale * dpr, scale * dpr);
        ctx.imageSmoothingQuality = 'high';
        async function decode(src) {
          const image = new Image();
          image.src = src;
          await image.decode();
          return image;
        }
        ctx.fillStyle = ctx.createPattern(await decode(grass), 'repeat');
        ctx.fillRect(0, 0, 240, 156);
        for (const [j, color] of ['#000000', '#ffffff', '#244b35', '#b1c767'].entries()) {
          ctx.fillStyle = color;
          ctx.fillRect(j * 60, 0, 60, 78);
        }
        // Two pairs of rows: original and reduced PNG on mattes, then on real grass.
        for (const [n, { src, crop: [x, y, cw, ch] }] of images.entries()) {
          const image = await decode(src);
          for (let j = 0; j < 4; j++) {
            for (const [base, width] of [[34, 47], [112, 42]]) {
              const k = width / cw;
              ctx.drawImage(image, 30 + 60 * j - (x + cw / 2) * k,
                base + n * 39 - (y + ch) * k, image.width * k, image.height * k);
            }
          }
        }
        return { dpr, scale, css: [w, h], buffer: [canvas.width, canvas.height], png: canvas.toDataURL() };
      }, { grass: data(grass), scale, images: [{ src: data(source), crop: raw.crop }, { src: data(target), crop: props.crop }] });
      const { png, ...meta } = result;
      assert.equal(meta.dpr, dpr);
      assert.deepEqual(meta.buffer, meta.css.map(n => n * dpr));
      const file = dir + '/dpr' + dpr + '-' + scale + 'x.png';
      writeOnce(file, Buffer.from(png.split(',')[1], 'base64'));
      const { width, height } = readPngRgba(file);
      assert.deepEqual([width, height], meta.buffer);
      reviewEvidence.push({ ...record(file), ...meta });
    }
    await sheet.close();
  }
  const previous = fs.existsSync(manifest) && json(manifest);
  const evidence = {
    schemaVersion: 1, generatedAt: previous?.generatedAt || new Date().toISOString(),
    candidateRoot, ids: [id], entries: [entry],
    request: record(request), generation: record(log), grass: record(grass), browser: browser.version(),
    transform: 'Full source, premultiplied alpha, high-quality uniform fit inside transparent 256x256, no masking or trimming',
    reviewEvidence, candidateEvidenceKey: sha(JSON.stringify([entry, reviewEvidence]))
  };
  writeOnce(manifest, JSON.stringify(evidence, null, 2) + '\n');
  console.log(record(manifest));
} finally {
  await browser.close();
}
