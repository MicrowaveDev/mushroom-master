import { grid } from '../../../app/shared/home-base/index.js';
import { extendGrass } from './estate.js';

// Apply after the optional estate and Forest Edge transforms. Never move a
// saved plot cell or mutate the manifest used by the original field.
export function rootsMap(field) {
  const map = structuredClone(field);
  map.roots = true;
  const wall = id => map.collision.find(c => c.id === id);
  const layer = map.layers.find(l => l.id === 'objects');
  const east = wall('rightMushrooms');
  const bounds = map.walkBounds;
  if (map.camera.followFrom) {
    // One extra walking lane and a terrain column beyond the bank.
    bounds.w += grid.w;
    map.world.width += map.world.tileSize;
    extendGrass(map, field.world);
    wall('topForest').w = wall('bottomEdge').w = map.world.width;

    // The old fork hedge stood directly between the mushroom and Arena.
    map.collision = map.collision.filter(c => c.id !== 'fork');
    layer.objects = layer.objects.filter(o => !o.id.startsWith('fork-'));
    for (const prop of layer.objects) {
      if (prop.id === 'amber-east' || prop.id === 'mushroom_cluster_violet_1') prop.x += grid.w;
    }
  } else {
    // G3-B uses integral collision geometry. Preserve subpixel art alignment
    // separately so the map still passes the same schema as the source.
    bounds.x -= 166;
    bounds.w += 332;
    wall('leftMushrooms').w = bounds.x - 32;
    for (const gate of layer.objects.filter(o => o.hotspotId)) {
      const offset = (gate.x - map.spawn.x) * .26;
      const shift = Math.round(offset);
      gate.artX = gate.x + offset;
      gate.scale = .86 * 1.17;
      gate.x += shift;
      wall(gate.id).x += shift;
      const target = map.hotspots.find(t => t.id === gate.id);
      target.rect.x += shift;
      target.approach.x += shift;
    }
    // The painted rim replaces these props. Their old invisible solids
    // would otherwise block the newly exposed lanes.
    map.collision = map.collision.filter(c => !['bush_dark_bottom_left', 'bush_dark_bottom_right',
      'mushroom_cluster_amber_1', 'mushroom_cluster_violet_1'].includes(c.id));
    // The short camera uses fallen_branch.y as its last projection bend.
    // Move the whole foreground to the bottom rim, including its solids.
    const bottom = wall('bottomEdge').y;
    for (const id of ['fallen_branch', 'mushroom_cap_red_1', 'bush_light_bottom_center']) {
      const solid = wall(id);
      layer.objects.find(o => o.id === id).y += bottom - solid.y;
      solid.y = bottom;
    }
    bounds.h = bottom - 32 - bounds.y;
  }
  east.x = bounds.x + bounds.w + 32;
  east.w = map.world.width - east.x;
  return map;
}
