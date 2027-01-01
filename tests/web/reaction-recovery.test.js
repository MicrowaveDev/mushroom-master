import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameRun } from '../../web/src/composables/useGameRun.js';
import { useReplay } from '../../web/src/composables/useReplay.js';

const sequence = ['left', 'up', 'right'];
const pending = {
  id: 'reaction', kind: 'attack', eventIndex: 2, sequence: [], expiresAt: null, serverNow: 1,
  battle: { id: 'reaction', events: [{}, {}] }
};
const result = {
  id: 'run', status: 'active', currentRound: 4, player: { coins: 7 },
  lastRound: { roundNumber: 3, battleId: 'battle' },
  battle: { id: 'battle', events: [{}, {}, { reaction: { kind: 'attack', before: 10, after: 11 } }, {}] },
  shopOffer: [{ artifactId: 'old' }], loadoutItems: []
};

function setup(t, respond) {
  const state = {
    sessionKey: 'session', screen: 'prep', gameRunResult: null,
    gameRun: { id: 'run', status: 'active', currentRound: 3, mode: 'solo', rounds: [] },
    bootstrap: { battleReactions: true, settings: { replaySpeed: 2 }, player: { id: 'player' } }
  };
  const calls = [];
  const original = { window: globalThis.window, history: globalThis.history, fetch: globalThis.fetch };
  globalThis.window = globalThis;
  globalThis.history = {
    state: { reaction: { id: 'reaction', gameRunId: 'run', playerId: 'player' } },
    replaceState(value) { this.state = value; }
  };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/game-run/run/ready');
    const body = JSON.parse(options.body);
    calls.push(body);
    return Response.json({ success: true, data: respond(body, calls.length) });
  };
  const goTo = screen => { state.screen = screen; };
  const replay = useReplay(state, goTo, () => ({}));
  t.after(() => {
    replay.stopReplay();
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const run = useGameRun(state, goTo, () => ({}), () => {}, replay.loadReplay);
  return { state, calls, run, replay };
}

test('[Req 6-M] reloading a settled reaction keeps purchases made in the next round in another tab', async t => {
  const { state, run, calls } = setup(t, () => result);
  const fresh = {
    ...state.gameRun, currentRound: 4, rounds: [result.lastRound], player: { coins: 4 },
    shopOffer: [{ artifactId: 'new' }], loadoutItems: [{ artifactId: 'purchased' }]
  };
  state.gameRun = fresh;
  state.gameRunShopOffer = fresh.shopOffer;
  state.builderItems = fresh.loadoutItems;
  assert.equal(await run.resumeReaction('reaction'), true);
  assert.deepEqual(calls, [{ reactionId: 'reaction', action: 'resume' }]);
  assert.equal(state.currentBattle.id, fresh.rounds.at(-1).battleId);
  // A standalone replay of the latest round returns to the existing workshop.
  assert.equal(state.gameRunResult, null);
  await run.continueToNextRound();
  assert.equal(state.gameRun, fresh);
  assert.equal(state.gameRun.player.coins, 4);
  assert.equal(state.gameRunShopOffer, fresh.shopOffer);
  assert.equal(state.builderItems, fresh.loadoutItems);
});

for (const action of ['answer', 'skip']) {
  test('[Req 6-M] lost Ready and ' + action + ' responses retry the original rated requests', async t => {
    const { state, run, calls, replay } = setup(t, (body, count) => {
      if (count === 1 || count === 4) throw new TypeError('Connection lost');
      if (body.action === 'open') return { pendingReaction: { ...pending, sequence, expiresAt: 2051 } };
      return body.action === action ? result : { pendingReaction: pending };
    });
    await run.signalReady(1);
    replay.stopReplay();
    assert.deepEqual(calls, Array(2).fill({ roundNumber: 3, reactions: true, periodic: true }));
    state.replayIndex = 1;
    assert.equal(replay.replayFinished.value, false);
    const live = state.currentBattle.liveReaction;
    await live.send('open');
    assert.deepEqual(live.sequence, sequence);
    await live.send(action, action === 'answer' ? sequence : undefined);
    assert.equal(live.phase, 'retry');
    assert.equal(live.answering, action === 'answer');
    await live.send('resume');
    assert.deepEqual(calls[3], calls[4]);
    assert.equal(calls[4].action, action);
    assert.equal(state.replayIndex, 2);
    assert.equal(state.currentBattle.id, 'battle');
    assert.equal(state.gameRun.currentRound, 4);
    assert.equal(state.gameRunResult.lastRound.battleId, 'battle');
    assert.equal(state.reactionFrame.index, 2);
    assert.equal(state.reactionFrame.request, state.replayRequest);
    await replay.loadReplay('battle', { battle: result.battle });
    assert.equal(state.reactionFrame, null);
  });
}

test('[Req 6-M] reconnect cannot extend the window, leaving discards an in-flight answer', async t => {
  const { state, run, replay, calls } = setup(t, body => {
    if (!body.action) return { pendingReaction: pending };
    if (body.action === 'answer') return result;
    return { pendingReaction: { ...pending, sequence, expiresAt: body.action === 'open' ? 801 : 1801 } };
  });
  await run.signalReady(2);
  replay.stopReplay();
  state.replayIndex = 1;
  const live = state.currentBattle.liveReaction;
  await live.send('open');
  const deadline = live.deadline;
  assert.equal(live.answering, false);
  await live.send('resume');
  assert.equal(live.deadline, deadline);
  const answer = live.send('answer', sequence);
  assert.equal(live.answering, true);
  await live.send('resume');
  state.screen = 'prep';
  state.replayRequest = null;
  await answer;
  assert.equal(calls.filter(body => body.action === 'answer').length, 1);
  assert.equal(state.gameRun.currentRound, 3);
  assert.equal(state.screen, 'prep');
  assert.equal(state.reactionFrame, null);
});

test('[Req 6-M] restore a newer window after a lost response and bind input only to that window', async t => {
  const first = { ...pending, windowId: 'w1', startIndex: 0 };
  const second = {
    ...pending, windowId: 'w2', startIndex: 2, eventIndex: 16,
    battle: { id: pending.id, events: [...result.battle.events, ...Array(12).fill({})] }
  };
  const { state, run, replay, calls } = setup(t, body => {
    if (!body.action) return { pendingReaction: first };
    if (body.action === 'resume') return { pendingReaction: second };
    if (body.action === 'open') return { pendingReaction: { ...second, sequence, expiresAt: 5651 } };
    return { ...result, battle: { ...result.battle, events: [...second.battle.events, {}, {}] } };
  });
  await run.signalReady();
  replay.stopReplay();
  const stale = state.currentBattle.liveReaction;
  assert.equal(history.state.reaction.windowId, 'w1');
  assert.equal(await run.resumeReaction('reaction'), true);
  replay.stopReplay();
  assert.equal(calls.at(-1).windowId, 'w1');
  assert.equal(history.state.reaction.windowId, 'w2');
  assert.equal(state.replayIndex, 2);
  assert.equal(state.currentBattle.events.length, 16);
  await stale.send('answer', sequence);
  assert.equal(calls.length, 2);
  const current = state.currentBattle.liveReaction;
  state.replayIndex = 15;
  await current.send('open');
  await current.send('answer', sequence);
  assert.deepEqual(calls.slice(2).map(({action,windowId}) => [action,windowId]), [['open','w2'],['answer','w2']]);
  assert.equal(state.replayIndex, 16);
  assert.equal(state.gameRun.currentRound, 4);
});

test('[Req 6-M] a retry returning an unopened prompt waits for visibility and the same navigation', async t => {
  const { state, run, replay, calls } = setup(t, () => ({ pendingReaction: pending }));
  await run.signalReady(2);
  replay.stopReplay();
  const live = state.currentBattle.liveReaction;
  const original = globalThis.document;
  globalThis.document = { hidden: true };
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  live.phase = 'retry';
  await live.send('resume');
  assert.equal(live.phase, 'windup');
  assert.equal(live.openPending, true);
  assert.equal(live.deadline, null);
  assert.deepEqual(live.sequence, []);
  globalThis.document.hidden = false;
  replay.beginReplayLoad();
  await live.send('open');
  assert.deepEqual(calls.map(call => call.action), [undefined, 'resume']);
});
test('[Req 6-M, 13-E] live prefixes and the settled tail hold 2× across long replay thresholds', async t => {
  const events = Array.from({ length: 130 }, () => ({}));
  const { state, run, replay } = setup(t, body => body.action === 'skip'
    ? { ...result, battle: { ...result.battle, events } }
    : { pendingReaction: { ...pending, eventIndex: 89, battle: { id: pending.id, events: events.slice(0,89) } } });
  t.mock.timers.enable({ apis: ['setInterval'] });
  await run.signalReady();
  t.mock.timers.tick(45 * 600);
  assert.equal(state.replayIndex, 45);
  assert.equal(replay.timing().delay, 600);
  assert.equal(replay.longBattleSpeedBoost.value, 1);
  t.mock.timers.tick(43 * 600);
  assert.equal(state.replayIndex, 88);
  await state.currentBattle.liveReaction.send('skip');
  assert.equal(state.replayIndex, 89);
  for (const index of [90, 120]) {
    t.mock.timers.tick((index - state.replayIndex) * 600);
    assert.equal(state.replayIndex, index);
    assert.equal(replay.timing().delay, 600);
    assert.equal(replay.timing().speed, 2);
  }
  assert.equal(state.bootstrap.settings.replaySpeed, 2);
  // Reopening the exact same receipt uses recording timing again.
  await replay.loadReplay('battle', { battle: state.gameRunResult.battle, startIndex: 90 });
  assert.equal(replay.timing().speed, 6);
  assert.equal(replay.timing().delay, 200);
});

for (const speed of [4, 8]) {
  test('[Req 6-M] saved ' + speed + '× starts automatic combat at the selected rate', async t => {
    const { state, run, calls, replay } = setup(t, () => ({
      ...result, battle: { ...result.battle, events: Array.from({ length: 100 }, () => ({})) }
    }));
    state.bootstrap.settings.replaySpeed = speed;
    await run.signalReady();
    assert.equal(calls[0].reactions, false);
    state.replayIndex = 90;
    assert.equal(replay.timing().delay, 1200 / speed);
    assert.equal(state.bootstrap.settings.replaySpeed, speed);
    replay.setReplaySpeed(1);
    assert.equal(replay.timing().speed, 1);
    assert.equal(state.bootstrap.settings.replaySpeed, speed);
  });
}
