// The locked clearing and the preview still use the seven-column manifest.
// Only the unlocked glade has the second path below the original spawn.
export function estateMap(field) {
  const map = structuredClone(field);
  const arena = map.hotspots.find(h => h.id === 'arena').rect;
  map.camera.followFrom = arena.x + arena.w;
  map.world.width = map.world.height = 2560;
  map.walkBounds = { x: 480, y: 400, w: 2408 - 480, h: 1912 - 400 };
  extendGrass(map, field.world);

  const layer = map.layers.find(l => l.id === 'objects');
  const assets = new Map(layer.objects.map(o => [o.id, o.assetId]));
  layer.objects = layer.objects.filter(o => o.hotspotId);
  // Positions are the bases of full, untrimmed prop images. The copse
  // occupies one solid, leaving both forks and the west passage clear.
  for (const [id, x, y, size, source = id] of [
    ['bush_dark_bottom_left', 685, 1130, 330],
    ['bush_light_bottom_center', 920, 1120, 270],
    ['bush_dark_bottom_right', 870, 1220, 310],
    ['mushroom_cluster_amber_1', 1120, 1180, 120],
    ['fallen_branch', 1090, 1210, 145],
    ['mushroom_cap_red_1', 636, 1190, 85],
    ['sprout_left_mid', 533, 592, 68], ['sprout_right_mid', 1260, 610, 68],
    ['sprout_spawn', 2300, 1985, 78],
    ['mushroom_cluster_violet_1', 2483, 1500, 95],
    ['violet-south', 780, 2050, 104, 'mushroom_cluster_violet_1'],
    ['amber-west', 420, 750, 116, 'mushroom_cluster_amber_1'],
    ['amber-east', 2460, 688, 89, 'mushroom_cluster_amber_1'],
    ['branch-south', 1450, 2080, 160, 'fallen_branch'],
    ['amber-south', 1420, 2060, 130, 'mushroom_cluster_amber_1'],
    ['cap-west', 444, 1170, 80, 'mushroom_cap_red_1']
  ]) layer.objects.push({ id, assetId: assets.get(source), x, y, size });

  map.collision = [
    ...map.collision.filter(wall => map.hotspots.some(g => g.id === wall.id)),
    { id: 'fallen_branch', x: 540, y: 918, w: 640, h: 306 },
    { id: 'topForest', x: 0, y: 0, w: 2560, h: 368 },
    { id: 'leftMushrooms', x: 0, y: 368, w: 448, h: 1576 },
    { id: 'rightMushrooms', x: 2440, y: 368, w: 120, h: 1576 },
    { id: 'bottomEdge', x: 0, y: 1944, w: 2560, h: 616 }
  ];
  return map;
}

export function extendGrass(map, { width, height }) {
  const terrain = map.layers.find(layer => layer.id === 'terrain').tiles;
  const { tileSize } = map.world;
  const grass = ['grass_base_01', 'grass_base_02', 'grass_flowers_01'];
  for (let y = 0; y < map.world.height; y += tileSize) {
    for (let x = 0; x < map.world.width; x += tileSize) {
      if (x < width && y < height) continue;
      const col = x / tileSize;
      const row = y / tileSize;
      terrain.push({ assetId: grass[(row * 7 + col * 5 + col * row) % grass.length], x, y });
    }
  }
}
