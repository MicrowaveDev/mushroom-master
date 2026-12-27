import assert from 'node:assert/strict';
import test from 'node:test';
import { useSocial } from '../../web/src/composables/useSocial.js';

function incoming(id, busy = false) {
  return { id, incoming: true, busy };
}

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
    '/api/friends/challenges/challenge_1': { id: 'challenge_1', status: 'pending', inviteePlayerId: 'player' },
    '/api/friends/challenges/challenge_1/accept': { id: 'run_1' },
    '/api/bootstrap': { activeGameRun: { id: 'run_1' } },
    '/api/friends/challenges/challenge_1/decline': { id: 'challenge_1', status: 'declined' },
    '/api/wiki/characters/slug%20one': { section: 'characters', slug: 'slug one' }
  };
  const state = {
    sessionKey: 'session_social',
    bootstrap: { player: { id: 'player' } },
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
    const inbox = url === '/api/friends/challenges' && init.method === 'GET';
    return jsonResponse({ success: true, data: inbox ? { invitations: state.challenge ? [incoming('challenge_1')] : [] } : routes[url] });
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
    assert.equal(state.challengeSent.id, 'challenge_1');
    assert.equal(state.challenge, null);
    await social.openChallenge('challenge_1', { routeOptions: { replaceHistory: true } });
    await social.acceptChallenge({
      syncChallenge(data) { state.gameRun = data.activeGameRun; },
      resumeChallenge() { resumeCount += 1; }
    });
    state.challenge = { id: 'challenge_1', status: 'pending' };
    await social.declineChallenge();
    await social.openWiki('characters', 'slug one');
  } finally {
    globalThis.fetch = previousFetch;
  }

  assert.deepEqual(state.friends, [{ id: 'friend_1' }]);
  assert.equal(state.challenge, null);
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
    '/api/friends/challenges',
    '/api/friends/challenges/challenge_1',
    '/api/friends/challenges',
    '/api/friends/challenges/challenge_1/accept',
    '/api/bootstrap',
    '/api/friends/challenges',
    '/api/friends/challenges/challenge_1/decline',
    '/api/wiki/characters/slug%20one'
  ]);
  assert.ok(calls.every((call) => call.init.headers['X-Session-Key'] === 'session_social'));
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, JSON.stringify({ friendCode: 'friend-code' }));
  assert.equal(calls[1].init.method, 'GET');
  assert.equal(calls[2].init.body, JSON.stringify({ friendPlayerId: 'friend_1' }));
  assert.equal(calls[3].init.method, 'GET');
  assert.equal(calls[4].init.method, 'GET');
  assert.equal(calls[5].init.body, JSON.stringify({}));
});

test('accept retries only bootstrap after a mismatch and ignores a second tap', async (t) => {
  const state = { challenge: { id: 'invite', status: 'pending' }, screen: 'friends' };
  const social = useSocial(state, assert.fail);
  let checks = 0;
  let accepts = 0;
  let loads = 0;
  let resumed = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === '/api/friends/challenges') {
      checks++;
      return jsonResponse({ success: true, data: { invitations: [incoming('invite')] } });
    }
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
  assert.equal(state.challenge, null);
  assert.equal(state.challengeRetryRunId, 'shared');
  await social.declineChallenge();
  await social.acceptChallenge(actions);
  assert.equal(state.challenge, null);
  assert.deepEqual([checks, accepts, loads, resumed, state.error], [1, 1, 2, 1, '']);
});

