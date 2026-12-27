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

  async function challengeFriend(friendPlayerId, { stay = false } = {}) {
    try {
      state.challenge = await gameApi().postRoute('friendChallenges', {}, { friendPlayerId });
      if (!stay) goTo('friends', { challenge: state.challenge.id });
    } catch (error) {
      state.error = error.message || 'Could not send challenge';
    }
  }

  async function openChallenge(challengeId, options = {}) {
    const { sessionKey } = state;
    const request = Symbol();
    state.challengeRequest = request;
    const current = () => state.sessionKey === sessionKey && state.challengeRequest === request;
    try {
      const challenge = await gameApi().getRoute('friendChallenge', { challengeId });
      if (!current()) return;
      state.challenge = challenge.status === 'pending' ? challenge : null;
      goTo('friends', { challenge: challengeId }, options.routeOptions || {});
    } catch (error) {
      if (current()) state.error = error.message || 'Could not load challenge';
    }
  }

  let accepting = false;
  async function acceptChallenge(actions) {
    const { challenge, sessionKey, screen } = state;
    if (!challenge || accepting) return;
    const current = () => state.sessionKey === sessionKey && state.challenge === challenge && state.screen === screen;
    accepting = true;
    try {
      const api = gameApi();
      // Retrying a failed bootstrap must not submit an accepted invitation twice.
      if (!challenge.gameRunId) {
        const run = await api.postRoute('friendChallengeAccept', { challengeId: challenge.id }, {});
        if (!current()) return;
        challenge.gameRunId = run.id;
      }
      const bootstrap = await challengeBootstrap(api, challenge.gameRunId);
      if (!current()) return;
      state.error = '';
      state.challenge = null;
      actions.syncChallenge(bootstrap);
      actions.resumeChallenge();
    } catch (error) {
      if (current()) state.error = error.message || 'Could not accept challenge';
    } finally {
      accepting = false;
    }
  }

  async function declineChallenge() {
    if (!state.challenge) return;
    try {
      state.challenge = await gameApi().postRoute('friendChallengeDecline', { challengeId: state.challenge.id }, {});
    } catch (error) {
      state.error = error.message || 'Could not decline challenge';
    }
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
