// Gears for printed parts: involute spur gears, racks and internal (ring) gears drawn from their rules, each with its
// numbers (pitch, base, tip and root diameters, tooth thickness), how a pair meshes (centre distance, ratio, contact
// ratio, the phase that puts a tooth in a gap) and how it prints. The involute relations are the standard ones (ISO 53
// and ISO 21771; Dudley, Handbook of Practical Gear Design, 1984; KHK, Gear Technical Reference); the printing rules
// are the kit's own, from the printer's line and layer.
//
// Every gear is drawn flat: its axis along z, its first tooth on +x, its face on the bed at z = 0. A spur gear printed
// this way has its teeth in the layers, where the filament is strongest, and needs no supports. Units: mm, degrees.
//
// This is the package's core: the code planetary.mjs, contact.mjs, tooth.mjs, worm.mjs and diagram.mjs build on. They
// import it, and gears.mjs gathers them all, so no module imports one that imports it back (a loop that a loader
// without cycle support, such as the JSCAD web app's, goes round until the stack runs out: issue #278). The checks on
// what it is given are in checks.mjs, which imports nothing, so planetary.mjs and worm.mjs make the same ones.
import jscad from '@jscad/modeling';
import { torqueNmm, saysTorque } from './torque.mjs';
import { isNum, shown, size, whole, between, common as checkCommon } from './checks.mjs';

const { extrudeFromSlices, slice } = jscad.extrusions;
const { mat4 } = jscad.maths;

const DEG = Math.PI / 180;
const inv = (a) => Math.tan(a) - a; // the involute function
const TAU = 2 * Math.PI;

/**
 * The defaults, each with the rule it comes from. Coefficients are times the module.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string }>}
 */
export const DEFAULTS = {
  pressureAngle: {
    value: 20,
    unit: 'deg',
    rule: 'The standard pressure angle (ISO 53): stronger teeth than 14.5°, and the one tables and cutters use',
    kind: 'spec',
  },
  addendum: {
    value: 1,
    unit: '× module',
    rule: 'Tooth height above the pitch circle (ISO 53 basic rack)',
    kind: 'spec',
  },
  dedendum: {
    value: 1.25,
    unit: '× module',
    rule: "Depth below the pitch circle: the addendum and 0.25 module of clearance under the mate's tip (ISO 53)",
    kind: 'spec',
  },
  rootFillet: {
    value: 0.38,
    unit: '× module',
    rule: 'The root fillet of the ISO 53 profile A rack: a rounded root is where a tooth stops cracking',
    kind: 'spec',
  },
  tipRound: {
    value: 0.1,
    unit: '× module',
    rule: 'A tip a printer can draw: rounded about a quarter line at module 1, so no corner is left to the slicer',
    kind: 'estimate',
  },
  backlash: {
    value: 0.15,
    unit: 'mm',
    rule: 'Play between mating teeth, split between the two: FDM gear guides give 0.1 to 0.2 mm; measure it with the sampler plate',
    kind: 'estimate',
  },
  chamfer: {
    value: 0.3,
    unit: 'mm',
    rule: "A chamfer round the bed face, so the first layer's squish (elephant's foot) doesn't widen the teeth there",
    kind: 'estimate',
  },
  efficiency: {
    value: 0.95,
    unit: 'per mesh',
    rule: 'Power a printed mesh passes on, dry: metal spur gears pass 98 to 99%, and dry plastic teeth rub more. Measure yours',
    kind: 'estimate',
  },
  module: {
    value: 0.8,
    unit: 'mm at a 0.4 mm nozzle',
    rule: 'The smallest module worth printing: twice the nozzle, so a tooth is three lines at the pitch circle',
    kind: 'estimate',
  },
  printGap: {
    value: 0.3,
    unit: 'mm',
    rule: "The gap each side between gears printed in place, in mesh, that still prints apart: the X1C's print_gap. An estimate until the fit test plate measures it; the sampler plate's gears bound on pegs printed 0.105 mm clear each side, so it is no smaller than that",
    kind: 'estimate',
  },
  helix: {
    value: 30,
    unit: 'deg',
    rule: 'The helix angle of a herringbone printed in place: steep enough that the rings cannot walk off the planets, and each half prints at 30° from the layers',
    kind: 'default',
  },
};
const D = (k) => DEFAULTS[k].value;

// ---------- refusing what isn't a gear ----------

// The checks, in checks.mjs (shared with planetary.mjs and worm.mjs): every gear's parameters with core's defaults
const common = (what, p) => checkCommon(what, p, DEFAULTS);
// A gear's width (up z), carried in its model when given, so printable(model, printer) can count its layers: the
// same width the solid (spur, helical, internal, rack) is drawn to, from the same parameters
const widthOf = (what, p) => (p?.width === undefined ? {} : { width: size(what, 'width', p.width) });

// ---------- the numbers ----------

/** @typedef {{ module: number, teeth: number, pressureAngle?: number, shift?: number, backlash?: number, addendum?: number, dedendum?: number, rootFillet?: number, tipRound?: number, width?: number }} GearSpec width: mm up z, carried in the model when given (printable counts its layers) */
/**
 * @typedef {object} GearModel
 * @property {'external' | 'internal'} kind
 * @property {number} module @property {number} teeth @property {number} pressureAngle degrees @property {number} shift times the module
 * @property {number} backlash mm, this gear's share is half
 * @property {number} pitch pitch diameter, module × teeth @property {number} base base circle diameter @property {number} tip tip diameter
 * @property {number} root root diameter @property {number} thickness tooth thickness on the pitch circle (an arc, mm), less half the backlash
 * @property {number} circularPitch π × module @property {number} basePitch π × module × cos(pressure angle)
 * @property {number} topLand the tooth's width across its tip (mm) @property {number} rootThickness the tooth's width where it meets the root (mm)
 * @property {{ pressureAngle: number, addendum: number, dedendum: number, rootFillet: number, tipRound: number }} rack the basic rack it was drawn from
 * @property {number} [width] mm up z, when the parameters gave one: printable(model, printer) counts its layers
 */

// The half-angle a tooth (or, for an internal gear, a space) takes at radius ρ, from its thickness s on the pitch circle
// of radius r: s / 2r + inv α − inv φ, where cos φ = rb / ρ. Under the base circle the flank runs straight down.
const halfAt = (s, r, rb, rho) => s / (2 * r) + inv(Math.acos(rb / r)) - inv(Math.acos(rb / Math.max(rho, rb)));

// What to change when a gear's teeth come to a point at the tip: a backlash past the usual takes from every tooth,
// and a profile shift out (in, for a ring) thins the tips; name the backlash where it is past the usual
const pointCause = (shift, backlash, thins) =>
  backlash > D('backlash')
    ? `less backlash (${backlash} mm now)${thins ? `, less profile shift (${shift} now)` : ''}`
    : `less profile shift (${shift} now)`;

/**
 * A spur gear's numbers: its circles, tooth thickness, and the limits it was checked against. Refuses a gear whose teeth
 * would be undercut (fewer than about 17 at 20°: give it a profile shift) or come to a point.
 * @param {GearSpec} p
 * @returns {GearModel}
 */
export function gearModel(p) {
  const what = 'gearModel',
    c = common(what, p),
    teeth = whole(what, 'teeth', p?.teeth, 6);
  const { module: m, pressureAngle, shift: x, backlash } = c,
    a = pressureAngle * DEG;
  // Undercut: the basic rack's tip line reaches under the base circle when z sin²α / 2 < addendum − x (a whisker of
  // slack, so 17 teeth at 20° pass, as tables have it)
  const need = c.addendum - (teeth * Math.sin(a) ** 2) / 2;
  if (x < need - 0.01) {
    throw new Error(
      `${what}: ${teeth} teeth at ${pressureAngle}° are undercut (the mate's tip would cut under the base circle, or the tooth be cut away there): give a profile shift of at least ${(Math.ceil(need * 100) / 100).toFixed(2)} (shift: ${(Math.ceil(need * 100) / 100).toFixed(2)}), or ${Math.ceil((2 * (c.addendum - x)) / Math.sin(a) ** 2 - 0.1)} teeth or more`,
    );
  }
  const r = (m * teeth) / 2,
    rb = r * Math.cos(a),
    ra = r + m * (c.addendum + x),
    rf = r - m * (c.dedendum - x);
  const s = m * (Math.PI / 2 + 2 * x * Math.tan(a)) - backlash / 2;
  if (!(s > 0))
    throw new Error(
      `${what}: a backlash of ${backlash} mm leaves no tooth (at most ${(2 * m * (Math.PI / 2 + 2 * x * Math.tan(a))).toFixed(2)} mm)`,
    );
  const tipHalf = halfAt(s, r, rb, ra);
  if (!(tipHalf > 0))
    throw new Error(
      `${what}: the teeth come to a point before the tip circle: ${pointCause(x, backlash, x > 0)}, or a smaller addendum`,
    );
  const rootHalf = halfAt(s, r, rb, Math.max(rf, rb));
  return {
    kind: 'external',
    module: m,
    teeth,
    pressureAngle,
    shift: x,
    backlash,
    helix: c.helix,
    hand: c.hand,
    herringbone: c.herringbone,
    thrust: c.herringbone ? 0 : Math.tan(c.helix * DEG),
    pitch: 2 * r,
    base: 2 * rb,
    tip: 2 * ra,
    root: 2 * rf,
    thickness: s,
    circularPitch: Math.PI * m,
    basePitch: Math.PI * m * Math.cos(a),
    topLand: 2 * ra * Math.sin(tipHalf),
    rootThickness: 2 * Math.max(rf, rb) * Math.sin(rootHalf),
    rack: { pressureAngle, addendum: c.addendum, dedendum: c.dedendum, rootFillet: c.rootFillet, tipRound: c.tipRound },
    ...widthOf(what, p),
  };
}

/**
 * An internal (ring) gear's numbers: the teeth point inwards, tip circle inside the pitch circle. Its spaces are shaped
 * as an outer gear's teeth would be. `rim` is the ring's outer diameter (default: the root diameter and six modules).
 * @param {GearSpec & { rim?: number }} p
 * @returns {GearModel & { rim: number, space: number }}
 */
