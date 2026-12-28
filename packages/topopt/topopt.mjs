// Topology optimisation: where to put a fixed amount of material in a region so the part is as stiff as possible
// under its loads, for flat parts (2D, a plate loaded in its own plane) and solid ones (3D, on cubes). The density
// method (SIMP: solid isotropic material with penalisation): every cell has a density from 0 to 1, stiffness grows as
// density cubed (so part-solid cells are poor value and the result settles into solid and empty), and each step moves
// material towards the cells that stiffen the part most. With a density filter (it sets the thinnest member), an
// optional overhang filter (only material a printer can build without supports), and Heaviside projection (it sharpens
// the result). After Andreassen et al. (2011), "Efficient topology optimization in MATLAB using 88 lines of code",
// Wang, Lazarov and Sigmund (2011), and Langelaar (2017), "An additive manufacturing filter for topology optimization
// of print-ready designs". Or, given a stress limit instead of an amount of material, the lightest layout that keeps
// every cell under it: an augmented Lagrangian on the cells' limits (Senhora, Giraldo-Londoño, Menezes, Paulino 2020),
// stepped by the method of moving asymptotes (Svanberg 1987). No dependencies but @rulecad/fea; runs in browsers and
// Node. Millimetres, newtons, MPa.
//
//   optimise(spec)       the method itself, on a grid: densities, supports and loads by dof
//   mma(...)             the method of moving asymptotes, for other problems with limits
//   discretise(problem)  a problem in shapes (a region, bosses to keep, holes to avoid, loads at points) to a spec
//   outlines(result)     a 2D result's edges as closed loops in mm, solid on the left, smoothed: ready to extrude
//   surface(result)      a 3D result's surface as a closed triangle mesh in mm, smoothed: ready to print
//   reduce(mesh)         a closed surface with fewer triangles, as close as asked, closed and as printable as it was
//
// The code is in modules by concern, each re-exported here: regions.mjs (problems in shapes, discretise), filters.mjs
// (the density, overhang, tie, draw, tool and feature filters), model.mjs (the part analysed, with its gradients),
// mma.mjs (the method of moving asymptotes), optimise.mjs (the optimisation), draw.mjs (shapes from results and their
// checks), and words.mjs (how messages write values). cad keeps an optimisation's densities by the code of the
// modules that decide them, so draw.mjs, which only draws them, is imported by none of those (cad's densityCode).
export { jsBackend } from '@rulecad/fea';
// regionBounds is bounds under the name it keeps (#490): bounds, its old name, stays for one release. (Named here, not
// in regions.mjs, whose code is part of the key cad keeps optimised densities by: a rename there would optimise every
// cached problem again.)
export { resultant, discretise, dimension, inside, growRegion, bounds as regionBounds, bounds } from './regions.mjs';
export {
  densityFilter,
  overhangFilter,
  tieFilter,
  drawFilter,
  toolFilter,
  featureFilter,
  featureCells,
  thin,
  processFilter,
} from './filters.mjs';
export { model, virtualTemperature } from './model.mjs';
export { mma } from './mma.mjs';
export { optimise, grey } from './optimise.mjs';
// printable is printableDensities' old name, kept for one release (#490)
export {
  undercuts,
  voids,
  outlines,
  area,
  surface,
  settle,
  refine,
  despike,
  printableDensities,
  printable,
  reduce,
} from './draw.mjs';

/**
 * The types a problem is written in, from regions.mjs (as before the split, for editors that name them from here)
 * @typedef {import('./regions.mjs').Region} Region
 * @typedef {import('./regions.mjs').Support} Support
 * @typedef {import('./regions.mjs').Load} Load
 * @typedef {import('./regions.mjs').Problem} Problem
 * @typedef {import('./regions.mjs').Spec} Spec
 */
