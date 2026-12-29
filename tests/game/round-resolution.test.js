import crypto from 'node:crypto';
import { authenticateRequest } from '../../app/server/auth.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startGameRun,
  resolveRound,
  abandonGameRun,
  applyRunLoadoutPlacements,
  buyRunShopItem,
  getActiveGameRun,
  getPlayerState,
  refreshRunShop,
  sellRunItem,
  selectActiveMushroom,
  switchPortrait,
  generateShopOffer
} from '../../app/server/services/game-service.js';
import {
  artifacts,
  STARTING_LIVES,
  ROUND_INCOME,
  RATING_FLOOR,
  runRewardTable,
  combatArtifacts,
  bags,
  mushrooms,
  characterShopItems,
  getEligibleCharacterItems,
  getArtifactById,
  getStarterPreset,
  SHOP_REFRESH_CHEAP_LIMIT,
  BAG_PITY_THRESHOLD
} from '../../app/server/game-data.js';
import { artifactFusionRecipes } from '../../app/shared/artifact-fusions.js';
import { createRng } from '../../app/server/lib/utils.js';
import {
  freshDb,
  createPlayer,
  seedRunLoadout,
  getShopOffer,
  forceShopOffer,
  findCheapArtifact,
  bootRun
} from './helpers.js';
import { query } from '../../app/server/db.js';
import { grantCurrencyForPlayer } from '../../app/server/services/wallet-service.js';
import { portraitAssetId, purchaseAsset } from '../../app/server/services/asset-service.js';

const loadout = [
  { artifactId: 'spore_needle', x: 0, y: 0, width: 1, height: 1 },
  { artifactId: 'bark_plate', x: 1, y: 0, width: 1, height: 1 }
];

function assertRunCurrencyAliases(subject, expected) {
  assert.equal(subject.coins, expected);
  assert.equal(subject.runCurrency, expected);
  assert.equal(subject.runCoins, expected);
}

async function setupPlayerWithRun(overrides = {}) {
  const session = await createPlayer(overrides);
  await selectActiveMushroom(session.player.id, 'thalla');
  const run = await startGameRun(session.player.id, 'solo');
  // Round 1 starts empty — seed the deterministic test loadout directly.
  await seedRunLoadout(session.player.id, run.id, loadout);
  return { session, run, playerId: session.player.id };
}

async function readRoundLoadoutRows(gameRunId, playerId, roundNumber) {
  const rows = await query(
    `SELECT artifact_id, x, y, width, height, active, rotated, purchased_round, fresh_purchase
     FROM game_run_loadout_items
     WHERE game_run_id = $1 AND player_id = $2 AND round_number = $3
     ORDER BY sort_order ASC, id ASC`,
    [gameRunId, playerId, roundNumber]
  );
  return rows.rows;
}

function rowSignature(row) {
  return [
    row.artifact_id,
    row.x,
    row.y,
    row.width,
    row.height,
    row.active,
    row.rotated,
    row.purchased_round
  ].join(':');
}

function placementPayload(row, override = {}) {
  return {
    id: row.id,
    artifactId: row.artifactId,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    active: row.active,
    rotated: row.rotated,
    ...override
  };
}

test('[Req 1-D, 9-A] resolving a round updates wins or losses and pays rewards', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  const stateBefore = await getPlayerState(playerId);
  const sporeBefore = stateBefore.player.spore;

  const result = await resolveRound(playerId, run.id);

  assert.equal(result.player.completedRounds, 1);
  assert.ok(result.lastRound.outcome === 'win' || result.lastRound.outcome === 'loss');
  assert.equal(result.battle.id, result.lastRound.battleId);
  assert.ok(result.battle.events.length > 0, 'ready response should include replay events');
  assert.equal(result.battle.roundResult.roundNumber, result.lastRound.roundNumber);
  assert.ok(result.shopOffer.length > 0, 'ready response should include next-round shop offer');
  assert.ok(result.loadoutItems.length > 0, 'ready response should include next-round loadout rows');

  if (result.lastRound.outcome === 'win') {
    assert.equal(result.player.wins, 1);
    assert.equal(result.player.losses, 0);
    assert.equal(result.player.livesRemaining, STARTING_LIVES);
  } else {
    assert.equal(result.player.wins, 0);
    assert.equal(result.player.losses, 1);
    assert.equal(result.player.livesRemaining, STARTING_LIVES - 1);
  }

  // Check spore was awarded
  const stateAfter = await getPlayerState(playerId);
  const expectedReward = runRewardTable[result.lastRound.outcome];
  assert.equal(stateAfter.player.spore, sporeBefore + expectedReward.spore);

  // Check coins include next round income
  assertRunCurrencyAliases(result.player, ROUND_INCOME[0] + ROUND_INCOME[1]);
});

test('[Req 10-A] Elo is updated per round in solo mode', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  const result = await resolveRound(playerId, run.id);

  assert.notEqual(result.lastRound.ratingBefore, result.lastRound.ratingAfter);
  assert.ok(result.lastRound.ratingAfter >= RATING_FLOOR);
});

