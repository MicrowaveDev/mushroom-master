import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import puppeteer from 'puppeteer';
import { batch, latest, workspace, verify, json, sha } from '../art-0/batch.js';

assert.equal(process.env.ESTATE_GRASS, undefined);
batch(); // verify ART-Q controls, terrain and all prompt/reference checksums
const log = json(workspace + '/raw/home-base/oyster_bench.json');
const refs = json('.agent/tasks/art-0/references.json');
assert.equal(log.raw, workspace + '/raw/home-base/oyster_bench.png');
assert.equal(log.sha256, 'd2dc04b01ebe1099f886a6ecf01624d7a49e2458a9fc5a32b6b8fd8d4fbadc1b');
verify(log.raw, log.sha256);
verify(log.promptPath, log.promptSha256);
assert.equal(log.request.prompt.trim(), fs.readFileSync(log.promptPath,'utf8').trim());
assert.equal(log.request.transparent_background, true);
assert.deepEqual(log.request.referenced_image_paths, refs.objects.map(p => path.resolve(p)));
for (const item of log.viewed) assert.equal(item.sha256, refs.sha256[path.relative('.',item.path)]);
const target = latest + '/oyster_bench.png';
const manifest = workspace + '/manifests/estate-props.json';
if (!fs.existsSync(manifest)) {
  const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });
  try {
    const page = await browser.newPage();
    const png = await page.evaluate(async src => {
      const img = await createImageBitmap(await (await fetch(src)).blob(), {premultiplyAlpha:'premultiply'});
      if (img.width !== 1254 || img.height !== 1254) throw Error('Unexpected raw geometry');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      // Full square, no threshold, masking, chroma correction or cropping.
      ctx.drawImage(img, 0, 0, 256, 256);
      return canvas.toDataURL().split(',')[1];
    }, 'data:image/png;base64,' + fs.readFileSync(log.raw).toString('base64'));
    const bytes = Buffer.from(png,'base64');
    fs.writeFileSync(target, bytes, {flag:'wx'});
    const oyster_bench = {source:log.raw, sourceHash:log.sha256, sha256:sha(bytes)};
    batch(undefined,{oyster_bench});
    fs.writeFileSync(manifest, JSON.stringify({oyster_bench},null,2)+'\n',{flag:'wx'});
    console.log(browser.version(), new Date().toISOString());
  } finally { await browser.close(); }
}
console.log(batch(undefined,json(manifest)).oyster_bench);
