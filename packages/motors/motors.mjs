// Motors for printed machines: a stepper, a DC gear motor, a servo or a brushless motor as its model (what it is and
// what it does, every figure with how far to trust it and where it comes from), a solid to place in an assembly, the
// negative a part subtracts to hold it (the mount) and the bore a gear takes for its shaft. performance() answers what
// an assembly asks: at this speed, through this ratio, what torque reaches the output?
//
// Every motor is one rule set in @rulecad/rules, so its numbers are open data and live there, not here. A motor is
// drawn with its mounting face at z = 0, its shaft on the z axis at the origin, pointing up +z. Units: mm, degrees,
// N m (as data sheets give torque; performance() gives N·mm beside it, torqueNmm, the unit of every torque in the
// kit's design libraries), rpm, kg.
import jscad from '@jscad/modeling';
// (the motors, by name, each loaded when asked: await motors.load(['nema17']); catalogue.mjs, issue #509)
import { catalogue } from './catalogue.mjs';
import x1c from '@rulecad/rules/x1c.mjs';
import engagementSet from '@rulecad/rules/engagement.mjs';
import vocabulary from '@rulecad/rules/vocabulary.mjs';
import { fixingModel, threads, holeModel, hole, counterboreModel, counterbore } from '@rulecad/fixings';
import { shaftBore, SHAFT_FITS, seal } from '@rulecad/shapes';
// the small helpers shared with fixings and frames; OUT: how far fixings' cutters start outside the face they enter by,
// so a cut drawn from over the face starts where the motor's own cutters always have
import {
  r3,
  isNum,
  shown,
  near,
  mm,
  fixed,
  OUT as LIP,
  passOn,
  reason,
  refuse,
  rethrowUnloaded,
} from '@rulecad/fixings/internal';

/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
export { driver, setting, powerBudget, DRIVER_EFFICIENCY } from './drivers.mjs';
export { load, isLoaded, ruleSets } from './catalogue.mjs';

const { cuboid, cylinder, cylinderElliptic, polygon } = jscad.primitives;
const { extrudeLinear } = jscad.extrusions;
const { translate, mirrorZ } = jscad.transforms;
const booleans = { union: jscad.booleans.union, subtract: jscad.booleans.subtract };
// A solid with the seams JSCAD's booleans leave joined (shapes' seal), so Manifold and slicers read it as closed: a
// design's own ops may be JSCAD's. Anything else a design's ops give back (Manifold's is closed already) passes as it is
const closed = (g) => (jscad.geometries.geom3.isA(g) ? seal(g) : g);

// (the motors' names and their variants', from the catalogue's index: none of their sets need be loaded to be found)
const MOTORS = catalogue.names('motor');
const key = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const ALIASES = {
  ...Object.fromEntries(MOTORS.map((n) => [key(n), n])),
  byj48: '28byj48',
  '28byj': '28byj48',
  mg90: 'mg90s',
  2204: 'bldc2204',
  gimbal2204: 'bldc2204',
  n20gearmotor: 'n20',
};
for (const n of MOTORS) for (const v of catalogue.entry(n).variants ?? []) ALIASES[key(v)] = n;

/**
 * The rules this package adds to the motors' own figures, each with what it comes from.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string }>}
 */
export const DEFAULTS = {
  running: {
    value: Math.SQRT1_2,
    unit: '× holding torque',
    rule: 'A stepper moving, against holding torque: holding has both phases at full current, and a driver moving it keeps the vector the size of one phase, 1/√2 of that',
    kind: 'spec',
  },
  supply: {
    value: 24,
    unit: 'V',
    rule: "The stepper driver's supply, if you don't say: above the motor's rated volts, as a chopper drive needs, and what a printer's board runs at",
    kind: 'default',
  },
  // a shaft's bore fits, from @rulecad/shapes, where every shaft bore in the kit reads them (the same objects)
  fit: SHAFT_FITS.slide,
  press: SHAFT_FITS.press,
  grip: {
    value: 1.5,
    unit: '× shaft diameter',
    rule: 'The shortest length of bore worth trusting to drive a gear',
    kind: 'community',
  },
};
const D = (k) => DEFAULTS[k].value;
/** The types of motor the kit models, each with its torque curve in TORQUE_CURVES. */
export const MOTOR_TYPES = Object.freeze(['stepper', 'dc', 'servo', 'brushless']);
const typesSaid = `${MOTOR_TYPES.slice(0, -1).join(', ')} or ${MOTOR_TYPES.at(-1)}`;

// (field: the input's own name, where the words call it something else)
function positive(what, k, v, field = k) {
  if (!(isNum(v) && v > 0))
    refuse('motors.input', `${what}: ${k} is a number above 0 (got ${shown(v)})`, { field, got: v });
  return v;
}
// A changed figure, held to what its rule is: a number in a unit is a number above 0 (a length may be 0: a part that
// is not there), a count with no unit is a whole number of 0 or more, and a word is one of the words the rule takes
function figureFits(what, n, f) {
  const v = f.value,
    at = { field: n, got: v },
    // (type's words are checked once the model is built: the vocabulary's list holds bearings' types too)
    choice = n === 'type' ? null : vocabulary.fields[n]?.choice;
  if (f.unit != null && f.unit !== '') {
    const zero = f.unit === 'mm';
    if (!(isNum(v) && (v > 0 || (zero && v === 0))))
      refuse(
        'motors.input',
        `${what}: ${n} is a number ${zero ? '0 or above' : 'above 0'} ${f.unit} (got ${shown(v)})`,
        at,
      );
  } else if (f.unit === '') {
    if (!(Number.isInteger(v) && v >= 0))
      refuse('motors.input', `${what}: ${n} is a whole number, 0 or more (got ${shown(v)})`, at);
  } else if (typeof v !== 'string' || !v.trim())
    refuse('motors.input', `${what}: ${n} is a word (got ${shown(v)})`, at);
  else if (choice && !choice.includes(v))
    refuse('motors.input', `${what}: ${n} is one of ${choice.join(', ')} (got ${shown(v)})`, at);
  else if (/_(thread|screw)$/.test(n) && !threads().includes(v))
    refuse('motors.input', `${what}: ${n} is a thread, one of ${threads().join(', ')} (got ${shown(v)})`, at);
}
// A motor's model, or one from the catalogue by name, as fixings takes a thread by name: mountModel('nema17', ...)
// reads the same as mountModel(motorModel('nema17'), ...). A name not in the catalogue is refused as motorModel refuses it
function isModel(what, m) {
  if (typeof m === 'string') return motorModel(m);
  if (!m || m.kind !== 'motor')
    refuse('motors.kind', `${what}: give a motor's model (motorModel) or its name in the catalogue, not ${shown(m)}`, {
      field: 'm',
      got: m,
    });
  return m;
}
// The numbers of a model that a function is about to read, by part: { shaft: ['diameter'] }. A model changed by hand, or
// made from a rule set of your own with a figure left out, is refused by the first that is no number. Only what is
// read is asked for: a rule set that gives the mounting alone still makes a mount
const isPoint = (p) => Array.isArray(p) && p.length >= 2 && isNum(p[0]) && isNum(p[1]);
function reads(what, m, parts) {
  const wants = (ok, k, want, got) => {
    if (!ok)
      refuse('motors.input', `${what}: the model's ${k} is ${want}, as motorModel gives it (got ${shown(got)})`, {
        field: `m.${k}`,
        got,
      });
  };
  for (const [part, keys] of Object.entries(parts)) {
    const has = m[part];
    wants(has && typeof has === 'object', part, 'an object', has);
    for (const k of keys)
      if (k === 'centre') wants(isPoint(has.centre), 'body.centre', 'a point, [x, y]', has.centre);
      else if (k === 'holes') {
        wants(Array.isArray(has.holes), 'mount.holes', 'a list of points, [x, y]', has.holes);
        has.holes.forEach((p, i) => wants(isPoint(p), `mount.holes[${i}]`, 'a point, [x, y]', p));
      } else if (part === 'shaft' && (k === 'diameter' || (k === 'across' && has.flats)))
        wants(isNum(has[k]) && has[k] > 0, `shaft.${k}`, 'a number above 0', has[k]);
      else wants(isNum(has[k]) && has[k] >= 0, `${part}.${k}`, 'a number, 0 or more', has[k]);
  }
}
// The boolean operations a solid is drawn with: JSCAD's, or a design's own (v.ops)
function isOps(what, ops, ...names) {
  for (const k of names)
    if (typeof ops?.[k] !== 'function')
      refuse('motors.input', `${what}: ops is the design's v.ops, with its ${names.join(' and ')}, or left out`, {
        field: 'ops',
        got: ops,
      });
}

