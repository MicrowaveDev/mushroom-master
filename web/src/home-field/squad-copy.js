export const squadCopy = {
  ru: {
    roles: { control: 'Тактик', defensive: 'Страж', aggressive: 'Штурмовик', balanced: 'Универсал' },
    stats: { health: 'Здоровье', attack: 'Атака', defense: 'Защита', speed: 'Скорость' },
    active: 'Ваш боец', preview: 'Примерка', choose: 'Выбрать', done: 'Готово',
    switchHint: (name, warning) => `Ваш боец — ${name}.${warning ? ' При выборе откроется Классика.' : ''}`,
    hint: 'Выберите бойца для примерки', warning: 'На поляне этого бойца пока нет. Откроется Классика.',
    equipped: 'Надет', locked: 'Закрыт', equip: 'Надеть', owned: 'В наличии',
    empty: 'Нет доступных обликов', retry: 'Не удалось надеть облик. Попробуйте ещё раз.'
  },
  en: {
    roles: { control: 'Tactician', defensive: 'Defender', aggressive: 'Striker', balanced: 'All-rounder' },
    stats: { health: 'Health', attack: 'Attack', defense: 'Defense', speed: 'Speed' },
    active: 'Your fighter', preview: 'Preview', choose: 'Select', done: 'Done',
    switchHint: (name, warning) => `${name} is your fighter.${warning ? ' Selecting opens Classic.' : ''}`,
    hint: 'Choose a fighter to preview', warning: 'This fighter can’t enter the meadow yet. Classic will open.',
    equipped: 'Equipped', locked: 'Locked', equip: 'Equip', owned: 'Owned',
    empty: 'No skins available', retry: 'Couldn’t equip this skin. Try again.'
  }
};
