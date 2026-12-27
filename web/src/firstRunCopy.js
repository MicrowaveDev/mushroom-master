const copy = {
  ru: {
    home: 'Домой на поляну',
    title: 'Итог забега',
    buy: 'Нажми на товар, чтобы купить',
    battle: 'Бой идёт сам. Урон виден над целью. Попробуй паузу или смени скорость.',
    rewards: 'Мицелий повышает уровень героя. В мастерской выбери предмет для следующего боя.',
    dismiss: 'Понятно'
  },
  en: {
    home: 'Home to the meadow',
    title: 'Run recap',
    buy: 'Tap an item to buy it',
    battle: 'Fighters attack automatically. Damage appears above the target. Pause or change speed below.',
    rewards: 'Mycelium raises your hero’s level. Pick an item in the workshop for the next fight.',
    dismiss: 'Got it'
  }
};

export function firstRunCopy(lang) {
  return copy[lang] || copy.en;
}
