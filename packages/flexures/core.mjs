// Compliant mechanisms for printed parts: flexures that move by bending. Each is a JSCAD shape and a model: its
// stiffness, the strain its material sees at a travel (so a rule can say whether it lasts), and the travel a strain
// allows. The models are beam theory and the pseudo-rigid-body model (Howell, Compliant Mechanisms, 2001; Smith,
// Flexures, 2000; Paros and Weisbord 1965 for the notch hinge), good while deflections are a few times the thickness.
//
// Every flexure is drawn flat: its length along x, it bends along y, and its width is its height off the bed (z). A
// flexure printed this way bends within its layers, where the filament's own strength is; one bending across the
// layers pulls them apart. Units: mm, N, MPa.
//
// This is the package's core: the flexures themselves, which compose.mjs, physics.mjs and lamina.mjs build on. They
// import it, and flexures.mjs gathers them all, so no module imports one that imports it back (a loop that a loader
// without cycle support, such as the JSCAD web app's, goes round until the stack runs out: issue #278).
import jscad from '@jscad/modeling';
import { material as asMaterial, refuse, said } from '@rulecad/fea';
import { solve as solveDense } from '@rulecad/fea/geom';
import { reason } from './reason.mjs';
import { union, subtract } from './booleans.mjs';

const { cuboid, cylinder } = jscad.primitives;
const { translate } = jscad.transforms;

/** @typedef {{ length: number, thickness: number, width: number }} Leaf a beam: along x, bending along y, width up z */
/** @typedef {{ E: number, strainLimit?: number }} Material Young's modulus (MPa), and the strain it may see (say 0.02 for 2%) */
// What every flexure's model answers: how stiff it is, the strain at a travel, and the travel a strain allows. A
// flexure that turns (a hinge) counts its travel in radians, and gives the same answer as angle() too.
/** @typedef {{ stiffness: number, strain: (travel: number) => number, travel: (strain: number) => number, stress: (travel: number) => number }} Model */

const block = (x, y, z, size) => cuboid({ center: [x, y, z], size });

// Sizes are sizes: a model or a sizer given a length, thickness or width of 0, below 0 or not a number says so by name,
// where it would give an infinite or negative stiffness, or a length of infinity
const SIZES = [
  'length',
  'thickness',
  'width',
  'radius',
  'neck',
  'along',
  'across',
  'flex',
  'slot',
  'link',
  'span',
  'leaf',
  'pitch',
  'crank',
  'stop',
  'apart',
  'bar',
  'rise',
  'travel',
  'force',
  'stroke',
  'energy',
];
// What need() calls a count rather than a size, in its message: how many, not how many mm
const COUNTS = new Set(['turns', 'teeth', 'series', 'parallel', 'rows', 'columns', 'sides']);

// A value as a message shows it (@rulecad/fea's said: NaN as "NaN, not a number", "nothing" for a value left out),
// offered here as it always was
export { said };

/**
 * Checks a model's sizes by name, and its material where one is given (materialOf, its limit optional), and gives the
 * material as the models read it: { E } from a rule set's { modulus } as well (@rulecad/fea's material()).
 *
 * Every size it knows (length, thickness, width and the rest) is checked where it is given: above 0 and a number. The
 * sizes the model cannot do without are listed in `required`: one left out (or misspelt) is refused as "<size> is
 * needed", where it would give NaN, and NaN compares false with every limit, so a check would pass it. A model that
 * reads a material passes it (even when it was left out): need() refuses a missing one by name.
 * @param {string} what the model's name, for the message
 * @param {object} p the sizes: an object, refused by name where it is not one
 * @param {object | string[]} [m] the material; or, for a check of sizes alone, the required list in its place
 * @param {string[]} [required] the sizes the model cannot do without, each checked as a size above 0
 * @returns {any} the material, read as materialOf gives it (undefined for a check of sizes alone)
 */
export function need(what, p, m, required = []) {
  const sizesOnly = arguments.length < 3 || Array.isArray(m);
  if (Array.isArray(m)) [required, m] = [m, undefined];
  if (!p || typeof p !== 'object' || Array.isArray(p))
    refuse(
      'flexure.input',
      `${what}: give its sizes as an object${required.length ? `, { ${required.join(', ')} } in mm` : ''} (got ${said(p)})`,
      { field: 'sizes', got: p },
    );
  const ok = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0,
    kind = (k) => (COUNTS.has(k) ? 'a number above 0' : 'a size above 0');
  const code = (k) => (COUNTS.has(k) ? 'flexure.count' : 'flexure.size');
  for (const k of required)
    if (p[k] === undefined || p[k] === null)
      refuse(
        code(k),
        `${what}: ${k} is needed, ${COUNTS.has(k) ? 'a number above 0' : 'a size in mm above 0'} (got ${said(p[k])})`,
        { field: k, got: p[k] },
      );
  for (const k of new Set([...SIZES, ...required])) {
    if (!(k in p) || p[k] === undefined) continue;
    const v = p[k];
    if (Array.isArray(v) ? !v.every(ok) : !ok(v))
      refuse(code(k), `${what}: ${k} is ${kind(k)} (got ${said(v)})`, { field: k, got: v });
  }
  // the material's units checked here too (a limit as a percent, a modulus in GPa), the limit itself where it is judged;
  // one left out is refused by name (materialOf: "give the material")
  return sizesOnly ? undefined : materialOf(what, m, { optional: true });
}

// The most friction printed plastic shows on itself (0.2 to 0.6). A model that works a force out from a friction
// (the snap hook's push in and pull out, the ratchet's click, the slip clutch's torques) warns when it is given more
export const FRICTION_MOST = 0.6;
/**
 * The words of that warning, the same in every model that gives it: the friction given, the most a print has, and
 * what to do. @internal: shared by this module's models and the slip clutch's (elements.mjs).
 * @param {number} mu the friction given
 * @param {string} worked what was worked out at it, as a clause ('the slip torques are worked out at it, so they may
 *   read high')
 * @returns {string}
 */
export function frictionWarning(mu, worked) {
  return `friction μ ${mu} is past the ${FRICTION_MOST} printed plastic reaches on itself (0.2 to 0.6): ${worked}. Measure it on the print, or give ${FRICTION_MOST} at most`;
}
// The friction a snap hook or a ratchet is given: 0.3 where none is, and refused by name where it is not a number of 0
// or more, as NaN is not past FRICTION_MOST either, and would give forces of NaN without a word
function frictionOf(what, m) {
  const mu = m.friction ?? 0.3;
  if (!(typeof mu === 'number' && Number.isFinite(mu) && mu >= 0))
    refuse('flexure.material', `${what}: friction is μ, a number of 0 or more (got ${said(mu)})`, {
      field: 'material.friction',
      got: mu,
    });
  return mu;
}
// That warning as a model's findings: one finding past FRICTION_MOST, none at or under it
const frictionFindings = (mu, worked) =>
  mu > FRICTION_MOST
    ? [
        {
          level: 'warn',
          code: 'flexure.friction',
          text: frictionWarning(mu, worked),
          values: { friction: mu, most: FRICTION_MOST },
        },
      ]
    : [];

// The most a strain limit may be, as a fraction. flexureMaterial holds a rule set's flex_strain to the same, so a rule
// set it takes is never refused here
export const STRAIN_CAP = 0.5;
// The stiffest and softest modulus a printed or machined flexure is made of, in MPa: steel is 210,000 and TPU 9.2.
// A modulus given in GPa is told by the strain limit with it. A plastic's in GPa is under 20 (PLA's 2680 MPa is 2.68)
// with a limit of a few percent, where a material that soft in MPa is a rubber, whose limit is far higher; a metal's in
// GPa is under 250 (steel's 210) with a limit under 1%, where a material that soft in MPa (a polythene, say, at 200)
// bends several percent
const E_LEAST = 1,
  E_MOST = 300000,
  GPA = [
    { under: 20, strain: 0.05, as: "a plastic's" },
    { under: 250, strain: 0.01, as: "a metal's" },
  ];

/**
 * Checks a flexure's material once, for every model that judges a strain against its limit: refuses one with no strain
 * limit, a limit given as a percent (2 for 2%) and a modulus given in GPa or Pa, each by name and with what to do.
 * flexureMaterial(rules) makes a material that always passes. A rule set's spelling, { modulus, poisson }, or the
 * rule set itself, is read as { E, nu } (@rulecad/fea's material()), so a material from @rulecad/rules goes into any
 * model as it is (a model that judges strain still asks its strainLimit: flexureMaterial(rules) gives one).
 * @param {string} what the model's name, for the message
 * @param {{ E?: number, strainLimit?: number }} m the material: E in MPa, strainLimit a fraction (0.02 for 2%)
 * @param {{ optional?: boolean, code?: string, modulus?: boolean }} [o] optional: a material with no strainLimit passes
 *   (the model gives no strain verdict then); code: the refusal's code (default 'flexure.material'); modulus: false
 *   for a check that reads only the limit, so a material with no E passes (one given is still checked)
 * @returns {any} the material as the models read it: its values, with E and nu set from modulus and poisson
 */
export function materialOf(what, m, { optional = false, code = 'flexure.material', modulus = true } = {}) {
  // (field: the material, or the one of its values refused; got: that value as it was given)
  const no = (text, field = 'material', got = m) => refuse(code, `${what}: ${text}`, { field, got });
  if (!m || typeof m !== 'object') no('give the material, flexureMaterial(rules) makes one');
  try {
    m = asMaterial(m);
  } catch (e) {
    no(reason(e, 'material'), `material.${e.field ?? 'E'}`, e.got);
  }
  const { E, strainLimit: lim } = m;
  if (!(modulus === false && E === undefined) && !(typeof E === 'number' && E > 0))
    no(`the material needs a modulus E above 0 MPa (got ${said(E)})`, 'material.E', E);
  if (lim === undefined || lim === null) {
    if (!optional)
      no(
        "the material needs a strainLimit, the strain it may see as a fraction (flexureMaterial(rules) gives one; a rubber's is its rule set's flex_strain)",
        'material.strainLimit',
        lim,
      );
  } else if (!(typeof lim === 'number' && lim > 0))
    no(
      `the material's strainLimit is the strain it may see, a fraction above 0 (got ${said(lim)})`,
      'material.strainLimit',
      lim,
    );
  else if (lim >= STRAIN_CAP)
    no(
      `strainLimit is a fraction: 0.02 for 2% (got ${lim}, which is ${lim * 100}%). flexureMaterial(rules) gives the right one`,
      'material.strainLimit',
      lim,
    );
  if (E === undefined) return m;
  if (E < E_LEAST || E > E_MOST)
    no(
      `E is in MPa, between ${E_LEAST} and ${E_MOST.toLocaleString('en-GB')}: 2680 for PLA, 210,000 for steel (got ${E}). flexureMaterial(rules) gives the right one`,
      'material.E',
      E,
    );
  const gpa = lim > 0 && GPA.find((g) => E < g.under && lim < g.strain);
  if (gpa)
    no(
      `E is in MPa: 2680 for PLA, not 2.68 (got ${E} with a strain limit of ${+(lim * 100).toFixed(2)}%, which is ${gpa.as} modulus in GPa: a material that soft in MPa bends further). flexureMaterial(rules) gives the right one`,
      'material.E',
      E,
    );
  return m;
}

/**
 * Checks the printer a print check reads, once, for every check in the kit that judges a wall in printed lines: its
 * line width and layer height are numbers above 0 mm, and its thinnest wall (wall_min) and any other figure the check
 * reads are too, where given. A figure still written as a rule (the X1C's wall_min is 'line * 2' in its rule set) or
 * left out is refused by name, so an unprintable wall is never passed as a warning on a sum that came out NaN: hand in
 * the printer's values worked out (cad does this; outside cad, resolve the rule set first).
 * @param {string} what the check's name, for the message
 * @param {{ line: number, layer: number, wall_min?: number }} printer the printer's values, in mm
 * @param {{ code?: string, also?: string[] }} [o] code: the refusal's code (default 'flexure.printer'); also: other
 *   figures the check reads, each a number of 0 or more where given (gap in mm, say, or overhang in degrees)
 * @returns {{ line: number, layer: number, wall: number }} line and layer as given; wall: the thinnest wall that
 *   prints, mm (wall_min, or two lines where it is not given)
 */
export function printerOf(what, printer, { code = 'flexure.printer', also = [] } = {}) {
  const no = (text, field = 'printer', got = printer) => refuse(code, `${what}: ${text}`, { field, got });
  if (!printer || typeof printer !== 'object' || Array.isArray(printer))
    no(`give the printer's values, { line: 0.42, layer: 0.2, wall_min: 0.84 } in mm (got ${said(printer)})`);
  const number = (k, v) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const hint =
      typeof v === 'string'
        ? ': resolve the rule set first, so each rule is its value worked out'
        : v != null && typeof v === 'object'
          ? ": hand in the rule's value, not the rule"
          : '';
    return no(`${k} is a number in ${k === 'overhang' ? 'degrees' : 'mm'} (got ${said(v)})${hint}`, `printer.${k}`, v);
  };
  for (const k of ['line', 'layer'])
    if (!(number(k, printer[k]) > 0))
      no(
        `${k} is the printer's ${k === 'line' ? 'line width' : 'layer height'}, above 0 mm (got ${printer[k]})`,
        `printer.${k}`,
        printer[k],
      );
  if (printer.wall_min != null && !(number('wall_min', printer.wall_min) > 0))
    no(
      `wall_min is the thinnest wall that prints, above 0 mm (got ${printer.wall_min})`,
      'printer.wall_min',
      printer.wall_min,
    );
  for (const k of also)
    if (printer[k] != null && !(number(k, printer[k]) >= 0))
      no(`${k} is 0 or more (got ${printer[k]})`, `printer.${k}`, printer[k]);
  return { line: printer.line, layer: printer.layer, wall: printer.wall_min ?? 2 * printer.line };
}

/**
 * How a strain is judged against its limit, the same in every model: a pass with the strain at half the limit or less
 * (a margin of 2 or more: a print is often weaker than its data sheet, and a flexure bends many times), a warning from
 * there to the limit, and a fail over it. The margin is the limit over the strain.
 * @param {number} strain @param {number} limit
 * @returns {{ level: import('./finding-type.mjs').Level, margin: number, says: string }} says: a few words for the finding, with
 *   the limit as a percent ('within the limit of 1.0% (2.4 times)'; 'within the limit of 1.0% but only 1.5 times
 *   under it, where twice is asked'; 'over the limit of 1.0%')
 */
export function strainVerdict(strain, limit) {
  // a strain the sums could not give (NaN) is no pass
  if (!(typeof strain === 'number' && !Number.isNaN(strain)))
    return { level: 'fail', margin: 0, says: `not worked out (got ${strain}), so not shown within the limit` };
  const e = Math.abs(strain),
    margin = e > 0 ? limit / e : Infinity,
    pc = `${+(limit * 100).toFixed(2)}%`,
    times = Number.isFinite(margin) ? `${+margin.toFixed(2)} times` : 'nothing bends';
  if (margin >= 2 - 1e-9) return { level: 'pass', margin, says: `within the limit of ${pc} (${times})` };
  if (e <= limit)
    return {
      level: 'warn',
      margin,
      says: `within the limit of ${pc} but only ${times} under it, where twice is asked`,
    };
  return { level: 'fail', margin, says: `over the limit of ${pc}` };
}

/**
 * A leaf spring: a cantilever, fixed at x = 0, pushed along y at its tip. The commonest flexure, and the softest.
 * Stiffness E w t³ / 4L³ (3EI/L³); the strain at the root for a tip travel δ is 3tδ / 2L².
 * @param {Leaf} p
 * @returns {object} the shape, a JSCAD geom3
 */
export function leaf(p) {
  need('leaf', p, ['length', 'thickness', 'width']);
  profileSizes('leaf', p);
  if (shaped(p)) return beam(p, 'leaf');
  const { length, thickness, width } = p;
  return block(length / 2, 0, width / 2, [length, thickness, width]);
}
/** @param {Leaf} p @param {Material} m @returns {Model} */
export function leafModel(p, m) {
  m = need('leafModel', p, m, ['length', 'thickness', 'width']);
  profileSizes('leafModel', p);
  if (shaped(p)) return shapedBeamModel(p, m, 'leaf');
  const { length: L, thickness: t, width: w } = p,
    { E } = m;
  const stiffness = (E * w * t ** 3) / (4 * L ** 3),
    strain = (d) => (3 * t * d) / (2 * L * L);
  return { stiffness, strain, travel: (e) => (2 * L * L * e) / (3 * t), stress: (d) => E * strain(d) };
}

/**
 * A fixed-guided beam: fixed at one end, the other end moved along y without turning (held by a shuttle that keeps
 * it parallel). Four times as stiff as a leaf: E w t³ / L³ (12EI/L³); strain at either end 3tδ / L².
 * @param {Leaf} p
 */
export function fixedGuided(p) {
  need('fixedGuided', p, ['length', 'thickness', 'width']);
  profileSizes('fixedGuided', p);
  if (shaped(p)) return beam(p, 'guided');
  const { length, thickness, width } = p;
  return block(length / 2, 0, width / 2, [length, thickness, width]);
}
/**
 * The sums for fixedGuided(), a fixed-guided leaf: its stiffness along y (N/mm), and the strain, travel and stress
 * that go with each other.
 * @param {Leaf} p @param {Material} m @returns {Model}
 */
