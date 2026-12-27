const rows = { down: 0, up: 1, left: 2, right: 3 };

// Six equal holds over 36 of B3's 56 visible pixels. At 80 CSS px tall
// each hold covers 8.57 px, just above the 8 px maximum step at 30 Hz.
const slotDistance = 6;

export function thallaPose(previous, from, walk, view, draftScale, delta, reduced) {
  const { x, y, facing } = walk.foot;
  const row = rows[facing] * 8;
  if (!reduced && draftScale > 0 && walk.target && (x !== from.x || y !== from.y || previous?.phase != null)) {
    // Both endpoints use the same projection. Camera translation drops out
    // and zoom cancels against the visible height (56 * draftScale * zoom).
    const distance = Math.hypot(x - from.x, view.worldY(y) - view.worldY(from.y));
    const phase = ((previous?.phase ?? 0) + distance / (slotDistance * draftScale)) % 6;
    return { frame: row + 2 + Math.floor(phase + 1e-9) % 6, phase, idle: 0 };
  }
  const idle = !reduced && (previous?.frame === row || previous?.frame === row + 1)
    ? previous.idle + delta : 0;
  return { frame: row + Math.floor(idle / 600) % 2, idle };
}
