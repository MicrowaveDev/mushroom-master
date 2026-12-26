import { contact } from '../home-field/geometry.js';

export const mapVersion = 2;
export const grid = Object.freeze({ x: 608, y: 400, cols: 12, rows: 10, w: 144, h: 144 });
export const catalog = Object.freeze({
  mushroom_lantern: Object.freeze({ cols: 1, rows: 1 }),
  mushroom_house: Object.freeze({ cols: 2, rows: 2 })
});
const ids = Object.keys(catalog);

// The two gates and spawn stay west of the upper wing. Row 2 reserves
// a full-width return lane to the eastern and southern walking margins.
export function isPlotCell(col, row) {
  return Number.isInteger(col) && Number.isInteger(row) &&
    col >= 0 && col < grid.cols && row >= 0 && row < grid.rows &&
    row !== 2 && (col >= 6 || row >= 7);
}

// An optional single-cell decoration. Only the server supplies ownership.
export function footprint(id) {
  return catalog[id] ?? { cols: 1, rows: 1 };
}

export function availableObjects({ level, placements, offer }) {
  const stock = offer?.owned ? [...ids, offer.id] : ids;
  return level === 1 ? stock.filter(id => !placements.some(p => p.objectId === id)) : [];
}

// World coordinates. Both pilot objects block their entire footprint.
export function placementGeometry({ objectId, col, row }) {
  const { cols, rows } = footprint(objectId);
  const x = grid.x + col * grid.w;
  const y = grid.y + row * grid.h;
  const w = cols * grid.w;
  const h = rows * grid.h;
  const anchor = { x: x + w / 2, y: y + h };
  return {
    collision: { id: objectId, x, y, w, h },
    anchor,
    door: objectId === 'mushroom_house' ? { x: anchor.x, y: anchor.y + grid.h / 2 } : null
  };
}

export function withHomeBase(map, placements) {
  return { ...map, collision: [...map.collision, ...placements.map(p => placementGeometry(p).collision)] };
}

export function blocksHero(placements, hero) {
  return placements.some(p => contact(hero, hero, placementGeometry(p).collision) <= 1);
}

// Pass the proposed full list, replacing the moved object in place.
// Only the client knows the current foot position.
export function placementError(placements, hero, extra) {
  if (!Array.isArray(placements) || placements.length > ids.length + (extra ? 1 : 0)) return 'invalid_list';
  const walls = [];
  let entrance;
  for (const p of placements) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 3 ||
        (!ids.includes(p.objectId) && (!extra || p.objectId !== extra))) return 'invalid_object';
    const { objectId, col, row } = p;
    if (walls.some(r => r.id === objectId)) return 'duplicate';
    const { cols, rows } = footprint(objectId);
    if (!Number.isInteger(col) || !Number.isInteger(row)) return 'outside_grid';
    for (let dx = 0; dx < cols; dx++) {
      for (let dy = 0; dy < rows; dy++) {
        if (!isPlotCell(col + dx, row + dy)) return 'outside_grid';
      }
    }
    const { collision: r, door } = placementGeometry(p);
    if (walls.some(a => a.x < r.x + r.w && r.x < a.x + a.w &&
        a.y < r.y + r.h && r.y < a.y + a.h)) return 'overlap';
    if (door) entrance = door;
    if (hero && contact(hero, hero, r) <= 1) return 'hero';
    walls.push(r);
  }
  // The door is on the seam between two cells. Check both sides with
  // the same swept foot radius as walking, regardless of placement order.
  if (entrance && walls.some(wall => contact(entrance, entrance, wall) <= 1)) return 'blocked_path';
  return null;
}

export function validHomeBase(state) {
  return state?.mapVersion === mapVersion && Number.isSafeInteger(state.revision) && state.revision >= 0 &&
    typeof state.introduced === 'boolean' && (state.level === 0 || state.level === 1) &&
    placementError(state.placements, null, state.offer?.owned && state.offer.id) === null && (!state.placements.length || state.introduced);
}
