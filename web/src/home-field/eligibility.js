const development = import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test';
export const playground = development && new URLSearchParams(window.location.search).get('field') === '1';
const pilot = import.meta.env?.MODE === 'closed-pilot' || import.meta.env?.MODE === 'home-field-test';
export const fieldBuild = development || pilot;

export function fieldMode(bootstrap) {
  const config = bootstrap?.homeField;
  if (!playground && !pilot) return 'classic';
  if (config?.forceFallback) return 'forced';
  if (!playground && config?.enabled !== true) return 'classic';
  if (config?.renderer !== 'phaser') return 'classic';
  if (playground) return 'field';
  // The build plugin pins the only approved pilot sheet. No roster-wide opt-in.
  const id = bootstrap.activeCharacterId || bootstrap.activeMushroomId;
  if (id && (id !== 'thalla' || !(bootstrap.characters || bootstrap.mushrooms)?.some(hero => hero.id === id))) {
    return 'classic';
  }
  return 'field';
}

export function fallback(reason) {
  console.warn('home_field_fallback', { reason });
}
