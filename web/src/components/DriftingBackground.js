import './drifting-background.css';

export const DriftingBackground = {
  props: { src: { type: String, required: true } },
  template: `
    <div class="drifting-background" aria-hidden="true">
      <img :src="src" alt="" fetchpriority="high" />
    </div>
  `
};
