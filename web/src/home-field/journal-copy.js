const forms = {
  ru: { one: 'очко', few: 'очка', many: 'очков', other: 'очка' },
  en: { one: 'point', other: 'points' }
};

export function journalCopy(language) {
  const lang = language === 'ru' ? 'ru' : 'en';
  const rules = new Intl.PluralRules(lang);
  const points = n => `${n} ${forms[lang][rules.select(n)]}`;
  return {
    points,
    share: lang === 'ru' ? 'Поделиться' : 'Share',
    theme: lang === 'ru' ? 'О сезоне' : 'About the season',
    next: (n, rank) => lang === 'ru' ? `До ранга «${rank}» — ${points(n)}` : `${points(n)} to ${rank}`
  };
}
