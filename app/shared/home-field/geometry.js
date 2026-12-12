// Foot-center bounds. Expand solids conservatively by the foot radius on
// both axes, including corners, for both planning and continuous sweeps.
export const radius = 28;

export function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function contact(start, end, rect, padding = radius) {
  let near = 0;
  let far = 1;
  for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
    const delta = end[axis] - start[axis];
    const lo = rect[axis] - padding - start[axis];
    const hi = lo + rect[size] + 2 * padding;
    if (!delta) {
      if (lo > 0 || hi < 0) return Infinity;
      continue;
    }
    near = Math.max(near, (delta > 0 ? lo : hi) / delta);
    far = Math.min(far, (delta > 0 ? hi : lo) / delta);
    if (near > far) return Infinity;
  }
  return near;
}
