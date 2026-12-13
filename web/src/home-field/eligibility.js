const development = import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test';
export const playground = development && new URLSearchParams(window.location.search).get('field') === '1';
const pilot = import.meta.env?.MODE === 'closed-pilot' || import.meta.env?.MODE === 'home-field-test';
export const fieldBuild = development || pilot;
const build = { pilot, playground };

// All pilot surfaces share this boundary. Only the explicit local playground
// overrides the server enable flag. It never overrides rollback or hero safety.
export function fieldMode(bootstrap, flags = build) {
  const config = bootstrap?.homeField;
  if (!flags.playground && !flags.pilot) return 'classic';
  if (config?.forceFallback) return 'forced';
  if (!flags.playground && config?.enabled !== true) return 'classic';
  if (config?.renderer !== 'phaser') return 'classic';
  const id = bootstrap.activeCharacterId || bootstrap.activeMushroomId;
  const roster = bootstrap.characters || bootstrap.mushrooms;
  if (id && (id !== 'thalla' || !Array.isArray(roster) || !roster.some(hero => hero?.id === id))) {
    return 'classic';
  }
  return 'field';
}

export function presentation(state, flags = build) {
  const ready = !!(state.sessionKey && state.bootstrapReady && state.bootstrap?.player?.id);
  const mode = ready ? fieldMode(state.bootstrap, flags) : 'classic';
  const canOpen = mode === 'field';
  const immersive = canOpen && !state.classicHome;
  const entry = !state.classicHome && !state.bootstrapReady && !state.bootstrap?.homeField?.forceFallback &&
    !!(flags.pilot || flags.playground);
  return { mode, canOpen, immersive, entry };
}

export function fallback(reason) {
  console.warn('home_field_fallback', { reason });
}
