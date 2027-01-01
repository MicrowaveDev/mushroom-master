import { computed } from 'vue/dist/vue.esm-bundler.js';
import { createMushroomGameApiClient } from '../api.js';
import { formatReplayEvent } from '../replay/format.js';
import { readReplayDelay } from '../constants.js';
import {
  LONG_BATTLE_SPEED_BOOST_2X_INDEX,
  LONG_BATTLE_SPEED_BOOST_3X_INDEX,
  LONG_BATTLE_SPEED_BOOST_4X_INDEX,
  preferredReplaySpeed as corePreferredReplaySpeed,
  replayAdvanceTickViewState,
  replayAutoplayDelayViewState,
  replayLoadResultViewState,
  replayLongBattleSpeedBoost,
  replaySetSpeedViewState,
  replayTimelineViewState
} from '@microwavedev/backpack-game-core/client-view-model';

const DEFAULT_REPLAY_AUTOPLAY_MS = readReplayDelay(import.meta.env?.VITE_REPLAY_AUTOPLAY_MS, 1200);
const DEFAULT_REPLAY_AUTOPLAY_FAST_MS = readReplayDelay(import.meta.env?.VITE_REPLAY_AUTOPLAY_FAST_MS, 600);
export {
  LONG_BATTLE_SPEED_BOOST_2X_INDEX,
  LONG_BATTLE_SPEED_BOOST_3X_INDEX,
  LONG_BATTLE_SPEED_BOOST_4X_INDEX,
  replayLongBattleSpeedBoost
};

