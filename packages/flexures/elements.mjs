// Compliant machine elements: a force gauge read against a scale printed beside it, and a slip clutch whose arms ride
// out of their notches past a set torque. Each is drawn at rest and modelled with the beam solver (beams.mjs) on its
// drawn flexures, with a hand formula beside it to check the solver against.
//
// - The force gauge: a platform on a parallel guide, a needle from it, and a post with a tick every `step` newtons.
//   The ticks are placed where the beam solver puts the needle under each force, so a gauge drawn for a material reads
//   in newtons; a measured calibration (one known load and what it read) corrects the rest.
// - The slip clutch: a hub with arms round it, each a curved cantilever with a bump on its tip in a notch of the ring
//   round it. Turned past the slip torque, the bumps ride up their notches' flanks, the arms bend in, and the ring
//   clicks on a notch: a torque limiter, and a detent that holds a setting.
//
// Drawn flat like every flexure here: the plan in x and y, the print from z = 0 up to the width. Units: mm, N, MPa.
import jscad from '@jscad/modeling';
import { union, subtract } from './booleans.mjs';
import { beamProfile, printable, need, materialOf, strainVerdict, said } from './core.mjs';
import { beamSystem, equilibrium } from './beams.mjs';
import { beamOutline, spansOf } from './bistables.mjs';
import { size, n2, rad, cornerRound, torqueNmm } from './pivots.mjs';
import { rect, outlineOf } from './outline.mjs';
import { anticlockwise } from '@rulecad/fea/geom';
import { refuse } from '@rulecad/fea';

const { polygon, roundedRectangle, circle } = jscad.primitives;
const { hull } = jscad.hulls;
const { extrudeLinear } = jscad.extrusions;
const { measureVolume } = jscad.measurements;

// Holes and slots are cut in 3D, through and past both faces: JSCAD's 2D cuts leave open outlines on these shapes
const solid = (g, W) => extrudeLinear({ height: W }, g),
  cutter = (g, W) => jscad.transforms.translate([0, 0, -1], extrudeLinear({ height: W + 2 }, g));

// --------------------------------------------------------------------------------------------------------- force gauge

/**
 * @typedef {{ length: number, thickness: number, width: number, range: number, step: number, apart?: number,
 *   fillet?: number, platform?: number, block?: number, needle?: number, tick?: number, base?: number, gap?: number }} ForceGauge
 *   length, thickness, width: each of the guide's two leaves; range: the most force it reads, either way (N); step:
 *   newtons from one tick to the next (every fifth tick, and 0, is long). A force on the platform along -y
 *   (toward the frame's bar) reads positive; apart: the leaves' centrelines apart (default
 *   12); fillet: the leaves' rounds (default 1); platform: the platform's length along x (default 6); block: the back
 *   block's (default 8); needle: from the platform to the needle's tip (default 10); tick: a tick's slot across
 *   (default 0.6); base: the frame's bar under it all (default 6); gap: the least air (default 0.3)
 */
function gaugeLayout(p, what) {
  if (!p || typeof p !== 'object')
    refuse('flexure.input', `${what}: give the gauge's parameters (length, thickness, width, range, step)`, {
      field: 'sizes',
      got: p,
    });
  const L = size(what, p, 'length'),
    t = size(what, p, 'thickness'),
    W = size(what, p, 'width'),
    range = size(what, p, 'range'),
    step = size(what, p, 'step');
  const a = size(what, p, 'apart', 'apart', 12),
    s = size(what, p, 'platform', 'platform', 6),
    blk = size(what, p, 'block', 'block', 8),
    nl = size(what, p, 'needle', 'needle', 10);
  const tick = size(what, p, 'tick', 'tick', 0.6),
    hb = size(what, p, 'base', 'base', 6),
    gap = size(what, p, 'gap', 'gap', 0.3),
    r = p.fillet ?? 1;
  if (!(typeof r === 'number' && r >= 0 && 2 * r < L))
    refuse(
      'flexure.size',
      `${what}: fillet is the leaves' rounds, 0 or more and under half a leaf (got ${said(p.fillet)})`,
      { field: 'fillet', got: p.fillet },
    );
  if (step > range)
    refuse(
      'flexure.geometry',
      `${what}: step ${step} N is more than the range ${range} N: the scale would have no tick but 0`,
      { field: 'step', got: step },
    );
  if (range / step > 200)
    refuse(
      'flexure.geometry',
      `${what}: range ${range} N in steps of ${step} N is ${Math.round(range / step)} ticks each way: 200 or fewer`,
      { field: 'step', got: step },
    );
  const pw = t + 2 * r + 2; // a pad's width across a leaf, so the leaf's rounds meet a flat face
  if (a < pw + 2 * gap)
    refuse(
      'flexure.geometry',
      `${what}: apart ${a} puts the leaves' rounds into each other: ${n2(pw + 2 * gap)} or more`,
      { field: 'apart', got: a },
    );
  return {
    L,
    t,
    W,
    range,
    step,
    a,
    s,
    blk,
    nl,
    tick,
    hb,
    gap,
    r,
    pw,
    half: beamProfile({ length: L, thickness: t, fillet: r }, 'guided'),
  };
}