test('accept ignores a late response after leaving the invitation or changing accounts', async (t) => {
  let onRequest;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    onRequest(init.method);
    const data = init.method === 'GET' ? { invitations: [incoming('invite')] } : { id: 'shared' };
    return jsonResponse({ success: true, data });
  });
  for (const stage of ['GET', 'POST']) {
    for (const change of [{ screen: 'home' }, { sessionKey: 'other' }, { challenge: null }]) {
      const challenge = { id: 'invite', status: 'pending' };
      const state = { challenge, screen: 'friends', sessionKey: 'self', error: '' };
      const requests = [];
      onRequest = method => {
        requests.push(method);
        if (method === stage) Object.assign(state, change);
      };
      await useSocial(state, assert.fail).acceptChallenge({ syncChallenge: assert.fail, resumeChallenge: assert.fail });
      assert.deepEqual(requests, stage === 'GET' ? ['GET'] : ['GET', 'POST']);
      assert.equal(state.error, '');
      assert.equal(challenge.gameRunId, undefined);
    }
  }
});

test('invitation loads cannot restore stale routes, account data or closed actions', async (t) => {
  const state = { sessionKey: 'first', challenge: null, error: '', bootstrap: { player: { id: 'viewer' } } };
  const routes = [];
  const social = useSocial(state, (_, params) => routes.push(params.challenge));
  t.mock.method(globalThis, 'fetch', async (url) => {
    const id = url.split('/').pop();
    if (id === 'missing') throw Error('missing');
    return jsonResponse({ success: true, data: { id, inviteePlayerId: 'viewer', status: id === 'closed' ? 'accepted' : 'pending' } });
  });
  const first = social.openChallenge('first');
  state.sessionKey = 'second';
  await first;
  const missing = social.openChallenge('missing');
  state.challengeRequest = null;
  await missing;
  assert.equal(state.error, '');
  assert.equal(state.challenge, null);
  await social.openChallenge('missing');
  assert.ok(state.error);
  assert.equal(state.challengeRequest, null);
  await Promise.all([social.openChallenge('old'), social.openChallenge('latest')]);
  assert.equal(state.challenge.id, 'latest');
  await social.openChallenge('closed');
  assert.equal(state.challenge, null);
  assert.deepEqual(routes, ['latest', 'closed']);
});

test('[Req 8-A, 8-F] only the recipient of an unexpired invitation may answer', async t => {
  const state = { bootstrap: { player: { id: 'receiver' } } };
  const social = useSocial(state, () => {});
  const data = { id: 'id', status: 'pending', challengerPlayerId: 'sender', inviteePlayerId: 'receiver' };
  t.mock.method(globalThis, 'fetch', async () => jsonResponse({ success: true, data }));
  for (const id of ['sender', 'stranger', 'receiver']) {
    state.bootstrap.player.id = id;
    await social.openChallenge('id');
    assert.equal(Boolean(state.challengeSent), id === 'sender');
    assert.equal(state.challenge?.id, id === 'receiver' ? 'id' : undefined);
  }
  data.expiresAt = new Date(0).toISOString();
  await social.openChallenge('id');
  assert.equal(state.challenge, null);
});

test('[Req 8-A] late send and decline responses cannot cross navigation or a session change', async t => {
  let fail = false;
  let posted;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method === 'GET') return jsonResponse({ success: true, data: { invitations: [incoming('original')] } });
    posted();
    if (fail) throw Error('late error');
    return jsonResponse({ success: true, data: { id: 'old' } });
  });
  for (fail of [false, true]) {
    for (const method of ['challengeFriend', 'declineChallenge']) {
      for (const change of [{ sessionKey: 'other' }, { screen: 'home' }, { challengeRequest: null }]) {
        const challenge = { id: 'original', status: 'pending' };
        const state = { sessionKey: 'one', screen: 'friends', challenge, error: '' };
        const navigations = [];
        const started = new Promise(resolve => { posted = resolve; });
        const pending = useSocial(state, screen => navigations.push(screen))[method]('friend');
        await started;
        Object.assign(state, change);
        await pending;
        assert.deepEqual(navigations, []);
        assert.equal(state.challenge, challenge);
        assert.equal(state.error, '');
        assert.ok(!state.challengeSent);
      }
    }
  }
});

