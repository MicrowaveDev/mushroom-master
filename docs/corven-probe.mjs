// COR-0 only. Run from Mushroom root with Node 22. No application registrations.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { getArtifactById, getMushroomById, MAX_STUN_CHANCE, STEP_CAP, STARTER_PRESETS,
  mushrooms } from '../app/server/game-data.js';
import { simulateBattle } from '../app/server/services/battle-engine.js';
import { buildArtifactSummary } from '../app/server/services/loadout-utils.js';
import { createRng } from '../app/server/lib/utils.js';

// Copy only the adapter, resolving its dependencies through public exports.
// Preserve every original hook, including the armor reset on damage.
const source = readFileSync('vendor/backpack-game-core/src/server/ports/mushroom/gameplay/battle-engine.js', 'utf8');
const core = '@microwavedev/backpack-game-core';
let copy = source.replace('../../../../shared/rng.js', core + '/server/ports/mushroom/gameplay')
  .replaceAll(/\.\.\/\.\.\/\.\.\/\.\.\/modules\/battle\/[\w-]+\.js/g, core + '/modules/battle');
for (const hook of ['prepareAction', 'afterDamageApplied', 'afterSkip']) {
  const pattern = new RegExp(hook + ': (\\w+),');
  assert.match(copy, pattern);
  copy = copy.replace(pattern, hook + ': ctx => { $1(ctx); options.probe.' + hook + '(ctx); },');
}
mkdirSync('tmp', { recursive: true });
const dir = mkdtempSync('tmp/corven-');
async function loadPort() {
  try {
    const file = dir + '/engine.mjs';
    writeFileSync(file, copy);
    return (await import(pathToFileURL(file))).createMushroomBattleEnginePort;
  } finally {
    rmSync(dir, { recursive: true });
  }
}
const createPort = await loadPort();
const ids = mushrooms.map(m => m.id);
assert.deepEqual(ids, ['thalla', 'lomie', 'axilin', 'kirt', 'morra', 'dalamar']);
const baseStats = { health: 100, attack: 12, speed: 7, defense: 3 };
for (const [stat, value] of Object.entries(baseStats)) {
  const sorted = mushrooms.map(m => m.baseStats[stat]).sort((a, b) => a - b);
  assert.equal(value, Math.round((sorted[2] + sorted[3]) / 2));
}
const corven = { id: 'corven', name: { en: 'Corven' }, baseStats };
const starter = ['spore_needle', 'bark_plate'];
assert.deepEqual(starter.map(id => getArtifactById(id).price), [1, 1]);
const extra = ['sporeblade', 'shock_puff', 'mirrorfloor_shard', 'green_star_sight', 'glimmer_cap', 'moss_ring'];
const isCorven = fighter => fighter.mushroomId === corven.id;
const low = fighter => 2 * fighter.currentHealth <= fighter.maxHealth;

function experiment(power, armor, stats = baseStats) {
  const hits = [];
  const shields = [];
  const blocks = [];
  const probe = {
    prepareAction({ attacker, defender, action }) {
      if (power && isCorven(attacker) && low(defender)) {
        action.attackDamage += power;
        hits.push(attacker.side);
      }
      if (isCorven(defender) && defender.state.pendingArmorBonus) {
        const bare = Math.max(0, defender.defense - action.armorIgnore);
        defender.state.unshielded = Math.max(1, action.attackDamage - bare);
      }
    },
    afterDamageApplied({ defender, damage }) {
      if (!armor || !isCorven(defender)) return;
      const state = defender.state;
      assert.equal(state.pendingArmorBonus, 0);
      if (state.unshielded !== undefined) {
        const absorbed = state.unshielded - damage.resolvedDamage;
        assert.ok(absorbed >= 0 && absorbed <= armor);
        blocks.push({ absorbed, skipped: !!state.skipped });
        delete state.unshielded;
      }
      const hp = defender.currentHealth;
      if (!state.echo && hp > 0 && low(defender) && 2 * (hp + damage.resolvedDamage) > defender.maxHealth) {
        state.echo = true;
        state.pendingArmorBonus = armor;
        shields.push(defender.side);
      }
    },
    afterSkip({ actor }) {
      if (isCorven(actor) && actor.state.pendingArmorBonus) actor.state.skipped = true;
    }
  };
  const port = createPort({ getArtifactById, buildArtifactSummary, createRng, probe,
    getMushroomById: id => id === corven.id ? { ...corven, baseStats: stats } : getMushroomById(id),
    stepCap: STEP_CAP, maxStunChance: MAX_STUN_CHANCE });
  function fight(snapshot, seed) {
    hits.length = shields.length = blocks.length = 0;
    return port.simulateBattle(snapshot, seed);
  }
  return { fight, probe, hits, shields, blocks };
}

