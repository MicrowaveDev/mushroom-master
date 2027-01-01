import {
  createMushroomBattleEnginePort,
  randomInt,
  shuffleWithRng
} from '@microwavedev/backpack-game-core/server/ports/mushroom/gameplay';
import {
  getArtifactById,
  getMushroomById,
  MAX_STUN_CHANCE,
  STEP_CAP
} from '../game-data.js';
import { createRng } from '../lib/utils.js';
import { buildArtifactSummary } from './loadout-utils.js';

const battleEnginePort = createMushroomBattleEnginePort({
  getArtifactById,
  getMushroomById,
  buildArtifactSummary,
  createRng,
  stepCap: STEP_CAP,
  // Every three steps from step 16, bypass another tenth of permanent
  // defense remaining after penetration. Temporary shields still work.
  armorWear(step, defense) {
    const tenths = Math.min(10, Math.max(0, Math.ceil((step - 15) / 3)));
    return Math.floor(defense * tenths / 10);
  },
  maxStunChance: MAX_STUN_CHANCE
});

export { randomInt, shuffleWithRng };

export const {
  simulateBattle
} = battleEnginePort;
