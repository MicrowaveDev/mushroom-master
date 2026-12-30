// Placement and walking share a projection. Camera travel only translates it:
// the terrain, shadows and walking speed never depend on the current scroll.
export function fieldCamera(width, height, area, map, plot) {
  if (map.roots && !map.camera.followFrom && !plot) {
    // All crops use the same projection bands, inverse and walk costs.
    const reference = fieldCamera(1440, 900, { x: 32, y: 78, width: 1376, height: 662 }, { ...map, roots: false });
    return clearingCamera(width, height, area, map, reference);
  }
  const { x, y, width: w, height: h } = area;
  const center = map.camera.initialTarget.x;
  const levels = !plot && map.camera.gates;
  const gate = levels?.far ?? map.layers.find(l => l.id === 'objects').objects.find(o => o.hotspotId).y;
  const base = levels?.near ?? Math.max(...map.collision.filter(c => map.hotspots.some(g => g.id === c.id)).map(c => c.y + c.h));
  const spawn = map.spawn.y;
  const expanded = map.camera.followFrom != null;
  const limit = map.walkBounds;
  const portrait = h > w;
  const short = height <= 500 && width >= 440 && h < 280;
  const feet = y + h * (short ? 0.79 : portrait ? 0.64 : 0.68);
  // With deep landscape insets let the far sign share the empty space
  // left of the menu. Reserve enough height for two arches and the hero.
  const rise = Math.max(106, feet - y - 48);
  const board = Math.max(0, feet - y - rise);
  // 238 units of far arch, at least 84 between bases and 192 to spawn.
  const zoom = levels ? Math.min(w / 1040, rise / (levels.farHeight + 84 + 192), .82)
    : plot ? Math.max(0.4, Math.min(0.815, w / 800, h / 420))
    : Math.min(w / 1040, h / 814, portrait ? 0.85 : 1);
  // Keep the far sign in the safe frame. Compress the ground between
  // thresholds on shallow screens, never the arch sprites themselves.
  const arch = levels ? Math.min(feet - 36,
    y + Math.max(board + levels.farHeight * zoom, h * .157 + levels.farHeight * zoom / 2))
    : y + Math.max((short ? 20 : 26) + 142 * zoom, h * (portrait ? 0.23 : 0.24));
  const upper = levels ? Math.max(.36, Math.min(1,
    (feet - arch - Math.min(116, h * .235)) / ((base - gate) * zoom))) : 1;
  const slope = plot ? 1 : ((feet - arch) / zoom - (base - gate) * upper) / (spawn - base);
  const spawnY = base + (spawn - base) * slope;
  // Only the original short clearing stretches its last strip to the HUD.
  const front = expanded ? spawn : map.collision.find(c => c.id === 'fallen_branch').y;
  const lower = expanded ? 1 : ((y + h - (short ? 6 : 12) - feet) / zoom -
    (limit.y + limit.h - front)) / (front - spawn);
  const frontY = spawnY + (front - spawn) * lower;
  const worldY = v => v <= base ? base + (v - base) * upper : v <= spawn ? base + (v - base) * slope
    : v <= front ? spawnY + (v - spawn) * lower : frontY + v - front;
  const logicalY = v => v <= base ? base + (v - base) / upper : v <= spawnY ? base + (v - base) / slope
    : v <= frontY ? spawn + (v - spawnY) / lower : front + v - frontY;

  // Cache the union of all camera positions. At maximum pan the last
  // cell stays wholly inside the safe frame, including its focus outline.
  const travel = plot ? Math.max(0, plot.width * zoom - w + 32)
    : expanded ? Math.max(0, x + w / 2 + (map.world.width - center) * zoom - width,
      (limit.x + limit.w - center) * zoom + 36 - w / 2) : 0;
  // Keep the first movement cue and the ground in front of the gates
  // inside the stationary starting shot, even across a phone rotation.
  const margin = Math.min(128 * zoom, Math.max(0, y + h - feet - 12));
  const travelY = plot ? Math.max(0, plot.height * zoom - h + 32)
    : expanded ? (limit.y + limit.h - spawn) * zoom - margin : 0;
  const startX = x + w / 2 - (plot ? plot.x * zoom - travel / 2 : center * zoom);
  const startY = plot ? y + h / 2 - plot.y * zoom + travelY / 2 : arch - worldY(gate) * zoom;
  const origin = { x: startX, y: startY };
  const focus = {};
  // Phaser rounds the camera matrix origin even with roundPixels off.
  function scrollTo(left, top) {
    const nextX = Math.min(startX, Math.max(startX - travel, left));
    const nextY = Math.min(startY, Math.max(startY - travelY, top));
    const changed = nextX !== origin.x || nextY !== origin.y;
    origin.x = nextX;
    origin.y = nextY;
    focus.x = (Math.round(width / 2) - nextX) / zoom;
    focus.y = (Math.round(height / 2) - nextY) / zoom;
    return changed;
  }
  const pan = (dx, dy) => scrollTo(origin.x + dx, origin.y + dy);
  scrollTo(startX, startY);
  const invert = p => ({ x: (p.x - origin.x) / zoom, y: logicalY((p.y - origin.y) / zoom) });
  return {
    zoom, area, origin, base, focus, travel, travelY, pan, worldY, invert,
    center(point) {
      return pan(x + w / 2 - point.x * zoom - origin.x, y + h / 2 - worldY(point.y) * zoom - origin.y);
    },
    follow(footX, footY = spawn, ms = Infinity) {
      if (!expanded || plot) return false;
      // As the last walking lane comes into view, expose the water past the wall.
      const reveal = map.roots ? Math.max(0, footX - (limit.x + limit.w - 480)) * .56 : 0;
      const dx = Math.max(0, footX - map.camera.followFrom + reveal) * zoom;
      const dy = Math.max(0, (footY - spawn) * zoom - margin);
      const ease = map.roots ? 1 - Math.exp(-ms / 80) : 1;
      return scrollTo(approach(origin.x, startX - Math.min(travel, dx), ease),
        approach(origin.y, startY - Math.min(travelY, dy), ease));
    },
    project: p => ({ x: origin.x + p.x * zoom, y: origin.y + worldY(p.y) * zoom }),
    // Measure walking cost only up to the next change of projection.
    walkBand(y, dy) {
      const above = boundary => y < boundary || (y === boundary && dy < 0);
      if (above(base)) return { scale: upper, boundary: dy > 0 ? base : -Infinity };
      if (above(spawn)) return { scale: slope, boundary: dy > 0 ? spawn : base };
      if (above(front)) return { scale: lower, boundary: dy > 0 ? front : spawn };
      return { scale: 1, boundary: dy > 0 ? Infinity : front };
    },
    bounds: b => ({
      x: origin.x + b.x * zoom, y: origin.y + b.y * zoom,
      width: b.width * zoom, height: b.height * zoom
    }),
    fromClient({ clientX, clientY }, rect) {
      return invert({
        x: (clientX - rect.left) * width / rect.width,
        y: (clientY - rect.top) * height / rect.height
      });
    }
  };
}

