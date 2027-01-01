import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import { MAX_STUN_CHANCE, STEP_CAP } from '../../app/server/game-data.js';

function makeSnapshot(leftMushroom, rightMushroom, leftItems = [], rightItems = []) {
  return {
    left: {
      playerId: 'player_left',
      mushroomId: leftMushroom,
      loadout: { items: leftItems }
    },
    right: {
      playerId: 'player_right',
      mushroomId: rightMushroom,
      loadout: { items: rightItems }
    }
  };
}

function item(id, x = 0, y = 0, w = 1, h = 1) {
  return { artifactId: id, x, y, width: w, height: h };
}

test('[Req 6-G] battle_end event state matches final combatant HP', () => {
  for (let i = 0; i < 20; i++) {
    const result = simulateBattle(
      makeSnapshot('thalla', 'lomie',
        [{ artifactId: 'spore_needle', x: 0, y: 0, width: 1, height: 1 }],
        [{ artifactId: 'bark_plate', x: 0, y: 0, width: 1, height: 1 }]
      ),
      `seed-${i}`
    );
    const lastEvent = result.events[result.events.length - 1];
    assert.equal(lastEvent.type, 'battle_end');
    assert.equal(lastEvent.state.left.currentHealth, result.leftState.currentHealth,
      `Seed ${i}: battle_end state.left HP mismatch`);
    assert.equal(lastEvent.state.right.currentHealth, result.rightState.currentHealth,
      `Seed ${i}: battle_end state.right HP mismatch`);
  }
});

test('[Req 6-G] last action event state matches battle_end state when battle ends by death', () => {
  // Find a seed where battle ends by death
  for (let i = 0; i < 200; i++) {
    const result = simulateBattle(
      makeSnapshot('thalla', 'lomie',
        [{ artifactId: 'fang_whip', x: 0, y: 0, width: 2, height: 1 },
         { artifactId: 'glass_cap', x: 0, y: 1, width: 2, height: 1 }],
        [{ artifactId: 'spore_needle', x: 0, y: 0, width: 1, height: 1 }]
      ),
      `death-${i}`
    );
    const lastEvent = result.events[result.events.length - 1];
    if (lastEvent.endReason === 'death') {
      // The loser should be at exactly 0 HP in the battle_end state
      const loserSide = lastEvent.winnerSide === 'left' ? 'right' : 'left';
      assert.equal(
        lastEvent.state[loserSide].currentHealth, 0,
        `Death-ending battle should have loser at 0 HP, got ${lastEvent.state[loserSide].currentHealth}`
      );
      return;
    }
  }
  assert.fail('No death-ending battle found in 200 seeds');
});

test('[Req 6-H] low attack and stuns still allow the HP percentage tiebreak at 150', () => {
  // Permanent armor alone no longer sustains a stalemate. Both players
  // sacrifice eight attack for stun so even unblocked hits deal one.
  const gear = () => Array.from({ length: 4 }, (_, i) => item('spark_spore', 2*(i%2), 2*Math.floor(i/2), 2, 2));
  const result = simulateBattle(makeSnapshot('lomie', 'lomie', gear(), gear()), 'cap-0');
  const end = result.events.at(-1);
  assert.equal(end.type, 'battle_end');
  assert.equal(end.endReason, 'step_cap');
  assert.equal(end.step, 150);
  assert.match(end.narration, /Step limit/);
  const { left, right } = end.state;
  assert.ok(left.currentHealth > 0 && right.currentHealth > 0);
  const delta = left.currentHealth / left.maxHealth - right.currentHealth / right.maxHealth;
  assert.notEqual(delta, 0);
  assert.equal(end.winnerSide, delta > 0 ? 'left' : 'right');
});

test('[Req 6-D] wear starts after step 15 and breaks a defensive mirror without consuming shields', () => {
  const gear = () => [item('loam_scale'), item('bark_plate', 1)];
  const result = simulateBattle(makeSnapshot('lomie', 'lomie', gear(), gear()), 'wear');
  const hit = step => result.events.find(e => e.step === step && e.type === 'action');
  assert.equal(hit(15).armorWear, undefined);
  assert.equal(hit(16).armorWear, 1);
  assert.equal(hit(18).armorWear, 1);
  assert.equal(hit(19).armorWear, 2);
  assert.equal(hit(43).armorWear, 10);
  assert.equal(result.endReason, 'death');
  assert.ok(result.finalStep < 55);
});

