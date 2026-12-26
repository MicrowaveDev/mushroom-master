// Top-left cells, zero based. All studies use one of each ID.
export const house = 'mushroom_house'
export const lamp = 'mushroom_lantern'
export const bench = 'oyster_bench'
export const mat = 'velvet_spore_mat'
export const basin = 'star_dew_basin'
export const hedge = 'ramaria_hedge'
export const tea = 'amber_tea_table'

// Geometric envelopes only, in world units. The mat sits on the ground.
export const forms = {
  [basin]: [144, 106, 0x7d8cbf, 'Ч'],
  [tea]: [144, 138, 0xbe733d, 'П'],
  [hedge]: [144, 82, 0x8c6489, 'И'],
  [mat]: [136, 74, 0x93bd96, 'М']
}
export const at = (objectId, col, row) => ({ objectId, col, row })
export const home = at(house, 8, 3)
export const layouts = {
  a: [home, at(lamp, 6, 4), at(bench, 10, 5), at(mat, 9, 6)],
  b: [home, at(lamp, 7, 5), at(bench, 10, 5), at(mat, 9, 6),
    at(hedge, 8, 6), at(basin, 7, 4), at(tea, 10, 4)]
}
export const solid = p => p.objectId !== mat
