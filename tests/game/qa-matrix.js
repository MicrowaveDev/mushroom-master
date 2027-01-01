export const steps = {
  hero: 'Thalla selected at first entry before confirmation',
  workshop: 'First purchase guidance and round one backpack',
  arena: 'First round replay on the arena',
  meadow: 'Roots with mushroom prompt and round two saved',
  awake: 'Opened mushroom after contact with round two saved'
};
export const matrix = ['ru', 'en'].flatMap(lang =>
  [[375,667],[1280,800]].map(([width,height]) => ({ lang, width, height, prefix: lang + '-' + width })));
// Only this matrix is exhaustive. Other specs may have opt-in or dynamic
// fixtures. Never infer their retirement from observed runs.
export const catalog = matrix.flatMap(({prefix, lang, width, height}) =>
  Object.keys(steps).map(step => ({
    state: prefix + '-' + step + '.png', language: lang, width, height,
    project: 'default', browser: 'chromium', dpr: 1, theme: 'light', touch: false,
    motion: 'normal', fixture: 'thalla-tutorial', mode: 'viewport',
    renderer: 'phaser', estate: false, fieldOverride: false,
    flags: { enabled: true, roots: true, fallback: false, pilot: false },
    field: ['awake','meadow'].includes(step) ? 'stage' : 'none'
  })));

export function retiredScenes(rows) {
  return rows.filter(({conditions:c}) => c.scenario === 'solo-journey' &&
    !catalog.some(entry => Object.entries(entry).every(([k,v]) => k === 'flags'
      ? Object.entries(v).every(([flag, value]) => c.flags?.[flag] === value)
      : c[k] === v)))
    .map(row => row.key);
}