export function internalModel(p) {
  const what = 'internalModel',
    c = common(what, p),
    teeth = whole(what, 'teeth', p?.teeth, 12);
  const { module: m, pressureAngle, shift: x, backlash } = c,
    a = pressureAngle * DEG;
  const r = (m * teeth) / 2,
    rb = r * Math.cos(a),
    ra = r - m * (c.addendum - x),
    rf = r + m * (c.dedendum + x);
  // the space on the pitch circle: π m minus the tooth (m (π/2 − 2x tan α)), widened by this gear's half of the backlash
  const e = m * (Math.PI / 2 + 2 * x * Math.tan(a)) + backlash / 2,
    s = Math.PI * m - e;
  if (!(s > 0)) throw new Error(`${what}: a backlash of ${backlash} mm leaves no tooth`);
  const rim = p.rim ?? 2 * rf + 6 * m;
  if (!(isNum(rim) && rim > 2 * rf + 2 * m))
    throw new Error(
      `${what}: rim is the ring's outer diameter, more than the root diameter and two modules (${(2 * rf + 2 * m).toFixed(2)} mm; got ${shown(p.rim)})`,
    );
  // An internal tooth's width at a radius is the pitch angle less the space's
  const toothHalf = (rho) => Math.PI / teeth - halfAt(e, r, rb, rho);
  if (!(toothHalf(ra) > 0))
    throw new Error(`${what}: the teeth come to a point at the tip circle: ${pointCause(x, backlash, x < 0)}`);
  return {
    kind: 'internal',
    module: m,
    teeth,
    pressureAngle,
    shift: x,
    backlash,
    helix: c.helix,
    hand: c.hand,
    herringbone: c.herringbone,
    thrust: c.herringbone ? 0 : Math.tan(c.helix * DEG),
    pitch: 2 * r,
    base: 2 * rb,
    tip: 2 * ra,
    root: 2 * rf,
    thickness: s,
    space: e,
    rim,
    circularPitch: Math.PI * m,
    basePitch: Math.PI * m * Math.cos(a),
    topLand: 2 * Math.max(ra, rb) * Math.sin(toothHalf(Math.max(ra, rb))),
    rootThickness: 2 * rf * Math.sin(toothHalf(rf)),
    rack: { pressureAngle, addendum: c.addendum, dedendum: c.dedendum, rootFillet: c.rootFillet, tipRound: c.tipRound },
    ...widthOf(what, p),
  };
}

/**
 * A rack's numbers: a gear of infinite radius, its teeth straight-flanked at the pressure angle. Its pitch line is y = 0,
 * teeth up +y, the first space centred at x = 0. `height` is how much bar there is under the roots (default 3 modules).
 * @param {GearSpec & { height?: number }} p
 */
export function rackModel(p) {
  const what = 'rackModel',
    c = common(what, p),
    teeth = whole(what, 'teeth', p?.teeth, 1);
  const { module: m, pressureAngle, backlash } = c,
    a = pressureAngle * DEG;
  if (p.shift)
    throw new Error(`${what}: a rack has no profile shift (shift the pinion instead; got ${shown(p.shift)})`);
  const height = p.height === undefined ? 3 * m : size(what, 'height', p.height);
  const s = (Math.PI * m) / 2 - backlash / 2;
  if (!(s > 0)) throw new Error(`${what}: a backlash of ${backlash} mm leaves no tooth`);
  const tipHalf = s / 2 - m * c.addendum * Math.tan(a);
  if (!(tipHalf > 0)) throw new Error(`${what}: the teeth come to a point: a smaller addendum or pressure angle`);
  return {
    kind: 'rack',
    module: m,
    teeth,
    pressureAngle,
    shift: 0,
    backlash,
    height,
    thickness: s,
    helix: c.helix,
    hand: c.hand,
    herringbone: c.herringbone,
    thrust: c.herringbone ? 0 : Math.tan(c.helix * DEG),
    length: teeth * Math.PI * m,
    tipLine: m * c.addendum,
    rootLine: -m * c.dedendum,
    circularPitch: Math.PI * m,
    basePitch: Math.PI * m * Math.cos(a),
    topLand: 2 * tipHalf,
    rootThickness: s + 2 * m * c.dedendum * Math.tan(a),
    rack: { pressureAngle, addendum: c.addendum, dedendum: c.dedendum, rootFillet: c.rootFillet, tipRound: c.tipRound },
    ...widthOf(what, p),
  };
}

// ---------- the outline ----------

// How many points each piece of a tooth gets. A solid's: as few as keep every straight edge between them within the
// tolerance of the true curve (0.01 mm unless the gear's `tolerance` says otherwise), counted once for a gear and then
// the same for every tooth and every slice, so slices loft point to point. (They were once FINE's, whatever the gear's
// size: 7,196 polygons for a 20-tooth spur of module 1, and slicing, fit, booleans and the build cache paid for them.)
// An outline in 2D (spurProfile and the others) keeps FINE's unless given a tolerance: contact() measures backlash on
// it to a hundredth of a millimetre, toothStress() grids it, and the diagrams draw it, all finer than a print needs.
const TOLERANCE = 0.01;
const FINE = { root: 3, fillet: 6, flank: 14, round: 4, tip: 3 };
// The tolerance a gear's parameters ask for: mm, from 0.001 (finer than any printer) to 0.1 (coarser shows on the
// teeth); or, given none, the default (a solid's) or null (FINE's counts: an outline's). Checked here, not with the
// shared parameters: planetary() takes a `tolerance` of its own, a ratio's.
function toleranceOf(what, p, otherwise = TOLERANCE) {
  if (p?.tolerance == null) return otherwise;
  return between(
    what,
    'tolerance',
    p.tolerance,
    0.001,
    0.1,
    ' mm (how far the drawn teeth may stray from their true curves)',
  );
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// The nearest point of the flank to c: a scan, then a golden-section search round the best
function nearest(flank, q0, q1, c) {
  let best = q0,
    bd = Infinity;
  for (let i = 0; i <= 48; i++) {
    const q = q0 + ((q1 - q0) * i) / 48,
      d = dist(flank(q), c);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  let lo = Math.max(q0, best - (q1 - q0) / 48),
    hi = Math.min(q1, best + (q1 - q0) / 48);
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 40; i++) {
    const a = hi - g * (hi - lo),
      b = lo + g * (hi - lo);
    if (dist(flank(a), c) < dist(flank(b), c)) hi = b;
    else lo = a;
  }
  const q = (lo + hi) / 2;
  return { q, d: dist(flank(q), c) };
}
// Points on an arc about c from a to b (the short way), n of them, a included and b not
function arc(c, a, b, n) {
  const r = dist(a, c),
    a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  let d = Math.atan2(b[1] - c[1], b[0] - c[0]) - a0;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return Array.from({ length: n }, (_, i) => {
    const t = a0 + (d * i) / n;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  });
}
// The parameters of n points along a curve from q0 to q1, evenly spaced along its length, q0 included and q1 not
// (each found on the curve itself, so every point lies on it)
function alongAt(curve, q0, q1, n) {
  const qs = Array.from({ length: 121 }, (_, i) => q0 + ((q1 - q0) * i) / 120),
    fine = qs.map(curve),
    at = [0];
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + dist(fine[i], fine[i - 1]));
  const total = at.at(-1),
    out = [];
  for (let k = 0, j = 0; k < n; k++) {
    const want = (total * k) / n;
    while (j < fine.length - 2 && at[j + 1] < want) j++;
    const f = (want - at[j]) / (at[j + 1] - at[j] || 1);
    out.push(qs[j] + f * (qs[j + 1] - qs[j]));
  }
  return out;
}
// n points along a curve from q0 to q1, evenly spaced along its length, q0 included and q1 not
const along = (curve, q0, q1, n) => alongAt(curve, q0, q1, n).map(curve);
// How far a point is from the straight edge a to b
function offEdge(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy,
    t = l2 > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
// The fewest points (1 or more) that draw a curve from q0 to q1 within tol: at(n) gives their parameters, q0 included
// and q1 not, and each edge between them is held to the curve at 16 places along it
function enough(curve, q0, q1, tol, at = (n) => Array.from({ length: n }, (_, i) => q0 + ((q1 - q0) * i) / n)) {
  for (let n = 1; n < 400; n++) {
    const qs = [...at(n), q1];
    let worst = 0;
    for (let i = 0; i + 1 < qs.length && worst <= tol; i++) {
      const a = curve(qs[i]),
        b = curve(qs[i + 1]);
      for (let k = 1; k < 16; k++)
        worst = Math.max(worst, offEdge(curve(qs[i] + ((qs[i + 1] - qs[i]) * k) / 16), a, b));
    }
    if (worst <= tol) return n;
  }
  return 400;
}
// A circle's arc about c from a to b (the short way), as a curve over 0 to 1
function arcCurve(c, a, b) {
  const r = dist(a, c),
    a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  let d = Math.atan2(b[1] - c[1], b[0] - c[0]) - a0;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return (t) => [c[0] + r * Math.cos(a0 + d * t), c[1] + r * Math.sin(a0 + d * t)];
}

// Half a tooth, from the middle of the space before it to the middle of its tip: the root, the fillet, the flank, the
// tip's round and the tip. The same for a gear (t an angle, levels radii) and a rack (t along x, levels heights).
// The fillet and the round are each a circle touching the flank and the root (or tip) circle; one that doesn't fit is
// made smaller until it does, and its size is reported. Each piece gets as many points as keep it within tol, unless
// counts (from the same gear drawn before, at another grow) say how many; with no tol, FINE's.
function half(g, tol = null, counts = null) {
  const fit = (want, base, sign, tMid, tooth) => {
    // the circle's centre runs along a level ρ off the base circle (sign: outward from the root, inward from the tip)
    for (let rho = want, tries = 0; ; rho *= 0.8, tries++) {
      const level = base + sign * rho;
      if (rho < 1e-4 || tries > 40) return null;
      if (level <= g.rootLevel || level >= g.tipLevel) continue;
      const tFlank = g.flankT(level),
        lim = tooth ? tFlank + (tMid - tFlank) * 0.85 : tMid + (tFlank - tMid) * 0.05;
      const d = (t) => nearest(g.flank, g.q0, g.q1, g.point(t, level)).d;
      if (d(lim) < rho) continue; // no room: smaller
      let lo = tFlank,
        hi = lim; // d(lo) ≈ 0, d(hi) ≥ rho
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (d(mid) < rho) lo = mid;
        else hi = mid;
      }
      const c = g.point(hi, level),
        n = nearest(g.flank, g.q0, g.q1, c);
      return { rho, c, q: n.q, touch: g.flank(n.q), foot: g.point(hi, base), t: hi };
    }
  };
  const root = g.fillet > 0 ? fit(g.fillet, g.rootLevel, 1, g.t0, false) : null;
  const tip = g.round > 0 ? fit(g.round, g.tipLevel, -1, 0, true) : null;
  // without a fillet (or a round), the corner itself
  const rootQ = root ? root.q : g.q0,
    tipQ = tip ? tip.q : g.q1;
  const rootFoot = root ? root.foot : g.flank(g.q0);
  const rootT = root ? root.t : g.flankT(g.rootLevel),
    tipT = tip ? tip.t : g.flankT(g.tipLevel);
  const rootCurve = (t) => g.point(t, g.rootLevel),
    tipCurve = (t) => g.point(t, g.tipLevel),
    filletCurve = root ? arcCurve(root.c, root.foot, root.touch) : null,
    roundCurve = tip ? arcCurve(tip.c, tip.touch, tip.foot) : null;
  const N =
    counts ??
    (tol == null
      ? FINE
      : {
          root: enough(rootCurve, g.t0, rootT, tol),
          fillet: root ? enough(filletCurve, 0, 1, tol) : 1,
          flank: enough(g.flank, rootQ, tipQ, tol, (n) => alongAt(g.flank, rootQ, tipQ, n)),
          round: tip ? enough(roundCurve, 0, 1, tol) : enough(g.flank, tipQ, g.q1, tol),
          tip: enough(tipCurve, tipT, 0, tol),
        });
  const pts = [
    ...Array.from({ length: N.root }, (_, i) => rootCurve(g.t0 + ((rootT - g.t0) * i) / N.root)),
    ...(root
      ? arc(root.c, root.foot, root.touch, N.fillet)
      : Array(N.fillet)
          .fill(rootFoot)
          .map((p, i) => g.flank(g.q0 + ((rootQ - g.q0) * i) / N.fillet))),
    ...along(g.flank, rootQ, tipQ, N.flank),
    ...(tip
      ? arc(tip.c, tip.touch, tip.foot, N.round)
      : Array.from({ length: N.round }, (_, i) => g.flank(tipQ + ((g.q1 - tipQ) * i) / N.round))),
    ...Array.from({ length: N.tip }, (_, i) => tipCurve(tipT + ((0 - tipT) * i) / N.tip)),
  ];
  return {
    pts,
    counts: N,
    fillet: root ? root.rho : 0,
    round: tip ? tip.rho : 0,
    wantFillet: g.fillet,
    wantRound: g.round,
  };
}

