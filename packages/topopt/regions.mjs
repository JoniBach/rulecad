// Problems in shapes: the regions a problem is given in (a box, a disc or ball, a cylinder, a polygon, a closed mesh),
// its figures checked by name, and discretise, which puts it on a grid of cells as the spec optimise takes; with the
// helpers for regions that the kit uses elsewhere too (inside, bounds, growRegion, dimension, resultant).
import { material as asMaterial, grid as makeGrid, positions, refuse } from '@rulecad/fea';
import { pointInPolygon } from '@rulecad/fea/geom';
import { featureCells, processFilter } from './filters.mjs';
import { anObject, down2, fmt, got } from './words.mjs';

/**
 * @typedef {{ at: number[], r: number } | { at: number[], size: number[] } | { at: number[], r: number, length: number, axis?: 'x' | 'y' | 'z', teardrop?: string } | { points: [number, number][] } | { triangles: number[][][], flat?: boolean }} Region
 *   in mm: a circle (2D) or sphere (3D) at, r; a box at (its centre), size; a cylinder at (its centre), r, length,
 *   along axis (default z; teardrop '+z', '-y', …: a 45° point that way, across the axis, so it prints); a polygon (2D);
 *   or a closed triangle mesh (3D: a design's part; with flat, a region of a 2D problem: its section halfway up)
 */
/** @typedef {Region & { fix?: string }} Support holds the nodes in the region (on material): fix the directions, 'xy' or 'xyz' (default all) */
/** @typedef {Region & { force: number[], case?: string }} Load a force in N, shared by the nodes in the region */
/**
 * @typedef {object} Problem
 * @property {Region | Region[]} space where material may go
 * @property {Region[]} [keep] must stay solid (bosses round bolt holes)
 * @property {Region[]} [avoid] must stay empty (the holes, clearances); avoid wins over keep
 * @property {Support[]} supports
 * @property {Load[]} loads each in its load case (default "load"); cases are optimised together
 * @property {Record<string, number>} [cases] each case's weight (default 1)
 * @property {{ E: number, nu: number }} material Young's modulus (MPa) and Poisson's ratio: a rule set's
 *   { modulus, poisson }, or the rule set itself, is read the same (@rulecad/fea's material())
 * @property {number} [thickness] mm, for a 2D problem
 * @property {number} cell the grid's cell size, mm
 * @property {number} [volume] the share of the space to fill, 0 to 1 (keep regions count towards it)
 * @property {number} [stress] a limit on von Mises stress, MPa. Without an output: the lightest layout that keeps every
 *   cell under it, in place of volume. With an output: the mechanism is optimised as before (it fills its volume) and
 *   then checked against it at its input force, with the force and the output's travel that take it to the limit (by
 *   the larger of its peaks at the cells' centres and at the surface of the part as drawn)
 * @property {number} [strain] a strain limit in place of stress (0.02 is 2%): the stress limit is it times the material's
 *   E. A printed plastic's strain at yield is about its strength over its modulus
 * @property {boolean} [robust] optimise the design as made a little thin and a little thick too (its eroded and dilated
 *   copies, thresholds 0.7 and 0.3). With a stress limit: the lightest layout that keeps it on all three. A mechanism: the
 *   layout whose worst copy moves its output furthest, and with a stress or strain limit, optimised under it on all three
 *   (da Silva, Beck and Sigmund 2019); its supports, input and output are kept solid and the filter counts the grid's
 *   edges as empty. About three times the solves
 * @property {number} [filter] the filter radius in mm: about the thinnest member (default 1.5 cells)
 * @property {number} [penal] the penalty (default 3)
 * @property {boolean} [projection] sharpen with Heaviside projection (default true)
 * @property {string} [overhang] printed this way up ('+z', '-y', …): only material supported from below at 45° or less
 * @property {{ at: number[], r?: number, size?: number[], direction: number[], spring?: number }} [output] a mechanism's output:
 *   where it should move, along one axis, against a spring (N/mm); the first load is then its input
 * @property {number} [input_spring] with output, a spring the input pushes against (N/mm)
 * @property {number} [bridge] with overhang, the widest gap the printer bridges (mm): material may also be held up by a run
 *   of solid cells along its own layer, half that long, ending on a held cell
 * @property {number} [steps] at most this many steps (default 300 for a flat part and 500 for a solid; 700 for a robust
 *   mechanism, an output with robust, flat or solid; 1000 for the lightest layout under a stress limit)
 * @property {{ mirror?: string, turns?: 2 | 4, axis?: 'x' | 'y' | 'z' }} [symmetry] the same either side of the grid's
 *   middle planes across each axis in mirror ('x', 'xz', …), and the same each half or quarter turn about its middle
 *   (about axis in 3D, z by default); keep and avoid regions stay as given
 * @property {'x' | 'y' | 'z'} [extrude] one section all along this axis: cut from a bar or plate of the profile
 * @property {string | string[]} [mill] milled from this side ('+z': the tool cuts down from above): no undercuts, so a
 *   cell is as solid as every cell between it and that side. Or from several (['+z', '-z']: a setup each): a cell is
 *   left where no side's tool reaches it
 * @property {number} [tool] with mill, the tool's radius (mm, a flat end mill): no pocket narrower than the tool, and
 *   every inside corner seen from the tool rounded to at least it. At least a cell
 * @property {'allowed' | 'prevented'} [voids] prevented: every empty pocket is kept open to the grid's outside as
 *   the part is optimised (a powder bed print's powder, a casting's core, must get out), by the virtual temperature
 *   (virtualTemperature) kept under a cap. For the stiffest part that fills a volume
 * @property {string | { draw: 'x' | 'y' | 'z', parting?: number }} [cast] cast in a mould drawn off this way ('+z'),
 *   or in two halves drawn off both ways along draw from a parting plane (mm along it, default the space's middle)
 * @property {number} [feature] the thinnest member made, mm (a printer's two lines): members narrower go as the part is
 *   optimised (featureFilter, a ball of the least whole number of cells r whose 2r + 1 cells across are as wide);
 *   nothing to do where a cell is already as wide
 * @property {number} [draft] with cast, the draft (degrees): the part narrows towards the side it is drawn off, a cell
 *   every whole number of layers in 1 / tan(draft), so at least this; the grid must be deep enough for one step
 */