export function fixedGuidedModel(p, m) {
  m = need('fixedGuidedModel', p, m, ['length', 'thickness', 'width']);
  profileSizes('fixedGuidedModel', p);
  if (shaped(p)) return shapedBeamModel(p, m, 'guided');
  const { length: L, thickness: t, width: w } = p,
    { E } = m;
  const stiffness = (E * w * t ** 3) / L ** 3,
    strain = (d) => (3 * t * d) / (L * L);
  return { stiffness, strain, travel: (e) => (L * L * e) / (3 * t), stress: (d) => E * strain(d) };
}

// ---------- shaped beams ----------
// A beam needn't be a bar. Its thickness can follow the bending moment, so the strain is the same all along it (a
// uniform-strength beam: thick where it bends most, thin where it bends least), and it can meet its block in a round,
// not a square corner. A square inside corner concentrates the strain two or three times over (and on a printed part
// that's where it yields and stays bent); a round of a radius about the beam's thickness brings that down to a
// little over one. A uniform-strength beam stores up to three times the energy a bar of the same peak strain does.
//   taper: 0 (a bar) to 1 (the uniform-strength profile), the thickness the moment asks for, never under `least`
//   fillet: the radius of the round where the beam meets its block, at each end that's held (both, for a guided
//   beam; the root, and the tip if `tip` is set, for a leaf)
// `thickness` is the most it is, at the root. The models integrate the beam's own profile, rounds included; the
// rounds' concentration is what a finite-element check (lamina's) measures.

/** @typedef {Leaf & { taper?: number, fillet?: number, least?: number, tip?: boolean, into?: number }} ShapedLeaf into: how far the shape runs on into the blocks at its held ends, so they join */
const shaped = (p) => !!(p.taper || p.fillet);
// A shaped beam's taper, fillet and least, checked where they are given: NaN in any of them drew no shape and answered
// a stiffness of NaN, which passes every check
function profileSizes(what, p) {
  const given = (k) => p[k] !== undefined && p[k] !== null,
    num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (given('taper') && !(num(p.taper) && p.taper >= 0 && p.taper <= 1))
    refuse(
      'flexure.size',
      `${what}: taper is how far the beam follows its moment, from 0 (a bar) to 1 (got ${said(p.taper)})`,
      { field: 'taper', got: p.taper },
    );
  if (given('fillet') && !(num(p.fillet) && p.fillet >= 0))
    refuse(
      'flexure.size',
      `${what}: fillet is the round where the beam meets its block, 0 mm or more (got ${said(p.fillet)})`,
      { field: 'fillet', got: p.fillet },
    );
  if (given('least') && !(num(p.least) && p.least > 0))
    refuse(
      'flexure.size',
      `${what}: least is the thinnest the beam may be, a size in mm above 0 (got ${said(p.least)})`,
      { field: 'least', got: p.least },
    );
}
/**
 * A shaped beam's half-thickness along it, rounds included.
 * @param {ShapedLeaf} p @param {'leaf' | 'guided'} ends
 * @returns {(s: number) => number} at s mm from the root
 */
export function beamProfile(p, ends = 'leaf') {
  need('beamProfile', p, ['length', 'thickness']);
  const { length: L, thickness: t, taper = 0, fillet = 0, least, tip = false } = p;
  const lo = least ?? t / 2,
    r = fillet;
  const ideal = (s) => (ends === 'leaf' ? Math.sqrt(Math.max(0, 1 - s / L)) : Math.sqrt(Math.abs(1 - (2 * s) / L))); // moment's share, square-rooted
  const core = (s) => Math.max(lo, t * (1 - taper + taper * ideal(s))) / 2;
  const round = (s, from) => {
    const d = Math.abs(s - from);
    return d >= r ? 0 : core(from) + r - Math.sqrt(r * r - (r - d) ** 2);
  };
  return (s) => Math.max(core(s), r ? round(s, 0) : 0, r && (ends === 'guided' || tip) ? round(s, L) : 0);
}
function beam(p, ends) {
  return jscad.extrusions.extrudeLinear({ height: p.width }, straightBeamOutline(p, ends));
}
// Where a shaped beam's outline has its corners along it: every quarter mm or closer, and closer still in its rounds
function xsOf({ length: L, fillet: r = 0 }) {
  const n = Math.max(60, Math.ceil(L / 0.25));
  return [
    ...new Set([
      ...Array.from({ length: n + 1 }, (_, i) => (L * i) / n),
      ...Array.from({ length: 25 }, (_, i) => (r * i) / 24),
      ...Array.from({ length: 25 }, (_, i) => L - (r * i) / 24),
    ]),
  ]
    .filter((x) => x >= 0 && x <= L)
    .sort((a, b) => a - b);
}
// A shaped beam's outline in the plane (x along it, y across), as beam() extrudes it
function straightBeamOutline(p, ends) {
  const { length: L } = p,
    half = beamProfile(p, ends),
    into = p.into ?? 0,
    xs = xsOf(p);
  const tipHeld = ends === 'guided' || p.tip,
    core = p.thickness / 2; // the run-on into a block is the beam's own thickness, so where the beam is flush with the block's edge nothing pokes out
  const ends2 = [
    ...(into
      ? [
          [-into, core],
          [0, core],
        ]
      : []),
    ...xs.map((x) => [x, half(x)]),
    ...(into && tipHeld
      ? [
          [L, core],
          [L + into, core],
        ]
      : []),
  ];
  const lower = ends2.map(([x, y]) => [x, -y]),
    upper = ends2.slice().reverse(); // anticlockwise: along the underside, back along the top
  return jscad.primitives.polygon({ points: [...lower, ...upper] });
}
/**
 * A shaped beam's model, from its own profile: a leaf (a force at the tip) or a guided beam (the far end held from
 * turning), integrated along it.
 * @param {ShapedLeaf} p @param {Material} m @param {'leaf' | 'guided'} ends
 * @returns {Model & { least: number, energy: (travel: number) => number }}
 */
export function shapedBeamModel(p, mat, ends = 'leaf') {
  const { E } = need('shapedBeamModel', p, mat, ['length', 'thickness', 'width']);
  profileSizes('shapedBeamModel', p);
  return profiled(beamProfile(p, ends), p.length, p.width, E, ends);
}
/**
 * The old name of shapedBeamModel, kept for one release (#490): @rulecad/frames' beamModel is a frame's beam, cut
 * from a profile, and means another thing, so this one is shapedBeamModel.
 * @deprecated use shapedBeamModel
 */
export const beamModel = shapedBeamModel;
// A beam L long whose half-thickness is half(s) at s from its root, integrated in 600 slices (Euler-Bernoulli): a leaf
// (a force at the tip) or a guided beam (the tip held from turning). What shapedBeamModel and the pinned leaf share.
function profiled(half, L, w, E, ends) {
  const n = 600,
    ds = L / n;
  const s = Array.from({ length: n }, (_, i) => (i + 0.5) * ds),
    t = s.map((x) => 2 * half(x)),
    EI = t.map((x) => (E * w * x ** 3) / 12);
  const m0 = ends === 'guided' ? s.reduce((a, x, i) => a + (L - x) / EI[i], 0) / EI.reduce((a, x) => a + 1 / x, 0) : 0; // the moment that holds the end square, per unit force
  const M = s.map((x) => L - x - m0); // per unit force at the tip
  const flex = M.reduce((a, x, i) => a + (x * (L - s[i])) / EI[i], 0) * ds,
    stiffness = 1 / flex;
  const perForce = Math.max(...M.map((x, i) => (Math.abs(x) * t[i]) / 2 / EI[i])); // the most strain per unit force: M c / (E I)
  const strain = (d) => stiffness * d * perForce;
  return {
    stiffness,
    strain,
    travel: (e) => e / (stiffness * perForce),
    stress: (d) => E * strain(d),
    least: Math.min(...t),
    energy: (d) => (stiffness * d * d) / 2,
  };
}

// A pivot pair's leaves' directions and how far their tips are from the point (0 or more: the tips at the point itself)
function pairPoint(what, p) {
  if (!Array.isArray(p.angles) || !p.angles.length || !p.angles.every(Number.isFinite))
    refuse(
      'flexure.size',
      `${what}: angles is ${p.angles === undefined ? 'needed, ' : ''}each leaf's direction from the point, a list of degrees (got ${said(p.angles)})`,
      { field: 'angles', got: p.angles },
    );
  if (!(typeof p.near === 'number' && Number.isFinite(p.near) && p.near >= 0))
    refuse(
      'flexure.size',
      `${what}: near is ${p.near === undefined ? 'needed, ' : ''}how far the leaves' tips are from the point, 0 mm or more (got ${said(p.near)})`,
      { field: 'near', got: p.near },
    );
}
/**
 * A pivot pair: two leaves on lines that meet at a point, so what they hold turns about that point (a virtual pivot,
 * or remote centre) though nothing is there. Pushed towards or away from the point along either leaf, it's as stiff as
 * the leaves are long; turned, as soft as they are in bending. The point can lie in empty space beside the part, where
 * no hinge could go: a sear's pivot over its catch, so the load runs through the leaves and not across them.
 * Drawn with the point at the origin: each leaf on its own direction (`angles`, degrees, the way from the point
 * along the leaf), from `near` mm out (its tip, on the part that turns) to `near + length` (its root, on the frame).
 * @param {ShapedLeaf & { angles: number[], near: number }} p
 */
export function pivotPair(p) {
  need('pivotPair', p, ['length', 'thickness', 'width']);
  pairPoint('pivotPair', p);
  profileSizes('pivotPair', p);
  const { angles, near } = p;
  return union(
    ...angles.map((a) => {
      const r = (a * Math.PI) / 180,
        c = Math.cos(r),
        s = Math.sin(r),
        d = near + p.length; // the root, out along the line
      const leaf = p.taper
        ? beam({ ...p, fillet: 0, into: 0, tip: true }, 'guided')
        : block(p.length / 2, 0, p.width / 2, [p.length, p.thickness, p.width]); // plain ends: a lamina rounds them into whatever they meet
      return jscad.transforms.translate([c * d, s * d, 0], jscad.transforms.rotateZ(r + Math.PI, leaf)); // root out at d, running in towards the point
    }),
  );
}
/**
 * Each leaf's tip held to the part turning about the point: displaced near × θ across the leaf and turned θ, its root
 * fixed. Stiffness in N·mm a radian; strain at the tip, the worse end. Checked against the beam solver.
 * @param {ShapedLeaf & { angles: number[], near: number }} p @param {Material} m
 */
export function pivotPairModel(p, mat) {
  const { E } = need('pivotPairModel', p, mat, ['length', 'thickness', 'width']);
  pairPoint('pivotPairModel', p);
  profileSizes('pivotPairModel', p);
  const { length: L, thickness: t, width: w, near: d } = p,
    I = (w * t ** 3) / 12,
    n = p.angles.length;
  // Per leaf, its tip moved v = −dθ across it and turned φ = θ: energy ½ EI/L³ (12 v² − 12 L v φ + 4 L² φ²), moments
  // EI (6d + 4L) θ / L² at the tip and EI (6d + 2L) θ / L² at the root. The point beyond the tips bends each leaf into
  // an S: the nearer the tips come to it (d small) and the longer the leaves, the less strain a turn costs
  const stiffness = (n * E * I * (12 * d * d + 12 * L * d + 4 * L * L)) / L ** 3;
  const per = ((t / 2) * (6 * d + 4 * L)) / (L * L); // strain a radian, at the tip
  return {
    stiffness,
    strain: (th) => per * Math.abs(th),
    angle: (e) => e / per,
    travel: (e) => e / per,
    stress: (th) => E * per * Math.abs(th),
  };
}

/**
 * A parallel guide: two fixed-guided leaves a gap apart, joined by a shuttle, so the shuttle moves along y and stays
 * parallel: a linear bearing with no parts. Stiffness 2 E w t³ / L³. The shuttle also drops a little toward the base
 * as it moves (the leaves' ends swing on arcs): about 3δ² / 5L (Howell), given as drop.
 * @param {Leaf & { gap: number, shuttle?: number, base?: number }} p gap: between the leaves; shuttle, base: the
 *   blocks' thickness along x (default 2 × thickness, at least 3 mm)
 */
export function parallelGuide(p) {
  need('parallelGuide', p, ['length', 'thickness', 'width', 'gap']);
  profileSizes('parallelGuide', p);
  const { length, thickness, width, gap, shuttle, base } = p;
  const end = Math.max(3, 2 * thickness),
    s = shuttle ?? end,
    b = base ?? end,
    y = (gap + thickness) / 2;
  const across = gap + 2 * thickness + 2 * (p.fillet || 0); // the blocks reach past the beams' rounds, so each round meets a face
  const half = beamProfile(p, 'guided'),
    A = across / 2;
  if (shaped(p) && xsOf(p).every((x) => y - half(x) > 0)) {
    // Shaped leaves: the outline of blocks and leaves together, drawn round in the plane (the window between the leaves
    // a hole in it) and stood up, so the solid is one extrusion. A union of the solids loses slivers along a tapered
    // leaf's faces, leaving holes, and JSCAD's union of outlines rounds corners off
    const xs = xsOf(p),
      edge = (sign, off) => xs.map((x) => [x, sign * (y + off * half(x))]);
    const outer = [[-b, -A], ...edge(-1, 1), [length + s, -A], [length + s, A], ...edge(1, 1).reverse(), [-b, A]],
      window = [...edge(1, -1), ...edge(-1, -1).reverse()]; // clockwise: a hole
    const sides = [outer, window].flatMap((loop) => loop.map((q, i) => [q, loop[(i + 1) % loop.length]]));
    return jscad.extrusions.extrudeLinear({ height: width }, jscad.geometries.geom2.create(sides));
  }
  const one = (sign) =>
    shaped(p)
      ? translate([0, sign * y, 0], beam(p, 'guided'))
      : block(length / 2, sign * y, width / 2, [length, thickness, width]);
  return union(
    block(-b / 2, 0, width / 2, [b, across, width]),
    one(1),
    one(-1),
    block(length + s / 2, 0, width / 2, [s, across, width]),
  );
}
/** @param {Leaf} p @param {Material} m @returns {Model & { drop: (travel: number) => number }} */
export function parallelGuideModel(p, m) {
  m = need('parallelGuideModel', p, m, ['length', 'thickness', 'width']);
  const one = fixedGuidedModel(p, m);
  return { ...one, stiffness: 2 * one.stiffness, drop: (d) => (3 * d * d) / (5 * p.length) };
}

/**
 * A serpentine spring: n fixed-guided leaves end to end, zigzagging along y, so a long spring fits a short space.
 * Each leaf takes 1/n of the travel: stiffness E w t³ / n L³, strain 3t(δ/n) / L². The leaves run along x, stacked
 * along y a pitch apart, joined at alternate ends.
 * @param {Leaf & { turns: number, pitch?: number }} p turns: how many leaves (2 or more); pitch: leaf to leaf along y
 *   (default 3 × thickness)
 */
export function serpentine(p) {
  need('serpentine', p, ['length', 'thickness', 'width', 'turns']);
  const { length, thickness, width, turns, pitch } = p;
  const step = pitch ?? 3 * thickness,
    joint = Math.max(1.5 * thickness, 1),
    parts = [];
  for (let i = 0; i < turns; i++) parts.push(block(length / 2, i * step, width / 2, [length, thickness, width]));
  for (let i = 0; i + 1 < turns; i++)
    parts.push(
      block(i % 2 ? joint / 2 : length - joint / 2, (i + 0.5) * step, width / 2, [joint, step + thickness, width]),
    );
  return union(...parts);
}
/**
 * The sums for serpentine(), a spring of leaves joined end to end: its stiffness (N/mm), and the strain, travel and
 * stress that go with each other.
 * @param {Leaf & { turns: number }} p @param {Material} m @returns {Model}
 */
export function serpentineModel(p, mat) {
  const { E } = need('serpentineModel', p, mat, ['length', 'thickness', 'width', 'turns']);
  const { length: L, thickness: t, width: w, turns: n } = p;
  const stiffness = (E * w * t ** 3) / (n * L ** 3),
    strain = (d) => (3 * t * (d / n)) / (L * L);
  return { stiffness, strain, travel: (e) => (n * L * L * e) / (3 * t), stress: (d) => E * strain(d) };
}

/**
 * A wave spring: legs across, stacked a pitch apart, each joined to the next by a round U-bend (no square corners),
 * thicker at the bends where it bends most. Squashed along its stack (y) it shortens; squashed far enough its legs meet
 * and it stacks solid, which is its own hard stop. The spring printed blasters use along their barrels. Drawn with its
 * first leg from the origin along x, the stack up y.
 * @param {{ span: number, pitch: number, turns: number, thickness: number, width: number, bend?: number, smooth?: number }} p
 *   span: each leg's length; pitch: leg to leg; turns: how many legs; bend: the thickness at the bends (default 1.4 ×)
 */
