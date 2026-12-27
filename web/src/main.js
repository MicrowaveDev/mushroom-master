import { FirstPick } from './home-field/FirstPick.js';
import { FieldWindow } from './home-field/FieldWindow.js';
import { fieldBuild, fieldMode, presentation } from './home-field/eligibility.js';
import { ref, toRef, createApp, reactive, computed, defineAsyncComponent, onMounted, onUnmounted, nextTick, watch } from 'vue/dist/vue.esm-bundler.js';
import './styles.css';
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
import { TutorialPopup, HomeSocialSidebar as CoreHomeSocialSidebar } from '@microwavedev/backpack-game-core/vue/components';
import { artifactFusionRecipes } from '../../app/shared/artifact-fusions.js';
import { buildFriendInviteLink, shareTelegramText } from './helpers/telegram-links.js';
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
// Legacy single-battle screens (ArtifactsScreen, BattlePrepScreen, ResultsScreen)
// were deleted 2026-04-13 along with the rest of the legacy flow.
import { AuthScreen } from './pages/AuthScreen.js';
import { OnboardingScreen } from './pages/OnboardingScreen.js';
import { HomeScreen } from './pages/HomeScreen.js';
import { CharactersScreen } from './pages/CharactersScreen.js';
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
import { ArtifactStatSummary } from './components/ArtifactStatSummary.js';
const HomeSocialSidebar = { ...CoreHomeSocialSidebar, components: { ...CoreHomeSocialSidebar.components, ArtifactStatSummary, ArtifactGridBoard } };

// Inline the build gate so Vite omits even the unused frame chunk and PNGs.
const FramedResults = import.meta.env.DEV || import.meta.env.MODE === 'home-field-test' || import.meta.env.MODE === 'closed-pilot'
  ? defineAsyncComponent(() => import('./home-field/RecapFrame.js')
    .then(({ RecapFrame }) => framedResults(RecapFrame))
    .catch(() => RunCompleteScreen))
  : RunCompleteScreen;

const loadArena = fieldBuild ? () => import('./home-field/Arena.js') : null;
const Arena = loadArena ? defineAsyncComponent(loadArena) : null;
const ReplayDuel = defineAsyncComponent(() => import('./components/ReplayDuel.js').then(m => m.ReplayDuel));
const shellScreenRegistry = createScreenRegistry();