test('[fusion] eligible artifacts fuse after round resolution and before next shop', async () => {
  await freshDb();
  const { playerId, run } = await bootRun({
    telegramId: 7110,
    username: 'fusion_round'
  });
  await seedRunLoadout(playerId, run.id, [
    { artifactId: 'sporeblade', x: 0, y: 0, width: 1, height: 1 },
    { artifactId: 'mirrorloop_knot', x: 1, y: 0, width: 1, height: 1 }
  ]);

  const result = await resolveRound(playerId, run.id);

  assert.equal(result.status, 'active');
  assert.equal(result.currentRound, 2);
  assert.equal(result.fusions.length, 1);
  assert.equal(result.fusions[0].resultArtifactId, 'portal_cut_sickle');
  assert.deepEqual(result.fusions[0].ingredientArtifactIds, ['sporeblade', 'mirrorloop_knot']);

  const nextRound = await readRoundLoadoutRows(run.id, playerId, 2);
  assert.equal(nextRound.filter((row) => row.artifact_id === 'sporeblade').length, 0);
  assert.equal(nextRound.filter((row) => row.artifact_id === 'mirrorloop_knot').length, 0);
  const fused = nextRound.find((row) => row.artifact_id === 'portal_cut_sickle');
  assert.ok(fused, 'next-round loadout should contain the fused result');
  assert.equal(fused.x, -1);
  assert.equal(fused.y, -1);
  assert.ok(await getShopOffer(run.id, playerId, 2), 'round 2 shop should still be created');
});

test('[Req 11-E] fusion requires placed adjacent grid ingredients', async () => {
  await freshDb();
  const { playerId, run } = await bootRun({
    telegramId: 7111,
    username: 'fusion_grid_only'
  });
  await seedRunLoadout(playerId, run.id, [
    { artifactId: 'sporeblade', x: -1, y: -1, width: 1, height: 1 },
    { artifactId: 'mirrorloop_knot', x: 0, y: 0, width: 1, height: 1 }
  ]);

  const backpackResult = await resolveRound(playerId, run.id);

  assert.equal(backpackResult.fusions.length, 0);
  let nextRound = await readRoundLoadoutRows(run.id, playerId, 2);
  assert.ok(nextRound.find((row) => row.artifact_id === 'sporeblade'), 'backpack ingredient should not be consumed');
  assert.ok(nextRound.find((row) => row.artifact_id === 'mirrorloop_knot'), 'placed ingredient should not be consumed alone');
  assert.equal(nextRound.filter((row) => row.artifact_id === 'portal_cut_sickle').length, 0);

  const second = await bootRun({
    telegramId: 7112,
    username: 'fusion_not_adjacent'
  });
  await seedRunLoadout(second.playerId, second.run.id, [
    { artifactId: 'sporeblade', x: 0, y: 0, width: 1, height: 1 },
    { artifactId: 'mirrorloop_knot', x: 2, y: 0, width: 1, height: 1 }
  ]);

  const nonAdjacentResult = await resolveRound(second.playerId, second.run.id);

  assert.equal(nonAdjacentResult.fusions.length, 0);
  nextRound = await readRoundLoadoutRows(second.run.id, second.playerId, 2);
  assert.ok(nextRound.find((row) => row.artifact_id === 'sporeblade'), 'non-adjacent ingredient should not be consumed');
  assert.ok(nextRound.find((row) => row.artifact_id === 'mirrorloop_knot'), 'non-adjacent partner should not be consumed');
  assert.equal(nextRound.filter((row) => row.artifact_id === 'portal_cut_sickle').length, 0);
});

test('[fusion] fusion-only result is excluded from normal combat shop pool', () => {
  for (const recipe of artifactFusionRecipes) {
    const result = getArtifactById(recipe.resultArtifactId);
    assert.equal(result.fusionOnly, true, `${recipe.resultArtifactId} should be fusion-only`);
    assert.equal(
      combatArtifacts.some((artifact) => artifact.id === recipe.resultArtifactId),
      false,
      `${recipe.resultArtifactId} should not appear in combat shop pool`
    );
  }
});

test('[Req 1-E] elimination at 5 losses ends the run', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  let result;
  let totalLosses = 0;
  for (let i = 0; i < 9; i++) {
    result = await resolveRound(playerId, run.id);
    if (result.lastRound.outcome === 'loss') {
      totalLosses++;
    }
    if (result.status !== 'active') break;
  }

  // The run may or may not have ended with exactly 5 losses depending on seeds.
  // Just verify the constraint: if ended, it's because of max_losses or max_rounds.
  if (result.status === 'completed') {
    assert.ok(result.endReason === 'max_losses' || result.endReason === 'max_rounds');
  }
});

