const development = import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test';
export const playground = development && new URLSearchParams(window.location.search).get('field') === '1';
const pilot = import.meta.env?.MODE === 'closed-pilot' || import.meta.env?.MODE === 'home-field-test';
const build = { pilot, playground };
const localOverrides = !import.meta.env?.PROD || import.meta.env?.MODE === 'home-field-test';
const released = import.meta.env?.FIELD_SHEETS || [];

export function fieldSheet(bootstrap, flags = build) {
  const id = bootstrap.activeCharacterId ?? bootstrap.activeMushroomId;
  const roster = bootstrap.characters ?? bootstrap.mushrooms;
  if (typeof id !== 'string' || !Array.isArray(roster) || !roster.some(hero => hero?.id === id) ||
      (bootstrap.activeMushroomId != null && bootstrap.activeMushroomId !== id)) return null;
  const progress = bootstrap.progression?.[id];
  if ((progress?.characterId != null && progress.characterId !== id) ||
      (progress?.mushroomId != null && progress.mushroomId !== id)) return null;
  const exception = pilot || (localOverrides && (flags.pilot || flags.playground));
  const portraitId = progress?.activePortrait ?? progress?.portraitId ?? (exception ? 'default' : null);
  if (typeof portraitId !== 'string' || (progress?.portraitId != null && portraitId !== progress.portraitId)) return null;
  if (portraitId !== 'default' && (!portraitId || !Array.isArray(progress?.portraits) ||
      !progress.portraits.some(p => p?.id === portraitId))) return null;
  if (exception) {
    if (id !== 'thalla') return null;
    return { id, pilot: true, key: 'thalla-draft', width: 48, visibleHeight: 56, footY: 62 };
  }
  const find = look => released.find(row => row.id === id && row.portraitId === look);
  const sheet = find(portraitId) ?? find('default');
  return sheet ? { ...sheet, key: 'field-' + id + '-' + sheet.portraitId, width: 64 } : null;
}

export function fieldMode(bootstrap, flags = build) {
  const config = bootstrap?.homeField;
  if (config?.forceFallback) return 'forced';
  if (!(localOverrides && flags.playground) && config?.enabled !== true) return 'static';
  if (config?.renderer !== 'phaser') return 'static';
  if ((bootstrap.activeCharacterId ?? bootstrap.activeMushroomId) != null && !fieldSheet(bootstrap, flags)) return 'static';
  return 'field';
}

// Preview the exact change the server will return, leaving the live scene alone.
export function usesStaticMeadow(bootstrap, id, portraitId) {
  if (!id || id !== (bootstrap.activeCharacterId ?? bootstrap.activeMushroomId) || !portraitId) return false;
  const progress = bootstrap.progression?.[id];
  if (portraitId === (progress?.activePortrait ?? progress?.portraitId)) return false;
  return fieldMode({
    ...bootstrap,
    progression: { ...bootstrap.progression, [id]: { ...progress, activePortrait: portraitId, portraitId } }
  }) !== 'field';
}

export function fallback(reason) {
  console.warn('home_field_fallback', { reason });
}