function approach(value, target, ease) {
  return ease === 1 || Math.abs(target - value) < .02 ? target : value + (target - value) * ease;
}

function clearingCamera(width, height, area, map, reference) {
  const { x, y, width: w, height: h } = area;
  const { spawn, walkBounds: limit } = map;
  const cx = x + w / 2;
  const portrait = h > w;
  const scale = Math.min(1, w / 320, h / (portrait ? 560 : 662));
  const zoom = reference.zoom * scale;
  const spawnY = reference.worldY(spawn.y);
  // A portrait crop keeps the mushroom and the eastern threshold in sight.
  const bias = Math.min(97 * scale, Math.max(0, (1040 * scale - w) / 2));
  const feet = portrait ? Math.min(y + h - 90 * scale, height / 2 + 168.16 * scale) : y + h * .68;
  const startX = cx - bias - spawn.x * zoom;
  const startY = feet - spawnY * zoom;
  const overview = Math.min(.79, w / (1160 * zoom));
  const wideX = cx - spawn.x * zoom * overview;
  const wideY = y + h / 2 + 120 * scale * overview - spawnY * zoom * overview;
  const origin = {};
  const focus = {};
  const dead = Math.max(0, w / 2 - 200 * scale - bias);
  function targetX(px) {
    const d = (px - spawn.x) * zoom;
    // Release the initial bias gradually, centering the hero near either edge.
    const offset = bias * Math.max(0, 1 - Math.abs(d) / (310 * scale));
    return cx - spawn.x * zoom - offset - Math.sign(d) * Math.max(0, Math.abs(d) - dead);
  }
  function targetY(py) {
    const d = (reference.worldY(py) - spawnY) * zoom;
    return startY - Math.max(d - (y + h - feet - 42 * scale), Math.min(0, d + feet - y - 130 * scale));
  }
  // Union of the overview and both extremes of travel, in gameplay pixels.
  const left = Math.max(targetX(limit.x), wideX / overview, startX);
  const top = Math.max(targetY(limit.y), wideY / overview, startY);
  const right = Math.max(width - targetX(limit.x + limit.w), (width - wideX) / overview, width - startX);
  const bottom = Math.max(height - targetY(limit.y + limit.h), (height - wideY) / overview, height - startY);
  const view = {
    area, origin, focus, zoom, base: reference.base, worldY: reference.worldY, walkBand: reference.walkBand,
    reference, scale, travel: left + right - width, travelY: top + bottom - height,
    cache: { x: left, y: top },
    arrive(t) {
      this.scale = scale * (overview + (1 - overview) * t);
      this.zoom = reference.zoom * this.scale;
      place(wideX + (startX - wideX) * t, wideY + (startY - wideY) * t);
    },
    follow(px, py = spawn.y, ms = Infinity) {
      const ease = 1 - Math.exp(-ms / 85);
      return place(approach(origin.x, targetX(px), ease), approach(origin.y, targetY(py), ease));
    },
    project: p => ({ x: origin.x + p.x * view.zoom, y: origin.y + reference.worldY(p.y) * view.zoom }),
    bounds: b => ({ x: origin.x + b.x * view.zoom, y: origin.y + b.y * view.zoom,
      width: b.width * view.zoom, height: b.height * view.zoom }),
    invert: p => reference.invert({
      x: reference.origin.x + (p.x - origin.x) / view.scale,
      y: reference.origin.y + (p.y - origin.y) / view.scale
    }),
    fromClient(event, rect) {
      return this.invert({ x: (event.clientX - rect.left) * width / rect.width,
        y: (event.clientY - rect.top) * height / rect.height });
    }
  };
  function place(left, top) {
    const changed = origin.x !== left || origin.y !== top;
    origin.x = left;
    origin.y = top;
    focus.x = (Math.round(width / 2) - left) / view.zoom;
    focus.y = (Math.round(height / 2) - top) / view.zoom;
    return changed;
  }
  place(startX, startY);
  return view;
}