export function waveSpringPath(p) {
  need('waveSpringPath', p, ['span', 'pitch', 'turns', 'thickness']);
  const { span, pitch, turns, thickness: t, bend, smooth = 12 } = p;
  const R = pitch / 2,
    tb = bend ?? 1.4 * t,
    path = [[0, 0]],
    thick = [],
    ramp = Math.min(span / 3, pitch * 1.5),
    cuts = 8;
  for (let i = 0; i < turns; i++) {
    const y = i * pitch,
      right = i % 2 === 0,
      x0 = right ? 0 : span,
      x1 = right ? span : 0;
    // The leg, its thickness grading smoothly from the bend's at its ends to its own in its middle (a step would be a notch)
    for (let k = 1; k <= cuts; k++) {
      const a = (k - 0.5) / cuts,
        along = a * span,
        fromEnd = Math.min(i ? along : Infinity, i < turns - 1 ? span - along : Infinity),
        w = Math.max(0, 1 - fromEnd / ramp);
      path.push([x0 + ((x1 - x0) * k) / cuts, y]);
      thick.push(t + (tb - t) * w * w * (3 - 2 * w));
    }
    if (i === turns - 1) break;
    for (let k = 1; k <= smooth; k++) {
      // the U-bend: half a circle round the leg's end
      const a = -Math.PI / 2 + (Math.PI * k) / smooth;
      path.push([right ? span + R * Math.cos(a) : -R * Math.cos(a), y + R + R * Math.sin(a)]);
      thick.push(tb);
    }
  }
  return { path, thickness: thick };
}
export function waveSpring(p) {
  need('waveSpring', p, ['span', 'pitch', 'turns', 'thickness', 'width']);
  const { path, thickness } = waveSpringPath(p),
    side = (k) => {
      // offset the path k = ±1 by half its thickness there
      return path.map((pt, i) => {
        const a = path[Math.max(0, i - 1)],
          b = path[Math.min(path.length - 1, i + 1)],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          l = Math.hypot(dx, dy) || 1;
        const h = (thickness[Math.min(i, thickness.length - 1)] + thickness[Math.max(0, i - 1)]) / 4;
        return [pt[0] - (k * dy * h) / l, pt[1] + (k * dx * h) / l];
      });
    };
  return jscad.extrusions.extrudeLinear(
    { height: p.width },
    jscad.primitives.polygon({ points: [...side(-1), ...side(1).reverse()] }),
  );
}
/** Each leg a beam guided at its bends, the legs in series: a first guess, the bends' own give left out (the beam solver has it). */
export function waveSpringModel(p, mat) {
  const { E } = need('waveSpringModel', p, mat, ['span', 'thickness', 'width', 'turns']);
  const { span: L, thickness: t, width: w, turns: n } = p;
  const stiffness = (E * w * t ** 3) / (n * L ** 3),
    strain = (d) => (3 * t * (d / n)) / (L * L);
  return { stiffness, strain, travel: (e) => (n * L * L * e) / (3 * t), stress: (d) => E * strain(d) };
}

/**
 * A notch hinge: a pivot that's a thin neck between two round notches. It turns about the neck, a little, with no
 * play. Rotational stiffness 2 E w t^(5/2) / 9π√R (Paros and Weisbord 1965, for a neck much thinner than the notch
 * radius); the nominal bending stress at an angle θ is 4 E θ √(t/R) / 3π, and the notch concentrates it by a factor
 * of about 1.2 on a well-rounded notch (Smith 2000).
 * @param {{ radius: number, neck: number, width: number, arms?: number }} p radius: of each notch; neck: the thinnest
 *   part, along y; width: up z; arms: the blocks either side, along x (default 4 × radius)
 */
export function notchHinge(p) {
  need('notchHinge', p, ['radius', 'neck', 'width']);
  const { radius: R, neck: t, width, arms } = p;
  const a = arms ?? 4 * R,
    total = 2 * a + 2 * R,
    h = t + 2 * R;
  const bar = block(total / 2, 0, width / 2, [total, h, width]);
  const notch = (y) => translate([a + R, y, width / 2], cylinder({ radius: R, height: width + 2, segments: 48 }));
  return subtract(bar, notch(t / 2 + R), notch(-t / 2 - R));
}
/**
 * @param {{ radius: number, neck: number, width: number }} p @param {Material & { concentration?: number }} m
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 *   stiffness in N·mm a radian; angles in radians
 */
export function notchHingeModel(p, mat) {
  const { E, concentration = 1.2 } = need('notchHingeModel', p, mat, ['radius', 'neck', 'width']);
  const { radius: R, neck: t, width: w } = p;
  // the formula is for a neck thinner than the notches are round; a neck as thick as both notches together is no hinge
  if (!(t < 2 * R))
    refuse(
      'flexure.geometry',
      `notchHingeModel: neck (${t} mm) must be under twice the notches' radius (${2 * R} mm): a thicker neck is a bar, not a hinge; give a bigger radius or a thinner neck`,
      { field: 'neck', got: t },
    );
  const stiffness = (2 * E * w * t ** 2.5) / (9 * Math.PI * Math.sqrt(R)),
    strain = (th) => (concentration * 4 * th * Math.sqrt(t / R)) / (3 * Math.PI);
  const angle = (e) => (3 * Math.PI * e) / (concentration * 4 * Math.sqrt(t / R));
  return { stiffness, strain, angle, travel: angle, stress: (th) => E * strain(th) };
}

/**
 * A bistable beam: a shallow cosine arch clamped at both ends, which snaps to its mirror image when pushed at the
 * middle, and stays there: a switch, a latch, a sear. Two such beams side by side (as drawn: Qiu, Lang and Slocum
 * 2004), joined at the middle, so the middle can't twist on the way over, which is what makes it bistable at all.
 * It is bistable when the rise is more than 2.31 times the thickness (Qiu et al.); the second stable shape is the
 * first's mirror, about twice the rise away.
 * @param {{ length: number, rise: number, thickness: number, width: number, gap?: number, ends?: number }} p rise: the
 *   arch's height at the middle (h); gap: between the two beams (default 4 × thickness); ends: the clamped blocks
 *   either end along x (default 3 × thickness)
 */
export function bistable(p) {
  need('bistable', p, ['length', 'rise', 'thickness', 'width']);
  const { length: L, rise: h, thickness: t, width, gap, ends } = p;
  const g = gap ?? 4 * t,
    e = ends ?? Math.max(3, 3 * t),
    n = 24,
    parts = [];
  // Each beam as short straight pieces along the cosine, each hull-free: a block turned to the local slope
  const y = (x) => (h / 2) * (1 - Math.cos((2 * Math.PI * x) / L));
  for (const off of [-g / 2 - t / 2, g / 2 + t / 2]) {
    for (let i = 0; i < n; i++) {
      const x0 = (i * L) / n,
        x1 = ((i + 1) * L) / n,
        ym = (y(x0) + y(x1)) / 2,
        angle = Math.atan2(y(x1) - y(x0), x1 - x0),
        len = Math.hypot(x1 - x0, y(x1) - y(x0)) + t * 0.6;
      parts.push(
        translate(
          [(x0 + x1) / 2, ym + off, width / 2],
          jscad.transforms.rotateZ(angle, cuboid({ size: [len, t, width] })),
        ),
      );
    }
  }
  const bar = g + 2 * t + 2 * h;
  parts.push(block(-e / 2, 0, width / 2, [e, bar, width]), block(L + e / 2, 0, width / 2, [e, bar, width]));
  parts.push(block(L / 2, h, width / 2, [Math.max(2 * t, 2), g + 2 * t, width])); // the middle, joined: a shuttle to push
  return union(...parts);
}
/**
 * The sums for bistable(), a shallow arch clamped at both ends that snaps between two stable shapes: whether it
 * does, the push to start it over, the travel to the other shape and the strain on the way.
 * @param {{ length: number, rise: number, thickness: number, width: number }} p @param {Material} m
 * @returns {{ bistable: boolean, Q: number, stiffness: number, travel: number, strain: number, stress: number }}
 *   Q: rise over thickness (bistable past 2.31); stiffness: at the start of a push, both beams, as straight
 *   clamped beams (384EI/L³); travel: to the other stable shape (about 2 × rise); strain: the most the material sees
 *   on the way over, from the curvature reversing: 2π² h t / L²
 */
export function bistableModel(p, mat) {
  const { E } = need('bistableModel', p, mat, ['length', 'rise', 'thickness', 'width']);
  const { length: L, rise: h, thickness: t, width: w } = p;
  const I = (w * t ** 3) / 12,
    Q = h / t,
    strain = (2 * Math.PI * Math.PI * h * t) / (L * L);
  return { bistable: Q > 2.31, Q, stiffness: (384 * E * I) / L ** 3, travel: 2 * h, strain, stress: E * strain };
}

/**
 * A living hinge: a thin strip between two blocks that folds like a hinge. Printed flat, the strip's thickness lies
 * in the layer plane, so folding bends the filament rather than the layer bonds. Its strain at an angle is t θ / 2l
 * (a strip of length l bent through θ has curvature θ / l), so a longer strip folds further: 1 mm of 0.84 mm strip
 * reaches 2% strain at 2.7°, 3 mm at 8°. PLA won't fold far or often; TPU and polypropylene will.
 * @param {{ flex: number, thickness: number, width: number, arms?: number }} p flex: the strip's length along x (l);
 *   thickness: across the fold (t); width: up z; arms: the blocks either side along x (default 10)
 */
export function livingHinge(p) {
  need('livingHinge', p, ['flex', 'thickness', 'width']);
  const { flex: l, thickness: t, width, arms } = p;
  const a = arms ?? 10,
    h = Math.max(4 * t, 3);
  return union(
    block(-a / 2, 0, width / 2, [a, h, width]),
    block(l / 2, 0, width / 2, [l, t, width]),
    block(l + a / 2, 0, width / 2, [a, h, width]),
  );
}
/**
 * The sums for livingHinge(), a thin strip that bends as a hinge: its stiffness (N·mm a radian), and the strain,
 * angle and stress that go with each other.
 * @param {{ flex: number, thickness: number, width: number }} p @param {Material} m
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 *   stiffness in N·mm a radian (EI / l); angles in radians
 */
export function livingHingeModel(p, mat) {
  const { E } = need('livingHingeModel', p, mat, ['flex', 'thickness', 'width']);
  const { flex: l, thickness: t, width: w } = p;
  const I = (w * t ** 3) / 12,
    strain = (th) => (t * th) / (2 * l);
  const angle = (e) => (2 * l * e) / t;
  return { stiffness: (E * I) / l, strain, angle, travel: angle, stress: (th) => E * strain(th) };
}

// How far the elastica follows a leaf: its tip bent at most 0.85 of its length, and a load PL²/EI of at most 30 (where
// the tip has turned nearly square to the push and is 0.89 of the length over). Past that the shooting goes wrong: at
// PL²/EI 32 it answered a travel below 0, and a travel of 0.9 of the length ran for 15 s to a force of 1e306 N
const ELASTICA_REACH = 0.85,
  ELASTICA_LOAD = 30;
/**
 * A leaf spring bent for real: the elastica, Euler and Bernoulli's beam with its exact curvature, for a cantilever
 * pushed at the tip by a force that keeps its direction (Bisshopp and Drucker 1945). Beam theory holds while the
 * travel is a few times the thickness; past that the leaf curls, shortens along x, and stiffens. This integrates the
 * beam along its length (Runge-Kutta, shooting on the root's curvature) and gives the tip's travel and the strain at
 * the root, which is where it breaks.
 * @param {Leaf} p @param {Material} m
 * @param {{ force?: number, travel?: number }} load one of: the tip force (N), or the travel to reach (mm)
 * @returns {{ force: number, travel: number, shortening: number, angle: number, strain: number, stiffness: number, centreline: number[][] }}
 *   shortening: how much nearer the tip is along x; angle: the tip's turn, radians; stiffness: force over travel (secant);
 *   centreline: the bent leaf's middle line, [x, y] along it
 */
export function elastica(p, mat, load) {
  // what bends it: a force at the tip, or the travel the tip is pushed to
  if (!load || typeof load !== 'object' || (load.force == null && load.travel == null))
    refuse(
      'flexure.load',
      `elastica: give what bends the leaf, { force } in N at its tip or { travel } in mm (got ${said(load)})`,
      { field: 'load', got: load },
    );
  const { force, travel } = load;
  const { E } = need('elastica', p, mat, ['length', 'thickness', 'width']),
    { length: L, thickness: t, width: w } = p,
    I = (w * t ** 3) / 12,
    n = 200,
    h = L / n;
  // The beam under a tip force P: θ' = κ, κ' = −(P / EI) cos θ (the moment falls as the tip's lever shortens),
  // θ(0) = 0 and κ(L) = 0 at the free end, found by shooting on κ(0)
  const bend = (P, k0) => {
    let th = 0,
      k = k0,
      x = 0,
      y = 0;
    const line = [[0, 0]],
      f = (th) => (-P / (E * I)) * Math.cos(th);
    for (let i = 0; i < n; i++) {
      const a1 = k,
        b1 = f(th),
        a2 = k + (h / 2) * b1,
        b2 = f(th + (h / 2) * a1),
        a3 = k + (h / 2) * b2,
        b3 = f(th + (h / 2) * a2),
        a4 = k + h * b3,
        b4 = f(th + h * a3);
      const thNext = th + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      k += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
      x += (h / 2) * (Math.cos(th) + Math.cos(thNext));
      y += (h / 2) * (Math.sin(th) + Math.sin(thNext));
      th = thNext;
      line.push([x, y]);
    }
    return { k, th, x, y, line };
  };
  const solve = (P) => {
    // the root curvature that leaves the tip free of moment
    let lo = 0,
      hi = (2 * (P * L)) / (E * I) + 1e-9;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (bend(P, mid).k > 0) hi = mid;
      else lo = mid;
    }
    const k0 = (lo + hi) / 2,
      r = bend(P, k0);
    return {
      force: P,
      travel: r.y,
      shortening: L - r.x,
      angle: r.th,
      strain: (t / 2) * k0,
      stiffness: r.y > 0 ? P / r.y : (E * w * t ** 3) / (4 * L ** 3),
      centreline: r.line,
    };
  };
  if (force != null) {
    // a push the other way is the same bend mirrored: give it as a force above 0, and read the travel the other way
    if (!(typeof force === 'number' && Number.isFinite(force) && force >= 0))
      refuse('flexure.load', `elastica: force is the push at the tip in N, 0 or more (got ${said(force)})`, {
        field: 'force',
        got: force,
      });
    const most = (ELASTICA_LOAD * E * I) / (L * L);
    if (force > most)
      refuse(
        'flexure.load',
        `elastica: a force of ${force} N curls this leaf past where the model follows it, its tip turned nearly square to the push: give at most ${+most.toPrecision(4)} N (PL²/EI of ${ELASTICA_LOAD}), or a travel`,
        { field: 'force', got: force },
      );
    return solve(force);
  }
  // A travel: the force that reaches it, by bisection. The leaf can't travel its own length, and close to it the
  // force needed grows without bound past where the shooting holds (ELASTICA_REACH above)
  if (!(typeof travel === 'number' && travel > 0 && travel <= ELASTICA_REACH * L))
    refuse(
      'flexure.load',
      `elastica: a leaf ${L} mm long can't travel ${said(travel)} mm at its tip here: give a travel above 0 and at most ${+(ELASTICA_REACH * L).toFixed(3)} mm (${ELASTICA_REACH * 100}% of its length), or a force`,
      { field: 'travel', got: travel },
    );
  let lo = 0,
    hi = ((E * w * t ** 3) / (4 * L ** 3)) * travel * 2;
  while (solve(hi).travel < travel) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (solve(mid).travel < travel) lo = mid;
    else hi = mid;
  }
  return solve((lo + hi) / 2);
}

/**
 * A leaf spring drawn bent, from the elastica: for a picture of the spring at work, or a fit check at full travel.
 * @param {Leaf} p @param {Material} m @param {{ force?: number, travel?: number }} load
 * @returns {object} the shape, a JSCAD geom3
 */
export function leafFlexed(p, m, load) {
  need('leafFlexed', p, m, ['length', 'thickness', 'width']);
  const { centreline } = elastica(p, m, load),
    half = p.thickness / 2,
    left = [],
    right = [];
  for (let i = 0; i < centreline.length; i++) {
    const [x, y] = centreline[i],
      [px, py] = centreline[Math.max(0, i - 1)],
      [nx, ny] = centreline[Math.min(centreline.length - 1, i + 1)];
    const dx = nx - px,
      dy = ny - py,
      len = Math.hypot(dx, dy) || 1,
      ox = (-dy / len) * half,
      oy = (dx / len) * half;
    left.push([x + ox, y + oy]);
    right.push([x - ox, y - oy]);
  }
  return jscad.extrusions.extrudeLinear(
    { height: p.width },
    jscad.primitives.polygon({ points: [...right, ...left.reverse()] }),
  );
}

