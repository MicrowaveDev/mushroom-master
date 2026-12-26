import { fieldMode, playground } from '../home-field/eligibility.js';
import { createMushroomGameApiClient, parseStartParams } from '../api.js';
import { projectLoadoutItems } from './loadout-projection.js';
import { useTelegramWebApp } from './useTelegramWebApp.js';

const BOOTSTRAP_CACHE_KEY = 'mushroomBootstrapCache';
const PREFERRED_LANG_KEY = 'mushroomPreferredLang';
const WEB_CLIENT_ID_KEY = 'mushroomWebClientId';
const BOOTSTRAP_LOADER_DELAY_MS = 320;
const TELEGRAM_AUTH_POLL_INTERVAL_MS = 3000;
const TELEGRAM_AUTH_MAX_POLLS = 200;
const PUBLIC_NO_AUTH_SCREENS = new Set(['home-field-preview']);
const AUTHENTICATED_NO_CHARACTER_SCREENS = new Set(['supportAdmin']);

export function normalizeLanguagePreference(lang) {
  return lang === 'en' ? 'en' : 'ru';
}

export function readPreferredLanguage(storage = globalThis.localStorage) {
  try {
    const value = storage?.getItem(PREFERRED_LANG_KEY);
    return value === 'en' || value === 'ru' ? value : null;
  } catch {
    return null;
  }
}

export function writePreferredLanguage(lang, storage = globalThis.localStorage) {
  const normalized = normalizeLanguagePreference(lang);
  try {
    storage?.setItem(PREFERRED_LANG_KEY, normalized);
  } catch {}
  return normalized;
}

export function normalizeTelegramAuthVerificationResponse(response, payload) {
  if (response?.status !== 429) return payload;
  return {
    ...payload,
    success: false,
    needsBotAuth: true
  };
}

