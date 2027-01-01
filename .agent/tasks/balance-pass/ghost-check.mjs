// Independent check of the solo bot fallback. Run from the Mushroom root with
// node .agent/tasks/balance-pass/ghost-check.mjs > /tmp/ghost-check.json
import { mushrooms, ROUND_INCOME, GHOST_BUDGET_DISCOUNT } from '../../../app/server/game-data.js';
import { createBotGhostSnapshot } from '../../../app/server/services/bot-loadout.js';
import { validateLoadoutItems } from '../../../app/server/services/loadout-utils.js';
import { simulateBattle } from '../../../app/server/services/battle-engine.js';
import { createRunGhostBudgetPlan } from '@microwavedev/backpack-game-core/modules/run';
import assert from 'node:assert/strict';

const samples = 32;
const rounds = {};
function build(id, seed, budget) {
  const snapshot = createBotGhostSnapshot(seed, id, budget);
  const spent = validateLoadoutItems(snapshot.loadout.items, budget + 2).totalCoins;
  assert.ok(spent <= budget + 2);
  return { snapshot, spent };
}
for (const roundNumber of [1, 5, 9]) {
  const budget = ROUND_INCOME.slice(0, roundNumber).reduce((a,b) => a+b, 0);
  const steps = [];
  const heroes = {};
  let reachedLimit = 0, long = 0, wins = 0, costLeft = 0, costRight = 0;
  for (const { id:a } of mushrooms) {
    const row = heroes[a] = { score: 0, n: 0 };
    for (const { id:b } of mushrooms) {
      if (a === b) continue;
      for (let n = 0; n < samples; n++) {
        const seed = ['holdout-v1', roundNumber, a, b, n].join('/');
        const left = build(a, seed+'L', budget);
        const { ghostBudget } = createRunGhostBudgetPlan({
          playerSpent: left.spent, roundNumber, roundIncome: ROUND_INCOME,
          ghostBudgetDiscount: GHOST_BUDGET_DISCOUNT
        });
        const right = build(b, seed+'R', ghostBudget);
        const battle = simulateBattle({left:left.snapshot,right:right.snapshot}, seed);
        const length = battle.events.at(-1).step;
        assert.ok(Number.isInteger(length) && length > 0);
        const score = battle.winnerSide === 'left' ? 1 : battle.winnerSide === 'right' ? 0 : .5;
        steps.push(length);
        wins += score; row.score += score; row.n++;
        costLeft += left.spent; costRight += right.spent;
        if (battle.endReason === 'step_cap') reachedLimit++;
        if (length >= 30) long++;
      }
    }
  }
  steps.sort((a,b)=>a-b);
  const n = steps.length;
  rounds[roundNumber] = { n, wins, costLeft, costRight, long, reachedLimit,
    quantiles: [.5, .9, .99].map(q=>steps[Math.ceil(n*q)-1]), heroes };
}
console.log(JSON.stringify({ samples, rounds }, null, 2));