/**
 * A compound parallel guide: two parallel guides in series, the second folded back inside the first, so the shuttle
 * moves along y with no drop: each stage drops 3(δ/2)² / 5L, in opposite directions, and they cancel (Howell 2001;
 * Smith 2000). Half as stiff as one guide, E w t³ / L³, and each stage takes half the travel: strain 3t(δ/2) / L², so
 * twice a parallel guide's travel at a strain.
 * Drawn: the base is a U round the back, its two arms carrying the outer leaves out along x to an intermediate block,
 * which carries the inner leaves back along −x to the shuttle, between the base's arms with room to move. The shuttle
 * moves δ against the arms, and the inner leaves δ/2 against the outer, so clearance must cover the travel.
 * @param {Leaf & { gap: number, clearance?: number, shuttle?: number, base?: number }} p gap: between the inner
 *   leaves; clearance: between an inner leaf and its outer one, and the shuttle and the base (default gap / 2);
 *   shuttle, base: the blocks' thickness (default 2 × thickness, at least 3 mm)
 */
export function compoundGuide(p) {
  need('compoundGuide', p, ['length', 'thickness', 'width', 'gap']);
  const { length, thickness: t, width, gap, clearance, shuttle, base } = p;
  const end = Math.max(3, 2 * t),
    s = shuttle ?? end,
    b = base ?? end,
    c = clearance ?? gap / 2;
  const yi = gap / 2 + t / 2,
    yo = gap / 2 + t + c + t / 2,
    full = 2 * (gap / 2 + 2 * t + c + end);
  const leafAt = (y) => block(length / 2, y, width / 2, [length, t, width]);
  return union(
    leafAt(yi),
    leafAt(-yi),
    leafAt(yo),
    leafAt(-yo),
    block(-s / 2, 0, width / 2, [s, gap + 2 * t, width]), // the shuttle, on the inner leaves
    block(-(s + c + b) / 2, gap / 2 + 1.5 * t + c + end / 2, width / 2, [s + c + b, t + end, width]),
    block(-(s + c + b) / 2, -(gap / 2 + 1.5 * t + c + end / 2), width / 2, [s + c + b, t + end, width]), // the base's arms, from its back to the outer leaves
    block(-s - c - b / 2, 0, width / 2, [b, full, width]), // the base's back, behind the shuttle
    block(length + end / 2, 0, width / 2, [end, full, width]), // the intermediate block, joining all four leaves
  );
}
/**
 * The sums for compoundGuide(), two parallel guides in series that move a shuttle in a straight line: its
 * stiffness (N/mm), the strain, travel and stress, and how far the shuttle drops off its line at a travel.
 * @param {Leaf} p @param {Material} m @returns {Model & { drop: (travel: number) => number }}
 */
export function compoundGuideModel(p, m) {
  m = need('compoundGuideModel', p, m, ['length', 'thickness', 'width']);
  const one = fixedGuidedModel(p, m);
  return {
    stiffness: one.stiffness,
    strain: (d) => one.strain(d / 2),
    travel: (e) => 2 * one.travel(e),
    stress: (d) => m.E * one.strain(d / 2),
    drop: () => 0,
  };
}

/**
 * A lamina-emergent torsion (LET) joint: a hinge cut into a flat sheet, turning about an axis that lies in the sheet
 * (Jacobsen, Chen, Howell and Magleby 2009). Two panels along x meet at the axis, along y at x = 0. An H of slots
 * leaves a torsion bar along y either side of a central slot, each joined to its panel by a bridge at the middle and
 * to the other bar by a bridge at each end. Turning the joint twists the four half-bars and bends the two end bridges:
 * two paths in parallel (top and bottom), each a half-bar, an end bridge and a half-bar in series, so the stiffness is
 * 2 / (2/k_t + 1/k_b), with k_t = GJ / L_t for a half-bar and k_b = EI / L_b for a bridge across the central slot.
 * Unlike the other flexures this one moves out of its plane: printed flat, the bars twist about an axis in the layer
 * plane and the bridges bend across the layers, so PLA cracks sooner here than in a flexure bending within its layers.
 * PETG, nylon or TPU; and a sheet several layers thick.
 * @param {{ width: number, thickness: number, bar: number, slot: number, bridge: number, panel?: number }} p width:
 *   the hinge's extent along y (W); thickness: the sheet, up z (h); bar: a torsion bar's width along x; slot: the
 *   slots' width; bridge: the bridges' width along y; panel: each panel's length along x (default width)
 */
export function letJoint(p) {
  need('letJoint', p, ['width', 'thickness', 'bar', 'slot', 'bridge']);
  const { width: W, thickness: h, bar: wt, slot: sl, bridge: wb, panel } = p;
  const a = panel ?? W,
    c = sl / 2 + wt + sl,
    cut = (x, y, sx, sy) => block(x, y, h / 2, [sx, sy, h + 2]);
  const sheet = block(0, 0, h / 2, [2 * (a + c), W, h]),
    centre = cut(0, 0, sl, W - 2 * wb),
    len = (W - wb) / 2;
  const outer = [1, -1].flatMap((s) => [
    cut(s * (sl + wt), (W + wb) / 4, sl, len),
    cut(s * (sl + wt), -(W + wb) / 4, sl, len),
  ]);
  return subtract(sheet, centre, ...outer);
}
/**
 * @param {{ width: number, thickness: number, bar: number, slot: number, bridge: number }} p
 * @param {Material & { nu?: number }} m nu: Poisson's ratio (default 0.35), for the shear modulus
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number, twist: (angle: number) => number, bend: (angle: number) => number }}
 *   stiffness in N·mm a radian; strain: the most the material sees, the bars' shear as an equivalent (von Mises) strain
 *   or the bridges' bending; twist: each half-bar's share of the angle; bend: each bridge's
 */
export function letJointModel(p, mat) {
  const { E, nu = 0.35 } = need('letJointModel', p, mat, ['width', 'thickness', 'bar', 'slot', 'bridge']);
  const { width: W, thickness: h, bar: wt, slot: sl, bridge: wb } = p;
  const G = E / (2 * (1 + nu)),
    a = Math.max(wt, h),
    b = Math.min(wt, h);
  const J = a * b ** 3 * (1 / 3 - 0.21 * (b / a) * (1 - b ** 4 / (12 * a ** 4))); // a rectangle's torsion constant (Roark)
  const Lt = (W - 3 * wb) / 2,
    kt = (G * J) / Lt; // a half-bar: from the middle bridge to an end bridge
  const Ib = (wb * h ** 3) / 12,
    kb = (E * Ib) / sl; // an end bridge: across the central slot, bending about y
  const path = 1 / (2 / kt + 1 / kb),
    stiffness = 2 * path;
  const strain = (th) => {
    const T = path * th,
      tau = (T * (3 * a + 1.8 * b)) / (a * a * b * b);
    return Math.max((Math.sqrt(3) * tau) / E, (T * h) / (2 * E * Ib));
  };
  const angle = (e) => e / strain(1);
  return {
    stiffness,
    strain,
    angle,
    travel: angle,
    stress: (th) => E * strain(th),
    twist: (th) => (path * th) / kt,
    bend: (th) => (path * th) / kb,
  };
}

/**
 * A constant-force mechanism: a slider-crank whose coupler is a leaf (Howell, Midha and Murphy 1994; Howell 2001,
 * class 1A). The leaf is fixed to the slider and pinned to the crank, the crank pinned to ground on the slider's line.
 * Pushed in, the slider's force is there almost at once and then stays nearly flat, because the leaf bends further
 * as the crank's lever shortens: with the crank half the leaf's length and the rest angle a few degrees, within ±5%
 * from the first millimetre to about a quarter of the leaf's length. The feel of a trigger, or a gripper that holds the
 * same whatever its size. Modelled as a pseudo-rigid body (Howell): the leaf as a rigid link turning at a pivot
 * 0.85 of its length from the slider, with a torsional spring 0.85 × 2.65 EI / l.
 * Pins, since the crank turns too far for a flexure: a pin of filament through the bosses. Drawn at rest: the
 * coupler as a leaf along x from the slider block to a boss at its tip (the crank joint); the crank, from
 * constantForceCrank, as a bar with a boss at each end, to pin to the coupler and to the ground. The ground pin
 * sits a little beside the slider's line (the model's offset, r2 sin rest), so the leaf is straight at rest and the
 * crank already turned by the rest angle.
 * @param {{ leaf: number, thickness: number, width: number, crank?: number, rest?: number, pin?: number, boss?: number, slider?: number }} p
 *   leaf: its length (l); crank: pivot to pivot (default l / 2, at most l); rest: the crank's angle at rest, degrees (default 5);
 *   pin: the pin's diameter (default 1.75, filament); boss: a boss's radius (default 3); slider: the block's length
 *   along x (default 2 × thickness, at least 3)
 */
export function constantForce(p) {
  need('constantForce', p, ['leaf', 'thickness', 'width']);
  crankOf('constantForce', p); // (not drawn here, but the crank this coupler is to be pinned to)
  const { leaf: l, thickness: t, width, pin = 1.75, boss = 3, slider } = p;
  const s = slider ?? Math.max(3, 2 * t),
    hole = cylinder({ radius: pin / 2 + 0.1, height: width + 2, center: [l, 0, width / 2], segments: 32 });
  return subtract(
    union(
      block(-s / 2, 0, width / 2, [s, 2 * boss, width]),
      block(l / 2, 0, width / 2, [l, t, width]),
      cylinder({ radius: boss, height: width, center: [l, 0, width / 2], segments: 48 }),
    ),
    hole,
  );
}
// The crank's length, pivot to pivot: half the leaf's unless given, and never more than the leaf's. The slider's stroke
// ends where the crank stands square to the slider's line, its pin then the crank's length off that line (less the
// offset the ground pin sits beside it, crank × sin rest: small at the few degrees of rest the mechanism is drawn
// with), and the leaf, fixed to the slider on the line, is all there is to reach it with. A leaf shorter than its
// crank stands on end before the crank is square, and the slider jams there: the sums would still give a stroke, a
// force and a flat stretch, for a pose the parts cannot take. (As long as the leaf is the most any crank may be, not
// a length to choose: the force stays level with a crank of about half the leaf, the default.)
function crankOf(what, p) {
  const { leaf: l, crank } = p;
  if (crank != null && !(crank <= l))
    refuse(
      'flexure.geometry',
      `${what}: crank (${crank} mm) is the crank's length, pivot to pivot, at most the leaf's (${l} mm): a leaf shorter than its crank stands on end before the crank is square to the slider's line, and the slider jams. Half the leaf, the default, keeps the force level`,
      { field: 'crank', got: crank },
    );
  return crank ?? l / 2;
}
/**
 * The crank for constantForce: a bar with a boss and a pin hole at each end. A crank longer than the leaf is refused.
 * @param {{ leaf: number, thickness: number, width: number, crank?: number, pin?: number, boss?: number }} p
 */
export function constantForceCrank(p) {
  need('constantForceCrank', p, ['leaf', 'thickness', 'width']);
  const { thickness: t, width, pin = 1.75, boss = 3 } = p;
  const r = crankOf('constantForceCrank', p),
    at = (x, radius) =>
      cylinder({
        radius,
        height: width + (radius < boss ? 2 : 0),
        center: [x, 0, width / 2],
        segments: radius < boss ? 32 : 48,
      });
  return subtract(
    union(block(r / 2, 0, width / 2, [r, Math.max(2 * t, boss), width]), at(0, boss), at(r, boss)),
    at(0, pin / 2 + 0.1),
    at(r, pin / 2 + 0.1),
  );
}
/**
 * The sums for constantForce(), by the pseudo-rigid-body model above. A crank longer than the leaf is refused
 * (`flexure.geometry`, field `crank`): the leaf could not follow it to the end of the stroke.
 * @param {{ leaf: number, thickness: number, width: number, crank?: number, rest?: number }} p @param {Material} m
 * @returns {{ force: (stroke: number) => number, strain: (stroke: number) => number, travel: (strain: number) => number, stroke: number, flat: { from: number, to: number, force: number }, stiffness: number, offset: number, reach: number }}
 *   force: on the slider at a stroke (mm in from rest); strain: in the leaf, at its root; travel: the stroke a strain
 *   allows; stroke: as far as the crank turns to square with the slider's line; flat: the longest stroke over which
 *   the force stays within ±5% of a level; stiffness: the leaf's torsional spring in the model, N·mm a radian;
 *   offset: how far the ground pin sits beside the slider's line (r2 sin rest), so the leaf is straight at rest;
 *   reach: from the coupler's pin to the ground pin along the line at rest (r2 cos rest)
 */