/** @returns {string[]} the names of the motors in the catalogue */
export const motors = () => [...MOTORS];

/**
 * @typedef {{ value: number | string, unit?: string, kind: string, source: string, rule?: string }} Figure
 * @typedef {{ kind: 'motor', name: string, type: 'stepper' | 'dc' | 'servo' | 'brushless', figures: Record<string, Figure>,
 *   body: { shape: string, width: number, depth: number, length: number, top: number, corner: number, centre: number[] },
 *   boss: { diameter: number, height: number, top: number }, shaft: { diameter: number, length: number, flats: number, across: number, flatLength: number, base: number, tip: number },
 *   mount: { pattern: string, spacing: number, holes: number[][], thread: string | null, depth: number, diameter: number, ear: number, earThickness: number, tab: number, tabThickness: number, side: 1 | -1 },
 *   cable: { width: number, reach: number }, mass: number, ratio: number, stepAngle: number | null, range: number | null,
 *   anchors: Record<string, { origin: number[], axis: number[] }> }} Motor
 */

// ---- motorModel's stages: the set, its figures as changed, then what is drawn from them ----

// The nearest of some names to one written: its distance (near) and the name, or undefined where there are none
const nearest = (k, names) => names.map((a) => [near(k, a), a]).sort((a, b) => a[0] - b[0])[0];
const didYouMean = (guess, name) => (guess && guess[0] <= 3 ? ` (did you mean ${name}?)` : '');

// The rule set a motor is made from, and the variant of it a maker's part number names: from the catalogue by name, or
// a set handed in
function setAndVariant(what, which) {
  let set = which,
    variant = null;
  if (typeof which === 'string') {
    const k = key(which),
      name = ALIASES[k];
    if (!name) {
      const guess = nearest(k, Object.keys(ALIASES));
      refuse(
        'motors.name',
        `${what}: no motor "${which}"${didYouMean(guess, ALIASES[guess?.[1]])}. There are: ${motors().join(', ')}. ` +
          'For another motor, hand in a rule set of your own in the same names',
        { field: 'which', got: which },
      );
    }
    set = catalogue.SETS[name]; // (refused with rules.not-loaded until it is loaded: await motors.load([name]))
    variant = Object.entries(set.variants || {}).find(([v]) => key(v) === k)?.[1] ?? null;
  }
  if (!set || typeof set !== 'object' || !set.rules)
    refuse('motors.input', `${what}: give a motor's name (${motors().join(', ')}) or a rule set, not ${shown(which)}`, {
      field: 'which',
      got: which,
    });
  return { set, variant };
}

// A set's figures, with its variant's in their place and then the ones changed, each held to what its rule is
function figuresOf(what, set, variant, change) {
  const figures = Object.fromEntries(Object.entries(set.rules).map(([n, r]) => [n, { ...r }]));
  for (const [n, value] of Object.entries(variant?.values ?? {}))
    figures[n] = { ...figures[n], value, kind: variant.kind, source: variant.source };
  for (const [n, c] of Object.entries(change)) {
    if (!figures[n]) {
      const guess = nearest(n, Object.keys(figures));
      refuse('motors.name', `${what}: ${set.name} has no figure "${n}"${didYouMean(guess, guess?.[1])}`, {
        field: n,
        got: c,
      });
    }
    figures[n] =
      typeof c === 'object' && c
        ? { ...figures[n], ...c }
        : { ...figures[n], value: c, kind: 'given', source: 'given to motorModel' };
    if (figures[n].value == null)
      refuse('motors.input', `${what}: ${n} needs a value (got ${shown(c)})`, { field: n, got: c });
    figureFits(`${what}: ${set.name}`, n, figures[n]);
  }
  return figures;
}

// The figures a model is worked out from as numbers. The ones changed are held to their rules above; a rule set of your
// own is held to this: what it gives for one of them is a number, and none but the boss's offset is below 0. (The body's
// width and depth and the shaft's diameter have to be there and above 0: motorModel asks for those itself)
const MEASURED = [
  ...['body_length', 'body_top', 'body_corner'],
  ...['boss_diameter', 'boss_height', 'boss_offset'],
  ...['shaft_length', 'shaft_flats', 'shaft_flat_across', 'shaft_flat_length'],
  ...['mount_hole_spacing', 'mount_hole_depth', 'mount_hole_diameter', 'mount_ear_radius', 'mount_ear_thickness'],
  ...['mount_tab_length', 'mount_tab_thickness', 'cable_width', 'cable_reach'],
  ...['mass', 'ratio', 'range', 'step_angle'],
];
function measuredFigures(what, set, figures) {
  for (const n of MEASURED) {
    const v = figures[n]?.value;
    if (v != null && !(isNum(v) && (v >= 0 || n === 'boss_offset')))
      refuse(
        'motors.input',
        `${what}: ${set.name}: ${n} is a number${n === 'boss_offset' ? '' : ', 0 or more'} (got ${shown(v)})`,
        { field: n, got: v },
      );
  }
}

// A gear motor with another gearbox: torque goes up with the ratio and speed down, unless you've given them too
function otherGearbox(figures, set, change) {
  if (change.ratio == null || !set.rules.ratio || !set.rules.stall_torque) return;
  const k = figures.ratio.value / set.rules.ratio.value,
    source = `scaled from its ${set.rules.ratio.value}:1 gearbox`;
  const derive = (n, as) => {
    if (change[n] == null) figures[n] = { ...figures[n], value: as(figures[n].value), kind: 'derived', source };
  };
  derive('stall_torque', (torque) => torque * k);
  derive('no_load_speed', (speed) => speed / k);
}

// The mounting holes' places about the body's centre: four at the corners of a square, or a pair across it
const mountHoles = (pattern, [cx, cy], spacing) =>
  pattern === 'square'
    ? [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => [cx + (a * spacing) / 2, cy + (b * spacing) / 2])
    : [
        [cx - spacing / 2, cy],
        [cx + spacing / 2, cy],
      ];

/**
 * A motor by name, from its rule set, or from a rule set of your own (for a motor not in the catalogue).
 * @param {string | { name?: string, rules: object }} which 'nema17', '28BYJ-48', a maker's part number listed as a
 *   variant ('17HS4401'), or your own rule set in the same names
 * @param {Record<string, number | string | Figure>} [change] a different or measured figure, by its rule's name:
 *   { body_length: 40 } or { holding_torque: { value: 0.38, kind: 'measured', source: 'hung a weight on an arm' } }.
 *   A figure with a unit must be a number above 0 (a length in mm may be 0), a count a whole number, and a word one the
 *   rule takes: anything else throws, naming the figure and the value
 * @returns {Motor}
 */