function snapshot(left, right, developed) {
  function fighter(mushroomId, playerId) {
    const preset = mushroomId === corven.id ? starter : STARTER_PRESETS[mushroomId];
    const items = [...preset, ...(developed ? extra : [])].map((artifactId, i) => ({
      artifactId, active: true, x: i % 3, y: Math.floor(i / 3), width: 1, height: 1
    }));
    return { playerId, mushroomId, loadout: { items } };
  }
  return { left: fighter(left, 1), right: fighter(right, 2) };
}

export { experiment, starter, ids };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) baseline();

function baseline() {
  // Synthetic hook inputs for boundaries unreachable in a normal fight (e.g. healing).
  const check = experiment(1, 2);
  for (const [maxHealth, hp, bonus] of [[101, 51, 0], [101, 50, 1], [100, 50, 1], [100, 51, 0]]) {
    const defender = { mushroomId: 'corven', state: { pendingArmorBonus: 0 }, maxHealth, currentHealth: hp };
    const action = { attackDamage: 12 };
    check.probe.prepareAction({ attacker: defender, defender, action });
    assert.equal(action.attackDamage, 12 + bonus);
    const applied = () => check.probe.afterDamageApplied({ defender, damage: { resolvedDamage: 1 } });
    applied();
    assert.equal(defender.state.pendingArmorBonus, bonus * 2);
    defender.state.pendingArmorBonus = 0;
    applied();
    assert.equal(defender.state.pendingArmorBonus, 0);
    defender.state.echo = false;
    defender.currentHealth = 0;
    check.probe.afterDamageApplied({ defender, damage: { resolvedDamage: 200 } });
    assert.equal(defender.state.pendingArmorBonus, 0);
  }
  check.fight(snapshot('corven', 'corven', false), 'mirror');
  assert.deepEqual(check.shields.slice().sort(), ['left', 'right']);
  assert.ok(check.blocks.length === 2 && check.blocks.every(b => b.absorbed === 2));
  assert.equal(new Set(check.hits).size, 2);

  // The crossing attack is not boosted. A stunned defender retains Echo until
  // the next real hit. Compare the actual damage of that hit with armor disabled.
  const noShield = experiment(1, 0);
  const duel = snapshot('corven', 'thalla', true);
  let observed = false;
  for (let i = 0; i < 200 && !observed; i++) {
    const seed = 'cor0/' + i;
    const { events } = check.fight(duel, seed);
    if (!check.blocks[0]?.skipped) continue;
    const crossing = events.findIndex(e => e.type === 'action' && e.targetSide === 'left'
      && low(e.state.left));
    const next = events.findIndex((e, j) => j > crossing && e.type === 'action' && e.targetSide === 'left');
    assert.ok(crossing > 0 && next > crossing);
    assert.ok(events.slice(crossing + 1, next).some(e => e.type === 'skip' && e.actorSide === 'left'));
    const bare = noShield.fight(duel, seed).events;
    assert.equal(events[crossing].damage, bare[crossing].damage);
    assert.equal(events[next].damage, bare[next].damage - 2);
    observed = true;
  }
  assert.ok(observed);

  const variants = [[0, 0], [1, 2], [1, 1], [2, 2]];
  const runs = variants.map(([power, armor]) => experiment(power, armor));
  const count = 200;
  let skipped = 0;
  console.log('build,hero,opponent,n,wins,draws,steps,requiemFights,hits,echoFights,consumed,absorbed,afterSkip');
  for (const developed of [false, true]) {
    const build = developed ? 'late' : 'start';
    for (const left of ids) for (const right of ids) {
      const input = snapshot(left, right, developed);
      const seed = 'legacy/' + build + '/' + left + '/' + right;
      const original = simulateBattle(input, seed);
      for (const run of runs) assert.deepEqual(run.fight(input, seed), original);
    }
    for (const [i, hero] of [...ids, ...variants.map(v => v.join('/'))].entries()) {
      const run = runs[i - ids.length];
      const id = run ? 'corven' : hero;
      for (const opponent of ids) {
        let wins = 0, draws = 0, steps = 0, requiem = 0, hits = 0, echo = 0, used = 0, absorbed = 0, skips = 0;
        for (const side of ['left', 'right']) {
          const input = side === 'left' ? snapshot(id, opponent, developed) : snapshot(opponent, id, developed);
          for (let n = 0; n < count; n++) {
            const result = (run?.fight ?? simulateBattle)(input, 'cor0/' + n);
            wins += Number(result.winnerSide === side);
            draws += Number(!result.winnerSide);
            steps += result.finalStep;
            if (!run) continue;
            requiem += Number(run.hits.length > 0);
            hits += run.hits.length;
            echo += run.shields.length;
            used += run.blocks.length;
            for (const block of run.blocks) {
              absorbed += block.absorbed;
              if (block.skipped) {
                assert.ok(block.absorbed > 0);
                skips++;
              }
            }
          }
        }
        skipped += skips;
        console.log([build, hero, opponent, count * 2, wins, draws, steps, requiem, hits, echo, used, absorbed, skips].join(','));
      }
    }
  }
  assert.ok(skipped > 0);
}