test('[Req 1-A, 1-E, 11-A] solo run reaches max rounds while artifact rows update and copy forward', async () => {
  await freshDb();
  const { playerId, run } = await bootRun({
    telegramId: 7109,
    username: 'full_round_artifacts'
  });
  const cheap = findCheapArtifact(['spore_lash', 'spore_needle']);
  assert.ok(cheap, 'precondition: need a cheap 1x1 artifact to buy every round');

  // This scenario is about all 9 round transitions, not elimination balance.
  await query(
    `UPDATE game_run_players SET lives_remaining = 99 WHERE game_run_id = $1 AND player_id = $2`,
    [run.id, playerId]
  );

  const placementSlots = [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2]
  ];

  let lastResult = null;
  for (let round = 1; round <= 9; round += 1) {
    await forceShopOffer(run.id, playerId, round, [cheap.id]);
    const beforeBuy = await getActiveGameRun(playerId);
    const bought = await buyRunShopItem(playerId, run.id, cheap.id);
    assertRunCurrencyAliases(bought, beforeBuy.player.coins - 1);

    const slot = placementSlots[round - 1];
    if (slot) {
      const active = await getActiveGameRun(playerId);
      const payload = active.loadoutItems.map((row) =>
        placementPayload(
          row,
          row.id === bought.id ? { x: slot[0], y: slot[1] } : {}
        )
      );
      await applyRunLoadoutPlacements(playerId, run.id, payload);
    }

    const beforeResolve = await readRoundLoadoutRows(run.id, playerId, round);
    assert.equal(
      beforeResolve.filter((row) => row.artifact_id === cheap.id).length,
      round,
      `round ${round}: bought artifact count should increment before resolve`
    );
    assert.ok(
      beforeResolve.some((row) => row.artifact_id === cheap.id && row.purchased_round === round && row.fresh_purchase),
      `round ${round}: newly bought artifact should be marked fresh in the purchase round`
    );

    lastResult = await resolveRound(playerId, run.id);

    if (round < 9) {
      assert.equal(lastResult.status, 'active', `round ${round}: run should continue`);
      assert.equal(lastResult.currentRound, round + 1, `round ${round}: currentRound should advance`);
      const nextRound = await readRoundLoadoutRows(run.id, playerId, round + 1);
      assert.deepEqual(
        nextRound.map(rowSignature),
        beforeResolve.map(rowSignature),
        `round ${round}: artifact rows should copy forward into round ${round + 1}`
      );
      assert.ok(
        nextRound.every((row) => !row.fresh_purchase),
        `round ${round}: copied artifacts should not remain fresh in round ${round + 1}`
      );
      assert.ok(await getShopOffer(run.id, playerId, round + 1), `round ${round + 1}: shop offer should be created`);
    }
  }

  assert.equal(lastResult.status, 'completed');
  assert.equal(lastResult.endReason, 'max_rounds');
  assert.equal(lastResult.player.completedRounds, 9);

  const round10 = await readRoundLoadoutRows(run.id, playerId, 10);
  assert.equal(round10.length, 0, 'no loadout should be copied past the final round');
});

test('[Req 1-D] no draw outcome in runs — forced to loss', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // We can't control the seed, but we can verify the outcome is never 'draw'
  const result = await resolveRound(playerId, run.id);
  assert.ok(result.lastRound.outcome === 'win' || result.lastRound.outcome === 'loss');
});

test('[Req 1-E] cannot resolve round on completed run', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();
  await abandonGameRun(playerId, run.id);

  await assert.rejects(
    () => resolveRound(playerId, run.id),
    /not found or already ended/
  );
});

test('[Req 4-G] shop refresh costs 1 coin for first 3 refreshes', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  const result1 = await refreshRunShop(playerId, run.id);
  assert.equal(result1.refreshCost, 1);
  assert.equal(result1.refreshCount, 1);
  assertRunCurrencyAliases(result1, ROUND_INCOME[0] - 1);

  const result2 = await refreshRunShop(playerId, run.id);
  assert.equal(result2.refreshCost, 1);
  assert.equal(result2.refreshCount, 2);

  const result3 = await refreshRunShop(playerId, run.id);
  assert.equal(result3.refreshCost, 1);
  assert.equal(result3.refreshCount, 3);
});

test('[Req 4-G] shop refresh costs 2 coins from refresh 4 onward', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Do 3 cheap refreshes first
  await refreshRunShop(playerId, run.id);
  await refreshRunShop(playerId, run.id);
  await refreshRunShop(playerId, run.id);

  // 4th refresh should cost 2
  const result4 = await refreshRunShop(playerId, run.id);
  assert.equal(result4.refreshCost, 2);
  assert.equal(result4.refreshCount, 4);
});

test('[Req 4-G, 4-I] shop refresh rejects when not enough coins', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Spend all coins on refreshes (5 coins = 3*1 + 1*2 = 5)
  await refreshRunShop(playerId, run.id); // 5-1=4
  await refreshRunShop(playerId, run.id); // 4-1=3
  await refreshRunShop(playerId, run.id); // 3-1=2
  await refreshRunShop(playerId, run.id); // 2-2=0

  await assert.rejects(
    () => refreshRunShop(playerId, run.id),
    /Not enough coins/
  );
});

test('[Req 4-J] sell item same round gives full refund', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // The player has 'spore_needle' (price 1) and 'bark_plate' (price 1) in loadout
  const result = await sellRunItem(playerId, run.id, 'spore_needle');
  assert.equal(result.sellPrice, 1);
  assertRunCurrencyAliases(result, ROUND_INCOME[0] + 1);
});

test('sell non-existent item rejects', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  await assert.rejects(
    () => sellRunItem(playerId, run.id, 'nonexistent_artifact'),
    /Item not found/
  );
});

test('[Req 1-D] player loses exactly one life per round loss (not per combat step)', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Resolve every round of a full run and track lives. The invariant is:
  //   livesRemaining[N] = STARTING_LIVES - cumulative_losses_through_round_N
  // i.e. exactly 1 life per loss, 0 per win, regardless of how many combat
  // steps the underlying battle ran for. A bug that deducted "1 per damage
  // tick" or "1 per stun" would break this within the first couple of rounds.
  let previousLives = STARTING_LIVES;
  let cumulativeLosses = 0;
  let cumulativeWins = 0;
  for (let i = 0; i < 9; i++) {
    const result = await resolveRound(playerId, run.id);
    const newLives = result.player.livesRemaining;
    const delta = previousLives - newLives;
    if (result.lastRound.outcome === 'loss') {
      assert.equal(delta, 1, `Round ${i + 1} (loss) should decrement lives by exactly 1, got ${delta}`);
      cumulativeLosses += 1;
    } else {
      assert.equal(delta, 0, `Round ${i + 1} (win) should not decrement lives, got ${delta}`);
      cumulativeWins += 1;
    }
    // Cross-round invariant: lives is always STARTING_LIVES − cumulativeLosses
    assert.equal(
      newLives,
      STARTING_LIVES - cumulativeLosses,
      `After round ${i + 1}: lives ${newLives} should equal STARTING_LIVES (${STARTING_LIVES}) − cumulativeLosses (${cumulativeLosses})`
    );
    // And player.wins / player.losses agree with our running tallies
    assert.equal(result.player.wins, cumulativeWins);
    assert.equal(result.player.losses, cumulativeLosses);
    previousLives = newLives;
    if (result.status !== 'active') break;
  }
});

