import { createMushroomGameApiClient } from '../api.js';
import { baseCopy } from './base/copy.js';
import { GateSign } from './ClearingSigns.js';
import { WakeMushroom } from './WakeMushroom.js';
import { rootsVisit } from './roots-visit.js';
import { ArenaRoad } from './ArenaRoad.js';
import { FieldWindow, illustrations } from './FieldWindow.js';
import { resolveWalletBalance } from '@microwavedev/backpack-game-core/client-view-model';
import { arenaIntent, arenaState } from './ui/arena.js';
import { fallback, fieldMode, fieldSheet } from './eligibility.js';

// A browser can cache a failed module fetch for the lifetime of the page.
// Only a failed import needs a new URL. Reuse a successful load across heroes.
let fieldModule;
let failedImports = 0;
function loadField() {
  if (fieldModule) return fieldModule;
  const entry = failedImports && document.head.querySelector('meta[name="home-field-entry"]')?.content;
  const loading = entry && /^assets\/mountField-[\w-]+\.js$/.test(entry)
    ? import(/* @vite-ignore */ new URL('/' + entry + '?retry=' + failedImports, location.origin).href)
    : import('./mountField.js');
  fieldModule = loading.catch(error => {
    failedImports++;
    fieldModule = null;
    throw error;
  });
  return fieldModule;
}