test('[Req 8-A] accepting and declining the same invitation are mutually exclusive', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url === '/api/friends/challenges') {
      return jsonResponse({ success: true, data: { invitations: [incoming('id')] } });
    }
    const data = url === '/api/bootstrap' ? { activeGameRun: { id: 'run' } } : { id: 'run' };
    return jsonResponse({ success: true, data });
  });
  for (const accept of [true, false]) {
    const state = { challenge: { id: 'id', status: 'pending' } };
    const social = useSocial(state, assert.fail);
    const actions = { syncChallenge() {}, resumeChallenge() {} };
    calls.length = 0;
    const pending = accept ? social.acceptChallenge(actions) : social.declineChallenge();
    await Promise.all([pending, social.declineChallenge(), social.acceptChallenge(actions)]);
    assert.deepEqual(calls, accept ? ['/api/friends/challenges', '/api/friends/challenges/id/accept', '/api/bootstrap'] : ['/api/friends/challenges', '/api/friends/challenges/id/decline']);
    assert.equal(state.challenge, null);
  }
});

test('[Req 8-F, 15-J] suppress duplicate and reciprocal sends, including invitations from another tab', async t => {
  const state = { bootstrap: { player: { id: 'you' } } };
  const social = useSocial(state, () => {});
  const posts = [];
  const incoming = { id: 'in', status: 'pending', challengerPlayerId: 'other', inviteePlayerId: 'you' };
  const inbox = { invitations: [{ opponentId: 'other', id: 'in' }] };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method === 'GET') return jsonResponse({ success: true, data: url.endsWith('/in') ? incoming : inbox });
    const { friendPlayerId } = JSON.parse(init.body);
    posts.push(friendPlayerId);
    return jsonResponse({ success: true, data: { id: 'sent', status: 'pending', inviteePlayerId: friendPlayerId } });
  });
  await social.challengeFriend('friend');
  await social.challengeFriend('friend');
  await social.challengeFriend('other');
  assert.equal(state.challenge.id, 'in');
  await social.challengeFriend('other');
  await social.challengeFriend('third');
  assert.deepEqual(posts, ['friend', 'third']);
});

test('[Req 8-F] a link expiring while open cannot be accepted or declined', async t => {
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => { requests++; });
  for (const action of ['acceptChallenge', 'declineChallenge']) {
    const state = { challenge: { id: 'id', expiresAt: new Date(0).toISOString(), status: 'pending' } };
    await useSocial(state, assert.fail)[action]({});
    assert.equal(state.challenge, null);
  }
  assert.equal(requests, 0);
});

test('[Req 1-G, 8-F] recheck both players on accept and keep only a pending decline', async t => {
  let inbox;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([init.method, url]);
    return jsonResponse({ success: true, data: inbox });
  });
  for (const [active, busy] of [[true, false], [false, true], [true, true]]) {
    inbox = { active, invitations: [incoming('invite', busy)] };
    const state = { challenge: { id: 'invite', status: 'pending' } };
    const social = useSocial(state, assert.fail);
    calls.length = 0;
    await social.acceptChallenge({});
    assert.equal(state.challenge.blocked, true);
    await social.declineChallenge();
    assert.deepEqual(calls, [
      ['GET', '/api/friends/challenges'],
      ['GET', '/api/friends/challenges'],
      ['POST', '/api/friends/challenges/invite/decline']
    ]);
    assert.equal(state.challenge, null);
  }
  for (const invitations of [[], [incoming('other')], [{ id: 'invite', incoming: false }]]) {
    inbox = { invitations };
    for (const action of ['acceptChallenge', 'declineChallenge']) {
      const state = { challenge: { id: 'invite', status: 'pending' } };
      calls.length = 0;
      await useSocial(state, assert.fail)[action]({});
      assert.equal(state.challenge, null);
      assert.deepEqual(calls, [['GET', '/api/friends/challenges']]);
    }
  }
});