/**
 * A problem on its grid, as discretise() gives it and optimise() and model() take it. It carries the problem's own
 * options on as well (volume, filter, overhang, mill, symmetry and the rest, as Problem names them).
 * @typedef {{
 *   grid: { nx: number, ny: number, nz?: number, h: number },
 *   origin: number[],
 *   passive: Int8Array,
 *   fixed: Uint8Array,
 *   loads: { name: string, force: Float64Array, weight: number, size: number, moment?: number }[],
 *   output?: { force: Float64Array, spring: number, input: Float64Array },
 *   springs?: Float64Array,
 *   material: { E: number, nu: number },
 *   regions: { keep: Region[], avoid: Region[] },
 *   [option: string]: any,
 * }} Spec
 * - grid: the cells along each axis (nz in 3D) and their size h, mm. origin: the grid's lowest corner, mm.
 * - passive: each cell, 1 kept, -1 avoided, -2 outside the space, 0 free. fixed: each node's direction, 1 held.
 * - loads: each load case's forces on the nodes, its weight and its resultant (size, N; moment, N mm).
 * - output, springs: a mechanism's output and the springs on its input and output.
 */

/**
 * What a case's forces add up to: their total's size (N), and if that's nothing, the moment they turn the part with
 * (N·mm, about where they act, weighted by size): a twist. A load acts at its at, or where it has none (a polygon,
 * or a mesh), at the middle of its bounding box.
 * @param {(Region & { force: number[] })[]} loads
 * @returns {{ size: number, moment: number }}
 */
export function resultant(loads) {
  const w = loads.map((l) => Math.hypot(...l.force)),
    all = w.reduce((t, x) => t + x, 0) || 1,
    dim = loads[0]?.force.length ?? 3;
  // (in a solid problem, a load drawn flat (a polygon, or a box or point with x and y) is a prism through the part: it
  // acts at the height of the others, or 0, so it adds no lever along z; once it gave a twist of NaN, dropped unseen)
  const flat = (q) => dim !== 3 || q[2] == null,
    held = loads.map(placeOf),
    tall = held.map((q, i) => (flat(q) ? 0 : w[i])),
    zAt = held.reduce((t, q, i) => t + (flat(q) ? 0 : q[2] * w[i]), 0) / (tall.reduce((t, x) => t + x, 0) || 1),
    p3 = (v) => [v[0], v[1], dim === 3 ? v[2] : 0],
    place = held.map((q) => [q[0], q[1], dim === 3 ? (q[2] ?? zAt) : 0]),
    c = [0, 1, 2].map((a) => place.reduce((t, q, i) => t + q[a] * w[i], 0) / all);
  const total = [0, 0, 0],
    turn = [0, 0, 0];
  for (const [i, l] of loads.entries()) {
    const F = p3(l.force),
      at = place[i],
      r = [at[0] - c[0], at[1] - c[1], at[2] - c[2]];
    for (let a = 0; a < 3; a++) total[a] += F[a];
    turn[0] += r[1] * F[2] - r[2] * F[1];
    turn[1] += r[2] * F[0] - r[0] * F[2];
    turn[2] += r[0] * F[1] - r[1] * F[0];
  }
  const size = Math.hypot(...total);
  return { size, moment: size < 1e-9 * all ? Math.hypot(...turn) : 0 };
}

// Where a region acts: its at, or the middle of its bounding box (a polygon or a mesh has no at)
function placeOf(r) {
  if (r.at) return r.at;
  const b = bounds(r),
    d = b.length / 2;
  return b.slice(0, d).map((lo, a) => (lo + b[d + a]) / 2);
}

// Why a support's, load's or output's region cannot meet a dim-D problem's grid (it would catch no node), or '' if it can
function offGrid(r, dim) {
  if (dim === 2) {
    if (r.triangles && !r.flat)
      return 'a solid (3D) mesh, which a flat (2D) problem cannot meet: give its section (flat)';
    if (r.length != null && (r.axis || 'z') !== 'z')
      return `a cylinder along ${r.axis}, which a flat (2D) problem cannot meet: it lies across the plate. Give a box (size: x and y), a polygon (points), or a cylinder along z (a circle on the plate)`;
    if (r.size && r.size.length !== 2)
      return `a box with ${r.size.length} sizes, which a flat (2D) problem cannot meet: give it x and y`;
    return '';
  }
  if (r.triangles || r.points || r.size) return ''; // (a polygon, flat mesh or 2D box: a prism through the solid)
  if (r.at.length < 3 && (r.length == null || (r.axis || 'z') !== 'z'))
    return `a ${r.length != null ? 'cylinder' : 'point'} with ${r.at.length} coordinates, which a solid (3D) problem cannot meet: give it x, y and z`;
  return '';
}

