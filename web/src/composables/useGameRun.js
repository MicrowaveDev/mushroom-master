import { REACTION_INPUT_MS } from '../../../app/shared/battle-reaction-timing.js';
import { getBackpackLoadoutRevision } from '@microwavedev/backpack-game-core/modules/loadout';
import { authStorage } from './authStorage.js';
import { mushroomBackpackRows } from './useBackpackInteraction.js';
import { createMushroomGameApiClient } from '../api.js';
import { getArtifactPrice } from '../artifacts/grid.js';
import { messages } from '../i18n.js';
import { normalizeRotation } from '../../../app/shared/bag-shape.js';
import { calculateSeasonAbandonPenalty, calculateSeasonPoints } from '../../../app/shared/season-levels.js';
import {
  preferredReplaySpeed,
  gameRunCompletionResultViewState,
  gameRunReadyResultViewState,
  gameRunRoundTransitionViewState,
  gameRunStartResultViewState,
  runShopBuyResultViewState,
  runShopRefreshResultViewState,
  runShopSellResultViewState
} from '@microwavedev/backpack-game-core/client-view-model';
import { projectLoadoutItems } from './loadout-projection.js';

// Give each field start and recovery read its own deadline. Older WebViews
// may lack AbortSignal.timeout or leave fetch pending even after abort.
async function fieldRequest(send) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Field request timed out'));
    }, 8000);
  });
  try {
    return await Promise.race([send({ signal: controller.signal }), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export function useGameRun(state, goTo, getArtifact, refreshBootstrap, loadReplay, feedback = {}) {
  let loadoutSaveQueue = Promise.resolve();
  const haptics = {
    impact: typeof feedback.impact === 'function' ? feedback.impact : () => {},
    notify: typeof feedback.notify === 'function' ? feedback.notify : () => {},
    selectionChanged: typeof feedback.selectionChanged === 'function' ? feedback.selectionChanged : () => {}
  };

  function gameApi() {
    return createMushroomGameApiClient(state.sessionKey);
  }

  function buildLoadoutPayloadItems() {
    const rotationForRowId = (rowId) => {
      const entry = rowId != null ? state.rotatedBags.find((b) => b.id === rowId) : null;
      return normalizeRotation(entry?.rotation ?? (entry ? 1 : 0));
    };
    const withId = (entry, id) => (id ? { id, ...entry } : entry);
    const payload = [];

    for (const bag of state.activeBags) {
      const artifact = getArtifact(bag.artifactId);
      if (!artifact) continue;
      payload.push(withId({
        artifactId: bag.artifactId,
        x: bag.anchorX ?? 0,
        y: bag.anchorY ?? 0,
        width: artifact.width, height: artifact.height,
        active: 1,
        rotated: rotationForRowId(bag.id)
      }, bag.id));
    }
    for (const slot of state.containerItems) {
      const artifact = getArtifact(slot.artifactId);
      if (!artifact || artifact.family !== 'bag') continue;
      payload.push(withId({
        artifactId: slot.artifactId, x: -1, y: -1,
        width: artifact.width, height: artifact.height,
        active: 0,
        rotated: rotationForRowId(slot.id)
      }, slot.id));
    }

    for (const item of state.builderItems) {
      payload.push(withId({
        artifactId: item.artifactId,
        x: item.x, y: item.y,
        width: item.width, height: item.height, rotated: item.rotated || 0
      }, item.id));
    }

    // Non-bag container items (not placed)
    for (const slot of state.containerItems) {
      const artifact = getArtifact(slot.artifactId);
      if (!artifact || artifact.family === 'bag') continue;
      payload.push(withId({
        artifactId: slot.artifactId, x: -1, y: -1,
        width: slot.width ?? artifact.width, height: slot.height ?? artifact.height,
        rotated: slot.rotated || 0
      }, slot.id));
    }
    return payload;
  }

  function enqueueRunLoadoutSave({ strict = false, expectedLoadoutRevision, attemptId } = {}) {
    if (!state.gameRun || !state.bootstrap?.activeMushroomId) return Promise.resolve(null);
    const snapshot = {
      gameRunId: state.gameRun.id,
      roundNumber: state.gameRun.currentRound,
      mushroomId: state.bootstrap.activeMushroomId,
      items: buildLoadoutPayloadItems(),
      ...(expectedLoadoutRevision ? { loadoutRevision: expectedLoadoutRevision } : {})
    };
    const request = loadoutSaveQueue.then(() => {
      const api = gameApi();
      return api.request(api.routePath('artifactLoadout'), {
        method: 'PUT',
        ...(attemptId ? { headers: { 'X-Request-Id': attemptId } } : {}),
        body: snapshot
      });
    });
    loadoutSaveQueue = request.catch(() => null);
    return strict ? request : loadoutSaveQueue;
  }

  function projectRunLoadout(run) {
    const allArtifacts = state.bootstrap?.artifacts || [];
    const bagsSet = new Set(allArtifacts.filter((a) => a.family === 'bag').map((a) => a.id));
    const artifactById = new Map(allArtifacts.map((a) => [a.id, a]));
    const projected = projectLoadoutItems(run.loadoutItems || [], bagsSet, (id) => artifactById.get(id));
    state.builderItems = projected.builderItems;
    state.containerItems = projected.containerItems;
    state.activeBags = projected.activeBags;
    state.rotatedBags = projected.rotatedBags;
    state.freshPurchases = projected.freshPurchases;
  }

  function attachActiveRunToBootstrap(run) {
    if (!state.bootstrap) return;
    const activeGameRuns = Array.isArray(state.bootstrap.activeGameRuns)
      ? state.bootstrap.activeGameRuns.filter((item) => item.mushroomId !== run.mushroomId)
      : [];
    activeGameRuns.push(run);
    state.bootstrap.activeGameRun = run;
    state.bootstrap.activeGameRuns = activeGameRuns;
    if (state.bootstrap.battleLimit) {
      state.bootstrap.battleLimit = {
        ...state.bootstrap.battleLimit,
        used: Number(state.bootstrap.battleLimit.used || 0) + 1
      };
    }
  }

  // A failed transport can hide a committed start. Keep Retry read-only until
  // bootstrap confirms that this player has no active run for the selected hero.
  let unconfirmedStart = null;

  async function startFieldSolo(heroId, playerId, current) {
    const api = gameApi();

    async function reconcile() {
      let fresh;
      try {
        fresh = await fieldRequest(options => api.getRoute('bootstrap', {}, options));
      } catch (cause) {
        throw Object.assign(new Error('Unconfirmed start', { cause }), { unconfirmedStart: true });
      }
      if (!current() || fresh.player?.id !== playerId ||
          (fresh.activeCharacterId || fresh.activeMushroomId) !== heroId ||
          !Array.isArray(fresh.activeGameRuns)) {
        throw new Error('Arena selection changed');
      }
      const run = fresh.activeGameRuns.find(item => item.mushroomId === heroId);
      if (run) {
        if (!run.id || run.mode !== 'solo' || run.status !== 'active' || run.player?.playerId !== playerId ||
            run.id !== fresh.activeGameRun?.id) throw new Error('Active run changed');
      } else if (fresh.activeGameRun) {
        throw new Error('Inconsistent active run');
      }
      unconfirmedStart = null;
      return run && { run, snapshot: fresh };
    }

    if (!current()) throw new Error('Arena selection changed');
    if (unconfirmedStart?.playerId === playerId && unconfirmedStart.heroId === heroId) {
      const recovered = await reconcile();
      if (recovered) return recovered;
      // Check run is read-only. Only a separate Retry may spend an attempt.
      throw new Error('No active run');
    }
    let started;
    try {
      started = await fieldRequest(options => api.postRoute('gameRunStart', {}, { mode: 'solo' }, options));
      if (!started?.id) throw new Error('Missing start response');
    } catch (error) {
      if (!current()) throw error;
      unconfirmedStart = { playerId, heroId };
      const recovered = await reconcile();
      if (!recovered) throw error;
      return recovered;
    }
    if (!current() || started.mushroomId !== heroId || started.player?.playerId !== playerId) {
      throw new Error('Arena selection changed');
    }
    return { run: started };
  }

  async function startNewGameRun(mode = 'solo', options = {}) {
    if (state.startingRun) return;
    state.startingRun = true;
    try {
      state.error = '';
      const { sessionKey, bootstrap } = state;
      const playerId = bootstrap?.player?.id;
      const { fieldHeroId } = options;
      const current = () => !fieldHeroId || (
        state.sessionKey === sessionKey && authStorage.getItem('sessionKey') === sessionKey &&
        state.bootstrap === bootstrap && bootstrap.player?.id === playerId &&
        (bootstrap.activeCharacterId || bootstrap.activeMushroomId) === fieldHeroId
      );
      const { run, snapshot } = fieldHeroId
        ? await startFieldSolo(fieldHeroId, playerId, current)
        : { run: await gameApi().postRoute('gameRunStart', {}, { mode }) };
      if (!current()) throw new Error('Arena selection changed');
      const viewState = gameRunStartResultViewState(run);
      state.gameRun = viewState.run;
      state.gameRunRounds = viewState.rounds;
      state.gameRunShopOffer = viewState.shopOffer;
      state.gameRunRefreshCount = viewState.refreshCount;
      state.gameRunResult = viewState.result;
      state.fusionRevealQueue = viewState.fusionRevealQueue;
      projectRunLoadout(viewState.run);
      if (snapshot) {
        // The server already counted this start. Keep unrelated field state intact.
        bootstrap.activeGameRuns = snapshot.activeGameRuns;
        bootstrap.activeGameRun = run;
        bootstrap.battleLimit = snapshot.battleLimit;
        state.gameRunRounds = run.rounds || [];
      } else {
        attachActiveRunToBootstrap(viewState.run);
      }
      if (options.beforePrep && await options.beforePrep() === false) return;
      if (!current()) return;
      goTo('prep', {}, { skipTransition: !!options.skipTransition });
    } catch (error) {
      if (options.throwOnError) throw error;
      state.error = error.message || 'Could not start game run';
    } finally {
      state.startingRun = false;
    }
  }

  function resumeGameRun(options = {}) {
    if (!state.gameRun) return;
    state.gameRunResult = null;
    goTo('prep', {}, options);
  }

  // Challenge HTTP and SSE may both deliver the same player's partial
  // result. Resolve the full run once, including its status and bonuses.
  let challengeBattle = '';
  async function receiveChallenge(data) {
    const battleId = data.lastRound?.battleId;
    const gameRunId = state.gameRun?.id;
    if (!battleId || !gameRunId || challengeBattle === battleId || state.screen !== 'prep') return;
    challengeBattle = battleId;
    try {
      const run = await gameApi().getRoute('gameRun', { gameRunId });
      if (state.screen !== 'prep' || state.gameRun?.id !== gameRunId || run.lastRound?.battleId !== battleId) return;
      state.gameRun = run;
      state.gameRunRounds = run.rounds.filter(r => r.playerId === state.bootstrap.player.id);
      state.gameRunResult = { ...run, loadoutItems:data.loadoutItems, fusions:data.fusions || run.fusions };
      await loadReplay(battleId, { battle:data.battle });
    } catch (error) {
      challengeBattle = '';
      state.error = error.message;
      await refreshBootstrap();
    }
  }

  async function finishRound(data, playback = {}) {
    if (state.bootstrap?.pendingReaction) state.bootstrap.pendingReaction = null;
    const viewState = gameRunReadyResultViewState(data, {
      run: state.gameRun,
      previousRounds: state.gameRun.rounds
    });
    state.gameRunResult = viewState.result;
    state.gameRunRounds = viewState.rounds;
    state.gameRun = viewState.run;
    if (viewState.shouldLoadReplay && loadReplay) {
      await loadReplay(viewState.battleId, { battle: viewState.battle, ...playback });
    } else if (viewState.shouldShowComplete) {
      goTo('runComplete', { gameRunId: viewState.completionGameRunId || state.gameRun.id });
    } else {
      goTo('prep');
    }
  }

  function postReaction(gameRunId, reactionId, action, input, windowId) {
    const api = gameApi();
    return fieldRequest(({ signal }) => api.request(api.routePath('gameRunReady', { gameRunId }), {
      method: 'POST', signal, body: { reactionId, action, input, windowId }
    }));
  }

  // Pending battles are live only on this navigation. Never decorate a
  // recorded event with callbacks or let a late response replace another run.
  async function playPrefix(pending, speed, restoring = false, previousIndex = null) {
    const { id, battle, sequence, kind, eventIndex, windowId } = pending;
    const gameRunId = state.gameRun.id;
    state.bootstrap.pendingReaction = { id, windowId, gameRunId, speed };
    const session = state.sessionKey;
    const active = () => state.sessionKey === session && state.gameRun?.id === gameRunId &&
      state.screen === 'replay' && state.currentBattle?.liveReaction?.send === send && state.currentBattle.liveReaction.current();
    const remaining = p => Math.max(0, Math.min(REACTION_INPUT_MS, p.expiresAt - p.serverNow));
    let decision = null;
    async function send(action, input) {
      if (!active()) return;
      const live = state.currentBattle.liveReaction;
      if (action === 'auto') live.automatic = true;
      if (live.busy) return;
      if (live.automatic && !decision) action = windowId ? 'auto' : 'skip';
      // Once the player has answered or skipped, a transport retry must
      // settle that exact decision, never reopen a second input attempt.
      if (decision) ({ action, input } = decision);
      else if (['answer','skip','timeout','auto'].includes(action)) decision = { action, input };
      // A retry can return the same unopened window after the tab went
      // into the background. Do not start its server clock there.
      if (action === 'open' && globalThis.document?.hidden) {
        live.phase = 'windup';
        live.openPending = true;
        return;
      }
      live.openPending = false;
      live.busy = true;
      live.answering = action === 'answer' && input?.length === 3;
      live.phase = 'waiting';
      try {
        const response = await postReaction(gameRunId, id, action, input, windowId);
        if (!active()) return;
        const window = response.pendingReaction;
        if (window && window.windowId !== windowId) {
          // A successful POST may have lost its response. Always join the
          // returned window, starting with the first unseen recorded frame.
          await playPrefix(window, state.replaySpeed, true, eventIndex);
          if (live.automatic && state.currentBattle?.liveReaction?.send !== send) {
            state.currentBattle?.liveReaction?.send('auto');
          }
          return;
        }
        if (window) {
          if (!window.expiresAt) {
            live.busy = false;
            return await send('open');
          }
          live.sequence = window.sequence;
          live.deadline = Math.min(live.deadline || Infinity, performance.now() + remaining(window));
          if (live.automatic || state.replaySpeed >= 4) {
            live.busy = false;
            return await send('auto');
          }
          live.phase = 'input';
          return;
        }
        // Fast-forward during the prefix skips only the input. Preserve the
        // next unplayed event and the player's selected playback speed.
        await finishRound(response, {
          startIndex: Math.min(eventIndex, state.replayIndex + 1),
          reactionIndex: eventIndex,
          roundPlayback: { battleSpeed: live.battleSpeed || state.bootstrap.settings?.battleSpeed },
          speed: state.replaySpeed,
          routeOptions: { replaceHistory: true, skipTransition: true }
        });
      } catch {
        if (active()) live.phase = 'retry';
      } finally {
        live.busy = false;
      }
    }
    const opened = pending.expiresAt != null;
    battle.liveReaction = {
      sequence, kind, send, eventIndex, windowId, firstPrompt: !(previousIndex ?? pending.startIndex),
      battleSpeed: pending.battleSpeed,
      keepalive: () => {
        if (windowId && active() && state.currentBattle.liveReaction.phase === 'prefix') {
          postReaction(gameRunId, id, 'keepalive', undefined, windowId).catch(() => {});
        }
      },
      step: haptics.selectionChanged,
      phase: opened ? 'input' : 'prefix',
      deadline: opened ? performance.now() + remaining(pending) : null
    };
    await loadReplay(id, {
      battle, speed, startIndex: opened ? eventIndex - 1 : previousIndex ?? pending.startIndex ?? 0,
      reactionIndex: previousIndex,
      routeOptions: { replaceHistory: restoring, skipTransition: true }
    });
    if (active()) history.replaceState({
      ...history.state, reaction: { id, windowId, gameRunId, speed, playerId: state.bootstrap.player.id }
    }, '');
  }

  async function resumeReaction(replayId) {
    const saved = history.state?.reaction;
    const bookmark = saved?.id === replayId && saved?.playerId === state.bootstrap.player.id ? saved : null;
    const pending = bookmark || state.bootstrap.pendingReaction;
    if (!pending || (replayId && pending.id !== replayId)) return false;
    const { gameRunId, id } = pending;
    if (!bookmark && state.gameRun?.id !== gameRunId) return false;
    const session = state.sessionKey;
    const request = Symbol('resume-reaction');
    state.replayRequest = request;
    const current = () => state.sessionKey === session && state.replayRequest === request;
    try {
      const response = await postReaction(gameRunId, id, 'resume', undefined, pending.windowId);
      if (!current()) return true;
      if (!state.gameRun && response.lastRound) {
        const run = await fieldRequest(options => gameApi().getRoute('gameRun', { gameRunId }, options));
        if (!current()) return true;
        if (run.lastRound?.battleId === response.lastRound.battleId) state.gameRun = run;
      }
      // Compare against the fought round, not the next round in the receipt.
      // Another tab may already have spent coins in that very next workshop.
      if (state.gameRun?.id !== gameRunId || state.gameRun.currentRound > response.lastRound?.roundNumber ||
          (state.gameRun.status === 'completed' && response.status === 'active')) {
        if (!response.lastRound?.battleId) return false;
        await loadReplay(response.lastRound.battleId, {
          battle: response.battle, routeOptions: { replaceHistory: true, skipTransition: true }
        });
        return true;
      }
      if (response.pendingReaction) {
        await playPrefix(response.pendingReaction, pending.speed || 2, true);
      } else {
        await finishRound(response, {
          roundPlayback: { battleSpeed: state.bootstrap.settings?.battleSpeed },
          routeOptions: { replaceHistory: true, skipTransition: true }
        });
      }
      return true;
    } catch {
      if (!current()) return true;
      state.bootstrapFailed = true;
      return true;
    }
  }

  async function signalReady() {
    if (!state.gameRun || state.actionInFlight) return;
    state.actionInFlight = true;
    const run = state.gameRun;
    const session = state.sessionKey;
    const current = () => session === state.sessionKey && run.id === state.gameRun?.id;
    const speed = preferredReplaySpeed(state.bootstrap?.settings);
    const reactions = state.bootstrap?.battleReactions && run.mode === 'solo' && (speed === 1 || speed === 2);
    try {
      state.error = '';
      if (state.bootstrap?.pendingReaction?.gameRunId === run.id && await resumeReaction()) return;
      if (state.bootstrap?.activeMushroomId) {
        await enqueueRunLoadoutSave({ strict: true });
      }
      if (!current()) return;
      const api = gameApi();
      const path = api.routePath('gameRunReady', { gameRunId: run.id });
      const body = state.bootstrap?.battleReactions && run.mode === 'solo'
        ? { roundNumber: run.currentRound, reactions: !!reactions,
            ...(reactions ? { periodic: true, battleSpeed: state.bootstrap.settings?.battleSpeed } : {}) } : undefined;
      let data;
      if (reactions) {
        // A dropped first response can hide an already locked round. Repeat
        // only its exact round request, then offer read-only bootstrap retry.
        const ready = () => fieldRequest(({ signal }) => api.request(path, { method: 'POST', body, signal }));
        try {
          data = await ready();
        } catch (error) {
          if (!current()) return;
          if (error.status && error.status < 500) throw error;
          try {
            data = await ready();
          } catch {
            if (current()) state.bootstrapFailed = true;
            return;
          }
        }
      } else {
        data = await api.request(path, { method: 'POST', body });
      }
      if (!current()) return;
      haptics.impact('medium');
      if (data.waiting) return;
      if (run.mode === 'challenge') return await receiveChallenge(data);
      if (data.pendingReaction) return await playPrefix(data.pendingReaction, speed || 2);
      await finishRound(data, state.bootstrap?.battleReactions && run.mode === 'solo'
        ? { speed, roundPlayback: { battleSpeed: state.bootstrap.settings?.battleSpeed } } : {});
    } catch (error) {
      state.error = error.message || 'Could not resolve round';
      haptics.notify('error');
    } finally {
      state.actionInFlight = false;
    }
  }

  async function continueToNextRound(options) {
    if (!state.gameRunResult || !state.gameRun) return;
    const resolvedRun = state.gameRunResult;
    const viewState = gameRunRoundTransitionViewState(resolvedRun, { run: state.gameRun });
    state.gameRunResult = viewState.result;
    state.gameRunRefreshCount = viewState.refreshCount;

    if (!viewState.shouldRefreshBootstrap) {
      const allArtifacts = state.bootstrap?.artifacts || [];
      const bagsSet = new Set(allArtifacts.filter((a) => a.family === 'bag').map((a) => a.id));
      const artifactById = new Map(allArtifacts.map((a) => [a.id, a]));
      const projected = projectLoadoutItems(viewState.loadoutItems, bagsSet, (id) => artifactById.get(id));
      state.builderItems = projected.builderItems;
      state.containerItems = projected.containerItems;
      state.activeBags = projected.activeBags;
      state.rotatedBags = projected.rotatedBags;
      state.freshPurchases = projected.freshPurchases;
      state.gameRunShopOffer = viewState.shopOffer;
      state.gameRun = viewState.run;
      if (state.bootstrap?.activeGameRun?.id === state.gameRun.id) {
        state.bootstrap.activeGameRun = {
          ...state.bootstrap.activeGameRun,
          ...state.gameRun
        };
        // The meadow resumes from the per-hero list, not the single-run shortcut.
        const runs = state.bootstrap.activeGameRuns;
        const index = runs?.findIndex(run => run.id === state.gameRun.id) ?? -1;
        if (index >= 0) runs[index] = state.bootstrap.activeGameRun;
      }
    } else if (refreshBootstrap) {
      // Fallback for older server payloads.
      await refreshBootstrap();
    }

    state.fusionRevealQueue = viewState.fusionRevealQueue;
    if (options) goTo('prep', {}, options);
    else goTo('prep');
  }

  async function loadRunShopOffer() {
    if (!state.gameRun) return;
    try {
      const data = await gameApi().getRoute('gameRun', { gameRunId: state.gameRun.id });
      if (data.shopOffer) state.gameRunShopOffer = data.shopOffer;
    } catch { /* ignore */ }
  }

  async function loadRunSummary(runId, options = {}) {
    if (!runId || !state.sessionKey) return;
    const session = state.sessionKey;
    const request = Symbol('summary');
    state.summaryRequest = request;
    state.gameRunSummary = null;
    state.failedSummary = '';
    state.error = '';
    // Enter once, before fetching. Back and retries must never be undone by a response.
    goTo('runSummary', { gameRunId: runId }, { ...options.routeOptions, skipTransition: true });
    const current = () => state.summaryRequest === request && state.sessionKey === session
      && state.screen === 'runSummary';
    try {
      const data = await gameApi().getRoute('gameRun', { gameRunId: runId });
      if (!current()) return;
      if (data?.id === runId) state.gameRunSummary = data;
      else state.failedSummary = runId;
    } catch {
      if (current()) state.failedSummary = runId;
    }
  }

  async function loadRunComplete(runId, options = {}) {
    if (!runId || !state.sessionKey) return;
    const session = state.sessionKey;
    state.failedRecap = '';
    state.gameRunResult = null;
    goTo('runComplete', { gameRunId: runId }, { ...options.routeOptions, skipTransition: true });
    const request = Symbol('recap');
    state.recapRequest = request;
    const current = () => state.recapRequest === request && state.sessionKey === session
      && state.screen === 'runComplete';
    try {
      state.error = '';
      const data = await gameApi().getRoute('gameRun', { gameRunId: runId });
      if (!current()) return;
      if (data?.id !== runId) {
        state.failedRecap = runId;
        return;
      }
      if (data.status !== 'completed' && data.status !== 'abandoned') {
        state.gameRun = data;
        state.gameRunResult = null;
        goTo('prep', {}, options.routeOptions || {});
        return;
      }
      const viewState = gameRunCompletionResultViewState(data);
      state.gameRun = viewState.run;
      state.gameRunResult = viewState.result;
      state.gameRunRounds = viewState.rounds;
    } catch {
      if (current()) state.failedRecap = runId;
    }
  }

  function previewAbandonPenalty() {
    return calculateSeasonAbandonPenalty({
      endReason: 'abandoned',
      roundsCompleted: state.gameRun?.player?.completedRounds || 0
    });
  }

  function requestAbandonRun() {
    if (!state.gameRun || state.actionInFlight) return;
    const player = state.gameRun.player || {};
    const currentPoints = calculateSeasonPoints({
      wins: player.wins || 0,
      losses: player.losses || 0,
      roundsCompleted: player.completedRounds || 0
    });
    const penalty = previewAbandonPenalty();
    state.pendingAbandonCurrentPoints = currentPoints;
    state.pendingAbandonPenalty = penalty;
    state.pendingAbandonNetPoints = currentPoints + penalty;
    state.abandonConfirmOpen = true;
  }

  function cancelAbandonRun() {
    state.abandonConfirmOpen = false;
  }

  async function confirmAbandonRun() {
    if (!state.gameRun || state.actionInFlight) return;
    try {
      state.actionInFlight = true;
      state.error = '';
      const api = gameApi();
      const data = await api.request(api.routePath('gameRunAbandon', { gameRunId: state.gameRun.id }), {
        method: 'POST'
      });
      state.abandonConfirmOpen = false;
      await loadRunComplete(data.id, { routeOptions:{ skipTransition:true } });
    } catch (error) {
      state.error = error.message || 'Could not abandon game run';
      haptics.notify('error');
    } finally {
      state.actionInFlight = false;
    }
  }

  async function refreshRunShop() {
    if (!state.gameRun || state.actionInFlight) return;
    state.actionInFlight = true;
    try {
      state.error = '';
      const api = gameApi();
      const data = await api.request(api.routePath('gameRunRefreshShop', { gameRunId: state.gameRun.id }), {
        method: 'POST'
      });
      const viewState = runShopRefreshResultViewState(data, { run: state.gameRun });
      state.gameRunShopOffer = viewState.shopOffer;
      state.gameRunRefreshCount = viewState.refreshCount;
      state.gameRun = viewState.run;
      haptics.selectionChanged();
    } catch (error) {
      state.error = error.message || 'Not enough coins';
      haptics.notify('error');
    } finally {
      state.actionInFlight = false;
    }
  }

  /**
   * Sell a loadout item. Accepts either a full item/slot object (preferred
   * — carries the row id so the server can delete the exact duplicate
   * the user clicked) or a bare artifactId string (legacy fallback —
   * server picks the last-inserted matching row). The identity-by-
   * artifactId filters on the other state buckets are gone: we prune by
   * row id where we have one and fall back to first-match-by-artifactId
   * only when the target was supplied as a bare string. See
   * docs/client-row-id-refactor.md.
   */
  async function sellRunItemAction(target) {
    if (!state.gameRun || state.actionInFlight) return;
    const byInstance = typeof target === 'object' && target !== null;
    const rowId = byInstance ? target.id : null;
    const artifactIdFallback = byInstance ? target.artifactId : target;
    state.actionInFlight = true;
    try {
      state.error = '';
      const payload = rowId
        ? { id: rowId, artifactId: artifactIdFallback }
        : { artifactId: artifactIdFallback };
      const data = await gameApi().postRoute('gameRunSell', { gameRunId: state.gameRun.id }, payload);
      const viewState = runShopSellResultViewState(data, {
        run: state.gameRun,
        builderItems: state.builderItems,
        containerItems: state.containerItems,
        activeBags: state.activeBags,
        freshPurchases: state.freshPurchases,
        target
      });
      state.gameRun = viewState.run;
      state.builderItems = viewState.builderItems;
      state.containerItems = viewState.containerItems;
      state.activeBags = viewState.activeBags;
      state.freshPurchases = viewState.freshPurchases;
      haptics.impact('light');
      return true;

    } catch (error) {
      state.error = error.message || 'Could not sell item';
      haptics.notify('error');
      return false;
    } finally {
      state.actionInFlight = false;
    }
  }

  async function buyRunShopItem(artifactId, placement = null) {
    const artifact = getArtifact(artifactId);
    if (!artifact || !state.gameRun || state.actionInFlight) return;
    const price = getArtifactPrice(artifact);
    if (price > state.gameRun.player.coins) {
      state.error = messages[state.lang].errorNotEnoughCoins;
      haptics.notify('error');
      return;
    }
    state.actionInFlight = true;
    try {
      state.error = '';
      const data = await gameApi().postRoute('gameRunBuy', { gameRunId: state.gameRun.id }, { artifactId, ...(placement ? { placement, expectedLoadoutRevision: getBackpackLoadoutRevision(mushroomBackpackRows(state, getArtifact).map(row => state.gameRun?.loadoutItems?.find(saved => saved.id === row.id) || row)) } : {}) });
      const viewState = runShopBuyResultViewState(data, {
        run: state.gameRun,
        containerItems: state.containerItems,
        freshPurchases: state.freshPurchases,
        artifactId
      });
      state.gameRun = viewState.run;
      state.gameRunShopOffer = viewState.shopOffer;
      state.containerItems = viewState.containerItems;
      state.freshPurchases = viewState.freshPurchases;
      if (data.loadoutItems) {
        state.gameRun.loadoutItems = data.loadoutItems;
        const bags = new Set(data.loadoutItems.filter(row => getArtifact(row.artifactId)?.family === 'bag').map(row => row.artifactId));
        const projected = projectLoadoutItems(data.loadoutItems, bags, getArtifact);
        Object.assign(state, { builderItems: projected.builderItems, activeBags: projected.activeBags,
          containerItems: projected.containerItems, rotatedBags: projected.rotatedBags });
      }
      haptics.impact('light');
      return true;

    } catch (error) {
      state.error = error.message || 'Could not buy item';
      haptics.notify('error');
      return false;
    } finally {
      state.actionInFlight = false;
    }
  }

  function getRunRefreshCost() {
    return state.gameRunRefreshCount < 3 ? 1 : 2;
  }

  function getRunSellPrice(artifactId) {
    const artifact = getArtifact(artifactId);
    if (!artifact) return 0;
    const price = getArtifactPrice(artifact);
    const isFresh = state.freshPurchases.includes(artifactId);
    return isFresh ? price : Math.floor(price / 2);
  }

  async function reloadRunLoadout() {
    const api = gameApi();
    const response = await api.request(api.routePath('bootstrap'));
    const run = response.activeGameRuns?.find((entry) => entry.id === state.gameRun.id) || response.activeGameRun;
    if (!run) throw new Error('Active run is no longer available');
    Object.assign(state.gameRun, run);
    state.gameRunShopOffer = run.shopOffer || [];
    projectRunLoadout(state.gameRun);
  }

  async function persistRunLoadout({ strict = false, expectedLoadoutRevision, attemptId } = {}) {
    return enqueueRunLoadoutSave({ strict, expectedLoadoutRevision, attemptId });
  }

  return {
    startNewGameRun, resumeGameRun, signalReady, resumeReaction,
    receiveChallenge, continueToNextRound, requestAbandonRun, cancelAbandonRun, confirmAbandonRun, loadRunShopOffer, loadRunSummary, loadRunComplete,
    refreshRunShop, sellRunItemAction, buyRunShopItem,
    getRunRefreshCost, getRunSellPrice, persistRunLoadout, reloadRunLoadout
  };
}