export function constantForceModel(p, mat) {
  const { E } = need('constantForceModel', p, mat, ['leaf', 'thickness', 'width']);
  const { leaf: l, thickness: t, width: w, rest = 5 } = p;
  const g = 0.85,
    Kt = 2.65,
    r2 = crankOf('constantForceModel', p),
    I = (w * t ** 3) / 12,
    K = (g * Kt * E * I) / l,
    rest0 = (rest * Math.PI) / 180;
  // The slider's line is y = 0; the ground pin O sits at (0, −d) beside it, so at rest the pin B is on the line and the
  // leaf straight. The slider at xC: the leaf's pivot P at xP = xC − (1 − γ)l, its rigid part γl long reaching B, which
  // is also r2 from O: where the two circles cross, on the side B rises to
  const d = r2 * Math.sin(rest0),
    reach = r2 * Math.cos(rest0),
    gl = g * l;
  const at = (xC) => {
    const xP = xC - (1 - g) * l,
      D = Math.hypot(xP, d),
      a = (r2 * r2 - gl * gl + D * D) / (2 * D),
      hh = r2 * r2 - a * a;
    if (!(hh >= 0) || D < 1e-9) return null;
    const ux = xP / D,
      uy = (0 + d) / D,
      h = Math.sqrt(hh); // from O toward P
    const B = [
      [a * ux - h * uy, -d + a * uy + h * ux],
      [a * ux + h * uy, -d + a * uy - h * ux],
    ].sort((u, v) => v[1] - u[1])[0];
    return { Th: Math.atan2(B[1], B[0] - xP), t2: Math.atan2(B[1] + d, B[0]) };
  };
  const xRest = reach + l,
    Th0 = Math.PI;
  const U = (xC) => {
    const a = at(xC);
    return a ? 0.5 * K * (a.Th - Th0) ** 2 : NaN;
  };
  const square = gl > Math.abs(r2 - d) ? Math.sqrt(gl * gl - (r2 - d) ** 2) + (1 - g) * l : null; // the crank square to the line: B at (0, r2 − d)
  const stroke = square != null && square < xRest ? xRest - square : xRest - (1 - g) * l - r2 - 1e-6;
  const force = (s) => (s <= 0 || s > stroke ? 0 : -(U(xRest - s + 1e-4) - U(xRest - s - 1e-4)) / 2e-4);
  const strain = (s) => {
    const a = at(xRest - Math.min(Math.max(s, 0), stroke));
    return a ? (g * Kt * t * Math.abs(a.Th - Th0)) / (2 * l) : NaN;
  };
  const travel = (e) => {
    let lo = 0,
      hi = stroke;
    if (strain(hi) <= e) return hi;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (strain(mid) < e) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  // The flat stretch: the longest run of the curve within ±5% of one of its own values
  const n = 400,
    pts = Array.from({ length: n }, (_, i) => {
      const s = ((i + 1) * stroke) / n;
      return { s, F: force(s) };
    });
  let flat = { from: 0, to: 0, force: 0 };
  for (let i = 0; i < n; i += 2) {
    const lvl = pts[i].F;
    if (!(lvl > 0)) continue;
    let j = i;
    while (j < n && Math.abs(pts[j].F - lvl) <= 0.05 * lvl) j++;
    let i0 = i;
    while (i0 > 0 && Math.abs(pts[i0 - 1].F - lvl) <= 0.05 * lvl) i0--;
    if (pts[j - 1].s - pts[i0].s > flat.to - flat.from) flat = { from: pts[i0].s, to: pts[j - 1].s, force: lvl };
  }
  // (stiffness is the leaf's, torsional, N·mm a radian: along x the force is the linkage's, force(s), and the energy
  // stored at s is energy(s), N·mm; a lamina reads those)
  const energy = (s) => (s <= 0 ? 0 : U(xRest - Math.min(s, stroke)) - U(xRest));
  return { force, energy, strain, travel, stroke, flat, stiffness: K, torsional: true, offset: d, reach };
}

/**
 * An elliptical notch hinge: a notch hinge whose notches are half-ellipses, longer along the beam than deep (or the
 * other way), so the bending spreads along a longer neck for less stress at the same angle (Smith 2000; Lobontiu
 * 2003). With equal axes it is the circular notch hinge. Its stiffness is the bending compliance integrated along the
 * notch, ∫ dx / EI(x) with the neck's height t + 2b(1 − √(1 − (x/a)²)), which for a circle agrees with Paros and
 * Weisbord's formula within a few per cent.
 * @param {{ along: number, across: number, neck: number, width: number, arms?: number }} p along: each notch's
 *   semi-axis along x (a); across: its semi-axis along y (b, the notch's depth); neck: the thinnest part; width: up z;
 *   arms: the blocks either side, along x (default 4 × along)
 */
export function ellipticalHinge(p) {
  need('ellipticalHinge', p, ['along', 'across', 'neck', 'width']);
  const { along: a, across: b, neck: t, width, arms } = p;
  const arm = arms ?? 4 * a,
    total = 2 * arm + 2 * a,
    h = t + 2 * b;
  const bar = block(total / 2, 0, width / 2, [total, h, width]);
  const notch = (y) =>
    translate(
      [arm + a, y, width / 2],
      jscad.transforms.scale([a, b, 1], cylinder({ radius: 1, height: width + 2, segments: 64 })),
    );
  return subtract(bar, notch(t / 2 + b), notch(-t / 2 - b));
}
/**
 * The sums for ellipticalHinge(), a notch hinge cut by two ellipses: its stiffness (N·mm a radian), and the strain,
 * angle and stress that go with each other.
 * @param {{ along: number, across: number, neck: number, width: number }} p @param {Material & { concentration?: number }} m
 *   concentration: the notch's stress concentration (default 1.2, a well-rounded notch; a flatter ellipse's is less)
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 *   stiffness in N·mm a radian; angles in radians
 */
export function ellipticalHingeModel(p, mat) {
  const { E, concentration = 1.2 } = need('ellipticalHingeModel', p, mat, ['along', 'across', 'neck', 'width']);
  const { along: a, across: b, neck: t, width: w } = p;
  const n = 2000,
    dx = (2 * a) / n;
  let compliance = 0;
  for (let i = 0; i < n; i++) {
    const x = -a + (i + 0.5) * dx,
      h = t + 2 * b * (1 - Math.sqrt(Math.max(0, 1 - (x / a) ** 2)));
    compliance += dx / ((E * w * h ** 3) / 12);
  }
  const stiffness = 1 / compliance,
    Imin = (w * t ** 3) / 12,
    strain = (th) => (concentration * stiffness * th * (t / 2)) / (E * Imin);
  const angle = (e) => e / strain(1);
  return { stiffness, strain, angle, travel: angle, stress: (th) => E * strain(th) };
}

/**
 * A cartwheel pivot: two leaves crossing at a hub inside a rim, joined where they cross, so the hub turns about the
 * crossing with little drift: the flat-printable cousin of the cross-axis pivot (whose leaves pass each other in
 * different planes). The rim is one body, the hub and its arm the other. Each half-leaf is a spoke from the hub to
 * the rim, bent by the hub's turn: stiffness 16 EI / s × (1 + 3 r / s + 3 r² / s²) for spokes s long from a hub of
 * radius r (four beams fixed at the rim, their hub ends turned through θ and carried round by rθ: each one's moment
 * at the hub, and its shear acting at the hub's radius), and the strain at the hub end 2tθ / s × (1 + 1.5 r / s).
 * @param {{ spoke: number, thickness: number, width: number, hub?: number, rim?: number, arm?: number, opening?: number }} p
 *   spoke: hub edge to rim (s); hub: the hub's radius (default 2 × thickness, at least 2); rim: the ring's radial
 *   thickness (default 3); arm: how far the hub's arm reaches past the rim along +x (default 2 × spoke); opening: the
 *   gap in the rim the arm passes through, degrees (default 60)
 */
export function cartwheel(p) {
  need('cartwheel', p, ['spoke', 'thickness', 'width']);
  const { spoke: s, thickness: t, width, hub, rim = 3, arm, opening = 60 } = p;
  const r = hub ?? Math.max(2, 2 * t),
    Ri = r + s,
    Ro = Ri + rim,
    reach = arm ?? 2 * s,
    aw = Math.max(3, 2 * t);
  const ring = subtract(
    cylinder({ radius: Ro, height: width, center: [0, 0, width / 2], segments: 96 }),
    cylinder({ radius: Ri, height: width + 2, center: [0, 0, width / 2], segments: 96 }),
  );
  const gap = block(Ro / 2 + 1, 0, width / 2, [Ro + 2, 2 * Ro * Math.sin((opening * Math.PI) / 360), width + 2]);
  const leaf = (angle) => jscad.transforms.rotateZ(angle, block(0, 0, width / 2, [2 * Ri + 1, t, width]));
  return union(
    subtract(ring, gap),
    cylinder({ radius: r, height: width, center: [0, 0, width / 2], segments: 48 }),
    leaf(Math.PI / 4),
    leaf(-Math.PI / 4),
    block((Ro + reach) / 2, 0, width / 2, [Ro + reach, aw, width]),
  );
}
/**
 * The sums for cartwheel(), two leaves crossing at a hub inside a rim, the hub turning where they cross: its
 * stiffness (N·mm a radian), and the strain, angle and stress that go with each other.
 * @param {{ spoke: number, thickness: number, width: number, hub?: number }} p @param {Material} m
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 *   stiffness in N·mm a radian; angles in radians
 */
export function cartwheelModel(p, mat) {
  const { E } = need('cartwheelModel', p, mat, ['spoke', 'thickness', 'width']);
  const { spoke: s, thickness: t, width: w, hub } = p;
  // Each spoke is a beam fixed at the rim, its hub end turned through θ and carried round by rθ. Its moment at the
  // hub is 4EI/s × (1 + 1.5 r/s) θ, which sets the strain; the hub also feels its shear, 6EI/s² × (1 + 2 r/s) θ, at
  // the hub's radius, so the torque a spoke gives is 4EI/s × (1 + 3 r/s + 3 r²/s²) θ.
  const r = hub ?? Math.max(2, 2 * t),
    I = (w * t ** 3) / 12,
    carried = 1 + (1.5 * r) / s,
    stiffness = ((16 * E * I) / s) * (1 + (3 * r) / s + (3 * r * r) / (s * s)),
    strain = (th) => (2 * t * th * carried) / s;
  const angle = (e) => e / strain(1);
  return { stiffness, strain, angle, travel: angle, stress: (th) => E * strain(th) };
}

// ---------- notch hinges of any profile ----------
// A hinge is a bar H high with two notches cut from it face to face: the neck between them is where it bends.
// half(x) is the neck's half-height at x along the notch (0 to span), reaching H / 2 at both ends, so the notch meets
// the arms' faces in a curve, never a square corner. Drawn like the other hinges: the arms along x, the bar's height
// along y, its width up z.
function notched(half, span, H, arm, width) {
  const n = Math.max(80, Math.ceil(span / 0.05)),
    top = [
      [0, H / 2],
      ...Array.from({ length: n + 1 }, (_, i) => [arm + (span * i) / n, half((span * i) / n)]),
      [2 * arm + span, H / 2],
    ];
  const lower = top.map(([x, y]) => [x, -y]),
    upper = top.slice().reverse(); // anticlockwise: along the underside, back along the top
  return jscad.extrusions.extrudeLinear({ height: width }, jscad.primitives.polygon({ points: [...lower, ...upper] }));
}
// Its turn: the compliance ∫ dx / EI(x) along the notch (the arms taken as rigid, as for the elliptical hinge), and
// the strain at the thinnest neck t for the moment k θ, times the notch's concentration
function notchModel(half, span, t, w, E, concentration) {
  const n = 2000,
    dx = span / n;
  let compliance = 0;
  for (let i = 0; i < n; i++) {
    const h = 2 * half((i + 0.5) * dx);
    compliance += dx / ((E * w * h ** 3) / 12);
  }
  const stiffness = 1 / compliance,
    Imin = (w * t ** 3) / 12,
    strain = (th) => (concentration * stiffness * th * (t / 2)) / (E * Imin);
  const angle = (e) => e / strain(1);
  return { stiffness, strain, angle, travel: angle, stress: (th) => E * strain(th) };
}
// The corner-filleted neck: flat for l, rising to the arms in quarter circles of radius r
// The sizes each notch hinge cannot do without
const HINGE_SIZES = {
  filletHinge: ['flex', 'radius', 'neck', 'width'],
  hyperbolicHinge: ['along', 'across', 'neck', 'width'],
};
const filletHalf = (l, r, t) => (x) => {
  const d = x < r ? r - x : x > r + l ? x - r - l : 0;
  return t / 2 + r - Math.sqrt(Math.max(0, r * r - d * d));
};
// A helper shared by a shape and its model: the shape passes the sizes alone, the model its material too (refused by
// name when it is missing)
const sizesAnd = (args, what, p, m, required) =>
  args.length > 2 ? need(what, p, m, required) : need(what, p, required);
function refuseHinge(what, p, m) {
  m = sizesAnd(arguments, what, p, m, HINGE_SIZES[what.replace(/Model$/, '')]);
  if (p.concentration !== undefined && !(p.concentration >= 1))
    refuse('flexure.size', `${what}: concentration is a factor of 1 or more (got ${p.concentration})`, {
      field: 'concentration',
      got: p.concentration,
    });
  return m;
}

/**
 * A corner-filleted hinge: a flat neck l long between two notches with rounded corners of radius r, so it bends along
 * the whole flat, not at one thin point: a longer, softer hinge with less stress at the same angle than a circular
 * notch as deep (Lobontiu 2003; Smith 2000). With no flat (l small beside r) it tends to the circular notch; with
 * small rounds it is a strip of length l, stiffness EI / l and strain tθ / 2l, like a living hinge.
 * @param {{ flex: number, radius: number, neck: number, width: number, arms?: number }} p flex: the flat's length
 *   (l); radius: the corners' (r, the notch's depth too: the bar is t + 2r high); neck: the flat's thickness (t);
 *   width: up z; arms: the blocks either side, along x (default 4 × radius, at least 3)
 */
export function filletHinge(p) {
  refuseHinge('filletHinge', p);
  const { flex: l, radius: r, neck: t, width, arms } = p,
    arm = arms ?? Math.max(3, 4 * r);
  return notched(filletHalf(l, r, t), l + 2 * r, t + 2 * r, arm, width);
}
/**
 * The sums for filletHinge(), a straight neck with rounded corners: its stiffness (N·mm a radian), and the strain,
 * angle and stress that go with each other.
 * @param {{ flex: number, radius: number, neck: number, width: number }} p
 * @param {Material & { concentration?: number }} m concentration: at the corners' start (default 1.2, as the notch
 *   hinge's: an estimate, which a finite-element check measures)
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 *   stiffness in N·mm a radian; angles in radians
 */
export function filletHingeModel(p, m) {
  need('filletHingeModel', p, HINGE_SIZES.filletHinge);
  m = refuseHinge('filletHingeModel', { ...p, concentration: m?.concentration }, m);
  const { flex: l, radius: r, neck: t, width: w } = p;
  return notchModel(filletHalf(l, r, t), l + 2 * r, t, w, m.E, m.concentration ?? 1.2);
}

/**
 * A hyperbolic hinge: notches whose neck thickens as a hyperbola, t √(1 + (x / c)²) from its middle, reaching the
 * bar's height t + 2b at x = ±a. The other end of the family from the corner-filleted hinge: its neck thickens fast,
 * so it bends close to its middle and turns about a well-kept axis, stiffer and with more stress at an angle than an
 * elliptical notch of the same length and depth (Lobontiu 2003). The one to pick for precision, not for travel.
 * @param {{ along: number, across: number, neck: number, width: number, arms?: number }} p along: half the notch's
 *   length (a); across: its depth (b); neck: the thinnest part (t); width: up z; arms: the blocks either side, along x
 *   (default 4 × along)
 */
export function hyperbolicHinge(p) {
  refuseHinge('hyperbolicHinge', p);
  const { along: a, across: b, neck: t, width, arms } = p;
  return notched(hyperbolicHalf(a, b, t), 2 * a, t + 2 * b, arms ?? 4 * a, width);
}
const hyperbolicHalf = (a, b, t) => {
  const c = a / Math.sqrt(((t + 2 * b) / t) ** 2 - 1);
  return (x) => (t / 2) * Math.sqrt(1 + ((x - a) / c) ** 2);
};
/**
 * The sums for hyperbolicHinge(), a notch hinge whose sides are hyperbolas: its stiffness (N·mm a radian), and the
 * strain, angle and stress that go with each other.
 * @param {{ along: number, across: number, neck: number, width: number }} p
 * @param {Material & { concentration?: number }} m concentration: at the neck (default 1.2, an estimate as above)
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, stress: (angle: number) => number }}
 */
export function hyperbolicHingeModel(p, m) {
  need('hyperbolicHingeModel', p, HINGE_SIZES.hyperbolicHinge);
  m = refuseHinge('hyperbolicHingeModel', { ...p, concentration: m?.concentration }, m);
  const { along: a, across: b, neck: t, width: w } = p;
  return notchModel(hyperbolicHalf(a, b, t), 2 * a, t, w, m.E, m.concentration ?? 1.2);
}

// ---------- the spiral (clock) spring ----------
const smoothStep = (u) => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v);
};
function refuseSpiral(what, p, m) {
  m = sizesAnd(arguments, what, p, m, ['hub', 'turns', 'pitch', 'thickness', 'width']);
  const { hub: r0, turns: n, pitch: pt, thickness: t } = p;
  if (!(n >= 1.25))
    refuse(
      'flexure.count',
      `${what}: turns is 1.25 or more (got ${n}): each end is thickened over a quarter turn, and with fewer turns the two thickened ends lie side by side, a coil apart, and need more pitch than the 1.5 × thickness allowed for`,
      { field: 'turns', got: n },
    );
  if (!(r0 > t))
    refuse(
      'flexure.geometry',
      `${what}: the hub's radius ${r0} mm must be more than the thickness ${t} mm, so the strip's thickened root can wrap it`,
      { field: 'hub', got: r0 },
    );
  if (!(pt > 1.5 * t))
    refuse(
      'flexure.geometry',
      `${what}: the pitch ${pt} mm must be more than 1.5 × the thickness (${+(1.5 * t).toFixed(3)} mm): the coils, with their ends thickened to twice the strip, need room between them`,
      { field: 'pitch', got: pt },
    );
  return m;
}
/**
 * A spiral spring's centreline and thickness: an Archimedean spiral r = hub + pitch × φ / 2π from the hub (φ = 0, on
 * +x) out through `turns` turns, anticlockwise. The strip is twice its thickness at each end, thinning smoothly to it
 * over a quarter turn, so where it joins the hub and its anchor the strain under the same moment is a quarter of the
 * strip's: the joins' corners, which concentrate it two or three times over, stay below the strip's own strain.
 * @param {{ hub: number, turns: number, pitch: number, thickness: number }} p
 * @returns {{ path: number[][], thickness: number[], length: number }}
 */