// The most cells a grid may have: about 115 times the largest the kit's own designs optimise (the showcase's guitar
// hanger, 48 × 56 × 32 = 86,016) and 28 times its largest check of a part on fine cells (the bench bracket on 0.8 mm
// cubes, 56 × 56 × 112 = 351,232). A 3D grid of ten thousand cells takes about 1.6 s a step (README); ten million
// would take hours a step and more memory than most computers have. A slip in the cell size (1e-3 for 1) is caught
// here by name, before the grid is made
const MOST_CELLS = 10e6;

// The most steps a robust mechanism takes where none are given, flat or solid, with a stress or strain limit or without
// (issue #651). Its run ends only once the travel of its copy that moves least has held over 10 steps (optimise.mjs,
// settles), and that takes more than a flat part's 300. Measured on Linux with Node 24, each run allowed 2,000 steps:
// the README's and the tests' inverters 246 to 295; the README's PLA inverter at 121 volumes a millionth apart 241 to
// 303; reference/inverter.mjs's with robust added 342; and of 47 others like them (other volumes, springs, filters,
// cells, sizes, outputs, a solid slab) 19 took more than 300, the slowest but one 520 (a 2.5 mm filter on 1 mm cells)
// and one 960. In CI the tests' runs took up to 311 on macOS and 500 on Windows. 700 is twice the 342 and a third
// above the 520: the same inverter's count varies by a quarter for a hair's difference in volume, so less room than
// that above the slowest seen would not hold. A filter of two cells or more can take longer: of 56 runs of the two
// inverters with filters of 2 to 4 mm on 1 mm cells, 40 settled within 700 steps, 4 at 734 to 960, and 12 had not at
// 2,000, so no figure near these fits every run. A run stops when it settles, so the figure costs a run that settles
// nothing. One that never settles (most often under a limit, or with such a filter) uses every step: 700 where a flat
// one took 300 and a solid 500
const ROBUST_STEPS = 700;

// The numbers a problem gives, each checked by name before any maths: a slip in one (a filter of 0, a missing
// thickness or E) would otherwise surface deep in the solver as a cell with no stiffness, naming none of them
function checkNumbers(p, dim) {
  const above = (v) => typeof v === 'number' && v > 0 && Number.isFinite(v);
  if (p.filter != null && !above(p.filter))
    refuse(
      'topopt.size',
      `filter: the filter's radius is a distance above 0 mm, about the thinnest member (got ${got(p.filter)}): ` +
        'leave it out for a cell and a half',
      { field: 'filter', got: p.filter },
    );
  if (dim === 2 && !above(p.thickness))
    refuse(
      'topopt.size',
      `thickness: a flat (2D) problem needs the plate's thickness, in mm above 0 (got ${got(p.thickness)})`,
      { field: 'thickness', got: p.thickness },
    );
  checkMaterial(asMaterial(p.material));
  if (p.stress != null && !above(p.stress))
    refuse(
      'topopt.size',
      `stress: the limit is a von Mises stress in MPa, above 0 (got ${got(p.stress)}); for the stiffest layout ` +
        'of a share of the space, give volume instead',
      { field: 'stress', got: p.stress },
    );
  if (p.steps != null && !(Number.isInteger(p.steps) && p.steps >= 1))
    refuse('topopt.count', `steps: the most steps to take, a whole number, 1 or more (got ${got(p.steps)})`, {
      field: 'steps',
      got: p.steps,
    });
  if (p.bridge != null) {
    if (!p.overhang)
      refuse(
        'topopt.option',
        'bridge is the widest gap the printer spans, for a part printed one way up: give overhang too ' +
          "('+z', …), or leave bridge out",
        { field: 'bridge', got: p.bridge },
      );
    if (!(typeof p.bridge === 'number' && p.bridge >= 0 && Number.isFinite(p.bridge)))
      refuse('topopt.size', `bridge: the widest gap the printer spans, in mm, 0 or more (got ${got(p.bridge)})`, {
        field: 'bridge',
        got: p.bridge,
      });
  }
}

// A material's E and nu, by name (a rule set's modulus and poisson are read as these)
export function checkMaterial(mat) {
  if (!(typeof mat?.E === 'number' && mat.E > 0 && Number.isFinite(mat.E)))
    refuse('topopt.material', `material: E, the Young's modulus, is in MPa above 0 (got ${got(mat?.E)})`, {
      field: 'material.E',
      got: mat?.E,
    });
  // (at 0.5 and above, or -1 and below, a solid's stiffness cannot be worked out: 0.5 is a material that cannot change
  // volume at all)
  if (!(typeof mat.nu === 'number' && mat.nu > -1 && mat.nu < 0.5))
    refuse(
      'topopt.material',
      `the material needs a Poisson's ratio nu between -1 and 0.5 (got ${got(mat.nu)}): about 0.35 for printed plastics`,
      { field: 'material.nu', got: mat.nu },
    );
}

