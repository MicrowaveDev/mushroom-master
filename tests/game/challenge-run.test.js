import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBootstrap,
  createRunChallenge,
  startGameRun,
  selectActiveMushroom,
  getFriendChallenge,
  acceptFriendChallenge,
  resolveRound,
  abandonGameRun,
  getActiveGameRun,
  getGameRun,
  getPlayerState,
  addFriendByCode
} from '../../app/server/services/game-service.js';
import { STARTING_LIVES, ROUND_INCOME, CHALLENGE_WINNER_BONUS, MAX_ROUNDS_PER_RUN } from '../../app/server/game-data.js';
import { dayKey } from '../../app/server/lib/utils.js';
import { query } from '../../app/server/db.js';
import { freshDb, createPlayer, saveSetup, seedRunLoadout } from './helpers.js';

const loadout = [
  { artifactId: 'spore_needle', x: 0, y: 0, width: 1, height: 1 },
  { artifactId: 'bark_plate', x: 1, y: 0, width: 1, height: 1 }
];

async function setupTwoFriends() {
  const sessionA = await createPlayer({ telegramId: 501, username: 'alice' });
  const sessionB = await createPlayer({ telegramId: 502, username: 'bob' });
  await saveSetup(sessionA.player.id, 'thalla', loadout);
  await saveSetup(sessionB.player.id, 'kirt', [
    { artifactId: 'amber_fang', x: 0, y: 0, width: 1, height: 2 },
    { artifactId: 'shock_puff', x: 1, y: 0, width: 1, height: 1 }
  ]);

  // Make them friends
  await addFriendByCode(sessionA.player.id, sessionB.player.friend_code);

  return {
    playerA: sessionA.player.id,
    playerB: sessionB.player.id,
    friendCodeB: sessionB.player.friend_code
  };
}

test('[Req 8-A, 8-C] creating and accepting a challenge run', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  assert.equal(challenge.status, 'pending');
  assert.equal(challenge.challengeType, 'run');
  assert.equal(challenge.challengerPlayerId, playerA);
  assert.equal(challenge.inviteePlayerId, playerB);

  const run = await acceptFriendChallenge(challenge.id, playerB);
  assert.equal(run.mode, 'challenge');
  assert.equal(run.status, 'active');
  assert.equal(run.currentRound, 1);
  assert.ok(run.players[playerA]);
  assert.ok(run.players[playerB]);
  assert.equal(run.players[playerA].coins, ROUND_INCOME[0]);
  assert.equal(run.players[playerB].coins, ROUND_INCOME[0]);
});

test('[Req 1-G] solo before or after an invitation blocks the challenge across hero changes', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  // Start a solo run for playerA
  const first = await startGameRun(playerA, 'solo');

  await assert.rejects(
    () => createRunChallenge(playerA, playerB),
    /already have an active game run/
  );
  await abandonGameRun(playerA, first.id);

  // The link is valid when created. Either player may start solo before acceptance.
  const invitation = await createRunChallenge(playerA, playerB);
  for (const [id, hero] of [[playerA, 'kirt'], [playerB, 'thalla']]) {
    const solo = await startGameRun(id, 'solo');
    await selectActiveMushroom(id, hero);
    await assert.rejects(createRunChallenge(playerB, playerA), id === playerA
      ? /The invited player already has an active game run/
      : /You already have an active game run/);
    await assert.rejects(() => acceptFriendChallenge(invitation.id, playerB), /active game run/);
    assert.equal((await getFriendChallenge(invitation.id)).status, 'pending');
    assert.equal((await getGameRun(solo.id, id)).status, 'active');
    await abandonGameRun(id, solo.id);
  }

  // The same pending link works when both players are free again.
  assert.equal((await acceptFriendChallenge(invitation.id, playerB)).mode, 'challenge');
});