export function spiralPath(p) {
  need('spiralPath', p, ['hub', 'turns', 'pitch', 'thickness']);
  const { hub: r0, turns: n, pitch: pt, thickness: t } = p,
    N = Math.max(96, Math.ceil(n * 144)),
    end = 2 * Math.PI * n,
    path = [],
    thickness = [];
  for (let i = 0; i <= N; i++) {
    const f = (end * i) / N,
      r = r0 + (pt * f) / (2 * Math.PI);
    path.push([r * Math.cos(f), r * Math.sin(f)]);
    thickness.push(t * (2 - smoothStep(Math.min(f, end - f) / (Math.PI / 2))));
  }
  let length = 0;
  for (let i = 1; i <= N; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return { path, thickness, length };
}
/**
 * A spiral (clock) spring in the plane: a strip wound round a hub, its outer end held in a boss. Turning the hub winds
 * it: a torsion return that prints flat, bending within its layers. The helical torsion spring is the wrong answer on
 * a filament printer (on its side it needs support under every coil; standing, its coils bend across the layers'
 * bonds); this is the flat alternative. Stiffness about EI / L, L the strip's length (Wahl, Mechanical Springs, 1963:
 * a spiral spring with its outer end clamped), and the strain tθ / 2L where the moment is even along it; the model
 * works out the hub's centre held, which bends the strip a little more near one side.
 * Drawn with the hub at the origin, the spiral running anticlockwise out from +x, the boss outside its last coil.
 * @param {{ hub: number, turns: number, pitch: number, thickness: number, width: number, anchor?: number }} p hub: the
 *   hub's radius, where the strip starts; turns: how many (1.25 or more); pitch: coil to coil, radially (more than 1.5 ×
 *   thickness); thickness: the strip's; width: up z; anchor: the boss's radius (default 2 × thickness, at least 2)
 */
export function spiralSpring(p) {
  refuseSpiral('spiralSpring', p);
  const { path, thickness } = spiralPath(p),
    w = p.width,
    t = p.thickness,
    Rb = p.anchor ?? Math.max(2, 2 * t);
  const side = (k) =>
    path.map((pt, i) => {
      // offset k = ±1 by half the strip there: -1 outward, +1 inward
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1,
        h = thickness[i] / 2;
      return [pt[0] - (k * dy * h) / l, pt[1] + (k * dx * h) / l];
    });
  const strip = jscad.extrusions.extrudeLinear(
    { height: w },
    jscad.primitives.polygon({ points: [...side(-1), ...side(1).reverse()] }),
  );
  const last = path.at(-1),
    ro = Math.hypot(...last),
    out = ro + Rb - t; // the boss reaches in only to the strip's inner face, so it keeps the coils' gap
  return union(
    strip,
    cylinder({ radius: p.hub, height: w, center: [0, 0, w / 2], segments: 64 }),
    cylinder({ radius: Rb, height: w, center: [(last[0] / ro) * out, (last[1] / ro) * out, w / 2], segments: 48 }),
  );
}
/**
 * The hub turned θ about its centre, which a shaft holds where it is, the outer end clamped: Castigliano on the
 * strip as drawn. The moment along it is M(s) = T + a x(s) + b y(s), the torque T and the hub's reaction (a, b)
 * chosen so the hub's centre stays put and it turns θ = ∫ M / EI ds. With `floating`, the hub is free to move (no
 * reaction): the moment is even, T = EI θ / L. How the coils' gap closes as they wind is left to the beam solver: with
 * the hub's centre held the coils crowd to one side, so the narrowest gap closes far faster than an even share of
 * the room would say.
 * @param {{ hub: number, turns: number, pitch: number, thickness: number, width: number, floating?: boolean }} p
 * @param {Material} m
 * @returns {{ stiffness: number, strain: (angle: number) => number, angle: (strain: number) => number, travel: (strain: number) => number,
 *   stress: (angle: number) => number, length: number, gap: number }} stiffness in N·mm a radian; length: the strip's,
 *   mm; gap: the least gap between coils at rest, measured on the outline as drawn (about pitch − 1.5 × thickness, by
 *   the thickened ends; a little less, as the coils cross a radius on the slant), mm
 */
export function spiralSpringModel(p, m) {
  m = refuseSpiral('spiralSpringModel', p, m);
  const { path, thickness, length } = spiralPath(p),
    { E } = m,
    w = p.width;
  const seg = path.slice(1).map((b, i) => {
    const a = path[i],
      h = (thickness[i] + thickness[i + 1]) / 2;
    return {
      x: (a[0] + b[0]) / 2,
      y: (a[1] + b[1]) / 2,
      ds: Math.hypot(b[0] - a[0], b[1] - a[1]),
      h,
      EI: (E * w * h ** 3) / 12,
    };
  });
  let S = [0, 0, 0, 0, 0, 0]; // ∫ 1, x, y, xx, xy, yy over EI
  for (const g of seg) {
    const k = g.ds / g.EI;
    S = [S[0] + k, S[1] + k * g.x, S[2] + k * g.y, S[3] + k * g.x * g.x, S[4] + k * g.x * g.y, S[5] + k * g.y * g.y];
  }
  let T,
    a = 0,
    b = 0;
  if (p.floating) T = 1 / S[0];
  else [T, a, b] = solveDense([S[0], S[1], S[2], S[1], S[3], S[4], S[2], S[4], S[5]], [1, 0, 0], 3) ?? [NaN, NaN, NaN]; // (none: a spiral drawn on a line)
  const per = Math.max(...seg.map((g) => (Math.abs(T + a * g.x + b * g.y) * g.h) / (2 * g.EI))),
    strain = (th) => per * Math.abs(th),
    angle = (e) => e / per;
  return {
    stiffness: T,
    strain,
    angle,
    travel: angle,
    stress: (th) => E * strain(th),
    length,
    gap: spiralGap(path, thickness, p.turns),
  };
}
// The least gap between neighbouring coils as drawn: each point of the centreline against those 0.75 to 1.25 turns on,
// their distance less half of each one's thickness
function spiralGap(path, thickness, turns) {
  const per = (path.length - 1) / turns;
  let least = Infinity;
  for (let i = 0; i < path.length; i++)
    for (let j = i + Math.ceil(per * 0.75); j <= Math.min(path.length - 1, i + Math.floor(per * 1.25)); j++)
      least = Math.min(
        least,
        Math.hypot(path[i][0] - path[j][0], path[i][1] - path[j][1]) - (thickness[i] + thickness[j]) / 2,
      );
  return least;
}

// ---------- the pinned-pinned leaf ----------
/**
 * A pinned-pinned leaf: a stiff link with a short flexural pivot at each end (two corner-filleted necks), so it moves
 * as a rigid link on two pins (Howell's small-length flexural pivots: each a torsion spring K = EI / l at its middle).
 * Stiff along itself, where a plain leaf would buckle; soft sideways. Drawn along x: a block (the root), a pivot, the
 * link, a pivot, a block (the end), all as high as the link, the pivots' necks rising to it in quarter circles.
 * @param {{ length: number, flex: number, thickness: number, width: number, link?: number, ends?: number }} p length:
 *   the link between the pivots; flex: each pivot's flat neck (l); thickness: the necks' (t); width: up z; link: the
 *   link's thickness (default 3 × thickness, at least 2; the necks' rounds are (link − t) / 2); ends: the blocks along
 *   x (default 2 × thickness, at least 3)
 */
export function pinnedLeaf(p) {
  const q = pinned('pinnedLeaf', p);
  return notched(q.half, q.span, q.T, q.e, p.width);
}
function pinned(what, p, m) {
  m = sizesAnd(arguments, what, p, m, ['length', 'flex', 'thickness', 'width']);
  const { length: L, flex: l, thickness: t } = p,
    T = p.link ?? Math.max(2, 3 * t),
    e = p.ends ?? Math.max(3, 2 * t);
  if (!(T >= 1.5 * t))
    refuse(
      'flexure.geometry',
      `${what}: the link (${T} mm) must be at least 1.5 × the necks' thickness (${t} mm), or it bends as much as they do`,
      { field: 'link', got: T },
    );
  const r = (T - t) / 2,
    pivot = l + 2 * r,
    span = 2 * pivot + L,
    neck = filletHalf(l, r, t);
  const half = (s) => (s < pivot ? neck(s) : s <= pivot + L ? T / 2 : neck(s - pivot - L));
  return { T, e, r, pivot, span, half, neck, m };
}
/**
 * The far block moved across (along y) and held from turning, as a link between two parts that stay parallel: the
 * whole profile integrated as a guided beam (beam theory, the pivots' rounds and the link's own give included). Near
 * 2K / Lp² for pivots K a link Lp apart, centre to centre (the pseudo-rigid-body model). Also each pivot's K, and the
 * stiffness along it.
 * @param {{ length: number, flex: number, thickness: number, width: number, link?: number }} p @param {Material} m
 * @returns {Model & { pivot: number, apart: number, along: number }} pivot: each pivot's K, N·mm a radian; apart: Lp,
 *   mm; along: N/mm
 */
export function pinnedLeafModel(p, m) {
  const q = pinned('pinnedLeafModel', p, m),
    { E } = q.m,
    w = p.width;
  const g = profiled(q.half, q.span, w, E, 'guided'),
    K = notchModel(q.neck, q.pivot, p.thickness, w, E, 1).stiffness;
  const n = 2000,
    ds = q.span / n;
  let c = 0;
  for (let i = 0; i < n; i++) c += ds / (E * w * 2 * q.half((i + 0.5) * ds));
  return { ...g, pivot: K, apart: q.span - q.pivot, along: 1 / c };
}

// ---------- the split tube ----------
function refuseTube(what, p, m) {
  m = sizesAnd(arguments, what, p, m, ['radius', 'thickness', 'length', 'slot']);
  const { radius: r, thickness: t, slot: s } = p;
  if (!(t < r))
    refuse('flexure.geometry', `${what}: the wall (${t} mm) must be thinner than the tube's mean radius (${r} mm)`, {
      field: 'thickness',
      got: t,
    });
  if (!(s < Math.PI * r))
    refuse(
      'flexure.geometry',
      `${what}: the slot (${s} mm) must be under half the tube's round (${+(Math.PI * r).toFixed(2)} mm)`,
      { field: 'slot', got: s },
    );
  if (m?.nu !== undefined && !(m.nu >= 0 && m.nu < 0.5))
    refuse('flexure.material', `${what}: Poisson's ratio nu is from 0 to under 0.5 (got ${m.nu})`, {
      field: 'material.nu',
      got: m.nu,
    });
  return m;
}
/**
 * A split tube: a thin tube standing on the bed, slotted along its length between two closed collars. Cut open, it
 * twists about its axis far more easily than a whole tube (an open section's torsion constant b t³ / 3, b the wall's
 * width round, for the closed tube's 2π r³ t: Roark), while staying stiff in bending and along its axis: a torsion
 * pivot with a long reach for its size. The slot's ends are round, so it has no square inside corner. Standing is the
 * only way it prints without support, and then its twist shears the wall along the layers' bonds: the model says so.
 * Drawn with its axis up z from the origin, the slot on +x.
 * @param {{ radius: number, thickness: number, length: number, slot: number, collar?: number }} p radius: the wall's
 *   mean radius (r); thickness: the wall's (t); length: the slot's straight run, the part that twists (L); slot: its
 *   width (s); collar: the closed ring at each end, up z (default 2 × thickness, at least 3)
 */
export function splitTube(p) {
  refuseTube('splitTube', p);
  const { radius: r, thickness: t, length: L, slot: s } = p,
    c = p.collar ?? Math.max(3, 2 * t),
    H = L + 2 * c;
  const tube = subtract(
    cylinder({ radius: r + t / 2, height: H, center: [0, 0, H / 2], segments: 96 }),
    cylinder({ radius: r - t / 2, height: H + 2, center: [0, 0, H / 2], segments: 96 }),
  );
  const end = (z) =>
    translate(
      [r, 0, z],
      jscad.transforms.rotateY(Math.PI / 2, cylinder({ radius: s / 2, height: 2 * t + 2, segments: 32 })),
    );
  return subtract(tube, block(r, 0, c + L / 2, [2 * t + 2, s, L]), end(c), end(c + L));
}
/**
 * Saint-Venant torsion of the open section (Roark: J = b t³ / 3, the peak shear G t θ / L at the wall's faces), the
 * shear given as the tensile strain that yields alongside it (von Mises: σ = √3 τ), so one strain limit checks it.
 * The collars hold the slot's ends from warping, which stiffens a short tube: the model is the least it is.
 * @param {{ radius: number, thickness: number, length: number, slot: number }} p
 * @param {Material & { nu?: number }} m nu: Poisson's ratio (default 0.35)
 * @returns {Model & { angle: (strain: number) => number, closed: number, findings: import('./finding-type.mjs').Finding[] }}
 *   stiffness in N·mm a radian; closed: the same tube unslotted, for comparison
 */
export function splitTubeModel(p, m) {
  m = refuseTube('splitTubeModel', p, m);
  const { radius: r, thickness: t, length: L, slot: s } = p,
    { E, nu = 0.35 } = m,
    G = E / (2 * (1 + nu)),
    J = ((2 * Math.PI * r - s) * t ** 3) / 3;
  const per = (Math.sqrt(3) * G * t) / (L * E),
    strain = (th) => per * Math.abs(th),
    angle = (e) => e / per;
  const findings = [
    {
      level: 'warn',
      code: 'flexure.layers',
      text: `a split tube prints standing, so its twist shears the wall along the layers' bonds: the strain limit is the filament's, and the bonds are weaker, so allow it less travel than the limit says or test it`,
    },
  ];
  return {
    stiffness: (G * J) / L,
    strain,
    angle,
    travel: angle,
    stress: (th) => E * strain(th),
    closed: (G * 2 * Math.PI * r ** 3 * t) / L,
    findings,
  };
}

// ---------- the XY stage ----------
/**
 * An XY stage from two parallel guides in series: the first, from the ground, moves its shuttle along y; the second
 * stands on that shuttle at right angles, its leaves along y, and moves the stage along x. Each axis is one guide's
 * stiffness (2 E w t³ / L³); pushed the other way, a guide's leaves are loaded along their length, far stiffer. Each
 * guide's drop (3δ² / 5L) is the other axis's parasitic motion. Drawn with the first guide's base at x < 0, its
 * leaves along x, and the second's leaves rising along +y from its shuttle to the stage.
 * @param {ShapedLeaf & { gap: number, base?: number, stage?: number }} p the leaves (both guides alike, rounds and
 *   taper as a parallel guide takes them); gap: between each guide's two leaves; base: the ground block along x
 *   (default 2 × thickness, at least 3); stage: the stage block along y (the same)
 */
export function xyStage(p) {
  need('xyStage', p, ['length', 'thickness', 'width', 'gap']);
  const end = Math.max(3, 2 * p.thickness),
    across = p.gap + 2 * p.thickness + 2 * (p.fillet || 0);
  const first = parallelGuide({ ...p, base: p.base ?? end, shuttle: across });
  const second = parallelGuide({ ...p, base: across, shuttle: p.stage ?? end }); // its base the first's shuttle, once turned
  return union(first, translate([p.length + across / 2, across / 2, 0], jscad.transforms.rotateZ(Math.PI / 2, second)));
}
/**
 * @param {ShapedLeaf & { gap: number }} p @param {Material} m
 * @returns {{ x: Model, y: Model, stiffness: number[], across: number, strain: (travel: number[]) => number,
 *   travel: (strain: number) => number, parasitic: (travel: number[]) => number[] }} stiffness: [x, y], N/mm; across:
 *   a guide pushed along its leaves (straight leaves; rounds only stiffen it); strain at [dx, dy]; travel: each axis's at
 *   a strain; parasitic: where the stage strays at [dx, dy], mm
 */
export function xyStageModel(p, m) {
  m = need('xyStageModel', p, m, ['length', 'thickness', 'width']);
  const g = parallelGuideModel(p, m),
    across = (2 * m.E * p.width * p.thickness) / p.length;
  return {
    x: g,
    y: g,
    stiffness: [g.stiffness, g.stiffness],
    across,
    strain: ([dx, dy]) => Math.max(Math.abs(g.strain(dx)), Math.abs(g.strain(dy))),
    travel: (e) => g.travel(e),
    parasitic: ([dx, dy]) => [-g.drop(dy), -g.drop(dx)], // the first guide's drop pulls the stage back along x, the second's along y
  };
}

/**
 * A snap-fit hook: a cantilever with a hook at its tip, the commonest compliant feature in a printed enclosure. Pushed
 * into its catch the lead face deflects the beam by the undercut, and it springs back behind the catch; pulled, the
 * back face either holds (square) or lets go at a higher force (sloped). The deflection force is the leaf's: P = k y
 * with the strain 3ty / 2L² at the root; the insertion force W = P (μ + tan α) / (1 − μ tan α) and the removal force
 * the same with the back angle (the BASF and Bayer snap-fit design guides).
 * @param {{ length: number, thickness: number, width: number, undercut: number, lead?: number, back?: number, root?: number }} p
 *   undercut: the hook's height off the beam (y); lead: the insertion face's angle from the beam, degrees (default
 *   30); back: the retention face's (default 90, square: holds); root: the block the beam grows from, along x
 *   (default 2 × thickness, at least 3)
 */
export function snapHook(p) {
  need('snapHook', p, ['length', 'thickness', 'width', 'undercut']);
  const { length: L, thickness: t, width, undercut: y, lead = 30, back = 90, root } = p;
  const b = root ?? Math.max(3, 2 * t),
    rise = y / Math.tan((lead * Math.PI) / 180),
    fall = back >= 90 ? 0 : y / Math.tan((back * Math.PI) / 180),
    flat = Math.max(t, 1);
  const top = t / 2,
    pts = [
      [L, top],
      [L - rise, top + y],
      [L - rise - flat, top + y],
      [L - rise - flat - fall, top],
    ]; // the hook: lead face, flat, back face
  const hook = jscad.extrusions.extrudeLinear(
    { height: width },
    jscad.primitives.polygon({ points: [[L, top - t / 2], ...pts, [L - rise - flat - fall, top - t / 2]] }),
  );
  return union(
    block(-b / 2, 0, width / 2, [b, Math.max(2 * t, 3), width]),
    block(L / 2, 0, width / 2, [L, t, width]),
    hook,
  );
}
/**
 * The sums for snapHook(), a hook on a leaf that clicks over a catch: the force to deflect it, the push to snap it in
 * and to pull it out, and whether it holds.
 * @param {{ length: number, thickness: number, width: number, undercut: number, lead?: number, back?: number }} p
 * @param {Material & { friction?: number }} m friction: μ between hook and catch (default 0.3; printed plastics 0.2 to 0.6)
 * @returns {Model & { force: number, insertion: number, removal: number, holds: boolean, undercut: (strain: number) => number, findings: import('./finding-type.mjs').Finding[] }}
 *   force: to deflect the hook its undercut; insertion and removal: along the push, N (removal Infinity when the back
 *   face is square, or steep enough to lock at the friction given: μ tan(back) of 1 or more); undercut: the most the
 *   hook may be deflected at a strain; findings: a warning (`flexure.friction`) when the friction given is past the
 *   0.6 printed plastic reaches on itself, as the forces are worked out at it; empty otherwise
 */
export function snapHookModel(p, mat) {
  const given = need('snapHookModel', p, mat, ['length', 'thickness', 'width', 'undercut']),
    { E } = given,
    mu = frictionOf('snapHookModel', given);
  const { length: L, thickness: t, width: w, undercut: y, lead = 30, back = 90 } = p;
  const m = leafModel({ length: L, thickness: t, width: w }, { E }),
    P = m.stiffness * y;
  const along = (deg) => {
    const tan = Math.tan((deg * Math.PI) / 180);
    return deg >= 90 || mu * tan >= 1 ? Infinity : (P * (mu + tan)) / (1 - mu * tan);
  };
  return {
    ...m,
    force: P,
    insertion: along(lead),
    removal: along(back),
    holds: !Number.isFinite(along(back)),
    undercut: (e) => m.travel(e),
    findings: frictionFindings(
      mu,
      'the push to snap it in and the pull to take it out are worked out at it, so they may read high',
    ),
  };
}

/**
 * A ratchet: a wheel of saw teeth on a pin and a leaf pawl whose tip rides them. Turned one way, each tooth's ramp
 * lifts the pawl by the tooth height and drops it with a click; turned the other, the pawl's tip meets a tooth's
 * square face and holds. A one-way click: a sear, a winder, a cable tie. The teeth are chords, so the ramp's angle
 * from the rim is atan(height / pitch).
 * @param {{ teeth: number, radius: number, height: number, width: number, pin?: number }} p teeth: how many; radius:
 *   to the teeth's tips; height: a tooth's, tip to root; width: up z; pin: the pin's diameter (default 1.75, filament)
 */
export function ratchetWheel(p) {
  need('ratchetWheel', p, ['teeth', 'radius', 'height', 'width']);
  const { teeth: n, radius: R, height: ht, width, pin = 1.75 } = p;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a0 = (2 * Math.PI * i) / n,
      a1 = (2 * Math.PI * (i + 1)) / n;
    pts.push([(R - ht) * Math.cos(a0), (R - ht) * Math.sin(a0)], [R * Math.cos(a1), R * Math.sin(a1)]);
  }
  return subtract(
    jscad.extrusions.extrudeLinear({ height: width }, jscad.primitives.polygon({ points: pts })),
    cylinder({ radius: pin / 2 + 0.1, height: width + 2, center: [0, 0, width / 2], segments: 32 }),
  );
}
/**
 * The pawl: a leaf from a root block, its tip squared to meet the teeth. Drawn along x; its tip at x = length rides a
 * wheel whose teeth cross the tip's path.
 * @param {{ length: number, thickness: number, width: number, root?: number }} p
 */