// The parallel guide in the beam solver: the back block the ground, the platform a body; each leaf in spans of 0.6 mm
// or less, so its rounds show in its stiffness
function gaugeSystem(k, E) {
  const leaves = [1, -1].map((sy, i) => ({
    name: `leaf ${i + 1}`,
    ...spansOf([0, (sy * k.a) / 2], [k.L, (sy * k.a) / 2], k.half, k.L, Math.max(16, Math.ceil(k.L / 0.6))),
    width: k.W,
    E,
    from: 'ground',
    to: 'platform',
  }));
  return beamSystem({
    bodies: { ground: { at: [0, 0], fixed: true }, platform: { at: [k.L + k.s / 2, 0] } },
    beams: leaves,
    segments: 32,
  });
}

// The force curve: the platform held at each step from rest along -y, free to drop along x and to turn; the force
// it takes, its drop, the leaves' strain. By the guide's mirror symmetry, a push the other way is the same curve.
function gaugeCurve(k, E, to, steps) {
  const sys = gaugeSystem(k, E),
    d = sys.body.platform.dof,
    curve = [];
  let q;
  for (let i = 1; i <= steps; i++) {
    const at = (to * i) / steps,
      r = equilibrium(sys, { held: new Map([[d + 1, -at]]), start: q, iterations: 80 });
    q = r.q;
    curve.push({
      at,
      force: -r.reaction.get(d + 1),
      drop: -r.q[d],
      turn: r.q[d + 2],
      strain: Math.max(...Object.values(r.strain)),
      converged: r.converged,
    });
  }
  return curve;
}
const across = (curve, key, v, other) => {
  // where the curve's `key` reaches v, its `other` read off between the points either side
  let a = { [key]: 0, [other]: 0 };
  for (const c of curve) {
    if (c[key] >= v) return a[other] + ((c[other] - a[other]) * (v - a[key])) / (c[key] - a[key]);
    a = c;
  }
  return null;
};

// The model's sums, shared by the drawing (which places the ticks) and the model (which reports them)
function gaugeSums(k, m) {
  const I = (k.W * k.t ** 3) / 12,
    stiffness = (2 * 12 * m.E * I) / k.L ** 3;
  // the solver's curve out past the range: the formula's travel at the range and a quarter more, for the stiffening
  const curve = gaugeCurve(k, m.E, (1.25 * k.range) / stiffness, 30);
  const reach = curve[curve.length - 1].force;
  if (!(reach >= k.range))
    refuse(
      'flexure.geometry',
      `gauge: the beam solver's guide takes only ${n2(reach)} N at ${n2(curve[curve.length - 1].at)} mm, short of the range ${k.range} N`,
      { field: 'range', got: k.range },
    );
  const n = Math.floor(k.range / k.step + 1e-9),
    ticks = [];
  for (let i = -n; i <= n; i++) {
    const F = i * k.step,
      at = -Math.sign(F) * (across(curve, 'force', Math.abs(F), 'at') ?? 0);
    ticks.push({ force: F, at, long: i % 5 === 0 });
  }
  const travel = across(curve, 'force', k.range, 'at'),
    strain = across(curve, 'force', k.range, 'strain'),
    drop = across(curve, 'force', k.range, 'drop');
  const first = curve[0],
    solvedStiffness = first.force / first.at,
    spacing = Math.min(...ticks.slice(1).map((x, i) => Math.abs(x.at - ticks[i].at)));
  return {
    stiffness,
    solvedStiffness,
    curve,
    ticks,
    travel,
    strain,
    drop,
    spacing,
    converged: curve.every((c) => c.converged),
  };
}

function gaugeOutline(k, sums) {
  // the three bodies in 3D, up to the width
  const top = k.a / 2 + k.pw / 2,
    room = sums.travel * 1.1 + k.gap + 1; // how far the platform goes, and air
  const xp = k.L + k.s,
    tip = xp + k.nl,
    post0 = tip + k.gap + 0.5,
    post1 = post0 + 6; // the needle's tip a little off the post
  const yb = -top - room; // the bar's top
  // the platform: a block, its needle (straight for 1.5 mm, then tapering to a 0.4 mm flat tip), and a tab up out of
  // the frame with a hole for a string or a hook; each inside corner rounded (a quarter round in the corner's square)
  const needle = polygon({
    points: [
      [xp - 0.5, -1.2],
      [xp + 1.5, -1.2],
      [tip, -0.2],
      [tip, 0.2],
      [xp + 1.5, 1.2],
      [xp - 0.5, 1.2],
    ],
  });
  const tabTop = top + room + 8,
    tab = rect(k.L + 0.5, xp - 0.5, 0, tabTop);
  const rounds = [
    cornerRound(xp, 1.2, 1, 1, 0.8),
    cornerRound(xp, -1.2, 1, -1, 0.8),
    cornerRound(k.L + 0.5, top, -1, 1, 0.8),
    cornerRound(xp - 0.5, top, 1, 1, 0.8),
  ];
  const platform = subtract(
    solid(union(rect(k.L, xp, -top, top), needle, tab, ...rounds), k.W),
    cutter(circle({ radius: 1.5, center: [k.L + k.s / 2, tabTop - 3], segments: 32 }), k.W),
  );
  // the frame: the back block, the bar under it all and the post the scale is cut in, which rises past the most travel;
  // its two inside corners rounded
  const postTop = Math.max(top, sums.travel + 3),
    frame0 = union(
      rect(-k.blk, 0, yb, top),
      rect(-k.blk, post1, yb - k.hb, yb + 0.01),
      rect(post0, post1, yb, postTop),
      cornerRound(0, yb, 1, 1, 1),
      cornerRound(post0, yb, -1, 1, 1),
    );
  const slots = sums.ticks.map((x) => {
    const d = x.long ? 2.5 : 1.2;
    return roundedRectangle({
      size: [2 * d, k.tick],
      center: [post0, x.at],
      roundRadius: k.tick / 2 - 0.01,
      segments: 16,
    });
  });
  const frame = subtract(solid(frame0, k.W), ...slots.map((x) => cutter(x, k.W)));
  const leaves = [1, -1].map((sy) =>
    solid(beamOutline([0, (sy * k.a) / 2], [k.L, (sy * k.a) / 2], k.half, k.L, k.t, 0.5, k.r), k.W),
  );
  return { platform, frame, leaves, post0, tip, yb, top };
}

