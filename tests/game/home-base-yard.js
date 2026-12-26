// Zero-based Forest Edge studies. The last two markers have no SKU or grant.
export const moss = 'velvet_spore_mat';
export const benchId = 'oyster_bench';
const at = (objectId, col, row) => ({ objectId, col, row });
const house = at('mushroom_house', 8, 3);
export const yard = [house, at('mushroom_lantern', 6, 4), at(benchId, 10, 5), at(moss, 9, 6)];
export const fence = [house, at('mushroom_lantern', 7, 5), at(benchId, 10, 5),
  at('test_fence_left', 8, 6), at('test_fence_right', 9, 6)];
export const expandedIds = fence.slice(2).map(p => p.objectId);
export const openings = fence.slice(1).map(item =>
  fence.map(p => p === item ? at(p.objectId, 11, 9) : p));
