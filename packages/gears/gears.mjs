// @ts-check
// Gears for printed parts: involute spur gears, racks and internal (ring) gears drawn from their rules, each with its
// numbers (pitch, base, tip and root diameters, tooth thickness), how a pair meshes (centre distance, ratio, contact
// ratio, the phase that puts a tooth in a gap) and how it prints. The involute relations are the standard ones (ISO 53
// and ISO 21771; Dudley, Handbook of Practical Gear Design, 1984; KHK, Gear Technical Reference); the printing rules
// are the kit's own, from the printer's line and layer.
//
// Every gear is drawn flat: its axis along z, its first tooth on +x, its face on the bed at z = 0. A spur gear printed
// this way has its teeth in the layers, where the filament is strongest, and needs no supports. Units: mm, degrees.
//
// The package's main module: it only gathers the others. The code shared by all of them is in core.mjs.
/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
/**
 * How two gears mesh, as mesh() gives it: the centre distance, the ratio, the contact ratio, the play and the findings.
 * @typedef {import('./mesh.mjs').MeshResult} MeshResult
 */
export * from './core.mjs';
// How two gears mesh, and how one prints
export { mesh, bevelMesh } from './mesh.mjs';
export { printable } from './printing.mjs';
// Planetary gearboxes, plain and compound
export {
  planetary,
  planetaryRatio,
  compoundPlanetary,
  compoundRatio,
  compoundEfficiency,
  compoundPlay,
} from './planetary.mjs';
// The mesh measured from the drawn teeth: backlash, transmission error, interference
export { contact } from './contact.mjs';
// A tooth's root stress by finite elements
export { toothStress } from './tooth.mjs';
// Worms and their wheels
export { wormModel, worm, wormWheel, wormMesh } from './worm.mjs';
