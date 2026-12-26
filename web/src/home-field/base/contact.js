// Source pixels in the 256² sprites, measured at the bottom of the ink.
// Each ellipse is [centre X, centre Y, radius X, radius Y]. The branch
// rises towards its tip. The mushrooms already have a painted dark rim.
const feet = {
  bush_cluster_dark_01: [[128, 195, 126, 16]],
  bush_cluster_light_01: [[121, 196, 120, 14]],
  fallen_branch_mycelium: [[82, 164, 64, 10], [172, 160, 64, 9]],
  mushroom_cluster_small_amber: [[129, 190, 56, 10]],
  mushroom_cluster_small_violet: [[130, 175, 47, 9]],
  mushroom_cap_red_spotted: [[128, 194, 54, 10]],
  leaf_sprout_01: [[126, 181, 48, 10]]
};

export function contactShadow(pool, id, x, bottom, size) {
  const scale = size / 256;
  const tint = id.startsWith('mushroom_') ? '#10241b38' : '#10241b80';
  for (const [cx, cy, rx, ry] of feet[id] ?? []) {
    pool(x + (cx - 128) * scale, bottom + (cy - 256) * scale, rx * scale, ry * scale, tint);
  }
}

export function plantedOrigin(id) {
  return (feet[id]?.[0][1] ?? 256) / 256;
}
