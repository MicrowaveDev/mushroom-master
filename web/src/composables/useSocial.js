import { createMushroomGameApiClient } from '../api.js';

// Acceptance returns a shared run. Only bootstrap has this player's shop and loadout.
export async function challengeBootstrap(api, runId) {
  const bootstrap = await api.getRoute('bootstrap');
  if (!runId || bootstrap.activeGameRun?.id !== runId) throw Error('Challenge run unavailable');
  return bootstrap;
}

export function isPendingChallenge(challenge) {
  return challenge?.status === 'pending' &&
    (!challenge.expiresAt || Date.parse(challenge.expiresAt) > Date.now());
}

// Busy invitations can still be declined. Closed or expired ones have no actions.
export function checkIncoming(challenge, inbox) {
  const item = inbox.invitations.find(i => i.id === challenge.id && i.incoming);
  if (!item || !isPendingChallenge(challenge)) return null;
  return { ...challenge, blocked: Boolean(inbox.active || item.busy) };
}

export function awaitingResponse(state, friendId) {
  return (state.challenge?.challengerPlayerId === friendId && isPendingChallenge(state.challenge)) ||
    (state.challengeSent?.inviteePlayerId === friendId && isPendingChallenge(state.challengeSent));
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
    const token = state.challengeRequest;
    pendingWrite = current;
    try {
      await operation(current);
    } catch (error) {
      if (current()) state.error = error.message || 'Challenge unavailable';
    } finally {
      if (pendingWrite === current) pendingWrite = null;
      if (state.challengeRequest === token) state.challengeRequest = null;
    }
  }

  function challengeFriend(friendPlayerId, { stay = false } = {}) {
    if (state.challengeRetryRunId || awaitingResponse(state, friendPlayerId)) return;
    return writeChallenge(async current => {
      // The sidebar and a second tab may not know about the latest invitation.
      const api = gameApi();
      const inbox = await api.getRoute('friendChallenges');
      if (!current() || inbox.active) return;
      const existing = inbox.invitations.find(item => item.opponentId === friendPlayerId);
      if (existing) return openChallenge(existing.id);
      const sent = await api.postRoute('friendChallenges', {}, { friendPlayerId });
      if (!current()) return;
      state.challenge = null;
      state.error = '';
      if (!stay) goTo('friends', { challenge: sent.id });
      state.challengeSent = sent;
    });
  }

  async function openChallenge(challengeId, options = {}) {
    state.challenge = null;
    state.challengeSent = null;
    state.challengeRetryRunId = null;
    const current = beginRequest();
    const token = state.challengeRequest;
    try {
      const challenge = await gameApi().getRoute('friendChallenge', { challengeId });
      if (!current()) return;
      const playerId = state.bootstrap?.player?.id;
      const pending = playerId && isPendingChallenge(challenge);
      state.challenge = pending && challenge.inviteePlayerId === playerId ? challenge : null;
      goTo('friends', { challenge: challengeId }, options.routeOptions || {});
      state.challengeSent = pending && challenge.challengerPlayerId === playerId ? challenge : null;
    } catch (error) {
      if (current()) state.error = error.message || 'Could not load challenge';
    } finally {
      if (state.challengeRequest === token) state.challengeRequest = null;
    }
  }

  function canAnswer() {
    if (isPendingChallenge(state.challenge)) return true;
    state.challenge = null;
    return false;
  }

  function declineChallenge() {
    if (!canAnswer()) return;
    return writeChallenge(async current => {
      const api = gameApi();
      const inbox = await api.getRoute('friendChallenges');
      if (!current()) return;
      // Another device may already have answered. Busy players can still decline.
      if (checkIncoming(state.challenge, inbox)) {
        await api.postRoute('friendChallengeDecline', { challengeId: state.challenge.id }, {});
      }
      if (current()) state.challenge = null;
    });
  }

  function acceptChallenge(actions) {
    const { challenge, challengeRetryRunId } = state;
    if (!challengeRetryRunId && !canAnswer()) return;
    return writeChallenge(async current => {
      const api = gameApi();
      if (!challengeRetryRunId) {
        // Either player could have started a solo run since the last inbox poll.
        const inbox = await api.getRoute('friendChallenges');
        if (!current()) return;
        const checked = checkIncoming(challenge, inbox);
        if (!checked || checked.blocked) {
          state.challenge = checked;
          return;
        }
      }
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
