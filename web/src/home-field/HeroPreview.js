// The roster updates immediately. Keep the last painted pose until its
// replacement is decoded, even when the player skips several fighters.
export const HeroPreview = {
  props: ['hero', 'lang', 'src', 'confirmed'],
  data() { return { shown: this.src, fighter: this.hero }; },
  watch: {
    async src(value, previous, onCleanup) {
      let cancelled = false;
      onCleanup(() => { cancelled = true; });
      const image = new Image();
      image.src = value;
      try { await image.decode(); }
      catch {
        if (!cancelled) this.shown = null;
        return;
      }
      if (cancelled) return;
      this.shown = value;
      this.fighter = this.hero;
    }
  },
  template: `
    <img v-if="shown && (!confirmed || shown === src)" :src="shown" :alt="fighter.name[lang]" @error="shown = null">
    <span v-else class="squad-face pick-portrait">
      <span :class="hero.id"><img :src="hero.imagePath" :alt="hero.name[lang]"></span>
    </span>
  `
};
