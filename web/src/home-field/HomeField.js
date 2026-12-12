const development = import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test';
export const playground = development && new URLSearchParams(window.location.search).get('field') === '1';

// Kept outside Vue's reactive graph. A late dynamic import cannot mount into a
// route that was left while the engine was downloading.
export const HomeField = {
  name: 'HomeField',
  props: ['t'],
  emits: ['classic'],
  data() {
    return { ready: false };
  },
  async mounted() {
    if (!development) return;
    const host = this.$refs.stage;
    try {
      const { mountField } = await import('./mountField.js');
      if (this.$refs.stage !== host) return;
      this.dispose = mountField(host, () => { this.ready = true; });
    } catch (error) {
      if (this.$refs.stage !== host) return;
      console.error('Home Field initialization failed', error);
      this.$emit('classic');
    }
  },
  beforeUnmount() {
    this.dispose?.();
  },
  template: `
    <section data-testid="home-field" class="stack" style="min-width:0">
      <div style="position:relative">
        <div ref="stage" data-testid="home-field-stage" :aria-busy="!ready"
          style="height:clamp(240px, 60dvh, 640px);background:#455f43;overflow:hidden;border-radius:20px"></div>
        <span v-if="!ready" role="status" style="position:absolute;inset:40% 0;text-align:center;color:white">{{ t.homeFieldLoading }}</span>
      </div>
      <button type="button" class="secondary" data-testid="home-field-classic" @click="$emit('classic')">{{ t.homeFieldFallbackUseClassic }}</button>
    </section>
  `
};
