import path from 'node:path';
import { test, expect } from '@playwright/test';
import { build } from 'vite';
import { repoRoot } from '../../app/shared/repo-root.js';

// Keep the expected orientations independent of the registry. A new approved
// view must change both, and must never enable a partially supported pairing.
const heroes = ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar'];
const approved = ['thalla/lomie'];

for (const mode of ['production', 'closed-pilot', 'home-field-test']) {
  test('[Req 13-E, 15-L] ' + mode + ' loads only complete, approved arena pairs', async ({ page }) => {
    // Bundle only the real loader and its PNG imports, without a test hook in the game.
    const [bundle] = await build({
      root: repoRoot, configFile: false, publicDir: false, mode, logLevel: 'error',
      build: {
        write: false,
        lib: { entry: path.join(repoRoot, 'web/src/home-field/arena-sheets.js'), name: 'arena', formats: ['iife'] }
      }
    });
    await page.addScriptTag({ content: bundle.output[0].code });
    const result = await page.evaluate(async ids => {
      const snapshot = characterId => ({ characterId, portraitId: 'default' });
      const load = (left, right) => window.arena.loadArenaSheets({ left, right });
      const supported = [];
      for (const left of ids) {
        for (const right of ids) {
          if (await load(snapshot(left), snapshot(right))) supported.push(left + '/' + right);
        }
      }
      // Legacy replays may have only mushroomId and activePortrait. A known
      // alias alone is valid, but contradictory fields cannot identify a pair.
      const legacy = mushroomId => ({ mushroomId, activePortrait: 'default' });
      const invalid = [
        [snapshot('unknown'), snapshot('lomie')],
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
      return { supported, legacy: !!(await load(legacy('thalla'), legacy('lomie'))), unexpected };
    }, heroes);
    expect(result.supported).toEqual(mode === 'production' ? [] : approved);
    expect(result.legacy).toBe(mode !== 'production');
    expect(result.unexpected).toEqual([]);
  });
}
