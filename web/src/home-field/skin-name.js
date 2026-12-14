// Keep authored catalog names. Only replace the numbered placeholders for Thalla.
const titles = {
  1: { ru: 'Солнечный день', en: 'Sunny Day' },
  2: { ru: 'Звёздная пыль', en: 'Stardust' }
};

export function skinName(heroId, portrait, lang) {
  const name = portrait?.name;
  const label = typeof name === 'string' ? name : name?.[lang] || name?.en;
  if (heroId !== 'thalla' || !/^(Вариант|Variant) [12]$/.test(label)) return label;
  return titles[portrait.id]?.[lang] || label;
}