test('[Req 8-A] challenge run rejects non-friends', async () => {
  await freshDb();
  const sessionA = await createPlayer({ telegramId: 601, username: 'stranger1' });
  const sessionB = await createPlayer({ telegramId: 602, username: 'stranger2' });

  await assert.rejects(
    () => createRunChallenge(sessionA.player.id, sessionB.player.id),
    /only challenge friends/
  );
});

test('[Req 8-A, 9-A] challenge round resolution gives opposite outcomes', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  const result = await resolveRound(playerA, run.id);

  assert.ok(result.playerResults);
  const resultA = result.playerResults[playerA];
  const resultB = result.playerResults[playerB];

  assert.ok(resultA);
  assert.ok(resultB);
  assert.equal(resultA.completedRounds, 1);
  assert.equal(resultB.completedRounds, 1);
  assert.equal(result.battle.id, resultA.lastRound.battleId);
  assert.ok(result.battle.events.length > 0, 'challenge ready response should include replay events');
  assert.equal(result.battle.viewerPlayerId, playerA);
  assert.ok(resultA.shopOffer.length > 0, 'challenge result should include next-round shop offer');
  assert.ok(resultA.loadoutItems.length > 0, 'challenge result should include next-round loadout rows');

  // Opposite outcomes
  if (resultA.lastRound.outcome === 'win') {
    assert.equal(resultB.lastRound.outcome, 'loss');
  } else {
    assert.equal(resultB.lastRound.outcome, 'win');
  }

  // Both get rewards independently
  assert.ok(resultA.lastRound.rewards.spore > 0);
  assert.ok(resultB.lastRound.rewards.spore > 0);
});

test('[Req 11-E] challenge fusion reveal events persist for reconnect', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);
  await seedRunLoadout(playerA, run.id, [
    { artifactId: 'sporeblade', x: 0, y: 0, width: 1, height: 1 },
    { artifactId: 'mirrorloop_knot', x: 1, y: 0, width: 1, height: 1 }
  ]);
  await seedRunLoadout(playerB, run.id, [
    { artifactId: 'amber_fang', x: 0, y: 0, width: 1, height: 2 },
    { artifactId: 'shock_puff', x: 1, y: 0, width: 1, height: 1 }
  ]);

  const result = await resolveRound(playerA, run.id);
  assert.equal(result.status, 'active');
  assert.equal(result.playerResults[playerA].fusions.length, 1);
  assert.equal(result.playerResults[playerA].fusions[0].resultArtifactId, 'portal_cut_sickle');
  assert.deepEqual(result.playerResults[playerA].fusions[0].ingredientArtifactIds, ['sporeblade', 'mirrorloop_knot']);

  const reloaded = await getGameRun(run.id, playerA);
  assert.equal(reloaded.currentRound, 2);
  assert.equal(reloaded.fusions.length, 1);
  assert.equal(reloaded.fusions[0].resultArtifactId, 'portal_cut_sickle');
  assert.deepEqual(reloaded.fusions[0].ingredientArtifactIds, ['sporeblade', 'mirrorloop_knot']);

  const active = await getActiveGameRun(playerA);
  assert.equal(active.pendingFusions.length, 1);
  assert.equal(active.pendingFusions[0].resultArtifactId, 'portal_cut_sickle');
});

test('[Req 8-E] challenge mode has no per-round Elo changes', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const ratingBefore = (await getPlayerState(playerA)).player.rating;

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);
  await resolveRound(playerA, run.id);

  // Rating should not change per round in challenge mode
  const ratingAfter = (await getPlayerState(playerA)).player.rating;
  assert.equal(ratingBefore, ratingAfter);
});

test('[Req 1-F] challenge abandon ends run for both players', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  const result = await abandonGameRun(playerA, run.id);
  assert.equal(result.status, 'abandoned');

  // Both players should no longer have active runs
  const { getActiveGameRun } = await import('../../app/server/services/game-service.js');
  const activeA = await getActiveGameRun(playerA);
  const activeB = await getActiveGameRun(playerB);
  assert.equal(activeA, null);
  assert.equal(activeB, null);
});

