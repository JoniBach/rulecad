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
import {
  grid as makeGrid,
  cellStiffness,
  solve,
  positions,
  jsBackend,
  centreStress,
  vonMises,
  surfaceStress,
  besideHolds,
  material as asMaterial,
} from '@rulecad/fea';

export { jsBackend };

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
 *   then checked against it at its input force, with the force and the output's travel that take it to the limit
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
 * @property {number} [steps] at most this many steps (default 300)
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

// A value as a message gives it back: "none given" for a missing one
const got = (v) => (v === undefined || v === null ? 'none given' : typeof v === 'string' ? `"${v}"` : String(v));

// The numbers a problem gives, each checked by name before any maths: a slip in one (a filter of 0, a missing
// thickness or E) would otherwise surface deep in the solver as a cell with no stiffness, naming none of them
function checkNumbers(p, dim) {
  const above = (v) => typeof v === 'number' && v > 0 && Number.isFinite(v);
  if (p.filter != null && !above(p.filter))
    throw new Error(
      `filter: the filter's radius is a distance above 0 mm, about the thinnest member (got ${got(p.filter)}): ` +
        'leave it out for a cell and a half',
    );
  if (dim === 2 && !above(p.thickness))
    throw new Error(
      `thickness: a flat (2D) problem needs the plate's thickness, in mm above 0 (got ${got(p.thickness)})`,
    );
  checkMaterial(asMaterial(p.material));
  if (p.stress != null && !above(p.stress))
    throw new Error(
      `stress: the limit is a von Mises stress in MPa, above 0 (got ${got(p.stress)}); for the stiffest layout ` +
        'of a share of the space, give volume instead',
    );
  if (p.steps != null && !(Number.isInteger(p.steps) && p.steps >= 1))
    throw new Error(`steps: the most steps to take, a whole number, 1 or more (got ${got(p.steps)})`);
  if (p.bridge != null) {
    if (!p.overhang)
      throw new Error(
        'bridge is the widest gap the printer spans, for a part printed one way up: give overhang too ' +
          "('+z', …), or leave bridge out",
      );
    if (!(typeof p.bridge === 'number' && p.bridge >= 0 && Number.isFinite(p.bridge)))
      throw new Error(`bridge: the widest gap the printer spans, in mm, 0 or more (got ${got(p.bridge)})`);
  }
}

// A material's E and nu, by name (a rule set's modulus and poisson are read as these)
function checkMaterial(mat) {
  if (!(typeof mat?.E === 'number' && mat.E > 0 && Number.isFinite(mat.E)))
    throw new Error(`material: E, the Young's modulus, is in MPa above 0 (got ${got(mat?.E)})`);
  if (!(typeof mat.nu === 'number' && Number.isFinite(mat.nu)))
    throw new Error(`material: nu, the Poisson's ratio, is a number such as 0.35 (got ${got(mat.nu)})`);
}

// The load cases' weights: each a case's name, 0 or more, and at least one above 0 (a case weighted 0 is only solved
// at the end, for its figures; with none above 0 there is nothing to optimise for)
function checkCases(cases, names) {
  const list = names.map((n) => `"${n}"`).join(', ');
  for (const [name, w] of Object.entries(cases || {})) {
    if (!names.includes(name))
      throw new Error(
        `cases: "${name}" is not a load case's name; the load cases are ${list} (a load's case, default "load")`,
      );
    if (!(typeof w === 'number' && w >= 0 && Number.isFinite(w)))
      throw new Error(`cases: the weight of "${name}" is a number, 0 or more (got ${got(w)})`);
  }
  if (!names.some((n) => (cases?.[n] ?? 1) > 0))
    throw new Error(`cases: every load case is weighted 0 (${list}): give at least one a weight above 0`);
}

/**
 * A problem described in shapes, on a grid: each cell inside the space (or a keep region) is free, kept or avoided;
 * supports and loads go on the nodes in or near them that touch material that may be solid. A 3D grid's sides are
 * rounded up to a multiple of 2, 4 or 8 cells (extra cells are outside the space), so multigrid can halve it.
 * @param {Problem} p
 * @returns {object} a spec for optimise(), with origin (the grid's lowest corner, mm) and regions
 */
export function discretise(p) {
  const space = [p.space].flat(),
    keep = p.keep || [],
    avoid = p.avoid || [],
    dim = dimension(space[0]);
  if (!(p.cell > 0 && Number.isFinite(p.cell)))
    throw new Error(`cell: the grid's cell size is a distance above 0 mm (got ${got(p.cell)})`);
  checkNumbers(p, dim);
  // One process at a time: printed (overhang), milled or cast
  if (p.voids != null && !['allowed', 'prevented'].includes(p.voids))
    throw new Error(
      `voids: allowed, or prevented (each kept open to the outside as it is optimised); got "${p.voids}"`,
    );
  const made = ['overhang', 'mill', 'cast'].filter((k) => p[k]);
  if (made.length > 1)
    throw new Error(
      `a part is printed (overhang), milled (mill) or cast (cast), one of them: this problem gives ${made.join(' and ')}`,
    );
  for (const r of [...space, ...keep, ...avoid])
    if (dimension(r) !== dim)
      throw new Error(
        `a ${dimension(r)}D region in a ${dim}D problem: give every region ${dim === 3 ? 'x, y and z' : 'x and y'}`,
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
    throw new Error(
      `cell: ${p.cell} mm cells give a grid of ${n.join(' × ')}, ${fmt(count / 1e6)} million cells, more than ` +
        `the ${MOST_CELLS / 1e6} million this can solve: give a larger cell (the README gives the time and memory a grid takes)`,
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
    if (off) throw new Error(`${what}${r.at ? ` at ${r.at.map(fmt).join(', ')}` : ''} is ${off}`);
    const grown = growRegion(r, h * 0.75),
      within =
        r.size || r.points || r.triangles || r.length != null
          ? insider(grown)
          : (q) => dist(q, r.at) <= (r.r || 0) + h * 0.75;
    const found = [];
    for (let m = 0; m < g.nodes; m++) if (onMaterial[m] && within(at[m])) found.push(m);
    if (!found.length)
      throw new Error(
        `${what}${r.at ? ` at ${r.at.map(fmt).join(', ')}` : ''} isn't on any material: move it onto the space or a keep region, or make it bigger`,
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
      throw new Error(
        "give a stress limit or a strain limit, not both (a strain limit is the stress limit over the material's modulus)",
      );
    if (!(p.strain > 0 && p.strain < 0.2))
      throw new Error(
        `the strain limit is a share of the length, more than 0 and below 0.2: 2% is 0.02 (got ${p.strain})`,
      );
    if (!(mat?.E > 0)) throw new Error("a strain limit needs the material's modulus, E in MPa");
  }
  const stress = p.stress ?? (p.strain != null ? p.strain * mat.E : undefined);
  const names = [...new Set((p.loads || []).map((l) => l.case || 'load'))];
  if (!names.length) throw new Error('a problem needs at least one load');
  const loads = names.map((name) => {
    const f = new Float64Array(g.dofs),
      mine = p.loads.filter((x) => (x.case || 'load') === name),
      total = new Array(dim).fill(0);
    for (const l of mine) {
      if (l.force.length !== dim)
        throw new Error(`the load "${name}" needs a force with ${dim} parts (${axes.split('').join(', ')})`);
      const ns = select(l, `the load "${name}"`);
      for (const m of ns) for (let a = 0; a < dim; a++) f[dim * m + a] += l.force[a] / ns.length;
      for (let a = 0; a < dim; a++) total[a] += l.force[a];
    }
    const { size, moment } = resultant(mine);
    if (!f.some((v) => v !== 0))
      throw new Error(`the load "${name}" has a force of 0: give it a force in N (${axes}), or leave it out`);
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
      throw new Error(
        `the output's direction is along one axis: ${dim === 3 ? '[1, 0, 0], [0, -1, 0], …' : '[1, 0], [0, -1], …'}`,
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
    throw new Error(`robust is true or false (got ${JSON.stringify(p.robust)})`);
  if (p.robust && !p.output && !(stress > 0))
    throw new Error(
      'robust is for a mechanism (with output: the worst of its eroded, as-made and dilated copies) or a stress limit (the lightest layout that keeps it on all three); a volume alone has neither',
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
      steps: p.steps ?? (stress && !p.output ? 1000 : dim === 3 ? 500 : 300),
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
    throw new Error(`a tool's radius is a distance above 0 mm (got ${spec.tool})`);
  if (spec.tool && spec.mill && spec.tool < spec.grid.h)
    throw new Error(
      `a tool's radius of ${fmt(spec.tool)} mm is under a cell (${fmt(spec.grid.h)} mm) and changes nothing on the grid: give cells of ${fmt(down2(spec.tool))} mm or less, or leave the tool out`,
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
function clash(spec) {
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
    throw new Error(
      `symmetry: ${what}, a part can't be the same mirrored across ${axis} (${role}): mirror across the other axes${fix}`,
    );
  const instead = dim === 2 ? `mirror across ${names.replace(axis, '')} instead` : `turn about ${axis}`;
  if (sym.turns === 2 && across && !middle)
    throw new Error(
      `symmetry: ${what}, a half turn about ${about} turns ${role} round to face the other way: ${instead}${fix}`,
    );
  if (sym.turns === 4 && across)
    throw new Error(`symmetry: ${what}, a quarter turn about ${about} moves ${role} onto another axis: ${instead}`);
  return spec;
}

// A casting's draw on the grid: one way ('+z'), or two halves from a parting plane, its mm as a layer
function castOn(c, lo, n, h, space) {
  if (typeof c === 'string') return c;
  const ax = 'xyz'.indexOf(c.draw),
    b = space.map(bounds),
    dim = n.length;
  if (ax < 0 || ax >= dim || c.draw.length !== 1)
    throw new Error(`cast: the draw axis is ${'xyz'.slice(0, dim).split('').join(', ')} (got ${c.draw})`);
  const at = c.parting ?? (Math.min(...b.map((x) => x[ax])) + Math.max(...b.map((x) => x[dim + ax]))) / 2,
    layer = Math.round((at - lo[ax]) / h);
  if (!(layer >= 0 && layer <= n[ax]))
    throw new Error(
      `cast: the parting plane at ${fmt(at)} mm is off the grid along ${c.draw} (${fmt(lo[ax])} to ${fmt(lo[ax] + n[ax] * h)} mm)`,
    );
  return { draw: c.draw, parting: layer, at: lo[ax] + layer * h };
}

// A build direction ('+z', '-y', …) on a dim-D grid, as its axis and sign, or refused by name
function buildAxis(what, up, dim) {
  const ok = typeof up === 'string' && /^[+-][xyz]$/.test(up) && 'xyz'.indexOf(up[1]) < dim;
  if (!ok)
    throw new Error(
      `${what}: the build direction is ${dim === 3 ? '+x, -x, +y, -y, +z or -z' : '+x, -x, +y or -y'} (got ${got(up)})`,
    );
  return { ax: 'xyz'.indexOf(up[1]), sign: up[0] === '-' ? -1 : 1 };
}

/**
 * The density filter: each cell's filtered density is the weighted average of the cells within radius (weights
 * falling linearly to 0 at the radius). apply filters densities; adjoint carries sensitivities back through it.
 * With pad, the grid is taken to stand in empty space: each cell's average counts the cells past the grid's edges as
 * empty (Clausen and Andreassen 2017), so a member along an edge thins like one anywhere else.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {number} radius in cells @param {{ pad?: boolean }} [options]
 */
export function densityFilter({ nx, ny, nz = 1 }, radius, { pad = false } = {}) {
  const reach = Math.ceil(radius) - 1,
    cells = nx * ny * nz,
    rz = nz > 1 ? reach : 0;
  // Each cell's neighbours and their weights, as flat arrays (row r's are at start[r] to start[r + 1])
  const start = new Int32Array(cells + 1),
    index = [],
    weight = [],
    total = new Float64Array(cells);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const e = (k * ny + j) * nx + i;
        for (let c = Math.max(0, k - rz); c <= Math.min(nz - 1, k + rz); c++)
          for (let b = Math.max(0, j - reach); b <= Math.min(ny - 1, j + reach); b++)
            for (let a = Math.max(0, i - reach); a <= Math.min(nx - 1, i + reach); a++) {
              const w = radius - Math.hypot(a - i, b - j, c - k);
              if (w > 0) {
                index.push((c * ny + b) * nx + a);
                weight.push(w);
                total[e] += w;
              } // total: fewer neighbours at the edges
            }
        start[e + 1] = index.length;
      }
  if (pad) {
    let full = 0;
    for (let c = -rz; c <= rz; c++)
      for (let b = -reach; b <= reach; b++)
        for (let a = -reach; a <= reach; a++) full += Math.max(0, radius - Math.hypot(a, b, c));
    total.fill(full);
  }
  const at = Int32Array.from(index),
    w = Float64Array.from(weight),
    scaled = new Float64Array(cells);
  return {
    apply(x, out) {
      for (let e = 0; e < cells; e++) {
        let s = 0;
        for (let k = start[e]; k < start[e + 1]; k++) s += w[k] * x[at[k]];
        out[e] = s / total[e];
      }
      return out;
    },
    adjoint(x, out) {
      for (let e = 0; e < cells; e++) scaled[e] = x[e] / total[e];
      for (let e = 0; e < cells; e++) {
        let s = 0;
        for (let k = start[e]; k < start[e + 1]; k++) s += w[k] * scaled[at[k]];
        out[e] = s;
      }
      return out;
    },
  };
}

/**
 * The overhang filter (Langelaar 2017): printed layer by layer from the bed, a cell can only be as solid as the
 * material under it: the cell itself and its neighbours along each side, in the layer below (3 cells in 2D, 5 in 3D,
 * so nothing overhangs by more than 45°). Smooth minimum and maximum keep it differentiable. apply gives the printable
 * densities, none above 1; adjoint carries sensitivities back through it.
 * With reach, a cell is also held up by a bridge: a run of up to reach solid cells along its own layer, each way along
 * each axis, ending on a cell that something below holds up (the run's cells and that cell's support, all through the
 * smooth minimum). That's what a printer spans: give reach as half the printer's bridge, in cells.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} up the build direction: '+z', '-x', …
 * @param {number} [reach] how many cells a bridge may run from a held cell (0: none)
 */
export function overhangFilter({ nx, ny, nz = 1 }, up, reach = 0) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('overhang', up, dim);
  const cells = n.reduce((p, c) => p * c, 1),
    stride = [1, nx, nx * ny];
  const P = 40,
    eps = 1e-4,
    xi0 = 0.5,
    halfRootEps = 0.5 * Math.sqrt(eps);
  // Layers in build order, and each cell's supports: the cell below it and that cell's neighbours along each other axis
  const layerOf = (e) => {
    const c = Math.floor(e / stride[ax]) % n[ax];
    return sign > 0 ? c : n[ax] - 1 - c;
  };
  const layers = Array.from({ length: n[ax] }, () => []);
  for (let e = 0; e < cells; e++) layers[layerOf(e)].push(e);
  const supports = new Array(cells),
    chains = new Array(cells);
  for (let e = 0; e < cells; e++) {
    if (layerOf(e) === 0) {
      supports[e] = null;
      chains[e] = [];
      continue;
    }
    const below = e - sign * stride[ax],
      list = [below];
    for (let a = 0; a < dim; a++)
      if (a !== ax) {
        const c = Math.floor(below / stride[a]) % n[a];
        if (c > 0) list.push(below - stride[a]);
        if (c < n[a] - 1) list.push(below + stride[a]);
      }
    supports[e] = Int32Array.from(list);
    // Bridges: along each other axis, each way, the runs of 1 to reach cells (the nearest first)
    const runs = [];
    for (let a = 0; a < dim; a++)
      if (a !== ax) {
        const c = Math.floor(e / stride[a]) % n[a];
        for (const dir of [-1, 1])
          for (let d = 1; d <= reach; d++) {
            if (dir < 0 ? c - d < 0 : c + d >= n[a]) break;
            runs.push(Int32Array.from({ length: d }, (_, k) => e + dir * (k + 1) * stride[a]));
          }
      }
    chains[e] = runs;
  }
  // What's kept from apply for adjoint: each cell's printed density and its P-th power, the sums under the smooth
  // maxima (base: the cells below; support: those and the bridges), the smooth minima's slopes, and each bridge's
  // running minima
  const printed = new Float64Array(cells),
    powP = new Float64Array(cells),
    base = new Float64Array(cells),
    baseSum = new Float64Array(cells);
  const support = new Float64Array(cells),
    sums = new Float64Array(cells),
    dSum = new Float64Array(cells),
    dX = new Float64Array(cells);
  const steps = chains.map((runs) => runs.map((r) => new Float64Array(r.length + 1)));
  let lastX = null;
  const smax = (sum, count) => (sum > 0 ? Math.pow(sum, 1 / (P + Math.log(count) / Math.log(xi0))) : 0);
  const Q = (count) => P + Math.log(count) / Math.log(xi0);
  const smin = (a, b) => {
    const d = a - b;
    return 0.5 * (a + b - Math.sqrt(d * d + eps)) + halfRootEps;
  };
  const dsmin = (a, b) => {
    const d = a - b,
      root = Math.sqrt(d * d + eps);
    return [0.5 * (1 - d / root), 0.5 * (1 + d / root)];
  }; // d/da, d/db
  return {
    apply(x, out) {
      lastX = x;
      for (const layer of layers) {
        // What the layer below holds up, cell by cell (a bridge rests on that, not on another bridge)
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) {
            printed[e] = x[e];
            powP[e] = Math.pow(x[e], P);
            dX[e] = 1;
            base[e] = 1;
            continue;
          }
          let s = 0;
          for (const q of sup) s += powP[q];
          if (s < 1e-200) s = 0; // nothing worth the name below (and no denormals for the gradient to blow up on)
          baseSum[e] = s;
          base[e] = smax(s, sup.length);
        }
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) continue;
          // The cell's support: the cells below, and each bridge's running minimum (the run's cells, from the far end's
          // base), all under one smooth maximum
          let s = baseSum[e],
            count = sup.length;
          chains[e].forEach((run, k) => {
            const m = steps[e][k],
              far = run[run.length - 1];
            let v = base[far];
            m[0] = v;
            for (let t = run.length - 1; t >= 0; t--) {
              v = smin(v, x[run[t]]);
              m[run.length - t] = v;
            }
            s += Math.pow(v, P);
            count++;
          });
          if (s < 1e-200) s = 0; // (again, with the bridges in: a denormal here raised to 1/Q − 1 is infinite, and 0 × that is NaN)
          sums[e] = s;
          support[e] = smax(s, count);
          const d = x[e] - support[e],
            root = Math.sqrt(d * d + eps);
          printed[e] = 0.5 * (x[e] + support[e] - root) + halfRootEps;
          dX[e] = 0.5 * (1 - d / root);
          dSum[e] = 0.5 * (1 + d / root); // d printed / d x, d printed / d support
          // No denser than solid: the smooth minimum adds halfRootEps, and the smooth maximum of solid cells below
          // passes 1, so a held solid cell came out at 1.004 (and the kept regions' unsupported share below 0). Where
          // it is held to 1, it no longer moves with either
          if (printed[e] > 1) {
            printed[e] = 1;
            dX[e] = 0;
            dSum[e] = 0;
          }
          powP[e] = Math.pow(printed[e], P);
        }
      }
      out.set(printed);
      return out;
    },
    // Back from the last layer: each cell's sensitivity, plus what it passes on to the cells holding it up
    adjoint(g, out) {
      const lambda = Float64Array.from(g),
        dBase = new Float64Array(cells);
      out.fill(0);
      for (let L = layers.length - 1; L >= 0; L--) {
        const layer = layers[L];
        dBase.fill(0);
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) {
            out[e] += lambda[e] * dX[e];
            continue;
          }
          out[e] += lambda[e] * dX[e];
          if (!sums[e]) continue;
          const count = sup.length + chains[e].length,
            common = lambda[e] * dSum[e] * (1 / Q(count)) * Math.pow(sums[e], 1 / Q(count) - 1) * P;
          for (const q of sup) if (printed[q] > 0) lambda[q] += (common * powP[q]) / printed[q];
          chains[e].forEach((run, k) => {
            const m = steps[e][k],
              v = m[run.length];
            if (!(v > 0)) return;
            let gv = common * Math.pow(v, P - 1);
            // Back along the run: each step was smin(the running minimum so far, the run cell's density)
            for (let t = 0; t < run.length; t++) {
              const [da, db] = dsmin(m[run.length - t - 1], x_of(run[t]));
              out[run[t]] += gv * db;
              gv *= da;
            }
            dBase[run[run.length - 1]] += gv;
          });
        }
        // What the bridges asked of this layer's bases: on to the cells below
        for (const e of layer) {
          const sup = supports[e];
          if (!sup || !dBase[e] || !baseSum[e]) continue;
          const common = dBase[e] * (1 / Q(sup.length)) * Math.pow(baseSum[e], 1 / Q(sup.length) - 1) * P;
          for (const q of sup) if (printed[q] > 0) lambda[q] += (common * powP[q]) / printed[q];
        }
      }
      return out;
    },
  };
  // (the densities apply was last given: kept for adjoint's bridges)
  function x_of(e) {
    return lastX[e];
  }
}

/**
 * Ties cells that must be alike: mirror images across the grid's middle planes (mirror: 'x', 'xy', …), the copies of
 * a turn about its middle (turns 2 or 4, about axis: z by default, the 2D grid's own), and every cell along an axis
 * (extrude: 'x', 'y' or 'z', a constant section along it). Each design density is replaced by the average over its
 * group's free cells (passive marks the cells that are not free: nonzero), so the design is the same in every copy.
 * The average is its own adjoint (the matrix is symmetric), so adjoint is apply. Null when nothing is tied.
 * @param {{ nx: number, ny: number, nz?: number }} size
 * @param {{ mirror?: string, turns?: number, axis?: string, extrude?: string }} o @param {Int8Array} [passive]
 */
