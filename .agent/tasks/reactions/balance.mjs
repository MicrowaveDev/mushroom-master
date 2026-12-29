// Reproducible pilot probe. Run from the Mushroom root with node .agent/tasks/reactions/balance.mjs.
import assert from 'node:assert/strict';
import { selectReaction } from '@microwavedev/backpack-game-core/modules/battle';
import { mushrooms, getStarterPreset } from '../../../app/server/game-data.js';
import { createRng } from '../../../app/server/lib/utils.js';
import { createBotGhostSnapshot } from '../../../app/server/services/bot-loadout.js';
import { simulateBattle } from '../../../app/server/services/battle-engine.js';

const results = {};
const counts = { stun: 0, cap: 0, block: 0, ties: 0 };
function observe(group, mode, base, outcome, offered) {
  const stat = (results[group] ??= {})[mode] ??= { n: 0, offered: 0, flips: 0, gain: 0 };
  stat.n++;
  stat.offered += Number(offered);
  stat.flips += Number(base !== outcome);
  stat.gain += Number(outcome === 'left') - Number(base === 'left');
}

function snapshot(m, seed, budget) {
  const data = budget ? createBotGhostSnapshot(seed, m.id, budget)
    : { mushroomId: m.id, loadout: { items: getStarterPreset(m.id) } };
  return { ...data, playerId: seed };
}

const trials = 40;
for (const [phase, budget] of [['start', 0], ['mid', 18], ['late', 40]]) {
  for (const a of mushrooms) for (const b of mushrooms) for (let i = 0; i < trials; i++) {
    const seed = [phase, a.id, b.id, i].join('-');
    const pair = { left: snapshot(a, seed+'-a', budget), right: snapshot(b, seed+'-b', budget) };
    const battle = simulateBattle(pair, seed);
    const events = battle.events;
    assert.deepEqual(simulateBattle(pair, seed, undefined), battle);
    const tie = createRng('tie-'+seed)() < .5 ? 'left' : 'right';
    const base = battle.winnerSide || tie;
    const groups = ['all', phase, a.id, phase+'/'+a.id];
    if (a.id === b.id) groups.push('mirror');
    if (!battle.winnerSide) counts.ties++;
    if (events.some(e=>e.stunned)) counts.stun++;
    if (events.some(e=>e.blockedDamage>0)) counts.block++;
    if (battle.endReason === 'step_cap') counts.cap++;
    const preferred = selectReaction(events, {}, createRng('draw-'+seed));
    const outcomes = {};
    for (const kind of ['attack', 'dodge']) {
      const history = { [kind === 'attack' ? 'dodge' : 'attack']: { count: 1 } };
      const window = selectReaction(events, history, createRng('draw-'+seed));
      if (window?.kind === kind) {
        const updated = simulateBattle(pair, seed, window);
        const j = window.eventIndex;
        assert.deepEqual(updated.events.slice(0,j), events.slice(0,j));
        assert.equal(updated.events[j].reaction.kind,kind);
        assert.equal(updated.events[j].blockedDamage, events[j].blockedDamage);
        assert.equal(updated.events[j].damage, events[j].damage + (kind==='attack' ? 1 : -1));
        outcomes[kind] = updated.winnerSide || tie;
      }
      for (const group of groups) observe(group,kind,base,outcomes[kind] ?? base,!!outcomes[kind]);
    }
    for (const group of groups) observe(group,'pilot',base, outcomes[preferred?.kind] ?? base,!!preferred);
  }
}
console.log(JSON.stringify({ trials, counts, results },null,2));