export function motorModel(which, change = {}) {
  const what = 'motorModel';
  if (change === null)
    refuse('motors.input', `${what}: change is an object, { figure: value }, or left out (got null)`, {
      field: 'change',
      got: change,
    });
  const { set, variant } = setAndVariant(what, which),
    figures = figuresOf(what, set, variant, change);
  measuredFigures(what, set, figures);
  otherGearbox(figures, set, change);
  const v = (n, fallback) => figures[n]?.value ?? fallback;
  const type = v('type');
  if (!MOTOR_TYPES.includes(type))
    refuse('motors.input', `${what}: ${set.name}: type is ${typesSaid} (got ${shown(type)})`, {
      field: 'type',
      got: type,
    });
  const shape = v('body_shape'),
    round = shape === 'round',
    width = round ? v('body_diameter') : v('body_width'),
    depth = round || shape === 'square' ? width : v('body_depth', width);
  for (const [k, x, rule] of [
    ["the body's width", width, round ? 'body_diameter' : 'body_width'],
    ["the body's depth", depth, 'body_depth'],
    ["the shaft's diameter", v('shaft_diameter'), 'shaft_diameter'],
  ])
    positive(`${what}: ${set.name}`, k, x, rule);
  const tab = v('mount_tab_length', 0),
    off = v('boss_offset', 0),
    centre = tab ? [-off, 0] : [0, -off];
  const top = v('body_top', 0),
    bossHeight = v('boss_height', 0),
    base = top ? top + bossHeight : 0,
    spacing = v('mount_hole_spacing', 0),
    pattern = v('mount_pattern');
  const holes = mountHoles(pattern, centre, spacing);
  const shaftLength = v('shaft_length'),
    tip = base + shaftLength,
    shaftFlats = v('shaft_flats', 0);
  const m = {
    kind: 'motor',
    name: set.name,
    type,
    figures,
    body: { shape, width, depth, length: v('body_length'), top, corner: v('body_corner', 0), centre },
    boss: { diameter: v('boss_diameter', 0), height: bossHeight, top: top + bossHeight },
    shaft: {
      diameter: v('shaft_diameter'),
      length: shaftLength,
      flats: shaftFlats,
      across: v('shaft_flat_across', v('shaft_diameter')),
      flatLength: v('shaft_flat_length', 0),
      base,
      tip,
    },
    mount: {
      pattern,
      spacing,
      holes,
      thread: v('mount_hole_thread', null),
      depth: v('mount_hole_depth', 0),
      diameter: v('mount_hole_diameter', 0),
      ear: v('mount_ear_radius', 0),
      earThickness: v('mount_ear_thickness', 0),
      tab,
      tabThickness: v('mount_tab_thickness', 0),
      side: type === 'servo' ? -1 : 1,
    },
    cable: { width: v('cable_width', 0), reach: v('cable_reach', 0) },
    mass: v('mass', 0),
    ratio: v('ratio', 1),
    stepAngle: null,
    range: v('range', null),
  };
  if (type === 'stepper') m.stepAngle = v('step_angle') / m.ratio;
  // Anchors an assembly places a motor by: the shaft where it leaves the motor, its tip, and the mounting face
  m.anchors = {
    face: { origin: [0, 0, 0], axis: [0, 0, 1] },
    connector: { origin: [centre[0], centre[1] + depth / 2, -m.body.length / 2], axis: [0, 1, 0] },
    shaft: { origin: [0, 0, base], axis: [0, 0, 1] },
    tip: { origin: [0, 0, tip], axis: [0, 0, 1] },
    ...(type === 'servo' ? { horn: { origin: [0, 0, tip], axis: [0, 0, 1] } } : {}),
    ...Object.fromEntries(holes.map((h, i) => [`hole${i + 1}`, { origin: [h[0], h[1], 0], axis: [0, 0, 1] }])),
  };
  return m;
}

// ---------- shapes ----------
const extrude = (height, pts) => extrudeLinear({ height }, polygon({ points: pts }));
const SEG = 48;
const disc = (d, z0, z1, at = [0, 0]) =>
  cylinder({ radius: d / 2, height: z1 - z0, center: [at[0], at[1], (z0 + z1) / 2], segments: SEG });