export function tieFilter({ nx, ny, nz = 1 }, { mirror = '', turns = 1, axis, extrude } = {}, passive) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = n.reduce((p, c) => p * c, 1),
    names = 'xyz'.slice(0, dim);
  const bad = [...mirror].find((a) => !names.includes(a));
  if (bad) throw new Error(`symmetry: mirror across ${names.split('').join(', ')} (got "${mirror}")`);
  if (![1, 2, 4].includes(turns))
    throw new Error(`symmetry: turns is 2 or 4, the turns a grid of cubes maps onto itself by (got ${turns})`);
  if (extrude != null && !names.includes(extrude))
    throw new Error(`extrude: along ${names.split('').join(', ')} (got "${extrude}")`);
  const about = dim === 2 ? 'z' : axis || 'z';
  if (!'xyz'.includes(about) || about.length !== 1) throw new Error(`symmetry: turns about x, y or z (got "${axis}")`);
  // The plane a turn is in, and a quarter turn needs it square
  const [p, q] = [0, 1, 2].filter((a) => a < dim && a !== 'xyz'.indexOf(about));
  if (turns === 4 && n[p] !== n[q])
    throw new Error(
      `symmetry: a quarter turn about ${about} needs a square grid across it (${n[p]} by ${n[q]} cells): make the space as wide both ways`,
    );
  if (!mirror && turns === 1 && extrude == null) return null;
  const parent = Int32Array.from({ length: cells }, (_, e) => e),
    find = (e) => {
      while (parent[e] !== e) e = parent[e] = parent[parent[e]];
      return e;
    };
  const join = (a, b) => {
    const ra = find(a),
      rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  const stride = [1, nx, nx * ny],
    ix = (c) => c.reduce((s, v, a) => s + v * stride[a], 0);
  for (let e = 0; e < cells; e++) {
    const c = n.map((_, a) => Math.floor(e / stride[a]) % n[a]);
    for (const a of mirror) {
      const m = [...c];
      m[names.indexOf(a)] = n[names.indexOf(a)] - 1 - c[names.indexOf(a)];
      join(e, ix(m));
    }
    if (turns === 2) {
      const m = [...c];
      m[p] = n[p] - 1 - c[p];
      m[q] = n[q] - 1 - c[q];
      join(e, ix(m));
    }
    if (turns === 4) {
      const m = [...c];
      m[p] = n[q] - 1 - c[q];
      m[q] = c[p];
      join(e, ix(m));
    }
    if (extrude != null) {
      const a = names.indexOf(extrude);
      if (c[a] > 0) {
        const m = [...c];
        m[a] = 0;
        join(e, ix(m));
      }
    }
  }
  // Each group's free cells, as flat arrays (group g's are at start[g] to start[g + 1])
  const groups = new Map();
  for (let e = 0; e < cells; e++)
    if (!passive || !passive[e]) {
      const r = find(e);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(e);
    }
  const lists = [...groups.values()],
    start = new Int32Array(lists.length + 1),
    members = Int32Array.from(lists.flat());
  lists.forEach((l, g) => {
    start[g + 1] = start[g] + l.length;
  });
  const apply = (x, out) => {
    if (out !== x) out.set(x);
    for (let g = 0; g < lists.length; g++) {
      let s = 0;
      for (let k = start[g]; k < start[g + 1]; k++) s += x[members[k]];
      s /= start[g + 1] - start[g];
      for (let k = start[g]; k < start[g + 1]; k++) out[members[k]] = s;
    }
    return out;
  };
  return { apply, adjoint: apply, groups: lists.length };
}

/**
 * No undercuts from a direction: a tool coming in from one side (milling, from up: '+z' cuts down from above) or a
 * mould drawn off that way (casting) reaches a cell only through the cells between it and that side, so a cell is
 * at least as solid as every cell on its way out. Each cell's density is the smooth maximum of its own and the one
 * before it on that way (a chain along each line, smooth so it has a gradient: Gersborg and Andreassen 2011 ask the
 * same of a casting by a sum along the line). With parting, a mould in two halves: the cells from the parting layer
 * on (towards +) are drawn off one way, those before it the other. apply gives the densities the process can make;
 * adjoint carries sensitivities back through it.
 * With draft (degrees, a mould's), the part also narrows towards the side it is drawn off: every `every` layers in
 * from that side, a cell is at least as solid as its neighbours (the 3 or 9 round it, across the axis) in the layer
 * before, so a wall steps out a cell each `every` layers, `every` the whole layers in 1 / tan(draft): at least the
 * draft asked, at the grid's resolution. Refused by name when no step fits in the grid (a degree on a coarse grid).
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} from the side the tool comes from, or (with
 * parting) the draw axis, 'z' @param {number} [parting] with a two-part mould, the first layer of the + half (0 to n)
 * @param {{ draft?: number }} [o]
 */
export function drawFilter({ nx, ny, nz = 1 }, from, parting, { draft } = {}) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    ax = 'xyz'.indexOf(String(from).at(-1)),
    cells = n.reduce((p, c) => p * c, 1);
  const two = parting != null,
    sign = from[0] === '-' ? -1 : 1;
  if (ax < 0 || ax >= dim || (!two && !/^[+-]/.test(from)))
    throw new Error(
      `the tool's side is ${dim === 3 ? '+x, -x, +y, -y, +z or -z' : '+x, -x, +y or -y'}${two ? ', or with a parting plane the draw axis, x, y or z' : ''} (got ${from})`,
    );
  if (two && !(Number.isInteger(parting) && parting >= 0 && parting <= n[ax]))
    throw new Error(`the parting plane is a layer from 0 to ${n[ax]} (got ${parting})`);
  const strides = [1, nx, nx * ny],
    stride = strides[ax],
    eps = 1e-6;
  // A draft: a step out every `every` layers; the longest run of layers a half has must hold at least one step
  const every = draftEvery(draft),
    longest = two ? Math.max(parting, n[ax] - parting) : n[ax];
  if (every && every >= longest)
    throw new Error(
      `a draft of ${fmt(draft)}° steps out a cell every ${every} layers, and this grid has ${longest} along ${'xyz'[ax]}${two ? ' in its deeper half' : ''}: give it more than ${every} layers there (smaller cells), or more draft`,
    );
  // Each line along the axis as a list of chains, each from the side its tool or mould half comes from inwards
  const chains = [];
  for (let e = 0; e < cells; e++) {
    if (Math.floor(e / stride) % n[ax]) continue;
    const line = Array.from({ length: n[ax] }, (_, k) => e + k * stride);
    if (two) {
      chains.push(Int32Array.from(line.slice(parting).reverse()), Int32Array.from(line.slice(0, parting)));
    } else chains.push(Int32Array.from(sign > 0 ? [...line].reverse() : line));
  }
  const slopeIn = new Float64Array(cells),
    slopePrev = new Float64Array(cells);
  if (!every)
    return {
      apply(x, out) {
        for (const c of chains) {
          let v = 0;
          for (let k = 0; k < c.length; k++) {
            const e = c[k],
              t = x[e];
            if (k === 0) {
              v = t;
              slopeIn[e] = 1;
              slopePrev[e] = 0;
              out[e] = v;
              continue;
            }
            const d = v - t,
              root = Math.sqrt(d * d + eps);
            slopePrev[e] = 0.5 * (1 + d / root);
            slopeIn[e] = 0.5 * (1 - d / root);
            // (never below the larger of the two, so a cell is never less solid than one on its way out, and at most
            // 1: a full cell stays full; past it the chain is solid and nothing before it changes that)
            v = 0.5 * (v + t + root);
            if (v >= 1) {
              v = 1;
              slopePrev[e] = slopeIn[e] = 0;
            }
            out[e] = v;
          }
        }
        return out;
      },
      adjoint(g, out) {
        for (const c of chains) {
          let carry = 0; // what the cells further in ask of this one's output
          for (let k = c.length - 1; k >= 0; k--) {
            const e = c[k],
              total = g[e] + carry;
            out[e] = total * slopeIn[e];
            carry = total * slopePrev[e];
          }
        }
        return out;
      },
    };
  // With a draft, layer by layer from each half's side: what a cell takes from the layer before is that layer's cell
  // under it, or on a step layer the smooth maximum of it and its neighbours across the axis (a chain of pairwise
  // smooth maxima, each never below the larger, at most 1)
  const across = [0, 1, 2].filter((a) => a < dim && a !== ax),
    depth = new Int32Array(cells),
    prev = new Int32Array(cells).fill(-1),
    order = [];
  for (const c of chains)
    for (let k = 0; k < c.length; k++) {
      depth[c[k]] = k;
      if (k) prev[c[k]] = c[k - 1];
    }
  for (let k = 0; k < n[ax]; k++) for (const c of chains) if (k < c.length) order.push(c[k]); // layer by layer
  const ring = new Array(cells); // a step layer's cell: the cells before it, its own first
  for (const e of order) {
    if (!depth[e] || depth[e] % every) continue;
    const p = prev[e],
      list = [p],
      co = across.map((a) => Math.floor(p / strides[a]) % n[a]);
    const offs =
      across.length === 1
        ? [[-1], [1]]
        : [
            [-1, -1],
            [0, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ];
    for (const o of offs)
      if (o.every((d, i) => co[i] + d >= 0 && co[i] + d < n[across[i]]))
        list.push(p + o.reduce((s, d, i) => s + d * strides[across[i]], 0));
    ring[e] = { list: Int32Array.from(list), a: new Float64Array(list.length), b: new Float64Array(list.length) };
  }
  const v = new Float64Array(cells),
    carry = new Float64Array(cells);
  const smax = (a, b) => {
    const d = a - b,
      root = Math.sqrt(d * d + eps);
    let s = 0.5 * (a + b + root),
      da = 0.5 * (1 + d / root),
      db = 0.5 * (1 - d / root);
    if (s >= 1) {
      s = 1;
      da = db = 0;
    }
    return [s, da, db];
  };
  return {
    every,
    apply(x, out) {
      for (const e of order) {
        if (!depth[e]) {
          v[e] = x[e];
          slopeIn[e] = 1;
          slopePrev[e] = 0;
          out[e] = v[e];
          continue;
        }
        let held = v[prev[e]];
        const r = ring[e];
        if (r) {
          held = v[r.list[0]];
          for (let k = 1; k < r.list.length; k++) {
            const [s, da, db] = smax(held, v[r.list[k]]);
            r.a[k] = da;
            r.b[k] = db;
            held = s;
          }
        }
        const [s, dp, dx] = smax(held, x[e]);
        slopePrev[e] = dp;
        slopeIn[e] = dx;
        v[e] = out[e] = s;
      }
      return out;
    },
    adjoint(g, out) {
      carry.fill(0);
      for (let i = order.length - 1; i >= 0; i--) {
        const e = order[i],
          total = g[e] + carry[e];
        out[e] = total * slopeIn[e];
        if (!depth[e]) continue;
        let gh = total * slopePrev[e];
        const r = ring[e];
        if (!r) {
          carry[prev[e]] += gh;
          continue;
        }
        for (let k = r.list.length - 1; k >= 1; k--) {
          carry[r.list[k]] += gh * r.b[k];
          gh *= r.a[k];
        }
        carry[r.list[0]] += gh;
      }
      return out;
    },
  };
}

/**
 * A milling tool's size: a flat end mill of radius r (cells) cutting from one side reaches a cell only if its whole
 * end fits beside it, so in each layer across the tool's axis the part is closed by a disc of that radius (dilated,
 * then eroded: Sigmund 2007's morphology filters, the smooth maximum and minimum as the log of a mean of
 * exponentials). A pocket narrower than the tool fills, and every inside corner seen from the tool is rounded to at
 * least its radius. After the draw filter, whose layers only grow away from the tool, this is exactly what a flat end
 * mill can cut (Langelaar 2019 models the tool's size the same way). Beyond the grid is empty: the tool may run past
 * its edge. In 2D, from +z or -z: the plate's profile cut through its thickness (a router or end mill along z), its
 * one layer the whole grid. apply gives the densities; adjoint carries sensitivities back through it.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} from the tool's side, '+z'
 * @param {number} radius the tool's radius, in cells (at least 1)
 */
export function toolFilter({ nx, ny, nz = 1 }, from, radius) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    ax = 'xyz'.indexOf(String(from).at(-1)),
    cells = n.reduce((p, c) => p * c, 1);
  if (ax < 0 || !/^[+-][xyz]$/.test(from))
    throw new Error(
      `the tool's side is +x, -x, +y, -y, +z or -z${dim === 2 ? ' (z: through the plate)' : ''} (got ${from})`,
    );
  if (!(radius >= 1))
    throw new Error(
      `a tool's radius under a cell changes nothing on the grid (got ${fmt(radius)} cells): give a bigger tool or smaller cells`,
    );
  // The layer's own axes (u, and v in 3D or through a plate), padded by R cells each side, and the disc's offsets
  const [ua, va] = [0, 1, 2].filter((a) => a < dim && a !== ax),
    R = Math.floor(radius + 1e-9),
    strides = [1, nx, nx * ny];
  n[2] = n[2] || 1; // (a plate's one layer through its thickness)
  const nu = n[ua],
    nv = va == null ? 1 : n[va],
    pu = nu + 2 * R,
    pv = va == null ? 1 : nv + 2 * R,
    pad = va == null ? 0 : R;
  const offs = [];
  for (let dv = -pad; dv <= pad; dv++)
    for (let du = -R; du <= R; du++) if (du * du + dv * dv <= radius * radius + 1e-9) offs.push([du, dv]);
  const N = offs.length,
    beta = 10 * Math.log(N) + 10; // (a lone solid cell dilates to about 1 − ln N / beta: 0.9 or more)
  // Each cell of a layer, padded: its neighbours' places in the padded layer (for the erosion) and in the grid (for
  // the dilation: -1 beyond it, which is empty)
  const P = pu * pv,
    layers = n[ax],
    inGrid = new Int32Array(P * N).fill(-1);
  const cellOf = (L, u, v) => L * strides[ax] + u * strides[ua] + (va == null ? 0 : v * strides[va]);
  for (let pv0 = 0; pv0 < pv; pv0++)
    for (let pu0 = 0; pu0 < pu; pu0++)
      offs.forEach(([du, dv], k) => {
        const u = pu0 - R + du,
          v = pv0 - pad + dv;
        if (u >= 0 && u < nu && v >= 0 && v < nv) inGrid[(pv0 * pu + pu0) * N + k] = u + v * nu; // (the layer's own index)
      });
  const dil = new Float64Array(layers * P),
    sumD = new Float64Array(layers * P),
    sumE = new Float64Array(cells),
    lx = new Float64Array(nu * nv);
  // (each exponential once a cell, not once an offset: the optimality criteria's bisection applies this some 30 times a step)
  const gD = new Float64Array(P),
    ex = new Float64Array(cells),
    eD = new Float64Array(layers * P); // exp(beta x), exp(beta (1 - dilated)), for adjoint
  const offAt = Int32Array.from(offs, ([du, dv]) => dv * pu + du),
    cellAt = new Int32Array(nu * nv * layers);
  for (let L = 0; L < layers; L++)
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) cellAt[L * nu * nv + u + v * nu] = cellOf(L, u, v);
  const padded = (u, v) => (v + pad) * pu + (u + R);
  return {
    apply(x, out) {
      for (let L = 0; L < layers; L++) {
        const base = L * nu * nv,
          LP = L * P;
        for (let q = 0; q < nu * nv; q++) {
          const e = cellAt[base + q];
          ex[e] = Math.exp(beta * x[e]);
          lx[q] = ex[e];
        }
        // Dilated: the log of the mean of exp(beta x) over the disc, on the padded layer (beyond the grid: empty, exp 0 = 1)
        for (let p = 0; p < P; p++) {
          let s = 0;
          for (let k = 0; k < N; k++) {
            const q = inGrid[p * N + k];
            s += q < 0 ? 1 : lx[q];
          }
          sumD[LP + p] = s;
          dil[LP + p] = Math.log(s / N) / beta;
          eD[LP + p] = Math.exp(beta * (1 - dil[LP + p]));
        }
        // Eroded: one less the dilation of one less, over the disc round each cell in the grid
        for (let v = 0; v < nv; v++)
          for (let u = 0; u < nu; u++) {
            const c = LP + padded(u, v),
              e = cellAt[base + u + v * nu];
            let s = 0;
            for (let k = 0; k < N; k++) s += eD[c + offAt[k]];
            sumE[e] = s;
            out[e] = 1 - Math.log(s / N) / beta;
          }
      }
      return out;
    },
    adjoint(g, out) {
      for (let L = 0; L < layers; L++) {
        const base = L * nu * nv,
          LP = L * P;
        gD.fill(0);
        for (let v = 0; v < nv; v++)
          for (let u = 0; u < nu; u++) {
            const c = padded(u, v),
              e = cellAt[base + u + v * nu],
              w = g[e] / sumE[e];
            for (let k = 0; k < N; k++) {
              const p = c + offAt[k];
              gD[p] += w * eD[LP + p];
            }
          }
        for (let q = 0; q < nu * nv; q++) out[cellAt[base + q]] = 0;
        for (let p = 0; p < P; p++) {
          if (!gD[p]) continue;
          const w = gD[p] / sumD[LP + p];
          for (let k = 0; k < N; k++) {
            const q = inGrid[p * N + k];
            if (q >= 0) {
              const e = cellAt[base + q];
              out[e] += w * ex[e];
            }
          }
        }
      }
      return out;
    },
  };
}

/**
 * The thinnest member a process makes (a printer's two lines, a resin printer's smallest feature): the part opened by
 * a ball of radius r cells (eroded, then dilated: Sigmund 2007's morphology filters, the smooth minimum and maximum as
 * the log of a mean of exponentials, as toolFilter). A member narrower than the ball's 2r + 1 cells goes; one as wide
 * or wider stays, and every outside corner is rounded to r. Beyond the grid is empty, so a member along the grid's
 * edge is held to the same width. A disc in 2D, a ball in 3D. apply gives the densities; adjoint carries
 * sensitivities back through it.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {number} radius in cells, a whole number from 1
 */
export function featureFilter({ nx, ny, nz = 1 }, radius) {
  if (!(Number.isInteger(radius) && radius >= 1))
    throw new Error(`a feature's radius is a whole number of cells from 1 (got ${radius})`);
  const R = radius,
    dim = nz > 1 ? 3 : 2,
    Rz = dim === 3 ? R : 0,
    cells = nx * ny * nz;
  const px = nx + 2 * R,
    py = ny + 2 * R,
    pz = nz + 2 * Rz,
    P = px * py * pz;
  const ball = [];
  for (let dz = -Rz; dz <= Rz; dz++)
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy + dz * dz <= R * R + 1e-9) ball.push([dx, dy, dz]);
  const N = ball.length,
    beta = 10 * Math.log(N) + 10,
    offAt = Int32Array.from(ball, ([dx, dy, dz]) => dx + dy * px + dz * px * py);
  // Each padded cell's ball in the grid (-1 beyond it: empty), and each grid cell's padded place
  const inGrid = new Int32Array(P * N).fill(-1),
    at = new Int32Array(cells);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) at[i + j * nx + k * nx * ny] = i + R + (j + R) * px + (k + Rz) * px * py;
  for (let k = 0; k < pz; k++)
    for (let j = 0; j < py; j++)
      for (let i = 0; i < px; i++) {
        const p = i + j * px + k * px * py;
        for (let q = 0; q < N; q++) {
          const [dx, dy, dz] = ball[q],
            gi = i - R + dx,
            gj = j - R + dy,
            gk = k - Rz + dz;
          if (gi >= 0 && gi < nx && gj >= 0 && gj < ny && gk >= 0 && gk < nz)
            inGrid[p * N + q] = gi + gj * nx + gk * nx * ny;
        }
      }
  const eB = Math.exp(beta),
    F = new Float64Array(cells),
    T = new Float64Array(P),
    E = new Float64Array(P),
    S = new Float64Array(cells),
    gE = new Float64Array(P);
  return {
    radius: R,
    apply(x, out) {
      for (let e = 0; e < cells; e++) F[e] = Math.exp(beta * (1 - x[e]));
      // Eroded, on the padded grid: one less the smooth maximum of one less (beyond the grid: empty, exp(beta))
      for (let p = 0; p < P; p++) {
        let t = 0;
        for (let q = 0; q < N; q++) {
          const g = inGrid[p * N + q];
          t += g < 0 ? eB : F[g];
        }
        T[p] = t;
        E[p] = Math.exp(beta * (1 - Math.log(t / N) / beta));
      }
      // Dilated, back on the grid
      for (let e = 0; e < cells; e++) {
        const c = at[e];
        let s = 0;
        for (let q = 0; q < N; q++) s += E[c + offAt[q]];
        S[e] = s;
        out[e] = Math.log(s / N) / beta;
      }
      return out;
    },
    adjoint(g, out) {
      gE.fill(0);
      for (let e = 0; e < cells; e++) {
        const c = at[e],
          w = g[e] / S[e];
        for (let q = 0; q < N; q++) gE[c + offAt[q]] += w * E[c + offAt[q]];
      }
      out.fill(0);
      for (let p = 0; p < P; p++) {
        if (!gE[p]) continue;
        const w = gE[p] / T[p];
        for (let q = 0; q < N; q++) {
          const e = inGrid[p * N + q];
          if (e >= 0) out[e] += w * F[e];
        }
      }
      return out;
    },
  };
}

