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

// Most taps have line of sight. For a detour, flood the small local grid
// then remove intermediate points only when the full sweep is clear.
export function route(map, start, end) {
  const clear = (a, b) => firstHit(map, a, b) > 1;
  if (clear(start, end) || !clear(end, end)) return [end];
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
  return [end]; // Unreachable destination stops at first contact.
}
