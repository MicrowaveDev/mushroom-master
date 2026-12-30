import { pose } from './FirstPick.js';

// Only presentation state survives a remount. Waking never changes a profile.
const visits = new Set();

export const rootsVisit = {
  inject: {
    rootsSession: { default: () => ({}) },
    meadowTutorial: { default: null },
    meadowReturn: { default: null }
  },
  data() {
    return {
      rendererConfig: null, awake: this.rootsSession.awakeFor != null && this.rootsSession.awakeFor === this.state.bootstrap.player?.id, approaching: false, wakePoint: null, wakeDismissed: false,
      grassCue: null, arriving: false, wakeKnown: false, blurred: false, stillReady: false, hidden: document.hidden, systemReduced: false, visited: false
    };
  },
  computed: {
    roots() { return (this.rendererConfig ?? this.state.bootstrap.homeField)?.roots === true && !!this.hero; },
    rootsReduced() { return this.systemReduced || !!this.state.bootstrap.settings?.reducedMotion; },
    rootsVisible() {
      return this.roots && !this.hidden && this.state.screen === 'home' && !this.drawer &&
        !this.road && !this.editing && !this.busy && !this.meadowTutorial;
    },
    rootsReady() {
      return this.rootsVisible && (this.ready || this.stillReady) && !!this.wakePoint;
    },
    shortClearing() { return this.roots && this.ready && !this.expanded; },
    clearingReady() { return this.visited && !this.arriving && !this.blurred; },
    wakeSleep() {
      return this.shortClearing && this.clearingReady && this.wakeKnown && !this.approaching && !this.awake &&
        this.rootsVisible && !!this.wakePoint;
    },
    wakeHint() {
      if (this.shortClearing && (!this.clearingReady || this.wakeKnown)) return false;
      return this.rootsVisible && !!this.wakePoint && !this.wakeDismissed && !this.approaching && !this.awake;
    },
    rootsGuidance() {
      return !this.roots || (this.rootsVisible && (!this.shortClearing || this.clearingReady) && !this.wakeHint && !this.approaching);
    },
    rootsStill() { return this.roots && !!this.staticReason; }
  },
  watch: {
    rootsReady: {
      flush: 'post',
      handler(ready, _, cleanup) {
        if (!ready || this.visited) return;
        const frame = requestAnimationFrame(() => {
          if (!this.rootsReady || document.hidden) return;
          const player = this.state.bootstrap.player?.id;
          if (!player) return;
          const key = 'mushroom-roots-visited:' + player;
          let seen = visits.has(key);
          try { seen ||= localStorage.getItem(key) === '1'; } catch { /* Memory only. */ }
          const wakeKey = 'mushroom-roots-woken:' + player;
          this.wakeKnown = visits.has(wakeKey);
          try { this.wakeKnown ||= localStorage.getItem(wakeKey) === '1'; } catch { /* Memory only. */ }
          visits.add(key);
          this.visited = true;
          // On return let unfinished movement or building guidance take its turn.
          if (seen && this.ready && (!this.learned || this.lanternAvailable)) this.wakeDismissed = true;
          if (!seen) {
            try { localStorage.setItem(key, '1'); } catch { /* Memory only. */ }
          }
          if (this.rootsSession.greeted === player) return;
          this.rootsSession.greeted = player;
          if (this.rootsReduced || this.skipArrival) return;
          if (!seen) {
            this.arriving = this.shortClearing;
            this.zoom = this.field?.reveal(this.$refs.plane, () => { this.arriving = false; });
          }
          if (this.meadowReturn === player) {
            this.glint = this.$refs.glint.animate?.([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], 1100);
          }
        });
        cleanup(() => cancelAnimationFrame(frame));
      }
    },
    rootsVisible(visible) {
      if (!visible) this.stopRoots();
      else if (this.ready) this.placeMushroom();
    },
    rootsReduced(reduced) { if (reduced) this.stopArrival(); },
    rootsStill: {
      flush: 'post',
      async handler(still, _, cleanup) {
        this.stillReady = false;
        if (!still) return;
        const canvas = this.$refs.still;
        let paint, disposed = false;
        const draw = async () => {
          this.placeMushroom();
          if (!paint || !canvas.clientWidth || !canvas.clientHeight) return;
          if (this.stillReady && canvas.width === canvas.clientWidth && canvas.height === canvas.clientHeight) return;
          canvas.width = canvas.clientWidth;
          canvas.height = canvas.clientHeight;
          try {
            const painted = paint(canvas);
            if (!disposed) this.stillReady = painted;
          } catch { /* Keep the forest backdrop, pose and direct action. */ }
        };
        this.placeMushroom();
        const resize = new ResizeObserver(draw);
        resize.observe(canvas);
        resize.observe(this.$refs.space);
        cleanup(() => { disposed = true; resize.disconnect(); });
        try {
          paint = (await import('./rootsArt.js')).paintStill;
          if (!disposed) draw();
        } catch { /* A missing illustration must not block Home. */ }
      }
    }
  },
  mounted() {
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.syncRootsMotion();
    this.motion.addEventListener('change', this.syncRootsMotion);
    document.addEventListener('visibilitychange', this.rootsVisibility);
    window.addEventListener('blur', this.blurRoots);
    window.addEventListener('focus', this.focusRoots);
  },
  beforeUnmount() {
    this.stopRoots();
    this.motion.removeEventListener('change', this.syncRootsMotion);
    document.removeEventListener('visibilitychange', this.rootsVisibility);
    window.removeEventListener('blur', this.blurRoots);
    window.removeEventListener('focus', this.focusRoots);
  },
  methods: {
    pose,
    syncRootsMotion() { this.systemReduced = this.motion.matches; },
    blurRoots() { this.blurred = true; this.stopRoots(); },
    focusRoots() { this.blurred = false; },
    rootsVisibility() {
      this.hidden = document.hidden;
      if (this.hidden) this.stopRoots();
    },
    clearGrass() {
      clearTimeout(this.grassTimer);
      this.grassCue = null;
    },
    placeMushroom() {
      if (this.grassCue && this.shortClearing) this.grassCue = this.field.grassPoint();
      if (!this.roots) return;
      if (this.rootsStill) {
        const space = this.$refs.space?.getBoundingClientRect();
        if (!space) return;
        const { left, top } = this.$refs.viewport.getBoundingClientRect();
        this.wakePoint = {
          x: space.left - left + space.width / 2 + Math.min(space.width * .155, 80),
          below: space.height >= 176,
          y: space.top - top + space.height * .55
        };
      } else if (this.ready) {
        const point = this.field.rootsPoint();
        const bounds = this.$refs.play.getBoundingClientRect();
        const { left, top } = this.$refs.viewport.getBoundingClientRect();
        this.wakePoint = point && point.x >= bounds.left - left + 22 && point.x <= bounds.right - left - 22 &&
          point.y >= bounds.top - top + 22 && point.y <= bounds.bottom - top - 22 ? point : null;
      } else this.wakePoint = null;
    },
    stopArrival() {
      this.zoom?.cancel();
      this.glint?.cancel();
      if (this.roots) this.skipArrival = true;
    },
    stopRoots() {
      this.clearGrass();
      this.stopArrival();
      if (this.approaching) {
        this.approaching = false;
        this.contact = null;
        this.field?.cancelWake();
      }
    },
    rootsInput(event) {
      this.field?.interrupt();
      if (!this.rootsVisible) return;
      // A press on a moving button must survive until its click. On the
      // canvas, let input resolve the displayed world point before snapping.
      if (event.type === 'pointerdown' && event.target.closest?.('.roots-action')) {
        this.zoom?.hold(event);
        return;
      }
      if (event.type === 'pointerdown') this.field?.rememberPress(event);
      this.stopArrival();
      if (event.type === 'pointerdown' || /^(Arrow|Key[WASD]$)/.test(event.code)) {
        const pausedApproach = this.shortClearing && this.approaching && event.target.closest?.('.field-hud');
        this.stopRoots();
        if (!pausedApproach) this.wakeDismissed = true;
      }
    },
    bloom() {
      this.awake = true;
      const player = this.state.bootstrap.player?.id;
      this.rootsSession.awakeFor = player;
      if (!player) return;
      const key = 'mushroom-roots-woken:' + player;
      // Leave the first 1.5 s to the bloom. Interruptions consume this
      // opportunity, never restart it on focus, a new hero or a later visit.
      if (this.shortClearing && !this.learned && !this.wakeKnown && !visits.has(key)) {
        this.grassTimer = setTimeout(() => {
          if (!this.shortClearing || !this.rootsGuidance || this.learned) return;
          this.grassCue = this.field.grassPoint();
          this.grassTimer = setTimeout(this.clearGrass, 4000);
        }, 1650);
      }
      visits.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* Memory only. */ }
    },
    async wake() {
      if (!this.rootsVisible || this.awake || this.approaching || !this.wakePoint || (!this.ready && !this.rootsStill)) return;
      this.stopArrival();
      if (this.rootsStill) {
        this.bloom();
        return;
      }
      const contact = this.contact = Symbol();
      this.approaching = true;
      let reached = false;
      try { reached = await this.field.wake(); } catch { /* Offer the action again. */ }
      if (this.contact !== contact || !this.rootsVisible) return;
      this.approaching = false;
      if (reached === true) this.bloom();
      this.wakeDismissed = false;
    }
  }
};
