import { firstRunCopy } from '../../firstRunCopy.js';

// The workshop already shows the selected instance and its illustration.
// Only the explicit purchase placement mode has a direct auto-place button.
const copy = {
  ru: {
    buy_first_item: 'Покупка появится в запасе.',
    down: 'Прокрутить к предложениям', up: 'Прокрутить к клеткам рюкзака',
    place_artifact: 'Нажми на предмет в запасе и выбери «Переместить» или «Разместить автоматически».',
    place_bag: 'Нажми на сумку в запасе и выбери «Переместить» или «Разместить автоматически».',
    itemTitle: 'Размести предмет',
    bagTitle: 'Расширь поле',
    move: 'Нажми на свободную клетку в рюкзаке.',
    moveBag: 'Выбери место за пределами рюкзака.',
    item: 'Выбери свободную клетку или «Авто».',
    bag: 'Нажми за пределами рюкзака или выбери «Авто».',
    full: 'Нет места. Вернись в магазин и освободи клетки в рюкзаке.',
    automatic_artifacts: 'Предметы в рюкзаке действуют сами.'
  },
  en: {
    buy_first_item: 'Your purchase goes to Stock.',
    down: 'Scroll to offers', up: 'Scroll to backpack cells',
    place_artifact: 'Tap the item in Stock and choose Move or Auto place.',
    place_bag: 'Tap the bag in Stock and choose Move or Auto place.',
    itemTitle: 'Place your item',
    bagTitle: 'Expand your backpack',
    move: 'Tap a free cell in the backpack.',
    moveBag: 'Choose a space outside the backpack.',
    item: 'Tap a free cell or choose Auto.',
    bag: 'Tap outside the backpack or choose Auto.',
    full: 'No room. Go back to the shop and free up space.',
    automatic_artifacts: 'Items in your backpack work automatically.'
  }
};

