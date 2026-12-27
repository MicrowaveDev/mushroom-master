import './drifting-background.css';

export const DriftingBackground = {
  props: { src: { type: String, required: true } },
  data: () => ({ loaded: false }),
  template: `
    <div class="drifting-background" aria-hidden="true">
      <img :src="src" alt="" fetchpriority="high" @load="loaded = true" />
      <div v-if="$slots.default" :style="{ visibility: loaded ? null : 'hidden' }" class="drifting-overlay"><slot /></div>
    </div>
  `
};
