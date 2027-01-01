// The server and capture worker must see the same flags even when the
// developer's .env contains other values. Pass only known test variants.
export function fieldFlags(env) {
  return {
    renderer: (env.HOME_FIELD_RENDERER || 'phaser') === 'phaser' ? 'phaser' : 'unsupported',
    flags: {
      roots: env.HOME_FIELD_G2 === 'true',
      pilot: env.HOME_BASE_PILOT === '1',
      enabled: env.HOME_FIELD_ENABLED === 'true',
      fallback: env.HOME_FIELD_FORCE_FALLBACK === 'true'
    }
  };
}

export function selected(name, key, selection = process.env.QA_SCENES) {
  if (!selection) return true;
  const values = selection.split(',');
  return values.includes(name) || (key ? values.includes(key) : values.some(v => /^[a-f0-9]{64}$/.test(v)));
}
