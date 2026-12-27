import assert from 'node:assert/strict';
import test from 'node:test';
import { useSocial } from '../../web/src/composables/useSocial.js';

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: {
      get(name) {
        return name.toLowerCase() === 'content-type' ? 'application/json' : null;
      }
    },
    async json() {
      return payload;
    },
    async text() {
      return JSON.stringify(payload);
    }
  };
}

test('useSocial routes social and wiki calls through the shared route client', async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  const routes = {
    '/api/friends/add-by-code': [{ id: 'friend_1' }],
    '/api/friends/challenges': { id: 'challenge_1', status: 'pending' },
    '/api/friends/challenges/challenge_1': { id: 'challenge_1', status: 'pending' },
    '/api/friends/challenges/challenge_1/accept': { id: 'run_1' },
    '/api/bootstrap': { activeGameRun: { id: 'run_1' } },
    '/api/friends/challenges/challenge_1/decline': { id: 'challenge_1', status: 'declined' },
    '/api/wiki/characters/slug%20one': { section: 'characters', slug: 'slug one' }
  };
  const state = {
    sessionKey: 'session_social',
    friends: [],
    challenge: null,
    currentBattle: null,
    selectedWiki: null,
    error: ''
  };
  const navigation = [];
  let resetCount = 0;
  let resumeCount = 0;

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse({ success: true, data: routes[url] });
  };

  try {
    const social = useSocial(state, (screen, extra, routeOptions) => {
      navigation.push({ screen, extra, routeOptions });
    });

    await social.addFriend({
      target: {
        friendCode: { value: ' friend-code ' },
        reset() {
          resetCount += 1;
        }
      }
    });
    await social.challengeFriend('friend_1');
    await social.openChallenge('challenge_1', { routeOptions: { replaceHistory: true } });
    await social.acceptChallenge({
      syncChallenge(data) { state.gameRun = data.activeGameRun; },
      resumeChallenge() { resumeCount += 1; }
    });
    state.challenge = { id: 'challenge_1' };
    await social.declineChallenge();
    await social.openWiki('characters', 'slug one');
  } finally {
    globalThis.fetch = previousFetch;
  }

  assert.deepEqual(state.friends, [{ id: 'friend_1' }]);
  assert.deepEqual(state.challenge, { id: 'challenge_1', status: 'declined' });
  assert.equal(state.currentBattle, null);
  assert.deepEqual(state.gameRun, { id: 'run_1' });
  assert.deepEqual(state.selectedWiki, { section: 'characters', slug: 'slug one' });
  assert.equal(resetCount, 1);
  assert.equal(resumeCount, 1);
  assert.deepEqual(navigation, [
    { screen: 'friends', extra: { challenge: 'challenge_1' }, routeOptions: undefined },
    { screen: 'friends', extra: { challenge: 'challenge_1' }, routeOptions: { replaceHistory: true } },
    { screen: 'wiki-detail', extra: undefined, routeOptions: undefined }
  ]);
  assert.deepEqual(calls.map((call) => call.url), [
    '/api/friends/add-by-code',
    '/api/friends/challenges',
    '/api/friends/challenges/challenge_1',
    '/api/friends/challenges/challenge_1/accept',
    '/api/bootstrap',
    '/api/friends/challenges/challenge_1/decline',
    '/api/wiki/characters/slug%20one'
  ]);
  assert.ok(calls.every((call) => call.init.headers['X-Session-Key'] === 'session_social'));
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, JSON.stringify({ friendCode: 'friend-code' }));
  assert.equal(calls[1].init.body, JSON.stringify({ friendPlayerId: 'friend_1' }));
  assert.equal(calls[2].init.method, 'GET');
  assert.equal(calls[3].init.body, JSON.stringify({}));
});

test('accept retries only bootstrap after a mismatch and ignores a second tap', async (t) => {
  const state = { challenge: { id: 'invite' }, screen: 'friends' };
  const social = useSocial(state, assert.fail);
  let accepts = 0;
  let loads = 0;
  let resumed = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const data = url === '/api/bootstrap'
      ? { activeGameRun: { id: ++loads === 1 ? 'other' : 'shared' } }
      : { id: ++accepts === 1 ? 'shared' : 'duplicate' };
    return jsonResponse({ success: true, data });
  });
  const actions = {
    syncChallenge(data) { assert.equal(data.activeGameRun.id, 'shared'); },
    resumeChallenge() { resumed++; }
  };
  await Promise.all([social.acceptChallenge(actions), social.acceptChallenge(actions)]);
  assert.equal(resumed, 0);
  assert.ok(state.error);
  await social.acceptChallenge(actions);
  assert.equal(state.challenge, null);
  assert.deepEqual([accepts, loads, resumed, state.error], [1, 2, 1, '']);
});

test('accept ignores a late response after leaving the invitation or changing accounts', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse({ success: true, data: { id: 'shared' } }));
  for (const change of [{ screen: 'home' }, { sessionKey: 'other' }, { challenge: null }]) {
    const challenge = { id: 'invite' };
    const state = { challenge, screen: 'friends', sessionKey: 'self', error: '' };
    const pending = useSocial(state, assert.fail).acceptChallenge({ syncChallenge: assert.fail, resumeChallenge: assert.fail });
    Object.assign(state, change);
    await pending;
    assert.equal(state.error, '');
    assert.equal(challenge.gameRunId, undefined);
  }
});

test('invitation loads cannot restore stale routes, account data or closed actions', async (t) => {
  const state = { sessionKey: 'first', challenge: null, error: '' };
  const routes = [];
  const social = useSocial(state, (_, params) => routes.push(params.challenge));
  t.mock.method(globalThis, 'fetch', async (url) => {
    const id = url.split('/').pop();
    if (id === 'missing') throw Error('missing');
    return jsonResponse({ success: true, data: { id, status: id === 'closed' ? 'accepted' : 'pending' } });
  });
  const first = social.openChallenge('first');
  state.sessionKey = 'second';
  await first;
  const missing = social.openChallenge('missing');
  state.challengeRequest = null;
  await missing;
  assert.equal(state.error, '');
  assert.equal(state.challenge, null);
  await Promise.all([social.openChallenge('old'), social.openChallenge('latest')]);
  assert.equal(state.challenge.id, 'latest');
  await social.openChallenge('closed');
  assert.equal(state.challenge, null);
  assert.deepEqual(routes, ['latest', 'closed']);
});
