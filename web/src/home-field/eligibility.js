const development = import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test';
export const playground = development && new URLSearchParams(window.location.search).get('field') === '1';
const pilot = import.meta.env?.MODE === 'closed-pilot' || import.meta.env?.MODE === 'home-field-test';
const build = { pilot, playground };
const released = import.meta.env?.FIELD_SHEETS || [];

export function fieldSheet(bootstrap, flags = build) {
  const id = bootstrap.activeCharacterId ?? bootstrap.activeMushroomId;
  const roster = bootstrap.characters ?? bootstrap.mushrooms;
  if (typeof id !== 'string' || !Array.isArray(roster) || !roster.some(hero => hero?.id === id) ||
      (bootstrap.activeMushroomId != null && bootstrap.activeMushroomId !== id)) return null;
  const progress = bootstrap.progression?.[id];
  if ((progress?.characterId != null && progress.characterId !== id) ||
      (progress?.mushroomId != null && progress.mushroomId !== id)) return null;
  const exception = (!import.meta.env?.PROD || pilot) && (flags.pilot || flags.playground);
  const portraitId = progress?.activePortrait ?? progress?.portraitId ?? (exception ? 'default' : null);
  if (typeof portraitId !== 'string' || (progress?.portraitId != null && portraitId !== progress.portraitId)) return null;
  // The closed exception predates skin-specific field art. Known portrait
  // changes there leave the same B3 scene mounted.
  if (exception) {
    const known = Array.isArray(progress?.portraits) && progress.portraits.some(p => p?.id === portraitId);
    if (id !== 'thalla' || (portraitId !== 'default' && !known)) return null;
    return { id, pilot: true, key: 'thalla-draft', width: 48, visibleHeight: 56, footY: 62 };
  }
  const sheet = released.find(row => row.id === id && row.portraitId === portraitId);
  return sheet ? { ...sheet, key: 'field-' + id + '-' + portraitId, width: 64 } : null;
}

export function fieldMode(bootstrap, flags = build) {
  const config = bootstrap?.homeField;
  if (config?.forceFallback) return 'forced';
  if (!flags.playground && config?.enabled !== true) return 'classic';
  if (config?.renderer !== 'phaser') return 'classic';
  if ((bootstrap.activeCharacterId ?? bootstrap.activeMushroomId) != null && !fieldSheet(bootstrap, flags)) return 'classic';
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