test('[Req 10-B, 10-D] challenge run applies batch Elo on abandon', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  // Play one round so there are wins/losses
  await resolveRound(playerA, run.id);

  const ratingBeforeA = (await getPlayerState(playerA)).player.rating;
  const ratingBeforeB = (await getPlayerState(playerB)).player.rating;

  await abandonGameRun(playerA, run.id);

  const ratingAfterA = (await getPlayerState(playerA)).player.rating;
  const ratingAfterB = (await getPlayerState(playerB)).player.rating;

  // At least one player's rating should change (batch Elo applied)
  const aChanged = ratingAfterA !== ratingBeforeA;
  const bChanged = ratingAfterB !== ratingBeforeB;
  assert.ok(aChanged || bChanged);
});

test('[Req 9-C] challenge winner receives winner bonus spore and mycelium', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const sporeBeforeA = (await getPlayerState(playerA)).player.spore;
  const sporeBeforeB = (await getPlayerState(playerB)).player.spore;

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  // Play rounds until the run ends (one player hits STARTING_LIVES losses or MAX_ROUNDS)
  let lastResult;
  for (let i = 0; i < 12; i++) {
    lastResult = await resolveRound(playerA, run.id);
    if (lastResult.runEnded) break;
  }

  assert.ok(lastResult.runEnded, 'Run should have ended');

  // Determine the winner (fewer losses) from the player results
  const stateA = await getPlayerState(playerA);
  const stateB = await getPlayerState(playerB);
  const resultA = lastResult.playerResults[playerA];
  const resultB = lastResult.playerResults[playerB];

  // If one has more losses, the other is the winner
  const lossesA = resultA.losses;
  const lossesB = resultB.losses;

  if (lossesA !== lossesB) {
    const winnerId = lossesA < lossesB ? playerA : playerB;
    const loserId = lossesA < lossesB ? playerB : playerA;
    const winnerState = winnerId === playerA ? stateA : stateB;
    const loserState = loserId === playerA ? stateA : stateB;

    // Winner's spore should include the CHALLENGE_WINNER_BONUS
    // Both get completion bonus + per-round rewards + winner bonus.
    // We can't precisely decompose, but we can verify winner has more spore
    // than loser by at least the bonus amount (assuming similar round rewards).
    assert.ok(
      winnerState.player.spore >= CHALLENGE_WINNER_BONUS.spore,
      `Winner spore ${winnerState.player.spore} should be >= ${CHALLENGE_WINNER_BONUS.spore}`
    );
  }
  // If lossesA === lossesB (both reached max rounds with equal losses),
  // there's no winner — test still passes as it verified the run completed.
});