// A gear's (or an internal gear's spaces') outline: one loop, counter-clockwise, tooth 0 on +x. grow moves it outwards
// by that much along its normal (an involute's offset is the same involute, thinner by grow / rb each side). tol and
// counts: as half() takes them.
function loop({ teeth: z, thickness: s, r, rb, ra, rf, fillet, round, grow = 0, tol = null, counts = null }) {
  s += (2 * grow * r) / rb;
  ra += grow;
  rf += grow;
  fillet = Math.max(1e-3, fillet - grow);
  round = Math.max(1e-3, round + grow);
  const hAt = (rho) => halfAt(s, r, rb, rho),
    rLow = rf,
    rHigh = ra;
  const flank = (rho) => {
    const h = hAt(rho);
    return [rho * Math.cos(h), -rho * Math.sin(h)];
  };
  const h = half(
    {
      t0: -Math.PI / z,
      rootLevel: rf,
      tipLevel: ra,
      q0: rLow,
      q1: rHigh,
      flank,
      fillet,
      round,
      flankT: (rho) => -hAt(rho),
      point: (t, rho) => [rho * Math.cos(t), rho * Math.sin(t)],
    },
    tol,
    counts,
  );
  const tooth = [
    ...h.pts,
    [ra, 0],
    ...h.pts
      .slice(1)
      .reverse()
      .map(([x, y]) => [x, -y]),
  ];
  if (!Number.isInteger(z)) return { tooth, counts: h.counts, fillet: h.fillet, round: h.round };
  const out = [];
  for (let k = 0; k < z; k++) {
    const c = Math.cos((TAU * k) / z),
      sn = Math.sin((TAU * k) / z);
    for (const [x, y] of tooth) out.push([x * c - y * sn, x * sn + y * c]);
  }
  return { points: out, counts: h.counts, fillet: h.fillet, round: h.round };
}

const circle = (d, n, grow = 0) =>
  Array.from({ length: n }, (_, i) => [
    (d / 2 + grow) * Math.cos((TAU * i) / n),
    (d / 2 + grow) * Math.sin((TAU * i) / n),
  ]);
// A bore: a circle, or with a flat (a D shape) the points past the flat brought onto it. grow: outwards, into the hole.
function bore(d, flat, grow = 0) {
  const pts = circle(d, 48, grow);
  if (!flat) return pts;
  const at = d / 2 - flat + grow;
  return pts.map(([x, y]) => (x > at ? [at, y] : [x, y]));
}
const reversed = (pts) => [...pts].reverse();

/**
 * A spur gear's outline in 2D, as loops of [x, y] points (the first the outside, counter-clockwise; then holes,
 * clockwise), and the fillet and round it was drawn with (smaller than asked where the asked one didn't fit). Drawn
 * finely (30 points a half tooth) for measuring, or, given a `tolerance` (mm), with as few as keep within it of the
 * true curves, as the solids are (0.01 mm theirs unless told).
 * @param {GearSpec & { bore?: number, flat?: number, tolerance?: number }} p
 * @param {number} [grow] outwards along the outline's normal, mm (negative: inwards)
 */
export function spurProfile(p, grow = 0) {
  const { counts, ...out } = spurOutline(p, grow, toleranceOf('spurProfile', p, null));
  return out;
}
// A spur gear's outline drawn within tol, or with the counts of points an earlier drawing of it had (a solid's slices)
function spurOutline(p, grow, tol, counts = null) {
  const g = gearModel(p),
    r = g.pitch / 2,
    m = g.module;
  const l = loop({
    tol,
    counts,
    teeth: g.teeth,
    thickness: g.thickness,
    r,
    rb: g.base / 2,
    ra: g.tip / 2,
    rf: g.root / 2,
    fillet: g.rack.rootFillet * m,
    round: g.rack.tipRound * m,
    grow,
  });
  const loops = [l.points];
  if (p.bore != null) {
    size('spur', 'bore', p.bore);
    if (p.bore > g.root - 4 * m)
      throw new Error(
        `spur: a bore of ${p.bore} mm leaves under two modules of web under the teeth (at most ${(g.root - 4 * m).toFixed(2)} mm)`,
      );
    if (p.flat != null && !(size('spur', 'flat', p.flat) < p.bore / 2))
      throw new Error(`spur: flat is how deep the bore's flat cuts, under half the bore (got ${p.flat})`);
    loops.push(reversed(bore(p.bore, p.flat, -grow)));
  }
  return { loops, counts: l.counts, fillet: l.fillet, round: l.round, model: g };
}

/**
 * An internal gear's outline: the rim (counter-clockwise), then the teeth's inner outline (clockwise); drawn finely,
 * or within a `tolerance` (mm) given, as spurProfile.
 * @param {GearSpec & { rim?: number, tolerance?: number }} p @param {number} [grow]
 */
export function internalProfile(p, grow = 0) {
  const { counts, ...out } = internalOutline(p, grow, toleranceOf('internalProfile', p, null));
  return out;
}
function internalOutline(p, grow, tol, counts = null) {
  const g = internalModel(p),
    r = g.pitch / 2,
    m = g.module;
  // the spaces, drawn as an outer gear's teeth: their "tips" are the ring's roots (the ring's root fillet there), their
  // "roots" the ring's tips (its round there). Growing the ring is shrinking the spaces.
  const l = loop({
    teeth: g.teeth,
    thickness: g.space,
    r,
    rb: g.base / 2,
    ra: g.root / 2,
    rf: g.tip / 2,
    fillet: g.rack.tipRound * m,
    round: g.rack.rootFillet * m,
    grow: -grow,
    tol,
    counts,
  });
  // the ring's tooth 0 on +x: the spaces' loop has a space on +x, so turn it half a pitch
  const c = Math.cos(Math.PI / g.teeth),
    s = Math.sin(Math.PI / g.teeth),
    turned = l.points.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  return {
    loops: [circle(g.rim, 96, grow), reversed(turned)],
    counts: l.counts,
    fillet: l.round,
    round: l.fillet,
    model: g,
  };
}

/**
 * A rack's outline: one loop, counter-clockwise, its pitch line on y = 0, teeth up +y from x = 0; drawn finely, or
 * within a `tolerance` (mm) given, as spurProfile.
 * @param {GearSpec & { height?: number, tolerance?: number }} p @param {number} [grow]
 */