// The load cases' weights: each a case's name, 0 or more, and at least one above 0 (a case weighted 0 is only solved
// at the end, for its figures; with none above 0 there is nothing to optimise for)
function checkCases(cases, names) {
  const list = names.map((n) => `"${n}"`).join(', ');
  for (const [name, w] of Object.entries(cases || {})) {
    if (!names.includes(name))
      refuse(
        'topopt.load',
        `cases: "${name}" is not a load case's name; the load cases are ${list} (a load's case, default "load")`,
        { field: `cases.${name}`, got: w },
      );
    if (!(typeof w === 'number' && w >= 0 && Number.isFinite(w)))
      refuse('topopt.load', `cases: the weight of "${name}" is a number, 0 or more (got ${got(w)})`, {
        field: `cases.${name}`,
        got: w,
      });
  }
  if (!names.some((n) => (cases?.[n] ?? 1) > 0))
    refuse('topopt.load', `cases: every load case is weighted 0 (${list}): give at least one a weight above 0`, {
      field: 'cases',
      got: cases,
    });
}

/**
 * A problem described in shapes, on a grid: each cell inside the space (or a keep region) is free, kept or avoided;
 * supports and loads go on the nodes in or near them that touch material that may be solid. A 3D grid's sides are
 * rounded up to a multiple of 2, 4 or 8 cells (extra cells are outside the space), so multigrid can halve it.
 * @param {Problem} p
 * @returns {Spec} a spec for optimise(), with origin (the grid's lowest corner, mm) and regions
 */
