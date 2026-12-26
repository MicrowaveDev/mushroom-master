import { illustrations } from '../home-field/FieldWindow.js';
import { BAG_COLUMNS, BAG_ROWS } from '../constants.js';
import { shapePrepScreenViewState } from '@microwavedev/backpack-game-core/client-view-model';
import { BackpackInteractionControls, PrepScreen as CorePrepScreen } from '@microwavedev/backpack-game-core/vue/components';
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
    'tutorialStep', 'workshop', 'windowReady', 'hasFusionCandidates', 'state', 't', 'interaction', 'storageItems', 'builderTotals',
    'renderArtifactFigure', 'getArtifact', 'formatArtifactBonus',
    'preferredOrientation', 'getArtifactPrice', 'effectiveRows', 'placementPreviewAt',
    'fusionIngredientRowIds', 'fusionCandidateRowIds', 'fusionCandidateShopArtifactIds'
  ],
  emits: [
    'dismiss-step', 'skip-tutorial', 'panel', 'auto-place', 'container-drag-start', 'drag-end',
    'container-dragover', 'container-drop',
    'unplace', 'rotate', 'cell-drop', 'inventory-drag-start',
    'buy-run-item', 'refresh-shop',
    'sell-dragover', 'sell-dragleave', 'sell-drop',
    'signal-ready', 'abandon', 'deactivate-bag', 'rotate-bag', 'bag-chip-drag-start',
    'fusion-reveal-complete'
  ],
  components: {
    CorePrepScreen,
    BackpackInteractionControls,
    WorkshopMenu,
    WorkshopTutorial,
    RunHud,
    StorageZone,
    BackpackZone,
    ShopZone,
    PrepActions,
    FusionReveal
  },
  data: () => ({ illustrations, menuOpen: false, expanded: false, purchase: null, placingId: null, noRoom: false }),
  watch: {
    'state.actionInFlight'(busy) {
      if (busy || !this.purchase) return;
      const { artifactId, previous } = this.purchase;
      this.purchase = null;
      const item = this.storageItems.find(row => row.id === artifactId && !previous.has(row.rowId));
      if (!this.workshop || !item || !this.interaction.select(item.rowId)) return;
      // Same selection as Move in the shared controller. No second transaction.
      this.interaction.state.contextMenuOpen = false;
      this.placingId = String(item.rowId);
      this.suggestPlacement();
      this.expanded = false;
      this.$nextTick(() => {
        this.$refs.storage?.$el.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        this.$refs.auto?.focus();
      });
    },
    'interaction.state.selectedId'(id) {
      if (!this.placingId || id === this.placingId) return;
      this.placingId = null;
      this.$nextTick(() => {
        if (document.activeElement === document.body) this.$refs.details?.focus();
      });
    }
  },
  methods: {
    suggestPlacement() {
      this.noRoom = false;
      // Follow autoPlace's row-major order without committing the move.
      for (let y = 0; y < this.totalRows; y++) {
        for (let x = 0; x < BAG_COLUMNS; x++) {
          if (this.interaction.previewAt({ x, y })?.valid) return;
        }
      }
      this.noRoom = true;
      this.interaction.state.preview = null;
    },
    buy(artifactId) {
      if (this.workshop && !this.state.actionInFlight) {
        this.purchase = { artifactId, previous: new Set(this.storageItems.map(row => row.rowId)) };
      }
      this.$emit('buy-run-item', artifactId);
    },
    scrollStorage(direction) {
      const list = this.$refs.storage.$el.querySelector('.artifact-container-items');
      if (!list) return;
      const vertical = getComputedStyle(list).flexDirection === 'column';
      list.scrollBy(vertical ? { top: direction * list.clientHeight } : { left: direction * list.clientWidth });
    }
  },
  computed: {
    selectedStorageItem() {
      return this.storageItems.find(row => String(row.rowId) === this.interaction.state.selectedId);
    },
    placingBag() {
      return this.placingId && this.storageItems.some(row => String(row.rowId) === this.placingId && row.family === 'bag');
    },
    placementHint() {
      if (!this.placingId) return '';
      if (!this.interaction.state.preview && this.noRoom) return this.state.lang === 'ru' ? 'Нет места. Освободите клетки' : 'No space. Free some cells';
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
    },
    runSellPriceLabel() {
      return this.prepViewState.runSellPriceLabel;
    }
  },
  template: `
    <core-prep-screen
      :root-class="['prep-screen', 'mushroom-prep-screen', { workshop, 'learning-loadout': workshop && (placingId || ['buy_first_item','place_artifact','place_bag'].includes(tutorialStep?.id)), 'show-offers': expanded, placing: !!placingId, 'placing-bag': placingBag }]"
      :ready="!!state.bootstrapReady"
      :round-label="t.round"
      :round-number="state.gameRun.currentRound"
      :show-reconnecting="state.gameRun.mode === 'challenge' && state.sseConnected === false"
      :reconnecting-text="t.reconnecting"
    >
      <template v-if="workshop" #heading>
        <div class="workshop-title">
          <h2>{{ t.workshop }}</h2>
          <workshop-menu @visibility="menuOpen = $event" :t="t" :window-ready="windowReady" :busy="state.actionInFlight"
            @panel="(name, origin) => $emit('panel', name, origin)" @abandon="$emit('abandon')" />
        </div>
        <strong class="run-round-heading">{{ t.round }} {{ state.gameRun.currentRound }}</strong>
      </template>
      <template #hud>
        <run-hud :workshop="workshop" :state="state" :t="t" :interaction="interaction" />
      </template>

      <template #loadout>
        <div v-if="workshop && storageItems.length > 1" class="storage-scroll" data-backpack-context-action>
          <button data-testid="storage-prev" :aria-label="t.storagePrev" @click="scrollStorage(-1)">‹</button>
          <button data-testid="storage-next" :aria-label="t.storageNext" @click="scrollStorage(1)">›</button>
        </div>
        <storage-zone ref="storage" :workshop="workshop"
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

        <backpack-interaction-controls :interaction="interaction" :labels="t.backpackInteraction" :name-for-item="(item) => getArtifact(item.artifactId)?.name?.[state.lang] || getArtifact(item.artifactId)?.name?.en || item.artifactId" />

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
        <workshop-tutorial v-if="tutorialStep && !menuOpen" :step="tutorialStep" :lang="state.lang"
          :placing="!!placingId" :selected="selectedStorageItem" :no-room="noRoom"
          @dismiss="$emit('dismiss-step')" @skip="$emit('skip-tutorial')" />
        <div v-if="placingId" class="workshop-placement" data-backpack-context-action>
          <button ref="auto" data-testid="workshop-auto" :disabled="interaction.isBusy()"
            @click="interaction.autoPlace()">{{ state.lang === 'ru' ? 'Авторазмещение' : t.backpackInteraction.autoPlace }}</button>
          <button data-testid="workshop-return" :disabled="interaction.isBusy()"
            @click="interaction.cancel()">{{ state.lang === 'ru' ? 'В магазин' : 'Back to shop' }}</button>
        </div>
        <button v-if="workshop && !placingId" ref="details" class="offer-toggle" :aria-expanded="expanded" @click="expanded = !expanded">
          {{ expanded ? t.hideOffers : t.showOffers }}
        </button>
        <shop-zone v-if="!placingId" :workshop="workshop"
          :state="state"
          :t="t"
          :run-refresh-cost="runRefreshCost"
          :run-sell-price-label="runSellPriceLabel"
          :get-artifact="getArtifact"
          :get-artifact-price="getArtifactPrice"
          :preferred-orientation="preferredOrientation"
          :format-artifact-bonus="formatArtifactBonus"
          :fusion-candidate-shop-artifact-ids="fusionCandidateShopArtifactIds"
          @buy-run-item="buy"
          @refresh-shop="$emit('refresh-shop')"
          @sell-dragover="$emit('sell-dragover', $event)"
          @sell-dragleave="$emit('sell-dragleave')"
          @sell-drop="$emit('sell-drop', $event)"
        />
      </template>

      <template #actions>
        <prep-actions v-if="!workshop" :state="state" :t="t"
          @signal-ready="$emit('signal-ready')" @abandon="$emit('abandon')" />
        <div v-else class="workshop-actions">
          <button data-testid="prep-book" data-book-trigger class="recipe-trigger"
            :class="{ 'fusion-available': hasFusionCandidates }" :disabled="!windowReady"
            @click="$emit('panel', 'recipes', $event.currentTarget)">
            <img :src="illustrations.recipes" alt="">{{ t.fieldRecipes }}
          </button>
          <prep-actions
            :state="state"
            :t="t"
            @signal-ready="$emit('signal-ready')"
            @abandon="$emit('abandon')"
          />
        </div>
      </template>

      <template #overlay>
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
