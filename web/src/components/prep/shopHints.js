import { prepRefreshCost, shapeShopItemRows } from '@microwavedev/backpack-game-core/client-view-model';

export const shopHints = ['buy_first_item', 'bags_add_space', 'refresh_shop'];

// A refresh can invalidate the active step or one waiting behind it. Leave
// unavailable advice pending without persisting a dismissal. Core can still
// complete the prerequisite on purchase, including a direct drag to the board.
export function syncShopHints(session, state, gs) {
  if (!session.active || state.screen !== 'prep' || !state.gameRun) return;
  const { activeStepId, activePayload, queuedSteps } = session;
  const pending = activeStepId ? [{ stepId: activeStepId, payload: activePayload }, ...queuedSteps] : queuedSteps;
  // A restored run can queue placement behind first-battle advice even
  // when there are no affordable offers left.
  const placement = pending.find(entry => ['place_artifact', 'place_bag'].includes(entry.stepId));
  if (!placement && !pending.some(entry => shopHints.includes(entry.stepId))) return;
  const coins = state.gameRun.player?.coins || 0;
  const offers = shapeShopItemRows({
    offer: state.gameRunShopOffer,
    getArtifact: gs.getArtifact,
    getArtifactPrice: gs.getArtifactPrice,
    availableBudget: coins
  }).filter(row => row.canAfford && !row.unavailable);
  function available({ stepId }) {
    if (stepId === 'buy_first_item') return offers.some(row => !row.isBag);
    if (stepId === 'bags_add_space') return offers.some(row => row.isBag);
    if (stepId === 'refresh_shop') return coins >= prepRefreshCost(state.gameRunRefreshCount);
    return true;
  }
  const next = placement || pending.find(available);
  if ((next?.stepId ?? null) === activeStepId) return;
  session.activeStepId = next?.stepId ?? null;
  session.activePayload = next?.payload ?? null;
  session.queuedSteps = pending.filter(entry => entry !== next);
}