export function useReplay(state, goTo, getMushroom) {
  function gameApi() {
    return createMushroomGameApiClient(state.sessionKey);
  }

  function formatDisplay(event) {
    return formatReplayEvent(
      event,
      state.currentBattle,
      (mushroomId) => getMushroom(mushroomId)?.name?.[state.lang] || getMushroom(mushroomId)?.name?.en,
      (mushroomId) => getMushroom(mushroomId)?.active?.name?.[state.lang],
      state.lang
    );
  }

  const replayTimeline = computed(() => replayTimelineViewState({
    battle: state.currentBattle,
    replayIndex: state.replayIndex,
    formatEvent: formatDisplay
  }));
  const activeEvent = computed(() => replayTimeline.value.activeEvent);
  const activeReplayDisplay = computed(() => replayTimeline.value.activeDisplay);
  const replayFinished = computed(() => !state.currentBattle?.liveReaction && replayTimeline.value.replayFinished);
  const activeSpeech = computed(() => replayTimeline.value.activeSpeech);
  const battleStatusText = computed(() => replayTimeline.value.battleStatusText);
  const visibleReplayEvents = computed(() => replayTimeline.value.visibleReplayEvents);
  const activeReplayState = computed(() => replayTimeline.value.activeReplayState);
  const longBattleSpeedBoost = computed(() => timing().boost);

  function stopReplay() {
    if (state.replayTimer) {
      clearInterval(state.replayTimer);
      state.replayTimer = null;
    }
  }

  function preferredReplaySpeed() {
    return corePreferredReplaySpeed(state.bootstrap?.settings);
  }

  const timing = () => replayAutoplayDelayViewState({
    eventCount: state.currentBattle?.events?.length || 0,
    // A live round (including its settled tail) stays at the chosen rate.
    // Only recorded playback advances through the long-battle thresholds.
    replayIndex: state.currentBattle?.liveReaction || state.currentBattle?.roundPlayback
      ? 0 : state.replayIndex,
    replaySpeed: state.replaySpeed || preferredReplaySpeed(),
    settings: state.currentBattle?.liveReaction?.battleSpeed
      ? state.currentBattle.liveReaction : state.currentBattle?.roundPlayback || state.bootstrap?.settings || null,
    defaultDelayMs: DEFAULT_REPLAY_AUTOPLAY_MS,
    fastDelayMs: DEFAULT_REPLAY_AUTOPLAY_FAST_MS
  });

  function autoplayReplay() {
    stopReplay();
    const live = state.currentBattle?.liveReaction;
    if (live && live.phase !== 'prefix') return;
    if (live && (live.automatic || state.replaySpeed >= 4)) {
      live.send('auto');
      return;
    }
    const { delay } = timing();
    state.replayTimer = window.setInterval(() => {
      const tick = replayAdvanceTickViewState({
        battle: state.currentBattle,
        replayIndex: state.replayIndex
      });
      if (tick.shouldStop) {
        stopReplay();
        if (live && live.phase === 'prefix') {
          live.phase = 'windup';
          setTimeout(() => {
            if (live.phase !== 'windup' || state.screen !== 'replay' ||
                state.currentBattle?.liveReaction !== live || !live.current()) return;
            if (globalThis.document?.hidden) live.openPending = true;
            else live.send('open');
          }, 200);
        }
        return;
      }
      state.replayIndex = tick.replayIndex;
      if (tick.shouldRestartTimer && timing().delay !== delay) {
        autoplayReplay();
      }
    }, delay);
  }

  function persistReplaySpeed(speed) {
    if (!state.sessionKey || !state.bootstrap?.settings) return;
    gameApi().postRoute('settings', {}, {
      lang: state.bootstrap.settings.lang,
      reducedMotion: state.bootstrap.settings.reducedMotion,
      battleSpeed: state.bootstrap.settings.battleSpeed,
      replaySpeed: speed,
      tutorial: state.bootstrap.settings.tutorial
    }).catch(() => {});
  }

  function setReplaySpeed(speed) {
    // Without settings, core changes playback only. Loading a battle still
    // reads the saved preference through the default 2/4/8 policy.
    const viewState = replaySetSpeedViewState(speed, Number(speed) === 1 ? {
      allowedSpeeds: [1]
    } : {
      settings: state.bootstrap?.settings || null
    });
    state.replaySpeed = viewState.replaySpeed;
    if (state.bootstrap?.settings && viewState.settings) {
      state.bootstrap.settings = viewState.settings;
    }
    if (viewState.shouldPersist) {
      persistReplaySpeed(viewState.replaySpeed);
    }
    const live = state.currentBattle?.liveReaction;
    if (live && (live.automatic || state.replaySpeed >= 4)) {
      live.automatic = true;
      // Changing speed while paused must not auto-resume via settlement.
      if (live.phase === 'prefix' && !state.replayTimer) return;
      stopReplay();
      live.send('auto');
    } else if (state.replayTimer) {
      autoplayReplay();
    }
  }

  // The arena import, optional final run and battle belong to one navigation.
  function beginReplayLoad() {
    const session = state.sessionKey;
    const request = Symbol('replay');
    state.replayRequest = request;
    return () => state.replayRequest === request && state.sessionKey === session;
  }

  async function loadReplay(battleId, options = {}) {
    const current = options.current || beginReplayLoad();
    try {
      const battle = options.battle || await gameApi().getRoute('battle', { battleId });
      if (!current()) return;
      if (options.onUnavailable && (!Array.isArray(battle?.events) || !battle.events.length ||
        !battle.snapshots?.left || !battle.snapshots?.right)) {
        return options.onUnavailable();
      }
      const viewState = replayLoadResultViewState(battle, {
        settings: state.bootstrap?.settings || null
      });
      // A fresh Ready transition may animate battle_start. Reconnect, history,
      // URL restores and the detached Journal start on the recorded frame.
      state.replayEntrance = state.screen === 'prep' && options.navigate !== false &&
        (!options.routeOptions || (!!battle.liveReaction && !options.routeOptions.replaceHistory));
      stopReplay();
      // The settled battle has a different screen key. Hand the new arena
      // just the interrupted frame, never a callback or a recorded effect.
      const previous = state.currentBattle;
      const live = previous?.liveReaction;
      state.reactionFrame = live && options.reactionIndex === live.eventIndex &&
        options.startIndex === live.eventIndex && state.replayIndex === live.eventIndex - 1
        ? { request: state.replayRequest, index: live.eventIndex, snapshots: previous.snapshots,
            sheets: live.sheets, pulses: live.pulses, miss: live.miss, answered: live.answering } : null;
      if (battle.liveReaction) battle.liveReaction.current = current;
      // Keep navigation-only timing off the stored battle and its events.
      state.currentBattle = options.roundPlayback
        ? { ...viewState.currentBattle, roundPlayback: options.roundPlayback }
        : viewState.currentBattle;
      state.replayIndex = options.startIndex ?? viewState.replayIndex;
      state.replaySpeed = options.speed ?? viewState.replaySpeed;
      // Allow signalReady() to pre-fetch the replay payload without navigating
      // away from the round-result screen. The replay screen is opt-in
      // (Flow B Step 4) — autoplay only starts when the user actually opens it.
      if (options.navigate === false) return;
      goTo('replay', { replay: battleId }, options.routeOptions || {});
      autoplayReplay();
    } catch (error) {
      if (!current()) return;
      if (options.onUnavailable) return options.onUnavailable();
      state.error = error.message || 'Could not load replay';
    }
  }

  return {
    activeEvent, activeSpeech, battleStatusText, replayFinished,
    activeReplayState, visibleReplayEvents, longBattleSpeedBoost,
    timing, stopReplay, autoplayReplay, beginReplayLoad, loadReplay,
    setReplaySpeed
  };
}