/**
 * A force gauge (ForceGauge above), one piece, drawn at rest: a platform on a parallel guide, a needle from it, and
 * a post with the scale cut in its face. The ticks are where the beam solver puts the needle under each force for
 * this material, so the gauge needs the material to be drawn.
 * @param {ForceGauge} p @param {{ E: number }} m
 * @param {{ part?: 'all' | 'frame' | 'platform' }} [o]
 * @returns {object} a JSCAD geom3
 */
export function forceGauge(p, m, { part = 'all' } = {}) {
  const what = 'forceGauge',
    k = gaugeLayout(p, what);
  m = need(what, {}, m);
  if (!['all', 'frame', 'platform'].includes(part))
    refuse('flexure.option', `${what}: part is all, frame or platform (got ${said(part)})`, {
      field: 'part',
      got: part,
    });
  return gaugeShape(what, k, gaugeSums(k, m), part);
}
// The gauge drawn from its sums, which the model has worked out already (the beam solver's run is most of the time)
function gaugeShape(what, k, s, part) {
  if (s.spacing < 2 * k.tick)
    refuse(
      'flexure.geometry',
      `${what}: ticks every ${k.step} N lie ${n2(s.spacing)} mm apart, under two ${k.tick} mm slots: a larger step, softer leaves, or a narrower tick`,
      { field: 'step', got: k.step },
    );
  const g = gaugeOutline(k, s);
  return part === 'all' ? union(g.frame, g.platform, ...g.leaves) : g[part];
}

/**
 * What a force gauge reads, from the beam solver on its drawn leaves: its stiffness (against two fixed-guided leaves,
 * 24EI / L³), where each tick is, the travel and the leaves' strain at the range against half the limit (twice the
 * margin), how far from straight its scale runs, the needle's drop, and the grams. With a calibration (a known load
 * and what the scale read under it), the factor that corrects every reading.
 * @param {ForceGauge} p
 * @param {{ E: number, strainLimit: number, density?: number, name?: string }} m
 * @param {{ calibration?: { load: number, reading: number }, printer?: { line: number, layer: number, wall_min?: number } }} [o]
 * @returns {{ stiffness: number, solvedStiffness: number, ticks: { force: number, at: number, long: boolean }[], spacing: number,
 *   travel: number, strain: number, margin: number, straight: number, drop: number, factor: number, read: (reading: number) => number,
 *   grams: number | null, findings: object[], rests: string[] }}
 *   stiffness: the formula's (N/mm); solvedStiffness: the solver's at the start; ticks: each tick's force (N) and where
 *   it is along y (mm); spacing: the least between two ticks; travel, strain: at the range; margin: the strain limit
 *   over the strain at the range; straight: how far the force at the range is from the start's stiffness times its
 *   travel, a share (the guide stiffens as it goes); drop: the needle's move along x at the range (3δ² / 5L for a
 *   parallel guide); factor: load / reading, 1 without a calibration; read: a reading on the scale to newtons
 */