export const HomeField = {
  name: 'HomeField',
  mixins: [rootsVisit],
  components: { ArenaRoad, FieldWindow, WakeMushroom, GateSign },
  notificationIcon: illustrations.notifications,
  props: ['getMushroom', 'portraitPosition', 't', 'state', 'performArena', 'actions', 'activityGroups', 'getArtifact', 'resolveWalletSurface'],
  emits: ['hold', 'base', 'remount'],
  provide() {
    return { updateBell: this.updateBell, estateShop: () => this.canEdit && this.shop?.offer && this.shop };
  },
  data() {
    const player = this.state.bootstrap.player?.id;
    const key = player && 'mushroom-field-walked:' + player;
    let learned = false;
    try { learned = !!key && localStorage.getItem(key) === '1'; } catch { /* Storage may be disabled. */ }
    return {
      road: false, picking: false, returning: false, incoming: 0, shop: null, fitting: false, firstLantern: false, skipping: false, skipResult: '',
      houseCue: null, bookIcon: illustrations.profile, expanded: false, editor: null, editing: false, bounds: {}, learned, progressKey: key, cue: null, touch: matchMedia('(pointer: coarse)').matches,
      staticReason: '', checked: false, portraitFailed: false, field: null, ready: false, targets: [], drawer: '', pending: false, failed: false };
  },
  computed: {
    checkAvailability() { return this.staticReason === 'static' || this.staticReason === 'forced'; },
    offerLantern() {
      return this.rootsGuidance && !this.awake && this.lanternAvailable;
    },
    lanternAvailable() {
      return this.ready && this.canEdit && this.learned && !this.arena.run &&
        !this.state.bootstrap.homeBase.introduced && !this.editing && !this.drawer && !this.busy;
    },
    skipLabel() {
      if (this.skipping) return this.copy.saving;
      if (this.skipResult === 'check') return this.copy.checkSkip;
      return this.skipResult ? this.copy.retrySkip : this.copy.skip;
    },
    unlocked() { return this.editor?.unlocked(this.state.bootstrap); },
    wantsEstate() {
      return this.unlocked || (import.meta.env.MODE === 'home-field-test' && window.fieldEstate === true);
    },
    canEdit() { return !this.road && this.expanded && this.unlocked; },
    needsMap() { return this.editor && this.wantsEstate !== this.expanded; },
    remountReady() {
      // Disposing the current Phaser scene cancels an in-flight Arena departure.
      // Keep the dialog stack too, and recheck access when the field is idle.
      return !this.road && this.needsMap && !this.busy && !this.drawer && this.state.screen === 'home';
    },
    copy() { return this.shop?.copy || baseCopy[this.state.lang] || baseCopy.ru; },
    arena() { return arenaState(this.state.bootstrap); },
    heroId() { return this.state.bootstrap.activeCharacterId; },
    hero() { return this.arena.hero; },
    stats() { return this.state.bootstrap.progression[this.heroId] || {}; },
    spores() { return resolveWalletBalance(this.state.bootstrap); },
    busy() { return this.returning || this.pending || this.state.startingRun; },
    journey() { return this.t.homeJourneyExit + ' · ' + this.t.fieldSoon; },
    action() {
      if (this.pending || this.state.startingRun) return this.t.homeArenaStarting;
      return this.hero && !this.road ? this.t.fieldToArena : this.t[this.arena.label];
    }
  },
  watch: {
    road: {
      flush: 'post',
      handler(road, previous, onCleanup) {
        if (document.documentElement.classList.contains('reduced-motion') ||
            matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        // Only the scenery fades. The dock, history and focus switch immediately.
        const fade = this.$refs.viewport.animate?.(
          [{ opacity: .35 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }
        );
        onCleanup(() => fade?.cancel());
      }
    },
    drawer: 'scheduleBell',
    editing: 'scheduleBell',
    offerLantern(show) { this.field?.guide(!!show); },
    remountReady(ready) {
      if (ready) this.$emit('remount', this.restoreOpener);
    },
    'state.bootstrap.homeBase'(base) {
      if (this.ready && this.canEdit) this.field.apply(base.placements);
    },
    heroId() { this.failed = this.portraitFailed = false; }
  },
  methods: {
    async drawField() {
      if (this.controller && !this.staticReason) return;
      const previous = this.staticReason;
      this.checked = !!previous;
      this.staticReason = '';
      this.wakePoint = null;
      const host = this.$refs.stage;
      const controller = this.controller = new AbortController();
      const { signal } = controller;
      const deadline = performance.now() + 5000;
      const fail = reason => {
        if (signal.aborted) return;
        controller.abort();
        if (!this.ready && performance.now() >= deadline) reason = 'timeout';
        if (reason !== 'static') fallback(reason);
        if (this.editing) {
          this.editing = this.fitting = false;
          this.actions.setWindowOpen(false);
        }
        clearTimeout(this.timer);
        if (this.ready) this.stopRoots();
        this.wakePoint = null;
        this.staticReason = reason;
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.field?.dispose();
        this.field = null;
        host.replaceChildren();
        this.ready = this.expanded = false;
        this.editor = this.shop = this.cue = this.houseCue = null;
        this.targets = [];
        if (previous) this.$nextTick(() => {
          if (!this.drawer && document.activeElement === document.body) this.$refs.retry?.focus();
        });
      };
      this.timer = setTimeout(() => fail('timeout'), 5000);
      const expired = () => {
        if (performance.now() >= deadline) fail('timeout');
        return signal.aborted;
      };
      let reason = 'atlas';
      try {
        const bootstrap = this.state.bootstrap;
        let config = this.rendererConfig ?? bootstrap.homeField;
        if (previous) {
          // Refresh only the renderer configuration. Never reapply a run snapshot.
          const fresh = await createMushroomGameApiClient(this.state.sessionKey).getRoute('bootstrap', {}, { signal });
          if (expired()) return;
          config = this.rendererConfig = fresh.homeField;
        }
        const mode = fieldMode({ ...bootstrap, homeField: config });
        if (mode !== 'field') return fail(mode);
        reason = 'webgl';
        // Phaser itself probes 2D contexts during module evaluation.
        if (!document.createElement('canvas').getContext('2d')) return fail(reason);
        reason = 'atlas';
        const scene = await loadField();
        if (expired()) return;
        this.editor = scene;
        const expanded = this.expanded = this.wantsEstate;
        const assets = await scene.prepareField(config, this.heroId, fieldSheet(this.state.bootstrap), signal, expanded);
        if (expired()) return;
        if (import.meta.env.MODE === 'home-field-test' && assets.art && window.estateShop) {
          const { createShop } = await import('./base/shop.js');
          if (expired()) return;
          this.shop = createShop(this);
        }
        reason = 'webgl';
        const vm = this;
        this.field = scene.mountField(host, function ready() {
          if (expired()) return;
          clearTimeout(vm.timer);
          this.on('field-entry', vm.entry);
          this.on('field-house', vm.visitHouse);
          this.on('field-walked', vm.walked);
          vm.unsubscribe = () => {
            this.off('field-entry', vm.entry);
            this.off('field-house', vm.visitHouse);
            this.off('field-walked', vm.walked);
          };
          if (vm.canEdit) vm.field.apply(vm.state.bootstrap.homeBase.placements);
          host.querySelector('canvas')?.addEventListener('webglcontextlost', () => fail('webgl'), { once: true, signal });
          vm.ready = true;
          // Retry is a renderer choice, not a lesson in walking.
          if (previous && vm.shortClearing && !vm.awake && !vm.wakeKnown && !vm.learned) {
            vm.wakeDismissed = false;
          }
          vm.placeMushroom();
          if (vm.roots && !vm.wakePoint && !vm.road && !vm.drawer && !document.hidden) return fail('schema');
          if (vm.drawer || vm.road) vm.field.cover(true);
        }, (targets, cue, houseCue) => {
          if (signal.aborted) return;
          this.houseCue = houseCue;
          this.targets = targets;
          // Moving-camera frames only publish hit targets. Keep the last
          // spawn hint until the player actually walks or the layout changes.
          if (cue || !this.roots) this.cue = cue;
          this.placeMushroom();
        }, () => this.heroId, assets, fail, bounds => { this.bounds = bounds; });
      } catch (error) {
        fail(error?.reason === 'schema' ? 'schema' : reason);
      }
    },
    updateBell(inbox) {
      this.incoming = inbox.invitations.filter(item => item.incoming).length;
    },
    scheduleBell() {
      this.readBell(true);
    },
    async readBell(defer = false) {
      // The visible inbox owns its own refresh. Never poll both surfaces.
      clearTimeout(this.bellTimer);
      this.bellRequest = null;
      if (document.hidden || this.drawer || this.editing || !this.state.sessionKey) return;
      if (defer === true) {
        this.bellTimer = setTimeout(this.readBell, 8000);
        return;
      }
      const request = this.bellRequest = createMushroomGameApiClient(this.state.sessionKey).getRoute('friendChallenges');
      try {
        const inbox = await request;
        if (this.bellRequest === request) this.updateBell(inbox);
      } catch { /* The full inbox offers retry. Keep the last known count. */ }
      if (this.bellRequest === request) this.scheduleBell();
    },
    async skipLantern() {
      if (!this.offerLantern || this.skipping) return;
      const base = this.state.bootstrap.homeBase;
      const sent = this.editor.change(base, base.placements, true);
      this.skipping = true;
      const { result, state } = await this.editor.saveBase(this.state.sessionKey, sent, this.skipResult === 'check');
      if (this.controller.signal.aborted) return;
      this.skipping = false;
      // A newer bootstrap (including a revoked pilot) always wins.
      if (base !== this.state.bootstrap.homeBase) return;
      this.skipResult = result;
      if (result === 'saved' || result === 'conflict') this.$emit('base', state);
      if (result === 'closed') this.$emit('base', null);
      if (this.$refs.skip === document.activeElement && state?.introduced) {
        this.$nextTick(() => this.$refs.build?.focus({ preventScroll: true }));
      }
    },
    edit(first = false) {
      if (this.busy || this.drawer || !this.ready || !this.canEdit || this.skipping) return;
      this.firstLantern = first;
      this.skipResult = '';
      this.editing = true;
      this.actions.setWindowOpen(true);
    },
    finish(closed) {
      this.field.edit(false);
      this.actions.setWindowOpen(false);
      this.editing = false;
      this.fitting = false;
      if (closed) this.$emit('base', null);
      else this.$nextTick(() => this.$refs.build?.focus({ preventScroll: true }));
    },
    walked(manual) {
      if (this.shortClearing && !manual) return;
      if (this.roots && !(this.shortClearing && this.approaching)) this.wakeDismissed = true;
      if (!this.hero || this.learned) return;
      this.learned = true;
      try { if (this.progressKey) localStorage.setItem(this.progressKey, '1'); } catch { /* Keep this visit usable. */ }
    },
    cover(name) {
      this.restoreOpener = !name && this.needsMap ? this.drawer : '';
      this.drawer = name;
      if (!name && this.picking) {
        this.picking = false;
        if (this.hero) return this.showRoad();
        this.$emit('hold', false);
      }
      if (this.ready) this.field.cover(!!name || this.road);
      if (!name && !this.fitting && !document.documentElement.classList.contains('reduced-motion') &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.$el.querySelector('.field-window')?.animate([{ opacity: .8 }, { opacity: 1 }], 120);
      }
      if (!name && this.fitting) {
        this.$nextTick(() => this.edit());
      }
    },
    visitHouse() {
      if (this.canEdit && !this.editing) this.openDrawer('profile');
    },
    openDrawer(name, origin = this.$refs[name]) {
      if (!this.busy && !this.drawer) this.$refs.windows.open(name, origin);
    },
    keyboard(event) {
      if (this.rootsVisible) this.rootsInput(event);
      if (this.editing) {
        if (event.key === 'Escape') {
          event.preventDefault();
          if (!event.repeat) this.$refs.editor?.back();
        }
        return;
      }
      if ((this.drawer || this.road) && event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) this.$refs.windows.back();
      } else if (!this.drawer && (this.busy || event.target.closest?.('.field-hud')) && /^(Arrow|Key[WASD]$)/.test(event.code)) {
        event.stopImmediatePropagation();
      }
    },
    entry({ heroId, gate }) {
      if (!this.drawer && heroId === this.heroId) this.activate(gate);
    },
    showRoad() {
      this.$emit('hold', true);
      this.road = true;
      if (this.ready) this.field.cover(true);
      this.source = location.href;
      this.marker = performance.timeOrigin + performance.now();
      try {
        history.pushState({ ...history.state, arenaRoad: this.marker }, '', this.source);
      } catch { this.marker = null; }
      this.$nextTick(() => this.$refs.action?.focus({ preventScroll: true }));
    },
    meadow() {
      if (!this.road || this.drawer || this.busy) return;
      if (this.marker && history.state?.arenaRoad === this.marker) {
        this.returning = true;
        history.back();
      } else this.leaveRoad();
    },
    popRoad(event) {
      if (!this.road || this.drawer || location.href !== this.source) return;
      event.stopImmediatePropagation();
      this.leaveRoad();
    },
    leaveRoad() {
      this.road = this.returning = this.failed = false;
      this.field?.cover(false);
      this.$emit('hold', false);
      this.$nextTick(() => {
        const gate = this.fromGate && this.$el.querySelector('[data-gate="arena"]');
        (gate || this.$refs.action)?.focus({ preventScroll: true });
      });
    },
    activate(gate, origin = this.$el.querySelector('[data-gate="' + gate + '"]')) {
      if (this.road || this.busy || this.drawer || this.editing) return;
      this.field?.interrupt();
      if (gate === 'journey') {
        this.field?.journey();
        return this.openDrawer('journey', origin);
      }
      if (gate !== 'arena') return;
      this.fromGate = origin?.dataset.gate === 'arena';
      if (this.hero) return this.showRoad();
      this.picking = true;
      this.$emit('hold', true);
      this.openDrawer('squad', origin);
    },
    async confirmArena() {
      if (!this.road || this.busy || this.drawer || !this.hero) return;
      const heroId = this.heroId;
      // Take the lock before invoking an injected action, including synchronous mocks.
      this.pending = true;
      this.failed = false;
      try {
        const perform = (import.meta.env.MODE === 'home-field-test' && window.fieldMock) || this.performArena;
        const depart = async () => {
          const road = this.$refs.road;
          if (!road) return false;
          await road.depart();
          return this.road && this.$refs.road === road && this.heroId === heroId;
        };
        await perform(arenaIntent(this.arena), depart);
      } catch (error) {
        if (this.road && this.heroId === heroId) this.failed = error?.unconfirmedStart ? 'fieldCheckRun' : 'fieldRetry';
      } finally {
        // Keep both input paths locked through the current frame.
        await new Promise(resolve => requestAnimationFrame(resolve));
        this.pending = false;
        if (this.failed) this.$nextTick(() => this.$refs.action?.focus({ preventScroll: true }));
      }
    }
  },
  async mounted() {
    window.addEventListener('popstate', this.popRoad, true);
    window.addEventListener('keydown', this.keyboard, true);
    this.readBell();
    document.addEventListener('visibilitychange', this.readBell);
    this.drawField();
  },
  beforeUnmount() {
    if (this.editing) this.actions.setWindowOpen(false);
    this.controller?.abort();
    document.removeEventListener('visibilitychange', this.readBell);
    clearTimeout(this.bellTimer);
    this.bellRequest = null;
    clearTimeout(this.timer);
    window.removeEventListener('popstate', this.popRoad, true);
    window.removeEventListener('keydown', this.keyboard, true);
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.field?.dispose();
    // A detached Vue subtree can outlive the screen. Release the closures
    // that capture the renderer as soon as it has been disposed.
    this.field = null;
  },
  template: `
    <section :class="{ 'squad-open': drawer === 'squad' || drawer === 'wallet' }" data-testid="home-field" class="field-shell" @pointerdown.capture="rootsInput" @keydown.capture="!rootsVisible && field?.interrupt()">
      <div ref="viewport" class="field-window" :inert="editing || road" tabindex="-1" @pointerdown.capture="busy && $event.stopImmediatePropagation()" :class="{ 'field-empty': !hero }">
        <div ref="stage" :style="{ visibility: road ? 'hidden' : null }" :data-testid="staticReason ? 'field-static' : 'home-field-stage'" :aria-busy="!ready && !staticReason" style="height:100%"></div>
        <div ref="plane" :class="roots && !road ? 'roots-plane' : 'field-contents'">
          <canvas v-if="rootsStill" ref="still" aria-hidden="true" class="roots-still" v-show="!road"></canvas>
          <template v-if="rootsVisible">
            <div class="roots-glint" ref="glint" aria-hidden="true"></div>
            <div v-if="awake" class="roots-light" aria-hidden="true"></div>
            <div v-if="wakePoint && (ready || rootsStill)" class="roots-action" @pointerdown.stop>
              <WakeMushroom :style="{ '--world-scale': wakePoint.scale }" :x="wakePoint.x" :y="wakePoint.y" :lang="state.lang" :awake="awake"
                :below="!!wakePoint.below" :pending="approaching" :hint="wakeHint" :clearing="shortClearing" :sleep="wakeSleep" :reduced="rootsReduced" @wake="wake" />
            </div>
          </template>
          <img v-if="houseCue && !editing && !drawer && canEdit" class="house-journal" alt="" :src="bookIcon"
            :style="{ left: houseCue.x + 'px', top: houseCue.y + 'px' }">
          <span v-if="grassCue && rootsGuidance && shortClearing && !learned" class="field-ring field-grass" data-testid="field-ring"
            :style="{ left: grassCue.x + 'px', top: grassCue.y + 'px' }">
            <span class="field-sr" role="status">{{ touch ? t.fieldTap : t.fieldClick }}</span>
          </span>
          <template v-if="rootsGuidance && !(shortClearing && (awake || wakeKnown)) && !road && !editing && ready && hero && cue && !learned && !busy && !drawer">
            <span class="field-ring" aria-hidden="true" data-testid="field-ring"
              :style="{ left: cue.x + 'px', top: cue.y + 'px' }"></span>
            <span class="field-hint" role="status" data-testid="field-hint" :class="{ 'field-hint-side': cue.side }"
              :style="{ left: cue.labelX + 'px', top: cue.labelY + 'px' }">{{ touch ? t.fieldTap : t.fieldClick }}</span>
          </template>
          <button type="button" v-for="gate in road || editing ? [] : targets" :key="gate.id" class="field-gate" :data-gate="gate.id"
            :class="'field-gate--' + gate.id" :data-testid="'gate-' + gate.id"
            :aria-label="gate.id === 'arena' ? action : journey"
            :aria-disabled="busy"
            @keydown.enter="$event.repeat && $event.preventDefault()" @click="!$event.detail && activate(gate.id)"
            :style="{ left: gate.x + 'px', top: gate.y + 'px', width: gate.width + 'px', height: gate.height + 'px' }">
            <GateSign v-if="gate.sign" :gate="gate" :t="t" />
            <span v-else-if="gate.board" :class="gate.board" :style="{ '--gate-center': (gate.x + gate.width / 2) + 'px' }">
              {{ gate.id === 'journey' ? t.homeJourneyExit : t.fieldArena }}
              <small v-if="gate.id === 'journey'">{{ t.fieldSoon }}</small>
            </span>
            <span v-else :style="{ '--gate-center': (gate.x + gate.width / 2) + 'px' }">{{ gate.id === 'journey' ? journey : t.fieldArena }}</span>
          </button>
          <span v-if="!road && !ready && !staticReason" role="status" style="position:absolute;inset:40% 0;text-align:center;color:white">{{ t.homeFieldLoading }}</span>
        </div>
        <ArenaRoad ref="road" v-if="road" :bootstrap="state.bootstrap" />
      </div>
      <div class="field-hud" :inert="editing" :style="{ opacity: editing ? 0 : null }">
        <div v-if="offerLantern" class="base-invite" data-testid="base-invite" role="group" :aria-label="copy.first">
          <button data-testid="base-first" :disabled="skipping" @click="edit(true)">{{ copy.first }}</button>
          <button ref="skip" data-testid="base-skip" :aria-disabled="skipping" @click="skipLantern">
            <span aria-live="polite">{{ skipLabel }}</span>
          </button>
        </div>
        <div class="field-utilities" :data-position="road ? 'menu' : state.mobileHomeActionsMode">
          <button v-if="road" type="button" class="field-menu" data-testid="arena-road-back"
            style="margin-right:auto" :aria-label="t.fieldMeadow" :disabled="busy" @click="meadow">
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26">
              <path d="M22 13H4m8-8-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
          <button ref="notifications" class="field-menu field-bell" data-testid="field-notifications"
            aria-controls="field-panel" aria-haspopup="dialog" :aria-label="incoming ? t.notifications + ' · ' + t.pendingChallenge : t.notifications"
            :aria-expanded="drawer === 'notifications'" :disabled="busy" @click="openDrawer('notifications')">
            <img :src="$options.notificationIcon" alt="" width="32" height="32">
            <span class="bell-count" v-if="incoming">{{ incoming }}</span>
          </button>
          <button ref="menu" class="field-menu" aria-controls="field-panel" data-testid="field-menu" aria-haspopup="dialog"
            :aria-label="t.fieldMenu" :aria-expanded="drawer === 'menu'" :disabled="busy"
            @click="openDrawer('menu')">
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26">
              <path d="M4 6h18M4 13h18M4 20h18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
        <div ref="play" class="field-play" data-testid="field-play">
          <div v-if="rootsStill" v-show="!road" ref="space" class="roots-space" aria-hidden="true" :data-initial="hero?.name[state.lang]?.[0]">
            <img v-if="!portraitFailed" class="roots-hero" :key="heroId" :src="pose(heroId)" @load="$event.target.dataset.ready = '1'" alt="" @error="portraitFailed = true">
            <img v-else-if="hero.imagePath" class="static-fighter" @load="$event.target.dataset.ready = '1'" :src="stats.activePortraitUrl || hero.imagePath"
              :style="{ objectPosition: actions.portraitPositionFor(hero.id, stats.activePortrait) }" alt="">
          </div>
          <template v-if="staticReason && !road">
            <img v-if="!roots && hero?.imagePath && !portraitFailed" class="static-fighter" alt=""
              :src="stats.activePortraitUrl || hero.imagePath"
              :style="{ objectPosition: actions.portraitPositionFor(hero.id, stats.activePortrait) }"
              @error="portraitFailed = true">
            <div class="field-recovery">
              <span v-if="checked" role="status">{{ t.fieldStill }}</span>
              <button ref="retry" type="button" data-testid="field-retry" :disabled="busy" @click="drawField">{{ roots ? t.fieldRetryMotion : checkAvailability ? t.fieldCheckAnimation : t.homeFieldOpen }}</button>
              <button type="button" data-testid="gate-journey" :disabled="busy" @click="activate('journey', $event.currentTarget)">{{ journey }}</button>
            </div>
          </template>
        </div>
        <div class="field-dock">
          <div class="field-info">
            <button ref="squad" data-testid="field-squad" class="field-hero" aria-controls="field-panel" aria-haspopup="dialog"
              :aria-expanded="drawer === 'squad'" :disabled="busy" @click="openDrawer('squad')">
              <span v-if="hero?.imagePath" class="field-face" aria-hidden="true" :data-initial="hero.name[state.lang]?.[0]">
                <img :key="stats.activePortraitUrl || hero.imagePath" @load="$event.target.dataset.ready = '1'"
                  :src="stats.activePortraitUrl || hero.imagePath" alt=""
                  :class="{ 'field-skin': stats.activePortrait && stats.activePortrait !== 'default' }"
                  :style="{ objectPosition: actions.portraitPositionFor(hero.id, stats.activePortrait) }">
              </span>
              <span><strong>{{ hero?.name[state.lang] || t.homeArenaPickMushroom }}</strong>
                <small v-if="roots && arena.run && !road" data-testid="field-round">{{ t.fieldSavedRound.replace('{round}', arena.run.currentRound || 1) }}</small>
                <small v-else-if="hero">{{ t.level }} {{ stats.level || 1 }}</small>
                <span class="field-sr">{{ t.fieldSquad }}</span>
              </span>
            </button>
            <button ref="wallet" class="field-values" data-testid="field-wallet"
              :class="{ 'field-long-values': stats.progressionCurrency >= 100000 || spores >= 100000 }" aria-controls="field-panel"
              aria-haspopup="dialog" :aria-expanded="drawer === 'wallet'" :disabled="busy" @click="openDrawer('wallet')">
              <span class="field-sr">{{ t.fieldWallet }}</span>
              <div><img src="/achievements/season_silver_thread.png" alt=""><span class="field-sr">{{ t.progressionCurrency }}</span><b>{{ stats.progressionCurrency || 0 }}</b></div>
              <div><img src="/achievements/last_spore.png" alt=""><span class="field-sr">{{ t.profileCurrency }}</span><b>{{ spores }}</b></div>
            </button>
          </div>
          <div class="field-actions" :class="{ 'with-base': canEdit }">
            <div data-tutorial-host="home"></div>
            <button ref="action" class="field-main" @keydown.enter="$event.repeat && $event.preventDefault()" data-testid="field-action" :disabled="busy"
              @click="road ? ((failed || $event.detail < 2) && confirmArena()) : activate('arena', $event.currentTarget)">
              <span id="field-command">{{ failed ? t[failed] : action }}</span>
            </button>
            <button v-if="canEdit" ref="build" class="base-open" data-testid="base-open" :disabled="!ready || busy || skipping" @click="edit()">{{ copy.open }}</button>
          </div>
        </div>
      </div>
      <component v-if="editing" :is="editor.BaseEditor" :first-lantern="firstLantern" ref="editor" :shop="shop" :fitting="fitting" :base="state.bootstrap.homeBase" :copy="copy" :field="field"
        :session-key="state.sessionKey" :bounds="bounds" @sync="$emit('base', $event)" @close="finish" />
      <FieldWindow ref="windows" :road="road" @meadow="meadow" :actions="actions" :activity-groups="activityGroups" :spores="spores"
        :get-artifact="getArtifact" :resolve-wallet-surface="resolveWalletSurface" :state="state" :t="t" :get-mushroom="getMushroom"
        :portrait-position="portraitPosition" :stats="stats"
        :status="hero ? (arena.run ? t.round + ' ' + (arena.run.currentRound || 1) : t.fieldNew) : t.homeArenaPickMushroom"
        @cover="cover" @rustle="field?.journey()" />
    </section>
  `
};
