import { resolveWalletBalance } from '@microwavedev/backpack-game-core/client-view-model';
import { arenaIntent, arenaState } from './ui/arena.js';
import { fallback, fieldBuild } from './eligibility.js';

export const HomeField = !fieldBuild ? null : {
  name: 'HomeField',
  props: ['t', 'state', 'performArena'],
  emits: ['classic', 'picker'],
  data() {
    const player = this.state.bootstrap.player?.id;
    const key = player && 'mushroom-field-walked:' + player;
    let learned = false;
    try { learned = !!key && localStorage.getItem(key) === '1'; } catch { /* Storage may be disabled. */ }
    return {
      learned, progressKey: key, cue: null, touch: matchMedia('(pointer: coarse)').matches,
      field: null, ready: false, targets: [], drawer: '', modal: '', pending: false, failed: false };
  },
  computed: {
    arena() { return arenaState(this.state.bootstrap); },
    heroId() { return this.state.bootstrap.activeCharacterId; },
    hero() { return this.arena.hero; },
    stats() { return this.state.bootstrap.progression[this.heroId] || {}; },
    spores() { return resolveWalletBalance(this.state.bootstrap); },
    busy() { return this.pending || this.state.startingRun; },
    journey() { return this.t.homeJourneyExit + ' · ' + this.t.fieldSoon; },
    action() { return this.t[this.busy ? 'homeArenaStarting' : this.arena.label]; }
  },
  watch: {
    heroId() { this.failed = false; },
    drawer: 'syncBack',
    modal: 'syncBack'
  },
  methods: {
    walked() {
      if (!this.hero || this.learned) return;
      this.learned = true;
      try { if (this.progressKey) localStorage.setItem(this.progressKey, '1'); } catch { /* Keep this visit usable. */ }
    },
    syncBack() {
      if (this.drawer || this.modal) this.backButton?.show();
      else this.backButton?.hide();
    },
    openDrawer(name) {
      if (this.busy || this.modal || this.drawer) return;
      this.drawer = name;
      this.$nextTick(() => { if (this.drawer) this.$refs.panel?.showModal(); });
    },
    back() {
      if (this.modal) {
        this.$refs.dialog.close();
        this.modal = '';
      } else if (this.drawer) {
        this.$refs.panel.close();
        this.$refs[this.drawer].focus();
        this.drawer = '';
      }
    },
    keyboard(event) {
      if (event.key === 'Escape' && (this.drawer || this.modal)) {
        event.preventDefault();
        this.back();
      } else if ((this.modal || this.drawer || this.busy || event.target.closest?.('.field-hud')) && /^(Arrow|Key[WASD]$)/.test(event.code)) {
        event.stopImmediatePropagation();
      }
    },
    show(message) {
      this.modal = message;
      this.$nextTick(() => {
        if (this.modal && this.$refs.dialog) this.$refs.dialog.showModal();
      });
    },
    entry({ heroId, gate }) {
      if (!this.drawer && heroId === this.heroId) this.activate(gate);
    },
    async activate(gate) {
      if (this.modal || this.busy || (this.drawer && gate !== 'journey')) return;
      this.field?.interrupt();
      if (gate === 'journey') {
        this.field?.journey();
        return this.show('homeJourneyUnderConstruction');
      }
      if (gate !== 'arena') return;
      if (this.arena.locked) return this.show('fieldLimit');
      if (!this.hero) return this.$emit('picker');
      const heroId = this.heroId;
      // Take the lock before invoking an injected action, including synchronous mocks.
      this.pending = true;
      this.failed = false;
      try {
        const perform = (import.meta.env.MODE === 'home-field-test' && window.fieldMock) || this.performArena;
        // The shortcut also works while the scene import is pending.
        const host = this.$refs.stage;
        const depart = async () => {
          if (await this.field?.depart() === false) return false;
          return this.$refs.stage === host && this.heroId === heroId;
        };
        await perform(arenaIntent(this.arena), depart);
      } catch {
        if (this.heroId === heroId) this.failed = true;
      } finally {
        // Keep both input paths locked through the current frame.
        await new Promise(resolve => requestAnimationFrame(resolve));
        this.pending = false;
      }
    }
  },
  async mounted() {
    // Keep the import itself behind a local Vite constant so ordinary builds emit no scene chunk.
    if (!import.meta.env.DEV && import.meta.env.MODE !== 'home-field-test' && import.meta.env.MODE !== 'closed-pilot') return;
    this.backButton = window.Telegram?.WebApp?.BackButton;
    this.backButton?.onClick(this.back);
    this.syncBack();
    window.addEventListener('keydown', this.keyboard, true);
    const host = this.$refs.stage;
    const controller = this.controller = new AbortController();
    const { signal } = controller;
    const deadline = performance.now() + 5000;
    const fail = reason => {
      if (signal.aborted) return;
      controller.abort();
      fallback(performance.now() >= deadline ? 'timeout' : reason);
      this.$emit('classic');
    };
    this.timer = setTimeout(() => fail('timeout'), 5000);
    const expired = () => {
      if (performance.now() >= deadline) fail('timeout');
      return signal.aborted;
    };
    let reason = 'webgl';
    try {
      // Phaser itself probes 2D contexts during module evaluation.
      if (!document.createElement('canvas').getContext('2d')) return fail(reason);
      reason = 'atlas';
      const { mountField, prepareField } = await import('./mountField.js');
      if (expired()) return;
      const assets = await prepareField(this.state.bootstrap.homeField, this.heroId, signal);
      if (expired()) return;
      reason = 'webgl';
      const vm = this;
      this.field = mountField(host, function ready() {
        if (expired()) return;
        clearTimeout(vm.timer);
        this.on('field-entry', vm.entry);
        this.on('field-walked', vm.walked);
        vm.unsubscribe = () => {
          this.off('field-entry', vm.entry);
          this.off('field-walked', vm.walked);
        };
        vm.ready = true;
      }, (targets, cue) => {
        this.targets = targets;
        this.cue = cue;
      }, () => this.heroId, assets, fail);
    } catch (error) {
      fail(error?.reason || reason);
    }
  },
  beforeUnmount() {
    this.controller?.abort();
    clearTimeout(this.timer);
    window.removeEventListener('keydown', this.keyboard, true);
    this.backButton?.offClick(this.back);
    this.backButton?.hide();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.field?.dispose();
    // A detached Vue subtree can outlive the screen. Release the closures
    // that capture the renderer as soon as it has been disposed.
    this.field = null;
  },
  template: `
    <section data-testid="home-field" class="field-shell" @pointerdown.capture="field?.interrupt()" @keydown.capture="field?.interrupt()">
      <div class="field-window" tabindex="-1" @pointerdown.capture="busy && $event.stopImmediatePropagation()" :class="{ 'field-locked': arena.locked, 'field-empty': !hero }">
        <div ref="stage" data-testid="home-field-stage" :aria-busy="!ready" style="height:100%"></div>
        <template v-if="ready && hero && cue && !learned && !busy && !drawer && !modal">
          <span class="field-ring" aria-hidden="true" data-testid="field-ring"
            :style="{ left: cue.x + 'px', top: cue.y + 'px' }"></span>
          <span class="field-hint" role="status" data-testid="field-hint" :class="{ 'field-hint-side': cue.side }"
            :style="{ left: cue.labelX + 'px', top: cue.labelY + 'px' }">{{ touch ? t.fieldTap : t.fieldClick }}</span>
        </template>
        <button type="button" v-for="gate in targets" :key="gate.id" class="field-gate" :data-gate="gate.id"
          :class="'field-gate--' + gate.id" :data-testid="'gate-' + gate.id"
          :aria-label="gate.id === 'arena' ? action : journey"
          :aria-disabled="busy || (gate.id === 'arena' && arena.locked)"
          @keydown.enter="$event.repeat && $event.preventDefault()" @click="!$event.detail && activate(gate.id)"
          :style="{ left: gate.x + 'px', top: gate.y + 'px', width: gate.width + 'px', height: gate.height + 'px' }">
          <span>{{ gate.id === 'journey' ? journey : t.fieldArena }}</span>
        </button>
        <span v-if="!ready" role="status" style="position:absolute;inset:40% 0;text-align:center;color:white">{{ t.homeFieldLoading }}</span>
      </div>
      <div class="field-hud">
        <div class="field-info">
          <button ref="profile" class="field-hero" aria-controls="field-panel" aria-haspopup="dialog"
            :aria-expanded="drawer === 'profile'" :disabled="busy" @click="openDrawer('profile')">
            <img v-if="hero?.imagePath" :src="stats.activePortraitUrl || hero.imagePath" alt="">
            <span><strong>{{ hero?.name[state.lang] || t.homeArenaPickMushroom }}</strong>
              <small v-if="hero">{{ t.level }} {{ stats.level || 1 }}</small>
              <span class="field-sr">{{ t.homeFieldDrawerStats }}</span>
            </span>
          </button>
          <div class="field-values">
            <div>{{ t.progressionCurrency }} <b>{{ stats.progressionCurrency || 0 }}</b></div>
            <div>{{ t.profileCurrency }} <b>{{ spores }}</b></div>
          </div>
          <button ref="menu" class="field-menu" aria-controls="field-panel" data-testid="field-menu" aria-haspopup="dialog"
            :aria-label="t.fieldMenu" :aria-expanded="drawer === 'menu'" :disabled="busy"
            @click="openDrawer('menu')">≡</button>
        </div>
        <div class="field-play" data-testid="field-play"></div>
        <div class="field-actions">
          <button class="field-main" @keydown.enter="$event.repeat && $event.preventDefault()" data-testid="field-action" :disabled="busy"
            :aria-disabled="arena.locked" aria-labelledby="field-command" aria-describedby="field-daily" @click="activate('arena')">
            <span id="field-command">{{ failed ? t.fieldRetry : action }}</span>
            <small id="field-daily">{{ t.fieldBattles }} <b>{{ arena.allowance || t.unlimited }}</b></small>
          </button>
        </div>
      </div>
      <dialog ref="panel" id="field-panel" class="field-dialog" :aria-label="drawer === 'menu' ? t.fieldMenu : t.homeFieldDrawerStats"
        @cancel.prevent="back" @click.self="back">
        <div class="field-panel">
          <template v-if="drawer === 'menu'">
            <strong>{{ t.fieldMenu }}</strong>
            <div role="group" :aria-label="t.language">
              <button v-for="lang in ['ru','en']" :key="lang" class="secondary" :aria-pressed="state.lang === lang"
                @click="state.lang = lang">{{ lang.toUpperCase() }}</button>
            </div>
            <button class="secondary" data-testid="home-field-classic" @click="$emit('classic')">{{ t.fieldClassic }}</button>
          </template>
          <div v-else id="field-stats">
            <strong>{{ t.homeFieldDrawerStats }}</strong>
            <p>{{ hero ? (arena.run ? t.fieldActive : t.fieldNew) : t.homeArenaPickMushroom }}</p>
            <div class="field-values">
              <div v-for="key in ['wins','draws','losses']" :key="key">{{ t[key] }} <b>{{ stats[key] || 0 }}</b></div>
            </div>
            <button class="secondary" @click="activate('journey')">{{ journey }}</button>
          </div>
          <button class="secondary" @click="back">{{ t.close }}</button>
        </div>
      </dialog>
      <dialog ref="dialog" class="field-dialog" aria-labelledby="field-message" @cancel.prevent="back" @click.self="back">
        <div class="field-panel">
          <p id="field-message">{{ t[modal] }}</p>
          <button class="secondary" @click="back">{{ t.close }}</button>
        </div>
      </dialog>
    </section>
  `
};
