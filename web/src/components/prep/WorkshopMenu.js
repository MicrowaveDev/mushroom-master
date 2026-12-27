import { GameDialog } from '@microwavedev/backpack-game-core/vue/components';
import { illustrations } from '../../home-field/FieldWindow.js';

export const WorkshopMenu = {
  name: 'WorkshopMenu',
  components: { GameDialog },
  props: ['t', 'windowReady', 'busy'],
  emits: ['visibility', 'panel', 'home', 'abandon'],
  data: () => ({ illustrations, opened: false, returning: false, destination: '', token: null }),
  beforeUnmount() {
    this.detach();
  },
  methods: {
    open() {
      this.opened = true;
      this.$emit('visibility', true);
      this.token = performance.timeOrigin + performance.now();
      try {
        history.pushState({ ...history.state, workshopMenu: this.token }, '');
      } catch {
        this.token = null;
      }
      window.addEventListener('popstate', this.restore, true);
      const back = window.Telegram?.WebApp?.BackButton;
      back?.onClick(this.close);
      back?.show();
    },
    detach() {
      if (!this.opened) return;
      window.removeEventListener('popstate', this.restore, true);
      const back = window.Telegram?.WebApp?.BackButton;
      back?.offClick(this.close);
      back?.hide();
    },
    close() {
      this.choose('');
    },
    choose(name) {
      if (this.returning) return;
      this.destination = name;
      this.returning = true;
      if (this.token && history.state?.workshopMenu === this.token) history.back();
      else this.restore();
    },
    restore(event) {
      event?.stopImmediatePropagation();
      this.detach();
      this.opened = this.returning = false;
      this.$emit('visibility', false);
      const name = this.destination;
      this.destination = '';
      // Release native modality and the history entry before opening the shared sheet.
      this.$nextTick(() => {
        const trigger = this.$refs.trigger;
        if (!trigger) return;
        trigger.focus({ preventScroll: true });
        if (name === 'abandon' || name === 'home') this.$emit(name);
        else if (name) this.$emit('panel', name, trigger);
      });
    }
  },
  template: `
    <nav class="game-prep-navigation" :aria-label="t.fieldMenu">
      <button ref="trigger" class="workshop-menu-trigger" data-testid="workshop-menu"
        :aria-label="t.fieldMenu" aria-haspopup="dialog" :aria-expanded="opened" :disabled="!windowReady" @click="open">
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
          <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
      </button>
      <GameDialog v-if="opened" class="workshop-menu" @keydown.esc.stop :title="t.fieldMenu" :close-label="t.close" @back="close">
        <button v-for="name in ['notifications','friends','settings']" :key="name"
          :data-testid="'workshop-'+name" @click="choose(name)">
          <img :src="illustrations[name]" alt="">{{ t[name] }}
        </button>
        <button data-testid="workshop-home" :disabled="busy" @click="choose('home')">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 12H3m8-8-8 8 8 8" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>{{ t.fieldMeadow }}
        </button>
        <button data-testid="workshop-abandon" :disabled="busy" @click="choose('abandon')">{{ t.endWithPenalty }}</button>
      </GameDialog>
    </nav>
  `
};