/**
 * A feature (the thinnest member, mm) on a grid of cells h mm: the ball's radius in cells, the least whose 2r + 1
 * cells across are at least the feature. 0 where a cell is already as wide (every member on the grid is at least
 * one), 1 up to three cells. Refused by name past three cells: optimised under a ball of 2 cells, a cantilever came
 * out speckled with loose cells and over twice as flexible (450 against 199), so give cells of at least a third of the
 * feature instead (or a smaller feature).
 * @param {number} feature mm @param {number} h mm
 */
export function featureCells(feature, h) {
  if (!(feature > 0)) throw new Error(`a feature is the thinnest member, a distance above 0 mm (got ${feature})`);
  const r = Math.max(0, Math.ceil((feature / h - 1) / 2 - 1e-9));
  // (the cells that hold it are at least a third of it, rounded up, and the feature held is at most three cells,
  // rounded down: rounded to the nearest, 4 mm on 1 mm cells asked for 1.33 mm cells, 3.99 mm across, refused again)
  if (r > 1)
    throw new Error(
      `a feature of ${fmt(feature)} mm is more than three cells (${fmt(3 * h)} mm) across: the optimiser holds members to three cells at most, so give cells of ${fmt(up2(feature / 3))} mm or more, or a feature of ${fmt(down2(3 * h))} mm or less`,
    );
  return r;
}

/**
 * The solid cells of a result in members thinner than 2r + 1 cells: those the feature filter would take away.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ radius: number, iso?: number }} o
 * @returns {{ count: number, cells: number[] }}
 */
export function thin(size, density, { radius, iso = 0.5 }) {
  const f = featureFilter(size, radius),
    solid = Float64Array.from(density, (d) => (d >= iso ? 1 : 0)),
    kept = f.apply(solid, new Float64Array(solid.length));
  const cells = [];
  for (let e = 0; e < solid.length; e++) if (solid[e] && kept[e] < 0.5) cells.push(e);
  return { count: cells.length, cells };
}

/**
 * What a process can make, as one filter: milled from one side or more (mill: '+z' or ['+z', '-x']), each with the
 * tool's radius (tool, cells) if given, or cast (cast: '+z', or { draw, parting } with parting a layer) with its
 * draft (degrees). Milled from several sides (Langelaar 2019's multi-axis machining, one setup a side), a cell is
 * left only if no side's tool can reach it: the smooth minimum of what each side leaves (the smaller where they are
 * alike, so a full cell stays full; within ½√ε = 0.0005 of it elsewhere; at least 0). One side and no tool is drawFilter itself. Null for a part neither milled nor cast.
 * @param {{ nx: number, ny: number, nz?: number }} size
 * @param {{ mill?: string | string[], tool?: number, cast?: string | { draw: string, parting: number }, draft?: number }} o
 */
export function processFilter(size, { mill, tool, cast, draft }) {
  if (tool && !mill) throw new Error("a tool's radius is for a milled part (mill): a mould has no tool");
  if (draft && !cast)
    throw new Error(
      `a draft is for a cast or moulded part (cast)${mill ? ": a milled part's walls come out straight down the tool's side" : ''}`,
    );
  if (!mill && !cast) return null;
  const cells = size.nx * size.ny * (size.nz || 1),
    eps = 1e-6,
    halfRootEps = 0.5 * Math.sqrt(eps);
  if (cast)
    return typeof cast === 'string'
      ? drawFilter(size, cast, undefined, { draft })
      : drawFilter(size, cast.draw, cast.parting, { draft });
  const sides = [mill].flat();
  if (!sides.length) throw new Error("mill: give the side or sides the tool comes from, '+z' or ['+z', '-x']");
  const twice = sides.find((s, i) => sides.indexOf(s) !== i);
  if (twice) throw new Error(`mill: the side ${twice} is given twice`);
  // (a plate, 2D, cut through from +z or -z: every cell is a column through it, so no undercuts, only the tool's size)
  const through = (s) => (!size.nz || size.nz === 1 ? /^[+-]z$/.test(s) : false);
  if (sides.some(through) && !tool)
    throw new Error(
      "a plate cut through from +z or -z has no undercuts to keep out: give the tool's radius (tool), the one thing that limits its profile",
    );
  const paths = sides.map((s) => ({
    draw: through(s) ? null : drawFilter(size, s),
    tool: tool ? toolFilter(size, s, tool) : null,
    a: new Float64Array(cells),
    b: new Float64Array(cells),
  }));
  if (paths.length === 1 && !tool) return paths[0].draw;
  // Each side's leavings, and the running smooth minimum's slopes (k: the minimum so far, against side k's)
  const slopeRun = paths.map(() => new Float64Array(cells)),
    slopeSide = paths.map(() => new Float64Array(cells)),
    g1 = new Float64Array(cells),
    g2 = new Float64Array(cells);
  const run = new Float64Array(cells),
    add = new Float64Array(cells);
  const one = (p, x) => {
    if (p.draw) p.draw.apply(x, p.a);
    else p.a.set(x);
    if (p.tool) p.tool.apply(p.a, p.b);
    else p.b.set(p.a);
    return p.b;
  };
  const oneBack = (p, g, out) => {
    if (p.tool) p.tool.adjoint(g, g1);
    else g1.set(g);
    if (p.draw) p.draw.adjoint(g1, out);
    else out.set(g1);
    return out;
  };
  return {
    sides,
    apply(x, out) {
      out.set(one(paths[0], x));
      for (let k = 1; k < paths.length; k++) {
        const b = one(paths[k], x),
          sr = slopeRun[k],
          ss = slopeSide[k];
        for (let e = 0; e < cells; e++) {
          const d = out[e] - b[e],
            root = Math.sqrt(d * d + eps);
          let s = 0.5 * (out[e] + b[e] - root) + halfRootEps;
          sr[e] = 0.5 * (1 - d / root);
          ss[e] = 0.5 * (1 + d / root);
          if (s <= 0) {
            s = 0;
            sr[e] = ss[e] = 0;
          }
          out[e] = s;
        }
      }
      return out;
    },
    adjoint(g, out) {
      run.set(g);
      out.fill(0);
      for (let k = paths.length - 1; k >= 1; k--) {
        for (let e = 0; e < cells; e++) {
          g2[e] = run[e] * slopeSide[k][e];
          run[e] *= slopeRun[k][e];
        }
        oneBack(paths[k], g2, add);
        for (let e = 0; e < cells; e++) out[e] += add[e];
      }
      oneBack(paths[0], run, add);
      for (let e = 0; e < cells; e++) out[e] += add[e];
      return out;
    },
  };
}

// A draft (degrees) as the whole layers a wall takes to step out a cell: 1 / tan, rounded down, so at least the draft
// asked (0: no draft). Refused by name outside 0 to 45°.
function draftEvery(draft) {
  if (draft == null || draft === 0) return 0;
  if (!(draft > 0 && draft <= 45))
    throw new Error(`a draft is an angle in degrees, more than 0 and up to 45 (got ${draft})`);
  return Math.max(1, Math.floor(1 / Math.tan((draft * Math.PI) / 180) + 1e-9));
}

// A stress-limited run's sharpening phase: the projection's sharpness at each level, the most steps at each, and the
// grey share it stops under (the share of design cells between a tenth and nine tenths: see grey). 16 and 32 alone
// left the tests' cantilever at 20 MPa 11 to 13% grey: each step up in sharpness takes a grey band off every edge,
// and the steps after it put some back as members slim
const SHARPEN = [16, 32, 64],
  SHARP = [25, 50, 50],
  GREY = 0.1;
const SUPPORT = 10; // what a kept cell nothing holds up costs, in the part's compliances, over the kept cells
const ERODE = 0.7,
  DILATE = 0.3,
  DILATE_EVERY = 10,
  ETA_MADE = 0.5; // the robust formulation: the eroded and dilated copies' thresholds (the design as made at 0.5), and how often a mechanism's dilated volume target follows
const VENT = 10; // voids prevented: the virtual temperature's cap, in the even spread's
// A mechanism that barely moves: its output, as made, travels less than this share of the first step's travel (either
// way; the even block it starts from moves its output the way it is pushed). A choice: on the tests' inverters the
// first step moves 0.05 to 0.2 mm, a working layout 8 to 40 times as far, and the robust PLA inverter that held still
// under a strain limit 0.17 times as far
const MOVES = 1;
// How many more runs a stress-limited optimisation may take, its cells' centres held to a lower limit each time, while
// its part as drawn reads over the limit at its surface (the tests' cantilever at 30 MPa on 2 mm cells: 3.9% over
// after one more run, within after two)
const CORRECT = 2;

/**
 * The problem as a function of the design densities x (one per cell, 0 to 1), at projection sharpness beta:
 * physical(x, beta) gives the densities the part is made of (filtered, printable, projected, kept and avoided cells
 * set); evaluate(x, beta) analyses it and gives the compliance (summed over the load cases by weight, N·mm), the
 * gradient of the material used (dv), and dc, the gradient with respect to x of what the optimiser minimises: the
 * compliance plus penalty. With a build direction (overhang) and keep regions, penalty is what kept material nothing
 * holds up costs: SUPPORT (10) times the compliance times unsupported (the share of the kept material left hanging,
 * 0 to 1); its gradient, dpenalty, holds its weight (SUPPORT times the compliance) at its value at x, as the optimiser
 * renews it each step. dcompliance is the compliance's own gradient (dc less dpenalty). Without both, penalty is 0 and
 * dc is dcompliance. Cases weighted 0 are only solved with evaluate(x, beta, { all: true }).
 * @param {ReturnType<typeof discretise>} spec
 * @param {{ method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend }} [options]
 */
export function model(spec, { method, backend = jsBackend } = {}) {
  clash(spec);
  spec = { ...spec, material: asMaterial(spec.material) }; // (a spec built by hand may give a rule set's spelling)
  // (a spec built by hand is checked as discretise checks a problem: these three would give cells no stiffness)
  if (!(spec.filter > 0 && Number.isFinite(spec.filter)))
    throw new Error(
      `filter: the filter's radius is a distance above 0 mm, about the thinnest member (got ${got(spec.filter)})`,
    );
  checkMaterial(spec.material);
  if (!spec.grid?.nz && !(spec.thickness > 0 && Number.isFinite(spec.thickness)))
    throw new Error(
      `thickness: a flat (2D) spec needs the plate's thickness, in mm above 0 (got ${got(spec.thickness)})`,
    );
  const g = makeGrid(spec.grid),
    dim = g.dim,
    cells = g.cells,
    m = g.cellDofs,
    ke = cellStiffness(spec.material.nu, dim);
  const { passive, penal } = spec,
    E = spec.material.E,
    Emin = E * 1e-9,
    ETA = 0.5,
    size = dim === 3 ? g.h : spec.thickness;
  const solver = method || (dim === 3 ? 'mg' : 'direct'),
    tol = solver === 'direct' ? undefined : 1e-6;
  const filter = densityFilter(spec.grid, spec.filter / spec.grid.h, { pad: !!(spec.robust && spec.output) }),
    print = spec.overhang
      ? overhangFilter(spec.grid, spec.overhang, spec.bridge ? Math.floor(spec.bridge / 2 / spec.grid.h) : 0)
      : null;
  // Milled or cast: no undercuts from the tool's side or the mould's draw; symmetric or extruded: cells tied together
  // (milled from more than one side, or with a tool's size, or cast with a draft: processFilter combines them)
  const draw = processFilter(spec.grid, {
    mill: spec.mill,
    cast: spec.cast,
    draft: spec.draft,
    tool: spec.tool ? spec.tool / spec.grid.h : undefined,
  });
  // Enclosed voids prevented: the virtual temperature of the part as made, kept under a limit
  const heat = spec.voids === 'prevented' ? virtualTemperature(spec.grid) : null;
  // The thinnest member (a printer's two lines): opened by a ball, before the overhang or process filter; none where a
  // cell is already as wide
  const r = spec.feature != null ? featureCells(spec.feature, spec.grid.h) : 0,
    open = r ? featureFilter(spec.grid, r) : null,
    opened = open ? new Float64Array(cells) : null;
  const tie =
      spec.symmetry || spec.extrude ? tieFilter(spec.grid, { ...spec.symmetry, extrude: spec.extrude }, passive) : null,
    tied = new Float64Array(cells);
  const tilde = new Float64Array(cells),
    made = new Float64Array(cells),
    phys = new Float64Array(cells),
    scale = new Float64Array(cells),
    back = new Float64Array(cells);
  const fixedValue = (p) => (p === 1 ? 1 : 0);
  // Heaviside projection about eta: steeper as beta grows, so densities are pushed to 0 or 1 (Wang, Lazarov, Sigmund 2011)
  const denominator = (beta, eta = ETA) => Math.tanh(beta * eta) + Math.tanh(beta * (1 - eta));
  // (eta: the threshold; 0.5 for the design as made, less for a dilated copy and more for an eroded one)
  const project = (t, beta, eta = ETA) =>
    spec.projection ? (Math.tanh(beta * eta) + Math.tanh(beta * (t - eta))) / denominator(beta, eta) : t;
  const slope = (t, beta, eta = ETA) =>
    spec.projection ? (beta * (1 - Math.tanh(beta * (t - eta)) ** 2)) / denominator(beta, eta) : 1;
  // Kept and avoided cells are set before the overhang filter as well as after it: a kept cell holds up what's above
  // it, an avoided cell holds up nothing, and a kept cell is printed (made) only as far as what's below holds it up,
  // which is what the kept regions' support cost (below) is measured on. The part is analysed with every kept cell solid.
  const physical = (x, beta, eta = ETA) => {
    filter.apply(tie ? tie.apply(x, tied) : x, tilde);
    for (let e = 0; e < cells; e++) if (passive[e]) tilde[e] = fixedValue(passive[e]);
    if (open) {
      open.apply(tilde, opened);
      for (let e = 0; e < cells; e++) tilde[e] = passive[e] ? fixedValue(passive[e]) : opened[e];
    }
    if (print) print.apply(tilde, made);
    else if (draw) draw.apply(tilde, made);
    else made.set(tilde);
    for (let e = 0; e < cells; e++) phys[e] = passive[e] ? fixedValue(passive[e]) : project(made[e], beta, eta);
    return phys;
  };
  // The material's gradient alone (no solve): what a copy of the design at a threshold is worth per design density
  const volumeGradient = (x, beta, eta = ETA) => {
    physical(x, beta, eta);
    const dv = new Float64Array(cells);
    for (let e = 0; e < cells; e++) dv[e] = passive[e] ? 0 : slope(made[e], beta, eta);
    toDesign(dv);
    return dv;
  };
  // Kept regions must print. With a build direction, how much of the kept material nothing holds up (0 to 1), and its
  // cost: a kept cell nothing holds up costs SUPPORT times the part's compliance, shared over the kept cells, so the
  // optimiser puts material in under it. The cost's gradient goes back through the overhang filter to the cells that
  // would hold it up.
  const keptCells = Int32Array.from(Array.from(passive).flatMap((p, e) => (p === 1 ? [e] : [])));
  const unsupported = (beta) =>
    print && keptCells.length ? keptCells.reduce((t, e) => t + 1 - project(made[e], beta), 0) / keptCells.length : 0;
  // Back through the overhang filter and the density filter to the design densities (kept and avoided cells don't
  // change: their own densities are fixed). Right after the physical() it belongs to.
  const toDesign = (d) => {
    if (print) {
      print.adjoint(d, back);
      d.set(back);
    } else if (draw) {
      draw.adjoint(d, back);
      d.set(back);
    }
    for (let e = 0; e < cells; e++) if (passive[e]) d[e] = 0;
    if (open) {
      open.adjoint(d, back);
      for (let e = 0; e < cells; e++) d[e] = passive[e] ? 0 : back[e];
    }
    filter.adjoint(d, back);
    d.set(back);
    if (tie) {
      tie.adjoint(d, back);
      d.set(back);
    }
  };
  let last = null;
  // Each step solves only the load cases it optimises for (weight above 0); every case is solved when all is set
  const evaluate = (x, beta, { all = false, multipliers, eta = ETA, limits = false } = {}) => {
    physical(x, beta, eta);
    for (let e = 0; e < cells; e++) scale[e] = size * (Emin + Math.pow(phys[e], penal) * (E - Emin));
    const active = spec.loads.map((l, c) => (all || l.weight > 0 ? c : -1)).filter((c) => c >= 0);
    const run = solve(g, {
        scale,
        ke,
        fixed: spec.fixed,
        loads: active.map((c) => spec.loads[c].force),
        ...(spec.springs ? { springs: spec.springs } : {}),
        method: solver,
        backend,
        start: last && active.map((c) => last[c]),
        ...(tol ? { tol } : {}),
      }),
      solved = run.u;
    const u = spec.loads.map((_, c) => (active.includes(c) ? solved[active.indexOf(c)] : last?.[c] || null));
    last = u;
    // Compliance, and its gradient with respect to each cell's physical density: −p ρ^(p−1) (E − Emin) size · uₑᵀ kₑ uₑ
    // (the load is fixed, so the adjoint is the displacement itself)
    let compliance = 0;
    const dc = new Float64Array(cells),
      dv = new Float64Array(cells);
    spec.loads.forEach((l, c) => {
      const w = l.weight,
        uc = u[c];
      if (!w || !active.includes(c)) return;
      for (let e = 0; e < cells; e++) {
        let ce = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let s = 0;
          for (let b = 0; b < m; b++) s += ke[a * m + b] * uc[g.edof[o + b]];
          ce += uc[g.edof[o + a]] * s;
        }
        compliance += w * scale[e] * ce;
        dc[e] -= w * penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * ce;
      }
    });
    // Back through the projection, the overhang filter and the density filter to the design densities; kept and
    // avoided cells don't change
    const lack = unsupported(beta);
    for (let e = 0; e < cells; e++) {
      const s = passive[e] ? 0 : slope(made[e], beta, eta);
      dc[e] *= s;
      dv[e] = s;
    }
    // The kept regions' support penalty, SUPPORT · compliance · unsupported, and its gradient with its weight (SUPPORT
    // times the compliance here) held fixed: on the kept cells, back through the overhang filter to what holds them up
    // (dc is carried back with the penalty in it, as the optimiser has always taken it; the penalty's own share is
    // carried back beside it, so dcompliance, dc less it, is the compliance's alone)
    const dpenalty = new Float64Array(cells),
      weight = print && keptCells.length ? SUPPORT * Math.max(compliance, 1e-12) : 0;
    if (weight) for (const e of keptCells) dc[e] = dpenalty[e] = (-weight / keptCells.length) * slope(made[e], beta);
    toDesign(dc);
    toDesign(dv);
    if (weight) toDesign(dpenalty);
    const dcompliance = weight ? Float64Array.from(dc, (d, e) => d - dpenalty[e]) : Float64Array.from(dc);
    const stress =
      Ss && (!spec.output || all || limits)
        ? stressLimits(
            u,
            active,
            run.again,
            multipliers || { lam: active.map(() => new Float64Array(cells * Ss.length)), mu: 1 },
          )
        : null;
    // A mechanism: how far the output moves along its direction under the input (travel), and its gradient: with the
    // adjoint λ from K λ = L (the output's direction), d travel / dρ = −λₑᵀ (dkₑ/dρ) uₑ (Sigmund 1997)
    let mechanism = null;
    if (spec.output && u[0]) {
      const L = spec.output.force,
        u0 = u[0],
        travel = jsBackend.dot(L, u0),
        [lam] = run.again([L]),
        d = new Float64Array(cells);
      let input = 0;
      for (let i = 0; i < u0.length; i++) if (spec.output.input[i]) input += spec.output.input[i] * u0[i];
      input /= Math.hypot(...spec.loads[0].force.filter((v) => v)) || 1; // along the input, per unit of it: the input's travel
      for (let e = 0; e < cells; e++) {
        let t = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let q = 0;
          for (let b = 0; b < m; b++) q += ke[a * m + b] * u0[g.edof[o + b]];
          t += lam[g.edof[o + a]] * q;
        }
        d[e] = passive[e]
          ? 0
          : -penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * t * slope(made[e], beta, eta);
      }
      toDesign(d);
      mechanism = { travel, input, d };
    }
    const cases = spec.loads.map((l, c) => {
      if (!u[c]) return { name: l.name, compliance: NaN, deflection: NaN, stiffness: NaN };
      const ci = jsBackend.dot(l.force, u[c]);
      // A twist turns rather than moves: the work it does is its moment times the angle it turns through
      if (l.moment) {
        const angle = ci / l.moment;
        return { name: l.name, compliance: ci, moment: l.moment, angle, torsion: l.moment / angle };
      }
      const deflection = l.size ? ci / l.size : 0;
      return { name: l.name, compliance: ci, deflection, stiffness: deflection ? l.size / deflection : Infinity };
    });
    if (stress) {
      for (let e = 0; e < cells; e++) stress.d[e] *= passive[e] ? 0 : slope(made[e], beta, eta);
      toDesign(stress.d);
    }
    let hot = null;
    if (heat) {
      const h = heat.evaluate(phys),
        d = Float64Array.from(h.d, (v, e) => (passive[e] ? 0 : v * slope(made[e], beta, eta)));
      toDesign(d);
      hot = { value: h.value, max: h.max, d };
    }
    return {
      compliance,
      dc,
      dv,
      u,
      cases,
      unsupported: lack,
      penalty: weight * lack,
      dcompliance,
      dpenalty,
      ...(stress ? { stress } : {}),
      ...(mechanism ? { mechanism } : {}),
      ...(hot ? { heat: hot } : {}),
    };
  };
  // Stress limits on every cell (Senhora, Giraldo-Londoño, Menezes, Paulino 2020): each cell's von Mises stress at its
  // centre, as if solid, over the limit, less 1, times the cell's density, so an empty cell's limit vanishes. They're
  // kept by an augmented Lagrangian: J = Σ (λ h + μ h² / 2) / N, h = max(g, −λ/μ), whose gradient takes one adjoint
  // solve per load case. Every cell in the space is limited, those where supports and loads act too: a load on a
  // point is a stress there, so give supports and loads some area (a hole's edge, a pad).
  const rows = dim === 3 ? 6 : 3,
    Ss = spec.stress ? [centreStress(g.h, spec.material.nu, dim)] : null;
  // (a robust mechanism's cells where it is held, pushed and moved are not limited, as in da Silva, Beck and Sigmund
  // 2019: a force on a small pad is a stress there whatever the layout)
  const limited = Uint8Array.from(passive, (p) => (p >= 0 ? 1 : 0));
  if (spec.robust && spec.output) {
    const acted = new Uint8Array(g.nodes);
    for (let q = 0; q < g.dofs; q++)
      if (spec.fixed[q] || spec.loads.some((l) => l.force[q]) || spec.output.force[q]) acted[Math.floor(q / dim)] = 1;
    for (let e = 0; e < cells; e++)
      for (let k = 0; k < m / dim; k++) if (acted[g.edof[e * m + dim * k] / dim]) limited[e] = 0;
  }
  // (a robust mechanism's limits are relaxed by density cubed, not density: the empty cells between its moving parts
  // stretch far, and as if solid their stress is huge; by density alone those limits held the output still)
  const RQ = spec.robust && spec.output ? 3 : 1;
  const stressLimits = (u, active, again, { lam, mu }) => {
    const P = Ss.length,
      N = Math.max(1, limited.reduce((a, b) => a + b, 0) * active.length * P),
      st = new Float64Array(rows),
      gr = new Float64Array(rows);
    const d = new Float64Array(cells),
      h = active.map(() => new Float64Array(cells * P));
    let J = 0,
      peak = 0;
    const rhs = active.map((c, k) => {
      const r = new Float64Array(g.dofs);
      for (let e = 0; e < cells; e++) {
        if (!limited[e]) continue;
        const o = e * m;
        Ss.forEach((S, pi) => {
          for (let q = 0; q < rows; q++) {
            let t = 0;
            for (let a = 0; a < m; a++) t += S[q * m + a] * u[c][g.edof[o + a]];
            st[q] = E * t;
          }
          const vm = vonMises(st, dim, gr),
            over = vm / spec.stress,
            rq = phys[e] ** RQ,
            ge = rq * (over - 1),
            j = e * P + pi,
            l = lam[k][j],
            he = Math.max(ge, -l / mu);
          h[k][j] = he;
          J += (l * he + (mu / 2) * he * he) / N;
          if (phys[e] >= 0.5) peak = Math.max(peak, vm);
          if (ge <= -l / mu) return;
          const w = (l + mu * he) / N,
            f = (w * rq * E) / spec.stress;
          d[e] += w * RQ * (phys[e] > 0 ? rq / phys[e] : RQ === 1 ? 1 : 0) * (over - 1);
          for (let a = 0; a < m; a++) {
            let t = 0;
            for (let q = 0; q < rows; q++) t += S[q * m + a] * gr[q];
            r[g.edof[o + a]] += f * t;
          }
        });
      }
      return r;
    });
    const adjoint = again(rhs);
    active.forEach((c, k) => {
      const uc = u[c],
        lc = adjoint[k];
      for (let e = 0; e < cells; e++) {
        if (passive[e]) continue;
        let t = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let q = 0;
          for (let b = 0; b < m; b++) q += ke[a * m + b] * uc[g.edof[o + b]];
          t += lc[g.edof[o + a]] * q;
        }
        d[e] -= penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * t;
      }
    });
    return { J, d, h, peak };
  };
  // The part as drawn: each cell solid where the design as made is at half density or more, empty where less (kept
  // and avoided cells as set), analysed under every load case. Its peak stress over the limited cells, read at their
  // centres (as the limits read it) and at the part's surface (fea's surfaceStress, the reading cad's strength checks
  // use: at the centres, half a cell inside, a bending part's peak reads 10 to 30% low). A grey design's own peak is
  // of a blurred part; this is the part an outline or surface drawn at half density gives. The surface peak is placed
  // (at, the cell's centre in mm), and where it is beside a support or that case's load (fea's besideHolds, within
  // 3 mm, as cad's analysis says it), beside says which and away gives the surface peak in the cells beside neither
  // (null if there are none): stress at a support or load acting on a few cells reads higher the smaller the cells.
  // judged is the figure the limit is judged by: the surface peak, or away from them when it is beside one
  const drawn = (x, beta) => {
    physical(x, beta);
    const solid = Float64Array.from(phys, (v) => (v >= 0.5 ? 1 : 0)),
      modulus = Float64Array.from(solid, (v) => (v ? E : Emin)),
      st = new Float64Array(rows),
      S = centreStress(g.h, spec.material.nu, dim);
    const { u } = solve(g, {
      scale: Float64Array.from(modulus, (v) => v * size),
      ke,
      fixed: spec.fixed,
      loads: spec.loads.map((l) => l.force),
      ...(spec.springs ? { springs: spec.springs } : {}),
      method: solver,
      backend,
      ...(tol ? { tol } : {}),
    });
    let peak = 0,
      outside = 0,
      at = -1,
      near = 0,
      clear = 0,
      clearAt = -1,
      cleared = false;
    u.forEach((uc, c) => {
      const surf = surfaceStress(g, uc, modulus, spec.material.nu, solid).cells,
        // (a mechanism's output is held on a pad as its load is: its cells count as beside the load)
        force = spec.output ? spec.loads[c].force.map((f, q) => f || spec.output.force[q]) : spec.loads[c].force,
        mark = besideHolds(g, spec.fixed, force);
      for (let e = 0; e < cells; e++) {
        if (!solid[e] || !limited[e]) continue;
        const o = e * m;
        for (let q = 0; q < rows; q++) {
          let t = 0;
          for (let a = 0; a < m; a++) t += S[q * m + a] * uc[g.edof[o + a]];
          st[q] = E * t;
        }
        peak = Math.max(peak, vonMises(st, dim));
        if (surf[e] > outside) {
          outside = surf[e];
          at = e;
          near = mark[e];
        }
        if (!mark[e]) {
          cleared = true;
          if (surf[e] > clear) {
            clear = surf[e];
            clearAt = e;
          }
        }
      }
    });
    const where = (e) => {
      const index = [e % g.nx, Math.floor(e / g.nx) % g.ny, Math.floor(e / (g.nx * g.ny))];
      return (spec.origin || [0, 0, 0])
        .slice(0, dim)
        .map((o, q) => Math.round((o + (index[q] + 0.5) * g.h) * 100) / 100);
    };
    const beside = near === 1 ? 'support' : near === 2 ? 'load' : null,
      away = cleared ? { stress: clear, at: where(clearAt) } : null;
    return {
      peak,
      surface: outside,
      ...(at >= 0 ? { at: where(at) } : {}),
      ...(beside ? { beside, away } : {}),
      // (every cell beside a support or load: judged on the surface peak, the cautious figure)
      judged: beside && away ? away.stress : outside,
    };
  };
  return { physical, evaluate, volumeGradient, drawn, cells, passive, limits: Ss ? cells * Ss.length : 0 };
}

