import { placementGeometry } from '../../../app/shared/home-base/index.js';

// FIELD-3. Modify only a fresh estateMap, before the ordinary schema and
// straight-approach checks. The foot of each arch owns the entire projection.
export function forestEdge(map) {
  const objects = map.layers.find(l => l.id === 'objects').objects;
  function gate(id, x, y, scale, halfHeight, width, approach) {
    const base = y + halfHeight;
    Object.assign(objects.find(o => o.id === id), { x, y, scale, base, board: 'forest-board' });
    Object.assign(map.collision.find(c => c.id === id), {
      x: x - width / 2, y: y - halfHeight, w: width, h: halfHeight * 2
    });
    Object.assign(map.hotspots.find(h => h.id === id), {
      approach: { x, y: approach }, rect: { x: x - 80, y: base + 32, w: 160, h: 72 }
    });
    return { base, height: halfHeight * 2 };
  }
  const far = gate('journey', 606, 205, .76, 119, 264, 404);
  const near = gate('arena', 1160, 415, .86, 141, 312, 616);
  map.camera.gates = { far: far.base, near: near.base, farHeight: far.height };
  map.camera.followFrom = 1240;
  map.spawn.facing = 'left';

  // Pin the visible plant feet (not the transparent sprite margins) at
  // these points. Leave a direct line to both portals and a clear east lane.
  const source = id => objects.find(o => o.id === id);
  function plant(id, x, y, size, from = id) {
    const assetId = source(from).assetId;
    if (from !== id) objects.push({ id, assetId });
    Object.assign(source(id), { x, y, size, planted: true });
  }
  plant('bush_dark_bottom_left', 534, 1140, 320);
  plant('bush_light_bottom_center', 740, 1114, 254);
  plant('bush_dark_bottom_right', 700, 1226, 282);
  plant('fallen_branch', 970, 1176, 175);
  plant('mushroom_cluster_amber_1', 1005, 1164, 112);
  plant('mushroom_cap_red_1', 488, 688, 98);
  plant('sprout_left_mid', 640, 631, 78);
  plant('sprout_right_mid', 1244, 675, 74);
  plant('grove-back', 866, 492, 218, 'bush_dark_bottom_left');
  plant('grove-sun', 934, 518, 170, 'bush_light_bottom_center');
  plant('grove-front', 818, 544, 166, 'bush_dark_bottom_left');
  plant('grove-amber', 720, 541, 115, 'mushroom_cluster_amber_1');
  plant('fork-sun', 1100, 715, 166, 'bush_light_bottom_center');
  plant('fork-shade', 1160, 714, 205, 'bush_dark_bottom_left');
  plant('fork-cap', 1090, 725, 80, 'mushroom_cap_red_1');
  Object.assign(source('cap-west'), { x: 409, y: 1450 });
  plant('west-leaves', 420, 470, 175, 'bush_light_bottom_center');
  Object.assign(map.collision.find(c => c.id === 'fallen_branch'), { x: 467, y: 1032, w: 590, h: 194 });
  map.collision.push(
    { id: 'grove', x: 789, y: 431, w: 205, h: 103 },
    { id: 'fork', x: 1090, y: 702, w: 142, h: 16 }
  );

  // The yard A landmark is part of the landscape. Moving or storing a
  // furnishing in the editor must not repaint the walkable terrain.
  const lamp = placementGeometry({ objectId: 'mushroom_lantern', col: 6, row: 4 }).anchor;
  map.trails = {
    common: [[790, 742, 778, 703, 810, 673]],
    arena: [[867, 625, 994, 647, 1077, 617], [1131, 597, 1171, 573, 1160, near.base]],
    journey: [[844, 629, 698, 600, 649, 563], [589, 440, 634, 390, 606, far.base]],
    yard: [[1043, 829, 1158, 765, 1244, 751], [1342, 737, 1455, 725, 1550, 736],
      [1674, 750, 1696, 809, 1680, 955], [1668, 1064, 1652, 1146, lamp.x, lamp.y]]
  };
  return map;
}
