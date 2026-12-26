// Home Field v1, after the path to Thalla's yard opens. Leave the pilot
// manifest and its preview untouched, including the original seven columns.
export function estateMap(field) {
  const map = structuredClone(field);
  const arena = map.hotspots.find(h => h.id === 'arena').rect;
  map.camera.followFrom = arena.x + arena.w;
  map.world.width = 2048;
  map.walkBounds.w = 1992 - map.walkBounds.x;
  const terrain = map.layers.find(layer => layer.id === 'terrain').tiles;
  for (let y = 0; y < map.world.height; y += map.world.tileSize) {
    terrain.push({ assetId: 'grass_base_01', x: field.world.width, y });
  }
  const objects = map.layers.find(layer => layer.id === 'objects').objects;
  objects.find(o => o.id === 'bush_dark_top_right').y = 212;
  objects.find(o => o.id === 'mushroom_cluster_violet_1').x = 2036;
  for (const wall of map.collision) {
    switch (wall.id) {
      case 'topForest':
      case 'bottomEdge':
        wall.w = map.world.width;
        break;
      case 'rightMushrooms':
      case 'mushroom_cluster_violet_1':
        wall.x = 2024;
        wall.w = map.world.width - wall.x;
        break;
      case 'bush_dark_top_right':
        wall.y = 172;
        break;
    }
  }
  return map;
}
