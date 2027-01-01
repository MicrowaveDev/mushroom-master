// Capture the effective bootstrap when a test explicitly exercises a
// different presentation. Never copy profile or session data to metadata.
const presentations = new WeakMap();

export function overrideField(page, config, patch) {
  Object.assign(config, patch);
  if (!config.roots) delete config.roots;
  presentations.set(page, {
    roots: config.roots === true,
    enabled: config.enabled === true,
    fallback: config.forceFallback === true,
    renderer: config.renderer
  });
}

export function fieldFlags(env, page) {
  const field = presentations.get(page);
  return {
    renderer: (field?.renderer ?? (env.HOME_FIELD_RENDERER || 'phaser')) === 'phaser' ? 'phaser' : 'unsupported',
    flags: {
      roots: field?.roots ?? (env.HOME_FIELD_G2 || 'true') === 'true',
      pilot: env.HOME_BASE_PILOT === '1',
      enabled: field?.enabled ?? (env.HOME_FIELD_ENABLED || 'true') === 'true',
      fallback: field?.fallback ?? env.HOME_FIELD_FORCE_FALLBACK === 'true'
    }
  };
}

export function selected(name, key, selection = process.env.QA_SCENES) {
  if (!selection) return true;
  const values = selection.split(',');
  return values.includes(name) || (key ? values.includes(key) : values.some(v => /^[a-f0-9]{64}$/.test(v)));
}
