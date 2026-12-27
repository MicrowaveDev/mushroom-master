const copy = {
  ru: {
    toWorkshop: 'В мастерскую', toRecap: 'К итогам забега', of: 'из', backToRewards: 'К наградам',
    home: 'Домой на поляну',
    title: 'Итог забега',
    buy: 'Нажми на товар, чтобы купить',
    battle: 'Бой идёт сам. Урон виден над целью. Попробуй паузу или смени скорость.',
    rewards: 'Мицелий повышает уровень героя.',
    round: 'Итог раунда',
    ended: 'Забег завершён',
    dismiss: 'Понятно'
  },
  en: {
    toWorkshop: 'To workshop', toRecap: 'Run recap', of: 'of', backToRewards: 'Rewards',
    home: 'Home to the meadow',
    title: 'Run recap',
    buy: 'Tap an item to buy it',
    battle: 'Fighters attack automatically. Damage appears above the target. Pause or change speed below.',
    rewards: 'Mycelium raises your hero’s level.',
    round: 'Round result',
    ended: 'Run ended',
    dismiss: 'Got it'
  }
};

export function firstRunCopy(lang) {
  return copy[lang] || copy.en;
}