export function discretise(p) {
  anObject('discretise', p, 'problem', 'a problem: an object of its space, supports, loads, material and cell size');
  if (![p.space].flat().every((r) => r && typeof r === 'object'))
    refuse(
      'topopt.region',
      `space: give the space as a region, or a list of regions, such as { at: [60, 0], size: [140, 40] } (got ${got(p.space)})`,
      {
        field: 'space',
        got: p.space,
      },
    );
  const space = [p.space].flat(),
    keep = p.keep || [],
    avoid = p.avoid || [],
    dim = dimension(space[0]);
  if (!(p.cell > 0 && Number.isFinite(p.cell)))
    refuse('topopt.size', `cell: the grid's cell size is a distance above 0 mm (got ${got(p.cell)})`, {
      field: 'cell',
      got: p.cell,
    });
  checkNumbers(p, dim);
  // One process at a time: printed (overhang), milled or cast
  if (p.voids != null && !['allowed', 'prevented'].includes(p.voids))
    refuse(
      'topopt.option',
      `voids: allowed, or prevented (each kept open to the outside as it is optimised); got "${p.voids}"`,
      { field: 'voids', got: p.voids },
    );
  const made = ['overhang', 'mill', 'cast'].filter((k) => p[k]);
  if (made.length > 1)
    refuse(
      'topopt.process',
      `a part is printed (overhang), milled (mill) or cast (cast), one of them: this problem gives ${made.join(' and ')}`,
      { field: made[1], got: p[made[1]] },
    );
  for (const r of [...space, ...keep, ...avoid])
    if (dimension(r) !== dim)
      refuse(
        'topopt.region',
        `a ${dimension(r)}D region in a ${dim}D problem: give every region ${dim === 3 ? 'x, y and z' : 'x and y'}`,
        { field: 'regions', got: r },
      );
  const all = [...space, ...keep].map(bounds),
    lo = [],
    hi = [],
    n = [];
  for (let a = 0; a < dim; a++) {
    lo.push(Math.min(...all.map((b) => b[a])));
    hi.push(Math.max(...all.map((b) => b[dim + a])));
    // (up: rounded down, a 40 mm space on 3 mm cells was 39 mm; but not for a sliver of a cell, a surface poking a few
    // nanometres past the space it was drawn in, which grew a 12 mm part's grid to 16 cells across)
    n.push(Math.max(1, Math.ceil((hi[a] - lo[a]) / p.cell - 1e-3)));
  }
  if (dim === 2) for (let a = 0; a < 2; a++) lo[a] -= (n[a] * p.cell - (hi[a] - lo[a])) / 2; // the padding split evenly round the space
  if (dim === 3) {
    // whole numbers of 2, 4 or 8 cells along every side, for multigrid
    const q = Math.min(...n) >= 16 ? 8 : Math.min(...n) >= 8 ? 4 : 2,
      build = /^([+-])([xyz])$/.exec(p.overhang ?? '');
    for (let a = 0; a < 3; a++) {
      n[a] = Math.ceil(n[a] / q) * q;
      // The padding split evenly round the space, so a round space sits in the middle of its grid (all on one side, a
      // round wall ran along the grid's edge there and drew as flat blocks). Along the build direction the bed's side
      // stays flush, so the first layer sits on the bed.
      const pad = n[a] * p.cell - (hi[a] - lo[a]);
      lo[a] -= build && 'xyz'.indexOf(build[2]) === a ? (build[1] === '-' ? pad : 0) : pad / 2;
    }
  }
  const count = n.reduce((t, c) => t * c, 1);
  if (count > MOST_CELLS)
    refuse(
      'topopt.size',
      `cell: ${p.cell} mm cells give a grid of ${n.join(' × ')}, ${fmt(count / 1e6)} million cells, more than ` +
        `the ${MOST_CELLS / 1e6} million this can solve: give a larger cell (the README gives the time and memory a grid takes)`,
      { field: 'cell', got: p.cell },
    );
  const size = dim === 3 ? { nx: n[0], ny: n[1], nz: n[2], h: p.cell } : { nx: n[0], ny: n[1], h: p.cell };
  const g = makeGrid(size),
    origin = lo,
    h = p.cell;
  // Each cell by its centre: 1 kept, -1 avoided, -2 outside (which doesn't count towards the volume), 0 free
  const passive = new Int8Array(g.cells),
    test = (rs) => {
      const f = rs.map(insider);
      return (c) => f.some((t) => t(c));
    };
  const inSpace = test(space),
    inKeep = test(keep),
    inAvoid = test(avoid);
  for (let e = 0; e < g.cells; e++) {
    const i = e % n[0],
      j = Math.floor(e / n[0]) % n[1],
      k = dim === 3 ? Math.floor(e / (n[0] * n[1])) : 0;
    const c = [origin[0] + (i + 0.5) * h, origin[1] + (j + 0.5) * h, ...(dim === 3 ? [origin[2] + (k + 0.5) * h] : [])];
    const kept = inKeep(c),
      within = kept || inSpace(c);
    passive[e] = !within ? -2 : inAvoid(c) ? -1 : kept ? 1 : 0;
  }
  const at = positions(g).map((q) => q.map((v, a) => v + origin[a]));
  // A node is on material if a cell it's a corner of may be solid
  const onMaterial = new Uint8Array(g.nodes),
    corners = 1 << dim;
  for (let e = 0; e < g.cells; e++)
    if (passive[e] >= 0) for (let k = 0; k < corners; k++) onMaterial[g.edof[e * g.cellDofs + dim * k] / dim] = 1;
  // The nodes a support or load acts on: within r (and three quarters of a cell) of a point, or in a region grown by as much
  const select = (r, what) => {
    const off = offGrid(r, dim);
    if (off)
      refuse('topopt.region', `${what}${r.at ? ` at ${r.at.map(fmt).join(', ')}` : ''} is ${off}`, {
        field: what === 'a support' ? 'supports' : what === 'the output' ? 'output' : 'loads',
        got: r,
      });
    const grown = growRegion(r, h * 0.75),
      within =
        r.size || r.points || r.triangles || r.length != null
          ? insider(grown)
          : (q) => dist(q, r.at) <= (r.r || 0) + h * 0.75;
    const found = [];
    for (let m = 0; m < g.nodes; m++) if (onMaterial[m] && within(at[m])) found.push(m);
    if (!found.length)
      refuse(
        'topopt.region',
        `${what}${r.at ? ` at ${r.at.map(fmt).join(', ')}` : ''} isn't on any material: move it onto the space or a keep region, or make it bigger`,
        { field: what === 'a support' ? 'supports' : what === 'the output' ? 'output' : 'loads', got: r },
      );
    return found;
  };
  const axes = 'xyz'.slice(0, dim),
    fixed = new Uint8Array(g.dofs);
  for (const s of p.supports || [])
    for (const m of select(s, 'a support'))
      for (let a = 0; a < dim; a++) if ((s.fix || axes).includes(axes[a])) fixed[dim * m + a] = 1;
  const mat = asMaterial(p.material); // (a rule set's { modulus, poisson }, or the rule set itself, read as { E, nu })
  if (p.strain != null) {
    if (p.stress != null)
      refuse(
        'topopt.option',
        "give a stress limit or a strain limit, not both (a strain limit is the stress limit over the material's modulus)",
        { field: 'strain', got: p.strain },
      );
    if (!(p.strain > 0 && p.strain < 0.2))
      refuse(
        'topopt.size',
        `the strain limit is a share of the length, more than 0 and below 0.2: 2% is 0.02 (got ${p.strain})`,
        { field: 'strain', got: p.strain },
      );
    if (!(mat?.E > 0))
      refuse('topopt.material', "a strain limit needs the material's modulus, E in MPa", {
        field: 'material.E',
        got: mat?.E,
      });
  }
  const stress = p.stress ?? (p.strain != null ? p.strain * mat.E : undefined);
  const names = [...new Set((p.loads || []).map((l) => l.case || 'load'))];
  if (!names.length) refuse('topopt.load', 'a problem needs at least one load', { field: 'loads', got: p.loads });
  const loads = names.map((name) => {
    const f = new Float64Array(g.dofs),
      mine = p.loads.filter((x) => (x.case || 'load') === name),
      total = new Array(dim).fill(0);
    for (const l of mine) {
      if (l.force.length !== dim)
        refuse('topopt.load', `the load "${name}" needs a force with ${dim} parts (${axes.split('').join(', ')})`, {
          field: 'loads',
          got: l.force,
        });
      const ns = select(l, `the load "${name}"`);
      for (const m of ns) for (let a = 0; a < dim; a++) f[dim * m + a] += l.force[a] / ns.length;
      for (let a = 0; a < dim; a++) total[a] += l.force[a];
    }
    const { size, moment } = resultant(mine);
    if (!f.some((v) => v !== 0))
      refuse('topopt.load', `the load "${name}" has a force of 0: give it a force in N (${axes}), or leave it out`, {
        field: 'loads',
        got: name,
      });
    return { name, force: f, weight: p.cases?.[name] ?? 1, size, ...(moment ? { moment } : {}) };
  });
  checkCases(p.cases, names);
  // A mechanism: the first load is its input, which may push against a spring; the output is a region that should
  // move along a direction (one axis), against its own spring. Both springs sit on the dofs along those axes.
  let output = null,
    springs = null;
  if (p.output) {
    const o = p.output,
      dir = o.direction || [];
    if (dir.length !== dim || dir.filter((c) => c).length !== 1)
      refuse(
        'topopt.load',
        `the output's direction is along one axis: ${dim === 3 ? '[1, 0, 0], [0, -1, 0], …' : '[1, 0], [0, -1], …'}`,
        { field: 'output.direction', got: o.direction },
      );
    const ax = dir.findIndex((c) => c),
      sign = Math.sign(dir[ax]),
      ns = select(o, 'the output'),
      L = new Float64Array(g.dofs);
    springs = new Float64Array(g.dofs);
    for (const m of ns) {
      L[dim * m + ax] += sign / ns.length;
      springs[dim * m + ax] += (o.spring || 0) / ns.length;
    }
    const input = p.loads[0],
      inDir = input.force.findIndex((c) => c),
      ins = select(input, 'the input');
    if (p.input_spring) for (const m of ins) springs[dim * m + inDir] += p.input_spring / ins.length;
    output = { force: L, spring: o.spring || 0, input: loads[0].force };
  }
  // A robust mechanism: the filter counts the grid's edges as empty, so the cells where it is held, pushed and moved are
  // kept solid, as in da Silva, Beck and Sigmund (2019); else an edge would thin away from its supports
  if (p.robust != null && p.robust !== true && p.robust !== false)
    refuse('topopt.option', `robust is true or false (got ${JSON.stringify(p.robust)})`, {
      field: 'robust',
      got: p.robust,
    });
  if (p.robust && !p.output && !(stress > 0))
    refuse(
      'topopt.option',
      'robust is for a mechanism (with output: the worst of its eroded, as-made and dilated copies) or a stress limit (the lightest layout that keeps it on all three); a volume alone has neither',
      { field: 'robust', got: p.robust },
    );
  if (p.robust && p.output) {
    const acted = new Uint8Array(g.nodes);
    for (let q = 0; q < g.dofs; q++)
      if (fixed[q] || loads.some((l) => l.force[q]) || output?.force[q]) acted[Math.floor(q / dim)] = 1;
    for (let e = 0; e < g.cells; e++)
      if (passive[e] === 0)
        for (let k = 0; k < corners; k++)
          if (acted[g.edof[e * g.cellDofs + dim * k] / dim]) {
            passive[e] = 1;
            break;
          }
  }
  return howMade(
    clash({
      grid: size,
      origin,
      passive,
      fixed,
      loads,
      ...(output ? { output, springs } : {}),
      material: mat,
      thickness: p.thickness,
      volume: p.volume,
      // (a solid's default is more: the projection reaches full sharpness about step 200, and every 3D showcase part was
      // still improving at 300: the bin's compliance fell 388 → 265 → 195 over steps 100, 200 and 300)
      filter: p.filter ?? p.cell * 1.5,
      penal: p.penal ?? 3,
      projection: p.projection ?? true,
      steps: p.steps ?? (stress && !p.output ? 1000 : p.robust && p.output ? ROBUST_STEPS : dim === 3 ? 500 : 300),
      ...(p.overhang ? { overhang: p.overhang } : {}),
      ...(p.bridge ? { bridge: p.bridge } : {}),
      ...(stress ? { stress, ...(p.strain != null ? { strain: p.strain } : {}) } : {}),
      ...(p.robust ? { robust: true } : {}),
      ...(p.symmetry ? { symmetry: p.symmetry } : {}),
      ...(p.extrude ? { extrude: p.extrude } : {}),
      ...(p.mill ? { mill: p.mill } : {}),
      ...(p.cast ? { cast: castOn(p.cast, lo, n, h, space) } : {}),
      ...(p.tool ? { tool: p.tool } : {}),
      ...(p.draft ? { draft: p.draft } : {}),
      ...(p.voids === 'prevented' ? { voids: 'prevented' } : {}),
      ...(p.feature != null ? { feature: p.feature } : {}),
      regions: { keep, avoid },
    }),
  );
}