/**
 * The method of moving asymptotes (Svanberg 1987): a step of an optimiser for the least of f0(x) under limits
 * fi(x) ≤ 0 (i = 1 … m) with xmin ≤ x ≤ xmax. Each step stands in convex, separable approximations for the objective
 * and the limits, built on the point's gradients and two asymptotes for each variable that move from step to step
 * (closer when a variable turns back, further when it keeps going), and takes the approximate problem's answer. The
 * approximations, the bounds on a step and the asymptotes' rules, with their constants, are those of Svanberg's notes
 * "MMA and GCMMA, two methods for nonlinear optimization" (2007), equations 3.2 to 3.14; a limit that cannot be met
 * within a step is let go at a cost (the notes' y, with c = 1000 and d = 1), so every step has an answer. The answer
 * is the one the notes' own solver comes to: their relaxed subproblem (5.10) at its last relaxation, 10⁻⁷. It is found
 * here by the dual method of the 1987 paper: for given multipliers of the limits the best x is found variable by
 * variable, so the dual is a concave function of the m multipliers alone, maximised by Newton's method. Written from
 * those two papers alone (issue #348), not from the code it replaced, which followed Svanberg's own MATLAB code.
 * @param {{ n: number, m: number, xmin: ArrayLike<number>, xmax: ArrayLike<number>, move?: number }} problem
 *   n variables, m limits, each variable's bounds, and how far a step may move a variable, as a share of its range
 * @returns {(x: Float64Array, f0: number, df0: ArrayLike<number>, f: ArrayLike<number>, df: ArrayLike<number>[], move?: number) => Float64Array}
 *   the step: given the point x, the objective there and its gradient, the limits' values and their gradients, it moves
 *   x (in place, and returns it) to the next point; move, if given, stands for this step's move limit
 */
export function mma({ n, m, xmin, xmax, move = 0.5 }) {
  const span = Float64Array.from({ length: n }, (_, j) => xmax[j] - xmin[j]),
    last = new Float64Array(n), // the points the last two steps started from
    lastButOne = new Float64Array(n);
  const sub = {
    n,
    m,
    lower: new Float64Array(n), // the asymptotes
    upper: new Float64Array(n),
    from: new Float64Array(n), // how far this step may go, each way
    to: new Float64Array(n),
    p: Array.from({ length: m + 1 }, () => new Float64Array(n)), // the approximations: the objective's, then the limits'
    q: Array.from({ length: m + 1 }, () => new Float64Array(n)),
    b: new Float64Array(m), // each limit's approximation, less its constant, may be at most b
    lambda: new Float64Array(m).fill(1), // the limits' multipliers: the last step's are where the next starts
    x: new Float64Array(n),
  };
  let steps = 0;
  return (x, f0, df0, f, df, limit = move) => {
    checkStep({ n, m }, x, f0, df0, f, df);
    steps++;
    moveAsymptotes(sub, x, span, steps <= 2 ? null : { last, lastButOne });
    for (let j = 0; j < n; j++) {
      const { lower, upper } = sub;
      sub.from[j] = Math.max(xmin[j], lower[j] + 0.1 * (x[j] - lower[j]), x[j] - limit * span[j]);
      sub.to[j] = Math.min(xmax[j], upper[j] - 0.1 * (upper[j] - x[j]), x[j] + limit * span[j]);
    }
    lastButOne.set(last);
    last.set(x);
    for (let i = 0; i <= m; i++) {
      const at = approximate(sub, i, x, i ? df[i - 1] : df0, span);
      if (i) sub.b[i - 1] = at - f[i - 1]; // f̃i(x) = Σ (p / (upper − x) + q / (x − lower)) + fi − at ≤ 0
    }
    maximiseDual(sub);
    x.set(sub.x);
    return x;
  };
}

// A step's inputs, checked before anything moves: a value that is not a number (a NaN from a solve gone wrong) would
// otherwise move x somewhere meaningless without a word
function checkStep({ n, m }, x, f0, df0, f, df) {
  const each = (what, v, length) => {
    if (!v || v.length !== length)
      throw new Error(`mma: ${what} has ${length} values, one a variable (got ${v ? v.length : 'none'})`);
    for (let j = 0; j < length; j++)
      if (!Number.isFinite(v[j])) throw new Error(`mma: ${what} at variable ${j} is not a number (${got(v[j])})`);
  };
  each('x', x, n);
  if (!Number.isFinite(f0)) throw new Error(`mma: the objective is not a number (${got(f0)})`);
  each("the objective's gradient", df0, n);
  if (!f || f.length !== m) throw new Error(`mma: there are ${m} limits, a value each (got ${f ? f.length : 'none'})`);
  for (let i = 0; i < m; i++) {
    if (!Number.isFinite(f[i])) throw new Error(`mma: limit ${i + 1}'s value is not a number (${got(f[i])})`);
    each(`limit ${i + 1}'s gradient`, df?.[i], n);
  }
}

// The asymptotes for a step from x (the notes' 3.11 to 3.14): half the range either side for the first two steps; then
// each moved with x, its distance from x shrunk to 0.7 if the variable turned back, grown 1.2 times if it kept on, kept
// between a hundredth and ten times the range
function moveAsymptotes({ n, lower, upper }, x, span, history) {
  for (let j = 0; j < n; j++) {
    const s = span[j];
    if (!history) {
      lower[j] = x[j] - 0.5 * s;
      upper[j] = x[j] + 0.5 * s;
      continue;
    }
    const { last, lastButOne } = history,
      trend = (x[j] - last[j]) * (last[j] - lastButOne[j]),
      factor = trend < 0 ? 0.7 : trend > 0 ? 1.2 : 1;
    lower[j] = Math.min(x[j] - 0.01 * s, Math.max(x[j] - 10 * s, x[j] - factor * (last[j] - lower[j])));
    upper[j] = Math.max(x[j] + 0.01 * s, Math.min(x[j] + 10 * s, x[j] + factor * (upper[j] - last[j])));
  }
}

// Function i's approximation about x (the notes' 3.3 and 3.4): p / (upper − x) + q / (x − lower) for each variable, its
// slope at x the gradient's, curved a little more than it need be. Returns its sum at x, Σ (p / (upper − x) + q / (x − lower))
function approximate({ n, lower, upper, p, q }, i, x, gradient, span) {
  const pi = p[i],
    qi = q[i];
  let at = 0;
  for (let j = 0; j < n; j++) {
    const toUpper = upper[j] - x[j],
      toLower = x[j] - lower[j],
      rises = Math.max(gradient[j], 0),
      falls = Math.max(-gradient[j], 0),
      least = 1e-5 / span[j];
    pi[j] = toUpper * toUpper * (1.001 * rises + 0.001 * falls + least);
    qi[j] = toLower * toLower * (0.001 * rises + 1.001 * falls + least);
    at += pi[j] / toUpper + qi[j] / toLower;
  }
  return at;
}

const COST = 1000; // what letting a limit go costs in a step's subproblem, a unit at a time (the notes' c)
// The subproblem solved is the notes' relaxed one (their 5.10) at the smallest relaxation they solve it to: a barrier
// EASE × ln of each variable's room to the edges of its step, of each amount let go and of each limit's slack. It
// keeps every variable a little inside its step and every multiplier above 0, which makes the dual smooth; and where
// the objective and the limits have next to no slope (a mechanism whose parts have come apart) it still moves each
// variable a little towards the middle of its step, so a design with nothing to follow can grow back together
const EASE = 1e-7;

// The least of p / (upper − x) + q / (x − lower) − EASE (ln(x − from) + ln(to − x)), from < x < to: by Newton's
// method from start, kept within a bracket of the root of its slope that shrinks each time
function placeOne(p, q, lower, upper, from, to, start) {
  let lo = from,
    hi = to,
    x = start > from && start < to ? start : (from + to) / 2;
  for (let k = 0; k < 100; k++) {
    const toUpper = upper - x,
      toLower = x - lower,
      room = x - from,
      left = to - x;
    const slope = p / (toUpper * toUpper) - q / (toLower * toLower) - EASE / room + EASE / left;
    if (slope > 0) hi = x;
    else lo = x;
    const bend = (2 * p) / toUpper ** 3 + (2 * q) / toLower ** 3 + EASE / (room * room) + EASE / (left * left);
    let next = x - slope / bend;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    if (Math.abs(next - x) <= 1e-14 * (to - from)) return next;
    x = next;
  }
  return x;
}

// How much of a limit the subproblem lets go for its multiplier l: the least of (COST − l) y + y² / 2 − EASE ln y
const letGo = (l) => (l - COST + Math.sqrt((l - COST) ** 2 + 4 * EASE)) / 2;

// For multipliers lambda: the best x of the subproblem (into sub.x, each from where it was), the dual's value there,
// and its slope: for each limit, its approximation less b, less the amount let go, plus EASE / lambda
function dualAt({ n, m, lower, upper, from, to, p, q, b, x }, lambda) {
  const slope = new Float64Array(m);
  let value = 0;
  for (let j = 0; j < n; j++) {
    let pj = p[0][j],
      qj = q[0][j];
    for (let i = 0; i < m; i++) {
      pj += lambda[i] * p[i + 1][j];
      qj += lambda[i] * q[i + 1][j];
    }
    // without the barrier, the least is where (x − lower) / (upper − x) = √(qj / pj): a first guess where x is not yet
    // within its step
    let start = x[j];
    if (!(start > from[j] && start < to[j])) {
      const sp = Math.sqrt(pj),
        sq = Math.sqrt(qj),
        w = to[j] - from[j];
      start = Math.min(to[j] - 0.01 * w, Math.max(from[j] + 0.01 * w, (lower[j] * sp + upper[j] * sq) / (sp + sq)));
    }
    const xj = placeOne(pj, qj, lower[j], upper[j], from[j], to[j], start),
      toUpper = upper[j] - xj,
      toLower = xj - lower[j];
    x[j] = xj;
    value += pj / toUpper + qj / toLower - EASE * (Math.log(xj - from[j]) + Math.log(to[j] - xj));
    for (let i = 0; i < m; i++) slope[i] += p[i + 1][j] / toUpper + q[i + 1][j] / toLower;
  }
  for (let i = 0; i < m; i++) {
    const y = letGo(lambda[i]);
    value += (COST - lambda[i]) * y + 0.5 * y * y - EASE * Math.log(y) + EASE * Math.log(lambda[i]) - lambda[i] * b[i];
    slope[i] += EASE / lambda[i] - y - b[i];
  }
  return { value, slope };
}

// The dual's curvature at the x dualAt last placed, less its Hessian (positive definite, m × m): through each variable,
// through each amount let go, and from each multiplier's barrier
function curvature({ n, m, lower, upper, from, to, p, q, x }, lambda) {
  const H = Array.from({ length: m }, () => new Float64Array(m)),
    slopes = new Float64Array(m);
  for (let j = 0; j < n; j++) {
    const toUpper = upper[j] - x[j],
      toLower = x[j] - lower[j],
      room = x[j] - from[j],
      left = to[j] - x[j];
    let pj = p[0][j],
      qj = q[0][j];
    for (let i = 0; i < m; i++) {
      pj += lambda[i] * p[i + 1][j];
      qj += lambda[i] * q[i + 1][j];
      slopes[i] = p[i + 1][j] / (toUpper * toUpper) - q[i + 1][j] / (toLower * toLower);
    }
    const bend = (2 * pj) / toUpper ** 3 + (2 * qj) / toLower ** 3 + EASE / (room * room) + EASE / (left * left);
    for (let i = 0; i < m; i++) for (let k = 0; k < m; k++) H[i][k] += (slopes[i] * slopes[k]) / bend;
  }
  for (let i = 0; i < m; i++) {
    const y = letGo(lambda[i]);
    H[i][i] += 1 / (1 + EASE / (y * y)) + EASE / (lambda[i] * lambda[i]);
  }
  return H;
}

// Maximise the dual over lambda > 0: each round goes along Newton's direction (or, should that fail, the slope's) to
// where the dual stops rising. Leaves the subproblem's answer in sub.x
function maximiseDual(sub) {
  const { m, b } = sub,
    lambda = sub.lambda;
  let here = dualAt(sub, lambda);
  if (!m) return;
  const tol = 1e-10 * (1 + Math.max(...Array.from(b, Math.abs)));
  for (let round = 0; round < 100; round++) {
    if (Math.max(...Array.from(here.slope, Math.abs)) <= tol) break;
    const next =
      climb(sub, lambda, here, solveSmall(curvature(sub, lambda), here.slope)) ?? climb(sub, lambda, here, here.slope);
    if (!next) break;
    const moved = next.lambda.some((l, i) => Math.abs(l - lambda[i]) > 1e-15 * l);
    lambda.set(next.lambda);
    here = next;
    if (!moved) break;
  }
  dualAt(sub, lambda); // (so sub.x is the answer for these multipliers)
}

// Solves H d = r for a small dense H, by Gaussian elimination with partial pivoting
function solveSmall(H, r) {
  const k = r.length,
    A = H.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < k; c++) {
    let best = c;
    for (let i = c + 1; i < k; i++) if (Math.abs(A[i][c]) > Math.abs(A[best][c])) best = i;
    [A[c], A[best]] = [A[best], A[c]];
    for (let i = c + 1; i < k; i++) {
      const f = A[i][c] / A[c][c];
      for (let cc = c; cc <= k; cc++) A[i][cc] -= f * A[c][cc];
    }
  }
  const d = new Float64Array(k);
  for (let i = k - 1; i >= 0; i--) {
    let s = A[i][k];
    for (let c = i + 1; c < k; c++) s -= A[i][c] * d[c];
    d[i] = s / A[i][i];
  }
  return d;
}

