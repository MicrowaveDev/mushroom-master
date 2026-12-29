// COR-0B. Run from Mushroom root with Node 22.
import assert from 'node:assert/strict';
import { experiment, ids, starter } from './corven-probe.mjs';
import { combatArtifacts, getArtifactById, ROUND_INCOME, STARTER_PRESETS } from '../app/server/game-data.js';
import { validateLoadoutItems } from '../app/server/services/loadout-utils.js';

const run = experiment(1, 2);
const extra = ['mirrorfloor_shard', 'green_star_sight', 'glimmer_cap',
  'bubbling_grot_bomb', 'porcelain_mold_mask', 'body_memory_splinter'];
const pool = combatArtifacts.filter(a => a.price === 1 && a.width === 1 && a.height === 1
  && !extra.includes(a.id)).map(a => a.id);
const pairs = pool.flatMap((id, i) => pool.slice(i + 1).map(other => [id, other]));
const control = pairs.find(p => p.every(id => starter.includes(id)));
assert.deepEqual(control, starter);
assert.ok(extra.every(id => combatArtifacts.includes(getArtifactById(id))));

function fighter(mushroomId, pair, late) {
  const equipment = [...pair, ...(late ? extra : [])];
  assert.equal(new Set(equipment).size, equipment.length);
  const items = ['starter_bag', ...equipment].map((artifactId, i) => {
    const { width, height } = getArtifactById(artifactId);
    if (i) assert.equal(width * height, 1);
    const cell = Math.max(0, i - 1);
    return { artifactId, active: true, x: cell % 3, y: Math.floor(cell / 3), width, height };
  });
  const budget = 2 + ROUND_INCOME[0] + (late ? ROUND_INCOME[1] : 0);
  assert.equal(validateLoadoutItems(items, budget).totalCoins, late ? 11 : 2);
  return { mushroomId, loadout: { items } };
}

function measure(pair, phase, count) {
  const rates = [];
  for (const late of [false, true]) {
    const hero = fighter('corven', pair, late);
    for (const id of ids) {
      const other = fighter(id, STARTER_PRESETS[id], late);
      let total = 0;
      for (const side of ['left', 'right']) {
        const [left, right] = side === 'left' ? [hero, other] : [other, hero];
        const input = { left: { ...left, playerId: 1 }, right: { ...right, playerId: 2 } };
        let wins = 0, draws = 0, steps = 0, requiem = 0, echo = 0;
        for (let i = 0; i < count; i++) {
          const result = run.fight(input, 'cor0b/' + phase + '/' + i);
          wins += Number(result.winnerSide === side);
          draws += Number(!result.winnerSide);
          steps += result.finalStep;
          requiem += Number(run.hits.length > 0);
          echo += run.shields.length;
        }
        total += wins;
        console.log([phase, ...pair, late ? 'late' : 'start', id, side, count, wins, draws,
          steps, requiem, echo].join(','));
      }
      rates.push(total / (2 * count));
    }
  }
  const score = Math.sqrt(rates.reduce((s, p) => s + (p - 0.5) ** 2, 0) / rates.length);
  return { pair, rates, score };
}

console.log('phase,item1,item2,build,opponent,side,n,wins,draws,steps,requiemFights,echoFights');
const results = pairs.map(pair => measure(pair, 'select', 64));
const base = results.find(r => r.pair === control);
const capped = results.filter(r => ['thalla', 'morra'].every(id =>
  r.rates[ids.indexOf(id)] <= base.rates[ids.indexOf(id)]));
const breakthrough = results.filter(r => ['lomie', 'axilin', 'kirt'].every(id =>
  r.rates[ids.indexOf(id)] > 0));
const best = rows => rows.slice().sort((a, b) => a.score - b.score)[0].pair;
for (const pair of new Set([control, best(capped), best(breakthrough)])) {
  measure(pair, 'check', 500);
}

// Follow-up after a small cap overrun on check. Compare on fresh seeds.
const margin = capped.filter(r => ['thalla', 'morra'].every(id =>
  r.rates[ids.indexOf(id)] <= base.rates[ids.indexOf(id)] - 0.05));
for (const pair of new Set([control, best(capped), best(margin)])) {
  measure(pair, 'audit', 500);
}
