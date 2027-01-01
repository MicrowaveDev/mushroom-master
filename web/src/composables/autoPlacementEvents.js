// Take the snapshot before core projects optimistic rows. The selected index
// distinguishes identical purchases without sending persistent item IDs.
export function beginAutoPlacement(state, interaction, source) {
  if (!state.sessionKey || !state.gameRun) return null;
  const session = state.sessionKey;
  const gameRunId = state.gameRun.id;
  const attemptId = globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const common = { attemptId, source, round: state.gameRun.currentRound };
  function send(event, data) {
    try {
      fetch('/api/client-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Key': session },
        body: JSON.stringify({ event, gameRunId, detail: { ...common, ...data } }),
        keepalive: true
      }).catch(() => {});
    } catch { /* Diagnostics must never delay or cancel a move. */ }
  }
  const all = interaction.getRows();
  const item = interaction.getSelectedItem();
  const snapshot = all.slice(0, 256);
  if (item && !snapshot.some(row => row.id === item.id)) snapshot[255] = item;
  const selected = snapshot.findIndex(row => row.id === item?.id);
  if (selected >= 0) snapshot[selected] = item;
  const rows = snapshot.map(row => [row.artifactId, row.x, row.y, row.width, row.height, row.rotated || 0, Number(!!row.active)]);
  send('auto_start', { rows, selected, truncated: all.length > snapshot.length });
  let finished = false;
  return {
    attemptId,
    finish(outcome, placement, status) {
      if (finished) return;
      finished = true;
      send('auto_result', { outcome, status, x: placement?.x, y: placement?.y, rotated: placement?.rotated });
    }
  };
}