// Along a direction from lambda: the point where the dual stops rising, or null if it does not rise that way. No
// multiplier may lose more than 99% of itself in one go (the notes' rule for their own steps). The direction's own
// length is tried first (Newton's step, where the dual is curved as it was); otherwise the top is bracketed, doubling,
// and halved down to (the dual is concave, so its rate along the way falls)
function climb(sub, lambda, here, direction) {
  const longest = Math.max(...Array.from(direction, Math.abs));
  if (!(longest > 0 && Number.isFinite(longest))) return null;
  const unit = Float64Array.from(direction, (d) => d / longest),
    start = here.slope.reduce((s, v, i) => s + v * unit[i], 0);
  if (!(start > 0)) return null;
  let most = Infinity;
  unit.forEach((u, i) => {
    if (u < 0) most = Math.min(most, (0.99 * lambda[i]) / -u);
  });
  const along = (t) => {
    const trial = Float64Array.from(lambda, (l, i) => l + t * unit[i]),
      at = dualAt(sub, trial);
    return { ...at, lambda: trial, rate: at.slope.reduce((s, v, i) => s + v * unit[i], 0) };
  };
  const enough = (at) => Math.abs(at.rate) <= 0.1 * start && at.value >= here.value;
  let lo = 0,
    hi = Math.min(longest, most),
    at = along(hi);
  if (enough(at)) return at;
  for (let k = 0; k < 200 && at.rate > 0 && hi < most; k++) {
    lo = hi;
    hi = Math.min(2 * hi, most);
    at = along(hi);
  }
  if (at.rate > 0) return at.value >= here.value ? at : null; // (as far as it may go: the next round goes on)
  for (let k = 0; k < 100 && hi - lo > 1e-15 * hi; k++) {
    at = along((lo + hi) / 2);
    if (enough(at)) return at;
    if (at.rate > 0) lo = (lo + hi) / 2;
    else hi = (lo + hi) / 2;
  }
  return lo > 0 ? along(lo) : null;
}

/**
 * The optimisation: from an even spread, step by step, until the densities stop changing (less than tol per step)
 * with projection at full sharpness, or steps run out.
 * @param {ReturnType<typeof discretise>} spec
 * @param {{ onStep?: (s: { step: number, steps: number, compliance: number, change: number, beta: number, density: Float64Array }) => void, method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend, tol?: number, move?: number }} [options]
 * @returns {{ density: Float64Array, compliance: number, cases: { name: string, compliance: number, deflection: number, stiffness: number }[], volume: number, grey: number, warnings?: string[], steps: number, converged: boolean, history: number[], seconds: number }}
 *   grey: the share of the design cells neither empty nor solid (see grey); under a stress limit, stress also has drawn:
 *   { peak, surface, at, beside?, away?, judged }, the peak of the part as drawn (each cell solid at half density or
 *   more, else empty) at the cells' centres and at its surface (MPa), where the surface peak is (mm), and when it is
 *   beside a support or load (within 3 mm, where stress on a few cells reads higher the smaller they are), which, and
 *   the surface peak away from them ({ stress, at }, null if every cell is beside one); judged, the figure the limit is
 *   judged by (the surface peak, or away from supports and loads when it is beside one), and, for the lightest
 *   layout, within (judged and the optimiser's own peak no more than 2% over the limit), runs (how many times it was
 *   optimised: more than once when a run's surface read over the limit) and held (the limit the kept run held at the
 *   cells' centres: lower than the limit when it is one of those later runs); steps counts every run's;
 *   warnings says when the result ends more than a tenth grey, or over its limit at its surface;
 *   mechanism (a problem with an output): { travel, input, advantage, copies?, firstTravel, barelyMoves }, the output's
 *   travel along its direction and the input's along the push (mm), firstTravel how far the first step moved the output
 *   (mm, either way), and barelyMoves true when the output as made travels less than that, which warnings also says;
 *   unsupported: with a build direction, the share of the kept regions' material nothing holds up (0: all held up);
 *   each case's deflection is along its load (mm, compliance over the load's size), stiffness the load over that (N/mm);
 *   a twist (forces adding to nothing) has instead its moment (N·mm), the angle it turns (radians) and torsion (N·mm a radian)
 */
export function optimise(spec, options = {}) {
  const started = Date.now(),
    limit = spec.stress,
    lightest = limit > 0 && !spec.output,
    first = optimiseOnce(spec, options);
  if (!lightest || !first.stress) return first;
  // The limit is held at the cells' centres (each limit's gradient comes from its own cell), but the part breaks at
  // its surface, which in a bending member reads higher by about a cell's share, and that is the figure cad check's
  // min_safety reads. A settled run whose part as drawn reads over the limit there (away from supports and loads) is
  // run again holding its centres to a lower limit, scaled down by as much as the surface read over, up to CORRECT
  // times, stopping at the first that keeps to the limit or does not settle; of the settled runs, the one that reads
  // lowest at the surface is kept. If that is still over, the result says so, with the figure, where it is and by
  // how much
  const over = (x) => x.stress.drawn.judged > limit * 1.02,
    { onStep } = options;
  let r = first,
    held = limit,
    last = first,
    lastHeld = limit,
    steps = first.steps,
    tried = 0;
  while (tried < CORRECT && last.converged && over(last)) {
    tried++;
    lastHeld = (lastHeld * limit) / last.stress.drawn.judged;
    const done = steps;
    last = optimiseOnce(
      { ...spec, stress: lastHeld },
      {
        ...options,
        ...(onStep ? { onStep: (st) => onStep({ ...st, step: done + st.step, steps: done + st.steps }) } : {}),
      },
      limit,
    );
    steps += last.steps;
    if (last.converged && last.stress.drawn.judged < r.stress.drawn.judged) {
      r = last;
      held = lastHeld;
    }
  }
  const d = r.stress.drawn,
    within = r.stress.peak <= limit * 1.02 && d.judged <= limit * 1.02,
    place = (p) => `(${p.map(fmt).join(', ')})`,
    // (judged away from supports and loads, unless every cell is beside one: then at the surface peak itself)
    clear = d.beside && d.away;
  const warnings = [...(r.warnings || [])];
  if (d.judged > limit * 1.02)
    warnings.push(
      `As drawn, the part's surface peaks at ${fmt(d.judged)} MPa at ${place(clear ? d.away.at : d.at)}${clear ? ` away from supports and loads (${fmt(d.surface)} MPa beside ${d.beside === 'support' ? 'a support' : 'the load'})` : d.beside ? ', beside a support or load, as every cell of the part is' : ''}, ${fmt((d.judged / limit - 1) * 100)}% over the limit of ${fmt(limit)} MPa: the optimiser holds the limit at the cells' centres, half a cell inside the surface, where a bending part reads lower${tried ? `, and ${tried === 1 ? 'a second run' : `${tried} more runs`} holding them lower (down to ${fmt(lastHeld)} MPa) did not bring the surface within it` : first.converged ? '' : ', and the run stopped before it settled'}. This is the figure cad check's min_safety reads: give a lower limit, or smaller cells, and check the part before making it`,
    );
  return {
    ...r,
    stress: { ...r.stress, limit, held, within, runs: 1 + tried },
    ...(warnings.length ? { warnings } : {}),
    steps,
    seconds: (Date.now() - started) / 1000,
  };
}

// One run of the optimisation (optimise, above, may run a stress-limited one up to three times); asked, the limit the
// result is reported against, where the run holds a lower one
function optimiseOnce(spec, { onStep, method, backend = jsBackend, tol = 0.01, move = 0.2 } = {}, asked = spec.stress) {
  spec = { ...spec, material: asMaterial(spec.material) }; // (as model() reads it)
  const started = Date.now(),
    m = model(spec, { method, backend }),
    { cells, passive } = m;
  const inSpace = passive.reduce((s, p) => s + (p !== -2 ? 1 : 0), 0),
    kept = passive.reduce((s, p) => s + (p === 1 ? 1 : 0), 0);
  const free = passive.reduce((s, p) => s + (p === 0 ? 1 : 0), 0);
  // A stress limit asks for the lightest layout that keeps to it; a volume, for the stiffest that fills it
  // (a mechanism with a stress limit is checked against it once optimised, not optimised under it: see the README)
  const mechanism = !!spec.output,
    lightest = spec.stress > 0 && !mechanism,
    vent = spec.voids === 'prevented';
  if (vent && (mechanism || lightest))
    throw new Error(
      `voids are prevented for the stiffest part that fills a volume, not ${mechanism ? 'a mechanism' : 'under a stress limit'}: leave voids out, or refuse them to have them found`,
    );
  if (lightest && spec.volume != null)
    throw new Error(
      'give a volume (the stiffest layout that fills it) or a stress limit (the lightest that keeps to it), not both',
    );
  if (!lightest && !(spec.volume > 0 && spec.volume <= 1))
    throw new Error(`the volume is a share of the space, from 0 to 1 (got ${spec.volume})`);
  const target = lightest ? 0 : spec.volume * inSpace;
  if (!lightest && kept > target)
    throw new Error(
      `the keep regions alone fill ${fmt((kept / inSpace) * 100)}% of the space, more than the volume (${fmt(spec.volume * 100)}%): raise the volume`,
    );
  if (!free) throw new Error('no free cells: the keep and avoid regions cover the whole space');

  const betaMax = spec.projection ? (lightest ? 8 : 16) : 1,
    // The lightest layout settles at a sharpness of 8 with about a third of its cells still grey, so its peak stress is
    // a blurred part's. Once it has settled, a sharpening phase follows: the projection at each of SHARPEN in turn, up
    // to SHARP steps each, the multipliers held and the move limit halved, until under GREY of the design cells are
    // grey and the limit holds. If no design does both, the least grey one that holds the limit is kept (the settled
    // one at the least). A run stopped by its step count before it settled is left as it is
    sharpen = lightest && spec.projection ? SHARPEN : [],
    fixedValue = (p) => (p === 1 ? 1 : 0);
  const x = new Float64Array(cells),
    xnew = new Float64Array(cells);
  for (let e = 0; e < cells; e++) x[e] = passive[e] ? fixedValue(passive[e]) : lightest ? 0.5 : (target - kept) / free;
  const history = [];
  // The lightest layout: the method of moving asymptotes on the material used plus the stress limits' augmented
  // Lagrangian term, its multipliers raised every INNER steps (λ += μ h) and its penalty grown (μ × 1.1, at most 10⁴)
  const INNER = 5,
    freeCells = Int32Array.from(Array.from(passive).flatMap((p, e) => (p ? [] : [e]))),
    n = freeCells.length;
  // A mechanism: the method of moving asymptotes maximising the output's travel (minimising −travel) under the volume
  // Robust, it maximises the least of the three copies' travels by the bound formulation (Bendsøe, Olhoff and Taylor
  // 1983; as in Wang, Lazarov and Sigmund 2011): one more variable, z, is minimised under −travel ≤ z for each copy
  // (travels over the first step's, so z is about 1), so the copy that moves least is always the one improved
  const worst = mechanism && !!spec.robust,
    Z = 100;
  const mmaStep = lightest
    ? mma({ n, m: 0, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
    : worst
      ? mma({
          n: n + 1,
          m: 4,
          xmin: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 0 : -Z)),
          xmax: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 1 : Z)),
        })
      : mechanism
        ? mma({ n, m: 1, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
        : vent
          ? mma({ n, m: 2, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
          : null;
  const xz = worst ? new Float64Array(n + 1) : null;
  // (the first step's travel, either way, and the scale a mechanism's objective is divided by: that or 1 mm)
  let scaleT = 0,
    start = 0;
  // Robust (da Silva, Beck and Sigmund 2019): the limits hold on the eroded and dilated copies as well as the design as
  // made, each with its own multipliers, and the dilated copy's material is what's made least
  const copies = lightest && spec.robust ? [ETA_MADE, DILATE, ERODE] : [ETA_MADE];
  const synth = worst && spec.stress > 0,
    synthM = synth ? [0, 1, 2].map(() => ({ lam: [new Float64Array(m.limits)], mu: 1 })) : null;
  const multipliers = lightest
    ? copies.map(() => ({ lam: spec.loads.filter((l) => l.weight > 0).map(() => new Float64Array(m.limits)), mu: 10 }))
    : undefined;
  // Voids prevented: by the method of moving asymptotes, the stiffest part (compliance over the first step's) that fills
  // the volume and keeps its virtual temperature under VENT times the first step's, the even spread, where nothing is
  // enclosed. (VENT is a choice, an estimate: in a 12 mm cube of cells, all empty is 5.4, a hollow box 6180 and the same
  // box with a 2 × 2 hole 46 (test); on the 12 × 12 × 20 twist the even spread is 21, so the cap is 214. Ten times keeps
  // an enclosed void out with room to spare for open pockets)
  let c0 = 0,
    heat0 = 0;
  const xf = new Float64Array(n),
    pick = (d) => Float64Array.from(freeCells, (e) => d[e]);
  let step = 0,
    change = 1,
    converged = false,
    beta = 1,
    sinceBeta = 0,
    peak = null,
    madePeak = null,
    targetD = target,
    phase = false,
    level = 0,
    best = null;
  const tried = new Float64Array(cells); // the last design the bisection analysed, and how much it filled
  // (the sharpening phase runs its own steps, past the step count if need be)
  while (phase ? !(level === sharpen.length - 1 && sinceBeta >= SHARP[level]) : step < spec.steps) {
    step++;
    sinceBeta++;
    // A mechanism is optimised robustly (after Wang, Lazarov and Sigmund 2011): its travel on an eroded copy of the
    // design (threshold ERODE), its volume on a dilated one (DILATE), the design as made between them. A hinge that
    // survives erosion has real width, so no hinge is a point. (The design as made is stiffer than the eroded copy
    // it's optimised on, by a hinge width's worth; robust, the worst of the three copies is optimised instead, below.)
    const {
      compliance,
      dc,
      dv,
      stress,
      mechanism: mech,
      heat,
    } = m.evaluate(x, beta, {
      multipliers: multipliers?.[0] ?? synthM?.[0],
      ...(mechanism ? { eta: ERODE } : {}),
      limits: synth,
    });
    // A sharper projection magnifies each change, so the move limit shrinks with it (else the design flickers)
    const limit = move * Math.min(1, 2 / beta) * (phase ? 0.5 : 1);
    if (lightest) {
      const others = copies
          .slice(1)
          .map((eta, k) => m.evaluate(x, beta, { multipliers: multipliers[k + 1], eta }).stress),
        all = [stress, ...others];
      const used = m.physical(x, beta).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0) / inSpace,
        d = pick(
          all.reduce((t, c) => {
            for (let e = 0; e < cells; e++) t[e] += c.d[e];
            return t;
          }, new Float64Array(cells)),
        ),
        dvf = pick(dv);
      const J = all.reduce((t, c) => t + c.J, 0);
      history.push(used);
      peak = Math.max(...all.map((c) => c.peak));
      // Settled at full sharpness when the material used has stopped changing (within 0.2% over 100 steps) and the
      // limit holds (within 2%): this design, as just analysed. Then sharpened, as above, unless no projection is asked
      if (
        !phase &&
        beta >= betaMax &&
        sinceBeta > 100 &&
        Math.abs(history.at(-101) - used) <= 0.002 * used &&
        peak <= spec.stress * 1.02
      ) {
        converged = true;
        if (!sharpen.length) break;
        phase = true;
        best = { x: Float64Array.from(x), beta, grey: grey(m.physical(x, beta), passive) };
        beta = sharpen[0];
        sinceBeta = 0;
        continue;
      }
      if (phase && peak <= spec.stress * 1.02) {
        const gr = grey(m.physical(x, beta), passive);
        // Sharpened: crisp, and within the limit (this design, as just analysed)
        if (gr < GREY) {
          best = null;
          break;
        }
        if (gr < best.grey) best = { x: Float64Array.from(x), beta, grey: gr };
      }
      xf.set(pick(x));
      mmaStep(
        xf,
        used + J,
        dvf.map((v, k) => v / inSpace + d[k]),
        [],
        [],
        limit,
      );
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
      if (step % INNER === 0 && !phase) {
        multipliers.forEach((mu, c) => {
          mu.lam.forEach((l, k) => {
            for (let j = 0; j < l.length; j++) l[j] += mu.mu * all[c].h[k][j];
          });
          mu.mu = Math.min(1.1 * mu.mu, 1e4);
        });
      }
    } else if (mechanism) {
      history.push(mech.travel);
      // The dilated copy's material, kept to a target that puts the design as made at the volume asked for (the
      // target follows the ratio of the two, re-measured every DILATE_EVERY steps)
      const usedD = m.physical(x, beta, DILATE).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0),
        dvD = m.volumeGradient(x, beta, DILATE);
      if (step % DILATE_EVERY === 1) {
        const usedI = m.physical(x, beta).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0);
        targetD = (target * usedD) / Math.max(usedI, 1e-9);
      }
      if (worst) {
        // The eroded copy's travel (already analysed), then the design as made's and the dilated copy's
        const evs = [
            { mechanism: mech, stress },
            m.evaluate(x, beta, { multipliers: synthM?.[1], limits: synth }),
            m.evaluate(x, beta, { eta: DILATE, multipliers: synthM?.[2], limits: synth }),
          ],
          three = evs.map((v) => v.mechanism);
        // Under a stress limit (da Silva, Beck and Sigmund 2019): each copy's limits on every cell, kept by an augmented
        // Lagrangian added to z, as the lightest layout's are
        const Jm = synth ? evs.reduce((t, v) => t + v.stress.J, 0) : 0,
          dJ = synth
            ? evs.reduce((t, v) => {
                for (let e = 0; e < cells; e++) t[e] += v.stress.d[e];
                return t;
              }, new Float64Array(cells))
            : new Float64Array(cells);
        if (synth) {
          peak = Math.max(...evs.map((v) => v.stress.peak));
          madePeak = evs[1].stress.peak;
        }
        if (!scaleT) {
          start = Math.max(...three.map((t) => Math.abs(t.travel)));
          scaleT = start || 1;
          xz[n] = -Math.min(...three.map((t) => t.travel)) / scaleT;
        }
        xz.set(pick(x));
        const grad = (d, last) => {
          const g = new Float64Array(n + 1);
          g.set(pick(d));
          g[n] = last;
          return g;
        };
        const dvz = new Float64Array(n + 1);
        dvz.set(pick(dvD).map((v) => v / targetD));
        mmaStep(
          xz,
          xz[n] + Jm,
          grad(dJ, 1),
          [...three.map((t) => -t.travel / scaleT - xz[n]), usedD / targetD - 1],
          [
            ...three.map((t) =>
              grad(
                t.d.map((v) => -v / scaleT),
                -1,
              ),
            ),
            dvz,
          ],
          limit,
        );
        xf.set(xz.subarray(0, n));
        history[history.length - 1] = Math.min(...three.map((t) => t.travel));
        if (synth && step % INNER === 0)
          synthM.forEach((mu, c) => {
            mu.lam.forEach((l, k) => {
              for (let j = 0; j < l.length; j++) l[j] += mu.mu * evs[c].stress.h[k][j];
            });
            mu.mu = Math.min(1.1 * mu.mu, 1e4);
          });
      } else {
        // (minimising −travel over the first step's, as the worst of three does, so the objective is about 1 whatever
        // the part's units, stiffness and force, as the volume constraint is)
        if (!scaleT) {
          start = Math.abs(mech.travel);
          scaleT = start || 1;
        }
        xf.set(pick(x));
        mmaStep(
          xf,
          -mech.travel / scaleT,
          pick(mech.d).map((v) => -v / scaleT),
          [usedD / targetD - 1],
          [pick(dvD).map((v) => v / targetD)],
          limit,
        );
      }
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
    } else if (vent) {
      history.push(compliance);
      if (step === 1) {
        c0 = compliance;
        heat0 = heat.value;
      }
      const used = m.physical(x, beta).reduce((s, v) => s + v, 0),
        cap = VENT * heat0;
      xf.set(pick(x));
      mmaStep(
        xf,
        compliance / c0,
        pick(dc).map((v) => v / c0),
        [used / target - 1, heat.value / cap - 1],
        [pick(dv).map((v) => v / target), pick(heat.d).map((v) => v / cap)],
        limit,
      );
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
    } else {
      history.push(compliance);
      // Optimality criteria: scale each cell by √(−dc/dv/λ), within the move limit, finding λ by bisection so the
      // physical densities fill exactly the volume
      let lo = 0,
        hi = 1e9,
        triedFilled = NaN;
      tried.fill(-1);
      while ((hi - lo) / (hi + lo) > 1e-3) {
        // as the 88-line code
        const mid = (lo + hi) / 2;
        let same = true;
        for (let e = 0; e < cells; e++) {
          if (passive[e]) {
            xnew[e] = fixedValue(passive[e]);
            continue;
          }
          const b = Math.sqrt(Math.max(0, -dc[e]) / Math.max(1e-30, dv[e]) / mid);
          // (an empty cell stays at its move limit's reach: 0 × an infinite scale, once the bisection's λ has run to
          // nothing on a sharp projection, was not a number, and crashed the next solve)
          xnew[e] = Math.max(0, Math.max(x[e] - limit, Math.min(1, Math.min(x[e] + limit, x[e] > 0 ? x[e] * b : 0))));
          if (xnew[e] !== tried[e]) same = false;
        }
        // (far from the answer every cell is at its move limit, the same design as the last try: not analysed again)
        if (!same) {
          triedFilled = m.physical(xnew, beta).reduce((s, v) => s + v, 0);
          tried.set(xnew);
        }
        if (triedFilled > target) lo = mid;
        else hi = mid;
      }
    }
    change = 0;
    for (let e = 0; e < cells; e++) change = Math.max(change, Math.abs(xnew[e] - x[e]));
    x.set(xnew);
    onStep?.({
      step,
      steps: phase ? step + SHARP.slice(level).reduce((t, k) => t + k, 0) - sinceBeta : spec.steps,
      compliance,
      change,
      beta,
      density: m.physical(x, beta),
      ...(lightest ? { stress: peak, volume: history.at(-1) } : {}),
      ...(mechanism ? { travel: mech.travel } : {}),
    });
    if (lightest) {
      // Sharper every 25 rounds of the multipliers; in the sharpening phase, every SHARP steps
      if (!phase && beta < betaMax && sinceBeta >= 25 * INNER) {
        beta *= 2;
        sinceBeta = 0;
      } else if (phase && sinceBeta >= SHARP[level] && level < sharpen.length - 1) {
        beta = sharpen[++level];
        sinceBeta = 0;
      }
      continue;
    }
    // Sharpen: double the projection's steepness when the design settles (or every 50 steps), until it's at its sharpest
    if (beta < betaMax && (change < tol || sinceBeta >= 50)) {
      beta *= 2;
      sinceBeta = 0;
      continue;
    }
    // Done when nothing moves, or at full sharpness the compliance has stopped improving (within 0.1% over 10 steps)
    const latest = mechanism ? history.at(-1) : compliance;
    const settled =
      spec.projection &&
      history.length > 10 &&
      beta >= betaMax &&
      sinceBeta > 10 &&
      Math.abs(history.at(-11) - latest) <= 1e-3 * Math.abs(latest);
    // (a mechanism under a limit stops only once the design as made keeps to it: its travel can settle first, and where
    // it stops then rests on the floating point of the machine it runs on, 9% over on one, within the limit on another)
    if (beta >= betaMax && (change < tol || settled) && (madePeak == null || madePeak <= spec.stress * 1.02)) {
      converged = true;
      break;
    }
  }
  // Sharpened without getting both crisp and within the limit: the least grey design of the phase that kept the limit
  // (the settled design at the least)
  if (best) {
    x.set(best.x);
    beta = best.beta;
  }
  // The final design, analysed as it is
  const final = m.evaluate(x, beta, { all: true }),
    phys = Float64Array.from(m.physical(x, beta));
  // (the eroded and dilated copies' travels and, under a limit, peaks too, each on its own cells: what the design does
  // if it is made a little thin or a little thick)
  if (mechanism && final.mechanism) {
    final.mechanism.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).mechanism.travel,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).mechanism.travel,
    };
    m.physical(x, beta);
  }
  if (final.stress && (lightest || synth)) {
    final.stress.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).stress.peak,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).stress.peak,
    };
    m.physical(x, beta);
  }
  // How grey it is, and under a stress limit, the peak of the part as drawn; a grey stress-limited result is a blurred
  // part, whose peak the part drawn from it need not keep to
  const greyShare = grey(phys, passive),
    drawn = final.stress ? m.drawn(x, beta) : null;
  const warnings =
    final.stress && greyShare > GREY
      ? [
          `${fmt(greyShare * 100)}% of the design is grey (neither empty nor solid), so its peak stress is a blurred part's: the part drawn from it peaks at ${fmt(drawn.peak)} MPa at the cells' centres and ${fmt(drawn.surface)} MPa at its surface, against the limit of ${fmt(asked)} MPa. Check it again on smaller cells${converged ? '' : ', with more steps'}`,
        ]
      : [];
  // A mechanism that barely moves: its output, as made, travels less than MOVES times what the first step's did (the
  // even block the run starts from). Such a layout keeps any stress limit, so it can look like a good result
  const still = !!final.mechanism && final.mechanism.travel < MOVES * start;
  // (the volume a hair either side, as the warning suggests: kept within 0 to 1)
  const hair = [spec.volume + 1e-4, spec.volume - 1e-4].filter((v) => v > 0 && v <= 1).map((v) => Number(v.toFixed(6)));
  if (still)
    warnings.push(
      `This mechanism barely moves: its output ${final.mechanism.travel < 0 ? `goes ${fmtTravel(-final.mechanism.travel)} mm the wrong way` : `travels ${fmtTravel(final.mechanism.travel)} mm`}, less than the ${fmtTravel(start)} mm the even block the optimiser started from moved it, so it does not do the job asked. Where a mechanism's optimisation ends is that sensitive: run it again with the volume a hair either side (say ${hair.join(' or ')} in place of ${spec.volume})${spec.stress > 0 ? ', or with a looser stress or strain limit' : ''}, and check the output's travel before making it`,
    );
  m.physical(x, beta);
  // (the final physical call is after evaluate's, so unsupported comes from the evaluation of this design)
  return {
    density: phys,
    compliance: final.compliance,
    cases: final.cases,
    unsupported: final.unsupported,
    ...(final.mechanism
      ? {
          mechanism: {
            travel: final.mechanism.travel,
            input: final.mechanism.input,
            advantage: final.mechanism.travel / (final.mechanism.input || 1),
            ...(final.mechanism.copies ? { copies: final.mechanism.copies } : {}),
            firstTravel: start,
            barelyMoves: still,
          },
        }
      : {}),
    ...(final.stress ? { stress: { ...stressReport(spec, final), drawn } } : {}),
    grey: greyShare,
    ...(warnings.length ? { warnings } : {}),
    volume: phys.reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0) / inSpace,
    steps: step,
    converged,
    history,
    seconds: (Date.now() - started) / 1000,
  };
}