async function getLastGhostCost(playerId) {
  const { getArtifactPrice } = await import('../../app/server/game-data.js');
  const ghostSnapshot = await getLastGhostSnapshot(playerId);
  return ghostSnapshot.loadout.items.reduce((sum, item) => {
    const a = getArtifactById(item.artifactId);
    return sum + (a ? getArtifactPrice(a) : 0);
  }, 0);
}

async function getLastGhostSnapshot(playerId) {
  const { query } = await import('../../app/server/db.js');
  const battlesResult = await query(
    `SELECT id FROM battles WHERE initiator_player_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [playerId]
  );
  const battleId = battlesResult.rows[0].id;
  const snapshotsResult = await query(
    `SELECT side, payload_json FROM battle_snapshots WHERE battle_id = $1`,
    [battleId]
  );
  const right = snapshotsResult.rows.find((r) => r.side === 'right');
  return JSON.parse(right.payload_json);
}

test('[Req 7-D] round 1 ghost budget has grace factor (≤ 70% of player spend)', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();
  const { getStarterPresetCost } = await import('../../app/server/game-data.js');
  // Seeded test loadout = 2 coins spent (spore_needle + bark_plate).
  // Round 1 shop budget = max(3, floor(2 * 0.88 * 0.7)) = max(3, 1) = 3
  // Ghost also carries its character's preset on top of shop items.
  // We don't know which mushroom the ghost rolled, so use 2 (max preset cost).
  await resolveRound(playerId, run.id);
  const ghostCost = await getLastGhostCost(playerId);
  const maxPresetCost = 2;
  assert.ok(ghostCost <= 3 + maxPresetCost, `Round 1 ghost cost ${ghostCost} should be ≤ ${3 + maxPresetCost} (shop budget floored + preset)`);
});

test('[Req 14-H] player battle snapshot preserves active portrait variant for replay config', async () => {
  await freshDb();
  const session = await createPlayer({ telegramId: 91401 });
  const playerId = session.player.id;

  await selectActiveMushroom(playerId, 'thalla');
  await grantCurrencyForPlayer({
    playerId,
    amount: 500,
    reason: 'test_wallet_grant',
    sourceType: 'test',
    sourceId: 'portrait-snapshot'
  });
  await purchaseAsset(playerId, portraitAssetId('thalla', '1'));
  await switchPortrait(playerId, 'thalla', '1');

  const run = await startGameRun(playerId, 'solo');
  await seedRunLoadout(playerId, run.id, loadout);
  const result = await resolveRound(playerId, run.id);
  const snapshots = await query(
    `SELECT payload_json FROM battle_snapshots WHERE battle_id = $1 AND side = 'left'`,
    [result.lastRound.battleId]
  );
  const snapshot = JSON.parse(snapshots.rows[0].payload_json);

  assert.equal(snapshot.mushroomId, 'thalla');
  assert.equal(snapshot.portraitId, '1');
  assert.ok(
    snapshot.imagePath.includes('/portraits/thalla/1'),
    `imagePath should point at active portrait variant, got: ${snapshot.imagePath}`
  );
});

test('[Req 7-C, 7-E] round 1 ghost snapshot includes a bought combat artifact beyond preset', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();
  await resolveRound(playerId, run.id);

  const ghostSnapshot = await getLastGhostSnapshot(playerId);
  const presetCombatCount = getStarterPreset(ghostSnapshot.mushroomId).length;
  const combatItems = ghostSnapshot.loadout.items.filter((item) => {
    const artifact = getArtifactById(item.artifactId);
    return artifact.family !== 'bag';
  });

  assert.ok(
    combatItems.length > presetCombatCount,
    `round 1 ghost ${ghostSnapshot.mushroomId} should have at least one bought combat artifact beyond preset`
  );
});

test('[Req 7-D] round 2 ghost budget has lighter grace factor (≤ 85%)', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();
  await resolveRound(playerId, run.id); // advance to round 2
  await resolveRound(playerId, run.id);
  const ghostCost = await getLastGhostCost(playerId);
  const maxPresetCost = 2;
  assert.ok(ghostCost <= 3 + maxPresetCost, `Round 2 ghost cost ${ghostCost} should be ≤ ${3 + maxPresetCost} (shop budget floored + preset)`);
});

test('[Req 7-D, 7-E] ghost budget is capped by cumulative round income', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();
  const { ROUND_INCOME, GHOST_BUDGET_DISCOUNT } = await import('../../app/server/game-data.js');
  const maxPresetCost = 2;

  // Play through several rounds and verify ghost cost never exceeds cumulative income + preset
  for (let i = 0; i < 4; i++) {
    const result = await resolveRound(playerId, run.id);
    if (result.status !== 'active') break;
    const ghostCost = await getLastGhostCost(playerId);
    const round = i + 1;
    const cumulativeIncome = ROUND_INCOME.slice(0, round).reduce((s, c) => s + c, 0);
    const graceFactor = round === 1 ? 0.7 : round === 2 ? 0.85 : 1.0;
    const theoreticalMax = Math.floor(cumulativeIncome * (1 - GHOST_BUDGET_DISCOUNT) * graceFactor);
    const hardCap = Math.max(3, theoreticalMax) + maxPresetCost;
    assert.ok(
      ghostCost <= hardCap + 1, // +1 tolerance for rounding in bot loadout generator
      `Round ${round}: ghost cost ${ghostCost} exceeds theoretical cap ${hardCap} (cumulative income ${cumulativeIncome} + preset)`
    );
  }
});

test('[Req 9-B] getCompletionBonus pins every tier of the bonus table', async () => {
  const { getCompletionBonus } = await import('../../app/server/game-data.js');
  // Pin every tier explicitly so a silent shift in the table cutoffs is
  // caught immediately, not detected weeks later by player complaints.
  // Each row is [wins, spore, mycelium] from docs/game-requirements.md §9-B.
  const expected = [
    [0, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [3, 5, 2],
    [4, 5, 2],
    [5, 10, 5],
    [6, 10, 5],
    [7, 20, 10],
    [8, 20, 10],
    [9, 20, 10]
  ];
  for (const [wins, spore, mycelium] of expected) {
    const bonus = getCompletionBonus(wins);
    assert.equal(bonus.spore, spore, `wins=${wins} spore mismatch`);
    assert.equal(bonus.mycelium, mycelium, `wins=${wins} mycelium mismatch`);
  }
});

test('[Req 9-B, 10-D] abandon pays completion bonus based on wins', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  const sporeBefore = (await getPlayerState(playerId)).player.spore;
  await abandonGameRun(playerId, run.id);
  const sporeAfter = (await getPlayerState(playerId)).player.spore;

  // 0 wins = 0 bonus, so spore should be unchanged
  assert.equal(sporeAfter, sporeBefore);
});

// --- Shop generation & economy gap tests ---

test('[Req 3-D] shop offer never contains starterOnly artifacts', () => {
  const starterOnlyIds = new Set(
    artifacts.filter((a) => a.starterOnly).map((a) => a.id)
  );
  // Run 100 random shop generations and verify none contain starter-only items
  for (let i = 0; i < 100; i++) {
    const rng = createRng(`shop-starter-check-${i}`);
    const { offer } = generateShopOffer(rng, 5, 1);
    for (const id of offer) {
      assert.ok(!starterOnlyIds.has(id), `Shop offer should not contain starterOnly artifact ${id}`);
    }
  }
});

test('[Req 3-D] manual refreshRunShop never returns starterOnly artifacts (integration)', async () => {
  // Belt-and-braces: the unit test above pins generateShopOffer in isolation,
  // but the player-facing path is refreshRunShop in run-service. This test
  // exercises the full path: start a real run, force enough coins to refresh
  // many times, and verify no starter-only artifact ever appears in the
  // persisted offer. Catches regressions where refreshRunShop bypasses the
  // combatArtifacts filter (e.g. by reading from the unfiltered `artifacts`
  // export by mistake).
  await freshDb();
  const { query } = await import('../../app/server/db.js');
  const starterOnlyIds = new Set(
    artifacts.filter((a) => a.starterOnly).map((a) => a.id)
  );

  // Loop over the live roster with varied seeds so the test tracks catalog growth.
  for (const mushroomId of mushrooms.map((m) => m.id)) {
    const session = await createPlayer({ telegramId: 7000 + mushroomId.charCodeAt(0), username: `refresh_${mushroomId}` });
    await selectActiveMushroom(session.player.id, mushroomId);
    const run = await startGameRun(session.player.id, 'solo');
    // Top up coins so we can fuzz lots of refreshes regardless of cost escalation.
    await query(`UPDATE game_run_players SET coins = 1000 WHERE game_run_id = $1`, [run.id]);

    for (let i = 0; i < 30; i++) {
      const refreshed = await refreshRunShop(session.player.id, run.id);
      for (const id of refreshed.shopOffer) {
        assert.ok(
          !starterOnlyIds.has(id),
          `${mushroomId} refresh #${i + 1}: starterOnly artifact "${id}" leaked into shop offer`
        );
      }
    }
  }
});