export function ratchetPawl(p) {
  need('ratchetPawl', p, ['length', 'thickness', 'width']);
  const { length: L, thickness: t, width, root } = p;
  const b = root ?? Math.max(3, 2 * t);
  return union(block(-b / 2, 0, width / 2, [b, Math.max(2 * t, 3), width]), block(L / 2, 0, width / 2, [L, t, width]));
}
/**
 * @param {{ teeth: number, radius: number, height: number }} wheel @param {{ length: number, thickness: number, width: number }} pawl
 * @param {Material & { friction?: number }} m friction: μ between pawl and tooth (default 0.3; printed plastics 0.2 to 0.6)
 * @returns {Model & { ramp: number, pitch: number, lift: number, click: number, holds: true, findings: import('./finding-type.mjs').Finding[] }}
 *   ramp: the teeth's angle, radians; pitch: tooth to tooth at the rim, mm; lift: the force to lift the pawl a tooth;
 *   click: the force along the rim to turn the wheel past a tooth; the pawl's strain is at the tooth height;
 *   findings: a warning (`flexure.friction`) when the friction given is past the 0.6 printed plastic reaches on
 *   itself, as the click is worked out at it; empty otherwise
 */
export function ratchetModel(wheel, pawl, mat) {
  const given = need('ratchetModel', wheel, mat, ['teeth', 'radius', 'height']),
    { E } = given,
    mu = frictionOf('ratchetModel', given);
  need('ratchetModel: the pawl', pawl, ['length', 'thickness', 'width']);
  const { teeth: n, radius: R, height: ht } = wheel;
  const m = leafModel(pawl, { E }),
    pitch = (2 * Math.PI * R) / n,
    ramp = Math.atan2(ht, pitch),
    tan = Math.tan(ramp),
    lift = m.stiffness * ht;
  return {
    ...m,
    ramp,
    pitch,
    lift,
    click: mu * tan < 1 ? (lift * (mu + tan)) / (1 - mu * tan) : Infinity,
    holds: true,
    findings: frictionFindings(mu, 'the force to click it past a tooth is worked out at it, so it may read high'),
  };
}

/**
 * A folded-beam guide: the suspension of every MEMS stage, in a printed part. A shuttle hangs on two folds, one each
 * side: a beam out along x to a floating truss, a beam back to an anchor beside the shuttle. The shuttle moves along
 * y; each fold is two fixed-guided beams in series, and the two folds act in parallel, so the stiffness is E w t³ / L³
 * with each beam taking half the travel (strain 3t(δ/2) / L²), the same as a compound guide in a shorter box. The
 * folds' pulls on the shuttle cancel by symmetry, so it doesn't drift along x; past a few thicknesses of travel the
 * beams stretch and the guide stiffens.
 * Drawn: the shuttle is a T, its bar carrying the upper beams out to the trusses; the lower beams come back to posts
 * standing on a base bar under the shuttle, a clearance from it.
 * @param {Leaf & { gap: number, clearance?: number, shuttle?: number, end?: number }} p gap: between a fold's two
 *   beams; clearance: shuttle to posts and base, the travel it can make (default gap / 2); shuttle: the shuttle's
 *   width along x (default 2 × thickness, at least 3); end: the trusses', posts' and base's thickness (default the same)
 */
export function foldedGuide(p) {
  need('foldedGuide', p, ['length', 'thickness', 'width', 'gap']);
  const { length: L, thickness: t, width, gap, clearance, shuttle, end } = p;
  const e = end ?? Math.max(3, 2 * t),
    s = shuttle ?? e,
    c = clearance ?? gap / 2;
  const y1 = gap / 2 + t / 2,
    y2 = -y1,
    x0 = s / 2 + c + e,
    parts = [block(0, 0, width / 2, [s, gap + 2 * t, width]), block(0, y1, width / 2, [2 * x0, t, width])]; // the shuttle and its bar
  for (const sg of [1, -1]) {
    parts.push(
      block(sg * (x0 + L / 2), y1, width / 2, [L, t, width]),
      block(sg * (x0 + L / 2), y2, width / 2, [L, t, width]),
    ); // the fold's beams
    parts.push(block(sg * (x0 + L + e / 2), 0, width / 2, [e, gap + 2 * t, width])); // the truss
    parts.push(block(sg * (x0 - e / 2), y2 - (c + e) / 2, width / 2, [e, t + c + e, width])); // the post, from inside the base bar up to the lower beam
  }
  parts.push(block(0, y2 - t / 2 - c - e / 2, width / 2, [2 * (x0 + L + e), e, width])); // the base bar
  return union(...parts);
}
/**
 * The sums for foldedGuide(), a guide whose leaves fold back on themselves: its stiffness (N/mm), the strain, travel
 * and stress, and how far it drops off its line at a travel.
 * @param {Leaf} p @param {Material} m @returns {Model & { drop: (travel: number) => number }}
 */
export function foldedGuideModel(p, m) {
  m = need('foldedGuideModel', p, m, ['length', 'thickness', 'width']);
  return compoundGuideModel(p, m);
}

/**
 * A pin joint printed in place: a pin standing from a base, a ring round it with an arm, a cap on the pin that keeps
 * the ring on. The ring is a clearance from the pin all round and a support gap off the base and under the cap, so
 * the three print as one piece that breaks free with a twist; the cap's underside flares at 45°, so it prints without
 * support. Not compliant: this is the joint to compare the flexures against, with play where they have none.
 * @param {{ pin: number, width: number, clearance?: number, lift?: number, lip?: number, ring?: number, arm?: number, base?: number }} p
 *   pin: the pin's diameter; width: the ring's height, up z; clearance: ring to pin, radially (default 0.2, the
 *   printer's fit); lift: the ring off the base and the cap off the ring, a support gap (default 0.2); lip: how far
 *   the cap overhangs the pin (default 1); ring: the ring's wall (default 3); arm: a bar from the ring along +x
 *   (default 0); base: the plate under it all, its thickness (default 2), reaching a wall past the ring and under the arm
 * @param {'both' | 'pin' | 'ring'} [which] which body to return: both as one shape (default), the pin with its base and
 *   cap, or the ring with its arm (for a design's named parts, so a check knows they're apart on purpose)
 */
export function pinJoint(p, which = 'both') {
  need('pinJoint', p, ['pin', 'width']);
  const { pin: d, width: w, clearance = 0.2, lift = 0.2, lip = 1, ring = 3, arm = 0, base = 2 } = p;
  const r = d / 2,
    Ri = r + clearance,
    Ro = Ri + ring,
    top = base + lift + w + lift,
    seg = 64;
  const col = (radius, z0, z1) => cylinder({ radius, height: z1 - z0, center: [0, 0, (z0 + z1) / 2], segments: seg });
  const cap = jscad.primitives.cylinderElliptic({
    height: lip,
    startRadius: [r, r],
    endRadius: [r + lip, r + lip],
    center: [0, 0, top + lip / 2],
    segments: seg,
  });
  const fixed = [col(Ro + ring, 0, base), col(r, 0, top + lip), cap, col(r + lip, top + lip, top + 2 * lip)];
  if (arm > 0) fixed.push(block((Ri + arm + ring) / 2, 0, base / 2, [Ri + arm + ring, 2 * Ro, base])); // the base under the arm too, so it breaks free rather than hangs
  const band = subtract(col(Ro, base + lift, base + lift + w), col(Ri, base + lift - 1, base + lift + w + 1));
  const moving =
    arm > 0
      ? union(
          band,
          block(Ri + (arm + ring) / 2, 0, base + lift + w / 2, [arm + ring, Math.max(ring, 2 * clearance + 2), w]),
        )
      : band;
  return which === 'pin' ? union(...fixed) : which === 'ring' ? moving : union(...fixed, moving);
}
/**
 * How a pin joint prints and moves, as findings: the clearance against the printer's fit, the gaps against its
 * support gap (a gap one support gap high breaks free; a bigger one starts in mid-air), and the ring's play.
 * @param {{ pin: number, width: number, clearance?: number, lift?: number }} p
 * @param {{ fit?: number, support_gap?: number, layer?: number }} printer
 * @returns {import('./finding-type.mjs').Finding[]}
 */
export function pinJointCheck(p, printer) {
  need('pinJointCheck', p, ['width']);
  if (!printer || typeof printer !== 'object')
    refuse(
      'flexure.printer',
      `pinJointCheck: give the printer's values, { fit: 0.2, support_gap: 0.2 } in mm (got ${said(printer)})`,
      { field: 'printer', got: printer },
    );
  const { width: w, clearance = 0.2, lift = 0.2 } = p;
  const out = [],
    f = (level, text, code) => out.push({ level, text, code }),
    fit = printer.fit ?? 0.2,
    gap = printer.support_gap ?? 0.2;
  f(
    clearance >= fit - 1e-9 ? 'pass' : 'warn',
    `${clearance} mm round the pin${clearance >= fit - 1e-9 ? ": the printer's fit" : ` is under the printer's fit of ${fit} mm: the ring may print onto the pin`}`,
    'joint.clearance',
  );
  f(
    lift <= gap * 1.5 + 1e-9 ? 'pass' : 'warn',
    `${lift} mm under the ring and the cap${lift <= gap * 1.5 + 1e-9 ? ': breaks free with a twist after printing' : `: more than a support gap (${gap} mm), so the ring starts in mid-air`}`,
    'joint.gap',
  );
  const play = Math.atan2(2 * clearance, w);
  f(
    'pass',
    `the ring can rock ${((play * 180) / Math.PI).toFixed(1)}° on the pin (${clearance} mm each side over ${w} mm)`,
    'joint.play',
  );
  return out;
}

// A snap pin, its socket and its forces: a fixing, so they live in @rulecad/fixings (its pins), which works the two
// halves' snap-hook sums itself. They are re-exported here unchanged, so a design that calls v.flexures.snapPin draws
// the same pin fixings does; fixings' pinModel('snap pin 4x6') sizes one by name, its socket from the printer's rules.
// snapPin only draws: pinModel or snapPinModel checks its halves' strain, and cad check does so for each pin a design
// draws through v.flexures or v.fixings.
export { snapPin, snapSocket, snapPinModel } from '@rulecad/fixings';

/**
 * A travel stop: a post each side of a flexure's moving end, placed where the material's strain limit says the travel
 * must end, less a margin, so the flexure meets the stop before it meets the limit. The rule as a shape: the stop is
 * at factor × travel(strainLimit). For a leaf by default; give any model whose travel is along y at the end (a
 * fixed-guided beam, a guide's shuttle, a serpentine's last leaf) with where that end is.
 * @param {Leaf} p @param {Material} m with strainLimit
 * @param {{ factor?: number, post?: number, reach?: number, model?: Model, end?: number[] }} [o] factor: the share of
 *   the limit the stop allows (default 0.8); post: the stops' size along x and y (default 3); reach: how far back from
 *   the end the stop sits along x (default 0); model: the flexure's model (default the leaf's); end: the moving
 *   end's [x, y] (default the leaf's tip)
 * @returns {{ shape: object, at: number, limit: number }} shape: the two posts, as a JSCAD geom3, drawn on the
 *   flexure's ground; at: the travel the stops allow; limit: the travel at the strain limit
 */
export function travelStop(p, m, { factor = 0.8, post = 3, reach = 0, model, end } = {}) {
  // its sizes, and its material's strain limit, which sets where the stops stand (the modulus too, for the leaf's model)
  need('travelStop', p, ['length', 'thickness', 'width']);
  m = materialOf('travelStop', m, { modulus: !model });
  const limit = (model ?? leafModel(p, m)).travel(m.strainLimit),
    at = factor * limit,
    [ex, ey] = end ?? [p.length, 0];
  const y = p.thickness / 2 + at + post / 2,
    x = ex - reach - post / 2;
  return {
    shape: union(
      block(x, ey + y, p.width / 2, [post, post, p.width]),
      block(x, ey - y, p.width / 2, [post, post, p.width]),
    ),
    at,
    limit,
  };
}
/**
 * An angle stop for a pivot: a post each side of the arm's end, where the hinge's strain limit says the turn must end,
 * less a margin. The arm turns about the pivot; the posts stand at the arm's end, a travel of arm × sin(angle) off it.
 * @param {{ width: number, thickness?: number }} p the pivot's width (and the arm's thickness along y, default 6)
 * @param {Material} m with strainLimit
 * @param {{ model: { angle: (strain: number) => number }, pivot: number[], arm: number, factor?: number, post?: number }} o
 *   model: the hinge's (notchHinge, livingHinge, cartwheel, ellipticalHinge, letJoint); pivot: its [x, y]; arm: from
 *   the pivot to the arm's end along x; factor as travelStop's
 * @returns {{ shape: object, angle: number, limit: number, travel: number }} angle: the turn the stops allow (radians);
 *   limit: at the strain limit; travel: at the arm's end
 */
export function angleStop(p, m, o) {
  need('angleStop', p, ['width']);
  m = materialOf('angleStop', m, { modulus: false });
  if (!o || typeof o !== 'object' || typeof o.model?.angle !== 'function')
    refuse(
      'flexure.input',
      "angleStop: give the hinge, { model, pivot, arm }: model is the hinge's (notchHingeModel and the like)",
      { field: 'o', got: o },
    );
  const { model, pivot, arm, factor = 0.8, post = 3 } = o;
  if (!(Array.isArray(pivot) && pivot.length === 2 && pivot.every(Number.isFinite)))
    refuse('flexure.size', `angleStop: pivot is the hinge's [x, y] in mm (got ${said(pivot)})`, {
      field: 'pivot',
      got: pivot,
    });
  need('angleStop', { arm }, ['arm']);
  const { width, thickness = 6 } = p;
  const limit = model.angle(m.strainLimit),
    angle = factor * limit,
    travel = arm * Math.sin(angle),
    y = thickness / 2 + travel + post / 2,
    x = pivot[0] + arm - post / 2;
  return {
    shape: union(
      block(x, pivot[1] + y, width / 2, [post, post, width]),
      block(x, pivot[1] - y, width / 2, [post, post, width]),
    ),
    angle,
    limit,
    travel,
  };
}

// The most a curved leaf's arc can bow off its chord. `length` is the chord, L (root to tip in a straight line, as
// leafModel takes it, not the arc's own length), and `rise` the arc's sagitta, s, so the arc's radius is
// ρ = (L² + 4s²) / 8s and it sweeps 2 asin(L / 2ρ). At s = L / 2 that is ρ = L / 2 and a half circle, leaving its
// root square to the chord. Past it an arc through both ends would have to be more than a half circle: it would leave
// its root heading away from its tip and come back round, which is no cantilever, and the shape (which sweeps a half
// circle at most) would end short of the chord. So a rise over half the length is refused.
function arcRise(what, p) {
  const { length: L, rise: s } = p;
  if (!(s <= L / 2))
    refuse(
      'flexure.geometry',
      `${what}: rise (${s} mm) is how far the arc bows off its chord, at most half the length (${L / 2} mm for a length of ${L} mm, the chord from root to tip): at half it is a half circle, and an arc that bowed further would leave its root heading away from its tip`,
      { field: 'rise', got: s },
    );
}

/**
 * A pre-curved leaf: a cantilever drawn as an arc, so its rest is in the middle of its working range. Pushed one way it
 * straightens, the other it curls further; either way the strain is counted from the curved rest, so the range to a
 * strain limit is twice a straight leaf's, centred where it sits. A magazine spring or a return spring that must
 * work from a loaded rest. Modelled as the straight leaf (stiffness E w t³ / 4L³ along the chord's normal), with the
 * curvature's own strain t / 2ρ noted: the material already sees it as printed, since the leaf is drawn bent.
 * @param {Leaf & { rise: number }} p length: the chord, root to tip in a straight line (the length leafModel takes:
 *   the arc itself is longer); rise: how far the arc bows off the chord at its middle, at rest (its sagitta), at most
 *   half the length
 */
