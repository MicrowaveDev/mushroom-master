import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { build } from 'vite';
import { mushrooms, PORTRAIT_VARIANTS } from '../../app/server/game-data.js';
import { repoRoot } from '../../app/shared/repo-root.js';

// Keep the expected orientations independent of the registry. A new reviewed
// view must change both, and must never enable a partially supported pairing.
const heroes = mushrooms.map(m => m.id);
const expected = heroes.flatMap(left => heroes.map(right => left + '/' + right));
const dir = path.join(repoRoot, 'web/src/home-field/duel');
const sources = JSON.parse(readFileSync(path.join(dir, 'sources.json')));

for (const mode of ['production', 'closed-pilot', 'home-field-test']) {
  test('[Req 13-E, 15-L] ' + mode + ' loads complete arena pairs for every known portrait', async ({ page }) => {
    // Bundle only the real loader and its WebP imports, without a test hook in the game.
    const [bundle] = await build({
      root: repoRoot, configFile: false, publicDir: false, mode, logLevel: 'error',
      build: {
        write: false,
        lib: { entry: path.join(repoRoot, 'web/src/home-field/arena-sheets.js'), name: 'arena', formats: ['iife'] }
      }
    });
    await page.addScriptTag({ content: bundle.output[0].code });
    const result = await page.evaluate(async ({ ids, variants }) => {
      const snapshot = characterId => ({ characterId, portraitId: 'default' });
      const load = (left, right) => window.arena.loadArenaSheets({ left, right });
      const supported = [];
      const urls = {};
      const remember = (key, sheet) => {
        if (urls[key] && urls[key] !== sheet.src) throw Error(key);
        urls[key] = sheet.src;
        urls[key + '/finals'] = sheet.finals;
      };
      for (const left of ids) {
        for (const right of ids) {
          const pair = await load(snapshot(left), snapshot(right));
          if (!pair) continue;
          remember(left + '/left', pair.left);
          remember(right + '/right', pair.right);
          supported.push(left + '/' + right);
        }
      }
      // Legacy replays may have only mushroomId and activePortrait. A known
      // alias alone is valid, but contradictory fields cannot identify a pair.
      const legacy = mushroomId => ({ mushroomId, activePortrait: 'default' });
      const invalid = [
        ...['unknown', 'constructor', 'missing-fighter', ''].map(id => [snapshot(id), snapshot('lomie')]),
        ...['constructor', '', '2', 1, null].map(portraitId => [snapshot('thalla'), { characterId: 'kirt', portraitId }]),
        [legacy('kirt'), { mushroomId: 'morra', activePortrait: '1' }],
        [{ ...snapshot('kirt'), activePortrait: '1' }, legacy('lomie')],
        [{ characterId: 'thalla' }, snapshot('lomie')],
        [{ ...snapshot('thalla'), activePortrait: 'alt' }, snapshot('lomie')],
        [legacy('thalla'), { mushroomId: 'lomie', activePortrait: 'alt' }],
        [{ ...snapshot('thalla'), mushroomId: 'morra' }, snapshot('lomie')],
        [snapshot('thalla'), { ...snapshot('lomie'), mushroomId: 'kirt' }],
        [snapshot(['thalla']), snapshot('lomie')],
        [snapshot('thalla'), { ...snapshot('lomie'), portraitId: ['default'] }]
      ];
      const unexpected = [];
      for (const pair of invalid) {
        if (await load(...pair)) unexpected.push(pair);
      }
      for (const id of ids) for (const { id: portraitId } of variants[id]) {
        const pair = await load({ characterId: id, portraitId }, { mushroomId: id, activePortrait: portraitId });
        if (!pair) throw Error(id + ':' + portraitId);
        for (const side of ['left', 'right']) {
          const key = id + '/' + side;
          if (pair[side].src !== urls[key] || pair[side].finals !== urls[key + '/finals']) throw Error(key);
        }
      }
      // Measure both strips at native scale and exercise the independent fallback.
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      for (const [view, url] of Object.entries(urls)) {
        const image = new Image();
        image.src = url;
        await image.decode();
        const count = view.endsWith('/finals') ? 3 : 5;
        if (image.width !== count * 256 || image.height !== 256) throw Error(view + ' dimensions');
        for (let pose = 0; pose < count; pose++) {
          ctx.clearRect(0, 0, 256, 256);
          ctx.drawImage(image, -256 * pose, 0);
          const pixels = ctx.getImageData(0, 247, 256, 9).data;
          const last = pixels.findLastIndex((value, i) => i % 4 === 3 && value >= 127);
          if (last < 0 || last >= 256 * 4) throw Error(view + ' foot line, pose ' + pose);
        }
      }
      const pair = await load(snapshot('thalla'), snapshot('lomie'));
      const invalidStrip = { ...pair.left, finals: pair.left.src };
      await window.arena.prepareFinalPose(invalidStrip);
      if (invalidStrip.finalReady !== false) throw Error('Combat strip used for final');
      await window.arena.prepareFinalPose(pair.right);
      if (!pair.right.finalReady) throw Error('Final art unavailable');
      return { urls, supported, legacy: !!(await load(legacy('thalla'), legacy('lomie'))), unexpected };
    }, { ids: heroes, variants: PORTRAIT_VARIANTS });
    expect(result.supported).toEqual(expected);
    expect(result.legacy).toBe(true);
    for (const id of heroes) for (const side of ['left', 'right']) {
      const { file, sha256, finals } = sources[id][side];
      const strip = readFileSync(path.join(dir, finals.file));
      expect(strip.toString('ascii', 12, 16)).toBe('VP8L');
      expect(createHash('sha256').update(strip).digest('hex')).toBe(finals.sha256);
      expect(result.urls[id + '/' + side + '/finals'] === 'data:image/webp;base64,' + strip.toString('base64')).toBe(true);
      const bytes = readFileSync(path.join(dir, file));
      expect(bytes.toString('ascii', 12, 16)).toBe('VP8L');
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256);
      expect(result.urls[id + '/' + side] === 'data:image/webp;base64,' + bytes.toString('base64')).toBe(true);
    }
    expect(result.unexpected).toEqual([]);
  });
}
