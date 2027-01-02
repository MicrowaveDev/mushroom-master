import { isOpenVaporFrame, visitOpenVapor } from './openvapor.js';
import { syncShopHints } from './components/prep/shopHints.js';
import { prepareSaleFlight } from './components/prep/sale-flight.js';
import { authStorage } from './composables/authStorage.js';
import { loadArena, ReplayScreen as Arena } from './home-field/replay-layout.js';
import { FirstPick, pose } from './home-field/FirstPick.js';
import { FieldWindow } from './home-field/FieldWindow.js';
import { ref, createApp, provide, reactive, computed, defineAsyncComponent, onMounted, onUnmounted, nextTick, watch, watchEffect } from 'vue/dist/vue.esm-bundler.js';
import './styles.css';
import './home-field/field.css';
import { createMushroomGameApiClient, parseStartParams } from './api.js';
import { getRunAchievementsByIds } from '../../app/shared/run-achievements.js';

// Composables
import { useGameState } from './composables/useGameState.js';
import { readPreferredLanguage, useAuth, writePreferredLanguage } from './composables/useAuth.js';
import { useShop } from './composables/useShop.js';
import { useGameRun } from './composables/useGameRun.js';
import { useReplay } from './composables/useReplay.js';
import { useSocial } from './composables/useSocial.js';
import { useSSE } from './composables/useSSE.js';
import { createBackpackInteractionState } from '@microwavedev/backpack-game-core/vue/composables';
import { useMushroomBackpackInteraction } from './composables/useBackpackInteraction.js';
import { useDevTools } from './composables/useDevTools.js';
import { useCustomization } from './composables/useCustomization.js';
import { useTelegramWebApp } from './composables/useTelegramWebApp.js';
import { createReducedMotionTracker } from './composables/useReducedMotion.js';
import { GameShell, createScreenRegistry } from '@microwavedev/backpack-game-core/vue/app';
import { HistoryScreen, SupportAdminScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { TutorialPopup } from '@microwavedev/backpack-game-core/vue/components';
import { createTutorialController } from '@microwavedev/backpack-game-core/client/tutorial';
import {
  createArtifactBoughtTutorialEvent,
  createArtifactPlacedTutorialEvents,
  createBagBoughtTutorialEvent,
  createPrepTutorialEvents,
  createRoundTutorialEvent
} from '@microwavedev/backpack-game-core/modules/tutorial';
import { MAX_ROUNDS_PER_RUN } from './constants.js';
import { artifactBitmapPath } from './artifacts/render.js';

// Page components
import { AuthScreen } from './pages/AuthScreen.js';
import { HomeScreen } from './pages/HomeScreen.js';
import { PrepScreen } from './pages/PrepScreen.js';
import { ReplayScreen } from './pages/ReplayScreen.js';
import { RunCompleteScreen, framedResults } from './pages/RunCompleteScreen.js';
import { RunSummaryScreen } from './pages/RunSummaryScreen.js';
import { FriendsScreen } from './pages/FriendsScreen.js';
import { LeaderboardScreen } from './pages/LeaderboardScreen.js';
import { WikiScreen } from './pages/WikiScreen.js';
import { WikiDetailScreen } from './pages/WikiDetailScreen.js';
import { RecipesScreen } from './pages/RecipesScreen.js';
import { FusionAnimationLabScreen } from './pages/FusionAnimationLabScreen.js';
import { HomeFieldPreviewScreen } from './pages/HomeFieldPreviewScreen.js';
import { ProfileScreen } from './pages/ProfileScreen.js';
import { SettingsScreen } from './pages/SettingsScreen.js';

// Existing components
import { ArtifactGridBoard } from './components/ArtifactGridBoard.js';
import { FighterCard } from './components/FighterCard.js';

const FramedResults = defineAsyncComponent(() => import('./home-field/RecapFrame.js')
  .then(({ RecapFrame }) => framedResults(RecapFrame))
  .catch(() => RunCompleteScreen));

const ReplayDuel = defineAsyncComponent(() => import('./components/ReplayDuel.js').then(m => m.ReplayDuel));
const shellScreenRegistry = createScreenRegistry();

const App = {
  components: {
    ArtifactGridBoard, FighterCard, ReplayDuel, GameShell,
    AuthScreen, HomeScreen, FirstPick,
    AbandonDetails: {
      props: ['state', 't', 'formatDelta'],
      emits: ['cancel', 'confirm'],
      template: `
          <p>{{ t.abandonConfirmBody }}</p>
          <p class="confirm-penalty">
            {{ t.abandonConfirmPenalty.replace('{points}', state.pendingAbandonPenalty) }}
          </p>
          <div class="confirm-rank-impact" aria-live="polite">
            <span>
              <span>{{ t.rankNoPenalty }}</span>
              <strong>{{ formatDelta(state.pendingAbandonCurrentPoints) }}</strong>
            </span>
            <span>
              <span>{{ t.rankExitNow }}</span>
              <strong :class="{ 'negative-score': state.pendingAbandonNetPoints < 0 }">{{ formatDelta(state.pendingAbandonNetPoints) }}</strong>
            </span>
          </div>
          <div class="confirm-actions">
            <button class="ghost" :disabled="state.actionInFlight" @click="$emit('cancel')">{{ t.cancel }}</button>
            <button class="primary confirm-danger" :disabled="state.actionInFlight" @click="$emit('confirm')">{{ state.actionInFlight ? t.abandonConfirming : t.abandonConfirmAction }}</button>
          </div>
      `
    },
    PrepScreen,
    ReplayScreen, FramedResults, RunSummaryScreen, ProfileScreen,
    FriendsScreen, LeaderboardScreen, HistoryScreen, WikiScreen, WikiDetailScreen, RecipesScreen,
    PrepBook: FieldWindow,
    FusionAnimationLabScreen, HomeFieldPreviewScreen, SettingsScreen, SupportAdminScreen, TutorialPopup
  },
  setup() {
    const startParams = parseStartParams();
    function readStoredTelegramGameContext() {
      try {
        return JSON.parse(sessionStorage.getItem('telegramGameContext') || 'null');
      } catch {
        return null;
      }
    }
    const telegramGameContext = startParams.telegramGameContext
      || readStoredTelegramGameContext();
    if (startParams.telegramGameContext) {
      try { sessionStorage.setItem('telegramGameContext', JSON.stringify(startParams.telegramGameContext)); } catch {}
    }

    const state = reactive({
      sessionKey: authStorage.getItem('sessionKey') || '',
      bootstrap: null,
      appConfig: { localAiLabEnabled: false, localDevAuthEnabled: false, paymentSupport: {} },
      authCode: null,
      loading: true,
      showLoading: !authStorage.getItem('sessionKey'),
      bootstrapReady: false,
      retryFighter: null,
      entryFighter: null,
      authBackdrop: null,
      bootstrapFailed: false,
      mobileHomeActionsMode: authStorage.getItem('mobileHomeActionsMode') || 'auto',
      error: '',
      screen: startParams.screen || 'auth',
      profilePlayerId: startParams.profilePlayerId,
      telegramGameContext,
      lang: readPreferredLanguage() || 'ru',
      builderItems: [],
      containerItems: [],
      activeBags: [],
      rotatedBags: [],
      freshPurchases: [],
      shopOffer: [],
      rerollSpent: 0,
      menuOpen: false,
      draggingArtifactId: '',
      draggingItem: null,
      draggingBagId: '',
      draggingSource: '',
      currentBattle: null,
      challengeRequest: null,
      replayRequest: null,
      replayIndex: 0,
      replayTimer: null,
      replaySpeed: 2,
      selectedWiki: null,
      wikiHome: null,
      friends: [],
      leaderboard: [],
      challenge: null,
      inventoryReviewSamples: [],
      localLab: [],
      walletBundles: [],
      walletBundlesLoading: false,
      walletBundlesSurface: '',
      walletPurchaseStatus: '',
      assetRollStatus: '',
      assetRollResult: null,
      assetRollErrorMessage: '',
      localLabInput: 'Step 1: Thalla uses Spore Lash, deals 8 damage, and stuns the target.',
      gameRun: null,
      gameRunResult: null,
      failedRecap: '',
      recapRequest: null,
      gameRunRounds: [],
      gameRunSummary: null,
      summaryRequest: null,
      failedSummary: '',
      gameRunShopOffer: [],
      gameRunRefreshCount: 0,
      fusionRevealQueue: [],
      abandonConfirmOpen: false,
      pendingAbandonCurrentPoints: 0,
      pendingAbandonPenalty: -2,
      pendingAbandonNetPoints: -2,
      startingFirstRun: false,
      firstRunFailure: null,
      startingRun: false,
      actionInFlight: false,
      opponentReady: false,
      sseConnected: true
    });
    const tutorial = createTutorialController({
      state: reactive({}),
      getLocale: () => state.lang,
      getScreen: () => state.screen,
      persistPreferences: async (preferences) => {
        if (!state.sessionKey) return;
        await createMushroomGameApiClient(state.sessionKey).postRoute('settings', {}, {
          tutorial: preferences
        });
        if (state.bootstrap?.settings) state.bootstrap.settings.tutorial = preferences;
      }
    });

    // --- Composables ---
    const telegram = useTelegramWebApp();
    // Single source of truth for "should the UI animate?" — combines
    // matchMedia(prefers-reduced-motion: reduce) with the in-app
    // reducedMotion setting. Used by useGameState to gate View Transitions.
    // See docs/html5-ux-optimization-plan.md §V1 item 1.
    const motionTracker = createReducedMotionTracker();
    // Cached player data can arrive before fresh eligibility. Only the
    // non-interactive loading theme and auth are allowed during that gap.
    const firstPick = computed(() => state.bootstrapReady &&
      (state.screen === 'characters' || state.screen === 'firstRunStarting'));
    const entryTheme = computed(() => !state.bootstrapReady || firstPick.value || state.startingFirstRun);
    provide('artifactLang', computed(() => state.lang));
    const gs = useGameState(state, {
      // A document cross-fade would superimpose the roster on the new portrait.
      shouldAnimate: () => !motionTracker.getValue() && !entryTheme.value
    });
    const shellAuthStatus = computed(() => {
      if (state.screen === 'home-field-preview') {
        return state.sessionKey && state.bootstrap ? 'authenticated' : 'unauthenticated';
      }
      if (state.bootstrapFailed || (state.loading && state.showLoading)) return 'loading';
      // Bootstrap projects the player before it finishes resolving the destination.
      if (state.sessionKey && !state.bootstrapReady && ['auth', 'onboarding', 'characters', 'home'].includes(state.screen)) return 'loading';
      if (state.sessionKey && state.bootstrap) return 'authenticated';
      if (!state.sessionKey) return 'unauthenticated';
      return 'loading';
    });
    const shellNavigationItems = computed(() => {
      const tr = gs.t.value;
      return [
        { id: 'home', label: tr.home },
        { id: 'characters', label: tr.characters },
        { id: 'friends', label: tr.friends },
        { id: 'leaderboard', label: tr.leaderboard },
        { id: 'profile', label: tr.profile },
        { id: 'wiki', label: tr.wiki, activeScreenIds: ['wiki-detail'] },
        { id: 'recipes', label: tr.recipes },
        ...(gs.isLocalDevAuthEnabled.value
          ? [{ id: 'fusion-lab', label: tr.fusionLab }]
          : []),
        { id: 'settings', label: tr.settings }
      ];
    });
    const shellLabels = computed(() => ({
      menu: 'Menu',
      close: 'Close',
      navigation: 'Menu',
      logout: gs.t.value.logout
    }));
    const auth = useAuth(state, gs.goTo, telegram);
    const replay = useReplay(state, gs.goTo, gs.getMushroom);
    const gameRun = useGameRun(state, gs.goTo, gs.getArtifact, auth.refreshBootstrap, replay.loadReplay, telegram);
    const shop = useShop(state, gs.getArtifact, gameRun.persistRunLoadout, telegram);
    const social = useSocial(state, gs.goTo);
    const sse = useSSE(state, {
      round: gameRun.receiveChallenge,
      complete: gameRun.loadRunComplete
    });
    const workshop = ref(null);
    const backpackInteraction = useMushroomBackpackInteraction({
      state,
      interactionState: reactive(createBackpackInteractionState()),
      getArtifact: gs.getArtifact,
      effectiveRows: shop.effectiveRows,
      persistRunLoadout: gameRun.persistRunLoadout,
      async onSell(item) {
        const fly = prepareSaleFlight();
        const sold = await gameRun.sellRunItemAction(item);
        if (sold && fly) nextTick(fly);
        return sold;
      },
      onPurchase: (row, placement) => buyRunShopItemWithTutorial(row.artifactId, placement),
      getSellPrice: (row) => gameRun.getRunSellPrice(row.artifactId),
      onConflict: gameRun.reloadRunLoadout,
      async onCommitted({ action, item, previousRows }) {
        telegram.impact('light');
        const previous = previousRows.find((row) => row.id === item.id);
        if (action !== 'place' || !previous || previous.x >= 0) return;
        workshop.value?.confirmPlacement(item.id);
        const artifact = gs.getArtifact(item.artifactId);
        if (!artifact) return;
        const events = createArtifactPlacedTutorialEvents({
          artifact,
          shopItems: state.gameRunShopOffer,
          getArtifact: (entry) => gs.getArtifact(entry?.artifactId || entry?.id || entry),
          imageForArtifact: artifactBitmapPath
        });
        for (const event of events) await tutorial.emit(event);
      }
    });

    watch(() => backpackInteraction.state.messageCode, (code) => {
      if (code) telegram.notify('error');
    });

    async function buyRunShopItemWithTutorial(artifactId, placement = null) {
      const artifact = gs.getArtifact(artifactId);
      const screen = workshop.value;
      const coins = state.gameRun?.player.coins;
      const slots = screen?.offerSlots;
      const bought = await gameRun.buyRunShopItem(artifactId, placement);
      if (bought && screen && screen === workshop.value) {
        screen.confirmPurchase(coins, placement, slots, artifactId);
      }
      if (bought && artifact) {
        if (artifact.family === 'bag') {
          await tutorial.emit(createBagBoughtTutorialEvent({
            artifact,
            imageForArtifact: artifactBitmapPath
          }));
        } else {
          const purchaseCount = state.freshPurchases.filter((id) => (
            gs.getArtifact(id)?.family !== 'bag'
          )).length;
          await tutorial.emit(createArtifactBoughtTutorialEvent({
            artifact,
            purchaseCount,
            coinsRemaining: state.gameRun?.player?.coins || 0,
            imageForArtifact: artifactBitmapPath
          }));
        }
      }
      return bought;
    }

    async function autoPlaceFromContainerWithTutorial(payload) {
      const artifactId = payload?.artifactId || payload?.item?.artifactId || payload;
      const artifact = gs.getArtifact(artifactId);
      const placed = shop.autoPlaceFromContainer(payload);
      if (placed && artifact) {
        const events = createArtifactPlacedTutorialEvents({
          artifact,
          shopItems: state.gameRunShopOffer,
          getArtifact: (entry) => gs.getArtifact(entry?.artifactId || entry?.id || entry),
          imageForArtifact: artifactBitmapPath
        });
        for (const event of events) await tutorial.emit(event);
      }
      return placed;
    }

    // --- Character pick: first-pick auto-starts a game run, re-pick goes home ---
    // Spec: docs/user-flows.md Flow A Step 2. Wrapping auth.saveCharacter here
    // (instead of inside useAuth) avoids a circular dependency on useGameRun,
    // which is constructed after useAuth.
    async function saveCharacter(mushroomId) {
      if (state.startingFirstRun) return;
      const session = state.sessionKey;
      const retryStart = state.firstRunFailure?.heroId === mushroomId &&
        state.bootstrap?.activeMushroomId === mushroomId && !state.gameRun;
      const expectedFirstPick = !state.bootstrap?.activeMushroomId;
      state.error = '';
      if (expectedFirstPick || retryStart) {
        state.startingFirstRun = true;
        state.screen = 'firstRunStarting';
        state.menuOpen = false;
        state.firstRunFailure = null;
      }
      try {
        if (state.sessionKey !== session) return;
        if (!retryStart) {
          const result = await auth.saveCharacter(mushroomId);
          if (state.sessionKey !== session) return;
          state.retryFighter = result.failed && expectedFirstPick ? mushroomId : null;
          if (result.failed) return;
          if (!result.wasFirstPick || state.gameRun) {
            gs.goTo('home');
            return true;
          }
          // First save skips bootstrap. Project the confirmed choice before
          // starting so recovery can verify the same player and fighter.
          state.bootstrap.activeCharacterId = mushroomId;
          state.bootstrap.activeMushroomId = mushroomId;
        }
        try {
          await gameRun.startNewGameRun('solo', {
            fieldHeroId: mushroomId, skipTransition: true, throwOnError: true
          });
          return true;
        } catch (error) {
          if (state.sessionKey === session && state.screen === 'firstRunStarting') {
            state.firstRunFailure = { heroId: mushroomId, check: !!error.unconfirmedStart };
          }
          return false;
        }
      } finally {
        state.startingFirstRun = false;
        if (state.screen === 'firstRunStarting') gs.goTo('characters');
      }
    }

    const customization = useCustomization(state, auth.refreshBootstrap);
    const devTools = useDevTools(state);

    const useRecap = computed(() => state.screen === 'runComplete');
    const meadowReturn = ref(null);
    provide('meadowReturn', meadowReturn);
    function handleRunComplete() {
      if (state.startingRun) return;
      const mode = state.gameRun?.mode || state.gameRunResult?.mode;
      const endReason = state.gameRun?.endReason || state.gameRunResult?.endReason;
      meadowReturn.value = mode === 'solo' && ['max_losses', 'max_rounds'].includes(endReason)
        ? state.bootstrap?.player?.id : null;
      state.gameRun = null;
      state.gameRunResult = null;
      state.gameRunRounds = [];
      // Invalidate before navigation. refreshBootstrap awaits the public
      // catalogs before it can apply fresh player state.
      state.bootstrapReady = false;
      auth.refreshBootstrap();
      gs.goTo('home', {}, { skipTransition:true, replaceHistory:true });
    }

    async function handleRunRetry() {
      if (!state.gameRunResult || state.startingRun) return;
      await gameRun.startNewGameRun('solo', { skipTransition:true });
      if (state.screen === 'prep') await auth.refreshWallet();
    }

    function handleRunSummaryClose() {
      state.gameRunSummary = null;
      gs.goTo('home');
    }

    function completeFusionReveal() {
      state.fusionRevealQueue = state.fusionRevealQueue.slice(1);
    }

    const failedReplay = ref('');
    async function openArena(id, routeOptions) {
      const current = replay.beginReplayLoad();
      failedReplay.value = '';
      replay.stopReplay();
      state.currentBattle = null;
      gs.goTo('replay', { replay: id }, { ...routeOptions, skipTransition: true });
      try {
        await loadArena();
      } catch {
        if (current()) failedReplay.value = id;
        return;
      }
      if (!current()) return;
      // Only this tab's unfinished final replay may resume a completed run.
      const finalId = history.state?.finalReplay;
      if (finalId && !state.gameRun) {
        try {
          const run = await createMushroomGameApiClient(state.sessionKey).getRoute('gameRun', { gameRunId:finalId });
          if (!current()) return;
          if (run.status === 'completed' && run.lastRound?.battleId === id) {
            state.gameRun = run;
            state.gameRunResult = run;
          }
        } catch { /* Unavailable run still allows a standalone replay. */ }
        if (!current()) return;
      }
      await replay.loadReplay(id, {
        current,
        routeOptions: { skipHistory: true, skipTransition: true },
        onUnavailable() { failedReplay.value = id; }
      });
    }
    const inArena = computed(() => state.screen === 'replay');
    const arenaRound = computed(() => {
      const last = state.gameRunResult?.lastRound || state.gameRun?.rounds?.at(-1);
      return state.gameRun && last?.battleId === state.currentBattle?.id ? last : null;
    });
    watch(() => inArena.value && arenaRound.value && state.gameRun.status === 'completed', final => {
      if (final) history.replaceState({ ...history.state, finalReplay:state.gameRun.id }, '');
    });
    const arenaFighter = (id, options) => gs.buildReplayFighter(id, { ...options, arena: true });
    const arenaSpeech = computed(() => {
      const speech = replay.activeSpeech.value;
      const action = speech?.parts.find(part => part.kind === 'action');
      return action ? { ...speech, parts: [action] } : speech;
    });
    const prepBook = ref(null);
    const useWorkshop = computed(() => state.screen === 'prep' && !!state.gameRun);
    const windowOpen = ref(false);
    watchEffect(() => syncShopHints(tutorial.state, state, gs));
    const tutorialStep = computed(() => {
      // Unmount the popup (including its document Escape listener), not the
      // tutorial session, while a dialog or battle owns focus.
      if (!state.bootstrapReady || windowOpen.value || inArena.value || useRecap.value) return null;
      if (useWorkshop.value && state.fusionRevealQueue?.length) return null;
      const step = tutorial.activeStep;
      if (state.screen === 'home' && state.bootstrap.homeField?.roots === true &&
          (state.bootstrap.activeCharacterId || state.bootstrap.activeMushroomId) && step?.id === 'buy_first_item') return null;
      if (useWorkshop.value && step?.id === 'buy_first_item') return { ...step, body: gs.t.value.workshopBuy };
      if (step?.id === 'home_start') {
        const anchored = { ...step, anchorSelector: '[data-testid="field-action"]', anchorFallbackSelector: '.field-dock' };
        if (state.gameRun?.mode === 'challenge') {
          return { ...anchored, title: gs.t.value.modeChallenge, body: gs.t.value.fieldResumeHint };
        }
        // The meadow already teaches movement and offers the selected fighter's Arena action.
        if (state.bootstrap.activeCharacterId || state.bootstrap.activeMushroomId) return null;
        return anchored;
      }
      return step;
    });
    provide('meadowTutorial', tutorialStep);
    function requestPrepExit() {
      if (!prepBook.value) return;
      gameRun.requestAbandonRun();
      if (state.abandonConfirmOpen) prepBook.value.open('abandon');
    }

    function openWorkshopPanel(panel, origin) {
      if (useWorkshop.value && prepBook.value) {
        if (panel === 'recipes') prepBook.value.resume(origin);
        else prepBook.value.open(panel, origin);
      }
    }

    function setShellLocale(locale) {
      state.lang = locale;
    }

    function setShellMenuOpen(open) {
      state.menuOpen = open;
    }

    function activityDayLabel(date) {
      const tr = gs.t.value;
      const value = date ? new Date(date) : new Date();
      if (Number.isNaN(value.getTime())) return tr.today;
      const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const diff = Math.round((startOf(new Date()) - startOf(value)) / 86400000);
      if (diff <= 0) return tr.today;
      if (diff === 1) return tr.yesterday;
      return value.toLocaleDateString(state.lang === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'long' });
    }

    const gameActivityGroups = computed(() => {
      const tr = gs.t.value;
      const achievements = getRunAchievementsByIds(state.bootstrap?.season?.recentAchievements || [], state.lang || 'en')
        .slice(0, 4)
        .map((achievement) => ({
          id: `achievement-${achievement.id}`,
          title: achievement.name,
          meta: state.lang === 'ru' ? 'Достижение получено' : 'Achievement unlocked',
          type: 'achievement',
          achievement,
          at: new Date().toISOString()
        }));
      const runs = (state.bootstrap?.gameRunHistory || [])
        .slice(0, 4)
        .map((run) => {
          const described = gs.describeRun(run);
          const completedRounds = described?.completedRounds || 0;
          const title = tr.runActivityTitle
            .replace('{mode}', described?.modeLabel || tr.gameRuns)
            .replace('{outcome}', described?.outcomeLabel || tr.gameRuns)
            .replace('{rounds}', completedRounds);
          const meta = [
            described?.ourName || '',
            tr.runStatsRecord.replace('{wins}', described?.wins || 0).replace('{losses}', described?.losses || 0).replace('{rounds}', completedRounds),
            described?.dateLabel || ''
          ].filter(Boolean).join(' · ');
          return {
            id: `run-${run.id}`,
            title,
            meta,
            type: described?.outcomeKey || 'run',
            at: run.endedAt || run.startedAt || run.createdAt || new Date().toISOString()
          };
        });
      const groups = new Map();
      [...achievements, ...runs]
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        .slice(0, 8)
        .forEach((item) => {
          const label = activityDayLabel(item.at);
          if (!groups.has(label)) groups.set(label, []);
          groups.get(label).push(item);
        });
      return Array.from(groups, ([label, items]) => ({ label, items }));
    });

    function fallbackScreenForRoute() {
      if (!state.sessionKey) return 'auth';
      if (!state.bootstrap?.activeMushroomId) return 'characters';
      return state.gameRun?.status === 'active' ? 'prep' : 'home';
    }

    async function handleLogout() {
      sse.disconnect();
      await auth.logout();
    }

    async function openRoute(startParams, routeOptions = {}) {
      if (startParams.screen === 'onboarding') {
        gs.goTo(fallbackScreenForRoute(), {}, { replaceHistory: true, skipTransition: true });
        return;
      }
      if (startParams.invalidRoute) {
        gs.goTo(state.sessionKey ? 'home' : 'auth', {}, { replaceHistory: true, skipTransition: true });
        return;
      }
      if ((startParams.screen === 'replay' && !startParams.replay) ||
          (startParams.screen === 'game-run' && (!startParams.gameRunId || state.gameRun?.status !== 'active' || startParams.gameRunId !== state.gameRun.id))) {
        gs.goTo(fallbackScreenForRoute(), {}, { replaceHistory: true, skipTransition: true });
        return;
      }
      if (['prep', 'game-run'].includes(startParams.screen) && state.bootstrap?.pendingReaction &&
          await gameRun.resumeReaction()) return;
      const options = { routeOptions };
      if (startParams.screen === 'runComplete' && startParams.gameRunId && state.sessionKey) {
        await gameRun.loadRunComplete(startParams.gameRunId, options);
      } else if (startParams.screen === 'runSummary' && startParams.gameRunId && state.sessionKey) {
        await gameRun.loadRunSummary(startParams.gameRunId, options);
      } else if (['runComplete', 'runSummary'].includes(startParams.screen) && !startParams.gameRunId) {
        gs.goTo(fallbackScreenForRoute(), {}, routeOptions);
      } else if (startParams.replay && state.sessionKey) {
        if (history.state?.reaction?.id === startParams.replay && await gameRun.resumeReaction(startParams.replay)) return;
        await openArena(startParams.replay, routeOptions);
      } else if (startParams.challenge && state.sessionKey) {
        await social.openChallenge(startParams.challenge, options);
      } else if (startParams.screen === 'game-run' && state.gameRun?.id === startParams.gameRunId) {
        gs.goTo('prep', {}, routeOptions);
      } else if (startParams.screen === 'profile') {
        gs.goTo('profile', { profilePlayerId: startParams.profilePlayerId }, routeOptions);
      } else if (startParams.screen) {
        // Back from the workshop bypasses the recap's full bootstrap. Keep
        // Continue usable while the earned balances and plot access catch up.
        if (startParams.screen === 'home' && state.screen === 'prep' && state.gameRun?.currentRound > 1 &&
            state.bootstrap?.homeBase) void auth.refreshWallet();
        gs.goTo(startParams.screen, {}, routeOptions);
      }
    }

    let advancing = false;
    async function onReplayFinish() {
      if (advancing) return;
      advancing = true;
      try {
        await finishReplay();
      } finally {
        advancing = false;
      }
    }

    async function finishReplay() {
      if (arenaRound.value) {
        const roundTutorialEvent = createRoundTutorialEvent({
          outcome: state.currentBattle?.outcome || state.gameRunRounds.at(-1)?.outcome || '',
          player: state.gameRun.player || {},
          maxRounds: MAX_ROUNDS_PER_RUN,
          runEnded: state.gameRun.status === 'completed' || state.gameRun.status === 'abandoned',
          endReason: state.gameRun.endReason || ''
        });
        const route = { replaceHistory:true, skipTransition:true };
        if (state.gameRun.mode === 'challenge') {
          sessionStorage.setItem('seenRound:' + state.bootstrap.player.id, state.currentBattle.id);
        }
        if (state.gameRun.status === 'completed' || state.gameRun.status === 'abandoned') {
          gs.goTo('runComplete', { gameRunId: state.gameRunResult?.id || state.gameRun.id }, route);
        } else if (state.gameRunResult) {
          await gameRun.continueToNextRound(route);
          await tutorial.emit(roundTutorialEvent);
        } else {
          // Replay loaded standalone (e.g. via URL param) but a game run is active —
          // return to prep instead of the results screen.
          state.fusionRevealQueue = state.gameRun.pendingFusions || [];
          gs.goTo('prep', {}, route);
        }
      } else {
        // A standalone replay may coexist with a different active run.
        // [Req 13-D] post-replay button says "Домой" so behavior must match label.
        // The user can re-open the run summary from home if needed.
        state.gameRunSummary = null;
        gs.goTo('home');
      }
    }

    // --- Watchers ---
    // Auto-dismiss errors after 5 seconds so stale messages don't linger.
    let errorDismissTimer = null;
    watch(() => state.error, (msg) => {
      if (errorDismissTimer) { clearTimeout(errorDismissTimer); errorDismissTimer = null; }
      if (msg) { errorDismissTimer = setTimeout(() => { state.error = ''; }, 5000); }
    });
    async function emitPrepTutorial() {
      if (state.screen === 'home' && state.bootstrap?.player?.id) {
        // A replay requested from field Settings belongs to the next prep.
        if (state.bootstrap.settings?.tutorial?.replayPending) return;
        await tutorial.emit({ type: 'home_ready' });
        return;
      }
      if (state.screen !== 'prep' || !state.gameRun) return;
      const getArtifact = (entry) => {
        if (entry?.family) return entry;
        return gs.getArtifact(entry?.artifactId || entry?.id || entry);
      };
      const events = createPrepTutorialEvents({
        shopItems: state.gameRunShopOffer,
        inventoryItems: state.containerItems,
        placedItems: state.builderItems.filter((entry) => (
          // A starter item may share its catalog id with the purchase still in Storage.
            state.gameRun.loadoutItems?.some(row => row.id === entry.id && row.freshPurchase)
        )),
        currentRound: state.gameRun.currentRound || 1,
        coinsRemaining: state.gameRun.player?.coins || 0,
        getArtifact,
        imageForArtifact: artifactBitmapPath
      });
      for (const event of events) await tutorial.emit(event);
    }

    watch(
      () => state.bootstrap?.player?.id || '',
      async (playerId, previousPlayerId) => {
        if (playerId && playerId !== previousPlayerId) {
          tutorial.reset(state.bootstrap?.settings?.tutorial);
          await nextTick();
          await emitPrepTutorial();
        }
      },
      { immediate: true }
    );
    watch(
      () => [
        state.screen,
        state.gameRun?.id || '',
        ...(state.gameRunShopOffer || []).map((entry) => entry.artifactId || entry.id || entry),
        state.builderItems.length,
        state.containerItems.length,
        state.activeBags.length
      ],
      emitPrepTutorial,
      { immediate: true }
    );
    const openVaporFrame = ref(isOpenVaporFrame());
    void visitOpenVapor().then(language => {
      if (language) openVaporFrame.value = true;
      if (language && !readPreferredLanguage() && !state.sessionKey) state.lang = language;
    });
    let languageSaveTimer = null;
    watch(() => state.lang, (lang, oldLang) => {
      if (oldLang === undefined) {
        document.documentElement.lang = lang === 'en' ? 'en' : 'ru';
        return;
      }
      const preferredLang = writePreferredLanguage(lang);
      if (state.lang !== preferredLang) {
        state.lang = preferredLang;
        return;
      }
      document.documentElement.lang = preferredLang;
      if (!state.sessionKey || !state.bootstrap?.settings) return;
      clearTimeout(languageSaveTimer);
      if (state.bootstrap.settings.lang === preferredLang) return;
      languageSaveTimer = setTimeout(() => {
        auth.persistPreferredLanguage(state.sessionKey, preferredLang).catch(() => {});
      }, 250);
    }, { immediate: true });
    watch(() => state.mobileHomeActionsMode, mode => {
      authStorage.setItem('mobileHomeActionsMode', mode);
    });
    watch(() => state.bootstrap?.settings?.reducedMotion, (reduced) => {
      document.documentElement.classList.toggle('reduced-motion', !!reduced);
      motionTracker.setAppPreference(!!reduced);
    }, { immediate: true });
    // Sign-in replaces the shell slot outside goTo. Fade in only verified
    // content, never a snapshot of a previous account or a pending dialog.
    function revealScene() {
      if (motionTracker.getValue()) return;
      document.querySelector('.game-application__main')?.animate?.(
        [{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }
      );
    }
    watch(() => state.sessionKey, () => {
      state.retryFighter = null;
      state.firstRunFailure = null;
    });
    watch(shellAuthStatus, status => {
      if (status === 'authenticated' && !firstPick.value) revealScene();
    }, { flush: 'post' });
    watch(() => state.screen, async (screen, oldScreen) => {
      if (screen !== 'home') meadowReturn.value = null;
      if (screen !== 'characters') state.firstRunFailure = null;
      if (screen !== 'prep') backpackInteraction.cancel();
      if (oldScreen === 'replay' && screen !== 'replay') replay.stopReplay();
      if (screen !== oldScreen) {
        await nextTick();
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        if (oldScreen === 'firstRunStarting' && screen === 'prep') revealScene();
      }
      if (screen === 'inventory-review' && gs.isLocalDevAuthEnabled.value && state.sessionKey) {
        await devTools.loadInventoryReview();
      }
      // SSE: connect when entering prep in challenge mode, disconnect when leaving
      const isChallengePrep = screen === 'prep' && state.gameRun?.mode === 'challenge';
      const wasChallengePrep = oldScreen === 'prep' && state.gameRun?.mode === 'challenge';
      if (isChallengePrep && !wasChallengePrep) {
        sse.connect();
      } else if (!isChallengePrep && wasChallengePrep) {
        sse.disconnect();
      }
    });

    // --- Mount ---
    let appRootEl = null;
    let cleanupTelegram = () => {};
    let cleanupPopstate = () => {};
    function onSessionChange(event) {
      if (event.key !== null && event.key !== 'sessionKey') return;
      if ((authStorage.getItem('sessionKey') || '') === state.sessionKey) return;
      // A different account must not inherit a private deep link or live scene.
      state.bootstrapReady = false;
      state.loading = state.showLoading = true;
      state.entryFighter = null;
      window.location.replace('/');
    }

    async function restoreSession() {
      if (!await auth.refreshBootstrap()) return;
      if (state.gameRun) gameRun.loadRunShopOffer();
      if (await gameRun.resumeReaction(parseStartParams().replay)) return;
      // [Req 12-B] If bootstrap detected a missed round result (combat
      // completed while disconnected), load the replay now that all
      // composables are initialized.
      if (state.pendingReconnectBattleId && state.sessionKey) {
        const battleId = state.pendingReconnectBattleId;
        state.pendingReconnectBattleId = null;
        await openArena(battleId, { replaceHistory: true });
      } else {
        await openRoute(parseStartParams(), { replaceHistory: true });
      }
      if (state.screen === 'inventory-review' && gs.isLocalDevAuthEnabled.value && state.sessionKey) {
        await devTools.loadInventoryReview();
      }
      // Connect SSE if resuming a challenge run
      if (state.screen === 'prep' && state.gameRun?.mode === 'challenge') {
        sse.connect();
      }
    }

    watch(() => state.bootstrapFailed, async failed => {
      if (!failed) return;
      sse.disconnect();
      await nextTick();
      document.querySelector('[data-testid="bootstrap-retry"]')?.focus();
    });

    // Route changes and dialogs may focus a control long after the initiating tap.
    // Capture input before individual screens handle it, without moving focus.
    const quietFocus = () => document.documentElement.toggleAttribute('data-quiet-focus', true);
    const keyboardFocus = (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        document.documentElement.removeAttribute('data-quiet-focus');
      }
    };
    onMounted(async () => {
      quietFocus();
      window.addEventListener('pointerdown', quietFocus, true);
      window.addEventListener('keydown', keyboardFocus, true);
      cleanupTelegram = telegram.init();
      auth.applyTelegramTheme();
      // Attach touch handlers to the app root element
      appRootEl = document.getElementById('app');
      backpackInteraction.attach(appRootEl);
      window.addEventListener('storage', onSessionChange);
      const onPopstate = () => {
        if (state.bootstrapFailed || (state.sessionKey && !state.bootstrap)) return;
        // Some destinations fetch before changing screens.
        state.summaryRequest = null;
        state.recapRequest = null;
        state.challengeRequest = null;
        const target = parseStartParams();
        if (state.sessionKey && target.screen === 'auth') {
          gs.goTo(fallbackScreenForRoute(), {}, { replaceHistory: true });
          return;
        }
        // Arena panels and rewards share the replay URL. Reopening the same
        // battle on Back or Forward would reset the paused event and playback.
        if (inArena.value && target.replay && target.replay === state.currentBattle?.id) return;
        state.replayRequest = null;
        if (useRecap.value && ['game-run','replay','prep'].includes(target.screen)) {
          handleRunComplete();
          return;
        }
        openRoute(target, { skipHistory: true, skipTransition: true });
      };
      window.addEventListener('popstate', onPopstate);
      cleanupPopstate = () => window.removeEventListener('popstate', onPopstate);
      // Only the first session restore owns the pre-Vue splash.
      const splash = document.getElementById('entry-splash');
      if (splash) {
        watch(() => state.entryFighter || state.bootstrapFailed || !state.loading, () => {
          splash.setAttribute('aria-hidden', 'true');
          splash.style.pointerEvents = 'none';
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !splash.animate) {
            splash.remove();
          } else {
            splash.animate([{ opacity: 1 }, { opacity: 0 }], 260).onfinish = () => splash.remove();
          }
        }, { flush: 'post', once: true });
      }
      await restoreSession();
    });
    onUnmounted(() => {
      window.removeEventListener('pointerdown', quietFocus, true);
      window.removeEventListener('keydown', keyboardFocus, true);
      document.documentElement.removeAttribute('data-quiet-focus');
      sse.disconnect();
      cleanupTelegram();
      cleanupPopstate();
      window.removeEventListener('storage', onSessionChange);
      backpackInteraction.detach();
      motionTracker.destroy();
    });

    async function saveSettings() {
      await auth.saveSettings();
      tutorial.reset(state.bootstrap?.settings?.tutorial);
    }

    const acceptChallenge = () => social.acceptChallenge(fieldActions);
    const store = useCustomization(state, auth.refreshWallet, { inlineFeedback: true });
    const fieldActions = {
      logout: handleLogout,
      setWindowOpen(open) { windowOpen.value = open; },
      describeRun: gs.describeRun,
      replay: {
        buildReplayFighter: gs.buildReplayFighter, loadoutStatsText: gs.loadoutStatsText,
        renderArtifactFigure: gs.renderArtifactFigure, formatDelta: gs.formatDelta
      },
      portraitPositionFor: gs.portraitPositionFor,
      switchPortrait: payload => customization.switchPortrait(payload, auth.refreshPortrait),
      async saveCharacter(id) {
        if (state.screen === 'characters') return saveCharacter(id);
        const result = await auth.saveCharacter(id, { inlineFeedback: true });
        return !result.failed;
      },
      loadHomeList: auth.loadHomeList,
      syncChallenge: auth.applyBootstrapData,
      resumeChallenge: () => gameRun.resumeGameRun({ skipTransition: true }),
      async saveSettings(settings) {
        clearTimeout(languageSaveTimer);
        const saved = await auth.saveSettings({ refresh: false, settings });
        if (saved) tutorial.reset(state.bootstrap?.settings?.tutorial);
        return saved;
      },
      addFriend: social.addFriend,
      loadBundles: store.loadWalletBundles,
      refreshWallet: auth.refreshWallet,
      purchase: store.purchaseWalletCoins,
      buy: store.purchasePortrait,
      roll: store.rollAssetPack,
      burn: store.burnAssetPack
    };

    return {
      openVaporFrame, failedReplay, openArena, Arena, arenaFighter, arenaSpeech, arenaRound,
      useRecap, prepBook, useWorkshop, requestPrepExit, fieldActions, state, ...gs, ...shop, ...gameRun, ...replay, ...social, backpackInteraction,
      workshop,
      buyRunShopItem: buyRunShopItemWithTutorial,
      autoPlaceFromContainer: autoPlaceFromContainerWithTutorial,
      shellScreenRegistry,
      entryTheme, firstPick, pose,
      shellAuthStatus,
      shellNavigationItems,
      shellLabels,
      setShellLocale,
      setShellMenuOpen,
      refreshBootstrap: auth.refreshBootstrap, restoreSession,
      tutorial, tutorialStep,
      loginViaTelegram: auth.loginViaTelegram,
      loginViaBrowserCode: auth.loginViaBrowserCode,
      loginViaDevSession: auth.loginViaDevSession,
      cancelTelegramCodeLogin: auth.cancelTelegramCodeLogin,
      handleLogout,
      saveCharacter,
      completeFusionReveal,
      openWorkshopPanel,
      gameActivityGroups,
      ...customization,
      saveSettings,
      ...devTools, handleRunComplete, handleRunRetry, handleRunSummaryClose, onReplayFinish,
      acceptChallenge
    };
  },
  template: `
    <game-shell
      :registry="shellScreenRegistry"
      :current-screen-id="state.screen"
      :navigation-items="shellNavigationItems"
      :title="t.title"
      :labels="shellLabels"
      :auth-status="shellAuthStatus"
      :locale="state.lang"
      :locales="['ru', 'en']"
      :menu-open="state.menuOpen"
      show-logout
      @navigate="goTo($event)"
      @logout="handleLogout"
      @locale-change="setShellLocale"
      @menu-change="setShellMenuOpen"
    >
      <template #loading>
        <section v-if="state.bootstrapFailed" :class="{ entry: entryTheme }" class="route-loading-screen" data-testid="bootstrap-failure">
          <div class="route-loading-card panel">
            <h2 role="alert">{{ t.connectionLost }}</h2>
            <button class="primary" data-testid="bootstrap-retry" @click="restoreSession">{{ t.entryRetry }}</button>
            <button class="secondary" data-testid="bootstrap-logout" @click="handleLogout">{{ t.logout }}</button>
          </div>
        </section>
        <section v-else-if="!state.sessionKey" class="entry route-loading-screen entry-boot" data-testid="app-loading">
          <h2 role="status">{{ t.loading }}</h2>
        </section>
        <section v-else class="entry entry-layout route-loading-screen entry-bridge"
          :style="state.authBackdrop ? { '--auth-backdrop': 'url(' + state.authBackdrop + ')' } : null"
          :data-testid="state.loading && state.showLoading ? 'app-loading' : 'app-pending'">
          <div class="entry-spores" aria-hidden="true">
            <i v-for="i in 18" :key="i" :style="{ left: (5 + i * 37 % 91) + '%', top: (25 + i * 29 % 53) + '%', animationDelay: -i * .7 + 's' }"></i>
          </div>
          <div class="pick-stage" v-if="state.entryFighter">
            <img :key="state.entryFighter" :src="pose(state.entryFighter)" alt="" :data-fighter="state.entryFighter">
          </div>
          <h2 v-if="state.loading && state.showLoading" role="status">{{ state.entryFighter && !state.gameRun && ['auth','characters','home','onboarding'].includes(state.screen) ? t.entryMeadow : t.loading }}</h2>
        </section>
      </template>

      <template #unauthenticated>
        <home-field-preview-screen v-if="state.screen === 'home-field-preview'" />
        <auth-screen
          v-else
          class="entry"
          :state="state" :t="t" :open-vapor-frame="openVaporFrame" :is-local-dev-auth-enabled="isLocalDevAuthEnabled"
          @scene="state.authBackdrop = $event"
          @login-telegram="loginViaTelegram"
          @login-browser="loginViaBrowserCode"
          @login-dev="loginViaDevSession"
          @cancel-telegram-code="cancelTelegramCodeLogin"
        />
      </template>

      <template #screen>
        <PrepBook v-if="useWorkshop" ref="prepBook" :key="state.gameRun.id" :prep="true" :state="state" :t="t" :actions="fieldActions"
          @keydown.esc.stop :activity-groups="gameActivityGroups"
          @cover="!$event && cancelAbandonRun()" @vue:before-unmount="cancelAbandonRun">
          <template #abandon>
            <AbandonDetails :state="state" :t="t" :format-delta="formatDelta"
              @cancel="prepBook.back()" @confirm="confirmAbandonRun" />
            <p v-if="state.error" role="alert">{{ state.error }}</p>
          </template>
        </PrepBook>
      <home-field-preview-screen v-if="state.screen === 'home-field-preview'" />
      <template v-else>
        <section v-if="firstPick && !state.bootstrap.mushrooms?.length"
          class="entry entry-empty panel" role="status">
          <h2>{{ t.fieldLoadFailed }}</h2>
          <button class="primary" @click="refreshBootstrap()">{{ t.entryRetry }}</button>
        </section>

        <home-screen v-else-if="state.screen === 'home'"
          :field-actions="fieldActions" :activity-groups="gameActivityGroups"
          :start-field-run="startNewGameRun" :resume-field-run="resumeGameRun"
          :state="state" :t="t" :get-artifact="getArtifact" :get-mushroom="getMushroom"
          :portrait-position="portraitPosition"
        />

        <first-pick v-else-if="firstPick"
          :state="state" :t="t" :actions="fieldActions" @back="goTo('home', {}, { replaceHistory: true })" />

        <section v-else-if="state.screen === 'bubble-review' && isLocalDevAuthEnabled" class="stack bubble-review-screen">
          <h2>Bubble Review</h2>
          <div class="bubble-review-grid">
            <section
              v-for="group in portraitReviewGroups()"
              :key="group.mushroomId"
              class="bubble-review-character"
              :data-mushroom-id="group.mushroomId"
            >
              <h3>{{ group.nameText }}</h3>
              <article class="panel battle-stage bubble-review-stage" v-for="item in group.items" :key="item.id">
                <replay-duel
                  :left-fighter="buildReplayFighter(item.mushroomId, { nameText: item.nameText, speechText: sampleBubbleText(item.mushroom), portraitId: item.portraitId, imagePath: item.imagePath })"
                  :right-fighter="buildReplayFighter(item.mushroomId, { nameText: item.nameText, portraitId: item.portraitId, imagePath: item.imagePath })"
                  :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact"
                  status-text=" "
                />
              </article>
            </section>
          </div>
        </section>

        <section v-else-if="state.screen === 'inventory-review' && isLocalDevAuthEnabled" class="stack bubble-review-screen">
          <h2>Inventory Review</h2>
          <div class="bubble-review-grid inventory-review-grid">
            <article class="panel battle-stage bubble-review-stage" v-for="sample in state.inventoryReviewSamples" :key="sample.id">
              <fighter-card
                :mushroom="getMushroom(sample.mushroomId)"
                :name-text="getMushroom(sample.mushroomId)?.name[state.lang] || sample.mushroomId"
                :health-text="getMushroom(sample.mushroomId)?.baseStats.health + ' HP'"
                :loadout="sample.loadout"
                :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact"
              />
            </article>
          </div>
        </section>

        <prep-screen ref="workshop" v-else-if="state.screen === 'prep' && state.gameRun"
          :state="state" :t="t" :interaction="backpackInteraction" :storage-items="storageItems" :builder-totals="builderTotals"
          :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact"
          :format-artifact-bonus="formatArtifactBonus" :preferred-orientation="preferredOrientation"
          :get-artifact-price="getArtifactPrice" :effective-rows="effectiveRows()" :placement-preview-at="placementPreviewAt"
          :fusion-ingredient-row-ids="fusionIngredientRowIds"
          :fusion-candidate-row-ids="fusionCandidateRowIds"
          :fusion-candidate-shop-artifact-ids="fusionCandidateShopArtifactIds"
          @auto-place="autoPlaceFromContainer($event)" @container-drag-start="onContainerPieceDragStart($event[0] || $event, $event[1])"
          @drag-end="onDragEndAny" @container-dragover="onContainerDragOver($event)" @container-drop="onContainerDrop($event)"
          @unplace="unplaceToContainer($event)" @rotate="rotatePlacedArtifact($event)"
          @cell-drop="onInventoryCellDrop($event)" @inventory-drag-start="onInventoryPieceDragStart($event)"
          @buy-run-item="buyRunShopItem($event)" @refresh-shop="refreshRunShop"
          @signal-ready="signalReady" @home="goTo('home')" @abandon="requestPrepExit"
          :tutorial-step="tutorialStep"
          @dismiss-step="tutorial.dismissCurrent()" @skip-tutorial="tutorial.skipAll()"
          :window-ready="!!prepBook" :has-fusion-candidates="hasFusionCandidates"
          @panel="openWorkshopPanel"
          @deactivate-bag="deactivateBag($event)"
          @rotate-bag="rotateBag($event)"
          @bag-chip-drag-start="onBagChipDragStart($event.bagId, $event.event)"
          @fusion-reveal-complete="completeFusionReveal"
        />

        <FramedResults v-else-if="state.screen === 'runComplete' && state.gameRunResult"
          :state="state" :t="t" :key="state.gameRunResult.id" @go-home="handleRunComplete" @play-again="handleRunRetry"
        />

        <section v-else-if="useRecap" class="recap recap-loading" data-testid="run-complete-loading">
          <template v-if="state.failedRecap">
            <p role="alert">{{ t.journalError }}</p>
            <button class="run-complete-action primary" @click="loadRunComplete(state.failedRecap)">{{ t.journalRetry }}</button>
            <button class="run-complete-action secondary run-complete-action--secondary" @click="handleRunComplete">{{ t.home }}</button>
          </template>
          <p v-else role="status">{{ t.loading }}</p>
        </section>

        <run-summary-screen v-else-if="state.screen === 'runSummary' && state.gameRunSummary"
          :state="state" :t="t" :get-mushroom="getMushroom" :portrait-position="portraitPosition"
          @go-home="handleRunSummaryClose" @load-replay="loadReplay($event)"
        />

        <section v-else-if="state.screen === 'runSummary' && state.failedSummary"
          class="route-loading-screen" data-testid="run-summary-error">
          <div class="route-loading-card panel">
            <h2 role="alert">{{ t.summaryUnavailable }}</h2>
            <button class="primary" data-testid="summary-retry"
              @click="loadRunSummary(state.failedSummary, { routeOptions: { skipHistory: true } })">{{ t.journalRetry }}</button>
            <button class="secondary" data-testid="summary-home" @click="handleRunSummaryClose">{{ t.home }}</button>
          </div>
        </section>

        <section v-else-if="state.screen === 'runSummary'" class="route-loading-screen" data-testid="run-summary-loading">
          <div class="route-loading-card panel">
            <span class="route-loading-spinner" aria-hidden="true"></span>
            <h2 role="status">{{ t.loading }}</h2>
          </div>
        </section>

        <replay-screen v-else-if="state.screen === 'replay' && state.currentBattle"
          :state="state" :t="t" :format-delta="formatDelta"
          :layout="Arena" :round="arenaRound" :key="state.currentBattle.liveReaction?.windowId || state.currentBattle.id"
          :active-event="activeEvent" :active-speech="arenaSpeech" :battle-status-text="battleStatusText"
          :replay-finished="replayFinished" :active-replay-state="activeReplayState" :visible-replay-events="visibleReplayEvents"
          :long-battle-speed-boost="longBattleSpeedBoost"
          :build-replay-fighter="arenaFighter" :get-mushroom="getMushroom" :loadout-stats-text="loadoutStatsText"
          :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact"
          @go-results="onReplayFinish"
          @set-speed="setReplaySpeed($event)"
        />

        <section v-else-if="state.screen === 'replay'" class="arena replay-layout">
          <div>
            <template v-if="failedReplay">
              <p role="alert">{{ t.journalError }}</p>
              <div class="row">
                <button class="primary" data-testid="replay-retry" @click="openArena(failedReplay, { replaceHistory:true })">{{ t.journalRetry }}</button>
                <button class="secondary" data-testid="replay-home" @click="goTo('home')">{{ t.home }}</button>
              </div>
            </template>
            <p v-else role="status">{{ t.loading }}</p>
          </div>
        </section>

        <history-screen
          v-else-if="state.screen === 'history'"
          :runs="state.bootstrap.gameRunHistory || []"
          :describe-run="describeRun"
          :labels="{ title: t.runHistory, empty: t.noGameRunsYet, record: t.runStatsRecord }"
          @open-run="loadRunSummary($event.id)"
        />

        <friends-screen v-else-if="state.screen === 'friends'"
          :state="state" :t="t"
          @add-friend="addFriend($event)" @challenge-friend="challengeFriend($event)"
          @accept-challenge="acceptChallenge" @decline-challenge="declineChallenge"
        />

        <leaderboard-screen v-else-if="state.screen === 'leaderboard'" :state="state" :t="t" />

        <wiki-screen v-else-if="state.screen === 'wiki'" :state="state" :t="t" @open-wiki="openWiki($event[0], $event[1])" />

        <wiki-detail-screen v-else-if="state.screen === 'wiki-detail' && state.selectedWiki"
          :state="state" :t="t" @go="goTo($event)" @open-wiki="openWiki($event[0], $event[1])"
        />

        <recipes-screen v-else-if="state.screen === 'recipes'"
          :state="state" :t="t" :get-artifact="getArtifact" :format-artifact-bonus="formatArtifactBonus"
        />

        <fusion-animation-lab-screen v-else-if="state.screen === 'fusion-lab' && isLocalDevAuthEnabled"
          :state="state" :t="t" :get-artifact="getArtifact"
        />

        <profile-screen v-else-if="state.screen === 'profile'" :target="state.profilePlayerId" @home="goTo('home')" :state="state" :t="t" :get-mushroom="getMushroom" :portrait-position="portraitPosition" />

        <settings-screen v-else-if="state.screen === 'settings'" :state="state" :t="t" @save-settings="saveSettings" />

        <support-admin-screen v-else-if="state.screen === 'supportAdmin'" />

        <section v-else-if="state.screen === 'lab' && isLocalLabEnabled" class="panel stack">
          <h2>{{ t.lab }}</h2>
          <p>{{ t.localOnly }}</p>
          <textarea v-model="state.localLabInput" rows="6"></textarea>
          <button class="primary" @click="runLocalLab">Run</button>
          <article class="panel" v-for="result in state.localLab" :key="result.variant.name">
            <h3>{{ result.variant.name }}</h3>
            <p>{{ result.output }}</p>
          </article>
        </section>
      </template>
      </template>

      <template #overlays>
      <tutorial-popup
        v-if="shellAuthStatus === 'authenticated' && !useWorkshop && tutorialStep"
        :step="tutorialStep"
        :reduced-motion="Boolean(state.bootstrap?.settings?.reducedMotion)"
        @dismiss="tutorial.dismissCurrent()"
        @skip="tutorial.skipAll()"
      />
      <div
        v-if="state.error"
        class="error app-notification app-notification--error"
        role="alert"
        aria-live="assertive"
        data-testid="error-notification"
      >
        {{ state.error }}
      </div>
      </template>
    </game-shell>
  `
};

createApp(App).mount('#app');
