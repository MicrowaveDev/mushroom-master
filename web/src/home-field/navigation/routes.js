import { grid, isPlotCell } from '../../../../app/shared/home-base/index.js';
import { contact, inside } from '../../../../app/shared/home-field/geometry.js';

export function clampPoint(p, bounds) {
  return {
    x: Math.max(bounds.x, Math.min(bounds.x + bounds.w, p.x)),
    y: Math.max(bounds.y, Math.min(bounds.y + bounds.h, p.y))
  };
}

export function firstHit(map, a, b) {
  return Math.min(...map.collision.map(rect => contact(a, b, rect)));
}

function inGlade(p) {
  return isPlotCell(Math.floor((p.x - grid.x) / grid.w), Math.floor((p.y - grid.y) / grid.h));
}

// Most taps have line of sight. For a detour, flood the small local grid
// then remove intermediate points only when the full sweep is clear.
export function route(map, start, end) {
  // G2 also has destinations outside the plot, including the dry bank.
  // Plan around its exact trigger, without changing collision or entry
  // detection for steering, deliberate gate taps or leaving a gate.
  const avoid = map.roots === true || (map.camera?.followFrom && (inGlade(start) || inGlade(end)))
    ? map.hotspots.filter(g => !inside(start, g.rect) && !inside(end, g.rect)) : [];
  const crossesGate = (a, b) => avoid.some(g => contact(a, b, g.rect, 0) <= 1);
  const clear = (a, b) => !crossesGate(a, b) && firstHit(map, a, b) > 1;
  const blocked = () => crossesGate(start, end) ? [] : [end];
  if (clear(start, end)) return [end];
  if (!clear(end, end)) return blocked();
  // The reserved row through spawn connects the clearing to the entire
  // east margin. Try its two elbows before flooding around a furnished plot.
  if (map.roots === true && map.camera.followFrom &&
      Math.min(start.y, end.y) <= map.spawn.y && map.spawn.y <= Math.max(start.y, end.y)) {
    for (const x of [end.x, start.x]) {
      const bend = { x, y: map.spawn.y };
      if (clear(start, bend) && clear(bend, end)) return [bend, end];
    }
  }
  const step = 32;
  const queue = [{ x: start.x, y: start.y }];
  const seen = new Set();
  for (const node of queue) {
    if (clear(node, end)) {
      const points = [end];
      for (let p = node; p.parent; p = p.parent) {
        if (!clear(p.parent, points[0])) points.unshift({ x: p.x, y: p.y });
      }
      return points;
    }
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const next = { x: node.x + dx, y: node.y + dy, parent: node };
      const key = next.x + ',' + next.y;
      if (seen.has(key) || !inside(next, map.walkBounds) || !clear(node, next)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return blocked(); // Stop at first contact unless that would enter a gate.
}