// A milled or cast problem's process, checked by name on its grid before any maths (the filter itself is made by model)
function howMade(spec) {
  if (spec.tool != null && !(spec.tool > 0))
    refuse('topopt.process', `a tool's radius is a distance above 0 mm (got ${spec.tool})`, {
      field: 'tool',
      got: spec.tool,
    });
  if (spec.tool && spec.mill && spec.tool < spec.grid.h)
    refuse(
      'topopt.process',
      `a tool's radius of ${fmt(spec.tool)} mm is under a cell (${fmt(spec.grid.h)} mm) and changes nothing on the grid: give cells of ${fmt(down2(spec.tool))} mm or less, or leave the tool out`,
      { field: 'tool', got: spec.tool },
    );
  processFilter(spec.grid, {
    mill: spec.mill,
    cast: spec.cast,
    draft: spec.draft,
    tool: spec.tool ? spec.tool / spec.grid.h : undefined,
  });
  if (spec.feature != null) featureCells(spec.feature, spec.grid.h);
  return spec;
}

// A symmetry the process can't keep: a mirror or turn that swaps the tool's side, the mould's draw or the build
// direction for its opposite (or a quarter turn that moves it to another axis) would ask the part to be made from both
// sides at once, and the tie and the process would pull it lopsided. Refused by name; a mould in two halves parted at
// the grid's middle maps onto itself under a mirror or half turn across its draw, so that one stands.
export function clash(spec) {
  const sym = spec.symmetry;
  // (milled from several sides: each side's tool is checked as if it were the only one)
  if (Array.isArray(spec.mill)) {
    for (const side of spec.mill) clash({ ...spec, mill: side });
    return spec;
  }
  const way = spec.overhang || spec.mill || spec.cast;
  if (!sym || !way || way === 'none') return spec;
  const g = spec.grid,
    n = g.nz > 1 ? [g.nx, g.ny, g.nz] : [g.nx, g.ny],
    dim = n.length,
    names = 'xyz'.slice(0, dim);
  const two = typeof way === 'object',
    axis = two ? way.draw : String(way).at(-1),
    ax = names.indexOf(axis);
  if (ax < 0) return spec; // (a bad side is refused by its own filter, by name)
  const what = spec.overhang
    ? `printed ${way}`
    : spec.mill
      ? `milled from ${way}`
      : two
        ? `cast in two halves along ${axis}`
        : `cast, drawn off ${way}`;
  const role = spec.overhang ? 'the build direction' : spec.mill ? "the tool's side" : 'the draw';
  const middle = two && 2 * way.parting === n[ax],
    about = dim === 2 ? 'z' : sym.axis || 'z',
    across = [...'xyz'].filter((a) => a !== about && names.includes(a)).includes(axis);
  const fix = two ? `, or part it at the grid's middle (layer ${n[ax] / 2} of ${n[ax]})` : '';
  if ((sym.mirror || '').includes(axis) && !middle)
    refuse(
      'topopt.symmetry',
      `symmetry: ${what}, a part can't be the same mirrored across ${axis} (${role}): mirror across the other axes${fix}`,
      { field: 'symmetry', got: sym },
    );
  const instead = dim === 2 ? `mirror across ${names.replace(axis, '')} instead` : `turn about ${axis}`;
  if (sym.turns === 2 && across && !middle)
    refuse(
      'topopt.symmetry',
      `symmetry: ${what}, a half turn about ${about} turns ${role} round to face the other way: ${instead}${fix}`,
      { field: 'symmetry', got: sym },
    );
  if (sym.turns === 4 && across)
    refuse(
      'topopt.symmetry',
      `symmetry: ${what}, a quarter turn about ${about} moves ${role} onto another axis: ${instead}`,
      { field: 'symmetry', got: sym },
    );
  return spec;
}

