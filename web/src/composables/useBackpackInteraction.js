import { beginAutoPlacement } from './autoPlacementEvents.js';
import { shapeShopItemRows } from '@microwavedev/backpack-game-core/client-view-model';
import { getArtifactPrice } from '../artifacts/grid.js';
import { getBackpackLoadoutRevision, getBackpackItemDimensions } from '@microwavedev/backpack-game-core/modules/loadout';
import { createBackpackInteraction } from '@microwavedev/backpack-game-core/vue/composables';
import { projectLoadoutItems } from './loadout-projection.js';
import { BAG_COLUMNS } from '../constants.js';

// Mushroom's preparation state is split into three buckets; the shared
// interaction controller consumes canonical persisted loadout rows.
export function mushroomBackpackRows(state, getArtifact) {
  const rotation = (id) => state.rotatedBags.find((row) => row.id === id)?.rotation || 0;
  const original = (id) => state.gameRun?.loadoutItems?.find((row) => row.id === id) || {};
  return [
    ...state.activeBags.map((bag) => {
      const artifact = getArtifact(bag.artifactId);
      return { ...original(bag.id), id: bag.id, artifactId: bag.artifactId,
        x: bag.anchorX ?? 0, y: bag.anchorY ?? 0,
        ...getBackpackItemDimensions({ rotated: rotation(bag.id) }, artifact), active: true, rotated: rotation(bag.id) };
    }),
    ...state.builderItems.map((item) => ({ ...original(item.id), ...item })),
    ...state.containerItems.map((slot) => {
      const artifact = getArtifact(slot.artifactId);
      return { ...original(slot.id), id: slot.id, artifactId: slot.artifactId,
        x: -1, y: -1, width: slot.width ?? artifact.width,
        height: slot.height ?? artifact.height,
        active: false, rotated: artifact.family === 'bag' ? rotation(slot.id) : (slot.rotated || 0) };
    })
  ];
}

export function useMushroomBackpackInteraction({ state, interactionState, getArtifact,
  effectiveRows, persistRunLoadout, onCommitted, onSell, getSellPrice, onConflict, onPurchase }) {
  // Core calls commitRows synchronously before its first await. Capture only
  // that call so a later manual save cannot inherit the diagnostic ID.
  let pendingAuto;
  const interaction = createBackpackInteraction({
    ignoreEvent: event => !!event.target?.closest?.('[data-book-trigger], .prep-book'),
    state: interactionState,
    carryBagContents: true,
    getRows: () => mushroomBackpackRows(state, getArtifact),
    getArtifact,
    getShopRows: () => shapeShopItemRows({ offer: state.gameRunShopOffer, getArtifact, getArtifactPrice, availableBudget: state.gameRun?.player?.coins || 0 }),
    onPurchase,
    getSellPrice,
    columns: BAG_COLUMNS,
    getHeight: effectiveRows,
    canInteract: () => !state.actionInFlight,
    isLockedBag: (row) => row.artifactId === 'starter_bag',
    async commitRows(rows) {
      const auto = pendingAuto;
      // Purchase responses add an owned instance to the projected buckets but do
      // not return a full loadout. Existing persisted rows retain authoritative
      // dimensions (bag catalog dimensions may differ from its displayed mask).
      const previousRows = mushroomBackpackRows(state, getArtifact);
      const expectedLoadoutRevision = getBackpackLoadoutRevision(previousRows.map((row) =>
        state.gameRun?.loadoutItems?.find((saved) => saved.id === row.id) || row));
      const previous = { builderItems: state.builderItems, activeBags: state.activeBags,
        containerItems: state.containerItems, rotatedBags: state.rotatedBags };
      const bags = new Set(rows.filter((row) => getArtifact(row.artifactId)?.family === 'bag')
        .map((row) => row.artifactId));
      const projected = projectLoadoutItems(rows, bags, getArtifact);
      Object.assign(state, { builderItems: projected.builderItems, activeBags: projected.activeBags,
        containerItems: projected.containerItems, rotatedBags: projected.rotatedBags });
      state.actionInFlight = true;
      try {
        const saved = await persistRunLoadout({ strict: true, expectedLoadoutRevision, attemptId: auto?.attemptId });
        // A successful HTTP response alone cannot complete a placement.
        // Match the purchased instance, not a sibling with the same catalog ID.
        const confirmedRows = saved?.loadoutItems;
        const placed = rows.find(row => row.x >= 0 && previousRows.some(old => old.id === row.id && old.x < 0));
        if (!Array.isArray(confirmedRows) || saved.id !== state.gameRun.id ||
            (placed && !confirmedRows.some(row => row.id === placed.id && row.artifactId === placed.artifactId &&
              row.x === placed.x && row.y === placed.y && row.rotated === placed.rotated &&
              (!bags.has(placed.artifactId) || row.active)))) {
          Object.assign(state, previous);
          auto?.finish(saved ? 'unconfirmed' : 'not_sent');
          return false;
        }
        const confirmed = projectLoadoutItems(confirmedRows, bags, getArtifact);
        Object.assign(state, { builderItems: confirmed.builderItems, activeBags: confirmed.activeBags,
          containerItems: confirmed.containerItems, rotatedBags: confirmed.rotatedBags });
        Object.assign(state.gameRun, saved);
        state.error = '';
        auto?.finish('confirmed', confirmedRows.find(row => String(row.id) === interactionState.selectedId));
        return true;
      } catch (error) {
        Object.assign(state, previous);
        auto?.finish(error.status ? 'http_error' : 'network_error', null, error.status);
        if (error.status === 409) await onConflict?.();
        return false;
      } finally {
        state.actionInFlight = false;
      }
    },
    onCommitted,
    onSell
  });
  const place = interaction.autoPlace;
  interaction.autoPlace = async (source = 'menu') => {
    let auto;
    try { auto = beginAutoPlacement(state, interaction, source); } catch { /* Optional reporting. */ }
    const blocked = interaction.isBusy();
    try {
      pendingAuto = auto;
      const result = place();
      pendingAuto = null;
      const ok = await result;
      const reason = interactionState.messageCode;
      auto?.finish(ok ? 'unchanged' : !blocked && ['no_space', 'locked'].includes(reason) ? reason : 'blocked');
      return ok;
    } catch (error) {
      auto?.finish('client_error');
      throw error;
    } finally {
      if (pendingAuto === auto) pendingAuto = null;
    }
  };
  return interaction;
}
