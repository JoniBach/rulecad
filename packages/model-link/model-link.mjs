// Model links: a printable model in a URL fragment. The fragment never reaches the web
// host, so a public page can open private designs. Data only, never code. Runs in browsers and Node 22.13 or later.
//
//   https://<host>/#m=1.<base64url(deflate-raw(JSON))>[&get=stl|3mf]
//   JSON: { q, p, t, parts?, title?, version?, src?, set?, material?, orientation?, sheet?, views?, fab?, motion?, task?,
//           steps?, wires?, show?, rules?, build? }
//     Every field is described once, in the table LINK below (the checks and their messages come from it), and this
//     list is held to it by test/schema.test.mjs. A field the table doesn't have opens with a warning and is left out.
//     title, version, src, set, material, orientation: text (the design's name, version, where it came from, its rule
//     set, its material, how it lies on the bed). rules: [[label, value, unit?]], the rules card; sheet: rows of up
//     to 9 text cells, the rules sheet.
//     p: [x, y, z, …] whole multiples of q (mm); t: [a, b, c, …] triangles as vertex indices, counter-clockwise
//     seen from outside; Z up, the bed at z = 0.
//     parts (optional): [[name, role, label, first, count, slot?]], runs of triangles in t; role "support" is printed,
//     then removed; slot is the part's AMS slot, a whole number from 1 to 16 (1 without one). Without parts, the whole model is one part. Role
//     "pose": another shape of a part, shown only in a pose (a flexure bent; see motion.swap), never printed or checked;
//     these come after the parts they stand in for.
//     views (optional): [[name, svg]], 2D drawings shown beside the 3D model (a board's copper, a schematic); "Group:
//     view" names share a tab. The page shows them as images, so nothing in them runs.
//     fab (optional): [{ name, zip }], a board's files for its fab (Gerbers, drill files, BOM, placement), each a zip
//     file's name and its bytes in base64: the page offers each as a download, as it is. decode() refuses one that is
//     not a zip of a board's files (by their extensions: see FAB_FILE).
//   Or placed shapes, for things made of repeated parts (nine keys): each shape once, then where each copy goes:
//     { …, shapes: [{ role, label, slot?, q, p, t }], place: [[shape, a, b, c, d, e, f, g, h, i, j, k, l, name?]] }
//     (a 3 × 4 transform by rows, in mm). decode() expands them, so the rest of the page sees one model.
//   motion (optional): joints a page can move, each part with its item (see motion.mjs); without it, nothing moves.
//   task, steps, wires, build (optional, what a machine's link adds; see "a machine's link" in fields-machine.mjs). Data, read as text.
// "1." is the format version: newer pages must keep reading old links.

/** @typedef {[[number, number, number], [number, number, number], [number, number, number]]} Triangle corners in mm, counter-clockwise seen from outside, Z up */
/** @typedef {{ q?: number, p?: number[], t?: number[], parts?: any[], title?: string, version?: string, src?: string, set?: string, material?: string, orientation?: string, sheet?: string[][], views?: [string, string][], fab?: { name: string, zip: string }[], motion?: any, task?: any, steps?: any, wires?: any[], show?: 'built', rules?: [string, any, string?][], build?: any, shapes?: any[], place?: any[] }} Model */
//
// The package's modules, each a part of the format or of what is made from it: model.mjs (a model's own data),
// codec.mjs (a link and back), nodes.mjs, fields.mjs and fields-machine.mjs (the field table), read.mjs (a link read
// against it), fab-zip.mjs (a board's fab zip), motion.mjs (joints), files.mjs (names, STL and 3MF), mesh.mjs (a part
// mended), bambu3mf.mjs (Bambu Studio's 3MF), zip.mjs and build-text.mjs (a build's sentences, as cad and the model
// page both write them). This file gathers what they give.

/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
export { LIMITS, fromTriangles, fromParts, fromShapes, triangles, partsOf, posesOf } from './model.mjs';
export { VERSION, encode, parseHash, fromGist, decode, compactSteps } from './codec.mjs';
export { FIELDS } from './fields.mjs';
export { check, expand } from './read.mjs';
// frame and mesh are frameMatrix's and mendMesh's old names, kept for one release (#490)
export {
  DOFS,
  JOINTS,
  jointType,
  frameMatrix,
  frame,
  pathLength,
  jointMatrix,
  jointValues,
  placeItems,
} from './motion.mjs';
export { filename, fabName, fromSTL, stl, stlFile, thingOf, threemf } from './files.mjs';
export { mendMesh, mesh } from './mesh.mjs';
export { bambu3mf } from './bambu3mf.mjs';
export { zip } from './zip.mjs';
export { fastenerText } from './build-text.mjs';

// The transform sums are on their own subpath, @rulecad/model-link/matrix (#491). The main entry passes them on for
// one more release, the same functions, so a design that imports them from here keeps building.
import { mul as matrixMul, inv as matrixInv, turn as matrixTurn } from './motion.mjs';
/**
 * m · n, two 3 × 4 transforms by rows. Moved to @rulecad/model-link/matrix (#491); kept here for one release.
 * @deprecated import mul from @rulecad/model-link/matrix
 * @type {typeof matrixMul}
 */
export const mul = matrixMul;
/**
 * The inverse of a rigid 3 × 4 transform. Moved to @rulecad/model-link/matrix (#491); kept here for one release.
 * @deprecated import inv from @rulecad/model-link/matrix
 * @type {typeof matrixInv}
 */
export const inv = matrixInv;
/**
 * A turn about x, then y, then z (degrees), as an assembly's rotate. Moved to @rulecad/model-link/matrix (#491); kept
 * here for one release.
 * @deprecated import turn from @rulecad/model-link/matrix
 * @type {typeof matrixTurn}
 */
export const turn = matrixTurn;