// A casting's draw on the grid: one way ('+z'), or two halves from a parting plane, its mm as a layer
function castOn(c, lo, n, h, space) {
  if (typeof c === 'string') return c;
  const ax = 'xyz'.indexOf(c.draw),
    b = space.map(bounds),
    dim = n.length;
  if (ax < 0 || ax >= dim || c.draw.length !== 1)
    refuse('topopt.process', `cast: the draw axis is ${'xyz'.slice(0, dim).split('').join(', ')} (got ${c.draw})`, {
      field: 'cast.draw',
      got: c.draw,
    });
  const at = c.parting ?? (Math.min(...b.map((x) => x[ax])) + Math.max(...b.map((x) => x[dim + ax]))) / 2,
    layer = Math.round((at - lo[ax]) / h);
  if (!(layer >= 0 && layer <= n[ax]))
    refuse(
      'topopt.process',
      `cast: the parting plane at ${fmt(at)} mm is off the grid along ${c.draw} (${fmt(lo[ax])} to ${fmt(lo[ax] + n[ax] * h)} mm)`,
      { field: 'cast.parting', got: at },
    );
  return { draw: c.draw, parting: layer, at: lo[ax] + layer * h };
}

/**
 * How many dimensions a region has: 2 or 3.
 * @param {Region} r
 * @returns {2 | 3}
 */
export function dimension(r) {
  if (r.triangles) return r.flat ? 2 : 3;
  if (r.length != null) return 3;
  if (r.points) return 2;
  return (r.size || r.at).length === 3 ? 3 : 2;
}

/**
 * Whether point pt is inside a region.
 * @param {Region} r @param {number[]} pt
 * @returns {boolean}
 */
export const inside = (r, pt) => insider(r)(pt);

