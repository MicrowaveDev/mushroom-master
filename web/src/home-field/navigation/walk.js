import { contact, inside } from '../../../../app/shared/home-field/geometry.js';
import { clampPoint, firstHit, route } from './routes.js';

export function createWalk(map, hero, emit) {
  const foot = { ...map.spawn };
  let path = [];
  let pending;
  let occupied;
  let sequence = 0;
  let steering = false;
  let manual = false;

  function cancel(reason) {
    path = [];
    manual = steering = false;
    const previous = pending;
    pending = null;
    if (previous) emit('field-cancel', { requestId: previous.requestId, reason });
  }

  function move(destination, gate, requestId = sequence + 1, direct = false, pressed = false) {
    if (!Number.isSafeInteger(requestId) || requestId <= sequence) return;
    cancel('redirect');
    sequence = requestId;
    pending = { requestId, gate, heroId: hero() };
    // A deliberate repeat after returning from a gate may
    // start inside the trigger, even exactly on its zero-distance target.
    const repeat = map.roots === true || map.trails || (pressed && gate === 'arena');
    if (repeat && gate && map.hotspots.some(h => h.id === gate && inside(foot, h.rect))) {
      occupied = gate;
      const entry = pending;
      pending = null;
      emit('field-entry', entry);
      return;
    }
    // A restored foot can already be on a threshold before the first sweep.
    if (map.roots === true) occupied = map.hotspots.find(h => inside(foot, h.rect))?.id;
    manual = steering = direct;
    path = direct ? [destination] : route(map, foot, clampPoint(destination, map.walkBounds));
  }

  function update(ms, view) {
    if (pending && pending.heroId !== hero()) {
      cancel('hero-change');
      return 0;
    }
    let walked = 0;
    let remaining = ms * 0.24;
    while (path.length && remaining > 0) {
      const { x, y } = path[0];
      const dx = x - foot.x;
      const dy = y - foot.y;
      const distance = Math.hypot(dx, dy);
      if (!distance) {
        path.shift();
        continue;
      }
      // Keep each sweep shorter than the gap between the two gates.
      const band = dy && view ? view.walkBand(foot.y, dy) : null;
      // Face the same projected segment used for speed. Ignore rounding drift at 45°.
      const vertical = Math.abs(dy) * (band?.scale ?? 1);
      foot.facing = Math.abs(dx) > vertical + 1e-8 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      const cost = band ? Math.hypot(dx, dy * band.scale) / distance : 1;
      const toBend = band ? (band.boundary - foot.y) * distance / dy : Infinity;
      const budget = remaining / cost;
      const step = Math.min(distance, budget, 8, toBend);
      const next = step === distance ? { x, y } : {
        x: foot.x + dx * step / distance,
        y: step === toBend ? band.boundary : foot.y + dy * step / distance
      };
      const bounded = clampPoint(next, map.walkBounds);
      const hit = firstHit(map, foot, bounded);
      const fraction = Math.max(0, Math.min(1, hit - 0.0001));
      const start = { x: foot.x, y: foot.y };
      foot.x += (bounded.x - foot.x) * fraction;
      foot.y += (bounded.y - foot.y) * fraction;
      // Sum clipped sweeps in projected world units, including turns within a tick.
      if (ms !== Infinity) walked += Math.hypot(foot.x - start.x, (foot.y - start.y) * (band?.scale ?? 1));
      // A rounded remainder can underflow on the next division and stall a detour forever.
      remaining = step === budget ? 0 : remaining - step * cost;
      if (step === distance) path.shift();

      // A diagonal can clip a corner between frames with both endpoints
      // outside. Sweep only the distance actually walked, without padding.
      const entered = map.hotspots.find(h => h.id !== occupied && contact(start, foot, h.rect, 0) <= 1);
      occupied = map.hotspots.find(h => inside(foot, h.rect))?.id;
      // A targeted walk finishes at the authored approach before the road
      // pauses the scene. On Roots, steering can enter at first contact,
      // but a ground tap or drag near the threshold isn't a portal press.
      if (pending.gate === 'arena') {
        if (!path.length && occupied === 'arena') emit('field-entry', pending);
      } else if (entered && (!pending.gate || pending.gate === entered.id) &&
          (!map.roots || steering || pending.gate)) {
        emit('field-entry', { ...pending, gate: entered.id });
      }
      if (hit <= 1 || bounded.x !== next.x || bounded.y !== next.y) {
        cancel('collision');
        break;
      }
    }
    return walked;
  }

  return {
    foot, move, update, cancel,
    get manual() { return manual; },
    ground(point) {
      move(point);
      manual = true;
    },
    get target() { return path.at(-1) ?? null; },
    get nextId() { return sequence + 1; },
    targetGate({ gate, requestId, pressed }) {
      const h = map.hotspots.find(h => h.id === gate);
      if (h) move(h.approach, gate, requestId, false, pressed);
    },
    steer(dx, dy) {
      if (dx || dy) move({ x: foot.x + dx * 2000, y: foot.y + dy * 2000 }, null, undefined, true);
      else if (steering) path = [];
    }
  };
}
