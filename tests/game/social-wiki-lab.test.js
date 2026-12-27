import test from 'node:test';
import assert from 'node:assert/strict';
import { addFriendByCode, acceptFriendChallenge, createRunChallenge, getFriends, getLeaderboard, getPlayerState, saveLocalTestRun } from '../../app/server/services/game-service.js';
import { declineFriendChallenge, getChallengeInbox } from '../../app/server/services/player-service.js';
import { query } from '../../app/server/db.js';
import { getWikiEntry, getWikiHome } from '../../app/server/wiki.js';
import { createPlayer, freshDb, saveSetup } from './helpers.js';

test('[Req 8-A, 8-F] friend codes + challenge accept creates a shared game run', async () => {
  // The legacy single-battle "challenge_type=battle" path was deleted
  // 2026-04-13. All friend challenges are now run challenges that produce
  // a shared game_run with both players as participants.
  await freshDb();
  const challenger = await createPlayer({ telegramId: 401, username: 'challenger' });
  const invitee = await createPlayer({ telegramId: 402, username: 'invitee' });

  await saveSetup(challenger.player.id, 'morra');
  await saveSetup(invitee.player.id, 'lomie');

  const inviteeProfile = await getPlayerState(invitee.player.id);
  const challengerProfile = await getPlayerState(challenger.player.id);
  await addFriendByCode(challenger.player.id, inviteeProfile.player.friendCode);
  await addFriendByCode(invitee.player.id, challengerProfile.player.friendCode);
  const friends = await getFriends(challenger.player.id);
  assert.equal(friends.length, 1);

  const challenge = await createRunChallenge(challenger.player.id, invitee.player.id);
  assert.ok(challenge.id);
  assert.equal(challenge.challengeType, 'run');

  const outsider = await createPlayer({ telegramId: 403, username: 'other' });
  assert.deepEqual((await getChallengeInbox(outsider.player.id)).invitations, []);
  const incoming = await getChallengeInbox(invitee.player.id);
  assert.equal(incoming.invitations[0].incoming, true);
  assert.equal(incoming.invitations[0].busy, false);
  assert.equal(incoming.invitations[0].opponentId, challenger.player.id);
  assert.ok(!JSON.stringify(incoming).includes(challenge.challengeToken));
  assert.equal((await getChallengeInbox(challenger.player.id)).invitations[0].incoming, false);
  const expired = await createRunChallenge(challenger.player.id, invitee.player.id);
  await query('UPDATE friend_challenges SET expires_at = $1 WHERE id = $2', [new Date(0).toISOString(), expired.id]);
  assert.deepEqual(await getChallengeInbox(invitee.player.id), incoming);

  const acceptedRun = await acceptFriendChallenge(challenge.id, invitee.player.id);
  assert.equal(acceptedRun.mode, 'challenge');
  assert.equal(acceptedRun.status, 'active');
  assert.ok(acceptedRun.players[challenger.player.id]);
  assert.ok(acceptedRun.players[invitee.player.id]);

  assert.deepEqual(await getChallengeInbox(challenger.player.id), {
    active: true, challengeRunId: acceptedRun.id, invitations: []
  });
  const leaderboard = await getLeaderboard();
  // Both players exist on the leaderboard at default rating (1000) since
  // no rounds have been resolved yet.
  assert.ok(leaderboard.find((entry) => entry.id === challenger.player.id));
  assert.ok(leaderboard.find((entry) => entry.id === invitee.player.id));
});

test('[Req 15-J] reciprocal invitations stay blocked until the last incoming challenge is declined', async () => {
  await freshDb();
  const { player: a } = await createPlayer();
  const { player: b } = await createPlayer();
  await addFriendByCode(a.id, b.friend_code);

  // Direct repeats are allowed. A stale inbox must not enable a counter-invitation.
  const first = await createRunChallenge(a.id, b.id);
  const second = await createRunChallenge(a.id, b.id);
  await declineFriendChallenge(first.id, b.id);
  await assert.rejects(createRunChallenge(b.id, a.id), /pending challenge/);
  const inbox = await getChallengeInbox(b.id);
  assert.deepEqual(inbox.invitations.map(invite => invite.id), [second.id]);

  await declineFriendChallenge(second.id, b.id);
  const reverse = await createRunChallenge(b.id, a.id);
  assert.equal((await getChallengeInbox(a.id)).invitations[0].id, reverse.id);
});

test('wiki pages and local ai lab route are available in non-production', async () => {
  await freshDb();
  const wikiHome = await getWikiHome();
  assert.ok(wikiHome.characters.length >= 5);
  assert.ok(wikiHome.glossary.length >= 1);
  assert.ok(wikiHome.glossary.find((entry) => entry.slug === 'spore'));

  const corven = await getWikiEntry('characters', 'corven', 0);
  assert.equal(wikiHome.characters.find(entry => entry.slug === 'corven')?.imagePath, '/portraits/corven/default.png');
  assert.match(corven.markdown, /Чёрный Реквием/);
  assert.match(corven.markdown, /Эхо Пепла/);
  assert.ok(corven.sections.every(section => !section.locked));
  assert.ok(corven.relatedEntries.some(entry => entry.slug === 'morra'));

  const wikiEntry = await getWikiEntry('characters', 'thalla');
  assert.match(wikiEntry.markdown, /Тхалла/);
  assert.equal(typeof wikiEntry.html, 'string');
  assert.ok(Array.isArray(wikiEntry.sections), 'sections array present');
  assert.ok(wikiEntry.sections.length > 0);
  assert.ok(Array.isArray(wikiEntry.sections[0].blocks), 'structured blocks present');
  assert.equal(wikiEntry.sections[0].blocks[0].type, 'heading');
  assert.ok(Array.isArray(wikiEntry.relatedEntries), 'related entries present');
  assert.ok(wikiEntry.relatedEntries.find((entry) => entry.slug === 'ygg-mycel'));

  const lockedEntry = await getWikiEntry('characters', 'thalla', 0);
  assert.equal(lockedEntry.sections[0].locked, true);
  assert.deepEqual(lockedEntry.sections[0].blocks, []);

  const locationEntry = await getWikiEntry('locations', 'ygg-mycel');
  assert.equal(locationEntry.sections[0].locked, false);
  assert.equal(locationEntry.sections[0].blocks[0].type, 'heading');

  const run = await saveLocalTestRun({
    fixtureNarration: 'Thalla stuns Kirt on round one.',
    variants: [{ name: 'ru', model: 'gpt-4.1-mini', prompt: 'Опиши бой.' }],
    results: [{ output: '[mock] ok', latencyMs: 0 }]
  });
  assert.ok(run.id);
});
