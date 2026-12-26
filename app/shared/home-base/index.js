import { contact } from '../home-field/geometry.js';

export const mapVersion = 2;
export const grid = Object.freeze({ x: 608, y: 400, cols: 12, rows: 10, w: 144, h: 144 });
const single = Object.freeze({ cols: 1, rows: 1 });
const freeIds = ['mushroom_lantern', 'mushroom_house'];

// Node validates the isolated simulator too. Ordinary browser builds only
// need the two pilot definitions. A definition never confers ownership.
const mode = import.meta.env?.MODE;
export const catalog = Object.freeze({
  mushroom_lantern: single,
  mushroom_house: Object.freeze({ cols: 2, rows: 2 }),
  ...(!mode || mode === 'home-field-test' ? {
    oyster_bench: single,
    velvet_spore_mat: Object.freeze({ ...single, walkable: true }),
    // Inert blockers for the four-sided enclosure regression only.
    test_fence_left: single,
    test_fence_right: single
  } : {})
});

// The two gates and spawn stay west of the upper wing. Row 2 reserves
// a full-width return lane to the eastern and southern walking margins.
export function isPlotCell(col, row) {
  return Number.isInteger(col) && Number.isInteger(row) &&
    col >= 0 && col < grid.cols && row >= 0 && row < grid.rows &&
    row !== 2 && (col >= 6 || row >= 7);
}

export function footprint(id) {
  return Object.hasOwn(catalog, id) ? catalog[id] : single;
}

function known(id) {
  return typeof id === 'string' && Object.hasOwn(catalog, id);
}

export function availableObjects({ level, placements, owned = [] }) {
  if (level !== 1 || !Array.isArray(owned)) return [];
  return [...freeIds, ...owned].filter(id => !placements.some(p => p.objectId === id));
}

// The rectangle describes occupied land even for a walkable ground cover.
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

const solid = p => !footprint(p.objectId).walkable;

export function withHomeBase(map, placements) {
  const walls = placements.filter(solid).map(p => placementGeometry(p).collision);
  return { ...map, collision: [...map.collision, ...walls] };
}

export function covers(p, { col, row }) {
  const { cols, rows } = footprint(p.objectId);
  return col >= p.col && col < p.col + cols && row >= p.row && row < p.row + rows;
}

function heroError(placements, hero) {
  if (placements.some(p => solid(p) && contact(hero, hero, placementGeometry(p).collision) <= 1)) return 'hero';
  return hasExit(placements, Math.floor((hero.x - grid.x) / grid.w),
    Math.floor((hero.y - grid.y) / grid.h)) ? null : 'trapped';
}

export function blocksHero(placements, hero) {
  return !!heroError(placements, hero);
}

// A 144-unit cell has room for the 28-unit foot. Adjacent open centres
// connect, diagonal corners do not. The west fork, row 2 and east/south
// margins are permanently clear. The northern edge is forest.
// Only check connectivity to a return lane, never plan a walk here.
function hasExit(placements, startCol, startRow) {
  const seen = new Set();
  const pending = [[startCol, startRow]];
  for (const [col, row] of pending) {
    if (row < 0) continue;
    if (!isPlotCell(col, row)) return true;
    const index = row * grid.cols + col;
    if (seen.has(index)) continue;
    seen.add(index);
    if (placements.some(p => solid(p) && covers(p, { col, row }))) continue;
    pending.push([col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]);
  }
  return false;
}

// Pass the proposed full list, replacing the moved object in place.
// Only the client knows the current foot position. Older local studies
// pass one confirmed ID instead of an array.
export function placementError(placements, hero, owned = []) {
  const ids = new Set(freeIds.concat(owned));
  if (!Array.isArray(placements) || placements.length > ids.size) return 'invalid_list';
  const occupied = [];
  let house;
  for (const p of placements) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 3 ||
        !known(p.objectId) || !ids.has(p.objectId)) return 'invalid_object';
    const { objectId, col, row } = p;
    if (occupied.some(r => r.id === objectId)) return 'duplicate';
    const { cols, rows } = footprint(objectId);
    if (!Number.isInteger(col) || !Number.isInteger(row)) return 'outside_grid';
    for (let dx = 0; dx < cols; dx++) {
      for (let dy = 0; dy < rows; dy++) {
        if (!isPlotCell(col + dx, row + dy)) return 'outside_grid';
      }
    }
    const { collision: r, door } = placementGeometry(p);
    if (occupied.some(a => a.x < r.x + r.w && r.x < a.x + a.w &&
        a.y < r.y + r.h && r.y < a.y + a.h)) return 'overlap';
    if (door) house = p;
    occupied.push(r);
  }
  if (house) {
    // Reserve both doorway cells per 15-B3, even for ground cover.
    const { door } = placementGeometry(house);
    if (occupied.some(r => contact(door, door, r) <= 1) || !hasExit(placements, house.col, house.row + 2)) return 'blocked_path';
  }
  return hero ? heroError(placements, hero) : null;
}

export function validHomeBase(state) {
  const owned = state && Object.hasOwn(state, 'owned') ? state.owned : [];
  return state?.mapVersion === mapVersion && Number.isSafeInteger(state.revision) && state.revision >= 0 &&
    typeof state.introduced === 'boolean' && (state.level === 0 || state.level === 1) &&
    Array.isArray(owned) && owned.every(id => known(id) && !freeIds.includes(id)) && new Set(owned).size === owned.length &&
    (!state.offer || (known(state.offer.id) && state.offer.owned === owned.includes(state.offer.id))) &&
    placementError(state.placements, null, owned) === null && (!state.placements.length || state.introduced);
}
