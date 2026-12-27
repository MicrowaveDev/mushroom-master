import { createMushroomGameApiClient } from '../api.js';

// Acceptance returns a shared run. Only bootstrap has this player's shop and loadout.
export async function challengeBootstrap(api, runId) {
  const bootstrap = await api.getRoute('bootstrap');
  if (!runId || bootstrap.activeGameRun?.id !== runId) throw Error('Challenge run unavailable');
  return bootstrap;
}

export function useSocial(state, goTo) {
  function gameApi() {
    return createMushroomGameApiClient(state.sessionKey);
  }

  async function addFriend(event) {
    try {
      const friendCode = event.target.friendCode.value.trim();
      state.friends = await gameApi().postRoute('friendsAddByCode', {}, { friendCode });
      event.target.reset();
    } catch (error) {
      state.error = error.message || 'Could not add friend';
    }
  }

  // goTo and popstate invalidate challengeRequest, including same-screen navigation.
  // A new account or route must not wait on the previous viewer's mutation.
  let pendingWrite;
  function beginRequest() {
    const { sessionKey, screen, challenge } = state;
    const token = Symbol();
    state.challengeRequest = token;
    return () => state.sessionKey === sessionKey && state.screen === screen &&
      state.challengeRequest === token && state.challenge === challenge;
  }

  async function writeChallenge(operation) {
    if (pendingWrite?.()) return;
    const current = beginRequest();
    pendingWrite = current;
    try {
      await operation(current);
    } catch (error) {
      if (current()) state.error = error.message || 'Challenge unavailable';
    } finally {
      if (pendingWrite === current) pendingWrite = null;
    }
  }

  function challengeFriend(friendPlayerId, { stay = false } = {}) {
    if (state.challengeRetryRunId) return;
    return writeChallenge(async current => {
      const sent = await gameApi().postRoute('friendChallenges', {}, { friendPlayerId });
      if (!current()) return;
      state.challenge = null;
      state.error = '';
      if (!stay) goTo('friends', { challenge: sent.id });
      state.challengeSent = true;
    });
  }

  async function openChallenge(challengeId, options = {}) {
    state.challenge = null;
    state.challengeSent = false;
    state.challengeRetryRunId = null;
    const current = beginRequest();
    try {
      const challenge = await gameApi().getRoute('friendChallenge', { challengeId });
      if (!current()) return;
      const playerId = state.bootstrap?.player?.id;
      const pending = playerId && challenge.status === 'pending' &&
        (!challenge.expiresAt || Date.parse(challenge.expiresAt) > Date.now());
      state.challenge = pending && challenge.inviteePlayerId === playerId ? challenge : null;
      goTo('friends', { challenge: challengeId }, options.routeOptions || {});
      state.challengeSent = Boolean(pending && challenge.challengerPlayerId === playerId);
    } catch (error) {
      if (current()) state.error = error.message || 'Could not load challenge';
    }
  }

  function declineChallenge() {
    if (!state.challenge) return;
    return writeChallenge(async current => {
      await gameApi().postRoute('friendChallengeDecline', { challengeId: state.challenge.id }, {});
      if (current()) state.challenge = null;
    });
  }

  function acceptChallenge(actions) {
    const { challenge, challengeRetryRunId } = state;
    if (!challenge && !challengeRetryRunId) return;
    return writeChallenge(async current => {
      const api = gameApi();
      const runId = challengeRetryRunId ||
        (await api.postRoute('friendChallengeAccept', { challengeId: challenge.id }, {})).id;
      if (!current()) return;
      // The server already accepted. A failed refresh can only retry bootstrap.
      let bootstrap;
      try {
        bootstrap = await challengeBootstrap(api, runId);
      } catch {
        if (!current()) return;
        state.challenge = null;
        if (state.screen !== 'friends') goTo('friends');
        state.challengeRetryRunId = runId;
        return;
      }
      if (!current()) return;
      state.error = '';
      state.challenge = null;
      state.challengeRetryRunId = null;
      actions.syncChallenge(bootstrap);
      actions.resumeChallenge();
    });
  }

  async function openWiki(section, slug) {
    try {
      state.selectedWiki = await gameApi().getRoute('wikiEntry', { section, slug });
      goTo('wiki-detail');
    } catch (error) {
      state.error = error.message || 'Could not load wiki entry';
    }
  }

  return { addFriend, challengeFriend, openChallenge, acceptChallenge, declineChallenge, openWiki };
}
