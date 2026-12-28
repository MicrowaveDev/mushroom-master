import { pose } from '../../home-field/FirstPick.js';
import { firstRunCopy } from '../../firstRunCopy.js';

// The workshop already shows the selected instance and its illustration.
// Only the explicit purchase placement mode has a direct auto-place button.
const copy = {
  ru: {
    buy: 'Покупка', place: 'Размещение', fight: 'Первый бой',
    close: 'Скрыть подсказку', options: 'Подсказки', skip: 'Пропустить',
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
    buyMore: label => `Можешь купить ещё предметы и положить их в рюкзак. Затем нажми «${label}».`,
    automatic_artifacts: label => `Нажми «${label}», чтобы увидеть их в деле.`
  },
  en: {
    buy: 'Shop', place: 'Placement', fight: 'First battle',
    close: 'Hide hint', options: 'Hints', skip: 'Skip tutorial',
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
    buyMore: label => `You can buy more items and put them in your backpack. Then tap ${label}.`,
    automatic_artifacts: label => `Tap ${label} to see them in action.`
  }
};

export const WorkshopTutorial = {
  name: 'WorkshopTutorial',
  props: ['hero', 'reducedMotion', 'battleLabel', 'canBuyMore', 'step', 'lang', 'placing', 'item', 'selected', 'noRoom'],
  emits: ['dismiss', 'skip'],
  data: () => ({ direction: '' }),
  computed: {
    text() { return copy[this.lang] || copy.en; },
    chapter() {
      if (this.selected || ['place_artifact', 'place_bag'].includes(this.step.id)) return this.text.place;
      if (this.step.id === 'buy_first_item') return this.text.buy;
      if (this.step.id === 'automatic_artifacts') return this.text.fight;
      return '';
    },
    scrollLabel() { return this.text[this.direction]; },
    title() {
      const text = this.text;
      if (!this.selected) return this.step.id === 'buy_first_item' ? firstRunCopy(this.lang).buy : this.step.title;
      return this.selected.family === 'bag' ? text.bagTitle : text.itemTitle;
    },
    body() {
      const text = this.text;
      if (this.selected) {
        const bag = this.selected.family === 'bag';
        if (!this.placing) return bag ? text.moveBag : text.move;
        if (this.noRoom) return text.full;
        return bag ? text.bag : text.item;
      }
      if (this.step.id === 'automatic_artifacts') {
        return this.canBuyMore ? text.buyMore(this.battleLabel) : text.automatic_artifacts(this.battleLabel);
      }
      return text[this.step.id] || this.step.body;
    }
  },
  mounted() {
    document.addEventListener('keydown', this.escape);
    this.resize = new ResizeObserver(this.updateCue);
    const workshop = this.$refs.hint.closest('.workshop');
    this.resize.observe(workshop);
    this.resize.observe(this.$refs.hint);
    this.resize.observe(workshop.querySelector('.artifact-inventory-grid'));
    this.resize.observe(workshop.querySelector('.artifact-inventory-footer'));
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
  watch: { 'step.id': 'reveal', selected: 'reveal' },
  methods: {
    pose,
    goal() {
      const shop = this.$refs.hint?.closest('.workshop');
      if (this.selected) return shop?.querySelector('.artifact-inventory-grid');
      if (this.step.id === 'buy_first_item') return shop?.querySelector('.shop-item');
    },
    updateCue() {
      const hint = this.$refs.hint;
      if (!hint) return;
      const shop = hint.closest('.workshop');
      const grid = shop.querySelector('.artifact-inventory-grid').getBoundingClientRect();
      const actions = shop.querySelector('.workshop-actions').getBoundingClientRect();
      const column = hint.closest('.prep-shop-column');
      const origin = column.getBoundingClientRect().top + column.clientTop;
      // Bonus rows and safe areas change independently of the board. Measure
      // the actual edges without changing the layout of any drop target.
      const desktop = matchMedia('(min-width: 861px)').matches;
      const height = hint.offsetHeight;
      let top = grid.bottom - height - 4;
      if (this.selected) {
        top = desktop ? grid.top + (grid.height - height) / 2
          : Math.max(grid.bottom + 5, Math.min(origin + 8, actions.top - height - 8));
      }
      this.$el.style.top = (top - origin) + 'px';
      const goal = this.goal();
      const rect = goal?.getBoundingClientRect();
      if (!rect || document.documentElement.scrollHeight <= window.innerHeight) this.direction = '';
      else if (rect.bottom > actions.top) this.direction = 'down';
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
        this.updateCue();
        // Keep the board stationary. Only scroll if the next action is offscreen.
        if (this.direction === 'down' && !this.selected) this.goal()?.scrollIntoView({ block: 'nearest' });
      });
    }
  },
  template: `
    <div class="workshop-tutorial tutorial-popup--inline" :class="{
        'first-offer': step.id === 'buy_first_item' && !selected, 'guide-placement': selected,
        'guide-still': reducedMotion }" data-testid="tutorial-popup" data-backpack-context-action>
      <span v-if="hero" class="guide-glow" aria-hidden="true">
        <span v-for="n in 9" :key="n" class="guide-spore"></span>
      </span>
      <section ref="hint" class="tutorial-popup" aria-live="polite" :aria-labelledby="'tutorial-title-' + step.id">
        <img v-if="hero" class="guide-hero" :src="pose(hero.id)" alt="">
        <div class="guide-heading">
          <span>{{ hero?.name[lang] || hero?.name.en }}
            <span v-if="item" class="placement-item"> · <strong>{{ item.name }}</strong></span>
            <template v-else-if="chapter"> · {{ chapter }}</template>
          </span>
          <button type="button" class="guide-dismiss" data-testid="hint-dismiss" :aria-label="text.close"
            @click="$emit('dismiss')">×</button>
        </div>
        <h2 class="tutorial-popup-title" :id="'tutorial-title-' + step.id">{{ title }}</h2>
        <div class="tutorial-popup-body" :id="'tutorial-body-' + step.id">
          {{ body }}
        </div>
        <div class="tutorial-popup-actions">
          <button type="button" class="hint-options" popovertarget="workshop-hints">
            <img src="/ui/workshop/book.svg" alt="">{{ text.options }}
          </button>
          <button v-if="direction" type="button" class="tutorial-scroll" data-testid="tutorial-scroll"
            :aria-label="scrollLabel" :title="scrollLabel" @click="scrollToGoal">{{ direction === 'up' ? '↑' : '↓' }}</button>
          <button v-if="!selected && !step.actionRequired" type="button" class="tutorial-popup-primary" @click="$emit('dismiss')">{{ step.primaryLabel }}</button>
          <button v-else type="button" class="guide-skip" @click="$emit('skip')">{{ text.skip }}</button>
        </div>
        <div ref="options" id="workshop-hints" popover="auto" @keydown.esc.stop>
          <strong>{{ text.options }}</strong>
          <button type="button" class="tutorial-popup-close" autofocus @click="$emit('dismiss')">{{ text.close }}</button>
          <button type="button" class="tutorial-popup-skip" @click="$emit('skip')">{{ step.skipLabel }}</button>
        </div>
      </section>
    </div>
  `
};
