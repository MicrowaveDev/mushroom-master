import { artifactBitmapPath } from '../artifacts/render.js';
import { BAG_COLUMNS, BAG_ROWS } from '../constants.js';
import { shapePrepScreenViewState } from '@microwavedev/backpack-game-core/client-view-model';
import { GameDialog, BackpackInteractionControls, BackpackSaleAction, PrepScreen as CorePrepScreen } from '@microwavedev/backpack-game-core/vue/components';
import { WorkshopTutorial } from '../components/prep/WorkshopTutorial.js';
import { WorkshopMenu } from '../components/prep/WorkshopMenu.js';
import { RunHud } from '../components/prep/RunHud.js';
import { StorageZone } from '../components/prep/StorageZone.js';
import { BackpackZone } from '../components/prep/BackpackZone.js';
import { ShopZone } from '../components/prep/ShopZone.js';
import { PrepActions } from '../components/prep/PrepActions.js';
import { FusionReveal } from '../components/prep/FusionReveal.js';

export const PrepScreen = {
  name: 'PrepScreen',
  props: [
    'tutorialStep', 'windowReady', 'hasFusionCandidates', 'state', 't', 'interaction', 'storageItems', 'builderTotals',
    'renderArtifactFigure', 'getArtifact', 'formatArtifactBonus',
    'preferredOrientation', 'getArtifactPrice', 'effectiveRows', 'placementPreviewAt',
    'fusionIngredientRowIds', 'fusionCandidateRowIds', 'fusionCandidateShopArtifactIds'
  ],
  emits: [
    'dismiss-step', 'skip-tutorial', 'panel', 'auto-place', 'container-drag-start', 'drag-end',
    'container-dragover', 'container-drop',
    'unplace', 'rotate', 'cell-drop', 'inventory-drag-start',
    'buy-run-item', 'refresh-shop',
    'signal-ready', 'home', 'abandon', 'deactivate-bag', 'rotate-bag', 'bag-chip-drag-start',
    'fusion-reveal-complete'
  ],
  components: {
    CorePrepScreen, GameDialog,
    BackpackInteractionControls,
    BackpackSaleAction,
    WorkshopMenu,
    WorkshopTutorial,
    RunHud,
    StorageZone,
    BackpackZone,
    ShopZone,
    PrepActions,
    FusionReveal
  },
  data: () => ({
    chooseBattle: false, desktop: false, receipt: null, menuOpen: false, expanded: false, hideViewTip: false,
    stockOverflow: false, atStart: true, atEnd: false, purchase: null, placingId: null, noRoom: false
  }),
  mounted() {
    this.desktopQuery = matchMedia('(min-width: 861px)');
    this.syncDesktop();
    this.desktopQuery.addEventListener('change', this.syncDesktop);
    this.storageResize = new ResizeObserver(this.updateStorageEdges);
    this.storageResize.observe(this.$refs.storage.$el);
    this.updateStorageEdges();
  },
  beforeUnmount() {
    this.desktopQuery.removeEventListener('change', this.syncDesktop);
    this.storageResize?.disconnect();
  },
  watch: {
    'storageItems.length'() { this.$nextTick(this.updateStorageEdges); },
    'state.actionInFlight'(busy) {
      if (busy) {
        // The controller projects optimistic stats. Read the last painted values
        // before Vue patches them, then compare only on a successful commit.
        this.previousStats = new Set(this.statChips().map(chip => chip.getAttribute('aria-label')));
        return;
      }
      if (!this.purchase) return;
      const { artifactId, previous } = this.purchase;
      this.purchase = null;
      const item = this.storageItems.find(row => row.id === artifactId && !previous.has(row.rowId));
      if (!item || !this.interaction.select(item.rowId)) return;
      // Same selection as Move in the shared controller. No second transaction.
      this.interaction.state.contextMenuOpen = false;
      this.expanded = false;
      this.$nextTick(() => {
        this.$refs.storage?.$el.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        this.$refs.auto?.focus();
      });
    },
    // Move closes the menu. A rejected stock drag also releases the pointer
    // with an owned selection. Keep the footer through subsequent menu opens.
    readyStockId(id) {
      if (!id) return;
      // Preserve explicit rotations. Only a rollback can replace the board
      // underneath the same stock selection and require a fresh suggestion.
      if (id === this.placingId && this.interaction.state.messageCode !== 'save_failed') return;
      this.placingId = id;
      this.noRoom = !this.interaction.suggestPlacement();
    },
    'interaction.state.selectedId'(id) {
      if (!this.placingId || id === this.placingId) return;
      const previous = this.placingId;
      this.placingId = null;
      this.noRoom = false;
      this.$nextTick(() => {
        if (document.activeElement !== document.body) return;
        const row = this.$refs.storage?.$el.querySelector('[data-backpack-row-id="' + CSS.escape(previous) + '"]');
        (row || this.$refs.details || this.$refs.refreshArea?.$el.querySelector('button:enabled') || this.$el.querySelector('.prep-ready-btn'))?.focus();
      });
    }
  },
  methods: {
    ready() {
      if (this.state.bootstrap?.battleReactions && this.state.gameRun.mode === 'solo' &&
          !(this.state.bootstrap.settings?.replaySpeed >= 4)) this.chooseBattle = true;
      else this.$emit('signal-ready');
    },
    battle(speed) {
      this.chooseBattle = false;
      this.$emit('signal-ready', speed);
    },
    syncDesktop() { this.desktop = this.desktopQuery.matches; },
    statChips() {
      return Array.from(this.$el.querySelectorAll('.workshop-bonuses button'));
    },
    highlight(element) {
      if (!element?.animate || document.documentElement.classList.contains('reduced-motion') ||
          matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      element.animate([
        { boxShadow: '0 0 9px 3px #ffcf6673, inset 0 0 24px #ffcf666b' },
        { boxShadow: '0 0 0 0 transparent, inset 0 0 0 transparent' }
      ], { id: 'workshop-confirm', duration: 540, easing: 'ease-out' });
    },
    confirmPurchase(coins, placement, slots, artifactId) {
      // The server removes the first matching ID, including for direct drops.
      // Keep gaps only for this exact confirmed offer. Reloads and rerolls
      // supply a fresh array, with no history to infer from the item count.
      const offer = this.state.gameRunShopOffer;
      const index = slots.indexOf(artifactId);
      if (index >= 0 && slots.length <= 5) {
        const next = slots.slice();
        next[index] = null;
        const remaining = next.filter(Boolean);
        if (remaining.length === offer.length && remaining.every((id, i) => id === offer[i])) {
          this.receipt = { offer, slots: next };
        }
      }
      if (this.state.gameRun.player.coins < coins) this.highlight(this.$el.querySelector('.run-hud-coins'));
      if (placement) this.confirmPlacement();
      else this.highlight(this.$refs.storage?.$el.querySelector('.container-item[aria-pressed=true]'));
    },
    confirmPlacement(rowId) {
      // Bags add cells without changing any stat chip.
      for (const row of this.bagRows) {
        if (!rowId || row.bagId !== rowId) continue;
        for (const x of row.enabledCells) {
          this.highlight(this.$el.querySelector(`.artifact-inventory-grid [data-cell-x="${x}"][data-cell-y="${row.row}"]`));
        }
      }
      if (!this.previousStats) return;
      for (const chip of this.statChips()) {
        if (!this.previousStats.has(chip.getAttribute('aria-label'))) this.highlight(chip);
      }
    },
    buy(artifactId) {
      if (!this.state.actionInFlight) {
        this.purchase = { artifactId, previous: new Set(this.storageItems.map(row => row.rowId)) };
      }
      this.$emit('buy-run-item', artifactId);
    },
    updateStorageEdges() {
      const zone = this.$refs.storage?.$el;
      const list = zone?.querySelector('.artifact-container-items');
      if (!list) {
        this.stockOverflow = false;
        return;
      }
      // Compare with the full rail before reserving space for either arrow.
      // Measuring only the reduced viewport would keep both arrows after a sale.
      const style = getComputedStyle(list);
      const gap = parseFloat(style.rowGap);
      const height = list.childElementCount * (list.firstElementChild.offsetHeight + gap) - gap
        + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const available = zone.clientHeight - zone.querySelector('.artifact-container-header').offsetHeight
        - parseFloat(getComputedStyle(zone).rowGap);
      const overflow = height > available;
      if (overflow !== this.stockOverflow) {
        this.stockOverflow = overflow;
        this.$nextTick(this.updateStorageEdges);
        return;
      }
      this.atStart = list.scrollTop <= 1;
      this.atEnd = list.scrollTop >= list.scrollHeight - list.clientHeight - 1;
    },
    // The shared menu cycles through all enabled actions, including hidden ones.
    skipStorageAction(event) {
      if (!this.selectedStorageItem) return;
      const id = event.target.dataset.testid;
      const down = event.key === 'ArrowDown' && id === 'backpack-rotate';
      const up = event.key === 'ArrowUp' && id === 'backpack-auto-place';
      if (!down && !up) return;
      event.stopPropagation();
      event.preventDefault();
      event.currentTarget.querySelector(down ? '[data-testid=backpack-auto-place]' : '[data-testid=backpack-rotate]')?.focus();
    },
    scrollStorage(direction) {
      const list = this.$refs.storage.$el.querySelector('.artifact-container-items');
      if (!list) return;
      list.scrollBy({ top: direction * list.clientHeight });
    }
  },
  computed: {
    // Match BackpackSaleAction visibility so Tab cannot reach covered actions.
    saleVisible() {
      return !!this.interaction.state.dragVisual && this.interaction.canSell() && this.interaction.getSellPrice() != null;
    },
    offerSlots() {
      const offer = this.state.gameRunShopOffer;
      return this.receipt?.offer === offer ? this.receipt.slots : offer;
    },
    canBuyMore() {
      return this.state.gameRunShopOffer?.some(id => {
        const artifact = this.getArtifact(id);
        return artifact && artifact.family !== 'bag' &&
          this.getArtifactPrice(artifact) <= this.state.gameRun.player.coins;
      });
    },
    emptyShop() { return !this.state.gameRunShopOffer?.length; },
    emptyShopHint() {
      const refresh = this.state.gameRun.player.coins >= this.runRefreshCost;
      if (this.state.lang === 'ru') return refresh ? 'Товары закончились. Обнови магазин.' : 'Товары закончились. Не хватает монет на обновление.';
      return refresh ? 'Sold out. Refresh the shop.' : 'Sold out. Not enough coins to refresh.';
    },
    tutorialHero() {
      const id = this.state.gameRun.player.mushroomId ?? this.state.gameRun.mushroomId ?? this.state.bootstrap.activeMushroomId;
      return this.state.bootstrap.mushrooms.find(hero => hero.id === id);
    },
    showGuide() {
      const { dragVisual, busy, contextMenuOpen } = this.interaction.state;
      return this.tutorialStep && !this.menuOpen && !dragVisual && !busy && !contextMenuOpen;
    },
    menuGuide() {
      if (!this.tutorialStep || this.menuOpen || !this.interaction.state.contextMenuOpen ||
          this.interaction.state.dragVisual || this.interaction.state.messageCode || !this.selectedStorageItem) return '';
      const bag = this.selectedStorageItem.family === 'bag';
      if (this.tutorialStep.id !== (bag ? 'place_bag' : 'place_artifact')) return '';
      if (this.state.lang === 'ru') return bag ? 'Расширь рюкзак' : 'Найди свободное место';
      return bag ? 'Expand your backpack' : 'Find a free spot';
    },
    readyStockId() {
      const { selectedId, busy, dragVisual, contextMenuOpen, messageCode } = this.interaction.state;
      if (busy || dragVisual || !this.selectedStorageItem) return null;
      if (contextMenuOpen && messageCode !== 'save_failed') return null;
      return selectedId;
    },
    selectedStorageItem() {
      return this.storageItems.find(row => String(row.rowId) === this.interaction.state.selectedId);
    },
    placingItem() {
      const item = this.selectedStorageItem;
      if (!this.placingId || !item) return null;
      return { name: item.name?.[this.state.lang] || item.name?.en || item.id, image: artifactBitmapPath(item) };
    },
    placingBag() {
      return this.placingId && this.storageItems.some(row => String(row.rowId) === this.placingId && row.family === 'bag');
    },
    placementHint() {
      if (!this.placingId) return '';
      if (this.noRoom) return this.state.lang === 'ru' ? 'Нет места. Освободите клетки' : 'No space. Free some cells';
      if (this.state.lang === 'ru') return this.placingBag ? 'Выберите место вне рюкзака' : 'Выберите свободную клетку';
      return this.placingBag ? 'Choose a space outside the bag' : 'Choose a free cell';
    },
    prepViewState() {
      return shapePrepScreenViewState({
        state: this.state,
        getArtifact: this.getArtifact,
        getArtifactPrice: this.getArtifactPrice,
        columns: BAG_COLUMNS,
        minRows: BAG_ROWS
      });
    },
    bagRows() {
      return this.prepViewState.bagRows;
    },
    totalRows() {
      return this.prepViewState.totalRows;
    },
    runRefreshCost() {
      return this.prepViewState.runRefreshCost;
    }
  },
  template: `
    <core-prep-screen
      :root-class="['prep-screen', 'mushroom-prep-screen', 'workshop', { 'in-stock': selectedStorageItem, 'recover-stock': !selectedStorageItem && ['place_artifact','place_bag'].includes(tutorialStep?.id), 'show-offers': expanded, placing: !!placingId, 'placing-bag': placingBag }]"
      :ready="!!state.bootstrapReady"
      :round-label="t.round"
      :round-number="state.gameRun.currentRound"
      :show-reconnecting="state.gameRun.mode === 'challenge' && state.sseConnected === false"
      :reconnecting-text="t.reconnecting"
    >
      <template #heading>
        <div class="workshop-title">
          <h2>{{ t.workshop }}</h2>
          <workshop-menu @visibility="menuOpen = $event" :t="t" :window-ready="windowReady" :busy="state.actionInFlight"
            @panel="(name, origin) => $emit('panel', name, origin)" @home="$emit('home')" @abandon="$emit('abandon')" />
        </div>
      </template>
      <template #hud>
        <run-hud :desktop="desktop" :state="state" :t="t" />
      </template>

      <template #loadout>
        <span class="storage-divider" aria-hidden="true"></span>
        <div v-if="stockOverflow" class="storage-scroll" data-backpack-context-action>
          <button data-testid="storage-prev" :aria-disabled="atStart" :aria-label="t.storagePrev" @click="scrollStorage(-1)"></button>
          <button data-testid="storage-next" :aria-disabled="atEnd" :aria-label="t.storageNext" @click="scrollStorage(1)"></button>
        </div>
        <storage-zone ref="storage" @scroll.capture="updateStorageEdges"
          :interaction="interaction"
          :state="state"
          :t="t"
          :storage-items="storageItems"
          :get-artifact="getArtifact"
          :format-artifact-bonus="formatArtifactBonus"
          :preferred-orientation="preferredOrientation"
          :fusion-ingredient-row-ids="fusionIngredientRowIds"
          :fusion-candidate-row-ids="fusionCandidateRowIds"
          @auto-place="$emit('auto-place', $event)"
          @container-dragover="$emit('container-dragover', $event)"
          @container-drop="$emit('container-drop', $event)"
        />

        <backpack-interaction-controls @keydown.capture="skipStorageAction" :interaction="interaction"
          :labels="{ ...t.backpackInteraction, storage: state.lang === 'ru' ? 'В запас' : 'To stock' }" :name-for-item="(item) => getArtifact(item.artifactId)?.name?.[state.lang] || getArtifact(item.artifactId)?.name?.en || item.artifactId" />

        <teleport v-if="menuGuide" defer to=".workshop .backpack-interaction-menu">
          <span class="menu-auto-guide" role="status" data-testid="menu-auto-guide">{{ menuGuide }}</span>
        </teleport>

        <backpack-zone :placement-hint="placementHint"
          :interaction="interaction"
          :state="state"
          :t="t"
          :builder-totals="builderTotals"
          :total-rows="totalRows"
          :bag-rows="bagRows"
          :get-artifact="getArtifact"
          :placement-preview-at="placementPreviewAt"
          :fusion-ingredient-row-ids="fusionIngredientRowIds"
          :fusion-candidate-row-ids="fusionCandidateRowIds"
          @unplace="$emit('unplace', $event)"
          @rotate="$emit('rotate', $event)"
          @cell-drop="$emit('cell-drop', $event)"
          @inventory-drag-start="$emit('inventory-drag-start', $event)"
          @drag-end="$emit('drag-end')"
          @deactivate-bag="$emit('deactivate-bag', $event)"
          @rotate-bag="$emit('rotate-bag', $event)"
          @bag-chip-drag-start="$emit('bag-chip-drag-start', $event)"
        />
      </template>

      <template #shop>
        <workshop-tutorial v-if="showGuide"
          :coins="state.gameRun.player.coins" :offers="state.gameRunShopOffer" :expanded="expanded" :busy="state.actionInFlight"
          :hero="tutorialHero" :reduced-motion="state.bootstrap.settings?.reducedMotion"
          :step="tutorialStep" :can-buy-more="canBuyMore" :lang="state.lang" :battle-label="state.gameRun.mode === 'solo' ? t.startBattle : t.ready"
          :placing="!!placingId" :item="placingItem" :selected="selectedStorageItem" :no-room="noRoom"
          @dismiss="$emit('dismiss-step')" @skip="$emit('skip-tutorial')" />
        <div v-if="placingItem && !tutorialStep" class="placement-item">
          <img :src="placingItem.image" alt="">
          <strong>{{ placingItem.name }}</strong>
        </div>
        <p v-if="emptyShop && (desktop || !placingId)" class="empty-offers" role="status">{{ emptyShopHint }}</p>
        <shop-zone ref="refreshArea" v-if="desktop || !placingId" :inert="desktop && saleVisible"
          :placing="!!placingId"
          :slots="desktop && !expanded && !emptyShop ? offerSlots : null"
          :data-backpack-context-action="placingId ? 'placing' : null"
          :state="state"
          :t="t"
          :run-refresh-cost="runRefreshCost"
          :get-artifact="getArtifact"
          :get-artifact-price="getArtifactPrice"
          :preferred-orientation="preferredOrientation"
          :format-artifact-bonus="formatArtifactBonus"
          :fusion-candidate-shop-artifact-ids="fusionCandidateShopArtifactIds"
          @buy-run-item="buy"
          @refresh-shop="$emit('refresh-shop')"
        />
        <teleport v-if="(desktop || !placingId) && !emptyShop" defer to=".workshop .artifact-shop-header strong">
          <button ref="details" type="button" class="offer-toggle" :inert="desktop && saleVisible"
            :data-backpack-context-action="placingId ? 'placing' : null"
            :aria-label="expanded ? t.hideOffers : t.showOffers" :aria-expanded="expanded"
            :class="{ 'tip-hidden': hideViewTip }"
            @focus="hideViewTip = false" @pointermove="hideViewTip = false"
            @keydown.esc="hideViewTip = true" @click="hideViewTip = true; expanded = !expanded">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <path v-if="expanded" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>
              <path v-else d="M4 5h2v2H4zM4 11h2v2H4zM4 17h2v2H4zM10 6h10M10 12h10M10 18h10"/>
            </svg>
          </button>
        </teleport>
      </template>

      <template #actions>
        <div class="workshop-actions">
          <teleport v-if="saleVisible" to=".workshop .prep-shop-column" :disabled="!desktop">
            <backpack-sale-action :interaction="interaction" :labels="t.backpackInteraction" @click.capture.stop.prevent />
          </teleport>
          <div v-if="placingId" class="workshop-placement" :inert="!desktop && saleVisible" data-backpack-context-action>
            <button data-testid="workshop-return" :disabled="interaction.isBusy()" @click="interaction.cancel()">
              <img src="/ui/workshop/shop.svg" alt="">{{ desktop && state.lang === 'ru' ? 'В магазин' : t.shop }}
            </button>
            <button ref="auto" data-testid="workshop-auto" :disabled="interaction.isBusy()"
              :aria-describedby="showGuide && !noRoom ? 'tutorial-body-' + tutorialStep.id : null"
              :aria-label="state.lang === 'ru' ? 'Авторазмещение' : t.backpackInteraction.autoPlace"
              @click="interaction.autoPlace('footer')">
              <img src="/ui/workshop/auto.svg" alt="">{{ state.lang === 'ru' ? 'Авто' : 'Auto' }}
            </button>
          </div>
          <button :inert="!desktop && saleVisible" data-testid="prep-book" data-book-trigger class="recipe-trigger"
            :class="{ 'fusion-available': hasFusionCandidates }" :disabled="!windowReady"
            @click="$emit('panel', 'recipes', $event.currentTarget)">
            <img src="/ui/workshop/book.svg" alt="">{{ t.fieldRecipes }}
          </button>
          <prep-actions :inert="!desktop && saleVisible"
            :state="state"
            :t="state.gameRun.mode === 'solo' ? { ...t, ready: t.startBattle } : t"
            @signal-ready="ready"
            @abandon="$emit('abandon')"
          />
        </div>
      </template>

      <template #overlay>
        <GameDialog v-if="chooseBattle" class="field-dialog reaction-choice"
          :title="state.lang === 'ru' ? 'Режим боя' : 'Battle mode'" :close-label="t.close" @back="chooseBattle = false">
          <div>
            <button type="button" class="primary" data-testid="reaction-auto" @click="battle()">
              {{ state.lang === 'ru' ? 'Автобой' : 'Auto battle' }}
            </button>
            <strong>{{ state.lang === 'ru' ? 'С реакциями · без изменения Elo' : 'Reactions · no Elo change' }}</strong>
            <p>{{ state.lang === 'ru'
              ? 'Когда время замедлится, повтори три стрелки на крестовине или клавиатуре. Уворот снижает урон на 1, усиление добавляет 1. Можно пропустить. Награды и очки сезона сохраняются.'
              : 'When time slows, repeat three arrows on the pad or keyboard. Dodge reduces damage by 1. Power strike adds 1. Skipping is free. Rewards and season points still count.' }}</p>
            <div>
              <button v-for="speed in [1,2]" :key="speed" type="button"
                :data-testid="speed === 2 ? 'reaction-start' : 'reaction-start-1'" @click="battle(speed)">
                {{ state.lang === 'ru' ? 'В бой' : 'Fight' }} · {{ speed }}×
              </button>
            </div>
          </div>
        </GameDialog>
        <fusion-reveal
          v-if="state.fusionRevealQueue?.length"
          :key="state.fusionRevealQueue[0]?.id || state.fusionRevealQueue[0]?.recipeId || state.fusionRevealQueue.length"
          :reveal="state.fusionRevealQueue[0]"
          :state="state"
          :get-artifact="getArtifact"
          @done="$emit('fusion-reveal-complete')"
        />
      </template>
    </core-prep-screen>
  `
};
