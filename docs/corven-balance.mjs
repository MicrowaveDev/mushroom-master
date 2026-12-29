import assert from 'node:assert/strict';
import { experiment, ids } from './corven-probe.mjs';
import { getMushroomById, getArtifactById, ROUND_INCOME, STARTER_PRESETS, combatArtifacts } from '../app/server/game-data.js';
import { validateLoadoutItems } from '../app/server/services/loadout-utils.js';
import { generateShopOffer } from '../app/server/services/shop-service.js';
import { createRng } from '../app/server/lib/utils.js';

const common = new Set(combatArtifacts.map(a => a.id));
const pairs = {
  A: ['spore_needle', 'bark_plate'],
  B: ['mirrorloop_knot', 'sporeblade'],
  C: ['sporeblade', 'reliquary_bone_buckle'],
  D: ['spore_needle', 'shock_puff'],
  E: ['spore_needle', 'mirrorloop_knot'],
  F: ['spore_needle', 'spore_snow_globe'],
  G: ['shock_puff', 'sporeblade'],
  H: ['shock_puff', 'mirrorloop_knot'],
  I: ['glimmer_cap', 'sporeblade']
};
function piece(artifactId, x, y) {
  const { width, height } = getArtifactById(artifactId);
  return { artifactId, active: true, x, y, width, height };
}
function start(mushroomId, pair) {
  const items = [piece('starter_bag', 0, 0), ...pair.map((id, x) => piece(id, x, 0))];
  assert.equal(validateLoadoutItems(items, 2).totalCoins, 2);
  return { mushroomId, loadout: { items } };
}
const opponents = ids.map(id => start(id, STARTER_PRESETS[id]));
const median = [100, 12, 7, 3];
// Player-specific offers in both rounds (challenge, level 1).
// First fit in the starting bag, no rotations, duplicates, sales or refreshes.
function buy(starting, seed, player) {
  const items = starting.loadout.items.slice();
  let age = 1, coins = 0, spent = 0;
  const history = [];
  for (let round = 1; round <= 2; round++) {
    coins += ROUND_INCOME[round - 1];
    const rng = createRng(seed + ':shop:' + round + ':' + player);
    const { offer, hasBag } = generateShopOffer(rng, 5, age, []);
    age = hasBag ? 1 : age + 1;
    const purchases = [];
    for (const id of offer) {
      const { price, width, height } = getArtifactById(id);
      if (!common.has(id) || price > coins || items.some(item => item.artifactId === id)) continue;
      for (let cell = 0; cell < 9; cell++) {
        const x = cell % 3, y = Math.floor(cell / 3);
        if (x + width > 3 || y + height > 3) continue;
        if (items.slice(1).some(a => x < a.x + a.width && x + width > a.x
          && y < a.y + a.height && y + height > a.y)) continue;
        items.push(piece(id, x, y));
        purchases.push(id);
        coins -= price;
        spent += price;
        break;
      }
    }
    assert.equal(validateLoadoutItems(items, spent + 2).totalCoins, spent + 2);
    history.push({ offer, purchases, coins });
  }
  return { ...starting, loadout: { items }, history, spent };
}
function measure(phase, key, stats, count, shop = false) {
  const [health, attack, speed, defense] = stats;
  const run = experiment(1, 2, { health, attack, speed, defense });
  const hero = ids.includes(key) ? opponents[ids.indexOf(key)] : start('corven', pairs[key]);
  const seed = i => 'cor0c/' + phase + '/' + i;
  const builds = fighter => Array.from({ length: count }, (_, i) =>
    shop ? buy(fighter, seed(i), fighter === hero ? 1 : 2) : fighter);
  const own = builds(hero);
  for (const other of opponents) {
    if (hero === other) continue;
    const rival = builds(other);
    for (const side of ['left', 'right']) {
      let wins = 0, draws = 0, steps = 0, requiem = 0, echo = 0;
      for (let i = 0; i < count; i++) {
        const [left, right] = side === 'left' ? [own[i], rival[i]] : [rival[i], own[i]];
        const input = { left: { ...left, playerId: 1 }, right: { ...right, playerId: 2 } };
        const result = run.fight(input, seed(i));
        wins += Number(result.winnerSide === side);
        draws += Number(!result.winnerSide);
        steps += result.finalStep;
        requiem += Number(run.hits.length > 0);
        echo += run.shields.length;
      }
      const spent = rows => rows.reduce((sum, row) => sum + (row.spent || 0), 0);
      console.log([phase, key, ...stats, shop ? 'shop' : 'start', other.mushroomId, side,
        count, wins, draws, steps, requiem, echo, spent(own), spent(rival)].join(','));
    }
  }
}
const chosen = [75, 15, 6, 4];
assert.deepEqual(getArtifactById('mirrorloop_knot').bonus, { stunChance: 7, speed: 1 });
assert.deepEqual(getArtifactById('sporeblade').bonus, { damage: 3 });
for (const id of ids) {
  const [signature, normal] = STARTER_PRESETS[id];
  assert.ok(getArtifactById(signature).starterOnly && !common.has(signature) && common.has(normal));
}
function example() {
  const [health, attack, speed, defense] = chosen;
  const run = experiment(1, 2, { health, attack, speed, defense });
  const hero = start('corven', pairs.B);
  const lomie = opponents[ids.indexOf('lomie')];
  for (let i = 0; i < 10; i++) {
    const seed = 'cor0c/holdout/' + i;
    const battle = run.fight({ left: { ...hero, playerId: 1 }, right: { ...lomie, playerId: 2 } }, seed);
    const actions = battle.events.filter(e => e.type === 'action');
    console.log(JSON.stringify({ seed, winner: battle.winnerSide,
      hits: actions.filter(e => e.actorSide === 'left').map(e => e.damage),
      stuns: actions.filter(e => e.stunned).map(e => e.step),
      incoming: actions.filter(e => e.actorSide === 'right').map(e => e.damage),
      shop: i === 0 ? [buy(hero, seed, 1).history, buy(lomie, seed, 2).history] : undefined }));
  }
}
if (process.argv.includes('--example')) {
  example();
} else {
  console.log('phase,pair,hp,attack,speed,defense,build,opponent,side,n,wins,draws,steps,requiem,echo,spent,opponentSpent');
  if (process.argv.includes('--grid')) {
    function grid(keys, health, attacks, defenses) {
      for (const key of keys)
        for (const hp of health)
          for (const attack of attacks)
            for (const speed of [5, 6, 7, 8])
              for (const defense of defenses)
                measure('select', key, [hp, attack, speed, defense], 24);
    }
    grid('ABCDEFGH', [85, 90, 95, 100], [12, 13, 14, 15], [1, 2, 3]);
    grid('HGD', [85, 90, 95, 100], [16, 17, 18, 19], [0, 1, 2]);
    grid('BGDH', [70, 75, 80, 85], [12, 13, 14, 15], [4, 5, 6]);
  } else {
    for (const key of ['G', 'I', 'B']) {
      for (const [hp, defense] of [[74, 4], [75, 4], [80, 3], [82, 3], [85, 3], [90, 2], [95, 1]]) {
        measure('refine', key, [hp, 15, key === 'B' ? 6 : 7, defense], 300);
      }
    }
    for (const hp of [73, 75, 77, 85]) measure('check', 'G', [hp, 15, 7, hp === 85 ? 3 : 4], 250);
    const variants = [
      ['A', median], ['D', median], ['B', [75, 15, 6, 4]],
      ['G', [85, 15, 7, 3]], ['G', [75, 15, 7, 4]], ['G', [75, 14, 7, 4]],
      ['G', [75, 15, 5, 4]], ['G', [75, 15, 6, 4]]
    ];
    for (const [key, stats] of variants)
      for (const shop of [false, true]) measure('audit', key, stats, 500, shop);

    for (const shop of [false, true]) {
      measure('holdout', 'B', chosen, 1000, shop);
      measure('holdout', 'G', [75, 15, 7, 4], 1000, shop);
      measure('holdout', 'A', median, 1000, shop);
      for (const id of ids) {
        const { health, attack, speed, defense } = getMushroomById(id).baseStats;
        measure('holdout', id, [health, attack, speed, defense], 250, shop);
      }
    }
  }
}