export function rackProfile(p, grow = 0) {
  const { counts, ...out } = rackOutline(p, grow, toleranceOf('rackProfile', p, null));
  return out;
}
function rackOutline(p, grow, tol, counts = null) {
  const g = rackModel(p),
    m = g.module,
    a = g.pressureAngle * DEG,
    pitch = Math.PI * m;
  const s = g.thickness + (2 * grow) / Math.cos(a),
    yt = g.tipLine + grow,
    yr = g.rootLine + grow;
  const w = (y) => s / 2 - y * Math.tan(a); // half the tooth's width at height y
  const flank = (y) => [-w(y), y];
  const h = half(
    {
      t0: -pitch / 2,
      rootLevel: yr,
      tipLevel: yt,
      q0: yr,
      q1: yt,
      flank,
      fillet: Math.max(1e-3, g.rack.rootFillet * m - grow),
      round: Math.max(1e-3, g.rack.tipRound * m + grow),
      flankT: (y) => -w(y),
      point: (t, y) => [t, y],
    },
    tol,
    counts,
  );
  const tooth = [
    ...h.pts,
    [0, yt],
    ...h.pts
      .slice(1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  const top = [];
  for (let k = 0; k < g.teeth; k++) for (const [x, y] of tooth) top.push([x + (k + 0.5) * pitch, y]);
  top.push([g.length, yr]);
  const bottom = yr - g.height - grow;
  return {
    loops: [[[0, bottom], [g.length, bottom], ...reversed(top)]],
    counts: h.counts,
    fillet: h.fillet,
    round: h.round,
    model: g,
  };
}

// ---------- solids ----------

// A solid from loops at heights: each slice is the loops at a height, grown (a chamfer: drawn smaller there) and turned
// (a helix), all with the same points, so the walls join point to point. Caps are triangulated with their holes.
// A twist is cut into slices few enough that each turns its outermost point no more than tol off the true helix
// between them (the straight edge from slice to slice cuts the corner by r (1 − cos ½θ)).
function loft(profile, width, { chamfer, twist, slide, scale, tol = TOLERANCE }) {
  const [bottom, top] = Array.isArray(chamfer) ? chamfer : [chamfer, 0];
  if (bottom + top >= width)
    throw new Error(`the chamfers (${bottom} and ${top} mm) are as tall as the gear (${width} mm)`);
  // heights: the chamfers' ends, and for a twist enough between that each slice keeps within tol
  const zs = [0, ...(bottom > 0 ? [bottom] : []), ...(top > 0 ? [width - top] : []), width];
  if (twist) {
    const reach = Math.max(...profile(0, 0).flatMap((pts) => pts.map((q) => Math.hypot(q[0], q[1])))),
      step = 2 * Math.acos(1 - tol / reach),
      turns = Math.abs(twist(width / 2) - twist(0)) + Math.abs(twist(width) - twist(width / 2)), // (a herringbone turns there and back)
      n = 2 * Math.ceil(turns / step / 2); // even, so a slice falls at a herringbone's apex
    for (let i = 1; i < n; i++) zs.push((width * i) / n);
  }
  if (slide) {
    const n = Math.ceil(width / 0.5);
    for (let i = 1; i < n; i++) zs.push((width * i) / n);
    zs.push(width / 2);
  }
  if (scale) for (let i = 1; i < 8; i++) zs.push((width * i) / 8); // (straight lines toward the apex: a few slices keep the caps' triangles sound)
  const heights = [...new Set(zs.map((z) => +z.toFixed(9)))].sort((x, y) => x - y);
  const slices = heights.map((z) => {
    const grow = z < bottom ? -(bottom - z) : z > width - top ? -(z - (width - top)) : 0;
    // Through the bed chamfer the teeth do not turn (or slide): turned, one flank would lean out by the chamfer and
    // the helix at once (atan(1 + tan β), 58° at a 30° helix) and sag; held, the chamfer leans 45° on every flank, as
    // a spur gear's does. Above it the teeth are where they always were, so the mesh is unchanged.
    const zt = Math.max(z, bottom);
    const loops = profile(grow, z),
      turn = twist ? twist(zt) : 0,
      k = scale ? scale(z) : 1,
      c = Math.cos(turn) * k,
      s = Math.sin(turn) * k,
      dx = slide ? slide(zt) : 0;
    const at = (p) => [p[0] * c - p[1] * s + dx, p[0] * s + p[1] * c];
    const sides = loops.flatMap((pts) => pts.map((p, i) => [at(p), at(pts[(i + 1) % pts.length])]));
    return slice.transform(mat4.fromTranslation(mat4.create(), [0, 0, z]), slice.fromSides(sides));
  });
  return extrudeFromSlices({ numberOfSlices: slices.length, repair: false, callback: (t, i) => slices[i] }, slices[0]);
}

/** @typedef {{ width: number, chamfer?: number | [number, number], bore?: number, flat?: number, tolerance?: number }} Solid width up z; chamfer at the bed face (and the top); bore and flat for a shaft; tolerance: how far (mm, default 0.01) the drawn faces may stray from the true teeth, a twisted gear's shared between its outline and its twist */

/**
 * A spur gear: the profile extruded up z, its first tooth on +x, the bed face chamfered.
 * @param {GearSpec & Solid} p
 * @returns {object} a JSCAD geom3
 */
export function spur(p) {
  const width = size('spur', 'width', p?.width),
    chamfer = chamfers('spur', p, width);
  // (refuses here, before any slicing). A twisted gear's slices share the tolerance with its twist: half each way
  const tol = toleranceOf('spur', p) / (p.helix ? 2 : 1),
    { model: g, counts } = spurOutline(p, 0, tol);
  return loft((grow) => spurOutline(p, grow, tol, counts).loops, width, { chamfer, twist: twistOf(g, width), tol });
}

// How far a helical gear's profile has turned at height z: z tan β / r, the right hand turning anticlockwise up z; a
// herringbone turns to the middle and back. Gears that mesh outside each other are of opposite hands; a pinion and its
// ring, or its rack, of the same hand.
function twistOf(g, width) {
  if (!g.helix) return null;
  const k = ((g.hand === 'left' ? -1 : 1) * Math.tan(g.helix * DEG)) / (g.pitch / 2);
  return g.herringbone ? (z) => k * Math.min(z, width - z) : (z) => k * z;
}

/** A helical gear: a spur gear's profile turned along its width by the helix angle. Meshes with one of the opposite hand. @param {GearSpec & Solid & { helix: number, hand?: 'right' | 'left' }} p */
export function helical(p) {
  if (!(p?.helix > 0))
    throw new Error(`helical: give a helix angle above 0° (got ${shown(p?.helix)}); 15° to 30° print well`);
  return spur({ ...p, herringbone: false });
}

/** A herringbone gear: helical one way to the middle of its width and back, so it pushes no thrust along its axis and stays on its shaft. Prints with no supports. @param {GearSpec & Solid & { helix?: number }} p */
export function herringbone(p) {
  return spur({ ...p, helix: p?.helix ?? 30, herringbone: true });
}

/** An internal (ring) gear, its rim round it. @param {GearSpec & Solid & { rim?: number }} p */
export function internal(p) {
  const width = size('internal', 'width', p?.width),
    chamfer = chamfers('internal', p, width);
  const tol = toleranceOf('internal', p) / (p.helix ? 2 : 1),
    { model: g, counts } = internalOutline(p, 0, tol);
  return loft((grow) => internalOutline(p, grow, tol, counts).loops, width, {
    chamfer,
    twist: twistOf(g, width),
    tol,
  });
}

/** A rack along x, its teeth up +y, its width up z. @param {GearSpec & Solid & { height?: number }} p */
export function rack(p) {
  const width = size('rack', 'width', p?.width),
    chamfer = chamfers('rack', p, width);
  const { model: g, counts } = rackOutline(p, 0, toleranceOf('rack', p));
  // a helical rack's teeth slide along it with height as its pinion's turn: z tan β, the same hand as the pinion
  const k = g.helix ? (g.hand === 'left' ? -1 : 1) * Math.tan(g.helix * DEG) : 0;
  return loft((grow) => rackOutline(p, grow, toleranceOf('rack', p), counts).loops, width, {
    chamfer,
    ...(k ? { slide: g.herringbone ? (z) => k * Math.min(z, width - z) : (z) => k * z } : {}),
  });
}

function chamfers(what, p, width) {
  const most = 0.25 * p.module,
    c = p.chamfer ?? Math.min(D('chamfer'), most),
    pair = Array.isArray(c) ? c : [c, 0]; // (the default: no more than the teeth can lose)
  if (pair.length !== 2 || !pair.every((x) => isNum(x) && x >= 0))
    throw new Error(`${what}: chamfer is a size in mm (0 or more), or [bed face, top face] (got ${shown(c)})`);
  if (pair.some((x) => x > most))
    throw new Error(`${what}: a chamfer over a quarter module (${most.toFixed(2)} mm) eats the tips: at most that`);
  if (pair[0] + pair[1] >= width)
    throw new Error(`${what}: the chamfers (${pair.join(' and ')} mm) are as tall as the gear (${width} mm)`);
  return pair;
}

// ---------- meshing ----------

// The working pressure angle of shifted gears: inv αw = inv α + 2 tan α (x1 ± x2) / (z1 ± z2), solved by Newton
function working(a, sum, zs) {
  const want = inv(a) + (2 * Math.tan(a) * sum) / zs;
  let w = a;
  for (let i = 0; i < 30; i++) w -= (inv(w) - want) / Math.tan(w) ** 2;
  return w;
}

/**
 * @typedef {object} MeshResult
 * @property {'external' | 'internal' | 'rack'} kind the second gear's kind
 * @property {number} centre the centre distance they need, mm (for a rack, the pinion's centre above its pitch line)
 * @property {number} ratio turns of the second for one of the first, negative when they turn opposite ways (for a
 *   rack, mm of rack for one turn of the pinion)
 * @property {number} contact the contact ratio, with the overlap ratio added for helical teeth given a width
 * @property {number} overlap the overlap ratio (0 for spur teeth, or with no width)
 * @property {number} thrust the axial push for each newton round the pitch circle (tan of the helix; 0 for a herringbone)
 * @property {number} pressureAngle the working pressure angle where they mesh, degrees
 * @property {number} clearance the least gap under a tip, mm
 * @property {number} backlash mm at the pitch circle
 * @property {string} text the ratio in words
 * @property {import('./finding-type.mjs').Finding[]} findings
 */
/**
 * How two gears mesh: the centre distance they need (with their profile shifts), the ratio (turns of b for one of a,
 * negative when they turn opposite ways; for a rack, mm for one turn of the pinion), the contact ratio (how many teeth
 * share the load on average: under 1 the drive jumps, under 1.2 it is rough), and findings. Give `centre` (mm) to have
 * a centre distance checked: closer than needed jams the teeth, further adds backlash.
 * Give `width` (mm, the face width) for a helical pair's overlap ratio, added to the contact ratio.
 * @param {GearModel} a @param {GearModel} b @param {{ centre?: number, width?: number }} [o]
 * @returns {MeshResult}
 */
export function mesh(a, b, { centre, width } = {}) {
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  for (const [k, g] of [
    ['a', a],
    ['b', b],
  ])
    if (!g || !['external', 'internal', 'rack'].includes(g.kind))
      throw new Error(`mesh: ${k} is a gear's model (gearModel, internalModel or rackModel), not ${shown(g)}`);
  if (a.kind !== 'external' && b.kind !== 'external')
    throw new Error(`mesh: a ${a.kind} and a ${b.kind} don't mesh: one of them is an outer gear`);
  if (b.kind === 'external' && a.kind !== 'external') return flip(mesh(b, a, { centre, width }));
  if (Math.abs(a.module - b.module) > 1e-9)
    f('fail', `modules differ (${a.module} and ${b.module} mm): teeth of different sizes don't mesh`, 'mesh.module');
  if (Math.abs(a.pressureAngle - b.pressureAngle) > 1e-9)
    f(
      'fail',
      `pressure angles differ (${a.pressureAngle}° and ${b.pressureAngle}°): the flanks don't roll on each other`,
      'mesh.pressure',
    );
  const m = a.module,
    al = a.pressureAngle * DEG,
    pb = Math.PI * m * Math.cos(al);
  // Helical teeth: the same angle, opposite hands outside each other, the same hand on a ring or a rack
  const ha = a.helix ?? 0,
    hb = b.helix ?? 0;
  if (Math.abs(ha - hb) > 1e-9)
    f('fail', `helix angles differ (${ha}° and ${hb}°): the teeth cross each other`, 'mesh.helix');
  else if (ha > 0) {
    const same = b.kind !== 'external';
    if ((a.hand === b.hand) !== same)
      f(
        'fail',
        `both are ${a.hand}-handed: ${same ? `a pinion and its ${b.kind === 'rack' ? 'rack' : 'ring'} are of the same hand` : 'outer gears that mesh are of opposite hands'}`,
        'mesh.helix',
      );
    if (!!a.herringbone !== !!b.herringbone) f('fail', 'a herringbone meshes only with a herringbone', 'mesh.helix');
  }
  if (centre !== undefined && !isNum(centre))
    throw new Error(`mesh: centre is a distance in mm (got ${shown(centre)})`);
  const ra1 = a.tip / 2,
    rb1 = a.base / 2,
    r1 = a.pitch / 2,
    rf1 = a.root / 2;
  let need,
    ratio,
    aw = al;
  if (b.kind === 'external') {
    aw = working(al, a.shift + b.shift, a.teeth + b.teeth);
    need = ((a.teeth + b.teeth) * m * Math.cos(al)) / (2 * Math.cos(aw));
    ratio = -a.teeth / b.teeth;
  } else if (b.kind === 'internal') {
    if (b.teeth <= a.teeth) throw new Error(`mesh: a ring of ${b.teeth} teeth can't hold a pinion of ${a.teeth}`);
    aw = working(al, b.shift - a.shift, b.teeth - a.teeth);
    need = ((b.teeth - a.teeth) * m * Math.cos(al)) / (2 * Math.cos(aw));
    ratio = a.teeth / b.teeth;
  } else {
    // a rack
    need = r1 + a.shift * m; // the pinion's centre above the rack's pitch line
    ratio = Math.PI * a.pitch; // mm a turn
  }
  // Everything from here is judged where the axes are: at the centre given, or else at the one they need. Apart from
  // their nominal place the gears roll on new pitch circles at a new working pressure angle, cos αw = (rb1 ± rb2) / a
  // (the line of action stays tangent to both base circles), and the path of contact, cut by the two tip circles,
  // shortens: a 20 and 40 tooth pair at module 1 has a contact ratio of 1.63 at its 30 mm and 0.74 at 31 mm. (A rack's
  // flanks keep their slope: moving the pinion off it shortens the rack's share of the path instead.)
  const at = centre ?? need,
    given = centre !== undefined && Math.abs(centre - need) > 0.005;
  let awAt = al,
    path;
  // (two outer gears closer than their base circles' radii together, or axes at or past each other, can't roll at all)
  const crowded = !(at > 0) || (b.kind === 'external' && at < rb1 + b.base / 2);
  if (b.kind === 'external') {
    awAt = Math.acos(Math.min(1, (rb1 + b.base / 2) / at));
    path = Math.sqrt(ra1 ** 2 - rb1 ** 2) + Math.sqrt((b.tip / 2) ** 2 - (b.base / 2) ** 2) - at * Math.sin(awAt);
  } else if (b.kind === 'internal') {
    const rb2 = b.base / 2,
      ra2 = Math.max(b.tip / 2, rb2); // (a ring's tip under its base circle doesn't roll)
    awAt = Math.acos(Math.min(1, (rb2 - rb1) / at));
    path = Math.sqrt(ra1 ** 2 - rb1 ** 2) - Math.sqrt(ra2 ** 2 - rb2 ** 2) + at * Math.sin(awAt);
  } else {
    path = Math.sqrt(ra1 ** 2 - rb1 ** 2) - r1 * Math.sin(al) + (m * b.rack.addendum - (at - r1)) / Math.sin(al);
  }
  let contact = path / pb;
  // the overlap ratio: how far a tooth's own twist carries the contact on across the width (εβ = b tan β / π m, each
  // half of a herringbone on its own)
  const overlap =
    ha > 0 && width !== undefined ? ((a.herringbone ? width / 2 : width) * Math.tan(ha * DEG)) / (Math.PI * m) : 0;
  if (overlap) contact += overlap;
  const sense =
    b.kind === 'rack'
      ? `${fmt(ratio)} mm of rack a turn (${fmt(ratio / 360, 4)} mm a degree)`
      : `${fmt(Math.abs(ratio), 4)} turns of the second for each turn of the first (${a.teeth}:${b.teeth}), ${ratio < 0 ? 'turning opposite ways' : 'the same way'}`;
  const where = given ? ` at the ${fmt(at, 3)} mm centre given (${fmt(need, 3)} mm is where they mesh as drawn)` : '';
  // (judged on the path across the teeth: a helical's twist carries on a contact that is there, it makes none)
  if (crowded)
    f(
      'fail',
      `the axes are too close${where || ` at ${fmt(at, 3)} mm`}: ${at > 0 ? "the gears' base circles overlap, so the teeth can't roll on each other" : 'the distance between them has to be above 0'}, and they jam: bring the axes to ${fmt(need, 3)} mm`,
      'mesh.contact',
      { contact, centre: at },
    );
  else if (!(path > 0))
    f(
      'fail',
      `the teeth don't reach each other${where || ` at ${fmt(at, 3)} mm`}: no pair ever takes up the drive, and the gears slip round: bring the axes to ${fmt(need, 3)} mm`,
      'mesh.contact',
      { contact, centre: at },
    );
  else if (contact < 1)
    f(
      'fail',
      `contact ratio ${fmt(contact)}${where}: under 1, a pair of teeth lets go before the next takes up, and the drive jumps: ${given && centre > need ? `bring the axes closer, to ${fmt(need, 3)} mm, or ` : ''}more teeth, or a longer addendum`,
      'mesh.contact',
      { contact, centre: at },
    );
  else if (contact < 1.2)
    f(
      'warn',
      `contact ratio ${fmt(contact)}${where}: under 1.2 the drive is rough, and a printed tooth's errors can make it jump`,
      'mesh.contact',
      { contact, centre: at },
    );
  else
    f(
      'pass',
      `contact ratio ${fmt(contact)}${overlap ? ` (${fmt(contact - overlap)} across the teeth and ${fmt(overlap)} along their twist)` : ''}${where}: ${fmt(contact)} pairs of teeth share the load on average`,
      'mesh.contact',
      { contact, centre: at },
    );
  // The room under each tip, where the axes are: the centre distance less one gear's tip and the other's root (for a
  // ring, its root less the pinion's far tip, and its own tips outside the pinion's roots). Profile shift pushes the
  // tips out and the gears apart by less than it pushes the tips, so a shifted pair loses the 0.25 module it was drawn
  // with: ISO 21771 and KHK shorten each tip by (x1 + x2 − y) modules, y being how far the shift moved the centre.
  // The tips are drawn full, as each gear is drawn without its mate, so this says how much to take off.
  const clear =
    b.kind === 'external'
      ? [at - ra1 - b.root / 2, at - b.tip / 2 - rf1]
      : b.kind === 'internal'
        ? [b.root / 2 - at - ra1, b.tip / 2 - at - rf1]
        : [at - ra1 - b.rootLine, at - rf1 - b.tipLine];
  const least = Math.min(...clear),
    drawn = m * (a.rack.dedendum - a.rack.addendum),
    names = [
      "the first gear's tips",
      `the ${b.kind === 'internal' ? 'ring' : b.kind === 'rack' ? 'rack' : 'second gear'}'s tips`,
    ];
  // The shortening is reckoned where the gears belong: axes set tighter than that (outer gears or a rack closer, a
  // pinion further out in its ring) want moving back, not shorter tips; at a looser centre, the room there
  const tighter = (b.kind === 'internal' ? at - need : need - at) > 0.005,
    room = tighter ? clear.map((x) => x + Math.abs(need - at)) : clear;
  const addenda = [a.rack.addendum, b.rack.addendum],
    short = room.map((x) => Math.max(0, drawn - x) / m),
    cut = short.map((k, i) => +(addenda[i] - k).toFixed(3));
  const shorten = short.some((k) => k > 1e-3)
    ? `shorten ${short.every((k) => k > 1e-3) ? "both gears' tips" : names[short[0] > 1e-3 ? 0 : 1]} to give back the ${fmt(drawn, 3)} mm of room they were drawn with (${short
        .map((k, i) => (k > 1e-3 ? `addendum: ${cut[i]} on ${i ? 'the second' : 'the first'}` : ''))
        .filter(Boolean)
        .join(', ')}), or less profile shift`
    : '';
  const advice = tighter
    ? `${b.kind === 'internal' ? `bring the pinion's axis to ${fmt(need, 3)} mm from the ring's` : b.kind === 'rack' ? `lift the pinion's axis to ${fmt(need, 3)} mm from the rack's pitch line` : `move the axes apart, to ${fmt(need, 3)} mm`}${shorten ? `, and ${shorten}` : ''}`
    : shorten || 'less profile shift';
  const worst = names[clear[0] <= clear[1] ? 0 : 1];
  if (least < 0)
    f(
      'fail',
      `${worst} reach ${fmt(-least, 3)} mm into the mate's roots${where || ` at ${fmt(at, 3)} mm`}: the teeth jam: ${advice}`,
      'mesh.tipClearance',
      { clearance: least, centre: at, addendum: cut },
    );
  else if (least < 0.1 * m)
    f(
      'warn',
      `${fmt(least, 3)} mm of room under ${worst}${where} (drawn with ${fmt(drawn, 3)}): a print that comes out a little fat rubs there: ${advice}`,
      'mesh.tipClearance',
      { clearance: least, centre: at, addendum: cut },
    );
  else
    f('pass', `${fmt(least, 3)} mm of room under the tips${where}`, 'mesh.tipClearance', {
      clearance: least,
      centre: at,
      addendum: cut,
    });
  if (b.kind === 'internal') {
    // A pinion in a ring: as a pinion tooth leaves the ring's space its tip swings out past the ring tooth's corner
    // (trochoid interference). KHK's condition (Gear Technical Reference, internal gears), which honours shift and the
    // centre: θ1 z1/z2 + inv αw − inv αa2 ≥ θ2, with θ1 = acos((ra2² − ra1² − a²) / 2a ra1) + inv αa1 − inv αw and
    // θ2 = acos((a² + ra2² − ra1²) / 2a ra2), in radians of the ring's turn. It replaces the rule of thumb that a ring
    // needs 10 teeth more than its pinion, which failed rings that clear (20 in 28) and passed shifted ones that don't.
    // KHK's other condition, involute interference, assumes a cutter's root under the pinion's base circle; the kit's
    // flanks run straight in there, and contact() tests the outlines as drawn.
    const ra2 = b.tip / 2,
      rb2 = b.base / 2,
      z = a.teeth / b.teeth;
    const k1 = (ra2 ** 2 - ra1 ** 2 - at ** 2) / (2 * at * ra1),
      k2 = (at ** 2 + ra2 ** 2 - ra1 ** 2) / (2 * at * ra2);
    if (Math.abs(k1) <= 1 && Math.abs(k2) <= 1) {
      const aa1 = Math.acos(rb1 / ra1),
        aa2 = Math.acos(rb2 / Math.max(ra2, rb2));
      const t1 = Math.acos(k1) + inv(aa1) - inv(awAt),
        t2 = Math.acos(k2);
      const margin = t1 * z + inv(awAt) - inv(aa2) - t2;
      // each tooth's share of the backlash on one flank (a quarter of each gear's), as the same angle of the ring
      const play = (a.backlash / 4 / r1) * z + b.backlash / 4 / (b.pitch / 2),
        mm = (x) => fmt(x * (b.pitch / 2), 3);
      const gap = b.teeth - a.teeth,
        values = { gap, margin: margin * (b.pitch / 2), play: play * (b.pitch / 2) };
      if (margin + play < 0)
        f(
          'fail',
          `the pinion's tips foul the ring's as they leave (${mm(-(margin + play))} mm of overlap at the ring's pitch circle, with the backlash${where}): a ring of ${gap} teeth more than its pinion is too close for these teeth: more teeth on the ring, fewer on the pinion, or shift the ring out (a positive shift)`,
          'mesh.interference',
          values,
        );
      else if (margin < 0)
        f(
          'warn',
          `the pinion's tips clear the ring's as they leave by the backlash alone (${mm(margin + play)} mm at the ring's pitch circle${where}): teeth that print a little fat foul; check the pair with contact()`,
          'mesh.interference',
          values,
        );
      else
        f(
          'pass',
          `the pinion's tips clear the ring's as they leave, by ${mm(margin)} mm at the ring's pitch circle with no backlash`,
          'mesh.interference',
          values,
        );
    }
  }
  let backlash = a.backlash / 2 + b.backlash / 2;
  if (centre !== undefined) {
    // how much looser than they need: further apart for outer gears and a rack; for a pinion in a ring, nearer the
    // ring's centre, as moving it out pushes its teeth into the ring's
    const ring = b.kind === 'internal',
      off = (ring ? -1 : 1) * (centre - need),
      by = fmt(Math.abs(centre - need), 3);
    const tight = ring
      ? `the pinion's axis is ${by} mm further from the ring's than these gears need (${fmt(need, 3)} mm)`
      : `the axes are ${by} mm closer than these gears need (${fmt(need, 3)} mm${b.kind === 'rack' ? ", centre to the rack's pitch line" : ''})`;
    const loose = ring
      ? `the pinion's axis is ${by} mm nearer the ring's than these gears need (${fmt(need, 3)} mm)`
      : `the axes are ${by} mm further apart than these gears need (${fmt(need, 3)} mm)`;
    // looser opens a gap along the line of action of 2 Δa sin αw, which is 2 Δa tan αw round the pitch circle
    const added = 2 * off * Math.tan(aw);
    backlash += added;
    // tighter eats the backlash (2 Δa tan αw of it) and the clearance under the tips (0.25 m); past either, the teeth jam
    const tipRoom =
      m *
        (Math.min(a.rack.dedendum, b.rack?.dedendum ?? a.rack.dedendum) -
          Math.max(a.rack.addendum, b.rack?.addendum ?? a.rack.addendum)) +
      off;
    if (backlash < 0 || tipRoom < 0)
      f(
        'fail',
        `${tight}: ${backlash < 0 ? `more than their ${fmt(a.backlash / 2 + b.backlash / 2, 2)} mm of backlash allows` : 'the tips reach the roots'}, and the teeth jam`,
        'mesh.centre',
        { centre, need },
      );
    else if (off < -0.005 && backlash < 0.05)
      f('warn', `${tight}: ${fmt(backlash, 3)} mm of play left, tight enough to bind as printed`, 'mesh.centre', {
        centre,
        need,
      });
    else if (backlash > 0.4)
      f('warn', `${loose}: ${fmt(backlash, 2)} mm of backlash, loose enough to knock`, 'mesh.centre', { centre, need });
    else
      f(
        'pass',
        `centre distance ${fmt(centre, 3)} mm, ${Math.abs(centre - need) > 0.005 ? `${by} mm ${centre > need ? 'further apart' : 'closer'} than the ${fmt(need, 3)} they need` : 'as they need'}: ${fmt(backlash, 2)} mm of backlash`,
        'mesh.centre',
        { centre, need },
      );
  }
  const thrust = a.herringbone || !ha ? 0 : Math.tan(ha * DEG);
  return {
    kind: b.kind,
    centre: need,
    ratio,
    contact,
    overlap,
    thrust,
    pressureAngle: awAt / DEG,
    clearance: least,
    backlash,
    text: sense,
    findings: out,
  };
}
const flip = (r) => ({ ...r, ratio: r.kind === 'rack' ? r.ratio : 1 / r.ratio });
const fmt = (x, d = 2) => String(+x.toFixed(d));

/**
 * The phase that puts a tooth in a gap: b's angle is ratio × a's angle + phase. Both gears have their first tooth at
 * their own angle 0; `angle` is the direction from a's centre to b's, in degrees, in the frame both angles are measured in.
 * For a pinion in a ring, a is the pinion. Returns degrees, in [0, 360 / b's teeth).
 * @param {GearModel} a @param {GearModel} b @param {number} [angle]
 */
export function phase(a, b, angle = 0) {
  const z1 = a.teeth,
    z2 = b.teeth,
    beta = angle * DEG,
    pitch2 = TAU / z2;
  let p;
  if (a.kind === 'external' && b.kind === 'external')
    p = beta + Math.PI - Math.PI / z2 + (z1 / z2) * beta; // a tooth on the line meets a space
  else if (a.kind === 'external' && b.kind === 'internal') {
    const g = beta + Math.PI;
    p = g - Math.PI / z2 - (z1 / z2) * g;
  } // the pinion's tooth outward, along ring to pinion
  else throw new Error('phase: give an outer gear and an outer or ring gear (for a rack, rackPhase)');
  p = ((p % pitch2) + pitch2) % pitch2;
  return p / DEG;
}

/**
 * Where a rack must stand so the pinion's teeth fall in its spaces: the rack's travel is (π × pitch diameter / 360) ×
 * the pinion's angle + this, in mm. The rack lies along x with its pitch line on y = 0 and its first space at x = 0;
 * the pinion's centre is at x = `at`, above the rack, its first tooth pointing along +x at angle 0.
 * @param {GearModel} pinion @param {number} [at] @returns {number} mm, in [0, the circular pitch)
 */
export function rackPhase(pinion, at = 0) {
  const r = pinion.pitch / 2,
    p = Math.PI * pinion.module;
  // at angle −90° the pinion's first tooth points down at the rack, and must sit over a space (spaces at x = kp): the
  // travel there, r (−π/2) + phase, is at, so the phase is at + r π/2. (With the sign the other way the rack sat half a
  // tooth out for an odd number of teeth, and right for an even one, where the error is whole pitches.)
  const s = at + r * (Math.PI / 2);
  return ((s % p) + p) % p;
}

// ---------- printing ----------

// The width a gear's model carries (gearModel({ ..., width })), a worm's its length: what printable counts in layers
const carriedWidth = (g) => (g?.kind === 'worm' ? g.length : g?.width);

/**
 * How a gear prints on a printer ({ line, layer, nozzle?, wall_min?, overhang? }): the module against the nozzle,
 * lines across a tooth at its root and its tip, the width in layers, and for helical teeth how far they lean
 * (gear.helix). Given a worm's model (wormModel), the pose it prints in and whether its thread needs supports
 * there (gear.pose). overhang: the steepest lean from upright the printer lays with no support (default 45°).
 * Findings in the kit's shape, each placed on the first tooth. Called as every package's printable is,
 * printable(model, printer): the width is the model's own (gearModel({ ..., width })), a worm's its length
 * (wormModel({ ..., length })).
 * @param {GearModel | ReturnType<typeof import('./worm.mjs').wormModel>} g
 * @param {{ line: number, layer: number, nozzle?: number, wall_min?: number, overhang?: number }} printer
 * @param {number} [width] the old form, kept for one release: the gear's width (a worm's length), when the model
 *   carries none. Give the width to the model instead.
 * @returns {import('./finding-type.mjs').Finding[]}
 */
export function printable(g, printer, width = carriedWidth(g)) {
  if (!g || !['external', 'internal', 'rack', 'worm'].includes(g.kind))
    throw new Error(
      `printable: give a gear's model (gearModel, internalModel, rackModel or wormModel), not ${shown(g)}`,
    );
  if (!printer || !(printer.line > 0) || !(printer.layer > 0))
    throw new Error(`printable: the printer needs a line and a layer above 0 mm (got ${shown(printer)})`);
  const limit = printer.overhang ?? 45;
  if (!(isNum(limit) && limit > 0 && limit < 90))
    throw new Error(
      `printable: the printer's overhang is degrees from upright, between 0 and 90 (got ${shown(limit)})`,
    );
  if (g.kind === 'worm') return wormPrintable(g, printer, width, limit);
  const out = [],
    f = (level, text, code, at) => out.push({ level, text, code, ...(at ? { at } : {}) });
  const { line, layer } = printer,
    nozzle = printer.nozzle ?? line / 1.05,
    least = printer.wall_min ?? 2 * line;
  const tipAt = g.kind === 'rack' ? [0.5 * g.circularPitch, g.tipLine, 0] : [g.tip / 2, 0, 0];
  const rootAt =
    g.kind === 'rack'
      ? [0.5 * g.circularPitch, g.rootLine, 0]
      : [(g.kind === 'internal' ? g.root : Math.max(g.root, g.base)) / 2, 0, 0];
  const floor = 2 * nozzle;
  if (g.module < floor - 1e-9)
    f(
      'fail',
      `module ${g.module} on a ${fmt(nozzle)} mm nozzle: under ${fmt(floor)} (twice the nozzle) a tooth is under three lines at its pitch circle and prints as a blob; module ${fmt(floor)} or more`,
      'gear.module',
      tipAt,
    );
  else
    f(
      'pass',
      `module ${g.module}: ${fmt(g.thickness / line, 1)} lines across a tooth at its pitch circle`,
      'gear.module',
    );
  const rootLines = g.rootThickness / line;
  if (g.rootThickness < least - 1e-9)
    f(
      'fail',
      `a tooth is ${fmt(g.rootThickness)} mm across at its root, under the thinnest wall (${fmt(least)} mm): a larger module`,
      'gear.root',
      rootAt,
    );
  else
    f(
      'pass',
      `a tooth is ${fmt(g.rootThickness)} mm across at its root, ${fmt(rootLines, 1)} lines`,
      'gear.root',
      rootAt,
    );
  if (g.topLand < line)
    f(
      'warn',
      `the tips are ${fmt(g.topLand)} mm across, under a line (${line} mm): they print as one bead, rounded off; fine for meshing, but don't count on the tip`,
      'gear.tip',
      tipAt,
    );
  if (g.helix > 0) {
    // the flank leans most at the tip: tan β_a = tan β × r_a / r
    // The bed chamfer is drawn untwisted (loft), so it leans 45° on every flank, as a spur gear's does: both must be
    // within the printer's overhang for the teeth to print with no supports
    const ra = g.kind === 'rack' ? 1 : g.tip / (g.kind === 'internal' ? g.root : g.pitch),
      lean = Math.atan(Math.tan(g.helix * DEG) * Math.max(1, ra)) / DEG,
      chamfer = 45;
    if (lean > limit)
      f(
        'warn',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips: past ${fmt(limit, 1)}° the flanks sag as they print; a smaller helix angle`,
        'gear.helix',
        tipAt,
      );
    else if (chamfer > limit + 1e-9)
      f(
        'warn',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips, but the bed chamfer leans ${chamfer}°, past the printer's ${fmt(limit, 1)}°: it sags, unless the gear is drawn with chamfer: 0`,
        'gear.helix',
        tipAt,
      );
    else
      f(
        'pass',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips, and the bed chamfer ${chamfer}°, untwisted: prints with no supports`,
        'gear.helix',
      );
    if (!g.herringbone)
      f(
        'info',
        `a helix of ${g.helix}° pushes ${fmt(Math.tan(g.helix * DEG), 2)} N along the axis for each newton it drives: hold the gear on its shaft, or make it a herringbone`,
        'gear.thrust',
      );
  }
  if (width !== undefined) {
    const layers = width / layer;
    if (Math.abs(layers - Math.round(layers)) > 0.05)
      f(
        'warn',
        `${width} mm wide is ${fmt(layers)} layers of ${layer} mm: a whole number prints as drawn`,
        'gear.layers',
      );
  }
  return out;
}

// A worm prints standing on its end, its axis up, as worm() draws it: the thread's flank that faces down is what may
// need supports. wormModel works out how far it leans as drawn (laid back to its overhang, or the rack's own flank)
function wormPrintable(w, printer, length, limit) {
  const out = [],
    f = (level, text, code, values, at) =>
      out.push({ level, text, code, ...(values ? { values } : {}), ...(at ? { at } : {}) });
  const nozzle = printer.nozzle ?? printer.line / 1.05,
    floor = 2 * nozzle,
    tipAt = [w.pitch / 2 + w.print.crest, 0, 0];
  if (w.module < floor - 1e-9)
    f(
      'fail',
      `module ${w.module} on a ${fmt(nozzle)} mm nozzle: under ${fmt(floor)} (twice the nozzle) the thread is under three lines across and prints as a blob; module ${fmt(floor)} or more`,
      'gear.module',
    );
  else
    f(
      'pass',
      `module ${w.module}: ${fmt(w.axialPitch / 2 / printer.line, 1)} lines across the thread at its pitch line`,
      'gear.module',
    );
  // the flank facing down that leans past this printer's limit, seen from below, for each mm of length: the worm may
  // have been laid back for a printer that lays more
  const { lean, crest } = w.print,
    sag = w.print.flank.reduce((s, [deg, area]) => (deg > limit + 0.5 ? s + area : s), 0),
    turn = w.hand === 'left' ? 'anticlockwise' : 'clockwise',
    values = { pose: 'standing', flanks: w.flanks, lean: +lean.toFixed(2), crest: +crest.toFixed(3), limit };
  if (lean <= limit + 0.5) {
    const laid =
      w.flanks === 'printed'
        ? `, laid back from the rack's ${fmt(90 - w.pressureAngle, 1)}° (its crest ${fmt(crest)} mm over the pitch line rather than ${fmt(w.module)})`
        : '';
    f(
      'pass',
      `prints standing on its end, its axis up: the flank of the thread that faces down leans ${fmt(lean, 1)}° from upright${laid}, so it needs no supports. ` +
        `The flank that faces up drives: turn the worm ${turn}, seen from its top end, and the wheel pushes it back toward the end that was on the bed; ` +
        (w.flanks === 'printed'
          ? 'turned the other way it drives on the laid-back flank, for light loads only'
          : 'either way drives on a full flank'),
      'gear.pose',
      values,
    );
  } else {
    const area = length > 0 ? sag * length : null;
    f(
      'warn',
      `printed standing on its end, the flank of the thread that faces down leans ${fmt(lean, 1)}° from upright, past the ${fmt(limit, 1)}° the printer lays with no support: ` +
        `${area === null ? `about ${fmt(sag, 1)} mm² of it for each mm of length` : `about ${fmt(area, 0)} mm² of it`}, seen from below, needs supports. ` +
        `Draw it with flanks: 'printed' (and overhang: ${fmt(limit, 1)}) to lay that flank back`,
      'gear.pose',
      { ...values, area: area === null ? null : +area.toFixed(1), perMm: +sag.toFixed(2) },
      tipAt,
    );
  }
  if (length !== undefined) {
    const layers = length / printer.layer;
    if (Math.abs(layers - Math.round(layers)) > 0.05)
      f(
        'warn',
        `${length} mm long is ${fmt(layers)} layers of ${printer.layer} mm: a whole number prints as drawn`,
        'gear.layers',
      );
  }
  return out;
}

// Planetary gearboxes: the teeth for a ratio, laid out in phase
/**
 * How much of the power a stage passes on: DEFAULTS.efficiency per mesh a tooth force goes through. A planetary's
 * goes through two (sun to planet, planet to ring); a worm's is its own, from its lead angle and friction.
 * @param {'spur' | 'helical' | 'herringbone' | 'rack' | 'internal' | 'bevel' | 'planetary' | 'worm'} kind
 * @param {{ efficiency?: number, worm?: { efficiency: number } }} [o] efficiency: your measured figure per mesh
 * @returns {number} from 0 to 1
 */
export function stageEfficiency(kind, o = {}) {
  const each = o.efficiency ?? D('efficiency');
  if (!(typeof each === 'number' && each > 0 && each <= 1))
    throw new Error(`stageEfficiency: efficiency is from 0 to 1 (got ${shown(o.efficiency)})`);
  if (kind === 'worm') {
    if (!o.worm || !(o.worm.efficiency > 0))
      throw new Error(
        'stageEfficiency: a worm needs its model ({ worm: wormModel(…) }), for its lead angle and friction',
      );
    return o.worm.efficiency;
  }
  if (['spur', 'helical', 'herringbone', 'rack', 'internal', 'bevel'].includes(kind)) return each;
  if (kind === 'planetary') return each ** 2;
  throw new Error(
    `stageEfficiency: no kind of stage ${shown(kind)} (spur, helical, herringbone, rack, internal, bevel, planetary or worm)`,
  );
}

// ---------- strength ----------

// The Lewis form factor for 20° full-depth teeth, by number of teeth (Budynas and Nisbett, Shigley's Mechanical
// Engineering Design, 10th ed., Table 14-2); a rack is 0.485. Between rows, read along a straight line.
const LEWIS = [
  [12, 0.245],
  [13, 0.261],
  [14, 0.277],
  [15, 0.29],
  [16, 0.296],
  [17, 0.303],
  [18, 0.309],
  [19, 0.314],
  [20, 0.322],
  [21, 0.328],
  [22, 0.331],
  [24, 0.337],
  [26, 0.346],
  [28, 0.353],
  [30, 0.359],
  [34, 0.371],
  [38, 0.384],
  [43, 0.397],
  [50, 0.409],
  [60, 0.422],
  [75, 0.435],
  [100, 0.447],
  [150, 0.46],
  [300, 0.472],
  [400, 0.48],
];
/** The Lewis form factor Y for z teeth (20° full depth); Infinity for a rack. @param {number} z */
export function lewisFactor(z) {
  if (z === Infinity) return 0.485;
  if (z <= LEWIS[0][0]) return LEWIS[0][1];
  if (z >= LEWIS.at(-1)[0]) return LEWIS.at(-1)[1] + (0.485 - LEWIS.at(-1)[1]) * (1 - 400 / z);
  const i = LEWIS.findIndex(([n]) => n >= z),
    [n0, y0] = LEWIS[i - 1],
    [n1, y1] = LEWIS[i];
  return y0 + ((y1 - y0) * (z - n0)) / (n1 - n0);
}

/**
 * How strong a gear's teeth are by the Lewis equation: the bending stress at the root of a tooth carrying the whole
 * load at its tip, σ = F_t / (b m Y), against the material's strength. Give a torque (N·mm, as every torque in the
 * kit's design libraries is: a motor's N·m times 1000, @rulecad/motors' torqueNmm) for the stress and safety factor
 * at it; give a safety factor for the torque the gear carries at it (result.torque, N·mm). A torque under half a N·mm,
 * which shows as 0 N·m, is refused as a figure in N·m given by mistake. Helical teeth are read in their normal
 * section (m cos β, z / cos³β teeth). A speed (rpm) adds Barth's velocity factor in its cast-profile form, (3.05 + V) /
 * 3.05 (Shigley, eq. 14-4a), V the pitch line speed in m/s: kept as the cautious choice for printed teeth, whose
 * flanks are rougher than a cut gear's (the cut or milled form, eq. 14-4b, (6.1 + V) / 6.1, gives a smaller factor,
 * so more torque). A first number: the root fillet and a tooth's neighbours help, a printed tooth's layers and
 * voids hurt. Where it matters, measure it, or analyse the tooth (fea).
 * @param {GearModel} g
 * @param {{ width: number, material: { strength: number, name?: string }, torque?: number, safety?: number, speed?: number }} o
 *   torque: N·mm
 */
export function strength(g, o = {}) {
  if (!g || !['external', 'internal', 'rack'].includes(g.kind))
    throw new Error(`strength: give a gear's model, not ${shown(g)}`);
  const width = size('strength', 'width', o.width),
    sigma = o.material?.strength;
  if (!(isNum(sigma) && sigma > 0))
    throw new Error(`strength: the material needs a strength above 0 MPa (got ${shown(sigma)})`);
  if (o.torque !== undefined) torqueNmm('strength', o.torque);
  const safety = o.safety === undefined ? 2 : size('strength', 'safety', o.safety);
  const beta = (g.helix ?? 0) * DEG,
    mn = g.module * Math.cos(beta);
  const teeth = g.kind === 'rack' ? Infinity : g.teeth / Math.cos(beta) ** 3;
  // an internal gear's teeth are stouter at the root than an outer gear's of as many teeth: read as a rack's, a little kind
  const Y = g.kind === 'internal' ? lewisFactor(Infinity) : lewisFactor(teeth);
  const r = g.kind === 'rack' ? null : g.pitch / 2;
  const V = o.speed !== undefined && r ? (size('strength', 'speed', o.speed) * 2 * Math.PI * r) / 60000 : 0,
    Kv = (3.05 + V) / 3.05; // Barth, cast profile (Shigley eq. 14-4a): the cautious form, for printed flanks
  const perNewton = Kv / (width * mn * Y); // MPa for each newton at the pitch circle
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  const name = o.material.name ?? 'the material';
  const result = {
    Y,
    velocity: Kv,
    force: sigma / safety / perNewton,
    torque: r ? (sigma / safety / perNewton) * r : null,
    findings: out,
  };
  if (o.torque !== undefined) {
    if (!r) throw new Error("strength: a rack takes a force, not a torque (the torque is its pinion's)");
    const F = o.torque / r,
      stress = F * perNewton,
      n = sigma / stress;
    Object.assign(result, { stress, safety: n });
    f(
      n >= safety ? 'pass' : n >= 1 ? 'warn' : 'fail',
      `at ${saysTorque(o.torque)} the teeth see ${fmt(stress, 1)} MPa at their roots (Lewis, Y ${fmt(Y, 3)}${Kv > 1 ? `, ×${fmt(Kv, 2)} for speed` : ''}): ${fmt(n, 1)}× under ${name}'s ${sigma} MPa${n >= safety ? '' : n >= 1 ? `, under the ${safety}× asked` : ': they break'}`,
      'gear.strength',
      { stress, safety: n },
    );
  } else if (r)
    f(
      'info',
      `the teeth carry ${saysTorque(result.torque)} at ${safety}× under ${name}'s ${sigma} MPa (Lewis, Y ${fmt(Y, 3)})`,
      'gear.strength',
      { torque: result.torque },
    );
  return result;
}

// ---------- bevel gears ----------

/**
 * A straight bevel gear's numbers, for a mate of `mate` teeth with the shafts at `shaftAngle` (90° by default): the
 * pitch cone angle δ (tan δ = sin Σ / (z₂/z₁ + cos Σ)), the cone distance R (to the apex along the pitch cone), the
 * virtual teeth z / cos δ of its back cone (Tredgold), and the face width's limit R / 3. Module and diameters at the
 * back (large) end.
 * @param {{ module: number, teeth: number, mate: number, shaftAngle?: number, width?: number, pressureAngle?: number, backlash?: number }} p
 */
export function bevelModel(p) {
  const what = 'bevelModel',
    c = common(what, p),
    z = whole(what, 'teeth', p?.teeth, 6),
    mate = whole(what, 'mate', p?.mate, 6);
  const sigma = between(what, 'shaftAngle', p.shaftAngle ?? 90, 30, 150, '°') * DEG,
    a = c.pressureAngle * DEG;
  const delta = Math.atan2(Math.sin(sigma), mate / z + Math.cos(sigma)),
    d = c.module * z,
    R = d / (2 * Math.sin(delta));
  const virtual = z / Math.cos(delta);
  const need = c.addendum - (virtual * Math.sin(a) ** 2) / 2;
  if (c.shift < need - 0.01)
    throw new Error(
      `${what}: ${z} teeth on a ${(delta / DEG).toFixed(1)}° cone are undercut (as ${virtual.toFixed(1)} on their back cone): give a profile shift of at least ${(Math.ceil(need * 100) / 100).toFixed(2)}, or more teeth`,
    );
  const width = p.width === undefined ? R / 3 : size(what, 'width', p.width);
  if (width > R / 3 + 1e-9)
    throw new Error(
      `${what}: a face width of ${width} mm is over a third of the cone distance (${(R / 3).toFixed(2)} mm): the small end's teeth get too small to carry anything`,
    );
  const g = gearModel({ ...p, teeth: z, helix: 0 });
  return {
    ...g,
    kind: 'bevel',
    mate,
    shaftAngle: sigma / DEG,
    pitchAngle: delta / DEG,
    coneDistance: R,
    virtualTeeth: virtual,
    width,
    height: width * Math.cos(delta),
    smallEnd: 1 - width / R,
  };
}

/**
 * A straight bevel gear: its back (large) end on the bed at z = 0, its axis up z toward the cone's apex, the spur
 * profile of its back end scaled toward the apex up the face width, so every tooth runs straight to the apex and the
 * pitch surface is the cone. (A printable approximation to the octoidal profile: close for teeth of 12 or more.)
 * @param {{ module: number, teeth: number, mate: number, shaftAngle?: number, width?: number, bore?: number, chamfer?: number, tolerance?: number }} p
 */
export function bevel(p) {
  const g = bevelModel(p),
    h = g.height,
    H = g.coneDistance * Math.cos(g.pitchAngle * DEG),
    scale = (z) => 1 - z / H;
  const chamfer = chamfers('bevel', { ...p, chamfer: p.chamfer ?? 0 }, h),
    tol = toleranceOf('bevel', p),
    { counts } = bevelSection(g, 0, tol); // (every slice with the points of the first)
  if (p.bore != null && !(size('bevel', 'bore', p.bore) < g.root * g.smallEnd - 4 * g.module * g.smallEnd))
    throw new Error(`bevel: a bore of ${p.bore} mm leaves under two modules of web under the small end's teeth`);
  return loft(
    (grow, z) => [
      bevelSection(g, grow, tol, counts).points,
      ...(p.bore != null ? [reversed(bore(p.bore, p.flat, -grow)).map(([x, y]) => [x / scale(z), y / scale(z)])] : []),
    ],
    h,
    { chamfer, scale },
  );
}

// A bevel gear's section across its axis at its back end, by Tredgold's construction: the tooth drawn on the back
// cone, developed flat as a spur gear of z / cos δ teeth; wrapped back onto the back cone (heights along its slant,
// angles × 1 / cos δ); then seen from the apex onto the plane of the back end's pitch circle. Every section nearer the
// apex is this one scaled toward the axis, the teeth running straight to the apex. tol and counts: as half() takes them.
function bevelSection(g, grow = 0, tol = null, counts = null) {
  const d = g.pitchAngle * DEG,
    m = g.module,
    zv = g.virtualTeeth,
    a = g.pressureAngle * DEG;
  const rv = (m * zv) / 2,
    r = g.pitch / 2,
    H = r / Math.tan(d); // the developed pitch radius; the apex over the pitch circle
  const l = loop({
    tol,
    counts,
    teeth: zv,
    thickness: g.thickness,
    r: rv,
    rb: rv * Math.cos(a),
    ra: rv + m * (g.rack.addendum + g.shift),
    rf: rv - m * (g.rack.dedendum - g.shift),
    fillet: g.rack.rootFillet * m,
    round: g.rack.tipRound * m,
    grow,
  });
  const mapped = l.tooth.map(([x, y]) => {
    const rho = Math.hypot(x, y),
      phi = Math.atan2(y, x) / Math.cos(d); // along the back cone's slant from its apex; round the axis
    const q = rho * Math.cos(d),
      zq = -r * Math.tan(d) + rho * Math.sin(d); // on the back cone: radius, height
    const k = q * (H / (H - zq)); // seen from the apex, on the plane z = 0
    return [k * Math.cos(phi), k * Math.sin(phi)];
  });
  const out = [];
  for (let i = 0; i < g.teeth; i++) {
    const c = Math.cos((TAU * i) / g.teeth),
      s = Math.sin((TAU * i) / g.teeth);
    for (const [x, y] of mapped) out.push([x * c - y * s, x * s + y * c]);
  }
  return { points: out, counts: l.counts };
}

/**
 * How two bevel gears mesh: turns of b for one of a, the cone angles (they add to the shaft angle), and the contact
 * ratio of their back cones' equivalent spur gears (Tredgold). @param {object} a @param {object} b the gears' parameters
 */
export function bevelMesh(a, b) {
  const ga = bevelModel({ ...a, mate: b.teeth }),
    gb = bevelModel({ ...b, mate: a.teeth });
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  if (Math.abs(ga.shaftAngle - gb.shaftAngle) > 1e-9)
    f('fail', `shaft angles differ (${ga.shaftAngle}° and ${gb.shaftAngle}°)`, 'mesh.bevel');
  const virtual = (g) =>
    gearModel({
      module: g.module,
      teeth: Math.max(6, Math.round(g.virtualTeeth)),
      shift: Math.max(g.shift, 0),
      pressureAngle: g.pressureAngle,
    });
  const back = mesh(virtual(ga), virtual(gb));
  for (const x of back.findings) out.push({ ...x, text: `on the back cones: ${x.text}` });
  return {
    ratio: ga.teeth / gb.teeth,
    pitchAngles: [ga.pitchAngle, gb.pitchAngle],
    coneDistance: ga.coneDistance,
    contact: back.contact,
    findings: out,
  };
}
