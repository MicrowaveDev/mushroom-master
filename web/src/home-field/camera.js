// Navigation stays in map coordinates across rotation. Only open grass between
// the arch bases, spawn and foreground is expanded. Sprites stay isotropic.
export function fieldCamera(width, height, area, map, plot) {
  const { x, y, width: w, height: h } = area;
  const center = map.camera.initialTarget.x;
  const gate = map.layers.find(l => l.id === 'objects').objects.find(o => o.hotspotId).y;
  const base = Math.max(...map.collision.filter(c => map.hotspots.some(g => g.id === c.id)).map(c => c.y + c.h));
  const spawn = map.spawn.y;
  const front = map.collision.find(c => c.id === 'fallen_branch').y;
  const portrait = h > w;
  // Frame the whole plot between the safe insets and editor controls.
  const zoom = plot ? Math.min(1, (w - 20) / plot.width, (h - 12) / plot.height) : Math.min(w / 1040, h / 814, portrait ? 0.85 : 1);
  const left = x + w / 2;
  const short = height <= 500 && width >= 440 && h < 280;
  const arch = plot ? y + h / 2 + (gate - plot.y) * zoom : y + Math.max((short ? 20 : 26) + 142 * zoom, h * (portrait ? 0.23 : 0.24));
  const ground = arch + (base - gate) * zoom;
  const feet = plot ? arch + (spawn - gate) * zoom : y + h * (short ? 0.79 : portrait ? 0.64 : 0.68);
  const edge = plot ? arch + (front - gate) * zoom : y + h - (short ? 6 : 12) - (map.walkBounds.y + map.walkBounds.h - front) * zoom;
  const slope = (feet - ground) / (spawn - base);
  const lower = (edge - feet) / (front - spawn);
  const screenY = v => v <= base ? arch + (v - gate) * zoom
    : v <= spawn ? ground + (v - base) * slope
    : v <= front ? feet + (v - spawn) * lower : edge + (v - front) * zoom;
  const invert = p => ({
    x: (p.x - origin.x) / zoom,
    y: p.y <= ground ? base + (p.y - ground) / zoom
      : p.y <= feet ? spawn + (p.y - feet) / slope
      : p.y <= edge ? front + (p.y - edge) / lower : front + (p.y - edge) / zoom
  });
  // Phaser rounds the camera matrix origin even with roundPixels off.
  const origin = { x: left - center * zoom, y: arch - gate * zoom };
  const focus = { x: (Math.round(width / 2) - origin.x) / zoom, y: (Math.round(height / 2) - origin.y) / zoom };
  const initialX = origin.x;
  // Keep the full canvas inside the map on wide displays. On phones the
  // 56-unit verge can be narrower than half a frame. Only repeat grass
  // under the missing half-frame margin, never shrink the walking sprite.
  const right = origin.x + map.world.width * zoom;
  const limit = origin.x + (map.walkBounds.x + map.walkBounds.w) * zoom;
  const travel = plot ? (plot.x - center) * zoom : map.camera.followFrom == null ? 0
    : Math.max(0, right - width, limit + 36 - (portrait ? x + w : width));
  return {
    zoom, area, origin, base, focus, travel,
    follow(footX) {
      if (!travel) return false;
      const shift = Math.min(travel, Math.max(0, footX - map.camera.followFrom) * zoom);
      if (origin.x === initialX - shift) return false;
      origin.x = initialX - shift;
      focus.x = (Math.round(width / 2) - origin.x) / zoom;
      return true;
    },
    worldY: v => (screenY(v) - origin.y) / zoom,
    project: p => ({ x: origin.x + p.x * zoom, y: screenY(p.y) }),
    // A straight map segment has a constant screen scale only up to the
    // next bend of screenY. Measure in projected units before camera zoom.
    walkBand(y, dy) {
      const above = boundary => y < boundary || (y === boundary && dy < 0);
      if (above(base)) return { scale: 1, boundary: dy > 0 ? base : -Infinity };
      if (above(spawn)) return { scale: slope / zoom, boundary: dy > 0 ? spawn : base };
      if (above(front)) return { scale: lower / zoom, boundary: dy > 0 ? front : spawn };
      return { scale: 1, boundary: dy > 0 ? Infinity : front };
    },
    invert,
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
