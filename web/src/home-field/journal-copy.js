import { getRunAchievementById } from '../../../app/shared/run-achievements.js';
import { seasonLevels } from '../../../app/shared/season-levels.js';

const forms = {
  ru: { one: 'очко', few: 'очка', many: 'очков', other: 'очка' },
  en: { one: 'point', other: 'points' }
};

export function journalCopy(language) {
  const lang = language === 'ru' ? 'ru' : 'en';
  const rules = new Intl.PluralRules(lang);
  const points = n => `${n} ${forms[lang][rules.select(n)]}`;
  const ru = lang === 'ru';
  const rank = id => seasonLevels.find(level => level.id === id)?.name[lang];
  return {
    points,
    noBattles: ru ? 'Боёв пока нет' : 'No battles yet',
    empty: ru ? 'История пока пуста' : 'No runs yet',
    firstRun: ru ? 'Здесь появится итог первого завершённого забега.' : 'Your first completed run will appear here.',
    noMatches: ru ? 'Нет игр в этом режиме' : 'No runs in this mode',
    changeFilter: ru ? 'Выберите другой режим или все игры.' : 'Choose another mode or all games.',
    condition(id) {
      const c = getRunAchievementById(id)?.criteria;
      if (!c) return '';
      return [
        c.seasonLevel && (ru ? 'Ранг «' + rank(c.seasonLevel) + '»' : rank(c.seasonLevel) + ' rank'),
        c.minSeasonLevel && (ru ? 'От ранга «' + rank(c.minSeasonLevel) + '»' : rank(c.minSeasonLevel) + ' rank or higher'),
        c.minRounds && (ru ? 'Раундов ≥ ' : 'Rounds ≥ ') + c.minRounds,
        c.minWins && (ru ? 'Побед ≥ ' : 'Wins ≥ ') + c.minWins,
        c.maxLosses && (ru ? 'Поражений ≤ ' : 'Losses ≤ ') + c.maxLosses,
        c.minWinRate && (ru ? 'Доля побед ≥ ' : 'Win rate ≥ ') + c.minWinRate + '%',
        c.lastOutcome === 'win' && (ru ? 'Победа в последнем бою' : 'Win the last fight'),
        c.endReason === 'max_rounds' && (ru ? 'Пройти все раунды' : 'Finish all rounds'),
        c.endReason === 'max_losses' && (ru ? 'Исчерпать все жизни' : 'Run out of lives'),
        c.minSeasonPoints && (ru ? 'Очков сезона ≥ ' : 'Season points ≥ ') + c.minSeasonPoints
      ].filter(Boolean).join(' · ');
    },
    share: lang === 'ru' ? 'Поделиться' : 'Share',
    theme: lang === 'ru' ? 'О сезоне' : 'About the season',
    next: (n, rank) => lang === 'ru' ? `До ранга «${rank}» — ${points(n)}` : `${points(n)} to ${rank}`
  };
}