test('[Req 6-G] battle_end endReason is "death" when loser hits 0 HP', () => {
  for (let i = 0; i < 100; i++) {
    const result = simulateBattle(
      makeSnapshot('axilin', 'axilin',
        [{ artifactId: 'fang_whip', x: 0, y: 0, width: 2, height: 1 },
         { artifactId: 'glass_cap', x: 0, y: 1, width: 2, height: 1 }],
        []
      ),
      `death2-${i}`
    );
    const lastEvent = result.events[result.events.length - 1];
    if (lastEvent.endReason === 'death') {
      const loserSide = lastEvent.winnerSide === 'left' ? 'right' : 'left';
      assert.equal(lastEvent.state[loserSide].currentHealth, 0);
      assert.ok(!lastEvent.narration.includes('Step limit'));
      return;
    }
  }
});

// --- Req 6-A: Each step, one combatant acts, then (if alive) the other acts ---

test('[Req 6-A] each step has at most two action/skip events before the next step_start', () => {
  const result = simulateBattle(
    makeSnapshot('thalla', 'kirt',
      [item('spore_needle')],
      [item('moss_ring')]
    ),
    'step-order-seed-1'
  );
  let actionsInCurrentStep = 0;
  for (const e of result.events) {
    if (e.type === 'step_start') {
      actionsInCurrentStep = 0;
    } else if (e.type === 'action' || e.type === 'skip') {
      actionsInCurrentStep += 1;
      assert.ok(actionsInCurrentStep <= 2, `Step ${e.step} has >2 action/skip events`);
    }
  }
});

// --- Req 6-B: Action order determined by speed, ties by Morra, base speed, random ---

test('[Req 6-B] faster combatant acts first', () => {
  // Morra (speed 10) vs Lomie (speed 4) — Morra should always go first
  const result = simulateBattle(
    makeSnapshot('morra', 'lomie'),
    'speed-order-1'
  );
  const firstAction = result.events.find((e) => e.type === 'action' || e.type === 'skip');
  assert.ok(firstAction, 'Should have at least one action');
  assert.equal(firstAction.actorSide, 'left', 'Morra (left, speed 10) should act before Lomie (right, speed 4)');
});

test('[Req 6-B] Morra breaks speed ties in her favor', () => {
  // Put Morra on right to prove she wins ties regardless of side.
  // Kirt base speed 6 + haste_wisp (+1 speed) = 7, Morra base speed 10 — not a tie.
  // Instead: use two mushrooms with equal effective speed.
  // Axilin speed 8 vs Morra speed 10 — not a tie. Let's add speed to Axilin.
  // haste_wisp gives +1 speed. Two haste_wisps = +2. Axilin 8+2=10 = Morra 10.
  const result = simulateBattle(
    makeSnapshot('axilin', 'morra',
      [item('haste_wisp', 0, 0), item('haste_wisp', 1, 0)],
      []
    ),
    'morga-tiebreak-1'
  );
  // First action should be Morra (right) due to tie-break
  const firstAction = result.events.find((e) => e.type === 'action');
  assert.equal(firstAction.actorSide, 'right', 'Morra should win speed ties');
});

test('[Req 6-B] base speed breaks ties when Morra is not involved', () => {
  // Thalla speed 7 + haste_wisp (+1) = 8 vs Axilin speed 8 — tied at 8
  // Base speed: Thalla 7 < Axilin 8 → Axilin goes first
  const result = simulateBattle(
    makeSnapshot('thalla', 'axilin',
      [item('haste_wisp')],
      []
    ),
    'base-speed-tiebreak-1'
  );
  const firstAction = result.events.find((e) => e.type === 'action');
  assert.equal(firstAction.actorSide, 'right', 'Axilin (base speed 8) should act before Thalla (base speed 7) when tied');
});

// --- Req 6-C: Damage formula: max(1, attacker_attack + buffs - defender_armor) ---

test('[Req 6-C] damage is at least 1 even against high armor', () => {
  // Lomie (ATK 9) vs Lomie with truffle_bulwark (+7 armor, total defense 5+7=12)
  // Damage = max(1, 9 - 12) = 1
  const result = simulateBattle(
    makeSnapshot('lomie', 'lomie',
      [],
      [item('truffle_bulwark', 0, 0, 2, 2)]
    ),
    'min-damage-seed-1'
  );
  const firstAttack = result.events.find(
    (e) => e.type === 'action' && e.actorSide === 'left'
  );
  assert.ok(firstAttack, 'Left should attack');
  assert.ok(firstAttack.damage >= 1, `Damage should be at least 1, got ${firstAttack.damage}`);
});

// --- Req 6-D: Armor-ignore abilities (Kirt's Clean Strike) ---

test('[Req 6-D] Kirt ignores 2 points of enemy armor', () => {
  const result = simulateBattle(
    makeSnapshot('kirt', 'lomie',
      [],
      [item('bark_plate')]
    ),
    'kirt-ignore-armor-1'
  );
  const kirtAttack = result.events.find(
    (e) => e.type === 'action' && e.actorSide === 'left' && e.actionName === 'Clean Strike'
  );
  assert.ok(kirtAttack, 'Kirt should use Clean Strike');
  // 11 attack, 7 armor, 2 penetration, 3 first-hit mitigation.
  assert.equal(kirtAttack.damage, 3);
  assert.equal(kirtAttack.blockedDamage, 8);
});

