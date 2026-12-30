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