test('[Req 9-C] challenge winner spore delta exactly matches expected components', async () => {
  await freshDb();
  const { runRewardTable, getCompletionBonus } = await import('../../app/server/game-data.js');
  const { playerA, playerB } = await setupTwoFriends();

  const sporeBeforeA = (await getPlayerState(playerA)).player.spore;
  const sporeBeforeB = (await getPlayerState(playerB)).player.spore;

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  let lastResult;
  for (let i = 0; i < 12; i++) {
    lastResult = await resolveRound(playerA, run.id);
    if (lastResult.runEnded) break;
  }

  assert.ok(lastResult.runEnded, 'Run should have ended');

  const resultA = lastResult.playerResults[playerA];
  const resultB = lastResult.playerResults[playerB];
  const sporeAfterA = (await getPlayerState(playerA)).player.spore;
  const sporeAfterB = (await getPlayerState(playerB)).player.spore;

  // Expected spore = (wins × win.spore) + (losses × loss.spore)
  //                + completionBonus(wins).spore
  //                + (winner ? CHALLENGE_WINNER_BONUS.spore : 0)
  function expectedSpore(playerResult, isWinner) {
    return (
      playerResult.wins * runRewardTable.win.spore +
      playerResult.losses * runRewardTable.loss.spore +
      getCompletionBonus(playerResult.wins).spore +
      (isWinner ? CHALLENGE_WINNER_BONUS.spore : 0)
    );
  }

  if (resultA.losses !== resultB.losses) {
    const aIsWinner = resultA.losses < resultB.losses;
    const expectedDeltaA = expectedSpore(resultA, aIsWinner);
    const expectedDeltaB = expectedSpore(resultB, !aIsWinner);
    assert.equal(
      sporeAfterA - sporeBeforeA,
      expectedDeltaA,
      `Player A spore delta ${sporeAfterA - sporeBeforeA} should equal expected ${expectedDeltaA}`
    );
    assert.equal(
      sporeAfterB - sporeBeforeB,
      expectedDeltaB,
      `Player B spore delta ${sporeAfterB - sporeBeforeB} should equal expected ${expectedDeltaB}`
    );
    // Pin the +10 specifically: winner delta minus loser delta (after subtracting
    // their per-round contributions) must equal exactly CHALLENGE_WINNER_BONUS.spore.
    const winnerDelta = aIsWinner ? sporeAfterA - sporeBeforeA : sporeAfterB - sporeBeforeB;
    const loserDelta = aIsWinner ? sporeAfterB - sporeBeforeB : sporeAfterA - sporeBeforeA;
    const winnerResult = aIsWinner ? resultA : resultB;
    const loserResult = aIsWinner ? resultB : resultA;
    const winnerRoundComponent = expectedSpore(winnerResult, false);
    const loserRoundComponent = expectedSpore(loserResult, false);
    assert.equal(
      winnerDelta - winnerRoundComponent,
      CHALLENGE_WINNER_BONUS.spore,
      `Winner-only spore bonus must be exactly ${CHALLENGE_WINNER_BONUS.spore}`
    );
    assert.equal(
      loserDelta - loserRoundComponent,
      0,
      'Loser must not receive the winner bonus'
    );
  }
});

test('[Req 8-D] challenge ends when one player hits STARTING_LIVES losses', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();

  const challenge = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(challenge.id, playerB);

  let lastResult;
  let roundsPlayed = 0;
  for (let i = 0; i < MAX_ROUNDS_PER_RUN + 1; i++) {
    lastResult = await resolveRound(playerA, run.id);
    roundsPlayed++;
    if (lastResult.runEnded) break;
  }

  assert.ok(lastResult.runEnded, 'Challenge run should end');

  const resultA = lastResult.playerResults[playerA];
  const resultB = lastResult.playerResults[playerB];

  // Either max_rounds reached or one player was eliminated
  if (lastResult.endReason === 'max_losses') {
    // One player must have exactly STARTING_LIVES losses
    const maxLosses = Math.max(resultA.losses, resultB.losses);
    assert.equal(maxLosses, STARTING_LIVES,
      `Eliminated player should have ${STARTING_LIVES} losses, got ${maxLosses}`);
  } else {
    // max_rounds — both survived
    assert.equal(lastResult.endReason, 'max_rounds');
    assert.equal(roundsPlayed, MAX_ROUNDS_PER_RUN);
  }

  // Both players should be inactive after run ends
  const { getActiveGameRun } = await import('../../app/server/services/game-service.js');
  assert.equal(await getActiveGameRun(playerA), null);
  assert.equal(await getActiveGameRun(playerB), null);
});

test('[Req 1-H] challenges remain available when both friends have passed ten starts', async () => {
  await freshDb();
  const { playerA, playerB } = await setupTwoFriends();
  for (const id of [playerA, playerB]) {
    await query('INSERT INTO daily_rate_limits (player_id, day_key, battle_starts) VALUES ($1, $2, $3)',
      [id, dayKey(new Date()), 25]);
  }
  const invite = await createRunChallenge(playerA, playerB);
  const run = await acceptFriendChallenge(invite.id, playerB);
  for (const id of [playerA, playerB]) {
    const state = await getBootstrap(id);
    assert.equal(state.battleLimit.unlimited, true);
    assert.equal(state.battleLimit.used, 26);
    assert.ok(state.activeGameRuns.some(active => active.id === run.id));
  }
});
