const copy = {
  ru: {
    toWorkshop: 'В мастерскую', toRecap: 'К итогам забега', of: 'из', backToRewards: 'К наградам',
    title: 'Итог забега',
    buy: 'Нажми на товар, чтобы купить',
    reaction: 'Урон виден над целью. При замедлении повтори три стрелки. На ×4 и ×8 — автобой.',
    battle: 'Бой идёт сам. Урон виден над целью. Для 1× нажми выбранную скорость ещё раз.',
    rewards: 'Мицелий повышает уровень героя.',
    round: 'Итог раунда',
    ended: 'Забег завершён',
    dismiss: 'Понятно'
  },
  en: {
    toWorkshop: 'To workshop', toRecap: 'Run recap', of: 'of', backToRewards: 'Rewards',
    title: 'Run recap',
    buy: 'Tap an item to buy it',
    reaction: 'Damage appears above the target. When time slows, follow three arrows. 4× and 8× skip reactions.',
    battle: 'Fighters attack automatically. Damage appears above the target. Tap the selected speed again for 1×.',
    rewards: 'Mycelium raises your hero’s level.',
    round: 'Round result',
    ended: 'Run ended',
    dismiss: 'Got it'
  }
};

export function firstRunCopy(lang) {
  return copy[lang] || copy.en;
}