export function curvedLeaf(p) {
  need('curvedLeaf', p, ['length', 'thickness', 'width', 'rise']);
  arcRise('curvedLeaf', p);
  const { length: L, thickness: t, width, rise: s } = p;
  const rho = (L * L + 4 * s * s) / (8 * s),
    half = Math.asin(Math.min(1, L / (2 * rho))),
    n = 40,
    pts = []; // the arc's radius and half-angle, the chord along x
  // (in the frame every flexure is drawn in: the root at the origin, along x, the chord y = 0 from root to tip, so the
  // arc bows to -y by the rise at its middle)
  for (let i = 0; i <= n; i++) {
    const a = -half + (2 * half * i) / n;
    pts.push([rho * Math.sin(a) + L / 2, rho * (1 - Math.cos(a)) - s]);
  }
  const off = (a, q, d) => {
    const dx = q[0] - a[0],
      dy = q[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return [(-dy / l) * d, (dx / l) * d];
  };
  const left = [],
    right = [];
  for (let i = 0; i <= n; i++) {
    const [ox, oy] = off(pts[Math.max(0, i - 1)], pts[Math.min(n, i + 1)], t / 2);
    left.push([pts[i][0] + ox, pts[i][1] + oy]);
    right.push([pts[i][0] - ox, pts[i][1] - oy]);
  }
  return jscad.extrusions.extrudeLinear(
    { height: width },
    jscad.primitives.polygon({ points: [...right, ...left.reverse()] }),
  );
}
/**
 * The sums for curvedLeaf(), a leaf printed curved: its stiffness (N/mm), how far it may bend each way, and the
 * strain its curve puts in as printed.
 * @param {Leaf & { rise: number }} p length: the chord, root to tip; rise: the arc's bow off it, at most half the
 *   length (a half circle): more is refused (`flexure.geometry`, field `rise`)
 * @param {Material} m
 * @returns {Model & { range: (strain: number) => [number, number], preset: number }} travel and strain from the curved
 *   rest, either way; range(strain): how far it may go each way, [toward straight, further curled]; preset: the strain
 *   the curvature already puts in as printed (t / 2ρ), to add to the bending strain when the limit is tight
 */
export function curvedLeafModel(p, m) {
  m = need('curvedLeafModel', p, m, ['length', 'thickness', 'width', 'rise']);
  arcRise('curvedLeafModel', p);
  const { length: L, thickness: t, width: w, rise: s } = p;
  const straight = leafModel({ length: L, thickness: t, width: w }, m),
    rho = (L * L + 4 * s * s) / (8 * s);
  return { ...straight, preset: t / (2 * rho), range: (e) => [-straight.travel(e), straight.travel(e)] };
}

/**
 * A contact-aided leaf: a cantilever with a stop partway along it, a gap off the beam, so it bends freely until the
 * beam touches the stop and then bends from the stop on, stiffer. Two rates in one spring: the first the leaf's,
 * the second a shorter leaf's (from the stop to the tip, with the root part held), and the tip travel where they
 * meet from the cantilever's shape: the beam at the stop drops g when the tip has moved g × 2L³ / (3La² − a³).
 * @param {Leaf & { stop: number, gap: number, post?: number }} p stop: how far the stop reaches from the root along x
 *   (a), as a bar beside the beam; gap: between the beam and the stop at rest (g); post: the bar's thickness (default 3)
 */
export function contactLeaf(p) {
  need('contactLeaf', p, ['length', 'thickness', 'width', 'stop', 'gap']);
  const { length, thickness: t, width, stop: a, gap: g, post = 3 } = p;
  const b = Math.max(3, 2 * t),
    y = t / 2 + g + post / 2; // the stop: a bar beside the beam from the root to a, a gap off it; the beam meets its far end first
  return union(
    block(-b / 2, 0, width / 2, [b, 2 * y + post, width]),
    leaf({ length, thickness: t, width }),
    block(a / 2, y, width / 2, [a, post, width]),
  );
}
/**
 * The sums for contactLeaf(), a leaf that meets a stop part way and stiffens: its stiffness before and after, where
 * it meets the stop, and its force along the way.
 * @param {Leaf & { stop: number, gap: number }} p @param {Material} m
 * @returns {Model & { first: number, second: number, contact: number, force: (travel: number) => number }}
 *   first, second: the stiffness before and after contact (N/mm); contact: the tip travel where the beam meets the
 *   stop; stiffness: the first; force(travel): along the curve; strain(travel): at the root before contact, at the
 *   stop after
 */
export function contactLeafModel(p, m) {
  m = need('contactLeafModel', p, m, ['length', 'thickness', 'width', 'stop', 'gap']);
  const { length: L, thickness: t, width: w, stop: a, gap: g } = p;
  // the stop is along the leaf, so it must end short of the tip: one past it would leave an overhang below 0
  if (!(a < L))
    refuse(
      'flexure.geometry',
      `contactLeafModel: stop (${a} mm) is how far along the leaf the stop reaches, under the length (${L} mm): a stop at or past the tip leaves nothing of the leaf to bend after contact`,
      { field: 'stop', got: a },
    );
  const one = leafModel({ length: L, thickness: t, width: w }, m),
    EI = (one.stiffness * L ** 3) / 3,
    b = L - a;
  const contact = (g * 2 * L ** 3) / (3 * L * a * a - a ** 3);
  // After contact the stop props the leaf at a (it pushes, it doesn't clamp): what more the tip takes is a cantilever
  // propped at a with an overhang b, whose tip moves P b² (3a + 4b) / 12EI. (Clamped at the stop, as it was, overstates
  // the rate by 1 + 3a/4b)
  const second = (12 * EI) / (b * b * (3 * a + 4 * b));
  const force = (d) => (d <= contact ? one.stiffness * d : one.stiffness * contact + second * (d - contact));
  // The bending moment, largest at the root or at the stop: the first load's, and the second's propped beam (its root
  // takes back half the stop's moment)
  const strain = (d) => {
    if (d <= contact) return one.strain(d);
    const P1 = one.stiffness * contact,
      P2 = second * (d - contact),
      M = Math.max(Math.abs(P1 * L - (P2 * b) / 2), (P1 + P2) * b);
    return (M * t) / (2 * EI);
  };
  const travel = (e) => {
    if (one.strain(contact) >= e) return one.travel(e);
    let lo = contact,
      hi = contact + L;
    while (strain(hi) < e) hi *= 2;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (strain(mid) < e) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const energy = (d) =>
    d <= contact
      ? (one.stiffness * d * d) / 2
      : (one.stiffness * contact * contact) / 2 +
        one.stiffness * contact * (d - contact) +
        (second * (d - contact) ** 2) / 2;
  return {
    stiffness: one.stiffness,
    first: one.stiffness,
    second,
    contact,
    force,
    energy,
    strain,
    travel,
    stress: (d) => m.E * strain(d),
  };
}

/**
 * A parallelogram four-bar with flexure pivots: two equal links from a ground bar to a coupler bar, a notch hinge at
 * each of the four corners, so the coupler moves sideways and stays parallel (a lever's worth of a parallel guide,
 * with the links' length as the travel's radius). Printed flat: the links along y, the motion along x.
 * Stiffness at the coupler 4K / L² for four hinges of rotational stiffness K and links L long; the coupler rises
 * by L(1 − cos θ) as it moves Lsin θ, and the hinges' strain is the notch hinge's at θ.
 * @param {{ link: number, apart: number, width: number, radius: number, neck: number, bar?: number }} p link: the links,
 *   hinge neck to hinge neck (L); apart: the links' spacing along x; width: up z; radius, neck: the notch hinges';
 *   bar: the ground's and coupler's thickness along y (default 6). The ground bar is centred on y = 0, the coupler
 *   above it at y = L + 2R + bar
 */
export function parallelogram(p) {
  need('parallelogram', p, ['link', 'apart', 'width', 'radius', 'neck']);
  const { link: L, apart, width, radius: R, neck: t, bar = 6 } = p;
  const y1 = bar / 2 + R,
    y2 = y1 + L,
    top = y2 + R + bar / 2,
    across = apart + t + 2 * R + 2 * bar; // the hinges' necks at y1 and y2
  const linkAt = (x) => {
    const notch = (y, side) =>
      translate([x + side * (t / 2 + R), y, width / 2], cylinder({ radius: R, height: width + 2, segments: 48 }));
    return subtract(
      block(x, top / 2, width / 2, [t + 2 * R, top, width]),
      notch(y1, 1),
      notch(y1, -1),
      notch(y2, 1),
      notch(y2, -1),
    );
  };
  return union(
    block(apart / 2, 0, width / 2, [across, bar, width]),
    block(apart / 2, top, width / 2, [across, bar, width]),
    linkAt(0),
    linkAt(apart),
  );
}
/**
 * The sums for parallelogram(), two links on notch hinges that move a coupler parallel to itself: its stiffness
 * (N/mm), and how far the coupler lifts and turns at a travel.
 * @param {{ link: number, width: number, radius: number, neck: number }} p @param {Material & { concentration?: number }} m
 * @returns {Model & { rise: (travel: number) => number, angle: (travel: number) => number }} stiffness at the coupler,
 *   N/mm; strain and travel through the hinges' angle; rise: how far the coupler lifts along y at a travel
 */
export function parallelogramModel(p, m) {
  m = need('parallelogramModel', p, m, ['link', 'width', 'radius', 'neck']);
  const { link: L, width: w, radius: R, neck: t } = p;
  const h = notchHingeModel({ radius: R, neck: t, width: w }, m),
    angle = (d) => Math.asin(Math.min(1, d / L));
  return {
    stiffness: (4 * h.stiffness) / (L * L),
    strain: (d) => h.strain(angle(d)),
    travel: (e) => L * Math.sin(h.angle(e)),
    stress: (d) => m.E * h.strain(angle(d)),
    rise: (d) => L * (1 - Math.cos(angle(d))),
    angle,
  };
}

/**
 * Tweezers: two arms joined at a leaf spring, their jaws apart at rest; squeezing the arms bends the spring and
 * closes the jaws. The simplest compliant gripper, one piece, printed flat. The spring is a leaf in the plane,
 * fixed-guided between the two arms' roots (each arm turns about its own end of the spring), so the arms close
 * through the spring's bend: a squeeze δ at the fingers moves each jaw δ × jaw / finger, and the spring's strain at a
 * closing is that of a leaf whose tip moves the squeeze.
 * @param {{ spring: number, thickness: number, width: number, arm: number, jaw?: number, open: number, bar?: number }} p
 *   spring: the leaf's length along y, between the arms' roots; thickness: the leaf's; width: up z; arm: the arms'
 *   length along x from the spring to the jaws; jaw: the flat tips' length past the arms (default 6); open: the jaws'
 *   inner faces apart at rest; bar: the arms' thickness (default 4)
 */
export function tweezers(p) {
  need('tweezers', p, ['spring', 'thickness', 'width', 'arm', 'open']);
  const { spring: s, thickness: t, width, arm, jaw = 6, open, bar = 4 } = p;
  const parts = [block(0, 0, width / 2, [t, s + bar, width])]; // the spring, along y, standing between the arms' roots
  for (const sg of [1, -1]) {
    const y0 = sg * (s / 2 + bar / 2),
      y1 = sg * (open / 2 + bar / 2);
    parts.push(block(bar / 2 - t / 2, y0, width / 2, [bar + t, bar, width])); // the root, on the spring's end
    const dx = arm,
      dy = y1 - y0,
      len = Math.hypot(dx, dy),
      ang = Math.atan2(dy, dx);
    parts.push(
      translate(
        [bar / 2 + dx / 2, (y0 + y1) / 2, width / 2],
        jscad.transforms.rotateZ(ang, cuboid({ size: [len + bar, bar, width] })),
      ),
    ); // the arm, angled in to the jaw
    parts.push(block(bar / 2 + arm + bar / 2 + jaw / 2, y1, width / 2, [jaw + bar, bar, width])); // the jaw: a flat tip on the arm, its inner face at the opening
  }
  return union(...parts);
}
/**
 * The sums for tweezers(), two arms on a leaf spring that close their jaws when squeezed: its stiffness, the squeeze
 * that closes them, and the grip they hold with.
 * @param {{ spring: number, thickness: number, width: number, arm: number, open: number }} p @param {Material} m
 * @returns {Model & { close: number, squeeze: (closing: number) => number, grip: (squeeze: number) => number }}
 *   stiffness: at the fingers (the spring as a fixed-guided leaf, N/mm); close: the squeeze that brings the jaws
 *   together (the opening); squeeze(closing): how far to squeeze for a closing at the jaws; grip(squeeze): the force
 *   the jaws hold with for a squeeze, once closed (the arms as levers from the spring: here 1:1, so the spring's
 *   force); strain and travel through the squeeze
 */
export function tweezersModel(p, m) {
  m = need('tweezersModel', p, m, ['spring', 'thickness', 'width', 'open']);
  const { spring: s, thickness: t, width: w, open } = p;
  const leafM = fixedGuidedModel({ length: s, thickness: t, width: w }, m);
  return {
    ...leafM,
    close: open,
    squeeze: (closing) => closing,
    grip: (squeeze) => leafM.stiffness * Math.max(0, squeeze - open),
  };
}

/**
 * How a flexure prints, as findings (pass, warn, fail, in plain words): the thickness in whole extrusion lines and at
 * least two of them, the width in whole layers, the strain at its travel against the material's limit, and whether a
 * stop bounds its travel. Called as every package's printable is, printable(part, printer): what the check needs
 * beyond the printer is carried in the part.
 * @param {{ thickness: number, width: number, travel?: number, stop?: number | false, material?: Material & { name?: string }, model?: Model }} p
 *   stop: the travel a stop allows, or false for a flexure with none (a warning: its travel could exceed the
 *   material's limit); material: with strainLimit, to check the travel and the stop; model: the flexure's model
 *   (leafModel and the others), whose strain and travel they are checked by
 * @param {{ line: number, layer: number, wall_min?: number }} printer
 * @param {Material & { name?: string }} [material] the old form, kept for one release: give it in the part instead
 * @param {Model} [model] the old form, kept for one release: give it in the part instead
 * @returns {import('./finding-type.mjs').Finding[]}
 */
export function printable(p, printer, material = p?.material, model = p?.model) {
  // its thickness and width checked as sizes (its stop may be false, for a flexure with none, so it is left out)
  need('printable', p && typeof p === 'object' ? { thickness: p.thickness, width: p.width } : p, [
    'thickness',
    'width',
  ]);
  const { thickness: t, width: w, travel, stop } = p;
  if (material != null) materialOf('printable', material, { optional: true, modulus: false });
  const out = [],
    f = (level, text, code) => out.push({ level, text, code });
  const { wall } = printerOf('printable', printer),
    lines = t / printer.line,
    whole = Math.abs(lines - Math.round(lines)) < 0.05,
    least = wall / printer.line;
  if (lines < least - 0.05)
    f(
      'fail',
      `${t} mm thick is under ${least} lines of ${printer.line} mm: too thin to print as a wall`,
      'flexure.thin',
    );
  else if (!whole)
    f(
      'warn',
      `${t} mm thick is ${lines.toFixed(2)} lines of ${printer.line} mm: a whole number prints as drawn (${(Math.round(lines) * printer.line).toFixed(2)} mm)`,
      'flexure.lines',
    );
  else f('pass', `${t} mm thick: ${Math.round(lines)} lines of ${printer.line} mm`, 'flexure.lines');
  const layers = w / printer.layer;
  if (Math.abs(layers - Math.round(layers)) > 0.05)
    f(
      'warn',
      `${w} mm wide is ${layers.toFixed(2)} layers of ${printer.layer} mm: a whole number prints as drawn`,
      'flexure.layers',
    );
  if (stop != null && typeof model?.travel === 'function' && material?.strainLimit != null) {
    // (a bistable beam's model is numbers: it has one travel, not a limit)
    const limit = model.travel(material.strainLimit);
    if (stop === false)
      f(
        'warn',
        `nothing stops this flexure before its limit of ${limit.toFixed(2)} mm (${(material.strainLimit * 100).toFixed(1)}% strain): add a stop (travelStop) or a rule that bounds its travel`,
        'flexure.stop',
      );
    else
      f(
        stop <= limit ? 'pass' : 'fail',
        `a stop at ${stop} mm${stop <= limit ? `, within the limit of ${limit.toFixed(2)} mm` : `: past the limit of ${limit.toFixed(2)} mm, the material fails before the stop`}`,
        'flexure.stop',
      );
  }
  if (travel != null && typeof model?.strain === 'function' && material?.strainLimit != null) {
    const e = model.strain(travel),
      limit = material.strainLimit;
    f(
      e <= limit ? 'pass' : 'fail',
      `at ${travel} mm of travel the material sees ${(e * 100).toFixed(2)}% strain${e <= limit ? ', within' : ', over'} ${material.name ?? 'its'} limit of ${(limit * 100).toFixed(1)}%${e > limit ? `: at most ${model.travel(limit).toFixed(2)} mm` : ''}`,
      'flexure.strain',
    );
  }
  return out;
}