const box = (x0, x1, y0, y1, z0, z1) =>
  cuboid({ size: [x1 - x0, y1 - y0, z1 - z0], center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
// A shaft's section with its flats: a circle less the part past each flat, as a closed outline. Two flats: opposite,
// across = the distance between; one flat (a D): across = the distance from the flat to the far side of the shaft
function dSection(d, flats, across) {
  const r = d / 2,
    y = flats === 2 ? across / 2 : across - r,
    a0 = Math.asin(y / r),
    n = 40,
    pts = [];
  if (flats === 2) {
    for (const [from, to] of [
      [-a0, a0],
      [Math.PI - a0, Math.PI + a0],
    ])
      for (let i = 0; i <= n; i++) {
        const t = from + ((to - from) * i) / n;
        pts.push([r * Math.cos(t), r * Math.sin(t)]);
      }
    return distinctCorners(pts);
  }
  for (let i = 0; i <= n * 2; i++) {
    const t = Math.PI - a0 + ((Math.PI + 2 * a0) * i) / (n * 2);
    pts.push([r * Math.cos(t), r * Math.sin(t)]);
  } // round the far side, from one end of the flat to the other
  return distinctCorners(pts);
}
// A loop's corners with any that falls on the one before it taken out (a flat as wide as the shaft has no length, and
// a corner given twice makes an edge that faces share wrongly)
function distinctCorners(pts) {
  return pts.filter((p, i) => {
    const q = pts[(i + pts.length - 1) % pts.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9;
  });
}

// A bore that is round from z0 to z1 and has the shaft's flats from z1 to z2, drawn as one closed solid face by face
// (a union of a round and a flatted prism leaves seams, and edges where four faces meet). The round section is the
// flatted one with the circle filled back in past each flat, so the two share their corners on the round
function steppedBore(d, flats, across, z0, z1, z2) {
  const { geom3, poly3 } = jscad.geometries,
    flat = dSection(d, flats, across),
    r = d / 2,
    turn = 2 * Math.PI,
    round = [],
    lifts = [];
  const angle = ([x, y]) => Math.atan2(y, x);
  // the angle each edge of the flatted section spans: the round's edges all span the same small step, a flat far more
  const spans = flat.map((p, i) => (((angle(flat[(i + 1) % flat.length]) - angle(p)) % turn) + turn) % turn),
    step = Math.min(...spans);
  for (let i = 0; i < flat.length; i++) {
    const p = flat[i],
      q = flat[(i + 1) % flat.length],
      span = spans[i];
    round.push(p);
    // a flat: its chord from p to q, the circle past it put back, SEG corners to a whole turn (a flat narrower than half
    // a SEG step is left as it is, a chord a hair inside the circle)
    if (span > 1.5 * step && span > turn / SEG / 2) {
      const n = Math.max(2, Math.ceil(span / (turn / SEG))),
        cap = [p];
      for (let j = 1; j < n; j++) {
        const t = angle(p) + (span * j) / n;
        round.push([r * Math.cos(t), r * Math.sin(t)]);
        cap.push(round.at(-1));
      }
      lifts.push([...cap, q]);
    }
  }
  const at = (z) => (pts) => pts.map(([x, y]) => [x, y, z]);
  const sides = (loop, lo, hi) =>
    loop.map((p, i) => {
      const q = loop[(i + 1) % loop.length];
      return [
        [...p, lo],
        [...q, lo],
        [...q, hi],
        [...p, hi],
      ];
    });
  const faces = [
    at(z0)(round).reverse(),
    ...sides(round, z0, z1),
    ...lifts.map(at(z1)), // where the round stops and the flats start: the circle's segment past each flat, facing up
    ...sides(flat, z1, z2),
    at(z2)(flat),
  ];
  return geom3.create(faces.map((f) => poly3.create(f)));
}

/**
 * The motor as a solid, to be seen in an assembly: its body, boss, shaft with its flat, and its tabs or ears. It is
 * bought, not printed.
 * @param {Motor | string} m @param {{ union: Function, subtract: Function }} [ops] the design's v.ops, so Manifold can read it
 * @returns {object} a JSCAD solid
 */
export function motor(m, ops = booleans) {
  const { body, shaft } = motorParts(m, ops);
  return shaft ? closed(ops.union(body, shaft)) : body;
}

/**
 * The motor's body and its shaft as two solids (null where the bell is the output), so an assembly can let the shaft
 * turn in what it drives while the body stays checked against everything else.
 * @param {Motor | string} m @param {{ union: Function, subtract: Function }} [ops] @returns {{ body: object, shaft: object | null }}
 */
export function motorParts(m, ops = booleans) {
  m = isModel('motor', m);
  reads('motor', m, {
    body: ['width', 'depth', 'length', 'top', 'corner', 'centre'],
    boss: ['diameter', 'height'],
    shaft: ['diameter'],
    mount: ['ear', 'earThickness', 'tab', 'tabThickness', 'diameter', 'holes'],
  });
  // (a rule set with no shaft_length is drawn with no shaft)
  if (m.shaft.length) reads('motor', m, { shaft: ['length', 'flats', 'across', 'flatLength', 'base', 'tip'] });
  isOps('motor', ops, 'union', 'subtract');
  const { body, boss, shaft, mount: h } = m,
    [cx, cy] = body.centre,
    parts = [];
  const low = -body.length,
    high = body.top;
  if (body.shape === 'square') {
    const w = body.width / 2,
      c = body.corner;
    parts.push(
      translate(
        [cx, cy, low],
        extrude(body.length, [
          [-w + c, -w],
          [w - c, -w],
          [w, -w + c],
          [w, w - c],
          [w - c, w],
          [-w + c, w],
          [-w, w - c],
          [-w, -w + c],
        ]),
      ),
    );
  } else if (body.shape === 'round') parts.push(disc(body.width, low || 0, high || 0, [cx, cy]));
  else parts.push(box(cx - body.width / 2, cx + body.width / 2, cy - body.depth / 2, cy + body.depth / 2, low, high));
  if (h.ear) for (const p of h.holes) parts.push(disc(2 * h.ear, -h.earThickness, 0, p));
  if (h.ear) parts.push(box(h.holes[0][0], h.holes[1][0], cy - h.ear, cy + h.ear, -h.earThickness, 0));
  if (h.tab)
    parts.push(box(cx - h.tab / 2, cx + h.tab / 2, cy - body.depth / 2, cy + body.depth / 2, 0, h.tabThickness));
  if (boss.height) parts.push(disc(boss.diameter, high, high + boss.height));
  let solid = ops.union(parts),
    rod = null;
  if (m.type === 'brushless') solid = ops.subtract(solid, disc(shaft.diameter, low - 1, high + 1));
  else if (shaft.length) {
    if (shaft.flats && shaft.across > shaft.diameter)
      refuse(
        'motors.fit',
        `motor: ${m.name}'s shaft is ${shaft.diameter} mm across (shaft_diameter), and ${shaft.across} mm across its flat (shaft_flat_across), which is cut from it, so is no more than that: give both`,
        { field: 'm.shaft.across', got: shaft.across },
      );
    const flatFrom = shaft.flats ? shaft.tip - shaft.flatLength : shaft.tip,
      rods = [];
    if (flatFrom > shaft.base) rods.push(disc(shaft.diameter, shaft.base, flatFrom));
    if (shaft.flats)
      rods.push(
        translate(
          [0, 0, Math.max(flatFrom, shaft.base)],
          extrude(shaft.tip - Math.max(flatFrom, shaft.base), dSection(shaft.diameter, shaft.flats, shaft.across)),
        ),
      );
    rod = rods.length > 1 ? ops.union(rods) : rods[0];
  }
  if (h.holes.length && h.ear)
    solid = ops.subtract(
      solid,
      h.holes.map((p) => disc(h.diameter, -h.earThickness - 1, 1, p)),
    );
  return { body: closed(solid), shaft: rod && closed(rod) };
}

// The printer's clearances, from its rule set, with a design's own printer laid over them
function printerOf(p) {
  return {
    fit: p?.fit ?? x1c.rules.fit.value,
    holeComp: p?.hole_comp ?? x1c.rules.hole_comp.value,
    layer: p?.layer ?? x1c.rules.layer.value,
    line: p?.line ?? x1c.rules.line.value,
  };
}
// Its clearances are numbers, where it gives them
function soundPrinter(what, p) {
  for (const k of ['fit', 'hole_comp', 'layer', 'line'])
    if (p?.[k] != null && !isNum(p[k]))
      refuse('motors.input', `${what}: the printer's ${k} is a number, in mm (got ${shown(p[k])})`, {
        field: `printer.${k}`,
        got: p[k],
      });
}
const an = (thread) => `${/^(M|8-)/.test(thread) ? 'an' : 'a'} ${thread}`;
// The screw that holds a motor, from @rulecad/fixings: on the thread its holes are tapped (a stepper's face), else the
// one asked for, else the size its plain holes take. A screw asked for by its whole name ('M3x8 cap') brings its length
// and head; a thread alone ('M3') is a cap screw, its length worked out from the plate
function screwOf(what, m, said) {
  const h = m.mount,
    made = (name) => {
      try {
        return fixingModel(name, {}, { anyLength: true });
      } catch (e) {
        rethrowUnloaded(e);
        passOn(e, `${what}: ${reason(e, 'fixingModel')}`);
      }
    };
  if (said != null && (typeof said !== 'string' || !said.trim()))
    refuse(
      'motors.input',
      `${what}: screw is a screw's name ('M3', or 'M3x8 cap' with its length and head), not ${shown(said)}`,
      { field: 'screw', got: said },
    );
  const asked = said == null ? null : made(said);
  if (asked && asked.item !== 'thread' && asked.item !== 'screw')
    refuse(
      'motors.input',
      `${what}: screw is a screw's name ('M3', or 'M3x8 cap' with its length and head), and "${said}" is ${asked.item === 'insert' ? 'an' : 'a'} ${asked.item}`,
      { field: 'screw', got: said },
    );
  const thread = h.thread ?? asked?.thread ?? (h.diameter >= 4 ? 'M4' : h.diameter >= 3 ? 'M3' : 'M2');
  if (h.thread && asked && asked.thread !== h.thread)
    refuse(
      'motors.fit',
      `${what}: ${m.name}'s holes are tapped ${h.thread} (${m.name}.mount_hole_thread), so ${an(asked.thread)} screw does not go in them: give ${h.thread}, or leave screw out`,
      { field: 'screw', got: said },
    );
  if (!threads().includes(thread))
    refuse('motors.name', `${what}: no screw "${thread}" (${threads().join(', ')})`, {
      field: 'mount_hole_thread',
      got: thread,
    });
  return asked?.item === 'screw' ? asked : made(`${thread} cap`);
}
// The engagement rule a screw in a motor's tapped hole is held to: the least any metal is given, as the motor's own
// thread is metal and its depth is the maker's
const LEAST = engagementSet.rules.steel;

// How the mount prints (mount.printable): the pose it is drawn for, and whether anything in it needs supports there.
// sunk: the screw heads are counterbored; pocket: the boss's pocket, where the motor has a boss; seat: outer face
// down, how deep a counterbore goes with its 45° cone, and the plate it has to fit in
function printPose(f, m, { pose, roof, recess, sunk, pocket, inShaft, plate, seat }) {
  const { body } = m;
  if (m.mount.side === -1) {
    f(
      'pass',
      `prints with either face on the bed: the slot for the body and the screws' holes go straight through`,
      'mount.printable',
      { values: { pose } },
    );
    return;
  }
  if (pose === 'outside') {
    const drawn = `drawn to print with its outer face on the bed and the motor's face up (pose: 'outside')`;
    if (seat && seat.deep > plate + 1e-9) {
      // fixings' counterbore going up from the bed ends in a cone: with the head's height it has to fit in the plate
      f(
        'fail',
        `${drawn}, each counterbore ends in a 45° cone, so that nothing spans: the head's ${seat.head} mm and the ` +
          `cone's ${seat.cone} mm go ${seat.deep} mm into a plate ${plate} mm thick, which is more than there is. ` +
          `Make the plate at least ${seat.deep} mm thick at the screws, leave the counterbores out, or print it ` +
          `with the motor's face on the bed (pose: 'motor'), where the counterbores open upward`,
        'mount.printable',
        { values: { pose, plate, seat: seat.deep } },
      );
      return;
    }
    f(
      'pass',
      `${drawn}: ` +
        (pocket ? "the boss's pocket opens upward" : 'the shaft hole goes straight through') +
        (recess ? ', as does the recess for the body' : '') +
        (sunk ? ", and the screw heads' counterbores end in 45° cones, the heads bearing on the cones' rims" : '') +
        ': nothing spans',
      'mount.printable',
      { values: { pose } },
    );
    return;
  }
  const said =
    `drawn to print with the motor's face on the bed (pose: 'motor'): ` +
    (roof
      ? `the boss's pocket ends in a 45° cone ${roof.rise} mm high, ` +
        (roof.through ? `running out of the far face ${roof.top} mm across` : 'closing on the shaft hole')
      : pocket
        ? inShaft
          ? "the shaft's hole is as wide as the boss's pocket, so nothing is over it"
          : "the boss's pocket goes right through the plate, so nothing is over it"
        : 'there is no boss pocket to roof') +
    (sunk ? ", and the screw heads' counterbores open upward" : '');
  if (recess) {
    const span = r3(Math.min(body.width, body.depth || body.width));
    f(
      'warn',
      `${said}; but the recess for the body opens onto the bed and its roof spans about ${span} mm with nothing ` +
        `under it, so it needs supports: print the part with its outer face on the bed (pose: 'outside')`,
      'mount.printable',
      { values: { pose, span } },
    );
  } else f('pass', `${said}: nothing spans`, 'mount.printable', { values: { pose } });
}

// mount.screw's words where the screw is longer than the plate and the motor's thread together
const bottomsSays = (thread, length, thickest) =>
  `an ${thread} × ${length} would bottom out in the motor's ${thickest} mm of thread`;
// mount.plate's words where the plate is thinner than one and a half of the screws' diameters (thinnest)
const thinPlateSays = (plate, thread, thinnest) =>
  `a ${plate} mm plate is thin for ${thread} screws: at least ${thinnest} mm, or the head pulls through`;
// mount.plate's words where the boss's pocket is as deep as the plate or deeper
const pocketSays = (plate, pocketDepth) =>
  `the plate is ${plate} mm thick and the boss's pocket ${pocketDepth} mm deep: it needs to be thicker than that, ` +
  `or it's only a hole`;
// The numbers of mount.engagement: the thread the screws engage past the plate, up to the depth the motor is tapped;
// the least one diameter asks (engagement.steel); whether they reach the thread at all; and the longest length sold
// that would engage enough and stop short of the thread's end
function engagementSums(m, fx, { under, thickest, screwLength, count }) {
  const least = +(LEAST.value * fx.major).toFixed(3),
    lengths = fx.figures.lengths?.value ?? [];
  return {
    engaged: +Math.max(0, Math.min(screwLength - under, thickest)).toFixed(3),
    least,
    count,
    under,
    thickest,
    screwLength,
    reaches: screwLength - under > 1e-9,
    name: `${fx.thread}x${+screwLength.toFixed(3)} ${fx.head.form}`,
    form: fx.head.form,
    depthRule: `${m.name}.mount_hole_depth`,
    fits: [...lengths].reverse().find((L) => L - under <= thickest + 1e-9 && L - under >= least - 1e-9),
  };
}
// mount.engagement in words: the screws, what they engage (or that they do not reach), and what would do
function engagementSays(e, { thread, d, sunk }) {
  const { engaged, least, count: n, under, thickest, screwLength, name, depthRule, fits } = e;
  const dia = (x) => `${+x.toFixed(2)} diameter${+x.toFixed(2) === 1 ? '' : 's'}`,
    An = an(thread).replace(/^a/, 'A'),
    fix = fits
      ? ` ${An}x${fits} ${e.form} would engage ${+(fits - under).toFixed(3)} mm`
      : ` No length sold reaches ${least} mm of thread and stops short of the motor's ${thickest} mm: a ` +
        `${sunk ? 'deeper counterbore' : 'counterbore'} or a thinner plate at the screws`;
  const said = `${n} ${name} screw${n > 1 ? 's' : ''} through ${+under.toFixed(3)} mm of plate`,
    into = `engage ${engaged} mm of the motor's ${thickest} mm of ${thread} thread (${depthRule}), ${dia(engaged / d)}`;
  if (!e.reaches)
    return (
      `${said} do not reach the motor's thread: ${name} ends ` +
      (under - screwLength > 1e-9 ? `${+(under - screwLength).toFixed(3)} mm short of` : 'at') +
      ` its face.${fix}`
    );
  return engaged < least - 1e-9
    ? `${said} ${into}: less than the ${least} mm (engagement.steel, ${LEAST.value} diameter, the least any metal ` +
        `is given), so the thread strips before the screw holds.${fix}`
    : `${said} ${into}, at least the ${least} mm engagement.steel gives any metal`;
}

// ---- mountModel's stages: what is cut, how it prints, then the screws against the plate and the motor ----

// What the plate has cut in it for the motor (mm, not rounded): the boss's pocket and its depth, the shaft's hole, the
// screws' holes (a servo's are pilots, under its tabs' own) and, where the heads are sunk, their seats' width
function cutSizes(m, pr, clear, seat) {
  const { mount: h, boss, shaft } = m;
  return {
    pocket: boss.diameter ? boss.diameter + 2 * pr.fit + pr.holeComp : 0,
    pocketDepth: boss.height ? boss.height + 2 * pr.layer : 0,
    shaftHole: shaft.diameter + 2 * pr.fit + pr.holeComp + 0.4,
    holeD: m.type === 'servo' ? h.diameter - 0.4 + pr.holeComp : clear.diameter,
    head: seat ? seat.diameter : null,
  };
}

// Printed motor face down, the boss's pocket opens onto the bed: its roof is a 45° cone in to the shaft hole, or
// out of the far face where the plate is thinner than that, never a flat ring with nothing under it. A plate no
// thicker than the pocket is deep has no roof to cone: the pocket is a hole right through it (mount.plate fails). Nor
// has a pocket no wider than the shaft's hole (inShaftHole), which goes on through the plate over all of it
const inShaftHole = ({ pocket, shaftHole }) => pocket - shaftHole < 1e-3;
function roofOf(cuts, plate, pose, side) {
  const { pocket, pocketDepth, shaftHole } = cuts;
  if (!pocket || !pocketDepth || pose !== 'motor' || side !== 1 || !(plate > pocketDepth + 1e-9)) return null;
  if (inShaftHole(cuts)) return null;
  return {
    rise: r3(Math.min((pocket - shaftHole) / 2, plate - pocketDepth)),
    top: r3(Math.max(shaftHole, pocket - 2 * (plate - pocketDepth))),
    through: (pocket - shaftHole) / 2 > plate - pocketDepth + 1e-9,
  };
}

// A screw's length: through the plate, into the thread, its head sunk or not; or the one asked for
function lengthOf(fx, h, { plate, under, thickest }) {
  if (fx.length != null) return fx.length;
  return h.thread
    ? Math.floor(under + Math.min(thickest, 2.5 * fx.major))
    : Math.ceil(plate + (h.earThickness || h.tabThickness) + 2);
}

// The screw's thread in the motor's: what passes the plate, up to the depth the motor is tapped (mount.engagement).
// Gives the thread engaged, mm, or null where the motor's holes are not tapped for a screw from this side
function engagedIn(f, m, fx, { under, thickest, screwLength, sunk }) {
  if (m.mount.side !== 1 || !m.mount.thread || !(thickest > 0)) return null;
  const e = engagementSums(m, fx, { under, thickest, screwLength, count: m.mount.holes.length });
  // the verdict: a screw that does not reach the thread, or engages less than one diameter, fails
  const level = !e.reaches || e.engaged < e.least - 1e-9 ? 'fail' : 'pass';
  f(level, engagementSays(e, { thread: fx.thread, d: fx.major, sunk }), 'mount.engagement', {
    values: {
      engaged: e.engaged,
      depth: thickest,
      least: e.least,
      length: screwLength,
      under: +under.toFixed(3),
      count: e.count,
    },
    refs: { screw: e.name, rule: e.depthRule, least: 'engagement.steel', kind: LEAST.kind },
  });
  return e.engaged;
}

/**
 * What a part needs to hold a motor, as numbers: the pocket, the holes, the screws. mount() cuts it. The screws are
 * @rulecad/fixings' models, their holes and seats its clearance hole and counterbore. Where the motor's holes are
 * tapped, the screw's engagement in them is checked (mount.engagement): the length past the plate, held to the
 * motor's mount_hole_depth, against one screw diameter (engagement.steel, the least any metal is given).
 * @param {Motor | string} m
 * @param {{ plate: number, printer?: object, screw?: string, counterbore?: boolean, recess?: number, pose?: 'motor' | 'outside' }} p
 *   plate: the part's thickness at the mount (mm); printer: its fit, hole_comp, layer; screw: the screws, by a fixing's
 *   name: a thread ('M3', for a motor's plain holes; the size they take if not said) or a whole screw with its length
 *   and head ('M3x8 cap'), whose length is then checked rather than worked out; counterbore: sink the screw heads;
 *   recess: let the body into the part this far as well; pose: the face the part prints on, so that nothing in the
 *   mount needs supports (mount.printable): 'motor' (the default) the face the motor bolts to, on the bed, the boss's
 *   pocket ending in a 45° cone; 'outside' the face the screw heads are on, the counterbores ending in 45° cones
 *   (where a head's height and its cone are more than the plate, mount.printable fails and mount() refuses)
 * @returns {{ plate: number, side: 1 | -1, pose: 'motor' | 'outside', pocket: number, pocketDepth: number, roof: { rise: number, top: number, through: boolean } | null, shaftHole: number, holes: { at: number[], diameter: number }[], screw: { thread: string, name: string, clearance: number, head: number, headHeight: number, model: object }, screwLength: number, head: number | null, recess: number, engaged: number | null, printer: object, findings: object[] }}
 *   side: which side of the mounting face the plate is on, +1 above it (a motor's face against the part), -1 below it
 *   (a servo through it); roof: printed motor face down, the 45° cone over the boss's pocket: how high it rises over
 *   the pocket, and how wide it is where it stops: the shaft hole, or the plate's far face where it runs out of it
 *   (through); null where there is none to draw (no boss, the other pose, a plate no thicker than the pocket is
 *   deep, which the pocket goes right through, or a pocket no wider than the shaft's hole);
 *   screw.model: the fixing (fixingModel); engaged: the thread engaged in the motor (mm), where its holes are tapped
 */
export function mountModel(m, p) {
  const what = 'mount';
  m = isModel(what, m);
  reads(what, m, { mount: [] });
  if (!p || typeof p !== 'object')
    refuse('motors.input', `${what}: give the part's { plate } (its thickness at the mount, mm), not ${shown(p)}`, {
      field: 'p',
      got: p,
    });
  const plate = positive(what, 'plate', p.plate),
    pose = p.pose ?? 'motor',
    pr = printerOf(p.printer),
    { mount: h } = m,
    out = [],
    f = (level, text, code, extra = {}) => out.push({ level, text, code, ...extra });
  const fx = screwOf(what, m, p.screw),
    thread = fx.thread,
    d = fx.major,
    values = { fit: pr.fit, hole_comp: pr.holeComp, layer: pr.layer };
  reads(what, m, {
    boss: ['diameter', 'height'],
    shaft: ['diameter'],
    mount: ['depth', 'diameter', 'earThickness', 'tabThickness', 'holes'],
  });
  soundPrinter(what, p.printer);
  if (p.recess && !(isNum(p.recess) && p.recess > 0))
    refuse(
      'motors.input',
      `${what}: recess is how far the body goes into the part, 0 mm or more (got ${shown(p.recess)})`,
      { field: 'recess', got: p.recess },
    );
  if (p.recess) reads(what, m, { body: ['width', 'depth'] });
  const clear = holeModel(fx, { kind: 'clearance', printer: values }),
    seat = p.counterbore ? counterboreModel(fx, { printer: values }) : null;
  const screw = {
    thread,
    name: fx.name,
    clearance: clear.nominal,
    head: fx.head.across,
    headHeight: fx.head.height,
    model: fx,
  };
  const cuts = cutSizes(m, pr, clear, seat),
    { pocket, pocketDepth } = cuts;
  if (!(cuts.holeD > 0))
    refuse('motors.input', `${what}: ${m.name}'s holes are ${h.diameter} mm across, too small for a screw's pilot`, {
      field: 'm.mount.diameter',
      got: h.diameter,
    });
  if (!['motor', 'outside'].includes(pose))
    refuse(
      'motors.input',
      `${what}: pose is the face the part prints on: 'motor' (the face the motor bolts to, on the bed) or 'outside' ` +
        `(the face the screw heads are on) (got ${shown(p.pose)})`,
      { field: 'pose', got: p.pose },
    );
  const roof = roofOf(cuts, plate, pose, h.side);
  // Printed outer face down, a counterbore goes up from the bed and ends in a 45° cone (fixings' counterbore into
  // +z): the head's height and the cone together are how deep it goes into the plate
  const cone =
    seat && pose === 'outside' && h.side === 1 ? counterboreModel(fx, { printer: values, into: '+z' }).cone : 0;
  printPose(f, m, {
    pose,
    roof,
    recess: p.recess ?? 0,
    sunk: !!seat,
    pocket: pocketDepth ? pocket : 0,
    inShaft: plate > pocketDepth && inShaftHole(cuts),
    plate,
    seat: cone ? { head: screw.headHeight, cone: r3(cone), deep: r3(screw.headHeight + cone) } : null,
  });
  if (pocketDepth >= plate && m.mount.side === 1) f('fail', pocketSays(plate, pocketDepth), 'mount.plate');
  const sunk = !!p.counterbore,
    thickest = h.thread ? h.depth : 0,
    under = plate - (sunk ? screw.headHeight : 0),
    screwLength = lengthOf(fx, h, { plate, under, thickest });
  // the screw's reach past the plate against the motor's thread, and the plate against one and a half diameters
  // (the verdicts: a screw longer than both bottoms out, a thinner plate lets the head pull through; each warns)
  const bottoms = m.mount.side === 1 && h.thread && under + thickest < screwLength,
    thinnest = 1.5 * d;
  if (bottoms) f('warn', bottomsSays(thread, screwLength, thickest), 'mount.screw');
  if (plate < thinnest) f('warn', thinPlateSays(plate, thread, thinnest), 'mount.plate');
  const engaged = engagedIn(f, m, fx, { under, thickest, screwLength, sunk });
  return {
    plate,
    side: h.side,
    pose,
    pocket: r3(pocket),
    roof,
    pocketDepth: r3(pocketDepth),
    shaftHole: r3(cuts.shaftHole),
    holes: h.holes.map((at) => ({ at, diameter: r3(cuts.holeD) })),
    screw,
    screwLength,
    head: cuts.head,
    recess: p.recess ?? 0,
    engaged,
    printer: pr,
    findings: out,
  };
}

/**
 * The negative a part subtracts to hold a motor. For most motors the plate sits on the mounting face, on the shaft's
 * side (z from 0 to plate); a servo's plate is under its tabs, with the body through a slot (z from -plate to 0). The
 * part goes where the motor's mounting face is. The screws' holes and their counterbores are @rulecad/fixings' hole
 * and counterbore; a servo's pilots are sized from its tabs' own holes. It is drawn to print in its pose (mountModel's
 * pose, said as mount.printable) with no supports: motor face down, the boss's pocket ends in a 45° cone; outer face
 * down, each counterbore ends in one, and a plate too thin to hold a head's height and its cone is refused, with what
 * to do about it.
 * @param {Motor | string} m @param {{ plate: number, printer?: object, screw?: string, counterbore?: boolean, recess?: number, pose?: 'motor' | 'outside' }} p as mountModel
 * @param {{ union: Function, subtract: Function }} [ops] the design's v.ops
 * @returns {object} a JSCAD solid to subtract
 */
export function mount(m, p, ops = booleans) {
  m = isModel('mount', m);
  isOps('mount', ops, 'union');
  const g = mountModel(m, p);
  reads('mount', m, { body: ['centre'] });
  if (m.type === 'servo' || g.recess) reads('mount', m, { body: ['width', 'depth'] });
  if (g.recess) reads('mount', m, { cable: ['width', 'reach'] });
  const { plate, pocket, pocketDepth, shaftHole, holes, recess, printer: pr } = g,
    { body } = m,
    [cx, cy] = body.centre,
    cuts = [],
    over = 0.5;
  if (m.type === 'servo') {
    // the body through a slot, with the fit all round; the screws' pilot holes in the plate
    cuts.push(
      box(
        cx - body.width / 2 - pr.fit,
        cx + body.width / 2 + pr.fit,
        cy - body.depth / 2 - pr.fit,
        cy + body.depth / 2 + pr.fit,
        -plate - over,
        over,
      ),
    );
    for (const x of holes) cuts.push(disc(x.diameter, -plate - over, over, x.at));
    return closed(ops.union(cuts));
  }
  // outer face down, counterbores that with their cones are deeper than the plate cannot be cut: said as mountModel says it
  const stops = g.findings.find((x) => x.code === 'mount.printable' && x.level === 'fail');
  if (stops) refuse('motors.fit', `mount: ${stops.text}`, { field: 'plate', got: p.plate });
  if (pocket && pocketDepth) cuts.push(disc(pocket, -over, pocketDepth));
  if (g.roof) {
    // the pocket's 45° roof, a cone in from its rim: to the shaft hole, or out past the far face where the plate is thinner
    const R = pocket / 2,
      rise = g.roof.through ? plate + over - pocketDepth : (pocket - shaftHole) / 2;
    cuts.push(
      cylinderElliptic({
        height: rise,
        startRadius: [R, R],
        endRadius: [R - rise, R - rise],
        center: [0, 0, pocketDepth + rise / 2],
        segments: SEG,
      }),
    );
  }
  cuts.push(disc(shaftHole, -over, plate + over));
  // each screw's hole down through the plate, from over its top face to under the motor's, its head's seat at the top
  const values = { fit: pr.fit, hole_comp: pr.holeComp, layer: pr.layer },
    top = plate + over - LIP,
    length = plate + 2 * (over - LIP),
    fx = g.screw.model;
  if (g.head && g.screw.headHeight + over - LIP > length + 1e-9)
    refuse(
      'motors.fit',
      `mount: the plate is ${plate} mm thick, and its counterbores for ${an(g.screw.thread)} screw's head go ${g.screw.headHeight} mm deep: make the plate thicker at the screws, or leave the counterbores out`,
      { field: 'plate', got: p.plate },
    );
  for (const x of holes) {
    const at = [x.at[0], x.at[1], top],
      depth = g.screw.headHeight + over - LIP;
    cuts.push(
      !g.head
        ? hole(fx, { kind: 'clearance', printer: values, at, depth: length, into: '-z' })
        : g.pose === 'outside'
          ? // printed outer face down, the seat goes up from the bed: fixings' +z counterbore, its 45° cone over the
            // head and the hole on through the plate (thickness: no point past it), drawn upside down and turned over
            mirrorZ(
              counterbore(fx, {
                printer: values,
                at: [at[0], at[1], -top],
                depth,
                length,
                thickness: length,
                into: '+z',
              }),
            )
          : counterbore(fx, { printer: values, at, depth, length, into: '-z' }),
    );
  }
  if (recess) {
    if (body.shape === 'round') cuts.push(disc(body.width + 2 * pr.fit + pr.holeComp, -recess - over, 0, [cx, cy]));
    else
      cuts.push(
        box(
          cx - body.width / 2 - pr.fit,
          cx + body.width / 2 + pr.fit,
          cy - body.depth / 2 - pr.fit,
          cy + body.depth / 2 + pr.fit,
          -recess - over,
          0,
        ),
      );
    if (m.cable.width)
      cuts.push(
        box(
          cx - m.cable.width / 2 - pr.fit,
          cx + m.cable.width / 2 + pr.fit,
          cy - (m.cable.reach || body.depth / 2 + 8),
          cy,
          -recess - over,
          0,
        ),
      );
  }
  return closed(ops.union(cuts));
}

/**
 * A bore for the motor's shaft, as numbers, with what's wrong with it.
 * @param {Motor | string} m @param {{ depth: number, tip?: number, fit?: 'slide' | 'press', printer?: object }} p depth: the bore's
 *   length; tip: how far from the bore's mouth the shaft's tip sits (default depth; more, if the tip comes out the far side)
 * @returns {{ depth: number, diameter: number, across: number, flats: number, flatFrom: number, grip: number, findings: object[] }}
 *   flatFrom: the height in the bore where the flat starts (the shaft's tip end is at depth); below it the bore is round, so the round root of the shaft can pass
 */
export function boreModel(m, p) {
  const what = 'bore',
    given = m;
  m = isModel(what, m);
  if (!p || typeof p !== 'object')
    refuse('motors.input', `${what}: give the bore's { depth } in mm, not ${shown(p)}`, { field: 'p', got: p });
  const depth = positive(what, 'depth', p.depth),
    fit = p.fit ?? 'slide';
  if (!['slide', 'press'].includes(fit))
    refuse('motors.input', `${what}: fit is slide or press (got ${shown(fit)})`, { field: 'fit', got: fit });
  if (m.type === 'servo' || m.type === 'brushless')
    refuse(
      'motors.kind',
      `${what}: a ${m.type}'s output is ${m.type === 'servo' ? 'a spline finer than a printer draws: drive it through its horn' : 'its bell: bolt to that'}, not a bore`,
      { field: 'm', got: given },
    );
  const tip = p.tip ?? depth;
  if (!(isNum(tip) && tip > 0))
    refuse(
      'motors.input',
      `${what}: tip is how far from the bore's mouth the shaft's tip sits, above 0 (got ${shown(p.tip)})`,
      { field: 'tip', got: p.tip },
    );
  reads(what, m, { shaft: ['length', 'flats', 'flatLength', ...(m.shaft?.across == null ? ['across'] : [])] });
  const { shaft } = m;
  if (!(isNum(shaft.diameter) && shaft.diameter > 0))
    refuse('motors.input', `${what}: shaft is a size above 0 mm (got ${shaft.diameter})`, {
      field: 'm.shaft.diameter',
      got: shaft.diameter,
    });
  const pr = printerOf(p.printer),
    b = shaftBore(shaft.diameter, {
      fit,
      across: shaft.across,
      printer: { hole_comp: pr.holeComp, fit: pr.fit },
      what,
    }),
    flatFrom = Math.max(0, tip - shaft.flatLength),
    flat = Math.max(0, Math.min(depth, tip) - flatFrom);
  const out = [],
    f = (level, text, code) => out.push({ level, text, code });
  if (depth > shaft.length)
    f(
      'warn',
      `the bore is ${depth} mm deep and the shaft only ${shaft.length} mm long: the last ${+(depth - shaft.length).toFixed(2)} mm holds nothing`,
      'bore.depth',
    );
  const grip = Math.min(depth, shaft.length),
    want = shaft.flats ? Math.min(D('grip') * shaft.diameter, 0.8 * shaft.flatLength) : D('grip') * shaft.diameter;
  if (grip < want)
    f(
      'warn',
      `only ${+grip.toFixed(2)} mm of the shaft is in the bore: ${r3(want)} mm or more, or the part rocks on it`,
      'bore.grip',
    );
  if (shaft.flats && flat < 0.5 * want)
    f('warn', `only ${+flat.toFixed(2)} mm of bore meets the flat: it's the flat that turns the part`, 'bore.flat');
  if (!shaft.flats) f('warn', 'this shaft has no flat: only friction or a grub screw turns the part', 'bore.flat');
  return {
    depth,
    diameter: r3(b.diameter),
    across: r3(b.across),
    flats: shaft.flats,
    flatFrom,
    grip,
    fit,
    findings: out,
  };
}

/**
 * The bore a gear or hub takes for the motor's shaft, to subtract: round where the round of the shaft passes, with
 * the flat where the flat is. The shaft goes in from z = 0, its tip going to z = depth.
 * The bore is drawn as one closed solid, so it needs no booleans: a design's v.ops, which designs have passed as a
 * third argument, is not needed (and does no harm).
 * @param {Motor | string} m @param {{ depth: number, tip?: number, fit?: 'slide' | 'press', printer?: object }} p as boreModel
 * @returns {object} a JSCAD solid to subtract
 */
export function bore(m, p) {
  const b = boreModel(m, p),
    over = 0.5;
  if (!b.flats) return disc(b.diameter, -over, b.depth + over);
  if (!(b.flatFrom > 0))
    return translate([0, 0, -over], extrude(b.depth + 2 * over, dSection(b.diameter, b.flats, b.across)));
  // round below the flat, flatted above it: one solid
  return steppedBore(b.diameter, b.flats, b.across, -over, b.flatFrom, b.depth + over);
}

/**
 * A motor is bought, so a part list can't print one. Called as every package's printable is, printable(model,
 * printer): a motor fails on any printer, so the printer is not read. The model may be a catalogue name.
 * @param {Motor | string} m @param {object} [printer] not read: a bought motor prints on none
 * @returns {import('./finding-type.mjs').Finding[]}
 */
export function printable(m, printer) {
  m = isModel('printable', m);
  if (printer != null && typeof printer !== 'object')
    refuse(
      'motors.input',
      `printable: the printer is its figures ({ line, layer, ... }) or nothing, not ${shown(printer)}`,
      { field: 'printer', got: printer },
    );
  return [
    { level: 'fail', text: `${m.name} is a motor: it's bought and fitted, not printed`, code: 'motor.printable' },
  ];
}

// ---------- what it does ----------
// A figure's value, and note how far it is trusted
function used(m, names, rests) {
  return names.map((n) => {
    const f = m.figures[n];
    if (f == null)
      refuse('motors.figure', `performance: ${m.name} has no ${n}: give it to motorModel`, { field: n, got: f });
    if (!isNum(f.value))
      refuse('motors.input', `performance: ${m.name}'s ${n} is a number (got ${shown(f.value)})`, {
        field: n,
        got: f.value,
      });
    rests.add(f.kind);
    return f.value;
  });
}

/**
 * Each type of motor's torque at a motor speed n (rpm), the fastest it goes (limit, rpm), and how that was found (how),
 * noting in rests how far each figure it used is trusted. One entry per type (MOTOR_TYPES), so a type with none is
 * refused rather than read as another's; c holds what performance() was asked (p) and its name for messages (what).
 * @type {Readonly<Record<string, (m: Motor, n: number, c: { what: string, p: object, rests: Set<string> }) => { torque: number, limit: number, how: string }>>} */
export const TORQUE_CURVES = Object.freeze({
  stepper: (m, n, c) => (m.figures.pull_in_torque ? pullInCurve(m, n, c) : steppingCurve(m, n, c)),
  dc: (m, n, { rests }) => {
    const [stall, free] = used(m, ['stall_torque', 'no_load_speed'], rests);
    return {
      limit: free,
      torque: Math.max(0, stall * (1 - n / free)),
      how: `the straight line from ${mm(stall)} N m stalled to ${fixed(free, 0)} rpm free`,
    };
  },
  servo: (m, n, { rests }) => {
    const [stall, s60, range] = used(m, ['stall_torque', 'speed_60', 'range'], rests);
    const limit = 60 / s60 / 6; // deg per second to rpm
    return { limit, torque: stall, how: `rated stall torque, within its ${range}° at up to ${fixed(limit, 0)} rpm` };
  },
  // A brushless motor: the back voltage rises with speed, so the current the supply can push through the winding,
  // and the torque with it, falls in a straight line to nothing at its no-load speed, Kv V. Up to where that line
  // meets the rated current, the rated current caps it
  brushless: (m, n, { rests }) => {
    const [kv, I, V] = used(m, ['kv', 'rated_current', 'rated_voltage'], rests);
    const kt = 60 / (2 * Math.PI * kv),
      limit = kv * V;
    if (m.figures.resistance) {
      const [R] = used(m, ['resistance'], rests);
      return {
        limit,
        torque: Math.max(0, Math.min(kt * I, (kt * (V - n / kv)) / R)),
        how: `torque constant ${fixed(kt, 4)} N m/A (60 / 2π Kv) at up to ${I} A, the current falling with speed through its ${fixed(R, 2)} ohm winding resistance: T = Kt (V − n / Kv) / R, to nothing at ${fixed(limit, 0)} rpm`,
      };
    }
    rests.add('estimate');
    return {
      limit,
      torque: Math.max(0, kt * I * (1 - n / limit)),
      how: `torque constant ${fixed(kt, 4)} N m/A (60 / 2π Kv) at ${I} A standing, falling in a straight line to nothing at ${fixed(limit, 0)} rpm: an estimate, as it has no winding resistance (give resistance to motorModel)`,
    };
  },
});
// A geared stepper: its pull-in torque, measured at one step rate (pull_in_rate), then taken to fall in a straight
// line to nothing at the fastest it starts unloaded (step_rate); figures are at its own output
function pullInCurve(m, n, { rests }) {
  const [T, rate, step, gear] = used(m, ['pull_in_torque', 'step_rate', 'step_angle', 'ratio'], rests);
  const steps = (360 / step) * gear,
    tested = m.figures.pull_in_rate ? used(m, ['pull_in_rate'], rests)[0] : rate,
    hz = (n / 60) * steps,
    limit = (rate / steps) * 60;
  if (hz > tested) rests.add('estimate');
  return {
    limit,
    torque: hz <= tested ? T : T * Math.max(0, (rate - hz) / (rate - tested)),
    how:
      tested < rate
        ? `pull-in torque, as measured at ${fixed(tested, 0)} Hz (${fixed((tested / steps) * 60, 2)} rpm), then falling in a straight line to nothing at ${fixed(rate, 0)} Hz (${fixed(limit, 2)} rpm), an estimate`
        : `pull-in torque, to its ${fixed(limit, 2)} rpm`,
  };
}
// A stepper with no curve: flat until the windings can no longer reach full current in a step (corner speed), then
// constant power
function steppingCurve(m, n, { what, p, rests }) {
  const [hold, L, I] = used(m, ['holding_torque', 'inductance', 'rated_current'], rests),
    [step] = used(m, ['step_angle'], rests),
    V = p.supply ?? p.volts ?? D('supply');
  positive(what, 'supply', V, p.supply == null && p.volts != null ? 'volts' : 'supply');
  rests.add(DEFAULTS.running.kind);
  const fullSteps = 360 / step,
    corner = (60 * V) / (2 * (L / 1000) * I * fullSteps),
    T0 = hold * D('running');
  return {
    limit: 5 * corner,
    torque: n <= corner ? T0 : (T0 * corner) / n,
    how: `${fixed(D('running'), 2)} of holding torque, flat to ${fixed(corner, 0)} rpm at ${V} V, then falling as 1/speed (no curve for this motor: measure yours)`,
  };
}

/**
 * The torque and speed at the output, at a speed, through a ratio: what an assembly asks of its motor.
 * @param {Motor | string} m
 * @param {{ speed?: number, ratio?: number, efficiency?: number, supply?: number, volts?: number }} [p] speed: the output's, rpm (default 0, standing still);
 *   ratio: of the gears after the motor, input turns per output turn (default 1); efficiency: of those gears, 0 to 1 (default 1); supply: a stepper's driver supply, volts
 * @returns {{ output: { torque: number, torqueNmm: number, speed: number }, motor: { torque: number, torqueNmm: number, speed: number }, limit: number, ratio: number, efficiency: number, rests: string[], how: string, findings: object[] }}
 *   torque: N·m, as data sheets give it; torqueNmm: the same in N·mm, the unit of every torque in the kit's design
 *   libraries (gears' strength, flexures' models, fixings), to hand to them as it is; speed: rpm; limit: the fastest
 *   the output can go; rests: the kinds of figure the answer rests on
 */
export function performance(m, p = {}) {
  const what = 'performance';
  m = isModel(what, m);
  reads(what, m, { figures: [] });
  if (p === null)
    refuse('motors.input', `${what}: its options are an object, { speed, ratio, ... }, or left out (got null)`, {
      field: 'p',
      got: p,
    });
  const speed = p.speed ?? 0,
    ratio = p.ratio ?? 1,
    efficiency = p.efficiency ?? 1;
  if (!(isNum(speed) && speed >= 0))
    refuse('motors.input', `${what}: speed is the output's, in rpm, 0 or more (got ${shown(speed)})`, {
      field: 'speed',
      got: speed,
    });
  if (!(isNum(ratio) && ratio > 0))
    refuse('motors.input', `${what}: ratio is input turns per output turn, above 0 (got ${shown(ratio)})`, {
      field: 'ratio',
      got: ratio,
    });
  if (!(isNum(efficiency) && efficiency > 0 && efficiency <= 1))
    refuse('motors.input', `${what}: efficiency is from 0 to 1 (got ${shown(efficiency)})`, {
      field: 'efficiency',
      got: efficiency,
    });
  const n = speed * ratio,
    rests = new Set(),
    out = [],
    f = (level, text, code) => out.push({ level, text, code });
  const curve = Object.hasOwn(TORQUE_CURVES, m.type) ? TORQUE_CURVES[m.type] : null;
  if (!curve)
    refuse(
      'motors.kind',
      `${what}: ${m.name} is a ${shown(m.type)} motor, and there is no torque curve for one: give its type as ${typesSaid}`,
      { field: 'm.type', got: m.type },
    );
  const { torque, limit, how } = curve(m, n, { what, p, rests });
  if (n > limit)
    f(
      'fail',
      `${fixed(speed, 2)} rpm at the output is ${fixed(n, 1)} rpm at the motor, past its ${fixed(limit, 1)} rpm: more ratio makes it worse, less helps`,
      'motor.speed',
    );
  const motorTorque = n > limit ? 0 : torque;
  return {
    output: { torque: motorTorque * ratio * efficiency, torqueNmm: motorTorque * ratio * efficiency * 1000, speed },
    motor: { torque: motorTorque, torqueNmm: motorTorque * 1000, speed: n },
    limit: limit / ratio,
    ratio,
    efficiency,
    rests: [...rests],
    how,
    findings: out,
  };
}