export function extractTelegramInitData({ win = globalThis.window, telegram } = {}) {
  const directInitData = telegram?.getWebApp?.()?.initData || win?.Telegram?.WebApp?.initData;
  if (typeof directInitData === 'string' && directInitData.trim()) {
    return directInitData.trim();
  }

  const candidates = [];
  if (win?.location?.search) candidates.push(win.location.search.replace(/^\?/, ''));
  if (win?.location?.hash) {
    const hashQuery = String(win.location.hash).split('?')[1] || String(win.location.hash).replace(/^#/, '');
    candidates.push(hashQuery);
  }

  for (const candidate of candidates) {
    const params = new URLSearchParams(candidate);
    const raw = params.get('tgWebAppData');
    if (!raw) continue;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return '';
}

export function useAuth(state, goTo, telegram = useTelegramWebApp()) {
  function gameApi(sessionKey = state.sessionKey) {
    return createMushroomGameApiClient(sessionKey);
  }

  function navigate(screen, extra = {}, options = {}) {
    if (typeof goTo === 'function') {
      goTo(screen, extra, options);
    } else {
      state.screen = screen;
    }
  }

  function applyTelegramTheme() {
    telegram.applyTelegramTheme();
    telegram.syncViewportVars();
  }

  // Never project a private snapshot before the server accepts the session.
  // Discard snapshots left by previous clients, including their embedded key.
  try { sessionStorage.removeItem(BOOTSTRAP_CACHE_KEY); } catch {}

  let bootstrapRevision = 0;
  function ownsSession(key) {
    return state.sessionKey === key && (localStorage.getItem('sessionKey') || '') === key;
  }

  function clearSessionState() {
    bootstrapRevision++;
    if (ownsSession(state.sessionKey)) localStorage.removeItem('sessionKey');
    state.bootstrapFailed = false;
    state.bootstrapReady = false;
    state.classicHome = false;
    state.abandonConfirmOpen = false;
    state.sessionKey = '';
    state.bootstrap = null;
    state.authCode = null;
    state.friends = [];
    state.leaderboard = [];
    state.wikiHome = null;
    state.builderItems = [];
    state.containerItems = [];
    state.activeBags = [];
    state.rotatedBags = [];
    state.freshPurchases = [];
    state.gameRun = null;
    state.gameRunResult = null;
    state.gameRunSummary = null;
    state.gameRunShopOffer = [];
    state.gameRunRefreshCount = 0;
    state.fusionRevealQueue = [];
    state.currentBattle = null;
    state.challenge = null;
    state.pendingReconnectBattleId = null;
    state.menuOpen = false;
  }

  function applyBootstrapData(bootstrap) {
    state.bootstrap = bootstrap;
    const serverLang = normalizeLanguagePreference(state.bootstrap.settings.lang);
    const preferredLang = readPreferredLanguage();
    state.lang = preferredLang || serverLang;
    if (preferredLang && preferredLang !== serverLang && state.sessionKey) {
      persistPreferredLanguage(state.sessionKey, preferredLang).catch(() => {});
    }
    // bootstrap.loadout / bootstrap.shopState are always null after the
    // 2026-04-13 legacy deletion. The active run's grid is hydrated below
    // from bootstrap.activeGameRun.loadoutItems.
    state.builderItems = [];
    if (state.bootstrap.activeGameRun) {
      state.gameRun = state.bootstrap.activeGameRun;
      state.gameRunShopOffer = state.bootstrap.activeGameRun.shopOffer || [];

      // Single-source projection (§2.5): derive all UI state buckets from
      // the server's loadoutItems array via the pure projectLoadoutItems
      // helper. See loadout-projection.js for the routing rules and
      // docs/bag-active-persistence.md / docs/bag-rotated-persistence.md /
      // docs/client-row-id-refactor.md for the design context.
      const allArtifacts = state.bootstrap?.artifacts || [];
      const bagsSet = new Set(allArtifacts.filter((a) => a.family === 'bag').map((a) => a.id));
      const artifactById = new Map(allArtifacts.map((a) => [a.id, a]));
      const loadoutItems = state.bootstrap.activeGameRun.loadoutItems || [];
      const projected = projectLoadoutItems(loadoutItems, bagsSet, (id) => artifactById.get(id));
      state.builderItems = projected.builderItems;
      state.containerItems = projected.containerItems;
      state.activeBags = projected.activeBags;
      state.rotatedBags = projected.rotatedBags;
      state.freshPurchases = projected.freshPurchases;
    } else {
      state.gameRun = null;
      state.gameRunShopOffer = [];
      state.containerItems = [];
      state.activeBags = [];
      state.rotatedBags = [];
      state.freshPurchases = [];
    }
  }

  function fallbackScreenAfterBootstrap() {
    if (!state.bootstrap?.activeMushroomId) return 'onboarding';
    return state.gameRun ? 'prep' : 'home';
  }

  function scheduleLoader(current) {
    if (state.bootstrap) return null;
    state.showLoading = false;
    return globalThis.setTimeout(() => {
      if (!current()) return;
      state.showLoading = true;
      state.loading = true;
    }, BOOTSTRAP_LOADER_DELAY_MS);
  }

  async function loadHomeList(name, revision = bootstrapRevision) {
    const session = state.sessionKey;
    const fallback = name === 'wikiHome' ? null : [];
    const client = gameApi(name === 'wikiHome' ? '' : session);
    try {
      const data = await client.getRoute(name);
      if (revision === bootstrapRevision && ownsSession(session)) {
        state[name] = data;
        (state.homeListErrors ??= {})[name] = false;
      }
    } catch {
      if (revision === bootstrapRevision && ownsSession(session)) {
        state[name] = fallback;
        (state.homeListErrors ??= {})[name] = true;
      }
    }
  }

  // Keep the paused meadow mounted while refreshing its portrait and cached ownership.
  async function refreshPortrait(mushroomId) {
    const key = state.sessionKey;
    const revision = bootstrapRevision;
    const bootstrap = await gameApi().getRoute('bootstrap');
    if (revision !== bootstrapRevision || !ownsSession(key) || !state.bootstrap) return;
    state.bootstrap.progression[mushroomId] = bootstrap.progression[mushroomId];
  }

  // Update profile purchases without routing, resetting the run or unmounting the field.
  let walletRevision = 0;
  async function refreshWallet() {
    const key = state.sessionKey;
    const revision = ++walletRevision;
    try {
      const bootstrap = await gameApi().getRoute('bootstrap');
      if (!ownsSession(key) || !state.bootstrap || revision !== walletRevision) return;
      for (const name of ['player', 'wallet', 'progression', 'assetPacks', 'assetAcquisition']) state.bootstrap[name] = bootstrap[name];
      // A balance refresh may unlock the pilot, but must never overwrite
      // an already open plot (including a newer edit in this tab).
      if (state.bootstrap.homeBase?.level === 0 && bootstrap.homeBase?.level === 1) {
        state.bootstrap.homeBase = bootstrap.homeBase;
      }
      state.walletRefreshFailed = false;
    } catch {
      if (key === state.sessionKey && revision === walletRevision) state.walletRefreshFailed = true;
    }
  }

  async function refreshCatalog(current) {
    let appConfig;
    try {
      appConfig = await gameApi('').getRoute('appConfig');
    } catch (_error) {
      appConfig = { localAiLabEnabled: false, localDevAuthEnabled: false, paymentSupport: {} };
    }
    if (!current()) return;
    state.appConfig = appConfig;
    try {
      const [characters, artifacts] = await Promise.all([
        gameApi('').getRoute('characters'),
        gameApi('').getRoute('artifacts')
      ]);
      if (!current()) return;
      state.catalogCounts = {
        mushrooms: characters.mushrooms?.length || 0,
        artifacts: artifacts.artifacts?.length || 0
      };
    } catch (_error) {
      if (!current()) return;
      state.catalogCounts = { mushrooms: 0, artifacts: 0 };
    }
  }

  async function refreshBootstrap() {
    const key = state.sessionKey;
    const revision = ++bootstrapRevision;
    walletRevision++;
    const current = () => revision === bootstrapRevision && ownsSession(key);
    if (state.bootstrapFailed) {
      state.loading = state.showLoading = true;
      state.bootstrapFailed = false;
    }
    await refreshCatalog(current);
    if (!current()) return false;
    if (!key) {
      if (!PUBLIC_NO_AUTH_SCREENS.has(state.screen)) navigate('auth');
      state.loading = false;
      state.showLoading = true;
      return false;
    }
    const loadingTimer = scheduleLoader(current);
    state.bootstrapReady = false;
    try {
      const bootstrap = await gameApi(key).getRoute('bootstrap');
      if (!current()) return false;
      applyBootstrapData(bootstrap);
      for (const name of ['friends', 'leaderboard', 'wikiHome']) {
        await loadHomeList(name, revision);
        if (!current()) return false;
      }
      // URL-driven deep link: /game-run/:id loads the active run into prep
      // when the ids match (§2.7 bookmarkable runs).
      const urlParams = parseStartParams();
      const urlWantsGameRun = urlParams.screen === 'game-run' && urlParams.gameRunId;
      const urlMissingRequiredRunId = ['runComplete', 'runSummary'].includes(urlParams.screen) && !urlParams.gameRunId;

      // [Req 12-A/12-B] Reconnection detection: if a round was completed
      // while the player was away (e.g. challenge mode where the *opponent*
      // triggered resolveRound), store the missed battleId so main.js can
      // route to the replay after bootstrap completes.
      //
      // SOLO MODE EXCLUDED: in solo mode the player triggers resolveRound
      // themselves, so they have already seen the result before any
      // subsequent reload. Treating a solo reload as a "missed result"
      // would re-show the result of an already-acknowledged round and
      // bounce the user away from the next-round prep screen they
      // intentionally navigated to. (Pre-2026-04-13 bug fix.)
      const isReconnecting = state.screen === 'auth' || state.screen === 'game-run' || !state.screen;
      const run = state.gameRun;
      const lastRound = run?.rounds?.length ? run.rounds[run.rounds.length - 1] : null;
      const missedRoundResult = isReconnecting && run && run.mode === 'challenge' && lastRound &&
        lastRound.roundNumber === run.currentRound - 1 && lastRound.battleId &&
        !state.gameRunResult && !(fieldMode(state.bootstrap) === 'field' && !state.classicHome &&
          sessionStorage.getItem('seenRound:' + state.bootstrap.player.id) === lastRound.battleId);

      // Store missed battle for main.js to pick up after bootstrap
      state.pendingReconnectBattleId = missedRoundResult ? lastRound.battleId : null;
      if (missedRoundResult) {
        state.gameRunResult = {
          id: run.id,
          mode: run.mode,
          status: run.status,
          currentRound: run.currentRound,
          endedAt: run.endedAt || null,
          endReason: run.endReason || null,
          completionBonus: null,
          season: null,
          achievements: [],
          fusions: Array.isArray(run.pendingFusions) ? run.pendingFusions : [],
          player: run.player || null,
          lastRound,
          rounds: run.rounds || []
        };
      }

      const requestedScreen = urlParams.screen || state.screen;
      const emptyPilot = requestedScreen === 'home' && !playground && fieldMode(state.bootstrap) === 'field';
      if (!state.bootstrap.activeMushroomId && !emptyPilot && !AUTHENTICATED_NO_CHARACTER_SCREENS.has(requestedScreen)) {
        navigate('onboarding');
      } else if (urlMissingRequiredRunId) {
        navigate(fallbackScreenAfterBootstrap());
      } else if (urlWantsGameRun && state.gameRun && state.gameRun.id === urlParams.gameRunId) {
        navigate('prep');
      } else if (urlWantsGameRun && !state.gameRun) {
        // Deep link to a game run that's no longer active — drop to home.
        navigate('home');
      } else if (missedRoundResult) {
        // [Req 12-B] Will be routed to replay by main.js after loadReplay is available
        navigate('prep');
      } else if (isReconnecting) {
        navigate(state.gameRun ? 'prep' : 'home');
      }
      state.bootstrapReady = true;
      return true;
    } catch (error) {
      if (!current()) return false;
      if (error.status === 401) {
        clearSessionState();
        state.loading = false;
        state.showLoading = true;
        navigate('auth', {}, { replaceHistory: true, skipTransition: true });
      } else {
        // Transport errors (including navigation aborts) say nothing about
        // the validity of the key. Keep the URL and wait for an explicit retry.
        state.bootstrapFailed = true;
      }
      return false;
    } finally {
      if (loadingTimer) clearTimeout(loadingTimer);
      if (current()) {
        state.loading = false;
        state.showLoading = false;
      }
    }
  }

  let authPollTimer = null;
  function clearAuthPoll() {
    if (authPollTimer != null) {
      clearTimeout(authPollTimer);
      authPollTimer = null;
    }
  }

  function openTelegramAuthLink(botUrl) {
    if (!botUrl) return;
    const tg = telegram.getWebApp?.();
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(botUrl);
      return;
    }
    globalThis.open?.(botUrl, '_blank', 'noopener,noreferrer');
  }

  async function verifyTelegramAuthCode(privateCode) {
    const response = await fetch('/api/auth/telegram/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ privateCode })
    });
    const json = normalizeTelegramAuthVerificationResponse(response, await response.json());
    if (!json.success && !json.needsBotAuth) {
      throw new Error(json.error || 'Telegram bot login failed');
    }
    return json;
  }

  async function persistPreferredLanguage(sessionKey = state.sessionKey, lang = state.lang) {
    if (!sessionKey) return;
    const preferredLang = writePreferredLanguage(lang);
    // The settings endpoint preserves omitted fields. Never include a form draft here.
    await gameApi(sessionKey).postRoute('settings', {}, { lang: preferredLang });
    if (ownsSession(sessionKey) && state.bootstrap) state.bootstrap.settings.lang = preferredLang;
  }

  function pollTelegramAuthCode(privateCode, attempt = 0) {
    clearAuthPoll();
    authPollTimer = globalThis.setTimeout(async () => {
      try {
        const result = await verifyTelegramAuthCode(privateCode);
        if (result.success) {
          state.sessionKey = result.data.sessionKey;
          localStorage.setItem('sessionKey', result.data.sessionKey);
          state.authCode = null;
          await persistPreferredLanguage(result.data.sessionKey, state.lang);
          await refreshBootstrap();
          return;
        }
        if (attempt + 1 >= TELEGRAM_AUTH_MAX_POLLS) {
          state.authCode = null;
          state.error = state.lang === 'ru'
            ? 'Вход через Telegram не подтверждён. Попробуй ещё раз.'
            : 'Telegram login was not confirmed. Try again.';
          return;
        }
        pollTelegramAuthCode(privateCode, attempt + 1);
      } catch (error) {
        state.authCode = null;
        state.error = error.message || 'Telegram bot login failed';
      }
    }, TELEGRAM_AUTH_POLL_INTERVAL_MS);
  }

  async function startTelegramBotCodeLogin() {
    const api = gameApi('');
    const data = await api.request(api.routePath('telegramAuthCode'), { method: 'POST' });
    state.authCode = data;
    openTelegramAuthLink(data.botUrl);
    pollTelegramAuthCode(data.privateCode);
  }

  async function loginViaTelegram() {
    clearAuthPoll();
    state.error = '';
    try {
      await startTelegramBotCodeLogin();
    } catch (error) {
      state.error = error.message || 'Telegram login failed';
    }
  }

  function cancelTelegramCodeLogin() {
    clearAuthPoll();
    state.authCode = null;
  }

  async function loginViaBrowserCode() {
    state.error = '';
    clearAuthPoll();
    let clientId = localStorage.getItem(WEB_CLIENT_ID_KEY);
    if (!clientId) {
      clientId = globalThis.crypto?.randomUUID?.() || `web_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(WEB_CLIENT_ID_KEY, clientId);
    }
    try {
      const data = await gameApi('').postRoute('webAuth', {}, { clientId, lang: state.lang });
      state.sessionKey = data.sessionKey;
      localStorage.setItem('sessionKey', data.sessionKey);
      state.authCode = null;
      await refreshBootstrap();
    } catch (error) {
      state.error = error.message || 'Browser login failed';
    }
  }

  async function loginViaDevSession() {
    clearAuthPoll();
    try {
      state.error = '';
      const data = await gameApi('').postRoute('devSession', {}, {});
      state.sessionKey = data.sessionKey;
      localStorage.setItem('sessionKey', data.sessionKey);
      await refreshBootstrap();
    } catch (error) {
      state.error = error.message || 'Dev login failed';
    }
  }

  async function logout() {
    clearAuthPoll();
    const sessionKey = state.sessionKey;
    bootstrapRevision++;
    state.bootstrapFailed = false;
    state.loading = state.showLoading = true;
    state.error = '';
    if (sessionKey) {
      try {
        const api = gameApi(sessionKey);
        await api.request(api.routePath('authLogout'), { method: 'POST' });
      } catch {
        // Local logout should still clear this device even if the session
        // already expired or the network request fails.
      }
    }
    if (!ownsSession(sessionKey)) return;
    clearSessionState();
    state.loading = false;
    state.showLoading = true;
    state.bootstrapReady = false;
    state.classicHome = false;
    navigate('auth', {}, { replaceHistory: true });
  }

  /**
   * Persist the player's mushroom selection.
   *
   * Returns `{ wasFirstPick }` so the caller can decide whether to chain into
   * an auto-started game run (first-pick branch) or just navigate to home
   * (re-pick branch). The actual navigation lives in main.js so this composable
   * doesn't need a circular reference to useGameRun.
   *
   * Spec: docs/user-flows.md Flow A Step 3.
   */
  async function saveCharacter(mushroomId, { inlineFeedback = false } = {}) {
    const session = state.sessionKey;
    const revision = bootstrapRevision;
    try {
      const wasFirstPick = !state.bootstrap?.activeMushroomId;
      const api = gameApi();
      await api.request(api.routePath('activeCharacter'), {
        method: 'PUT',
        body: { mushroomId }
      });
      // First pick chains immediately into startNewGameRun(). A full bootstrap
      // here briefly re-renders the character list between the click and the
      // round-1 prep redirect, which reads as a route flicker.
      if (wasFirstPick) return { wasFirstPick };
      if (inlineFeedback) {
        const bootstrap = await api.getRoute('bootstrap');
        if (!ownsSession(session) || revision !== bootstrapRevision || state.screen !== 'home') {
          return { wasFirstPick, failed: true };
        }
        applyBootstrapData(bootstrap);
      } else if (!await refreshBootstrap()) return { wasFirstPick, failed: true };
      return { wasFirstPick };
    } catch (error) {
      if (!inlineFeedback) state.error = error.message || 'Could not save character';
      return { wasFirstPick: false, failed: true };
    }
  }

  async function saveSettings({ refresh = true, settings = state.bootstrap.settings } = {}) {
    const session = state.sessionKey;
    try {
      writePreferredLanguage(state.lang);
      const payload = {
        lang: state.lang,
        reducedMotion: settings.reducedMotion,
        battleSpeed: settings.battleSpeed,
        replaySpeed: settings.replaySpeed,
        tutorial: settings.tutorial
      };
      await gameApi().postRoute('settings', {}, payload);
      if (refresh) return await refreshBootstrap();
      if (!ownsSession(session) || !state.bootstrap) return false;
      Object.assign(state.bootstrap.settings, payload);
      return true;
    } catch (error) {
      if (refresh) state.error = error.message || 'Could not save settings';
      return false;
    }
  }

  return {
    applyTelegramTheme, refreshBootstrap, refreshWallet, refreshPortrait, loadHomeList, applyBootstrapData,
    loginViaTelegram, loginViaBrowserCode, loginViaDevSession,
    cancelTelegramCodeLogin,
    persistPreferredLanguage,
    logout,
    saveCharacter, saveSettings
  };
}