// The peak stress against the limit. A mechanism's is at its input force, as made, so also the force that takes its
// peak to the limit and how far its output travels then (the part is linear: both scale with the force)
function stressReport(spec, final) {
  const { peak } = final.stress,
    limit = spec.stress,
    strain = spec.strain != null ? { strain: peak / spec.material.E, strainLimit: spec.strain } : {};
  if (!final.mechanism)
    return { peak, limit, ...strain, ...(final.stress.copies ? { copies: final.stress.copies } : {}) };
  const k = peak > 0 ? limit / peak : Infinity;
  return {
    peak,
    limit,
    ...strain,
    force: spec.loads[0].size * k,
    travel: final.mechanism.travel * k,
    ...(final.stress.copies ? { copies: final.stress.copies } : {}),
  };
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
  if (r.points)
    return (pt) => {
      let c = false; // even-odd ray crossing
      const P = r.points,
        [x, y] = pt;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0])
          c = !c;
      }
      return c;
    };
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

/**
 * The virtual temperature (Liu, Li, Chen, Tong and Cheng 2015, "An identification method for enclosed voids
 * restriction in manufacturability design for additive manufacturing structures", Frontiers of Mechanical Engineering
 * 10, 126-137): empty cells are a good conductor that makes heat, solid ones a poor conductor that makes none, and
 * the grid's outside faces are held at 0. Heat made in a void open to the outside flows out through empty cells and
 * stays cool; heat made in an enclosed void has to cross the solid round it, and the void runs hot. The measure is
 * the p-mean of the cells' temperatures, so one hot pocket shows; its gradient takes one more solve (the adjoint).
 * Cells: conductivity k = ks + (1 - ks)(1 - ρ)³, heat 1 - ρ, conductances face to face (the harmonic mean of the two
 * cells', half a cell to an outside face), solved by conjugate gradients from the last answer.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {{ ks?: number, p?: number }} [o]
 */
export function virtualTemperature({ nx, ny, nz = 1 }, { ks = 1e-4, p = 8 } = {}) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = n.reduce((q, c) => q * c, 1),
    stride = [1, nx, nx * ny];
  // Each cell's neighbour along + each axis (-1 at the outside: a face held at 0), and how many outside faces it has
  const next = n.map((m, a) =>
    Int32Array.from({ length: cells }, (_, e) => (Math.floor(e / stride[a]) % m < m - 1 ? e + stride[a] : -1)),
  );
  const outside = Uint8Array.from({ length: cells }, (_, e) =>
    n.reduce((s, m, a) => {
      const c = Math.floor(e / stride[a]) % m;
      return s + (c === 0) + (c === m - 1);
    }, 0),
  );
  const k = new Float64Array(cells),
    T = new Float64Array(cells),
    lam = new Float64Array(cells),
    diag = new Float64Array(cells);
  const r = new Float64Array(cells),
    z = new Float64Array(cells),
    d = new Float64Array(cells),
    Ad = new Float64Array(cells),
    q = new Float64Array(cells),
    rhs = new Float64Array(cells);
  const cond = (a, b) => (2 * k[a] * k[b]) / (k[a] + k[b]);
  const mult = (x, out) => {
    // out = K x
    for (let e = 0; e < cells; e++) out[e] = 2 * outside[e] * k[e] * x[e];
    for (let a = 0; a < dim; a++) {
      const nb = next[a];
      for (let e = 0; e < cells; e++) {
        const f = nb[e];
        if (f < 0) continue;
        const c = cond(e, f),
          t = c * (x[e] - x[f]);
        out[e] += t;
        out[f] -= t;
      }
    }
    return out;
  };
  const cg = (b, x) => {
    // K x = b by conjugate gradients, preconditioned by the diagonal, from x
    diag.fill(0);
    for (let e = 0; e < cells; e++) diag[e] += 2 * outside[e] * k[e];
    for (let a = 0; a < dim; a++) {
      const nb = next[a];
      for (let e = 0; e < cells; e++) {
        const f = nb[e];
        if (f < 0) continue;
        const c = cond(e, f);
        diag[e] += c;
        diag[f] += c;
      }
    }
    mult(x, Ad);
    let bb = 0,
      rz = 0;
    for (let e = 0; e < cells; e++) {
      r[e] = b[e] - Ad[e];
      z[e] = r[e] / diag[e];
      d[e] = z[e];
      rz += r[e] * z[e];
      bb += b[e] * b[e];
    }
    for (let it = 0; it < 20 * cells; it++) {
      let rr = 0;
      for (let e = 0; e < cells; e++) rr += r[e] * r[e];
      if (rr <= 1e-20 * bb) break;
      mult(d, Ad);
      let dAd = 0;
      for (let e = 0; e < cells; e++) dAd += d[e] * Ad[e];
      const alpha = rz / dAd;
      let rz2 = 0;
      for (let e = 0; e < cells; e++) {
        x[e] += alpha * d[e];
        r[e] -= alpha * Ad[e];
        z[e] = r[e] / diag[e];
        rz2 += r[e] * z[e];
      }
      const beta = rz2 / rz;
      rz = rz2;
      for (let e = 0; e < cells; e++) d[e] = z[e] + beta * d[e];
    }
    return x;
  };
  return {
    /** @param {ArrayLike<number>} rho the physical densities @returns {{ value: number, max: number, T: Float64Array, d: Float64Array }} d: the value's gradient by density */
    evaluate(rho) {
      for (let e = 0; e < cells; e++) {
        const v = 1 - rho[e];
        k[e] = ks + (1 - ks) * v * v * v;
        q[e] = v;
      }
      cg(q, T);
      let s = 0,
        max = 0;
      for (let e = 0; e < cells; e++) {
        s += Math.pow(T[e], p);
        max = Math.max(max, T[e]);
      }
      const value = Math.pow(s / cells, 1 / p);
      // The adjoint: K λ = d value / d T (K is symmetric), then d value / d ρ = λ · dq/dρ − λᵀ (dK/dρ) T
      for (let e = 0; e < cells; e++) rhs[e] = (Math.pow(value, 1 - p) * Math.pow(T[e], p - 1)) / cells;
      cg(rhs, lam);
      const dk = new Float64Array(cells),
        g = new Float64Array(cells);
      for (let e = 0; e < cells; e++) dk[e] += 2 * outside[e] * lam[e] * T[e];
      for (let a = 0; a < dim; a++) {
        const nb = next[a];
        for (let e = 0; e < cells; e++) {
          const f = nb[e];
          if (f < 0) continue;
          const sum = k[e] + k[f],
            w = (lam[e] - lam[f]) * (T[e] - T[f]);
          dk[e] += (2 * k[f] * k[f] * w) / (sum * sum);
          dk[f] += (2 * k[e] * k[e] * w) / (sum * sum);
        }
      }
      for (let e = 0; e < cells; e++) {
        const v = 1 - rho[e];
        g[e] = -lam[e] - dk[e] * -3 * (1 - ks) * v * v;
      }
      return { value, max, T, d: g };
    },
  };
}

const fmt = (n) => String(Number(n.toFixed(2)));
// (a travel to two significant figures: a mechanism that barely moves may move a hundredth of a millimetre)
const fmtTravel = (n) => String(Number(n.toPrecision(2)));
// To the hundredth, up or down: a size a refusal asks for, which must pass the check it failed once written to two places
const up2 = (n) => Math.ceil(n * 100 - 1e-9) / 100,
  down2 = (n) => Math.floor(n * 100 + 1e-9) / 100;

// ---------- shapes from results ----------
// Everything above decides the densities; everything below only draws them. cad keeps an optimisation's densities by
// the code above this line (its densityCode), so whatever the solver calls must stay above it.

// One guard for the helpers that draw and check a result, so a malformed grid or densities are refused by name rather
// than drawn as nothing or met as JavaScript's own error: whole numbers of cells along each side, a cell size where one
// is needed (h, mm), a solid grid (nz) for what draws solids and a flat one for what draws flat parts, and one density
// a cell, each a number
function checkGrid(what, { nx, ny, nz, h }, density, { h: needsH = false, dim } = {}) {
  const solid = nz != null && nz !== 1;
  if (dim === 3 && nz == null)
    throw new Error(
      `${what} draws a solid (3D) result, and this grid has no nz (cells along z): for a flat (2D) result use outlines`,
    );
  if (dim === 2 && solid)
    throw new Error(
      `${what} draws a flat (2D) result, and this grid has ${got(nz)} cells along z: for a solid (3D) result use surface`,
    );
  for (const [name, n] of [['nx', nx], ['ny', ny], ...(nz != null ? [['nz', nz]] : [])])
    if (!(Number.isInteger(n) && n >= 1))
      throw new Error(`${what}: the grid's ${name} is a whole number of cells, 1 or more (got ${got(n)})`);
  if (needsH && !(typeof h === 'number' && h > 0 && Number.isFinite(h)))
    throw new Error(`${what}: the grid's h, its cell size, is in mm above 0 (got ${got(h)})`);
  const cells = nx * ny * (nz ?? 1),
    across = [nx, ny, ...(nz != null ? [nz] : [])].join(' × ');
  if (!density || density.length !== cells)
    throw new Error(
      `${what}: the densities are one a cell, ${cells} for a ${across} grid (got ${density ? density.length : 'none'})`,
    );
  for (let e = 0; e < cells; e++)
    if (!Number.isFinite(density[e]))
      throw new Error(
        `${what}: cell ${e}'s density is not a number (${got(density[e])}): give each cell a density from 0 to 1`,
      );
}

/**
 * Where a result has undercuts: empty cells (below iso) with a solid one between them and the tool's side, along the
 * line to it (or, with parting, to their half's side). What drawFilter prevents, measured on densities as made. From
 * several sides (from: ['+z', '-x']), the cells no side reaches; with tool (radius, cells), also the cells the tool's
 * end can't get to (a pocket narrower than it, an inside corner tighter); with draft (degrees, a mould's), the cells
 * a wall without that draft would leave behind. The same filters as the optimiser's, on the result made solid or empty.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ from: string | string[], parting?: number, iso?: number, tool?: number, draft?: number }} o
 * @returns {{ count: number, cells: number[] }} the hidden cells (indices)
 */
export function undercuts({ nx, ny, nz = 1 }, density, { from, parting, iso = 0.5, tool, draft }) {
  const size = { nx, ny, nz },
    cast = parting != null || draft;
  // (a plate cut through from +z or -z: every cell a column through it, nothing hidden, unless a tool's size is asked)
  if (!cast && !tool && nz === 1 && [from].flat().some((s) => /^[+-]z$/.test(s))) return { count: 0, cells: [] };
  const f = cast
    ? processFilter(size, { cast: parting != null ? { draw: from, parting } : from, draft })
    : processFilter(size, { mill: from, tool });
  const solid = Float64Array.from(density, (d) => (d >= iso ? 1 : 0)),
    made = f.apply(solid, new Float64Array(solid.length));
  const cells = [];
  for (let e = 0; e < solid.length; e++) if (!solid[e] && made[e] >= 0.5) cells.push(e);
  return { count: cells.length, cells };
}

/**
 * How grey a result is: the share of its design cells (free, inside the space) that are neither empty nor solid,
 * between a tenth and nine tenths. A clear design has a few per cent, on its edges; much more and the outline drawn
 * at half density is a guess at a part, not the part. A process or a tie that leaves no clear part (a 2D section
 * milled from its side: a grey column bends as stiffly as a solid one of its share's height) shows as grey.
 * @param {ArrayLike<number>} density @param {ArrayLike<number>} [passive] nonzero for cells that are not free
 * @returns {number} 0 to 1
 */
export function grey(density, passive) {
  let free = 0,
    mid = 0;
  for (let e = 0; e < density.length; e++)
    if (!passive || !passive[e]) {
      free++;
      if (density[e] > 0.1 && density[e] < 0.9) mid++;
    }
  return free ? mid / free : 0;
}

/**
 * Enclosed voids: empty cells (below iso) that no path of empty cells, face to face, joins to the grid's edge. Powder
 * left in them can't be got out of a powder bed print, nor a core out of a casting. Each void's cells, its volume
 * (mm³, or mm² in 2D) and its centre (mm, from origin).
 * @param {{ nx: number, ny: number, nz?: number, h: number }} size @param {ArrayLike<number>} density
 * @param {{ iso?: number, origin?: number[] }} [o]
 * @returns {{ cells: number[], volume: number, at: number[] }[]}
 */
export function voids({ nx, ny, nz = 1, h }, density, { iso = 0.5, origin } = {}) {
  checkGrid('voids', { nx, ny, nz, h }, density, { h: true });
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = density.length,
    stride = [1, nx, nx * ny];
  const seen = new Uint8Array(cells),
    coord = (e, a) => Math.floor(e / stride[a]) % n[a],
    empty = (e) => density[e] < iso;
  const flood = (seed) => {
    const list = [seed];
    seen[seed] = 1;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      for (let a = 0; a < dim; a++)
        for (const s of [-1, 1]) {
          const c = coord(e, a) + s;
          if (c < 0 || c >= n[a]) continue;
          const f = e + s * stride[a];
          if (!seen[f] && empty(f)) {
            seen[f] = 1;
            list.push(f);
          }
        }
    }
    return list;
  };
  // Everything empty that reaches the edge first; what's left empty is enclosed
  for (let e = 0; e < cells; e++)
    if (!seen[e] && empty(e) && n.some((m, a) => coord(e, a) === 0 || coord(e, a) === m - 1)) flood(e);
  const out = [],
    o = origin || new Array(dim).fill(0);
  for (let e = 0; e < cells; e++)
    if (!seen[e] && empty(e)) {
      const list = flood(e),
        at = n.map((_, a) => o[a] + h * (list.reduce((s, c) => s + coord(c, a), 0) / list.length + 0.5));
      out.push({ cells: list, volume: list.length * h ** dim, at });
    }
  return out;
}

/**
 * The edges of a result at density 0.5 as closed loops in mm (marching squares on the densities averaged to the
 * cells' corners), solid on the left: outer edges counter-clockwise, holes clockwise. Smoothed (Taubin, which keeps
 * the size), simplified, and with loops smaller than minArea (mm²) dropped.
 * @param {{ nx: number, ny: number, h: number }} size @param {ArrayLike<number>} density @param {[number, number]} origin
 * @param {{ smooth?: number, minArea?: number, tolerance?: number }} [options]
 * @returns {[number, number][][]}
 */
export function outlines(
  { nx, ny, nz, h },
  density,
  origin = [0, 0],
  { smooth = 4, minArea = 0, tolerance = h * 0.05 } = {},
) {
  checkGrid('outlines', { nx, ny, nz, h }, density, { h: true, dim: 2 });
  // Corner values, with a ring of empty corners round the outside so every loop closes
  const W = nx + 3,
    H = ny + 3,
    v = new Float64Array(W * H);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      let s = 0;
      for (const [a, b] of [
        [i - 1, j - 1],
        [i, j - 1],
        [i - 1, j],
        [i, j],
      ])
        if (a >= 0 && a < nx && b >= 0 && b < ny) s += density[b * nx + a];
      v[(j + 1) * W + i + 1] = s / 4;
    }
  const iso = 0.5,
    pos = (i, j) => [origin[0] + (i - 1) * h, origin[1] + (j - 1) * h];
  // Edge keys: horizontal edge from corner (i, j) to (i + 1, j) is "h i j", vertical from (i, j) to (i, j + 1) "v i j"
  const point = new Map(),
    next = new Map();
  const cross = (key, a, b, pa, pb) => {
    if (!point.has(key)) {
      const t = (iso - a) / (b - a);
      point.set(key, [pa[0] + t * (pb[0] - pa[0]), pa[1] + t * (pb[1] - pa[1])]);
    }
    return key;
  };
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const c = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        val = c.map(([a, b]) => v[b * W + a]),
        inn = val.map((x) => x >= iso);
      const edges = [`h ${i} ${j}`, `v ${i + 1} ${j}`, `h ${i} ${j + 1}`, `v ${i} ${j}`]; // bottom, right, top, left: counter-clockwise
      const crossings = [];
      for (let k = 0; k < 4; k++) {
        const a = k,
          b = (k + 1) % 4;
        if (inn[a] !== inn[b])
          crossings.push({ key: cross(edges[k], val[a], val[b], pos(...c[a]), pos(...c[b])), out: inn[a] });
      }
      if (!crossings.length) continue;
      // Each crossing leaving the solid (going counter-clockwise round the cell) joins the next one entering it; at a
      // saddle, which pairs depends on the middle: solid there joins the two solid corners
      const middle = val.reduce((s, x) => s + x, 0) / 4 >= iso;
      for (let k = 0; k < crossings.length; k++)
        if (crossings[k].out) {
          const m = crossings.length;
          const to = crossings.length === 4 && !middle ? crossings[(k + m - 1) % m] : crossings[(k + 1) % m];
          next.set(crossings[k].key, to.key);
        }
    }
  const loops = [],
    seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let k = start; !seen.has(k); k = next.get(k)) {
      seen.add(k);
      loop.push(point.get(k));
    }
    loops.push(loop);
  }
  return loops
    .map((l) => simplify(taubin(l, smooth), tolerance))
    .filter((l) => l.length >= 3 && Math.abs(area(l)) >= minArea);
}

/**
 * The area of a closed loop in mm², positive if counter-clockwise.
 * @param {[number, number][]} loop
 * @returns {number}
 */