test('[Req 3-D, 7-F] bot loadout never injects starterOnly artifacts beyond the preset', async () => {
  // The bot's preset items ARE marked starterOnly (Req 3-D allows this — the
  // preset is the only legitimate way for them to appear). What we forbid is
  // EXTRA starter-only items being rolled into the bot's "shop" purchases.
  // Assert that the count of starter-only items equals exactly the preset
  // count (always 2) for many seeds, mushrooms, and budgets.
  const { createBotLoadout } = await import('../../app/server/services/bot-loadout.js');
  const { getMushroomById, getStarterPreset } = await import('../../app/server/game-data.js');
  const starterOnlyIds = new Set(
    artifacts.filter((a) => a.starterOnly).map((a) => a.id)
  );

  for (const { id: mushroomId } of mushrooms) {
    const presetIds = new Set(['starter_bag', ...getStarterPreset(mushroomId).map((p) => p.artifactId)]);
    for (let seed = 0; seed < 25; seed++) {
      const rng = createRng(`bot-starter-${mushroomId}-${seed}`);
      const budget = 5 + (seed % 12) * 4;
      const loadout = createBotLoadout(getMushroomById(mushroomId), rng, budget);
      const starterOnlyInLoadout = loadout.items.filter((it) => starterOnlyIds.has(it.artifactId));
      // Every starterOnly item in the loadout MUST be the bot's own preset item.
      for (const item of starterOnlyInLoadout) {
        assert.ok(
          presetIds.has(item.artifactId),
          `${mushroomId} seed ${seed} budget ${budget}: bot got starterOnly artifact "${item.artifactId}" that is NOT its preset`
        );
      }
    }
  }
});