export function forceGaugeModel(p, m, o = {}) {
  const what = 'forceGaugeModel',
    k = gaugeLayout(p, what);
  m = need(what, {}, m);
  m = materialOf(what, m);
  const cal = o.calibration;
  if (cal !== undefined && !(cal && cal.load > 0 && cal.reading > 0))
    refuse(
      'flexure.option',
      `${what}: calibration is { load, reading }: a known load in newtons and what the scale read under it, both above 0 (got ${said(cal)})`,
      { field: 'calibration', got: cal },
    );
  const out = [],
    f = (level, text, code, extra) => out.push({ level, text, code, ...extra }),
    lim = m.strainLimit;
  const s = gaugeSums(k, m),
    margin = lim / s.strain,
    straight = k.range / (s.solvedStiffness * s.travel) - 1;
  f(
    'pass',
    `${n2(s.solvedStiffness, 3)} N/mm (the beam solver on the drawn leaves, rounds included); two fixed-guided leaves, 24EI/L³, give ${n2(s.stiffness, 3)} N/mm`,
    'gauge.stiffness',
    { values: { stiffness: s.stiffness, solvedStiffness: s.solvedStiffness } },
  );
  const drawn = s.spacing >= 2 * k.tick;
  f(
    !drawn ? 'fail' : s.spacing >= 1 ? 'pass' : 'warn',
    `a tick every ${k.step} N, the nearest two ${n2(s.spacing)} mm apart${drawn && s.spacing >= 1 ? '' : drawn ? ': under 1 mm the needle is hard to read between them. A larger step, or softer leaves (longer or thinner)' : `: under two ${k.tick} mm slots, so the scale can't be cut. A larger step, or softer leaves (longer or thinner)`}`,
    'gauge.ticks',
    { values: { step: k.step, spacing: s.spacing } },
  );
  f(
    strainVerdict(s.strain, lim).level,
    `at ${k.range} N the platform travels ${n2(s.travel)} mm and the leaves see ${n2(s.strain * 100, 2)}%, ${margin >= 2 ? `under half the limit of ${n2(lim * 100, 1)}% (${n2(margin, 1)}x)` : s.strain <= lim ? `within the limit of ${n2(lim * 100, 1)}% but with only ${n2(margin, 2)}x the margin: longer or thinner leaves, or a smaller range` : `over the limit of ${n2(lim * 100, 1)}%: longer or thinner leaves, or a smaller range`}`,
    'flexure.strain',
    { values: { strain: s.strain, limit: lim, margin, travel: s.travel } },
  );
  f(
    Math.abs(straight) <= 0.02 ? 'pass' : 'info',
    `the scale runs ${n2(Math.abs(straight) * 100, 1)}% from straight at the range (the guide ${straight >= 0 ? 'stiffens' : 'softens'} as it goes); the ticks follow the solver's curve, not a straight line`,
    'gauge.straight',
    { values: { straight } },
  );
  f(
    'pass',
    `at the range the needle drops ${n2(s.drop, 2)} mm away from the scale (a parallel guide's 3δ²/5L: ${n2((3 * s.travel ** 2) / (5 * k.L), 2)})`,
    'gauge.drop',
    { values: { drop: s.drop } },
  );
  const factor = cal ? cal.load / cal.reading : 1;
  if (cal)
    f(
      Math.abs(factor - 1) <= 0.2 ? 'pass' : 'warn',
      `calibrated: ${cal.load} N read ${cal.reading} on the scale, so every reading times ${n2(factor, 3)}${Math.abs(factor - 1) <= 0.2 ? '' : ": over 20% off the drawing. Check the material's modulus and the leaves' printed thickness"}`,
      'gauge.calibration',
      { values: { factor } },
    );
  if (!s.converged)
    f('warn', 'the beam solver did not settle at every step: the ticks are a guide only', 'gauge.solver');
  if (o.printer) for (const x of printable({ thickness: k.t, width: k.W, material: m }, o.printer)) out.push(x);
  let grams = null;
  if (m.density > 0 && drawn) {
    grams = (measureVolume(gaugeShape(what, k, s, 'all')) / 1000) * m.density;
    f('pass', `${n2(grams, 1)} g printed${m.name ? ` in ${m.name}` : ''}, one piece`, 'gauge.mass', {
      values: { grams },
    });
  }
  const rests = [
    "the ticks rest on the material's modulus E: a printed leaf is often 10% to 20% off the datasheet (its lines, its layers, how hot it printed), so calibrate it with one known weight",
    'held loaded, PLA creeps and the zero walks: read a load and let go; PETG and nylon hold their zero better',
  ];
  return {
    stiffness: s.stiffness,
    solvedStiffness: s.solvedStiffness,
    ticks: s.ticks,
    spacing: s.spacing,
    travel: s.travel,
    strain: s.strain,
    margin,
    straight,
    drop: s.drop,
    factor,
    read: (x) => x * factor,
    grams,
    findings: out,
    rests,
  };
}

// --------------------------------------------------------------------------------------------------------- slip clutch

/**
 * @typedef {{ radius: number, thickness: number, width: number, depth: number, arms?: number, sweep?: number,
 *   angle?: number, notches?: number, bore?: number, wall?: number, lug?: number, gap?: number }} SlipClutch
 *   radius: the ring's bore, where the notches open (mm); thickness, width: each arm's; depth: how far a bump lifts
 *   its arm to leave its notch (mm); arms: how many (default 3); sweep: each arm's arc, root to tip (degrees, default
 *   225 / arms, 75 for three); angle: the notches' and bumps' flanks from the ring's bore (degrees, default 30: steeper slips at more torque,
 *   past atan(1 / μ) it never slips); notches: in the ring (default four for each arm, a whole number of times the
 *   arms); bore: the hub's hole (default 5); wall: the ring beyond its notches (default 4); lug: an arm's root, along
 *   the arc (default 3); gap: the least air (default 0.3)
 */
