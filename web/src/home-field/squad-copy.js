export const squadCopy = {
  ru: {
    roles: { control: 'Тактик', defensive: 'Страж', aggressive: 'Штурмовик', balanced: 'Универсал' },
    stats: { health: 'Здоровье', attack: 'Атака', defense: 'Защита', speed: 'Скорость' },
    viewing: 'Просмотр', choosing: 'Выбираем…', failed: 'Не удалось выбрать бойца.',
    sale: 'В продаже', shop: price => `В магазин · ${price} спор`,
    skinStatic: 'С этим обликом поляна будет без анимации.',
    portrait: 'Облик меняет портрет бойца. Характеристики остаются прежними.',
    active: 'Ваш боец', preview: 'Примерка', choose: 'Выбрать', done: 'Готово',
    switchHint: (name, warning) => `Ваш боец — ${name}.${warning ? ' Поляна будет без анимации.' : ''}`,
    hint: 'Нажмите на портрет, чтобы сравнить бойцов', warning: 'С этим бойцом поляна будет без анимации.',
    equipped: 'Надет', locked: 'Закрыт', equip: 'Надеть', owned: 'В наличии',
    empty: 'Нет доступных обликов', retry: 'Не удалось надеть облик. Попробуйте ещё раз.'
  },
  en: {
    roles: { control: 'Tactician', defensive: 'Defender', aggressive: 'Striker', balanced: 'All-rounder' },
    stats: { health: 'Health', attack: 'Attack', defense: 'Defense', speed: 'Speed' },
    viewing: 'Preview', choosing: 'Selecting…', failed: 'Could not select this fighter.',
    sale: 'For sale', shop: price => `Go to shop · ${price} spores`,
    skinStatic: 'The meadow will be still with this skin.',
    portrait: 'A skin changes the fighter’s portrait. Stats stay the same.',
    active: 'Your fighter', preview: 'Preview', choose: 'Select', done: 'Done',
    switchHint: (name, warning) => `${name} is your fighter.${warning ? ' The meadow will be still.' : ''}`,
    hint: 'Choose a fighter to preview', warning: 'The meadow will be still with this fighter.',
    equipped: 'Equipped', locked: 'Locked', equip: 'Equip', owned: 'Owned',
    empty: 'No skins available', retry: 'Couldn’t equip this skin. Try again.'
  }
};