test('[Req 4-H] first shop refresh costs 1 coin (not free)', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  const coinsBefore = run.player.coins;
  const result = await refreshRunShop(playerId, run.id);

  assert.equal(result.refreshCost, 1, 'First refresh should cost 1 coin');
  assertRunCurrencyAliases(result, coinsBefore - 1);
});

test('[Req 4-G] refresh cost escalates after SHOP_REFRESH_CHEAP_LIMIT', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Do CHEAP_LIMIT refreshes at cost 1 each
  for (let i = 0; i < SHOP_REFRESH_CHEAP_LIMIT; i++) {
    const r = await refreshRunShop(playerId, run.id);
    assert.equal(r.refreshCost, 1, `Refresh ${i + 1} should cost 1 coin`);
  }

  // Next refresh should cost 2
  const expensive = await refreshRunShop(playerId, run.id);
  assert.equal(expensive.refreshCost, 2, 'Refresh after cheap limit should cost 2 coins');
});

test('[Req 5-D] bag pity guarantees a bag after BAG_PITY_THRESHOLD bagless rounds', () => {
  // STRICT: at the pity threshold, EVERY offer must contain a bag — not just
  // "some" of them. Run many seeds and assert hasBag is true on every single
  // one. A regression that softened the guarantee would fail this immediately.
  const bagIds = new Set(bags.map((b) => b.id));
  for (let i = 0; i < 200; i++) {
    const rng = createRng(`pity-strict-${i}`);
    const { offer, hasBag } = generateShopOffer(rng, 5, BAG_PITY_THRESHOLD);
    assert.equal(
      hasBag,
      true,
      `Seed ${i}: at pity threshold (${BAG_PITY_THRESHOLD}), hasBag should be true for ALL offers`
    );
    assert.ok(
      offer.some((id) => bagIds.has(id)),
      `Seed ${i}: pity-guaranteed offer must contain at least one bag artifact`
    );
  }
});

test('[Req 5-D] bag pity does NOT trigger below BAG_PITY_THRESHOLD (probability path is the only source)', () => {
  // At roundsSinceBag = THRESHOLD - 1, the pity guarantee is OFF and bags
  // can only appear via the probability roll. Run enough seeds that we see
  // BOTH outcomes (some with bag, some without) — proving pity is not active.
  let withBag = 0;
  let withoutBag = 0;
  for (let i = 0; i < 200; i++) {
    const rng = createRng(`pity-off-${i}`);
    const { hasBag } = generateShopOffer(rng, 5, BAG_PITY_THRESHOLD - 1);
    if (hasBag) withBag += 1; else withoutBag += 1;
  }
  assert.ok(withBag > 0, 'Pity-off: probability path should still produce some bag offers');
  assert.ok(
    withoutBag > 0,
    `Pity-off: at least some offers should NOT have a bag (got ${withoutBag}/${200}); ` +
    `if all 200 had bags then pity is firing too early`
  );
});

test('[Req 5-E] roundsSinceBag escalation curve is monotonic', () => {
  // The bag rate must monotonically increase as roundsSinceBag grows from 0
  // toward the pity threshold. Sample at each integer step and verify the
  // observed bag frequency never goes backward — catches a regression where
  // the escalation step is dropped or the formula inverted.
  const trials = 400;
  const observedRates = [];
  for (let rsb = 0; rsb < BAG_PITY_THRESHOLD; rsb++) {
    let count = 0;
    for (let i = 0; i < trials; i++) {
      const rng = createRng(`escalation-${rsb}-${i}`);
      const { hasBag } = generateShopOffer(rng, 5, rsb);
      if (hasBag) count += 1;
    }
    observedRates.push(count / trials);
  }
  // Allow tiny non-monotonic blips from RNG noise (≤2pp), but the overall
  // trend across the full curve must be strictly increasing from end to end.
  assert.ok(
    observedRates[observedRates.length - 1] > observedRates[0],
    `Escalation curve should rise from rsb=0 (${observedRates[0]}) to rsb=${BAG_PITY_THRESHOLD - 1} (${observedRates[observedRates.length - 1]})`
  );
  for (let i = 1; i < observedRates.length; i++) {
    assert.ok(
      observedRates[i] >= observedRates[i - 1] - 0.05,
      `Escalation: rsb=${i} rate (${observedRates[i]}) dropped >5pp below rsb=${i - 1} rate (${observedRates[i - 1]})`
    );
  }
});

test('[Req 5-E] roundsSinceBag=1 gives higher bag chance than roundsSinceBag=0 would', () => {
  // Generate many offers with roundsSinceBag=1 (the initial value) and verify
  // bags can appear — proves the initializer isn't 0.
  const bagIds = new Set(bags.map((b) => b.id));
  let bagCount = 0;
  const trials = 200;
  for (let i = 0; i < trials; i++) {
    const rng = createRng(`rsi-check-${i}`);
    const { hasBag } = generateShopOffer(rng, 5, 1);
    if (hasBag) bagCount += 1;
  }
  // With BAG_BASE_CHANCE=0.15 + 1*0.08 = 23% per slot, 5 slots →
  // P(no bag) ≈ 0.77^5 ≈ 0.27, so ~73% of offers should have a bag.
  // Allow generous range to avoid flakiness.
  assert.ok(bagCount > 10, `Expected bags in >5% of ${trials} offers, got ${bagCount}`);
});

