import { PNG } from 'pngjs';
import { hash, sceneKey } from '../../app/scripts/lib/scenes.js';

export function sample(seq, color = 0, state = 'hero.png', width = 2) {
  const frame = new PNG({ width, height: 2 });
  frame.data[0] = color;
  const png = PNG.sync.write(frame);
  const viewport = { width: 2, height: 2 };
  const conditions = { state, scenario: 'solo', language: 'ru', dpr: 1, ...viewport };
  const meta = { seq, schema: 1, conditions, key: sceneKey(conditions), description: 'Hero',
    screenshot: state, sha: hash(png), brokenImages: [], overflowX: false, rawStatusTokens: [],
    pixels: { width, height: 2 }, viewport, testId:'case', retry:1, repeat:0,
    run:'a'.repeat(32), revision:'f'.repeat(40) };
  return [meta,png];
}
