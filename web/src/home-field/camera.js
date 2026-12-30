// Placement and walking share a projection. Camera travel only translates it:
// the terrain, shadows and walking speed never depend on the current scroll.
export function fieldCamera(width, height, area, map, plot) {
  const { x, y, width: w, height: h } = area;
  // Reveal the bank in the initial portrait frame while keeping both arches
  // inside the play area. No extra offset in the editor or the scrolling plot.
  const shore = map.roots && !map.camera.followFrom && h > w;
  const center = map.camera.initialTarget.x + (shore ? 58 : 0);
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
    : Math.min(w / (shore ? 1160 : 1040), h / 814, portrait ? 0.85 : 1);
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
    follow(footX, footY = spawn) {
      if (!expanded || plot) return false;
      // As the last walking lane comes into view, expose the water past the wall.
      const reveal = map.roots ? Math.max(0, footX - (limit.x + limit.w - 480)) * .56 : 0;
      const dx = Math.max(0, footX - map.camera.followFrom + reveal) * zoom;
      const dy = Math.max(0, (footY - spawn) * zoom - margin);
      return scrollTo(startX - dx, startY - dy);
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