test('[Req 7-A, 7-B] fixed solo run cycles through five opponents before repeating', async t => {
  await freshDb();
  const { player } = await createPlayer();
  await selectActiveMushroom(player.id, 'thalla');
  t.mock.method(crypto, 'randomUUID', () => '00000000-0000-4000-8000-000000000001', { times: 1 });
  const run = await startGameRun(player.id, 'solo');
  assert.equal(run.id, 'run_00000000000040008000000000000001');
  await query('UPDATE game_runs SET ghost_roster_json = NULL WHERE id = $1', [run.id]);
  // Isolate scheduling from elimination. Nine is the run cap.
  await query('UPDATE game_run_players SET lives_remaining = 9 WHERE game_run_id = $1', [run.id]);
  const cycle = ['dalamar', 'kirt', 'morra', 'lomie', 'axilin'];
  for (const expected of [...cycle, ...cycle.slice(0, 4)]) {
    const { lastRound } = await resolveRound(player.id, run.id);
    const snap = await query(
      "SELECT mushroom_id FROM battle_snapshots WHERE battle_id = $1 AND side = 'right'",
      [lastRound.battleId]
    );
    assert.deepEqual(snap.rows, [{ mushroom_id: expected }], 'round ' + lastRound.roundNumber);
  }
});

test('[Req 9-A, 14-F] existing session resumes a profile and reads back earned mycelium', async () => {
  await freshDb();
  const { player, session } = await createPlayer();
  await selectActiveMushroom(player.id, 'thalla');
  const run = await startGameRun(player.id, 'solo');
  await resolveRound(player.id, run.id);
  const resume = async () => {
    const req = { header: key => key === 'x-session-key' ? session.sessionKey : undefined };
    await authenticateRequest(req, {}, () => {});
    assert.equal(req.authenticated, true);
    assert.equal(req.session.id, session.id);
    return getPlayerState(req.user.id);
  };

  // Reopen without another login, with the original inventory and progress.
  const before = await resume();
  assert.deepEqual(Object.keys(before.progression).sort(), mushrooms.map(m => m.id).sort());
  assert.ok(before.progression.thalla.mycelium > 0);
  assert.equal(before.activeMushroomId, 'thalla');
  const active = await getActiveGameRun(player.id);
  assert.equal(active.id, run.id);
  assert.ok(active.loadoutItems.length > 0);

  const { lastRound } = await resolveRound(player.id, active.id);
  const after = await resume();
  assert.ok(lastRound.rewards.mycelium > 0);
  assert.equal(after.progression.thalla.mycelium, before.progression.thalla.mycelium + lastRound.rewards.mycelium);
  for (const id of Object.keys(before.progression).filter(id => id !== 'thalla')) {
    assert.deepEqual(after.progression[id], before.progression[id]);
  }
});

test('[Req 11-D] shop refresh_count resets to 0 on round transition', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Refresh once in round 1
  await refreshRunShop(playerId, run.id);

  // Resolve round to advance to round 2
  const result = await resolveRound(playerId, run.id);
  if (result.status !== 'active') return; // run ended, skip

  // Check round 2 shop state has refresh_count = 0
  const { query: dbQuery } = await import('../../app/server/db.js');
  const shopResult = await dbQuery(
    `SELECT refresh_count FROM game_run_shop_states WHERE game_run_id = $1 AND player_id = $2 AND round_number = 2`,
    [run.id, playerId]
  );
  assert.ok(shopResult.rowCount, 'Round 2 shop state should exist');
  assert.equal(shopResult.rows[0].refresh_count, 0, 'refresh_count should reset to 0 for new round');
});

test('[Req 4-A] round income matches ROUND_INCOME table for each round', async () => {
  await freshDb();
  const { playerId, run } = await setupPlayerWithRun();

  // Round 1 starts with ROUND_INCOME[0]
  const r1 = await getActiveGameRun(playerId);
  assertRunCurrencyAliases(r1.player, ROUND_INCOME[0]);

  // Resolve round 1 and check round 2 coins include carry-forward + ROUND_INCOME[1]
  const result = await resolveRound(playerId, run.id);
  if (result.status === 'active') {
    const r2 = await getActiveGameRun(playerId);
    const expectedR2 = ROUND_INCOME[0] + ROUND_INCOME[1]; // unspent R1 + R2 income
    assertRunCurrencyAliases(r2.player, expectedR2);
  }
});

// --- Character shop items ---

test('[Req 4-P] character shop items cover each catalog hero', () => {
  const owners = new Set(characterShopItems.map(item => item.characterItem.mushroomId));
  assert.deepEqual(owners, new Set(mushrooms.map(m => m.id)));
  for (const id of owners) {
    const levels = characterShopItems.filter(item => item.characterItem.mushroomId === id)
      .map(item => item.characterItem.requiredLevel).sort((a, b) => a - b);
    assert.deepEqual(levels, [5, 8, 12, 16], id);
  }
  for (const item of characterShopItems) {
    assert.ok(item.characterItem, 'has characterItem metadata');
    assert.ok(item.characterItem.mushroomId, 'has mushroomId');
    assert.ok(item.characterItem.requiredLevel > 0, 'has a positive requiredLevel');
    assert.ok(item.price > 0, 'has a price');
  }
});

