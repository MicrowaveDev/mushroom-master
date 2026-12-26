import { layouts as pilot, home, lamp, bench, basin, hedge, tea, mat, at } from '../base-11/layouts.js'
export { home, lamp, bench, basin, hedge, tea, mat, at, solid } from '../base-11/layouts.js'
export const ids = [basin, hedge, tea]
export const layouts = {
  b: pilot.b,
  c: [home, at(lamp,6,5), at(bench,10,5), at(mat,9,6),
    at(hedge,8,7), at(basin,6,3), at(tea,7,6)]
}
// Repeated art is a stress study only. No extra inventory or saved state.
export const repeated = [home, ...[6,7,8,9,10,11].map(c => at(hedge,c,6))]
export const sizes = { [basin]:156, [hedge]:144, [tea]:156, [mat]:136 }