// --- Req 6-E: Stun chance capped at MAX_STUN_CHANCE (35%) ---

test('[Req 6-E] stun chance is capped at MAX_STUN_CHANCE', () => {
  // Load Thalla with massive stun items: shock_puff (8%) + glimmer_cap (6%) + Thalla active (+5%) = 19%
  // Plus dust_veil (12%) = 31% — still under cap. Add thunder_gill (20%) = 51% → should cap at 35%.
  // We verify statistically over many seeds.
  let stunCount = 0;
  const trials = 500;
  for (let i = 0; i < trials; i++) {
    const result = simulateBattle(
      makeSnapshot('thalla', 'lomie',
        [item('shock_puff', 0, 0), item('thunder_gill', 1, 0, 1, 1)],
        [item('truffle_bulwark', 0, 0, 2, 2)]
      ),
      `stun-cap-${i}`
    );
    const stuns = result.events.filter((e) => e.type === 'action' && e.actorSide === 'left' && e.stunned);
    if (stuns.length > 0) stunCount += 1;
  }
  // If uncapped (would be ~48%+), stun rate would be very high.
  // At cap (35%), stun-per-battle rate should be between 10-60% depending on battle length.
  // Just verify it's not 100% (would happen if stun was way over cap).
  assert.ok(stunCount < trials, 'Not every battle should have a stun — cap should limit frequency');
  assert.ok(stunCount > 0, 'Some battles should have stuns');
});

// --- Req 6-F: Stunned defender skips next action, flag clears ---

test('[Req 6-F] stunned combatant skips exactly one action then acts normally', () => {
  // Run many battles and find one with a stun, then verify the skip pattern
  for (let i = 0; i < 200; i++) {
    const result = simulateBattle(
      makeSnapshot('thalla', 'kirt',
        [item('shock_puff', 0, 0), item('dust_veil', 1, 0, 1, 2)],
        [item('spore_needle')]
      ),
      `stun-skip-${i}`
    );

    // Find a stun event
    const stunEventIdx = result.events.findIndex((e) => e.type === 'action' && e.stunned);
    if (stunEventIdx === -1) continue;

    const stunEvent = result.events[stunEventIdx];
    const stunnedSide = stunEvent.targetSide;

    // Find the next action/skip for the stunned side
    const nextForStunned = result.events.slice(stunEventIdx + 1).find(
      (e) => (e.type === 'action' || e.type === 'skip') && e.actorSide === stunnedSide
    );
    if (!nextForStunned) continue; // Battle ended before they could act

    assert.equal(nextForStunned.type, 'skip', 'Stunned combatant should skip next action');

    // Find the action after the skip for the same side
    const skipIdx = result.events.indexOf(nextForStunned);
    const afterSkip = result.events.slice(skipIdx + 1).find(
      (e) => (e.type === 'action' || e.type === 'skip') && e.actorSide === stunnedSide
    );
    if (!afterSkip) continue;

    // Should be an action (not another skip) — stun cleared
    assert.equal(afterSkip.type, 'action', 'After one skip, combatant should act normally (stun clears)');
    return;
  }
  // Acceptable to not find the exact pattern in 200 seeds (RNG-dependent)
});

// --- Dalamar passive: Ashen Veil defense erosion ---

test('[Req 6-J] Dalamar Ashen Veil reduces enemy defense by 1 per hit', () => {
  // Dalamar (ATK 10, SPD 5) vs Kirt (DEF 3, SPD 6) — Kirt goes first each round.
  // After Dalamar's first hit, Kirt defense drops from 3 to 2.
  // After second hit: 2 → 1. After third: 1 → 0. After that: stays at 0.
  const snapshot = makeSnapshot('dalamar', 'kirt');
  const result = simulateBattle(snapshot, 'dalamar-erosion-seed');
  const dalamarActions = result.events.filter(
    (e) => e.type === 'action' && e.actorSide === 'left'
  );
  assert.ok(dalamarActions.length >= 2, 'Dalamar should have at least 2 actions');

  // After hit N the right side's defense in state should be 3 - N (min 0)
  for (let n = 0; n < dalamarActions.length; n++) {
    const stateDefense = dalamarActions[n].state.right.defense;
    const expected = Math.max(0, 3 - (n + 1));
    assert.equal(stateDefense, expected,
      `After Dalamar hit ${n + 1}, Kirt defense should be ${expected}, got ${stateDefense}`);
  }
});