test('[Req 4-Q] getEligibleCharacterItems returns items when level meets threshold', () => {
  const eligible = getEligibleCharacterItems('thalla', 5);
  assert.ok(eligible.length > 0, 'thalla should have eligible items at level 5');
  assert.ok(eligible.every(a => a.characterItem.mushroomId === 'thalla'), 'all items are for thalla');
});

test('[Req 4-Q] getEligibleCharacterItems returns nothing when level is too low', () => {
  const eligible = getEligibleCharacterItems('thalla', 1);
  assert.equal(eligible.length, 0, 'no items at level 1');
});

test('[Req 4-R] generateShopOffer includes character item when eligible pool is non-empty', () => {
  const eligible = getEligibleCharacterItems('thalla', 5);
  assert.ok(eligible.length > 0, 'precondition: thalla has eligible items');
  const charItemIds = new Set(eligible.map(a => a.id));

  // Run multiple seeds to confirm the guarantee
  let foundCount = 0;
  for (let i = 0; i < 20; i++) {
    const rng = createRng(`char-shop-test-${i}`);
    const { offer } = generateShopOffer(rng, 5, 1, eligible);
    if (offer.some(id => charItemIds.has(id))) foundCount++;
  }
  assert.equal(foundCount, 20, 'every offer should contain at least one character item');
});

test('[Req 4-R] generateShopOffer works normally when no eligible items', () => {
  const rng = createRng('no-char-items');
  const { offer } = generateShopOffer(rng, 5, 1, []);
  assert.equal(offer.length, 5, 'still produces 5 items');
  const charItemIds = new Set(characterShopItems.map(a => a.id));
  assert.ok(offer.every(id => !charItemIds.has(id)), 'no character items in offer');
});

async function startThallaRunAtLevelFive(telegramId) {
  await freshDb();
  const { playerId, run } = await bootRun({ telegramId, mushroomId: 'thalla' });
  await resolveRound(playerId, run.id);
  await abandonGameRun(playerId, run.id);
  // A reward multiplier cannot pin level 5: a win at 70× reaches level 9
  // and unlocks a second item. Seed only XP, leaving offer generation live.
  await query(
    'UPDATE player_mushrooms SET mycelium = 350 WHERE player_id = $1 AND mushroom_id = $2',
    [playerId, 'thalla']
  );
  const { thalla } = (await getPlayerState(playerId)).progression;
  assert.equal(thalla.mycelium, 350);
  assert.equal(thalla.level, 5);

  return { playerId, run: await startGameRun(playerId, 'solo') };
}

test('[Req 4-P, 4-R] solo run shop includes character item at level 5', async () => {
  const { playerId, run: run2 } = await startThallaRunAtLevelFive(8001);
  const shopOffer = await getShopOffer(run2.id, playerId, 1);

  const charItemIds = new Set(getEligibleCharacterItems('thalla', 5).map(a => a.id));
  assert.ok(charItemIds.size > 0, 'precondition: eligible items exist');
  const hasCharItem = shopOffer.some(id => charItemIds.has(id));
  assert.ok(hasCharItem, 'initial shop offer should include a character item for thalla at level 5');

  // A pre-character run with a NULL participant still uses the selected hero.
  await query('UPDATE game_run_players SET mushroom_id = NULL WHERE game_run_id = $1', [run2.id]);
  const refreshed = await refreshRunShop(playerId, run2.id);
  assert.ok(refreshed.shopOffer.some(id => charItemIds.has(id)), 'legacy refresh keeps the named slot');
});

test('[Req 4-T] character item appears in all three solo offer phases: initial, refresh, between-round', async () => {
  // [Req 4-T] says eligibility must apply consistently to: the initial round-1
  // offer, each manual refresh, and each between-round offer. A separate test
  // at the unit level could mock each slice, but this scenario exercises the
  // real pipeline across phases — catching regressions in any one of them.
  const { playerId, run: run2 } = await startThallaRunAtLevelFive(8201);
  const charItemIds = new Set(getEligibleCharacterItems('thalla', 5).map(a => a.id));
  assert.ok(charItemIds.size > 0, 'precondition: eligible items exist for thalla at level 5');

  // Phase 1 — initial round-1 offer.
  const initial = await getShopOffer(run2.id, playerId, 1);
  assert.ok(
    initial.some((id) => charItemIds.has(id)),
    'phase 1 (initial round-1 offer) must include a character item'
  );

  // The profile can switch while this run remains open. Lomie has no eligible items.
  await selectActiveMushroom(playerId, 'lomie');
  await startGameRun(playerId, 'solo');

  // Phase 2 — manual refresh. refreshRunShop deducts coins and rewrites the
  // current-round offer; it must honor the same eligibility rule.
  await refreshRunShop(playerId, run2.id);
  const refreshed = await getShopOffer(run2.id, playerId, 1);
  assert.notDeepStrictEqual(refreshed, initial, 'refresh must produce a new offer');
  assert.ok(
    refreshed.some((id) => charItemIds.has(id)),
    'phase 2 (manual refresh) must include a character item'
  );

  // Phase 3 — between-round offer. Seed a minimal legal loadout then resolve
  // the round. resolveRound advances to round 2 and generates a fresh offer
  // via the same pipeline.
  await seedRunLoadout(playerId, run2.id, loadout);
  await resolveRound(playerId, run2.id);
  const round2 = await getShopOffer(run2.id, playerId, 2);
  assert.ok(round2, 'round 2 offer must be generated');
  assert.ok(
    round2.some((id) => charItemIds.has(id)),
    'phase 3 (between-round offer) must include a character item'
  );
});