// The most friction printed plastic shows on itself (0.2 to 0.6): a slip clutch given more warns
const FRICTION_MOST = 0.6;
function clutchLayout(p, what) {
  if (!p || typeof p !== 'object')
    refuse('flexure.input', `${what}: give the clutch's parameters (radius, thickness, width, depth)`, {
      field: 'sizes',
      got: p,
    });
  const R = size(what, p, 'radius'),
    t = size(what, p, 'thickness'),
    W = size(what, p, 'width'),
    y = size(what, p, 'depth');
  const n = p.arms ?? 3,
    sweep = size(what, p, 'sweep', 'sweep', 225 / (Number.isInteger(n) && n > 0 ? n : 1)),
    al = size(what, p, 'angle', 'angle', 30),
    bore = size(what, p, 'bore', 'bore', 5);
  const wall = size(what, p, 'wall', 'wall', 4),
    lug = size(what, p, 'lug', 'lug', 3),
    gap = size(what, p, 'gap', 'gap', 0.3),
    m = p.notches ?? 4 * n;
  if (!(Number.isInteger(n) && n >= 1))
    refuse('flexure.count', `${what}: arms is a whole number, 1 or more (got ${said(p.arms)})`, {
      field: 'arms',
      got: p.arms,
    });
  if (!(Number.isInteger(m) && m >= n && m % n === 0))
    refuse(
      'flexure.count',
      `${what}: notches is a whole number of times the ${n} arms, so every bump finds a notch at once (got ${said(p.notches)})`,
      { field: 'notches', got: p.notches },
    );
  if (al >= 75)
    refuse(
      'flexure.geometry',
      `${what}: angle ${al}° is a flank too steep to ride up: under 75° (at atan(1 / μ) it locks)`,
      { field: 'angle', got: al },
    );
  const rc = R - gap - t / 2,
    rh = rc - t / 2 - y - 2 * gap; // the arms' centreline; the hub, clear of an arm bent in by the depth
  if (rh < bore / 2 + 2)
    refuse(
      'flexure.geometry',
      `${what}: radius ${R} leaves the hub ${n2(rh)} mm round a ${bore} mm bore: the hub needs ${n2(bore / 2 + 2)} or more (a larger radius, or a shallower depth)`,
      { field: 'radius', got: R },
    );
  const flank = (y + gap) / Math.tan(al * rad),
    nf = 0.8,
    bumpAng = (2 * flank + nf) / R / rad; // a bump's width along the bore, in degrees
  const lugAng = lug / rc / rad,
    pitch = 360 / n,
    free = pitch - sweep - lugAng; // what is left of an arm's share of the turn
  if (free * rad * rc < y + 2 + (bumpAng * rad * R) / 2)
    refuse(
      'flexure.geometry',
      `${what}: ${n} arms of ${sweep}° each, with their roots, leave ${n2(free * rad * rc)} mm from a tip to the next root: ${n2(y + 2 + (bumpAng * rad * R) / 2)} or more (fewer arms, or a shorter sweep)`,
      { field: 'sweep', got: sweep },
    );
  if (360 / m < bumpAng + 2 * (gap / R / rad) + 4)
    refuse(
      'flexure.geometry',
      `${what}: ${m} notches ${n2(360 / m, 1)}° apart are too close for notches ${n2(bumpAng, 1)}° wide: fewer notches, a shallower depth or a steeper angle`,
      { field: 'notches', got: m },
    );
  return {
    R,
    t,
    W,
    y,
    n,
    m,
    sweep,
    al,
    bore,
    wall,
    lug,
    gap,
    rc,
    rh,
    flank,
    nf,
    bumpAng,
    lugAng,
    Ro: R + y + gap + wall,
  };
}

// A V bump on a circle: its flanks at the angle, a flat top nf wide, `h` high from radius r0 outward, its foot run into
// the body under it a little so the two join; as points, anticlockwise
function veePoints(r0, h, flank, nf, angle) {
  const c = [Math.cos(angle), Math.sin(angle)],
    u = [-Math.sin(angle), Math.cos(angle)],
    at = (along, r) => [c[0] * r + u[0] * along, c[1] * r + u[1] * along];
  const w0 = flank + nf / 2,
    w1 = nf / 2,
    base = r0 - 0.5;
  const pts = [at(-w0 - 0.5, base), at(w0 + 0.5, base), at(w0, r0), at(w1, r0 + h), at(-w1, r0 + h), at(-w0, r0)];
  return anticlockwise(pts);
}
const arc = (r0, r1, a0, a1, n = 96) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([r1 * Math.cos(a), r1 * Math.sin(a)]);
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([r0 * Math.cos(a), r0 * Math.sin(a)]);
  }
  return polygon({ points: pts });
};
// A round for the inside corner at P between two walls, ex and ey along each wall into the empty quarter: the r × r
// square there less a circle, its own sides run a little into the material (so a gently curved wall is covered)
function roundIn(P, ex, ey, r) {
  const e = 0.05,
    loc = [
      [-e, -e],
      [r, -e],
    ];
  for (let i = 0; i <= 24; i++) {
    const a = (Math.PI / 2) * (i / 24);
    loc.push([r - r * Math.sin(a), r - r * Math.cos(a)]);
  }
  loc.push([-e, r]);
  const pts = loc.map(([x, y]) => [P[0] + x * ex[0] + y * ey[0], P[1] + x * ex[1] + y * ey[1]]);
  return outlineOf(pts);
}
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)],
  er = (a) => [Math.cos(a), Math.sin(a)],
  et = (a) => [-Math.sin(a), Math.cos(a)],
  neg = (v) => [-v[0], -v[1]];

function clutchOutline(k) {
  // the hub and the ring in 3D, up to the width
  // the hub: a disc, and for each arm a lug from the disc out to the arm's root, the arm along its arc to its tip, and
  // the bump on the tip's outside. The three inside corners at each lug rounded (where the arm leaves it, and where it
  // stands on the disc either side); the bump's flanks meet the arm at 180° less the flank angle
  const parts = [circle({ radius: k.rh, segments: 128 })],
    bumps = [],
    rr = 0.6;
  for (let i = 0; i < k.n; i++) {
    const root = ((i * 360) / k.n) * rad,
      side = root + k.lugAng * rad,
      tip = side + k.sweep * rad,
      at = tip - (k.flank + k.nf / 2 + 0.5) / k.rc;
    parts.push(arc(k.rh - 0.5, k.rc + k.t / 2, root, side, 16)); // the lug
    parts.push(arc(k.rc - k.t / 2, k.rc + k.t / 2, side - 0.01, tip, 96)); // the arm
    parts.push(polygon({ points: veePoints(k.rc + k.t / 2, k.y + k.gap, k.flank, k.nf, at) }));
    bumps.push(at); // the bump, its far flank at the tip
    parts.push(
      roundIn(polar(k.rc - k.t / 2, side), et(side), neg(er(side)), rr),
      roundIn(polar(k.rh, side), et(side), er(side), rr),
      roundIn(polar(k.rh, root), neg(et(root)), er(root), rr),
    );
  }
  const hub = subtract(solid(union(...parts), k.W), cutter(circle({ radius: k.bore / 2 + 0.1, segments: 64 }), k.W));
  // the ring: its bore at the radius, a notch over each bump at rest and the rest spaced evenly. A notch is its bump
  // grown by the gap all round (the hull of a gap's circle on each of the bump's corners), so its bottom corners are
  // round and its flanks a gap off the bump's
  const notch = (a) =>
    hull(
      ...veePoints(k.rc + k.t / 2, k.y + k.gap, k.flank, k.nf, a).map((c) =>
        circle({ radius: k.gap, center: c, segments: 16 }),
      ),
    );
  const notches = Array.from({ length: k.m }, (_, j) => notch(bumps[0] + (2 * Math.PI * j) / k.m));
  const ring = subtract(
    solid(circle({ radius: k.Ro, segments: 192 }), k.W),
    cutter(circle({ radius: k.R, segments: 192 }), k.W),
    ...notches.map((v) => cutter(v, k.W)),
  );
  return { hub, ring };
}

