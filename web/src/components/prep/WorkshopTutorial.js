import { positionWorkshopCue } from './workshopCue.js';
import { shopHints } from './shopHints.js';
import { pose } from '../../home-field/FirstPick.js';
import { firstRunCopy } from '../../firstRunCopy.js';

// The workshop already shows the selected instance and its illustration.
// Purchase and Move share the same placement footer.
const copy = {
  ru: {
    buy: 'Покупка', place: 'Размещение', fight: 'Первый бой',
    close: 'Скрыть подсказку', options: 'Подсказки', skip: 'Пропустить',
    buy_first_item: 'Покупка появится в запасе.',
    down: 'Прокрутить к предложениям', up: 'Прокрутить к клеткам рюкзака',
    place_artifact: 'Нажми на предмет в запасе.',
    place_bag: 'Нажми на сумку в запасе.',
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
    place_artifact: 'Tap the item in Stock.',
    place_bag: 'Tap the bag in Stock.',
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
  props: ['offers', 'expanded', 'busy', 'coins', 'hero', 'reducedMotion', 'battleLabel', 'canBuyMore', 'step', 'lang', 'placing', 'item', 'selected', 'noRoom'],
  emits: ['dismiss', 'skip'],
  data: () => ({ direction: '', offerName: '' }),
  computed: {
    shopStep() { return !this.selected && shopHints.includes(this.step.id); },
    text() { return copy[this.lang] || copy.en; },
    chapter() {
      if (this.selected || ['place_artifact', 'place_bag'].includes(this.step.id)) return this.text.place;
      if (this.step.id === 'buy_first_item') return this.text.buy;
      if (this.step.id === 'automatic_artifacts') return this.text.fight;
      return '';
    },
    scrollLabel() { return this.text[this.shopStep && this.direction ? 'down' : this.direction]; },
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
    window.addEventListener('scroll', this.snapCue, { passive: true, capture: true });
    window.addEventListener('resize', this.snapCue);
    this.reveal();
  },
  beforeUnmount() {
    this.stopMotion();
    this.hud?.removeAttribute('data-guide-hud');
    this.$el.closest('.prep-shop-column')?.style.removeProperty('--guide-list-height');
    this.setTarget(null);
    this.resize.disconnect();
    window.removeEventListener('scroll', this.snapCue, true);
    window.removeEventListener('resize', this.snapCue);
    document.removeEventListener('keydown', this.escape);
  },
  watch: {
    'step.id': 'reveal', selected: 'reveal', placing: 'reveal', noRoom: 'reveal', lang: 'reveal',
    offers: 'reveal', expanded: 'reveal', busy: 'reveal', coins: 'reveal'
  },
  methods: {
    pose,
    goal() {
      const shop = this.$refs.hint.closest('.workshop');
      if (this.selected) return shop.querySelector(this.placing && !this.noRoom
        ? '[data-testid=workshop-auto]' : '.artifact-inventory-grid');
      if (this.shopStep) return this.target;
      if (this.step.id === 'automatic_artifacts') {
        return [...shop.querySelectorAll('.artifact-inventory-grid [data-artifact-row-id]')].at(-1)
          || shop.querySelector('.artifact-inventory-grid');
      }
      return shop.querySelector(this.step.anchorSelector) ||
        (this.step.anchorFallbackSelector && shop.querySelector(this.step.anchorFallbackSelector));
    },
    setTarget(target) {
      this.offerName = target?.querySelector('.shop-item-name')?.textContent || '';
      if (this.target === target) return;
      if (this.target) {
        this.resize.unobserve(this.target);
        this.target.removeAttribute('aria-describedby');
        this.target.removeAttribute('data-guide-target');
      }
      this.target = target;
      if (target) {
        this.resize.observe(target);
        target.setAttribute('aria-describedby', 'tutorial-title-' + this.step.id + ' tutorial-body-' + this.step.id);
        target.setAttribute('data-guide-target', '');
      }
    },
    stopMotion() {
      this.motion?.cancel();
      this.pointerMotion?.cancel();
    },
    snapCue() {
      this.stopMotion();
      this.updateCue();
    },
    updateCue() {
      if (!this.$refs.hint) return;
      const goal = this.goal();
      this.$el.style.visibility = goal ? '' : 'hidden';
      const hud = goal?.closest('.prep-topbar') ? goal : null;
      if (this.hud !== hud) {
        this.hud?.removeAttribute('data-guide-hud');
        hud?.setAttribute('data-guide-hud', '');
        this.hud = hud;
      }
      if (!goal) return;
      const previous = this.position;
      const next = positionWorkshopCue(this.$el, goal, this.step.id, this.selected);
      this.direction = next.direction;
      this.position = { ...next, goal, step: this.step.id, expanded: this.expanded };
      // Only animate intentional changes. Scroll and resize must track the DOM
      // exactly, even if they interrupt an unfinished move.
      if (previous?.goal === goal && previous.step === this.step.id && previous.expanded === this.expanded) return;
      this.stopMotion();
      if (this.reducedMotion || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const dx = previous ? previous.left - next.left : 0;
      const dy = previous ? previous.top - next.top : 5;
      const timing = { duration: 180, easing: 'ease-out' };
      if (previous?.detached && next.detached) {
        const x = previous.pointerX - next.pointerX;
        const y = previous.pointerY - next.pointerY;
        this.pointerMotion = this.$refs.tail.animate([
          { translate: x + 'px ' + y + 'px' }, { translate: '0 0' }
        ], timing);
      }
      this.motion = this.$el.animate([
        { translate: dx + 'px ' + dy + 'px', opacity: previous ? .5 : 0 },
        { translate: '0 0', opacity: 1 }
      ], timing);
    },
    scrollToGoal() {
      const goal = this.selected ? this.$el.closest('.workshop').querySelector('.artifact-inventory-grid') : this.goal();
      goal?.scrollIntoView({ block: 'center' });
      // The board itself is a container. Continue keyboard placement on a cell.
      const cell = goal?.querySelector('button.artifact-grid-cell--preview-valid') ||
        goal?.querySelector('button.artifact-grid-cell--base-inv:not(.artifact-grid-cell--occupied)');
      (cell || goal)?.focus({ preventScroll: true });
    },
    escape(event) {
      if (this.shopStep && !this.target) return;
      if (this.$refs.options?.matches(':popover-open')) return;
      if (event.key === 'Escape' && !this.selected && !event.defaultPrevented) this.$emit('dismiss');
    },
    reveal() {
      this.$nextTick(() => {
        const el = this.$refs.hint;
        if (!el || document.querySelector('dialog[open]')) return;
        const column = el.closest('.prep-shop-column');
        const target = this.shopStep && !this.busy
          ? column.querySelector(this.step.anchorSelector + ':not(:disabled):not([aria-disabled="true"])') : null;
        this.setTarget(target);
        this.updateCue();
        // Keep the board stationary. Only scroll if the next action is offscreen.
        if (this.direction && target) target.scrollIntoView({ block: 'nearest' });
      });
    }
  },
  template: `
    <div class="workshop-tutorial tutorial-popup--inline" :class="{
        'guide-shop': shopStep, 'guide-placement': selected,
        'guide-still': reducedMotion }" data-testid="tutorial-popup" data-backpack-context-action>
      <span ref="tail" class="guide-tail" aria-hidden="true"></span>
      <span v-if="hero" class="guide-glow" aria-hidden="true">
        <span v-for="n in 9" :key="n" class="guide-spore"></span>
      </span>
      <img v-if="hero" class="guide-hero" :src="pose(hero.id)" alt="">
      <section ref="hint" class="tutorial-popup" aria-live="polite" :aria-labelledby="'tutorial-title-' + step.id">
        <div class="guide-heading">
          <span>{{ hero?.name[lang] || hero?.name.en }}
            <span v-if="item" class="placement-item"> · <strong>{{ item.name }}</strong></span>
            <strong v-else-if="offerName"> · {{ offerName }}</strong>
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
          <button v-if="selected || !step.actionRequired" type="button" class="tutorial-popup-primary" data-testid="hint-got-it" @click="$emit('dismiss')">{{ step.primaryLabel }}</button>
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