export const WorkshopTutorial = {
  name: 'WorkshopTutorial',
  props: ['step', 'lang', 'placing', 'item', 'selected', 'noRoom'],
  emits: ['dismiss', 'skip'],
  data: () => ({ direction: '' }),
  computed: {
    scrollLabel() { return (copy[this.lang] || copy.en)[this.direction]; },
    title() {
      const text = copy[this.lang] || copy.en;
      if (!this.selected) return this.step.id === 'buy_first_item' ? firstRunCopy(this.lang).buy : this.step.title;
      return this.selected.family === 'bag' ? text.bagTitle : text.itemTitle;
    },
    body() {
      const text = copy[this.lang] || copy.en;
      if (this.selected) {
        const bag = this.selected.family === 'bag';
        if (!this.placing) return bag ? text.moveBag : text.move;
        if (this.noRoom) return text.full;
        return bag ? text.bag : text.item;
      }
      return text[this.step.id] || this.step.body;
    }
  },
  mounted() {
    document.addEventListener('keydown', this.escape);
    this.resize = new ResizeObserver(this.updateCue);
    const workshop = this.$refs.hint.closest('.workshop');
    this.resize.observe(workshop);
    this.resize.observe(workshop.querySelector('.workshop-actions'));
    this.resize.observe(this.$refs.hint.closest('.prep-shop-column'));
    window.addEventListener('scroll', this.updateCue, { passive: true });
    window.addEventListener('resize', this.updateCue);
    this.reveal();
  },
  beforeUnmount() {
    this.resize.disconnect();
    window.removeEventListener('scroll', this.updateCue);
    window.removeEventListener('resize', this.updateCue);
    document.removeEventListener('keydown', this.escape);
  },
  watch: { 'step.id': 'reveal', selected: 'updateCue' },
  methods: {
    goal() {
      const shop = this.$refs.hint?.closest('.workshop');
      if (this.selected) return shop?.querySelector('.artifact-inventory-grid');
      if (this.step.id === 'buy_first_item') return shop?.querySelector('.shop-item');
    },
    updateCue() {
      const goal = this.goal();
      const shop = goal?.closest('.workshop');
      const rect = goal?.getBoundingClientRect();
      if (!rect || document.documentElement.scrollHeight <= window.innerHeight) this.direction = '';
      // A hint below the offers cannot point further down to reach them.
      else if (rect.bottom > shop.querySelector('.workshop-actions').getBoundingClientRect().top) {
        this.direction = !this.selected && rect.top < this.$refs.hint.getBoundingClientRect().top ? '' : 'down';
      }
      else if (rect.top < shop.querySelector('.prep-topbar').getBoundingClientRect().bottom) this.direction = 'up';
      else this.direction = '';
    },
    scrollToGoal() {
      const goal = this.goal();
      goal?.scrollIntoView({ block: 'center' });
      // The board itself is a container. Continue keyboard placement on a cell.
      const cell = goal?.querySelector('button.artifact-grid-cell--preview-valid') ||
        goal?.querySelector('button.artifact-grid-cell--base-inv:not(.artifact-grid-cell--occupied)');
      (cell || goal)?.focus({ preventScroll: true });
    },
    escape(event) {
      if (this.$refs.options?.matches(':popover-open')) return;
      if (event.key === 'Escape' && !this.selected && !event.defaultPrevented) this.$emit('dismiss');
    },
    reveal() {
      this.$nextTick(() => {
        const el = this.$refs.hint;
        if (!el || document.querySelector('dialog[open]')) return;
        const actions = el.closest('.workshop').querySelector('.workshop-actions');
        const column = el.closest('.prep-shop-column');
        const root = getComputedStyle(document.documentElement);
        const available = window.innerHeight - parseFloat(root.scrollPaddingTop) - parseFloat(root.scrollPaddingBottom);
        const target = (this.placing || this.step.id === 'buy_first_item') &&
          column.offsetHeight <= available ? column : el;
        const rect = target.getBoundingClientRect();
        if (rect.bottom > actions.getBoundingClientRect().top || rect.top < 0) {
          target.scrollIntoView({ block: 'nearest' });
        }
      });
    }
  },
  template: `
    <div class="workshop-tutorial tutorial-popup--inline" :class="{ 'short-hint': !selected && ['buy_first_item','automatic_artifacts'].includes(step.id),
        'first-offer': step.id === 'buy_first_item' && !selected }" data-testid="tutorial-popup" data-backpack-context-action>
      <section ref="hint" class="tutorial-popup" aria-live="polite" :aria-labelledby="'tutorial-title-' + step.id">
        <h2 class="tutorial-popup-title" :id="'tutorial-title-' + step.id">{{ title }}</h2>
        <div class="tutorial-popup-body" :class="{ 'placement-item': item }" :id="'tutorial-body-' + step.id">
          <img v-if="item" :src="item.image" alt="">
          <div><strong v-if="item">{{ item.name }}</strong>{{ body }}</div>
        </div>
        <div class="tutorial-popup-actions">
          <button v-if="direction" type="button" class="tutorial-scroll" data-testid="tutorial-scroll"
            :aria-label="scrollLabel" :title="scrollLabel" @click="scrollToGoal">{{ direction === 'up' ? '↑' : '↓' }}</button>
          <button v-if="!selected && !step.actionRequired" type="button" class="tutorial-popup-primary" @click="$emit('dismiss')">{{ step.primaryLabel }}</button>
          <button type="button" class="hint-options" popovertarget="workshop-hints">{{ lang === 'ru' ? 'Подсказки' : 'Hints' }} ▾</button>
          <div ref="options" id="workshop-hints" popover="auto" @keydown.esc.stop>
            <button type="button" class="tutorial-popup-close" autofocus @click="$emit('dismiss')">{{ lang === 'ru' ? 'Скрыть подсказку' : 'Hide hint' }}</button>
            <button type="button" class="tutorial-popup-skip" @click="$emit('skip')">{{ step.skipLabel }}</button>
          </div>
        </div>
      </section>
    </div>
  `
};