/**
 * A slip clutch (SlipClutch above), drawn at rest: the hub (its arms' bumps in their notches) inside the ring, a gap
 * apart all round, so the two print together in one go as two parts; or either alone.
 * @param {SlipClutch} p @param {{ part?: 'all' | 'hub' | 'ring' }} [o]
 * @returns {object} a JSCAD geom3
 */
export function slipClutch(p, { part = 'all' } = {}) {
  const k = clutchLayout(p, 'slipClutch');
  if (!['all', 'hub', 'ring'].includes(part))
    refuse('flexure.option', `slipClutch: part is all, hub or ring (got ${said(part)})`, { field: 'part', got: part });
  const g = clutchOutline(k);
  return part === 'all' ? union(g.hub, g.ring) : g[part];
}

// clutch.torque in words: what it must carry against the weaker way's slip torque, and the other way's, or that a
// way locks
function torqueText(carry, torque) {
  const weak = torque.back <= torque.forward ? 'back' : 'forward',
    other = weak === 'back' ? 'forward' : 'back',
    least = torque[weak];
  if (!Number.isFinite(least)) return `it must carry ${carry} N·mm: it never slips either way (clutch.lock)`;
  const otherWay = Number.isFinite(torque[other])
      ? `${n2(torque[other], 1)} N·mm the other way`
      : 'it locks the other way',
    tail =
      least >= 2 * carry
        ? ''
        : least >= carry
          ? ', under twice: friction varies (0.2 to 0.6 printed), so it may slip early. Thicker arms, a deeper notch or a steeper flank'
          : ': it slips under the load. Thicker arms, a deeper notch or a steeper flank';
  return `it must carry ${carry} N·mm: turned ${weak}, the weaker way, it slips at ${n2(least, 1)} N·mm, ${n2(least / carry, 2)}x (${otherWay})${tail}`;
}

/**
 * What a slip clutch does: each arm's stiffness at its tip, in toward the hub, from the beam solver on the drawn arc
 * (checked against the curved cantilever's 1 / k = r³ (φ/2 - sin 2φ / 4) / EI, from Castigliano with M = P r sin θ), the force P that lifts a bump its
 * depth, the push along the bore that rides a bump up its flank, P (μ + tan α) / (1 - μ tan α) (the snap-fit
 * guides' wedge), the torque that slips it (that times the arms and the radius), the arms' strain against half the
 * limit, the clicks a turn, and the grams. A curved arm is directional: the push along the bore bends it as well,
 * helping the lift one way and fighting it the other, so the lift is solved with that push on the tip, each way, and
 * the clutch slips at two torques. Forward is the hub turned the way its arms run from root to tip (anticlockwise
 * seen from above, or the ring clockwise round the hub), back the other way; `clutch.torque` judges the smaller. On a
 * steep flank or a long arm the push along the bore can hold the arms out faster than it pushes them in: that way the
 * clutch never slips, its lift and torque are Infinity, and `clutch.lock` fails.
 * @param {SlipClutch} p
 * @param {{ E: number, strainLimit: number, friction?: number, density?: number, name?: string }} m friction: μ
 *   between bump and notch (default 0.3; printed plastics 0.2 to 0.6)
 * @param {{ torque?: number, printer?: { line: number, layer: number, wall_min?: number } }} [o] torque: the most it
 *   must carry without slipping (N·mm), checked against the slip torque
 * @returns {{ stiffness: number, solvedArc: number, arc: number, lift: { forward: number, back: number },
 *   push: { forward: number, back: number }, torque: { forward: number, back: number }, strain: number, margin: number,
 *   clicks: number, grams: number | null, findings: object[], rests: string[] }}
 *   stiffness: the solver's over the whole lift pushed straight in, N/mm at a tip (that force / depth); solvedArc: the
 *   solver's at the start; arc: the curved cantilever's; lift: P at the depth (N), with the flank's push along the
 *   bore on the tip, each way; push: along the bore at a bump (N), each way; torque: the slip torque (N·mm), each way
 *   (Infinity the way it locks);
 *   strain: an arm's most at the depth, either way; margin: the limit over it
 */