export function area(loop) {
  let s = 0;
  for (let i = 0; i < loop.length; i++) {
    const [x0, y0] = loop[i],
      [x1, y1] = loop[(i + 1) % loop.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

// Taubin smoothing on a closed loop: a shrinking step then a growing one, so corners round without the loop shrinking
function taubin(loop, passes, lambda = 0.5, mu = -0.53) {
  let p = loop;
  for (let k = 0; k < passes * 2; k++) {
    const f = k % 2 ? mu : lambda,
      n = p.length;
    p = p.map((q, i) => {
      const a = p[(i + n - 1) % n],
        b = p[(i + 1) % n];
      return [q[0] + f * ((a[0] + b[0]) / 2 - q[0]), q[1] + f * ((a[1] + b[1]) / 2 - q[1])];
    });
  }
  return p;
}

// Drop points that lie within tolerance of the line through their neighbours (one pass, then repeat while it helps)
function simplify(loop, tolerance) {
  let p = loop,
    dropped = true;
  while (dropped && p.length > 3) {
    dropped = false;
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = out.length ? out[out.length - 1] : p[(i + p.length - 1) % p.length],
        q = p[i],
        b = p[(i + 1) % p.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        off = len ? Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / len : 0;
      if (off < tolerance && p.length - (i - out.length) > 3) {
        dropped = true;
        continue;
      }
      out.push(q);
    }
    p = out;
  }
  return p;
}

/**
 * A 3D result's surface at density 0.5: a closed triangle mesh in mm, outward-facing, smoothed (Taubin, which keeps
 * the size). The densities are averaged to the cells' corners, with a layer of empty corners round the outside so the
 * surface closes, and each cube between corners is split into six tetrahedra, all along the same diagonal, so
 * neighbouring cubes cut their shared faces the same way and the surface has no gaps (marching tetrahedra).
 * @param {{ nx: number, ny: number, nz: number, h: number }} size @param {ArrayLike<number>} density @param {number[]} origin
 * Vertices on the grid's outer faces stay where they are as it's smoothed, so a part that fills its space to a face (a
 * base on the bed) keeps that face flat, and the walls rising from it don't lean out.
 * @param {{ smooth?: number, iso?: number, overhang?: { up: string, angle: number, tip?: boolean } }} [options] iso: the
 * density the surface is drawn at (0.5). overhang: the build direction ('+z') and the printer's overhang limit (degrees
 * from vertical): downward bumps left by smoothing are filled, so nothing starts in mid-air when sliced; with tip, faces
 * past the limit are also tipped back to it (off by default: tipping corners leaves dips that slice as islands, and the
 * layers step out no further for it).
 * @returns {{ vertices: number[][], faces: number[][] }}
 */
export function surface({ nx, ny, nz, h }, density, origin = [0, 0, 0], { smooth = 4, iso = 0.5, overhang } = {}) {
  checkGrid('surface', { nx, ny, nz, h }, density, { h: true, dim: 3 });
  const W = nx + 3,
    H = ny + 3,
    D = nz + 3,
    v = new Float64Array(W * H * D),
    id = (i, j, k) => (k * H + j) * W + i;
  // Each corner: the average of the cubes round it that are in the grid (on the grid's faces, only those inside it, so
  // material reaching a face reads as solid there, not half)
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let s = 0,
          count = 0;
        for (let c = k - 1; c <= k; c++)
          for (let b = j - 1; b <= j; b++)
            for (let a = i - 1; a <= i; a++)
              if (a >= 0 && a < nx && b >= 0 && b < ny && c >= 0 && c < nz) {
                s += density[(c * ny + b) * nx + a];
                count++;
              }
        v[id(i + 1, j + 1, k + 1)] = s / count;
      }
  const corner = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ];
  const tets = [
    [0, 1, 2, 6],
    [0, 2, 3, 6],
    [0, 3, 7, 6],
    [0, 7, 4, 6],
    [0, 4, 5, 6],
    [0, 5, 1, 6],
  ];
  const pos = (n) => {
    const i = n % W,
      j = Math.floor(n / W) % H,
      k = Math.floor(n / (W * H));
    return [origin[0] + (i - 1) * h, origin[1] + (j - 1) * h, origin[2] + (k - 1) * h];
  };
  const vertices = [],
    faces = [],
    onEdge = new Map();
  const crossing = (a, b) => {
    // the point where the density crosses iso on the edge between corners a and b, shared
    const key = a < b ? a * W * H * D + b : b * W * H * D + a;
    let n = onEdge.get(key);
    if (n === undefined) {
      const t = Math.min(0.999, Math.max(0.001, (iso - v[a]) / (v[b] - v[a]))),
        pa = pos(a),
        pb = pos(b);
      n = vertices.length;
      vertices.push([0, 1, 2].map((q) => pa[q] + t * (pb[q] - pa[q])));
      onEdge.set(key, n);
    }
    return n;
  };
  // A triangle, turned to face away from the solid: its normal pointing from an inside corner towards an outside one
  const emit = (a, b, c, from, to) => {
    const [p, q, r] = [vertices[a], vertices[b], vertices[c]],
      pf = pos(from),
      pt = pos(to);
    const n = [
      (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]),
      (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]),
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]),
    ];
    faces.push(n[0] * (pt[0] - pf[0]) + n[1] * (pt[1] - pf[1]) + n[2] * (pt[2] - pf[2]) >= 0 ? [a, b, c] : [a, c, b]);
  };
  for (let k = 0; k < D - 1; k++)
    for (let j = 0; j < H - 1; j++)
      for (let i = 0; i < W - 1; i++) {
        const cube = corner.map(([a, b, c]) => id(i + a, j + b, k + c));
        if (cube.every((n) => v[n] < iso) || cube.every((n) => v[n] >= iso)) continue;
        for (const t of tets) {
          const p = t.map((q) => cube[q]),
            inn = p.filter((n) => v[n] >= iso),
            out = p.filter((n) => v[n] < iso);
          if (inn.length === 1 || inn.length === 3) {
            // one corner apart from the other three: a triangle round it
            const [lone, rest, from, to] =
              inn.length === 1 ? [inn[0], out, inn[0], out[0]] : [out[0], inn, inn[0], out[0]];
            emit(crossing(lone, rest[0]), crossing(lone, rest[1]), crossing(lone, rest[2]), from, to);
          } else if (inn.length === 2) {
            // two and two: a quad, as two triangles
            const [a, b] = inn,
              [c, d] = out,
              q = [crossing(a, c), crossing(a, d), crossing(b, d), crossing(b, c)];
            emit(q[0], q[1], q[2], a, c);
            emit(q[0], q[2], q[3], a, c);
          }
        }
      }
  // Where material reaches the grid's face, the surface closes in the empty layer outside it: those crossings come
  // back onto the face, so it's flat there, and every vertex on a face stays where it is
  const lo = origin,
    hi = [origin[0] + nx * h, origin[1] + ny * h, origin[2] + nz * h],
    near = h * 0.01;
  const pinned = vertices.map((p) => p.map((x, q) => (x < lo[q] + near ? lo[q] : x > hi[q] - near ? hi[q] : null)));
  for (let n = 0; n < vertices.length; n++)
    for (let q = 0; q < 3; q++) if (pinned[n][q] !== null) vertices[n][q] = pinned[n][q];
  // ... and holds still: one on the bed that moved sideways would tip the wall above it out over the edge
  const held = pinned.map((p) => p.some((x) => x !== null));
  // Taubin smoothing: each vertex moves towards its neighbours' average, then back a little further, so the surface
  // rounds off its steps without shrinking
  const nb = vertices.map(() => new Set());
  for (const [a, b, c] of faces) {
    nb[a].add(b).add(c);
    nb[b].add(a).add(c);
    nb[c].add(a).add(b);
  }
  const ring = nb.map((s) => Int32Array.from(s));
  let pts = vertices;
  for (let pass = 0; pass < smooth * 2; pass++) {
    const f = pass % 2 ? -0.53 : 0.5;
    pts = pts.map((p, n) => {
      const r = ring[n];
      if (!r.length) return p;
      const avg = [0, 0, 0];
      for (const m of r) for (let q = 0; q < 3; q++) avg[q] += pts[m][q] / r.length;
      return held[n] ? p : p.map((x, q) => Math.min(hi[q], Math.max(lo[q], x + f * (avg[q] - x))));
    });
  }
  // Printable: faces past the limit tipped back, and downward bumps filled, in turn until neither finds any (each can
  // make work for the other: a filled bump leaves a face sloping more, a tipped face can leave a corner lowest)
  if (overhang) settle({ vertices: pts, faces }, { overhang, lo, hi, held });
  // Welded, then rid of the slivers left where a strip of the surface was pressed flat onto a grid face or edge
  let mesh = weld(pts, faces, h * 1e-7);
  for (let round = 0; round < 8 && unsliver(mesh, h); round++) mesh = weld(mesh.vertices, mesh.faces, h * 1e-7);
  return mesh;
}

// Slivers: triangles with three distinct corners on one line, so no area. Where the surface reaches the grid's faces,
// its crossings are pressed onto them, and a strip of it along a face's edge can end up on that edge's line (a few
// per thousand faces). Each is taken out by flipping its long edge: a sliver a, b, c with b on the line between a and
// c, and the triangle a, c, d across that edge, become a, b, d and b, c, d, which cover what a, c, d covered, facing
// the same way. No corner moves, so a surface without slivers is left exactly as it was. Where the triangle across is
// a sliver too (a strip pressed flat from both sides), b and d are the same point, and the weld after joins them and
// drops both. Where b and d are joined already, by the triangle b, d, c (or d, b, a), c (or a) is a corner of just the
// three triangles round it, all in one plane with the sliver on a line through it: the three become the one triangle
// a, b, d (or b, c, d) and that corner goes, which changes neither the surface's shape nor what it encloses. A needle
// (two corners all but in one place, a millionth of a cell or so apart, too far for the weld) with no area to speak
// of has its short edge collapsed (needle), the one place a corner moves, by under a hundred-thousandth of a cell.
// A piece made of slivers alone goes whole first (flatPieces). Any other sliver is left. Edits the faces in place; returns how many slivers it took out
function unsliver({ vertices: pts, faces }, h) {
  const d2 = (a, b) => {
    const p = pts[a],
      q = pts[b];
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  };
  // Twice a face's area, its edges' lengths squared (opposite each corner), and what kind of sliver it is, if any:
  // 'flat', twice its area under a billionth of its longest edge squared (an angle of a billionth of a radian); or
  // 'needle', twice its area under a hundred-millionth of a cell squared and its shortest edge under a thousandth of
  // its longest (so that edge is under about three millionths of a cell)
  const sliver = (f) => {
    const [p, q, r] = [pts[f[0]], pts[f[1]], pts[f[2]]],
      u0 = q[0] - p[0],
      u1 = q[1] - p[1],
      u2 = q[2] - p[2],
      w0 = r[0] - p[0],
      w1 = r[1] - p[1],
      w2 = r[2] - p[2],
      area2 = Math.hypot(u1 * w2 - u2 * w1, u2 * w0 - u0 * w2, u0 * w1 - u1 * w0),
      e = [d2(f[1], f[2]), d2(f[2], f[0]), d2(f[0], f[1])],
      long = Math.max(...e),
      short = Math.min(...e);
    if (area2 <= 1e-8 * h * h && short > 0 && short <= 1e-6 * long) return 'needle';
    return long > 0 && area2 <= 1e-9 * long ? 'flat' : '';
  };
  if (!faces.some(sliver)) return 0; // (a surface without slivers: nothing to do)
  const N = pts.length,
    key = (a, b) => a * N + b,
    edge = new Map();
  let out = flatPieces(faces, sliver, N);
  let at = null; // each corner's faces, made when a needle is first met
  const join = (i) => {
      for (let q = 0; q < 3; q++) {
        edge.set(key(faces[i][q], faces[i][(q + 1) % 3]), i);
        at?.[faces[i][q]].add(i);
      }
    },
    drop = (i) => {
      for (let q = 0; q < 3; q++) {
        edge.delete(key(faces[i][q], faces[i][(q + 1) % 3]));
        at?.[faces[i][q]].delete(i);
      }
      faces[i] = null;
    };
  faces.forEach((f, i) => f && join(i));
  // Edges two faces take the same way round, where the surface touches itself along an edge (the weld can leave it
  // so): the map above holds one face an edge, so a face with one is left as it is, sliver or not, rather than opened
  const seen = new Set(),
    twice = new Set();
  for (const f of faces)
    for (let q = 0; f && q < 3; q++) {
      const k = key(f[q], f[(q + 1) % 3]);
      if (seen.has(k)) twice.add(k);
      else seen.add(k);
    }
  const stuck = (n) => n >= 0 && faces[n].some((v, q) => twice.has(key(v, faces[n][(q + 1) % 3])));
  // A needle's short edge a, b collapsed onto a, if the surface stays a surface there (a and b share only the two
  // corners across their edge: the link condition, as reduce() keeps it); the faces with both go
  const collapse = (f) => {
    if (!at) {
      at = pts.map(() => new Set());
      faces.forEach((g, n) => g && g.forEach((v) => at[v].add(n)));
    }
    const e = [d2(f[0], f[1]), d2(f[1], f[2]), d2(f[2], f[0])],
      k = e.indexOf(Math.min(...e)),
      [a, b] = [f[k], f[(k + 1) % 3]].sort((x, y) => x - y);
    const ring = (v) => new Set([...at[v]].flatMap((n) => faces[n].filter((x) => x !== v)));
    const ra = ring(a),
      shared = [...ring(b)].filter((x) => x !== a && ra.has(x));
    if (shared.length !== 2 || [...at[a], ...at[b]].some(stuck)) return 0;
    for (const n of [...at[b]]) {
      const g = faces[n];
      drop(n);
      if (!g.includes(a)) {
        faces[n] = g.map((x) => (x === b ? a : x));
        join(n);
      }
    }
    return 1;
  };
  // The face joining x to y to z, going that way round, if there is one
  const face = (x, y, z) => {
    const n = edge.get(key(x, y));
    return n !== undefined && faces[n].includes(z) ? n : -1;
  };
  // A flat sliver a, b, c (b on the line between a and c) flipped with the face across a, c, as above
  const flip = (i) => {
    const f = faces[i],
      across = [d2(f[1], f[2]), d2(f[2], f[0]), d2(f[0], f[1])],
      k = across.indexOf(Math.max(...across)),
      [a, b, c] = [f[(k + 2) % 3], f[k], f[(k + 1) % 3]];
    const j = edge.get(key(a, c));
    if (j === undefined || j === i) return 0;
    const d = faces[j].find((v) => v !== a && v !== c);
    if (d === undefined || d === b) return 0;
    const joined = edge.has(key(b, d)) || edge.has(key(d, b));
    const lone = joined ? [face(b, d, c), face(d, b, a)] : [-1, -1];
    if ((joined && lone[0] < 0 && lone[1] < 0) || [i, j, ...lone].some(stuck)) return 0;
    drop(i);
    drop(j);
    if (lone[0] >= 0)
      drop(lone[0]); // c goes
    else if (lone[1] >= 0) drop(lone[1]); // a goes
    if (lone[0] < 0) {
      faces[j] = [b, c, d];
      join(j);
    }
    if (lone[1] < 0) {
      faces[i] = [a, b, d];
      join(i);
    }
    return 1;
  };
  for (let i = 0; i < faces.length; i++) {
    const kind = faces[i] ? sliver(faces[i]) : '';
    if (kind === 'needle') out += collapse(faces[i]);
    else if (kind === 'flat') out += flip(i);
  }
  let n = 0;
  for (const f of faces) if (f) faces[n++] = f;
  faces.length = n;
  return out;
}

// A piece of the surface made of slivers alone: a pocket pressed flat onto a grid edge, closed on itself and touching
// the rest at a corner at most (pieces here are faces joined by their edges). It encloses nothing, so it goes whole:
// flipped and folded like the rest, it shrank to one triangle with open edges. Sets its faces to null; returns how
// many it took out
function flatPieces(faces, sliver, N) {
  const owner = Int32Array.from(faces.keys()),
    root = (i) => {
      while (owner[i] !== i) i = owner[i] = owner[owner[i]];
      return i;
    },
    first = new Map();
  faces.forEach((f, i) => {
    for (let q = 0; q < 3; q++) {
      const a = f[q],
        b = f[(q + 1) % 3],
        k = Math.min(a, b) * N + Math.max(a, b),
        j = first.get(k);
      if (j === undefined) first.set(k, i);
      else owner[root(i)] = root(j);
    }
  });
  const real = new Set();
  faces.forEach((f, i) => {
    if (!sliver(f)) real.add(root(i));
  });
  let out = 0;
  faces.forEach((_, i) => {
    if (!real.has(root(i))) {
      faces[i] = null;
      out++;
    }
  });
  return out;
}

// Corners that ended up in one place (crossings at a grid face, clamped to its corners, then smoothed) merged where a
// face joins them (a zero-length edge collapsed), and the triangles that leaves with no area dropped. Only joined
// corners are merged: two that merely touch are kept apart, so the mesh stays closed and folds nowhere
function weld(pts, faces, tol) {
  const parent = Int32Array.from(pts.keys()),
    root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
  const same = (a, b) =>
    Math.abs(pts[a][0] - pts[b][0]) <= tol &&
    Math.abs(pts[a][1] - pts[b][1]) <= tol &&
    Math.abs(pts[a][2] - pts[b][2]) <= tol;
  for (const f of faces)
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3];
      if (same(a, b)) parent[root(a)] = root(b);
    }
  const index = new Map(),
    out = [];
  const map = (i) => {
    const r = root(i);
    if (!index.has(r)) {
      index.set(r, out.length);
      out.push(pts[r]);
    }
    return index.get(r);
  };
  const kept = faces.map((f) => f.map(map)).filter((f) => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
  return { vertices: out, faces: kept };
}

/**
 * A surface made printable in place: faces past the overhang limit tipped back to it, and downward bumps filled to
 * where they join the surface round them, in turn until neither finds any. surface() does this as it draws; call it
 * again after moving a mesh's corners (raising an island off the slicer's view, say).
 * @param {{ vertices: number[][], faces: number[][] }} mesh edited in place
 * @param {{ overhang: { up: string, angle: number }, lo: number[], hi: number[], held?: boolean[] }} o lo, hi: the
 *   grid's corners (corners on its faces are pinned); held: corners that must not move (default: those on the faces)
 * @returns {number} how many rounds it took
 */
export function settle({ vertices: pts, faces }, { overhang, lo, hi, held }) {
  const near = 1e-6,
    pinned = held ?? pts.map((p) => p.some((x, q) => x < lo[q] + near || x > hi[q] - near));
  let round = 0;
  for (; round < 20; round++) {
    const tipped = overhang.tip ? steepen(pts, faces, pinned, overhang, lo, hi) : false,
      lifted = fill(pts, faces, pinned, overhang, lo);
    if (!tipped && !lifted) break;
  }
  return round;
}

// Faces past the overhang limit, tipped back to it. Optimised in cubes, a printable slope is a staircase of 45°, and
// smoothing leaves small faces either side of 45°. Each face facing down more steeply than the limit is turned about
// its centre, moving its corners along the build direction only, until it's a little inside the limit: about as much
// material is added as taken away. (Off by default: a corner moved down is a dip, an island when sliced.) A corner shared by several such faces moves by their average; it's repeated until
// none are left. Flat faces (a bridge) and faces held on the grid's sides stay as they are.
function steepen(pts, faces, held, { up, angle }, lo, hi, passes = 200) {
  const q = 'xyz'.indexOf(up[1]),
    s = up[0] === '-' ? -1 : 1,
    [a, b] = [0, 1, 2].filter((x) => x !== q);
  const limit = Math.sin((angle * Math.PI) / 180),
    slope = 1.03 / Math.tan((angle * Math.PI) / 180);
  for (let pass = 0; pass < passes; pass++) {
    const move = new Float64Array(pts.length),
      count = new Uint16Array(pts.length);
    let left = 0;
    for (const f of faces) {
      if (held[f[0]] && held[f[1]] && held[f[2]]) continue;
      const [p, r, t] = f.map((n) => pts[n]),
        u = [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
        w = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        len = Math.hypot(...n);
      if (!len || (s * n[q]) / len >= -limit) continue;
      // The face's plane as a height along the build direction over the other two: x_q = c + ga x_a + gb x_b
      const ga = -n[a] / n[q],
        gb = -n[b] / n[q],
        g = Math.hypot(ga, gb);
      if (g < 0.05) continue; // flat: a bridge, which turning won't help
      left++;
      const c = [0, 1, 2].map((x) => (p[x] + r[x] + t[x]) / 3),
        k = slope / g;
      for (const m of f) {
        const v = pts[m];
        move[m] += c[q] + k * (ga * (v[a] - c[a]) + gb * (v[b] - c[b])) - v[q];
        count[m]++;
      }
    }
    if (!left) return pass > 0;
    for (let m = 0; m < pts.length; m++)
      if (count[m] && !held[m]) pts[m][q] = Math.min(hi[q], Math.max(lo[q], pts[m][q] + move[m] / count[m]));
  }
  return true;
}

// Downward bumps filled: on the underside, a dip whose every way out leads up (along the build direction) is a bump the
// printer meets from below: its lowest layer has nothing under it, an island. Each such basin is raised to the height
// where it joins the surface round it (a flood from the bed, in order of height, as the depressions of a map are filled
// to their spill points), which leaves a small flat underside there, bridged. The bed's corners, those held on the
// grid's sides, and corners facing up are the sources and stay.
function fill(pts, faces, held, { up }, lo) {
  const q = 'xyz'.indexOf(up[1]),
    s = up[0] === '-' ? -1 : 1,
    near = pts.map(() => new Set()),
    facing = new Float64Array(pts.length);
  for (const f of faces) {
    for (let i = 0; i < 3; i++) {
      near[f[i]].add(f[(i + 1) % 3]);
      near[f[i]].add(f[(i + 2) % 3]);
    }
    const [p, r, t] = f.map((n) => pts[n]),
      u = [0, 1, 2].map((x) => r[x] - p[x]),
      w = [0, 1, 2].map((x) => t[x] - p[x]);
    const nq = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]][q];
    for (const m of f) facing[m] += s * nq;
  }
  const height = (v) => s * v[q],
    level = new Float64Array(pts.length).fill(Infinity),
    done = new Uint8Array(pts.length);
  // A heap of corners by their level, lowest first
  const heap = [],
    push = (n, l) => {
      level[n] = l;
      heap.push([l, n]);
      let i = heap.length - 1;
      while (i > 0) {
        const pa = (i - 1) >> 1;
        if (heap[pa][0] <= heap[i][0]) break;
        [heap[pa], heap[i]] = [heap[i], heap[pa]];
        i = pa;
      }
    };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < heap.length && heap[a][0] < heap[m][0]) m = a;
        if (b < heap.length && heap[b][0] < heap[m][0]) m = b;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const bed = s > 0 ? lo[q] : null;
  for (let m = 0; m < pts.length; m++)
    if (held[m] || facing[m] >= 0 || (bed !== null && Math.abs(pts[m][q] - bed) < 1e-9) || !near[m].size)
      push(m, height(pts[m]));
  let moved = 0;
  while (heap.length) {
    const [l, n] = pop();
    if (done[n]) continue;
    done[n] = 1;
    if (height(pts[n]) < l - 1e-9) {
      pts[n][q] = s * l;
      moved++;
    } // in a basin: raised to its spill level
    for (const m of near[n])
      if (!done[m]) {
        const lm = Math.max(height(pts[m]), l);
        if (lm < level[m]) push(m, lm);
      }
  }
  return moved > 0;
}