// A test for points inside a region (a closed mesh's is built once: its triangles binned by x and y, then a ray
// straight up from the point crosses the mesh an odd number of times if the point is inside)
const meshTests = new WeakMap();
function insider(r) {
  if (r.triangles) {
    if (!meshTests.has(r.triangles)) meshTests.set(r.triangles, meshInside(r.triangles));
    const test = meshTests.get(r.triangles);
    if (!r.flat) return test;
    // flat: a part in a 2D problem is its section halfway up (a plate's outline, its holes open)
    const b = bounds({ triangles: r.triangles }),
      mid = (b[2] + b[5]) / 2;
    return ([x, y]) => test([x, y, mid]);
  }
  if (r.points) return (pt) => pointInPolygon(pt, r.points); // (even-odd)
  if (r.size) return (pt) => r.size.every((s, a) => Math.abs(pt[a] - r.at[a]) <= s / 2);
  if (r.length != null) {
    const ax = 'xyz'.indexOf(r.axis || 'z'),
      others = [0, 1, 2].filter((a) => a !== ax);
    // A teardrop: a cylinder across the build with a 45° point below it (a boss) or above it (a hole), so it prints
    // unsupported. Along the build, it's a plain cylinder.
    const pa = r.teardrop ? 'xyz'.indexOf(r.teardrop[1]) : -1,
      point = pa >= 0 && pa !== ax ? (r.teardrop[0] === '-' ? -1 : 1) : 0,
      side = others.find((a) => a !== pa);
    return (pt) => {
      if (Math.abs(pt[ax] - r.at[ax]) > r.length / 2) return false;
      if (Math.hypot(pt[others[0]] - r.at[others[0]], pt[others[1]] - r.at[others[1]]) <= r.r) return true;
      const out = point * (pt[pa] - r.at[pa]);
      return point !== 0 && out > 0 && Math.abs(pt[side] - r.at[side]) + out <= r.r * Math.SQRT2;
    };
  }
  return (pt) => dist(pt, r.at) <= r.r;
}
function meshInside(triangles) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const t of triangles)
    for (const [x, y] of t) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  const B = Math.max(1, Math.ceil(Math.sqrt(triangles.length / 4))),
    sx = (x1 - x0) / B || 1,
    sy = (y1 - y0) / B || 1;
  const bins = Array.from({ length: B * B }, () => []),
    bin = (v, lo, s) => Math.min(B - 1, Math.max(0, Math.floor((v - lo) / s)));
  triangles.forEach((t, n) => {
    const xs = t.map((p) => p[0]),
      ys = t.map((p) => p[1]);
    for (let j = bin(Math.min(...ys), y0, sy); j <= bin(Math.max(...ys), y0, sy); j++)
      for (let i = bin(Math.min(...xs), x0, sx); i <= bin(Math.max(...xs), x0, sx); i++) bins[j * B + i].push(n);
  });
  return ([px, py, pz]) => {
    if (px < x0 || px > x1 || py < y0 || py > y1) return false;
    const x = px + 1e-7 * Math.SQRT2,
      y = py + 1e-7 * Math.PI; // off-centre, so the ray meets no edge exactly
    let crossings = 0;
    for (const n of bins[bin(x, x0, sx) + B * bin(y, y0, sy)]) {
      const [a, b, c] = triangles[n],
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (!d) continue;
      const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / d,
        w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / d,
        w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      if (w0 * a[2] + w1 * b[2] + w2 * c[2] > pz) crossings++;
    }
    return crossings % 2 === 1;
  };
}

/**
 * A region grown by d all round, as a support, load or output is caught by the nodes within three quarters of a cell
 * of it: a box's sizes by 2d, a ball's radius (a point's: 0) by d, a cylinder's radius by d and its length by 2d. A
 * polygon or a mesh is returned as it is drawn. cad's flat analysis grows its regions by this same rule.
 * @param {Region} r @param {number} d mm
 * @returns {Region}
 */
export function growRegion(r, d) {
  if (r.triangles || r.points) return r;
  if (r.size) return { ...r, size: r.size.map((s) => s + 2 * d) };
  if (r.length != null) return { ...r, r: r.r + d, length: r.length + 2 * d };
  return { ...r, r: (r.r || 0) + d };
}
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/**
 * A region's bounding box: [min x, min y, (min z), max x, max y, (max z)] in mm.
 * @param {Region} r
 * @returns {number[]}
 */
export function bounds(r) {
  const dim = dimension(r);
  if (r.triangles) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const t of r.triangles)
      for (const p of t)
        for (let a = 0; a < 3; a++) {
          lo[a] = Math.min(lo[a], p[a]);
          hi[a] = Math.max(hi[a], p[a]);
        }
    return r.flat ? [lo[0], lo[1], hi[0], hi[1]] : [...lo, ...hi];
  }
  if (r.points) {
    const xs = r.points.map((p) => p[0]),
      ys = r.points.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const half = r.size
    ? r.size.map((s) => s / 2)
    : r.length != null
      ? [0, 1, 2].map((a) => (a === 'xyz'.indexOf(r.axis || 'z') ? r.length / 2 : r.r))
      : new Array(dim).fill(r.r);
  const lo = r.at.map((c, a) => c - half[a]);
  const hi = r.at.map((c, a) => c + half[a]);
  const pa = r.teardrop && r.length != null ? 'xyz'.indexOf(r.teardrop[1]) : -1;
  if (pa >= 0 && pa !== 'xyz'.indexOf(r.axis || 'z')) {
    if (r.teardrop[0] === '-') lo[pa] = r.at[pa] - r.r * Math.SQRT2;
    else hi[pa] = r.at[pa] + r.r * Math.SQRT2;
  } // its point
  return [...lo, ...hi];
}