export function slipClutchModel(p, m, o = {}) {
  const what = 'slipClutchModel',
    k = clutchLayout(p, what);
  m = need(what, {}, m);
  m = materialOf(what, m);
  const mu = m.friction ?? 0.3;
  if (!(typeof mu === 'number' && mu >= 0 && mu < 1))
    refuse('flexure.material', `${what}: friction is μ, 0 or more and under 1 (got ${said(m.friction)})`, {
      field: 'material.friction',
      got: m.friction,
    });
  if (o.torque !== undefined) torqueNmm(what, 'the most it must carry', o.torque);
  const tan = Math.tan(k.al * rad);
  if (mu * tan >= 1)
    refuse(
      'flexure.geometry',
      `${what}: with friction ${mu} a ${k.al}° flank locks (μ tan α ≥ 1): it would never slip. A shallower angle`,
      { field: 'angle', got: k.al },
    );
  const out = [],
    f = (level, text, code, extra) => out.push({ level, text, code, ...extra }),
    lim = m.strainLimit;
  // printed plastic on itself slides at 0.2 to 0.6: past that the slip torques are worked out at a friction a print
  // seldom has, so they read high
  if (mu > FRICTION_MOST)
    f(
      'warn',
      `friction μ ${mu} is past the ${FRICTION_MOST} printed plastic reaches on itself (0.2 to 0.6): the slip torques are worked out at it, so they may read high. Measure it on the print, or give ${FRICTION_MOST} at most`,
      'clutch.friction',
      { values: { friction: mu, most: FRICTION_MOST } },
    );
  // An arm in the solver: its arc from the root (fixed) to the tip, turned so the tip is at the top (radial is y), the
  // tip a body pushed in along -y by the depth, free to slide along the arc and to turn
  const phi = k.sweep * rad,
    path = Array.from({ length: 49 }, (_, i) => {
      const a = Math.PI / 2 - phi + (phi * i) / 48;
      return [k.rc * Math.cos(a), k.rc * Math.sin(a)];
    });
  const sys = beamSystem({
    bodies: { ground: { at: path[0], fixed: true }, tip: { at: path[48] } },
    beams: [{ name: 'arm', path, thickness: k.t, width: k.W, E: m.E, from: 'ground', to: 'tip' }],
    segments: 48,
  });
  const d = sys.body.tip.dof + 1;
  const probe = 1e-4 * k.y,
    solvedArc = -equilibrium(sys, { held: new Map([[d, -probe]]) }).reaction.get(d) / probe; // small, to set beside the formula
  let q, r;
  for (let i = 1; i <= 8; i++) {
    r = equilibrium(sys, { held: new Map([[d, (-k.y * i) / 8]]), start: q, iterations: 80 });
    q = r.q;
  }
  const radial = -r.reaction.get(d),
    stiffness = radial / k.y;
  const EI = (m.E * k.W * k.t ** 3) / 12,
    arcK = EI / (k.rc ** 3 * (phi / 2 - Math.sin(2 * phi) / 4));
  const wedge = (mu + tan) / (1 - mu * tan),
    rm = k.R + k.y / 2;
  // Up a flank the ring pushes a bump in by the lift P and along the bore by the wedge's w P, against the turn. A
  // curved arm bends under that push along the bore too: one way it helps the lift and the other it fights it, so the
  // lift is solved with it, each way. P is the force that holds the tip in by the depth with w P along the bore on it:
  // the least P at which the force needed to hold the tip in, R(P), comes down to P (below it the ring's push is not
  // enough). R(0) is the lift alone; P is bracketed by growing it half as much again each step, then found by the
  // Illinois method. If R(P) stays over P until the arm passes its strain limit (or the solver loses it), that way
  // the push along the bore holds the arm out faster than it is pushed in: the clutch locks and never slips. Forward
  // is the hub turned the way its arms run from root to tip (anticlockwise seen from above, or the ring clockwise
  // round it): the ring holds each bump back toward its root, which is +x at the tip here
  const along = sys.body.tip.dof,
    settled = { all: r.converged },
    arm = (x) => Math.max(...Object.values(x.strain));
  const lifted = (sign) => {
    let at = r.q;
    const miss = (P) => {
      const held = new Map([[d, -k.y]]),
        by = (F, start) =>
          equilibrium(sys, { held, loads: new Map([[along, sign * wedge * F]]), start, iterations: 80 });
      let x = by(P, at);
      // from far off, ramp the push on from the lift alone
      for (let i = 1, q0 = r.q; !x.converged && i <= 8; i++) {
        x = by((P * i) / 8, q0);
        q0 = x.q;
      }
      if (x.converged) at = x.q;
      return { P, g: -x.reaction.get(d) - P, ok: x.converged, strain: arm(x) };
    };
    let lo = { P: 0, g: radial, ok: true, strain: arm(r) },
      hi = miss(radial);
    for (let i = 0; hi.ok && hi.g > 0 && hi.strain <= lim && i < 40; i++) {
      lo = hi;
      hi = miss(hi.P * 1.5);
    }
    if (!hi.ok) settled.all = false;
    if (!(hi.ok && hi.g <= 0)) return { lift: Infinity, strain: arm(r), locks: hi.ok ? 'strain' : 'solver' };
    // Illinois: false position, halving the end that stays put twice running; done when R(P) is P, or the bracket
    // has closed to the solver's own precision
    let x = hi,
      side = 0;
    const done = () => Math.abs(x.g) <= 1e-6 * x.P || hi.P - lo.P <= 1e-6 * hi.P;
    for (let it = 0; it < 60 && !done(); it++) {
      x = miss(hi.P - (hi.g * (hi.P - lo.P)) / (hi.g - lo.g));
      if (!x.ok) settled.all = false;
      if (x.g > 0) {
        lo = x;
        if (side === -1) hi = { ...hi, g: hi.g / 2 };
        side = -1;
      } else {
        hi = x;
        if (side === 1) lo = { ...lo, g: lo.g / 2 };
        side = 1;
      }
    }
    if (!done()) settled.all = false;
    return { lift: x.P, strain: x.strain, locks: false };
  };
  const fw = lifted(1),
    bk = lifted(-1);
  const lift = { forward: fw.lift, back: bk.lift },
    push = { forward: wedge * fw.lift, back: wedge * bk.lift },
    torque = { forward: k.n * rm * push.forward, back: k.n * rm * push.back },
    least = Math.min(torque.forward, torque.back),
    strain = Math.max(fw.strain, bk.strain, arm(r)),
    margin = lim / strain;
  // each way in words: the lift and the slip torque, or that it locks
  const ways = ['forward', 'back'],
    free = ways.filter((w) => Number.isFinite(torque[w])),
    locked = ways.filter((w) => !Number.isFinite(torque[w])),
    lifts = [
      ...(free.length ? [`with ${free.map((w) => `${n2(lift[w], 2)} N turned ${w}`).join(' and ')}`] : []),
      ...locked.map((w) => `turned ${w}, no push on its flank lifts it`),
    ].join('; '),
    slips = [
      ...(free.length ? [`slip at ${free.map((w) => `${n2(torque[w], 1)} N·mm ${w}`).join(' and ')}`] : []),
      ...locked.map((w) => `lock ${w}`),
    ].join(' and ');
  f(
    'pass',
    `each arm is ${n2(solvedArc, 3)} N/mm at its tip to start with (the beam solver on the drawn arc; a curved cantilever, EI / r³ (φ/2 - sin 2φ / 4), gives ${n2(arcK, 3)} N/mm) and ${n2(stiffness, 3)} N/mm over the whole lift, pushed straight in`,
    'clutch.stiffness',
    { values: { stiffness, solvedArc, arc: arcK } },
  );
  f(
    'pass',
    `a bump lifts its arm ${k.y} mm ${lifts} (${n2(radial, 2)} N pushed straight in: the flank's push along the bore bends the curved arm too); up a ${k.al}° flank at μ ${mu}, ${k.n} arms at ${n2(rm, 1)} mm ${slips}, ${k.m} clicks a turn`,
    'clutch.slip',
    { values: { lift, push, torque, radial, clicks: k.m } },
  );
  if (o.torque !== undefined)
    f(
      least >= 2 * o.torque ? 'pass' : least >= o.torque ? 'warn' : 'fail',
      torqueText(o.torque, torque),
      'clutch.torque',
      { values: { need: o.torque, torque: least, forward: torque.forward, back: torque.back } },
    );
  for (const [way, x] of [
    ['forward', fw],
    ['back', bk],
  ])
    if (x.locks)
      f(
        'fail',
        `turned ${way} it never slips: the flank's push along the bore bends each arm out faster than it pushes it in, so the arms take the whole torque until they break (${x.locks === 'strain' ? `they pass their strain limit of ${n2(lim * 100, 1)}% first` : 'or bend past what the beam solver can follow'}). A shallower flank, a shorter sweep or a slipperier material`,
        'clutch.lock',
        { values: { way, angle: k.al, friction: mu } },
      );
  f(
    strainVerdict(strain, lim).level,
    `lifted ${k.y} mm an arm sees ${n2(strain * 100, 2)}%, ${margin >= 2 ? `under half the limit of ${n2(lim * 100, 1)}% (${n2(margin, 1)}x)` : strain <= lim ? `within the limit of ${n2(lim * 100, 1)}% but with only ${n2(margin, 2)}x the margin: it clicks round many times, so a longer sweep or a thinner arm` : `over the limit of ${n2(lim * 100, 1)}%: a longer sweep, a thinner arm or a shallower depth`}`,
    'flexure.strain',
    { values: { strain, limit: lim, margin } },
  );
  if (!settled.all)
    f(
      'warn',
      "the beam solver did not settle on the arm's lift one way or both: the slip torques are a guide only",
      'clutch.solver',
    );
  if (o.printer) for (const x of printable({ thickness: k.t, width: k.W, material: m }, o.printer)) out.push(x);
  let grams = null;
  if (m.density > 0) {
    grams = (measureVolume(slipClutch(p)) / 1000) * m.density;
    f('pass', `${n2(grams, 1)} g printed${m.name ? ` in ${m.name}` : ''}, hub and ring`, 'clutch.mass', {
      values: { grams },
    });
  }
  const rests = [
    `friction μ ${mu}: printed plastic on itself is 0.2 to 0.6, and the slip torque moves with it (an estimate; measure it on the print)`,
    "the push along the bore is the snap-fit guides' wedge at the flank's angle, with the arm's full lift: a bump's rounded top rides a little easier",
    "the push on a bump taken at its arm's tip, in and along the bore: the bump stands out from the arm, so its push along the bore also turns the tip a little, which is left out (on the README's clutch, counting it would take the weaker way's slip torque about 8% lower)",
    "the ring taken as rigid (its wall several times an arm's thickness)",
  ];
  return {
    stiffness,
    solvedArc,
    arc: arcK,
    lift,
    push,
    torque,
    strain,
    margin,
    clicks: k.m,
    grams,
    findings: out,
    rests,
  };
}