/**
 * A result's densities on a finer grid, so it can be cleaned and drawn at nearer the printer's resolution: each fine
 * cell takes the density interpolated (trilinear, or bilinear in 2D) between the coarse cells' centres round it, so
 * the surface drawn through it lies where the coarse one would, with the steps between coarse cells resolved. Kept
 * cells become kept blocks.
 * @param {{ nx: number, ny: number, nz?: number, h: number }} size @param {ArrayLike<number>} density
 * @param {number} factor fine cells per coarse cell along each axis (a whole number, 1 for no change)
 * @param {{ keep?: ArrayLike<number>, method?: 'linear' | 'nearest' }} [options] keep: cells that always stay, carried to
 *   the fine grid; method: interpolated between coarse centres (linear, default), or each fine cell its coarse cell's
 *   value (nearest: the stairs kept exactly, for the smoother to round); smooth: box-blur passes over the fine cells (0)
 * @returns {{ grid: { nx: number, ny: number, nz?: number, h: number }, density: Float64Array, keep?: Uint8Array }}
 */
export function refine({ nx, ny, nz = 1, h }, density, factor, { keep, method = 'linear', smooth = 0 } = {}) {
  checkGrid('refine', { nx, ny, nz, h }, density, { h: true });
  if (!(Number.isInteger(factor) && factor >= 1))
    throw new Error(
      `refine: the factor is a whole number of fine cells along each coarse cell, 1 or more (got ${got(factor)})`,
    );
  const f = factor,
    dim = nz > 1 ? 3 : 2,
    n = [nx, ny, nz],
    m = n.map((c, a) => (a < dim ? c * f : c)),
    cells = m[0] * m[1] * m[2];
  const out = new Float64Array(cells),
    fine = keep ? new Uint8Array(cells) : undefined,
    at = (i, j, k) =>
      density[
        (Math.min(nz - 1, Math.max(0, k)) * ny + Math.min(ny - 1, Math.max(0, j))) * nx +
          Math.min(nx - 1, Math.max(0, i))
      ];
  for (let k = 0; k < m[2]; k++)
    for (let j = 0; j < m[1]; j++)
      for (let i = 0; i < m[0]; i++) {
        // The fine cell's centre in coarse-cell units, measured from the coarse centres
        const x = (i + 0.5) / f - 0.5,
          y = (j + 0.5) / f - 0.5,
          z = dim === 3 ? (k + 0.5) / f - 0.5 : 0;
        const i0 = Math.floor(x),
          j0 = Math.floor(y),
          k0 = Math.floor(z),
          tx = x - i0,
          ty = y - j0,
          tz = z - k0;
        let v = 0;
        if (method === 'nearest')
          v = at(Math.floor(i / f), Math.floor(j / f), dim === 3 ? Math.floor(k / f) : 0); // each fine cell its coarse cell's value: the stairs kept
        else
          for (let c = 0; c <= (dim === 3 ? 1 : 0); c++)
            for (let b = 0; b <= 1; b++)
              for (let a = 0; a <= 1; a++)
                v +=
                  at(i0 + a, j0 + b, k0 + c) *
                  (a ? tx : 1 - tx) *
                  (b ? ty : 1 - ty) *
                  (dim === 3 ? (c ? tz : 1 - tz) : 1);
        const e = (k * m[1] + j) * m[0] + i;
        out[e] = v;
        if (fine)
          fine[e] = keep[(Math.floor(k / (dim === 3 ? f : 1)) * ny + Math.floor(j / f)) * nx + Math.floor(i / f)]
            ? 1
            : 0;
      }
  // Smoothed a little (a box over the neighbouring fine cells, smooth passes): the interpolated stairs between coarse
  // cells bulge under the overhang line at each step, and the blur takes the bulges down
  let v = out;
  for (let pass = 0; pass < smooth; pass++) {
    const next = new Float64Array(cells);
    for (let k = 0; k < m[2]; k++)
      for (let j = 0; j < m[1]; j++)
        for (let i = 0; i < m[0]; i++) {
          let sum = 0,
            count = 0;
          for (let c = dim === 3 ? -1 : 0; c <= (dim === 3 ? 1 : 0); c++)
            for (let b = -1; b <= 1; b++)
              for (let a = -1; a <= 1; a++) {
                const ii = i + a,
                  jj = j + b,
                  kk = k + c;
                if (ii >= 0 && ii < m[0] && jj >= 0 && jj < m[1] && kk >= 0 && kk < m[2]) {
                  sum += v[(kk * m[1] + jj) * m[0] + ii];
                  count++;
                }
              }
          next[(k * m[1] + j) * m[0] + i] = sum / count;
        }
    v = next;
  }
  return {
    grid: dim === 3 ? { nx: m[0], ny: m[1], nz: m[2], h: h / f } : { nx: m[0], ny: m[1], h: h / f },
    density: v,
    ...(fine ? { keep: fine } : {}),
  };
}

/**
 * Spikes taken off a result's underside before it's drawn: a solid cell with nothing under it (along the build
 * direction) and too few solid neighbours in its own layer is a hanging point, the start of a jagged edge or an
 * island when sliced; it is emptied, and the layer above is looked at again, until none are left. On a fine grid
 * (refine) this is the printer's own view of the surface. Kept cells stay.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ up: string, iso?: number, keep?: ArrayLike<number>, thin?: number }} options thin: a hanging cell with
 *   fewer solid neighbours than this in its layer is a spike (default 3 of 8 in 3D, 1 of 2 in 2D)
 * @returns {{ density: Float64Array, emptied: number }}
 */
export function despike({ nx, ny, nz = 1 }, density, { up, iso = 0.5, keep, thin }) {
  checkGrid('despike', { nx, ny, nz }, density);
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('despike (up)', up, dim),
    least = thin ?? (dim === 3 ? 3 : 1);
  const stride = [1, nx, nx * ny],
    other = [0, 1, 2].slice(0, dim).filter((a) => a !== ax),
    out = Float64Array.from(density),
    coord = (e, a) => Math.floor(e / stride[a]) % n[a];
  const solid = (e) => out[e] >= iso || (keep && keep[e]);
  let emptied = 0,
    changed = true;
  for (let pass = 0; pass < 50 && changed; pass++) {
    changed = false;
    for (let e = 0; e < out.length; e++) {
      if (!(out[e] >= iso) || (keep && keep[e])) continue;
      const c = coord(e, ax);
      if ((sign > 0 && c === 0) || (sign < 0 && c === n[ax] - 1)) continue; // on the bed
      if (solid(e - sign * stride[ax])) continue; // something straight under it
      let around = 0,
        slots = 0;
      const offs = other.map((a) =>
        [-stride[a], 0, stride[a]].filter((d, i) => {
          const q = coord(e, a);
          return (i === 0 && q > 0) || i === 1 || (i === 2 && q < n[a] - 1);
        }),
      );
      if (offs.length === 1)
        for (const d of offs[0]) {
          if (d) {
            slots++;
            if (solid(e + d)) around++;
          }
        }
      else
        for (const d0 of offs[0])
          for (const d1 of offs[1]) {
            if (d0 || d1) {
              slots++;
              if (solid(e + d0 + d1)) around++;
            }
          }
      if (around < Math.min(least, slots)) {
        out[e] = 0;
        emptied++;
        changed = true;
      }
    }
  }
  return { density: out, emptied };
}

/**
 * A result made printable before it's drawn. Built up layer by layer from the bed, a cell denser than iso stays only if
 * something holds it up: a cell kept in the layer below, straight under it or next to that along one axis of the layer
 * (so nothing overhangs by more than 45°: a cell touching one below only at a corner leans 54.7° and is not held), or, within reach cells along its own layer, one that is (a short bridge). Kept regions
 * always stay, and hold up what's above them. Whatever's left hanging (an icicle, a loose bit, a sheet hanging under an
 * edge) is emptied, and with it, layer by layer, whatever rested on it. The optimiser's overhang filter does the same
 * smoothly, on the densities as they're optimised; this is the hard version, on the result as it'll be drawn.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ up: string, iso?: number, keep?: ArrayLike<number>, reach?: number }} options up: the build direction ('+z',
 *   '-y', …); keep: cells that always stay (non-zero); reach: how many cells a bridge may run out from what holds it
 * @returns {{ density: Float64Array, emptied: number }} the densities, and how many cells were emptied
 */
export function printable({ nx, ny, nz = 1 }, density, { up, iso = 0.5, keep, reach = 0 }) {
  checkGrid('printable', { nx, ny, nz }, density);
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('printable (up)', up, dim);
  const stride = [1, nx, nx * ny],
    other = [0, 1, 2].slice(0, dim).filter((a) => a !== ax),
    cells = n.reduce((p, c) => p * c, 1);
  const ok = new Uint8Array(cells),
    out = Float64Array.from(density);
  const solid = (e) => density[e] >= iso || (keep && keep[e]);
  const coord = (e, a) => Math.floor(e / stride[a]) % n[a];
  // The cells of each layer, in build order
  const layers = Array.from({ length: n[ax] }, () => []);
  for (let e = 0; e < cells; e++) {
    const c = coord(e, ax);
    layers[sign > 0 ? c : n[ax] - 1 - c].push(e);
  }
  const near = (e) => {
    // a cell's neighbours in its own layer, along each other axis
    const list = [];
    for (const a of other) {
      const c = coord(e, a);
      if (c > 0) list.push(e - stride[a]);
      if (c < n[a] - 1) list.push(e + stride[a]);
    }
    return list;
  };
  layers.forEach((layer, L) => {
    const queue = [],
      dist = new Map();
    for (const e of layer) {
      if (!solid(e)) continue;
      let held = L === 0 || (keep && keep[e]);
      if (!held) {
        // the cell straight below, and that cell's neighbours along each other axis (not the corner cells: a cell
        // touching another only at a corner leans 54.7°, past 45°): the overhang filter's five cells in 3D, three in 2D
        const below = e - sign * stride[ax];
        held = ok[below] === 1 || near(below).some((q) => ok[q]);
      }
      if (held) {
        ok[e] = 1;
        dist.set(e, 0);
        queue.push(e);
      }
    }
    // Short bridges: solid cells within reach of a held one, along the layer
    for (let i = 0; i < queue.length; i++) {
      const e = queue[i],
        d = dist.get(e);
      if (d >= reach) continue;
      for (const f of near(e))
        if (!ok[f] && solid(f)) {
          ok[f] = 1;
          dist.set(f, d + 1);
          queue.push(f);
        }
    }
  });
  let emptied = 0;
  for (let e = 0; e < cells; e++)
    if (!ok[e] && density[e] >= iso) {
      out[e] = 0;
      emptied++;
    }
  return { density: out, emptied };
}

/**
 * A closed surface with fewer triangles: its edges collapsed, cheapest first, while every corner stays within
 * tolerance (mm) of the planes of the faces it came from (the quadric error of Garland and Heckbert 1997, each face's
 * plane counted once, so the sum of squares bounds the largest distance). A collapse is refused if it would open or
 * pinch the surface (the two ends must share exactly the two corners across their edge: the link condition of Dey et
 * al. 1999), fold a face over (its normal turning more than about 70°), or leave a sliver of no area. A corner on the
 * grid's faces (lo, hi) only moves within them. With overhang (the build direction and the printer's limit, degrees from
 * vertical), a collapse is refused if it adds to the area of faces hanging past the limit (faces on the bed aside), or
 * leaves a corner lower than all its neighbours off the bed (a tip, which slices as an island). Each collapse moves the
 * kept corner to whichever of its end, the other end or the middle costs least.
 * @param {{ vertices: number[][], faces: number[][] }} mesh closed, faces counter-clockwise from outside
 * @param {{ tolerance: number, overhang?: { up: string, angle: number }, lo?: number[], hi?: number[] }} o
 * @returns {{ vertices: number[][], faces: number[][] }}
 */
export function reduce({ vertices, faces }, { tolerance, overhang, lo, hi }) {
  if (!(tolerance > 0)) throw new Error(`reduce: the tolerance is a distance in mm, more than 0 (got ${tolerance})`);
  const V = vertices.map((p) => p.slice()),
    F = faces.map((f) => f.slice()),
    alive = new Uint8Array(F.length).fill(1),
    n = V.length;
  const vf = Array.from({ length: n }, () => new Set());
  F.forEach((f, i) => {
    for (const v of f) vf[v].add(i);
  });
  // Each corner on the grid's faces, as a mask of the six it is on: it may only move within them
  const near = 1e-6,
    pinned = Int32Array.from(V, (p) =>
      lo && hi ? p.reduce((m, x, q) => m | (x < lo[q] + near ? 1 << q : 0) | (x > hi[q] - near ? 8 << q : 0), 0) : 0,
    );
  const ax = overhang ? 'xyz'.indexOf(overhang.up[1]) : -1,
    sign = overhang?.up[0] === '-' ? -1 : 1,
    steep = overhang ? Math.sin((overhang.angle * Math.PI) / 180) + 1e-3 : 0;
  const bed = overhang && lo && hi ? (sign > 0 ? lo[ax] : hi[ax]) : null,
    height = (p) => sign * p[ax];
  const onBed = (p) => bed !== null && Math.abs(p[ax] - bed) < near;
  const normal = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  };
  // How much of a face hangs past the limit: its area, if it faces down more steeply than the limit and isn't on the bed
  const hanging = (a, b, c) => {
    if (!overhang) return 0;
    const m = normal(a, b, c),
      len = Math.hypot(...m);
    if (!len || (-sign * m[ax]) / len <= steep || (onBed(a) && onBed(b) && onBed(c))) return 0;
    return len / 2;
  };
  // Each corner's quadric: the sum over its faces' planes of (n·p + d)², as the ten numbers of a symmetric 4 × 4
  const Q = Array.from({ length: n }, () => new Float64Array(10));
  F.forEach((f) => {
    const [a, b, c] = f.map((i) => V[i]),
      m = normal(a, b, c),
      len = Math.hypot(...m);
    if (!len) return;
    const [x, y, z] = m.map((t) => t / len),
      d = -(x * a[0] + y * a[1] + z * a[2]),
      k = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of f) for (let i = 0; i < 10; i++) Q[v][i] += k[i];
  });
  const cost = (q, [x, y, z]) =>
    q[0] * x * x +
    2 * q[1] * x * y +
    2 * q[2] * x * z +
    2 * q[3] * x +
    q[4] * y * y +
    2 * q[5] * y * z +
    2 * q[6] * y +
    q[7] * z * z +
    2 * q[8] * z +
    q[9];
  const limit = tolerance * tolerance,
    version = new Int32Array(n),
    dead = new Uint8Array(n);
  const neighbours = (v) => {
    const s = new Set();
    for (const f of vf[v]) for (const w of F[f]) if (w !== v) s.add(w);
    return s;
  };
  // Where an edge's corners would meet, and what it costs: at the end on more of the grid's faces (which stays on all
  // of them), anywhere of the three if both are on the same ones, and nowhere if each is on one the other isn't
  const plan = (a, b) => {
    const pa = pinned[a],
      pb = pinned[b],
      both = pa & pb;
    if (both !== pa && both !== pb) return null;
    const q = Q[a].map((t, i) => t + Q[b][i]),
      mid = V[a].map((t, i) => (t + V[b][i]) / 2);
    const options = pa === pb ? [V[a], V[b], mid] : both === pb ? [V[a]] : [V[b]];
    let best = null;
    for (const p of options) {
      const c = Math.max(0, cost(q, p));
      if (!best || c < best.cost) best = { cost: c, p: p.slice() };
    }
    return best;
  };
  // A binary heap of edges by cost; an entry is stale once either corner has changed since it was made
  const heap = [],
    push = (e) => {
      heap.push(e);
      let i = heap.length - 1;
      while (i) {
        const up = (i - 1) >> 1;
        if (heap[up].cost <= e.cost) break;
        heap[i] = heap[up];
        i = up;
      }
      heap[i] = e;
    };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        const at = (k) => (k === i ? last : heap[k]);
        if (l < heap.length && heap[l].cost < at(m).cost) m = l;
        if (r < heap.length && heap[r].cost < at(m).cost) m = r;
        if (m === i) break;
        heap[i] = heap[m];
        i = m;
      }
      heap[i] = last;
    }
    return top;
  };
  const offer = (a, b) => {
    const p = plan(a, b);
    if (p && p.cost <= limit) push({ cost: p.cost, p: p.p, a, b, va: version[a], vb: version[b] });
  };
  for (let v = 0; v < n; v++) for (const w of neighbours(v)) if (v < w) offer(v, w);
  while (heap.length) {
    const e = pop(),
      { a, b, p } = e;
    if (dead[a] || dead[b] || version[a] !== e.va || version[b] !== e.vb) continue;
    const shared = [...vf[a]].filter((f) => vf[b].has(f));
    if (shared.length !== 2) continue;
    const across = new Set(shared.map((f) => F[f].find((v) => v !== a && v !== b))),
      na = neighbours(a),
      nb = neighbours(b);
    if ([...na].filter((v) => nb.has(v)).length !== 2 || [...across].some((v) => !na.has(v) || !nb.has(v))) continue; // the link condition
    // The faces that stay, each with its corners after: none folded over or left without area
    const kept = [...new Set([...vf[a], ...vf[b]])].filter((f) => !shared.includes(f)),
      at = (v) => (v === a || v === b ? p : V[v]);
    let ok = true,
      before = 0,
      after = 0;
    for (const f of kept) {
      const [x, y, z] = F[f],
        was = normal(V[x], V[y], V[z]),
        now = normal(at(x), at(y), at(z)),
        lw = Math.hypot(...was),
        ln = Math.hypot(...now);
      if (ln < 1e-12 || (lw > 0 && (was[0] * now[0] + was[1] * now[1] + was[2] * now[2]) / (lw * ln) < 0.35)) {
        ok = false;
        break;
      }
      before += hanging(V[x], V[y], V[z]);
      after += hanging(at(x), at(y), at(z));
    }
    for (const f of shared) before += hanging(...F[f].map((v) => V[v]));
    if (!ok || after > before + 1e-9) continue;
    // No new tip: the meeting corner, and each corner round it, has a neighbour no higher (or is on the bed)
    if (overhang) {
      const ring = new Set([...na, ...nb]);
      ring.delete(a);
      ring.delete(b);
      const tip = (v, pos, round) =>
        !onBed(pos) && [...round].every((w) => height(w === a || w === b ? p : V[w]) > height(pos) + near);
      if (tip(a, p, ring)) continue;
      let made = false;
      for (const w of ring) {
        const round = new Set([...neighbours(w)].map((u) => (u === b ? a : u)));
        round.delete(w);
        const was = !onBed(V[w]) && [...neighbours(w)].every((u) => height(V[u]) > height(V[w]) + near);
        if (!was && tip(w, V[w], round)) {
          made = true;
          break;
        }
      }
      if (made) continue;
    }
    // Collapse: b into a, a moved to p
    for (const f of shared) {
      alive[f] = 0;
      for (const v of F[f]) vf[v].delete(f);
    }
    for (const f of vf[b]) {
      F[f] = F[f].map((v) => (v === b ? a : v));
      vf[a].add(f);
    }
    vf[b].clear();
    dead[b] = 1;
    V[a] = p;
    pinned[a] |= pinned[b];
    for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i];
    version[a]++;
    for (const w of neighbours(a)) {
      version[w]++;
    }
    for (const w of neighbours(a)) {
      offer(a, w);
      for (const u of neighbours(w)) if (u !== a) offer(w, u);
    }
  }
  const index = new Map(),
    out = [];
  const keep = F.filter((_, i) => alive[i]).map((f) =>
    f.map((v) => {
      if (!index.has(v)) {
        index.set(v, out.length);
        out.push(V[v]);
      }
      return index.get(v);
    }),
  );
  return { vertices: out, faces: keep };
}