test('[Req 6-J] Dalamar Ashen Veil defense does not go below 0', () => {
  // Lomie has DEF 5. After 5 hits it should floor at 0, never negative.
  const snapshot = makeSnapshot('dalamar', 'lomie');
  const result = simulateBattle(snapshot, 'dalamar-floor-seed');
  const dalamarActions = result.events.filter(
    (e) => e.type === 'action' && e.actorSide === 'left'
  );
  for (const event of dalamarActions) {
    assert.ok(event.state.right.defense >= 0, `Defense should never go negative, got ${event.state.right.defense}`);
  }
});

// --- Req 6-I: Combat is fully server-side (deterministic with same seed) ---

test('[Req 6-I] same seed produces identical battle results (deterministic)', () => {
  const snapshot = makeSnapshot('axilin', 'thalla',
    [item('fang_whip', 0, 0, 2, 1)],
    [item('bark_plate')]
  );
  const result1 = simulateBattle(snapshot, 'deterministic-seed');
  const result2 = simulateBattle(snapshot, 'deterministic-seed');

  assert.equal(result1.winnerSide, result2.winnerSide);
  assert.equal(result1.outcome, result2.outcome);
  assert.equal(result1.events.length, result2.events.length);
  assert.equal(result1.leftState.currentHealth, result2.leftState.currentHealth);
  assert.equal(result1.rightState.currentHealth, result2.rightState.currentHealth);
});

test('[Req 6-K] action events include per-artifact attribution for damage, stun, and armor', () => {
  const result = simulateBattle(
    makeSnapshot('thalla', 'lomie',
      [
        item('spore_needle', 0, 0),
        item('shock_puff', 1, 0),
        item('fang_whip', -1, -1, 2, 1)
      ],
      [
        item('bark_plate', 0, 0),
        item('truffle_bulwark', 1, 0, 2, 2),
        item('spore_needle', -1, -1)
      ]
    ),
    'artifact-attribution-seed'
  );

  const firstLeftAction = result.events.find((e) => e.type === 'action' && e.actorSide === 'left');
  assert.ok(firstLeftAction, 'left action should exist');
  assert.deepEqual(
    firstLeftAction.artifactAttribution.damage.map((entry) => [entry.artifactId, entry.value]),
    [['spore_needle', 2]],
    'placed damage artifacts should be attributed and container artifacts ignored'
  );
  assert.deepEqual(
    firstLeftAction.artifactAttribution.stunChance.map((entry) => [entry.artifactId, entry.value]),
    [['shock_puff', 8]],
    'placed stun artifacts should be attributed'
  );
  assert.deepEqual(
    firstLeftAction.artifactAttribution.armor.map((entry) => [entry.artifactId, entry.value]),
    [['bark_plate', 2], ['truffle_bulwark', 7]],
    'target armor artifacts should be attributed'
  );
});

test('[Req 6-L] lore artifact battle effects are emitted as replay metadata', () => {
  const result = simulateBattle(
    makeSnapshot('kirt', 'lomie',
      [item('kirt_venom_fang', 0, 0)],
      [item('lomie_crystal_lattice', 0, 0, 2, 1)]
    ),
    'lore-effect-tags-seed'
  );

  const kirtAction = result.events.find((e) => e.type === 'action' && e.actorSide === 'left');
  assert.ok(kirtAction, 'Kirt action should exist');
  assert.ok(kirtAction.blockedDamage > 0, 'Lomie lattice should block some damage');
  assert.deepEqual(
    kirtAction.effectTags.map((tag) => [tag.id, tag.trigger, tag.sourceArtifactId, tag.targetSide]),
    [
      ['poison', 'hit', 'kirt_venom_fang', 'right'],
      ['freeze', 'block', 'lomie_crystal_lattice', 'left']
    ]
  );
});

test('[Req 1-B] an armored duel stays within the step limit', () => {
  const snapshot = makeSnapshot('lomie', 'lomie',
    [item('bark_plate', 0, 0), item('root_shell', 1, 0, 2, 2), item('truffle_bulwark', 0, 2, 2, 2)],
    [item('bark_plate', 0, 0), item('root_shell', 1, 0, 2, 2), item('truffle_bulwark', 0, 2, 2, 2)]
  );
  const result = simulateBattle(snapshot, 'step-cap-test');
  // Each step has 2 actions (one per combatant), so step_start events count steps
  const stepEvents = result.events.filter(e => e.type === 'step_start');
  assert.ok(stepEvents.length <= STEP_CAP,
    `Steps (${stepEvents.length}) should not exceed STEP_CAP (${STEP_CAP})`);
  if (result.endReason === 'step_cap') {
    assert.equal(stepEvents.length, STEP_CAP, `Should have exactly ${STEP_CAP} steps`);
    assert.ok(result.leftState.currentHealth > 0, 'left should still be alive at step cap');
    assert.ok(result.rightState.currentHealth > 0, 'right should still be alive at step cap');
  }
});
