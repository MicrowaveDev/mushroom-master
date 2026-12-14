import { computeLevel } from '../../../app/server/lib/utils.js';
import { getEligibleCharacterItems } from '../../../app/server/game-data.js';

for (const reward of [5, 15]) {
  const {level} = computeLevel(reward * 70);
  console.log({reward, level, eligible: getEligibleCharacterItems('thalla', level).map(i => i.id)});
}
