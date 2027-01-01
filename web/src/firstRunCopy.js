const copy = {
  ru: {
    toWorkshop: 'В мастерскую', toRecap: 'К итогам забега', of: 'из', backToRewards: 'К наградам',
    title: 'Итог забега',
    buy: 'Нажми на товар, чтобы купить',
    rewards: 'Мицелий повышает уровень героя.',
    round: 'Итог раунда',
    ended: 'Забег завершён',
    dismiss: 'Понятно'
  },
  en: {
    toWorkshop: 'To workshop', toRecap: 'Run recap', of: 'of', backToRewards: 'Rewards',
    title: 'Run recap',
    buy: 'Tap an item to buy it',
    rewards: 'Mycelium raises your hero’s level.',
    round: 'Round result',
    ended: 'Run ended',
    dismiss: 'Got it'
  }
};

export function firstRunCopy(lang) {
  return copy[lang] || copy.en;
}