const App = {
  components: {
    ArtifactGridBoard, FighterCard, ReplayDuel, GameShell,
    AuthScreen, OnboardingScreen, HomeScreen, CharactersScreen, FirstPick,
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
    ReplayScreen, RunCompleteScreen, FramedResults, RunSummaryScreen, ProfileScreen,
    FriendsScreen, LeaderboardScreen, HistoryScreen, WikiScreen, WikiDetailScreen, RecipesScreen,
    PrepBook: fieldBuild ? defineAsyncComponent(async () => {
      await import('./home-field/field.css');
      return FieldWindow;
    }) : null,
    FusionAnimationLabScreen, HomeFieldPreviewScreen, SettingsScreen, SupportAdminScreen, TutorialPopup, HomeSocialSidebar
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
      sessionStorage.setItem('telegramGameContext', JSON.stringify(startParams.telegramGameContext));
    }

    const state = reactive({
      sessionKey: localStorage.getItem('sessionKey') || '',
      bootstrap: null,
      catalogCounts: { mushrooms: 0, artifacts: 0 },
      appConfig: { localAiLabEnabled: false, localDevAuthEnabled: false, paymentSupport: {} },
      authCode: null,
      loading: true,
      showLoading: !localStorage.getItem('sessionKey'),
      bootstrapReady: false,
      bootstrapFailed: false,
      classicHome: false,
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
      gameSidebarPanel: '',
      mobileHomeActionsMode: localStorage.getItem('mobileHomeActionsMode') || 'auto',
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
    const firstPick = computed(() => presentation(state).immersive &&
      !state.bootstrap.activeMushroomId && !state.bootstrap.activeCharacterId &&
      ['onboarding', 'characters'].includes(state.screen));
    const entryTheme = computed(() => presentation(state).entry || firstPick.value ||
      (state.startingFirstRun && presentation(state).immersive));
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
      if (state.sessionKey && !state.bootstrapReady && ['auth', 'onboarding', 'characters'].includes(state.screen)) return 'loading';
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
    const sse = useSSE(state, gs.goTo, replay.loadReplay, {
      enabled: () => presentation(state).immersive,
      round: gameRun.receiveChallenge,
      complete: gameRun.loadRunComplete
    });
    const backpackInteraction = useMushroomBackpackInteraction({
      state,
      interactionState: reactive(createBackpackInteractionState()),
      getArtifact: gs.getArtifact,
      effectiveRows: shop.effectiveRows,
      persistRunLoadout: gameRun.persistRunLoadout,
      onSell: gameRun.sellRunItemAction,
      onPurchase: (row, placement) => buyRunShopItemWithTutorial(row.artifactId, placement),
      getSellPrice: (row) => gameRun.getRunSellPrice(row.artifactId),
      onConflict: gameRun.reloadRunLoadout,
      async onCommitted({ action, item, previousRows }) {
        telegram.impact('light');
        const previous = previousRows.find((row) => row.id === item.id);
        if (action !== 'place' || !previous || previous.x >= 0) return;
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
      const bought = await gameRun.buyRunShopItem(artifactId, placement);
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
    // Spec: docs/user-flows.md Flow A Step 3. Wrapping auth.saveCharacter here
    // (instead of inside useAuth) avoids a circular dependency on useGameRun,
    // which is constructed after useAuth.
    async function saveCharacter(mushroomId) {
      if (state.startingFirstRun) return;
      const expectedFirstPick = !state.bootstrap?.activeMushroomId;
      if (expectedFirstPick) {
        state.startingFirstRun = true;
        state.screen = 'firstRunStarting';
        state.menuOpen = false;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      try {
        const result = await auth.saveCharacter(mushroomId);
        if (result.failed) {
          if (expectedFirstPick) gs.goTo('characters');
          return;
        }
        if (result.wasFirstPick && !state.gameRun) {
          // The first save deliberately skips a bootstrap. Project the confirmed
          // hero now so the workshop applies the same fallback as a reload.
          if (presentation(state).immersive) {
            state.bootstrap.activeCharacterId = mushroomId;
            state.bootstrap.activeMushroomId = mushroomId;
          }
          // First-pick branch: a brand-new player should not have to discover
          // "Start Game" on the home screen. Auto-start a solo run; the run
          // creates its own prep screen with the starter preset already seeded.
          await gameRun.startNewGameRun('solo', { skipTransition: true });
        } else {
          // Re-pick branch: existing player switching mushroom. Don't clobber
          // an active run by auto-starting a new one.
          gs.goTo('home');
        }
      } finally {
        state.startingFirstRun = false;
        if (state.screen === 'firstRunStarting') gs.goTo('characters');
      }
    }

    const customization = useCustomization(state, auth.refreshBootstrap);
    const devTools = useDevTools(state);

    const useRecap = computed(() => state.screen === 'runComplete' && presentation(state).immersive);
    function handleRunComplete() {
      if (state.startingRun) return;
      const pilot = useRecap.value;
      state.gameRun = null;
      state.gameRunResult = null;
      state.gameRunRounds = [];
      // Invalidate before navigation. refreshBootstrap awaits the public
      // catalogs before it can apply fresh player state.
      state.bootstrapReady = false;
      auth.refreshBootstrap();
      gs.goTo('home', {}, { skipTransition:pilot, replaceHistory:pilot });
    }

    async function handleRunRetry() {
      if (useRecap.value) {
        if (!state.gameRunResult || state.startingRun) return;
        await gameRun.startNewGameRun('solo', { skipTransition:true });
        if (state.screen === 'prep') await auth.refreshWallet();
        return;
      }
      state.gameRun = null;
      state.gameRunResult = null;
      state.gameRunRounds = [];
      if (!await auth.refreshBootstrap()) return;
      await gameRun.startNewGameRun('solo');
    }

    function handleRunSummaryClose() {
      state.gameRunSummary = null;
      gs.goTo('home');
    }

    function completeFusionReveal() {
      state.fusionRevealQueue = state.fusionRevealQueue.slice(1);
    }

    function showGameSocialActions() {
      return state.screen === 'prep' || (state.screen === 'replay' && !arenaLayout.value);
    }

    function gameSidebarMode() {
      return state.mobileHomeActionsMode || 'auto';
    }

    function showGameBottomActions() {
      const mode = gameSidebarMode();
      return mode === 'always' || mode === 'auto';
    }

    const failedReplay = ref('');
    async function openArena(id, routeOptions) {
      const current = replay.beginReplayLoad();
      const pilot = presentation(state).immersive;
      failedReplay.value = '';
      replay.stopReplay();
      state.currentBattle = null;
      gs.goTo('replay', { replay: id }, { ...routeOptions, skipTransition: true });
      if (pilot) {
        try {
          await loadArena();
        } catch {
          if (current()) failedReplay.value = id;
          return;
        }
        if (!current()) return;
      }
      // Only this tab's unfinished final replay may resume a completed run.
      const finalId = pilot && history.state?.finalReplay;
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
    const arenaLayout = computed(() => state.screen === 'replay' && presentation(state).immersive ? Arena : null);
    const arenaRound = computed(() => {
      const last = state.gameRunResult?.lastRound || state.gameRun?.rounds?.at(-1);
      return state.gameRun && last?.battleId === state.currentBattle?.id ? last : null;
    });
    // The Classic viewer uses gameRun to decide whether to offer Continue.
    // Keep seeking wired to the player without exposing another run's rewards.
    const historyReplay = reactive({
      lang: toRef(state, 'lang'),
      replayIndex: toRef(state, 'replayIndex'),
      replaySpeed: toRef(state, 'replaySpeed'),
      currentBattle: computed(() => ({ ...state.currentBattle, roundResult: null }))
    });
    watch(() => arenaLayout.value && arenaRound.value && state.gameRun.status === 'completed', final => {
      if (final) history.replaceState({ ...history.state, finalReplay:state.gameRun.id }, '');
    });
    const arenaFighter = (id, options) => gs.buildReplayFighter(id, { ...options, arena: true });
    const arenaSpeech = computed(() => {
      const speech = replay.activeSpeech.value;
      const action = speech?.parts.find(part => part.kind === 'action');
      return arenaLayout.value && action ? { ...speech, parts: [action] } : speech;
    });
    const prepBook = ref(null);
    const useWorkshop = computed(() => state.screen === 'prep' && state.gameRun && presentation(state).immersive);
    const windowOpen = ref(false);
    const tutorialStep = computed(() => {
      // Unmount the popup (including its document Escape listener), not the
      // tutorial session. Never target a temporary Classic host during bootstrap.
      if (!state.bootstrapReady || windowOpen.value || arenaLayout.value || useRecap.value) return null;
      if (useWorkshop.value && (state.fusionRevealQueue?.length || backpackInteraction.state.contextMenuOpen)) return null;
      const step = tutorial.activeStep;
      if (useWorkshop.value && step?.id === 'buy_first_item') return { ...step, body: gs.t.value.workshopBuy };
      if (step?.id === 'home_start' && presentation(state).immersive) {
        if (state.gameRun?.mode === 'challenge') {
          return { ...step, title: gs.t.value.modeChallenge, body: gs.t.value.fieldResumeHint };
        }
        // The meadow already teaches movement and offers the selected fighter's Arena action.
        if (state.bootstrap.activeCharacterId || state.bootstrap.activeMushroomId) return null;
      }
      return step;
    });
    function requestPrepExit() {
      if (useWorkshop.value && !prepBook.value) return;
      gameRun.requestAbandonRun();
      if (useWorkshop.value && state.abandonConfirmOpen) prepBook.value.open('abandon');
    }

    function openGameSidebarPanel(panel, origin) {
      if (useWorkshop.value && prepBook.value) {
        closeGameSidebarPanel();
        if (panel === 'recipes') prepBook.value.resume(origin);
        else prepBook.value.open(panel, origin);
        return;
      }
      state.gameSidebarPanel = panel;
    }

    function closeGameSidebarPanel() {
      state.gameSidebarPanel = '';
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
      if (!state.bootstrap?.activeMushroomId) return 'onboarding';
      return state.gameRun?.status === 'active' ? 'prep' : 'home';
    }

    async function handleLogout() {
      sse.disconnect();
      await auth.logout();
    }

    async function openRoute(startParams, routeOptions = {}) {
      if (startParams.invalidRoute) {
        gs.goTo(state.sessionKey ? 'home' : 'auth', {}, { replaceHistory: true, skipTransition: true });
        return;
      }
      if ((startParams.screen === 'replay' && !startParams.replay) ||
          (startParams.screen === 'game-run' && (!startParams.gameRunId || state.gameRun?.status !== 'active' || startParams.gameRunId !== state.gameRun.id))) {
        gs.goTo(fallbackScreenForRoute(), {}, { replaceHistory: true, skipTransition: true });
        return;
      }
      const options = { routeOptions };
      if (startParams.screen === 'runComplete' && startParams.gameRunId && state.sessionKey) {
        if (presentation(state).immersive) await import('./home-field/field.css');
        await gameRun.loadRunComplete(startParams.gameRunId, options);
      } else if (startParams.screen === 'runSummary' && startParams.gameRunId && state.sessionKey) {
        await gameRun.loadRunSummary(startParams.gameRunId, options);
      } else if (['runComplete', 'runSummary'].includes(startParams.screen) && !startParams.gameRunId) {
        gs.goTo(fallbackScreenForRoute(), {}, routeOptions);
      } else if (startParams.replay && state.sessionKey) {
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
            state.bootstrap?.homeBase && presentation(state).immersive) void auth.refreshWallet();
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
        const route = arenaLayout.value ? { replaceHistory:true, skipTransition:true } : {};
        if (arenaLayout.value && state.gameRun.mode === 'challenge') {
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
          if (arenaLayout.value) state.fusionRevealQueue = state.gameRun.pendingFusions || [];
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
        if (!state.classicHome && state.bootstrap.settings?.tutorial?.replayPending &&
          fieldMode(state.bootstrap) === 'field') return;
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
          useWorkshop.value
            ? state.gameRun.loadoutItems?.some(row => row.id === entry.id && row.freshPurchase)
            : state.freshPurchases.includes(entry.artifactId)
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
    watch(() => state.mobileHomeActionsMode, (mode) => {
      localStorage.setItem('mobileHomeActionsMode', mode || 'auto');
    });
    watch(() => state.bootstrap?.settings?.reducedMotion, (reduced) => {
      document.documentElement.classList.toggle('reduced-motion', !!reduced);
      motionTracker.setAppPreference(!!reduced);
    }, { immediate: true });
    watch(() => state.screen, async (screen, oldScreen) => {
      if (screen !== 'prep') backpackInteraction.cancel();
      if (oldScreen === 'replay' && screen !== 'replay') replay.stopReplay();
      if (screen !== oldScreen) {
        await nextTick();
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
      if (!showGameSocialActions()) {
        state.gameSidebarPanel = '';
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
      if ((localStorage.getItem('sessionKey') || '') === state.sessionKey) return;
      // A different account must not inherit a private deep link or live scene.
      state.bootstrapReady = false;
      state.loading = state.showLoading = true;
      window.location.replace('/');
    }

    async function restoreSession() {
      if (!await auth.refreshBootstrap()) return;
      if (state.gameRun) gameRun.loadRunShopOffer();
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

    onMounted(async () => {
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
        state.challengeRequest = null;
        state.replayRequest = null;
        const target = parseStartParams();
        if (state.sessionKey && target.screen === 'auth') {
          gs.goTo(fallbackScreenForRoute(), {}, { replaceHistory: true });
          return;
        }
        // RoundRewards owns same-URL history. Never fetch the finished battle
        // again while its sheet is folding or advancing to the workshop.
        if (arenaLayout.value && arenaRound.value && target.replay === state.currentBattle?.id) return;
        if (useRecap.value && ['game-run','replay','prep'].includes(target.screen)) {
          handleRunComplete();
          return;
        }
        openRoute(target, { skipHistory: true, skipTransition: true });
      };
      window.addEventListener('popstate', onPopstate);
      cleanupPopstate = () => window.removeEventListener('popstate', onPopstate);
      await restoreSession();
    });
    onUnmounted(() => {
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
        if (!state.bootstrap.activeMushroomId) return saveCharacter(id);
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
      failedReplay, openArena, arenaLayout, arenaFighter, arenaSpeech, arenaRound, historyReplay,
      useRecap, prepBook, useWorkshop, requestPrepExit, fieldActions, state, ...gs, ...shop, ...gameRun, ...replay, ...social, backpackInteraction,
      buyRunShopItem: buyRunShopItemWithTutorial,
      autoPlaceFromContainer: autoPlaceFromContainerWithTutorial,
      shellScreenRegistry,
      entryTheme, firstPick,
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
      showGameSocialActions,
      gameSidebarMode, artifactFusionRecipes, buildFriendInviteLink, shareTelegramText,
      showGameBottomActions,
      openGameSidebarPanel,
      closeGameSidebarPanel,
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
        <section v-else-if="state.loading && state.showLoading" :class="{ entry: entryTheme }" class="route-loading-screen" data-testid="app-loading">
          <div class="route-loading-card panel">
            <span class="route-loading-spinner" aria-hidden="true"></span>
            <h2>{{ t.title }}</h2>
          </div>
        </section>
        <section v-else :class="{ entry: entryTheme }" class="route-loading-screen" data-testid="app-pending" aria-hidden="true"></section>
      </template>

      <template #unauthenticated>
        <home-field-preview-screen v-if="state.screen === 'home-field-preview'" />
        <auth-screen
          v-else
          :woodland="entryTheme" :class="{ entry: entryTheme }"
          :state="state" :t="t" :is-local-dev-auth-enabled="isLocalDevAuthEnabled"
          @login-telegram="loginViaTelegram"
          @login-browser="loginViaBrowserCode"
          @login-dev="loginViaDevSession"
          @cancel-telegram-code="cancelTelegramCodeLogin"
        />
      </template>

      <template #screen>
      <template v-if="showGameSocialActions()">
        <div v-if="state.screen !== 'prep'" class="home-action-rail game-social-action-rail" :class="{ 'home-action-rail--mobile': gameSidebarMode() === 'side' }">
          <button class="home-action-btn home-action-btn--notifications" :aria-label="t.notifications" @click="openGameSidebarPanel('notifications')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 17H9m10-2-1.2-1.2A2.7 2.7 0 0 1 17 11.9V9a5 5 0 0 0-10 0v2.9c0 .7-.3 1.4-.8 1.9L5 15h14Zm-5.3 3a2 2 0 0 1-3.4 0"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--friends" :aria-label="t.friends" @click="openGameSidebarPanel('friends')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 19c0-2.2-1.8-4-4-4s-4 1.8-4 4m12 0c0-1.6-1-3-2.4-3.6M4 19c0-1.6 1-3 2.4-3.6M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-1a2.4 2.4 0 1 0 0-4.8M6 11a2.4 2.4 0 1 1 0-4.8"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--recipes" :class="{ 'home-action-btn--fusion-candidate': hasFusionCandidates }" :aria-label="t.recipes" @click="openGameSidebarPanel('recipes')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13Z"/><path d="M8 7h8M8 11h6"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--settings" :aria-label="t.settings" @click="openGameSidebarPanel('settings')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm7.4-2.2a7.7 7.7 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.2 7.2 0 0 0-1.7-1l-.3-2.5h-4l-.3 2.5a7.2 7.2 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1c.5.4 1.1.8 1.7 1l.3 2.5h4l.3-2.5c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.5-2-1.5Z"/></svg>
          </button>
        </div>

        <PrepBook v-if="useWorkshop" ref="prepBook" :key="state.gameRun.id" :prep="true" :state="state" :t="t" :actions="fieldActions"
          @keydown.esc.stop :activity-groups="gameActivityGroups"
          @cover="!$event && cancelAbandonRun()" @vue:before-unmount="cancelAbandonRun">
          <template #abandon>
            <AbandonDetails :state="state" :t="t" :format-delta="formatDelta"
              @cancel="prepBook.back()" @confirm="confirmAbandonRun" />
            <p v-if="state.error" role="alert">{{ state.error }}</p>
          </template>
        </PrepBook>
        <home-social-sidebar v-if="!useWorkshop"
          :open="!!state.gameSidebarPanel"
          :panel="state.gameSidebarPanel"
          :state="state"
          :t="t"
          :activity-groups="gameActivityGroups"
          :mobile-action-mode="gameSidebarMode()"
          :get-artifact="getArtifact"
          :format-artifact-bonus="formatArtifactBonus"
          :has-fusion-candidates="hasFusionCandidates"
          :fusion-recipes="artifactFusionRecipes"
          :build-invite-link="buildFriendInviteLink"
          :share-invite-value="shareTelegramText"
          @close="closeGameSidebarPanel"
          @add-friend="addFriend($event)"
          @challenge-friend="challengeFriend($event)"
          @accept-challenge="acceptChallenge"
          @decline-challenge="declineChallenge"
          @set-mobile-action-mode="state.mobileHomeActionsMode = $event"
          @switch-panel="openGameSidebarPanel($event)"
        />

        <div v-if="state.screen !== 'prep' && gameSidebarMode() === 'menu' && state.menuOpen" class="home-menu-actions game-menu-actions">
          <button class="home-action-btn home-action-btn--notifications" :aria-label="t.notifications" @click="openGameSidebarPanel('notifications')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 17H9m10-2-1.2-1.2A2.7 2.7 0 0 1 17 11.9V9a5 5 0 0 0-10 0v2.9c0 .7-.3 1.4-.8 1.9L5 15h14Zm-5.3 3a2 2 0 0 1-3.4 0"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--friends" :aria-label="t.friends" @click="openGameSidebarPanel('friends')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 19c0-2.2-1.8-4-4-4s-4 1.8-4 4m12 0c0-1.6-1-3-2.4-3.6M4 19c0-1.6 1-3 2.4-3.6M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-1a2.4 2.4 0 1 0 0-4.8M6 11a2.4 2.4 0 1 1 0-4.8"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--recipes" :class="{ 'home-action-btn--fusion-candidate': hasFusionCandidates }" :aria-label="t.recipes" @click="openGameSidebarPanel('recipes')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13Z"/><path d="M8 7h8M8 11h6"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--settings" :aria-label="t.settings" @click="openGameSidebarPanel('settings')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm7.4-2.2a7.7 7.7 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.2 7.2 0 0 0-1.7-1l-.3-2.5h-4l-.3 2.5a7.2 7.2 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1c.5.4 1.1.8 1.7 1l.3 2.5h4l.3-2.5c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.5-2-1.5Z"/></svg>
          </button>
        </div>

        <nav
          v-if="!useWorkshop && (state.screen === 'prep' || gameSidebarMode() !== 'menu')"
          class="home-bottom-actions game-bottom-actions"
          :class="{ 'home-bottom-actions--visible': showGameBottomActions(), 'game-prep-navigation': state.screen === 'prep' }"
          :aria-hidden="state.screen !== 'prep' && !showGameBottomActions()"
        >
          <button class="home-action-btn home-action-btn--notifications" :aria-label="t.notifications" @click="openGameSidebarPanel('notifications')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 17H9m10-2-1.2-1.2A2.7 2.7 0 0 1 17 11.9V9a5 5 0 0 0-10 0v2.9c0 .7-.3 1.4-.8 1.9L5 15h14Zm-5.3 3a2 2 0 0 1-3.4 0"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--friends" :aria-label="t.friends" @click="openGameSidebarPanel('friends')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 19c0-2.2-1.8-4-4-4s-4 1.8-4 4m12 0c0-1.6-1-3-2.4-3.6M4 19c0-1.6 1-3 2.4-3.6M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-1a2.4 2.4 0 1 0 0-4.8M6 11a2.4 2.4 0 1 1 0-4.8"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--recipes" :class="{ 'home-action-btn--fusion-candidate': hasFusionCandidates }" :aria-label="t.recipes" data-testid="prep-book" @click="openGameSidebarPanel('recipes', $event.currentTarget)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13Z"/><path d="M8 7h8M8 11h6"/></svg>
          </button>
          <button class="home-action-btn home-action-btn--settings" :aria-label="t.settings" @click="openGameSidebarPanel('settings')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm7.4-2.2a7.7 7.7 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.2 7.2 0 0 0-1.7-1l-.3-2.5h-4l-.3 2.5a7.2 7.2 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1c.5.4 1.1.8 1.7 1l.3 2.5h4l.3-2.5c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.5-2-1.5Z"/></svg>
          </button>
        </nav>
      </template>

      <home-field-preview-screen v-if="state.screen === 'home-field-preview'" />
      <template v-else>
        <section v-if="state.screen === 'firstRunStarting' || state.startingFirstRun" :class="{ entry: entryTheme }" class="route-loading-screen" data-testid="first-run-starting" role="status">
          <div class="route-loading-card panel">
            <span class="route-loading-spinner" aria-hidden="true"></span>
            <h2>{{ t.startingRun }}</h2>
          </div>
        </section>

        <section v-else-if="firstPick && !state.bootstrap.mushrooms?.length"
          class="entry entry-empty panel" role="status">
          <h2>{{ t.fieldLoadFailed }}</h2>
          <button class="primary" @click="refreshBootstrap()">{{ t.entryRetry }}</button>
        </section>

        <onboarding-screen :class="{ entry: firstPick }" :woodland="firstPick"
          v-else-if="state.screen === 'onboarding'"
          :state="state"
          :t="t"
          :portrait-position="portraitPosition"
          @go="goTo($event)"
        />

        <home-screen v-else-if="state.screen === 'home'"
          :field-actions="fieldActions" :activity-groups="gameActivityGroups"
          :start-field-run="startNewGameRun" :resume-field-run="resumeGameRun"
          :state="state" :t="t" :active-mushroom="activeMushroom" :builder-totals="builderTotals"
          :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact" :get-mushroom="getMushroom"
          :describe-replay="describeReplay" :describe-run="describeRun" :format-delta="formatDelta"
          :format-artifact-bonus="formatArtifactBonus"
          :portrait-position="portraitPosition" :portrait-position-for="portraitPositionFor"
          @resume-run="resumeGameRun" @start-run="startNewGameRun($event)" @abandon-run="requestAbandonRun"
          @load-replay="loadReplay($event)" @load-run-summary="loadRunSummary($event)" @go="goTo($event)"
          @add-friend="addFriend($event)" @challenge-friend="challengeFriend($event)"
          @accept-challenge="acceptChallenge" @decline-challenge="declineChallenge"
          @select-mushroom="saveCharacter($event)"
          @switch-portrait="switchPortrait($event)" @purchase-portrait="purchasePortrait($event)" @switch-preset="switchPreset($event)"
          @roll-asset-pack="rollAssetPack($event)" @burn-asset-pack="burnAssetPack($event)"
          @load-wallet-bundles="loadWalletBundles($event)" @purchase-wallet="purchaseWalletCoins($event)"
        />

        <first-pick v-else-if="state.screen === 'characters' && firstPick"
          :state="state" :t="t" :actions="fieldActions" @back="goTo('onboarding', {}, { replaceHistory: true })" />

        <characters-screen v-else-if="state.screen === 'characters'"
          :state="state" :t="t" :portrait-position="portraitPosition"
          @save-character="saveCharacter($event)"
        />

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

        <prep-screen v-else-if="state.screen === 'prep' && state.gameRun"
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
          @signal-ready="signalReady" @abandon="requestPrepExit"
          :tutorial-step="useWorkshop ? tutorialStep : null"
          @dismiss-step="tutorial.dismissCurrent()" @skip-tutorial="tutorial.skipAll()"
          :workshop="useWorkshop" :window-ready="!!prepBook" :has-fusion-candidates="hasFusionCandidates"
          @panel="openGameSidebarPanel"
          @deactivate-bag="deactivateBag($event)"
          @rotate-bag="rotateBag($event)"
          @bag-chip-drag-start="onBagChipDragStart($event.bagId, $event.event)"
          @fusion-reveal-complete="completeFusionReveal"
        />

        <component v-else-if="state.screen === 'runComplete' && state.gameRunResult"
          :is="useRecap ? 'FramedResults' : 'RunCompleteScreen'"
          :state="state" :t="t" :immersive="useRecap" :key="state.gameRunResult.id" @go-home="handleRunComplete" @play-again="handleRunRetry"
        />

        <section v-else-if="useRecap" class="recap recap-loading" data-testid="run-complete-loading">
          <template v-if="state.failedRecap">
            <p role="alert">{{ t.journalError }}</p>
            <button class="run-complete-action primary" @click="loadRunComplete(state.failedRecap)">{{ t.journalRetry }}</button>
            <button class="run-complete-action secondary run-complete-action--secondary" @click="handleRunComplete">{{ t.home }}</button>
          </template>
          <p v-else role="status">{{ t.loading }}</p>
        </section>
        <section v-else-if="state.screen === 'runComplete'" class="route-loading-screen" data-testid="run-complete-loading">
          <div class="route-loading-card panel">
            <span class="route-loading-spinner" aria-hidden="true"></span>
            <h2>{{ t.runComplete }}</h2>
          </div>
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
          :state="arenaLayout || arenaRound ? state : historyReplay" :t="t" :format-delta="formatDelta"
          :layout="arenaLayout" :round="arenaRound" :key="state.currentBattle.id"
          :active-event="activeEvent" :active-speech="arenaSpeech" :battle-status-text="battleStatusText"
          :replay-finished="replayFinished" :active-replay-state="activeReplayState" :visible-replay-events="visibleReplayEvents"
          :long-battle-speed-boost="longBattleSpeedBoost"
          :build-replay-fighter="arenaLayout ? arenaFighter : buildReplayFighter" :get-mushroom="getMushroom" :loadout-stats-text="loadoutStatsText"
          :render-artifact-figure="renderArtifactFigure" :get-artifact="getArtifact"
          @go-results="onReplayFinish"
          @set-speed="setReplaySpeed($event)"
        />

        <section v-else-if="state.screen === 'replay'" :class="arenaLayout ? 'arena replay-layout' : 'route-loading-screen'">
          <div :class="!arenaLayout && 'route-loading-card panel'">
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
      <div
        v-if="state.abandonConfirmOpen && !useWorkshop && !state.bootstrapFailed"
        class="confirm-backdrop"
        role="presentation"
        @click.self="cancelAbandonRun"
      >
        <section class="confirm-dialog panel" role="dialog" aria-modal="true" :aria-label="t.abandonConfirmTitle">
          <h2>{{ t.abandonConfirmTitle }}</h2>
          <AbandonDetails :state="state" :t="t" :format-delta="formatDelta"
            @cancel="cancelAbandonRun" @confirm="confirmAbandonRun" />
        </section>
      </div>
      </template>
    </game-shell>
  `
};

const mount = () => createApp(App).mount('#app');
if (fieldBuild && presentation({}).entry) {
  import('./home-field/field.css').then(mount, mount);
} else mount();
