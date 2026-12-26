const sporeForms = { one: 'спора', few: 'споры', many: 'спор' };
const plural = new Intl.PluralRules('ru');

export function framePrice(amount, lang) {
  return amount + ' ' + (lang === 'ru' ? sporeForms[plural.select(amount)] : 'Spore');
}

export const frameCopy = {
  ru: {
    title: 'Рамка окна итогов', win: 'Победа', loss: 'Поражение', saved: 'Установлено',
    preview: 'Примерка', only: 'Только примерка', free: 'Бесплатно', owned: 'Куплено',
    apply: 'Установить', buy: 'Проверить цену', topup: 'Пополнить споры', separate: 'Покупка не меняет рамку. Установите её отдельно.', confirm: 'Подтвердить покупку', claim: 'Получить бесплатно',
    balance: 'Баланс', left: 'Останется', short: 'Не хватает', cost: 'Цена',
    changed: 'Цена изменилась. Проверьте новое предложение.', failed: 'Покупка не подтверждена.',
    refused: 'Не удалось применить рамку.', unavailable: 'Рамка недоступна.',
    missing: 'Рисунок не загрузился.', retry: 'Проверить ещё раз', stale: 'Не удалось проверить выбор и баланс.'
  },
  en: {
    title: 'Results window frame', win: 'Victory', loss: 'Defeat', saved: 'Equipped',
    preview: 'Preview', only: 'Preview only', free: 'Free', owned: 'Purchased',
    apply: 'Equip', buy: 'Check price', topup: 'Top up Spore', separate: 'Buying does not change your frame. Equip it separately.', confirm: 'Confirm purchase', claim: 'Get for free',
    balance: 'Balance', left: 'Remaining', short: 'Short by', cost: 'Price',
    changed: 'Price changed. Review the new offer.', failed: 'Purchase not confirmed.',
    refused: 'Could not apply frame.', unavailable: 'Frame unavailable.',
    missing: 'Artwork unavailable.', retry: 'Check again', stale: 'Could not verify selection and balance.'
  }
};

export function frameStatus(item, saved, lang) {
  const labels = frameCopy[lang];
  if (saved) return '✓ ' + labels.saved;
  if (item?.access === 'default') return labels.free;
  if (item?.owned) return labels.owned;
  if (item?.canAcquire && Number.isSafeInteger(item.price) && item.price >= 0) return item.price === 0 ? labels.free : framePrice(item.price, lang);
  return labels.only;
}
