import { FieldSquad } from './FieldSquad.js';

export const FirstPick = {
  components: { FieldSquad },
  props: ['state', 't', 'actions'],
  emits: ['back'],
  mounted() {
    this.telegram = window.Telegram?.WebApp?.BackButton;
    this.telegram?.onClick(this.back);
    this.telegram?.show();
    this.$el.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  },
  beforeUnmount() {
    this.telegram?.offClick(this.back);
    this.telegram?.hide();
  },
  methods: {
    back() { this.$emit('back'); }
  },
  template: `
    <section class="entry entry-pick panel field-panel" data-page="squad" @keydown.esc.prevent="back">
      <h2>{{ t.entryPick }}</h2>
      <field-squad :first-pick="true" :page="{ name: 'squad' }" :state="state" :t="t" :actions="actions" @back="back"/>
    </section>
  `
};
