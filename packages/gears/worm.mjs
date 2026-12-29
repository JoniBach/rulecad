// Worms and their wheels. A worm is a screw whose thread, cut along its axis, is the basic rack's tooth; its wheel is
// a helical gear at the worm's lead angle, the usual printable wheel (not throated: the two touch at a point, which
// printed teeth, a little soft, spread). One turn of a worm of s starts moves its wheel s teeth. With a lead angle
// under the friction angle it locks: the wheel can't turn the worm.
import { refuse } from '@rulecad/fea';
import jscad from '@jscad/modeling';
import { rackProfile, helical, gearModel, DEFAULTS } from './core.mjs';
import { isNum, shown, size, between, common, toleranceOf } from './checks.mjs';

const { slice } = jscad.extrusions;
const { geom3, poly3 } = jscad.geometries;
const DEG = Math.PI / 180;
const fmt = (x, d = 3) => String(+x.toFixed(d));
// The friction between printed PLA flanks when none is given: an estimate, so a lock that rests on it is one to test
const FRICTION = 0.25;

// The thread's axial section, one pitch of it: its height above the pitch cylinder at u along the axis (going up z),
// sampled finely. Printed standing (flanks 'printed'), the flank that faces down is laid back about its root to the
// overhang limit: each height is held to no more than the one below it plus tan(limit) of the step up, so the flank
// rises outward at the limit at most. That only takes material away, so the thread stays inside the basic rack's
// tooth and cannot run into its wheel's; the crest comes lower, and the flank facing up, the one that drives, keeps
// the rack's pressure angle from the root to that crest.
// tol: for the solid, how far its faces may stray, mm. The section is then read every quarter of it along the axis (a
// corner between two readings is cut by a quarter of that at most), off a rack within a twentieth of it of its own
// curves (drawn twenty times over, to tol, and brought back to size), so a big worm, or a fine tolerance, is read
// more closely than it is drawn. With none (the model's figures), 360 readings a pitch
const SAMPLES = 360,
  FINER = 20;
function threadSection(m, starts, pressureAngle, backlash, laid, limit, tol = null) {
  const p0 = Math.PI * m,
    by = tol === null ? 1 : FINER,
    n = tol === null ? SAMPLES : Math.max(SAMPLES, Math.ceil((4 * p0) / tol)),
    [loop] = rackProfile({
      module: m * by,
      teeth: Math.max(2, starts * 2),
      pressureAngle,
      backlash: backlash * by,
      height: m * by,
      ...(tol === null ? {} : { tolerance: tol }),
    }).loops;
  const top = loop
    .slice(2)
    .reverse()
    .map(([x, y]) => [x / by, y / by])
    .filter(([x]) => x >= p0 - 1e-9 && x <= 2 * p0 + 1e-9); // one pitch of the top outline, along x
  const rackAt = (x) => {
    for (let i = 1; i < top.length; i++)
      if (top[i][0] >= x) {
        const [a, b] = [top[i - 1], top[i]];
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
      }
    return top.at(-1)[1];
  };
  const du = p0 / n,
    h = Array.from({ length: n }, (_, i) => rackAt(p0 + i * du));
  if (laid) {
    // two passes round the pitch, so the first samples are held to the end of the last flank as well
    const rise = Math.tan(limit * DEG) * du;
    let below = h[0];
    for (let k = 1; k < 2 * n; k++) {
      const i = k % n;
      below = h[i] = Math.min(h[i], below + rise);
    }
  }
  // the flank facing down, step by step: how far each step of it leans from upright, between which heights (a to b);
  // and the steepest of them
  let lean = 0;
  const rising = [];
  for (let i = 0; i < n; i++) {
    const a = h[i],
      b = h[(i + 1) % n];
    if (!(b > a)) continue;
    const deg = Math.atan2(b - a, du) / DEG;
    lean = Math.max(lean, deg);
    rising.push([deg, a, b]);
  }
  const heightAt = (u) => {
    const x = ((((u % p0) + p0) % p0) / p0) * n,
      i = Math.floor(x) % n,
      f = x - Math.floor(x);
    return h[i] + (h[(i + 1) % n] - h[i]) * f;
  };
  return { n, heightAt, crest: h.reduce((a, b) => Math.max(a, b)), lean, rising };
}

/**
 * A worm's numbers. module: its axial module (the wheel's transverse module); starts: threads round it (1 to 4);
 * diameter: its pitch diameter (default 10 modules, a stout worm); friction: the coefficient between the flanks
 * (0 to 1; 0.25 for printed PLA on PLA, an estimate) for whether it locks and how efficient it is. flanks: 'printed' (the
 * default) lays the flank that faces down, as it stands on the bed, back to overhang degrees from upright (default
 * 45), so it prints with no supports; 'standard' keeps the rack's own flank, which leans about 70° and needs them.
 * The model's print says how the thread prints standing: crest (its height over the pitch line, mm), lean (the
 * steepest the flank facing down leans from upright, degrees), sag (the area of that flank past the worm's own
 * overhang, seen from below, mm² for each mm of length) and flank (that flank whole, as [lean, area] by the degree).
 * length: along its axis, mm, carried in the model when given (printable reads it: how tall it stands to print).
 * @param {{ module: number, starts?: number, diameter?: number, length?: number, pressureAngle?: number, backlash?: number, hand?: 'right' | 'left', friction?: number, flanks?: 'printed' | 'standard', overhang?: number }} p
 */
export function wormModel(p) {
  const what = 'wormModel';
  if (!p || typeof p !== 'object')
    refuse('gears.input', `${what}: give it { module, starts, diameter }`, { field: 'p', got: p });
  // the module, pressure angle, backlash and hand, checked as every gear's are
  const c = common(
      what,
      { module: p.module, pressureAngle: p.pressureAngle, backlash: p.backlash, hand: p.hand },
      DEFAULTS,
    ),
    m = c.module,
    starts = p.starts ?? 1;
  if (!(Number.isInteger(starts) && starts >= 1 && starts <= 4))
    refuse('gears.input', `${what}: starts is a whole number from 1 to 4 (got ${shown(p.starts)})`, {
      field: 'starts',
      got: p.starts,
    });
  const d = p.diameter === undefined ? 10 * m : size(what, 'diameter', p.diameter);
  if (d < 2 * 1.25 * m + 4 * m)
    refuse(
      'gears.fit',
      `${what}: a pitch diameter of ${d} mm leaves under two modules of core under the threads (at least ${fmt(6.5 * m)} mm)`,
      { field: 'diameter', got: d },
    );
  const flanks = p.flanks ?? 'printed';
  if (!['printed', 'standard'].includes(flanks))
    refuse(
      'gears.input',
      `${what}: flanks is 'printed' (the flank facing down laid back, to print standing with no supports) or ` +
        `'standard' (got ${shown(p.flanks)})`,
      { field: 'flanks', got: p.flanks },
    );
  const limit = p.overhang ?? 45;
  if (!(isNum(limit) && limit >= 20 && limit <= 70))
    refuse(
      'gears.input',
      `${what}: overhang is the steepest a flank may lean from upright and still print, in degrees from 20 to 70 ` +
        `(got ${shown(p.overhang)})`,
      { field: 'overhang', got: p.overhang },
    );
  const mu =
      p.friction === undefined
        ? FRICTION
        : between(what, 'friction', p.friction, 0, 1, ' (the coefficient between the flanks)'),
    axialPitch = Math.PI * m,
    lead = starts * axialPitch;
  const gamma = Math.atan(lead / (Math.PI * d)),
    phi = Math.atan(mu),
    alpha = c.pressureAngle * DEG,
    backlash = c.backlash;
  // efficiency driving from the worm, through the normal pressure angle: tan γ (cos αn − μ tan γ) / (cos αn tan γ + μ)
  const an = Math.atan(Math.tan(alpha) * Math.cos(gamma));
  const efficiency = (Math.tan(gamma) * (Math.cos(an) - mu * Math.tan(gamma))) / (Math.cos(an) * Math.tan(gamma) + mu);
  const t = threadSection(m, starts, alpha / DEG, backlash, flanks === 'printed', limit);
  // How the thread prints standing: the steepest the flank facing down leans, and that flank seen from below, for each
  // mm of length (each start winds once round a lead; the steps are a pitch of the section), gathered by how far it
  // leans, to the degree: a printer that lays less than the worm was drawn for is judged from it (printable). sag is
  // what leans past the worm's own overhang
  const r = d / 2,
    under = (a, b) => (Math.PI * ((r + b) ** 2 - (r + a) ** 2)) / axialPitch,
    sag = t.rising.reduce((s, [deg, a, b]) => (deg > limit + 0.5 ? s + under(a, b) : s), 0),
    byLean = new Map();
  for (const [deg, a, b] of t.rising) byLean.set(Math.round(deg), (byLean.get(Math.round(deg)) ?? 0) + under(a, b));
  const flank = [...byLean].sort((x, y) => x[0] - y[0]).map(([deg, area]) => [deg, +area.toFixed(4)]);
  return {
    kind: 'worm',
    module: m,
    starts,
    pitch: d,
    tip: d + 2 * m,
    root: d - 2.5 * m,
    axialPitch,
    lead,
    hand: c.hand,
    pressureAngle: alpha / DEG,
    backlash,
    leadAngle: gamma / DEG,
    friction: mu,
    frictionEstimated: p.friction === undefined,
    frictionAngle: phi / DEG,
    locks: gamma < phi,
    efficiency,
    flanks,
    overhang: limit,
    print: { crest: t.crest, lean: t.lean, sag, flank },
    // its length along its axis, when given: what worm() draws, and how tall it stands to print (printable reads it)
    ...(p.length === undefined ? {} : { length: size(what, 'length', p.length) }),
  };
}

/**
 * A worm: the thread along z, from z = 0 to its length, its axis on z, to print standing on its end. With flanks
 * 'printed' (the default) the flank of the thread that faces down is laid back to the overhang (45°), and the flank
 * that faces up drives: turn a right-hand worm clockwise, seen from its top end, a left-hand one anticlockwise, and the
 * wheel pushes the worm back toward the end that was on the bed (printable() says so, as gear.pose).
 * @param {{ module: number, starts?: number, diameter?: number, length: number, bore?: number, pressureAngle?: number, backlash?: number, hand?: 'right' | 'left', flanks?: 'printed' | 'standard', overhang?: number, tolerance?: number }} p
 *   tolerance: how far the drawn faces may stray from the true thread, mm (0.001 to 0.1, default 0.01)
 */
export function worm(p) {
  // the length checked here first, so a worm with none is refused as worm's (wormModel takes one, or none)
  const length = size('worm', 'length', p?.length),
    w = wormModel(p),
    bore = p.bore == null || p.bore === 0 ? 0 : size('worm', 'bore', p.bore),
    m = w.module,
    r = w.pitch / 2;
  if (bore && !(bore < w.root - 2 * m))
    refuse('gears.fit', `worm: a bore of ${bore} mm leaves under a module of wall under the threads`, {
      field: 'bore',
      got: bore,
    });
  // the thread's axial section: the basic rack's tooth, its pitch line on the pitch radius (heights above it outward)
  const tol = toleranceOf('worm', p),
    laid = w.flanks === 'printed',
    { n, heightAt, crest } = threadSection(m, w.starts, w.pressureAngle, w.backlash, laid, w.overhang, tol);
  // the section across the axis at z = 0: the radius at angle θ is the thread's axial section's at u = −lead θ / 2π
  const sense = w.hand === 'left' ? -1 : 1,
    turn = 2 * Math.PI,
    radius = (t) => r + heightAt((-sense * w.lead * t) / turn);
  // up the axis the section turns: a turn for each lead, the thread's own helix, in steps few enough that the crest's
  // straight edges from one to the next stay within half of tol of it
  const steps = Math.max(2, Math.ceil(((length / w.lead) * turn) / (2 * Math.acos(1 - tol / 2 / (r + crest))))),
    step = (turn * length) / steps / w.lead;
  // one start's share of the section, from the middle of a space, and the same for each start round
  const share = turn / w.starts,
    angles = fewest(radius, share, n, 0.9 * tol, step);
  const section = Array.from({ length: w.starts }, (_, k) => angles.map((t) => [radius(t), t + k * share])).flat();
  const hole = Array.from({ length: bore ? 48 : 0 }, (_, i) => {
    const t = (turn * i) / 48;
    return [(bore / 2) * Math.cos(t), (bore / 2) * Math.sin(t)];
  });
  const turned = (k) =>
    section.map(([rho, t]) => {
      const a = t + sense * step * k;
      return [rho * Math.cos(a), rho * Math.sin(a), (length * k) / steps];
    });
  return standing(
    Array.from({ length: steps + 1 }, (_, k) => turned(k)),
    hole,
    length,
    sense,
  );
}

// The angles, from 0 and short of share, at which few points draw the thread within tol: from each, the furthest that
// keeps so, tried at every place of a fine reading (n of them). A face strays from the thread three ways, and the three
// are held together to tol: the radius it draws, straight between its points, against the thread's own there; how deep
// an edge cuts under its arc, which goes by how far round it runs, the further of a point's turn and a step's; and, on
// a flank, how far round its middle lies from halfway, toward the end further out, times the flank's slope there. (What
// the three leave out, and the reading's own error, are smaller again: the caller keeps a tenth of the tolerance back)
function fewest(radius, share, n, tol, step) {
  const fine = Array.from({ length: n + 1 }, (_, i) => radius((share * i) / n));
  const within = (i, j) => {
    const span = (share * (j - i)) / n,
      round = Math.max(span, step),
      cut = Math.max(fine[i], fine[j]) * (1 - Math.cos(round / 2)),
      lies = ((round / span) * (fine[j] - fine[i]) ** 2) / (4 * Math.min(fine[i], fine[j]));
    for (let k = i; k <= j; k++) {
      const drawn = fine[i] + ((fine[j] - fine[i]) * (k - i)) / (j - i);
      if (cut + lies + Math.abs(fine[k] - drawn) > tol) return false;
    }
    return true;
  };
  const out = [];
  for (let i = 0, j; i < n; i = j) {
    out.push((share * i) / n);
    for (j = i + 1; j < n && within(i, j + 1);) j++;
  }
  return out;
}

// The worm's solid: its section turned up the axis, a loop of points at each step of the height, and its bore straight
// through (no loop for none). Each four-cornered face of the thread is cut across its short way: no edge then turns
// further round the crest than a point's turn or a step's. Cut the long way, an edge would span the two at once, and cut
// four times as deep
function standing(levels, hole, length, sense) {
  const faces = [];
  for (let k = 1; k < levels.length; k++) {
    const [lo, hi] = [levels[k - 1], levels[k]];
    lo.forEach((a, i) => {
      const j = (i + 1) % lo.length,
        [b, c, d] = [lo[j], hi[j], hi[i]];
      faces.push(
        ...(sense > 0
          ? [
              [a, b, d],
              [b, c, d],
            ]
          : [
              [a, b, c],
              [a, c, d],
            ]),
      );
    });
  }
  const up = (z) => hole.map(([x, y]) => [x, y, z]);
  hole.forEach((_, i) => {
    const j = (i + 1) % hole.length;
    faces.push([up(0)[j], up(0)[i], up(length)[i], up(length)[j]]);
  });
  const cap = (z, loop) => {
    const sides = [loop, up(z).reverse()].flatMap((pts) => pts.map((q, i) => [q, pts[(i + 1) % pts.length]]));
    return slice.toPolygons(slice.create(sides));
  };
  return geom3.create([
    ...faces.map((f) => poly3.create(f)),
    ...cap(length, levels.at(-1)),
    ...cap(0, levels[0]).map((f) => poly3.invert(f)),
  ]);
}

// The wheel's parameters, as an object, before anything reads them
function wheelGiven(what, p, form) {
  if (!p || typeof p !== 'object')
    refuse('gears.input', `${what}: give the wheel as ${form}, after the worm's parameters (got ${shown(p)})`, {
      field: 'wheel',
      got: p,
    });
  if (!(Number.isInteger(p.teeth) && p.teeth >= 1))
    refuse('gears.input', `${what}: the wheel's teeth is a whole number (got ${shown(p.teeth)})`, {
      field: 'teeth',
      got: p.teeth,
    });
}

/**
 * The wheel a worm drives: a helical gear at the worm's lead angle, of the worm's hand, its transverse module the
 * worm's axial module. @param {object} wormSpec the worm's parameters @param {{ teeth: number, width: number, bore?: number, shift?: number, chamfer?: number, tolerance?: number }} p (tolerance: as a helical gear's, mm)
 */
export function wormWheel(wormSpec, p) {
  const w = wormModel(wormSpec);
  wheelGiven('wormWheel', p, '{ teeth, width }');
  return helical({
    module: w.module,
    teeth: p.teeth,
    width: p.width,
    bore: p.bore,
    shift: p.shift,
    pressureAngle: w.pressureAngle,
    backlash: w.backlash,
    helix: w.leadAngle,
    hand: w.hand,
    chamfer: p.chamfer,
    tolerance: p.tolerance,
  });
}

/**
 * How a worm drives its wheel: the centre distance (axes crossed at 90°), turns of the wheel for one of the worm,
 * whether it locks, and how efficient it is. @param {object} wormSpec @param {{ teeth: number, shift?: number }} wheel
 */
export function wormMesh(wormSpec, wheel) {
  const w = wormModel(wormSpec);
  wheelGiven('wormMesh', wheel, '{ teeth }');
  const g = gearModel({
    module: w.module,
    teeth: wheel.teeth,
    shift: wheel.shift ?? 0,
    pressureAngle: w.pressureAngle,
    helix: w.leadAngle,
    hand: w.hand,
  });
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  const ratio = w.starts / g.teeth;
  f(
    'info',
    `${g.teeth / w.starts} turns of the worm for one of the wheel; lead angle ${fmt(w.leadAngle, 2)}°`,
    'worm.ratio',
    { ratio },
  );
  // The lock rests on the friction between the flanks, which printing makes hard to know: when none is given it is an
  // estimate, so say so; either way, a print to be trusted with a load is one to try holding that load
  const mu = w.frictionEstimated
      ? `an estimated μ of ${w.friction} for printed PLA on PLA`
      : `μ ${w.friction}, the friction given`,
    hold = 'hang the load on the printed pair and see it hold before trusting it';
  if (w.locks)
    f(
      'pass',
      `it should lock: the lead angle (${fmt(w.leadAngle, 2)}°) is under the friction angle (${fmt(w.frictionAngle, 1)}° at ${mu}), so the wheel can't turn the worm; ${hold}. ${fmt(w.efficiency * 100, 0)}% efficient driving`,
      'worm.locks',
      { locks: true, friction: w.friction, estimated: w.frictionEstimated },
    );
  else
    f(
      'info',
      `it doesn't lock: the lead angle (${fmt(w.leadAngle, 2)}°) is over the friction angle (${fmt(w.frictionAngle, 1)}° at ${mu}), so a load on the wheel can turn the worm back; ${fmt(w.efficiency * 100, 0)}% efficient driving`,
      'worm.locks',
      { locks: false, friction: w.friction, estimated: w.frictionEstimated },
    );
  // The contact ratio in the wheel's middle plane, where the worm's thread is a rack: from where the wheel's tips
  // leave the line of action to where the thread's crest does, over the base pitch. Laid back for printing, the
  // thread's crest is lower, so the flank that drives (the one that faced up) is shorter
  const at = Math.acos(g.base / g.pitch),
    toTip = Math.sqrt((g.tip / 2) ** 2 - (g.base / 2) ** 2) - (g.pitch / 2) * Math.sin(at),
    ratioWith = (h) => (toTip + h / Math.sin(at)) / (Math.PI * w.module * Math.cos(at)),
    full = ratioWith(w.module - (wheel.shift ?? 0) * w.module),
    drawn = ratioWith(Math.min(w.print.crest, w.module) - (wheel.shift ?? 0) * w.module);
  if (w.flanks === 'printed')
    f(
      drawn < 1.2 ? 'warn' : 'info',
      `the thread's flank that faces down as it prints is laid back to ${fmt(w.overhang, 1)}°, so it drives on the flank that faced up: ` +
        `a contact ratio of about ${fmt(drawn, 2)} that way (${fmt(full, 2)} with the rack's full flank); ` +
        `driven the other way, the laid-back flank meets the wheel's teeth near their tips only, for light loads` +
        (drawn < 1.2
          ? `: under 1.2 a tooth can let go before the next takes up; flanks: 'standard' (printed with supports)`
          : ''),
      'worm.flanks',
      { contact: +drawn.toFixed(3), full: +full.toFixed(3) },
    );
  if (w.leadAngle > 25)
    f(
      'warn',
      `a lead angle of ${fmt(w.leadAngle, 1)}° is steep for a worm: the wheel's teeth lean as much, and print poorly past about 45° at their tips`,
      'worm.lead',
    );
  return {
    centre: (w.pitch + g.pitch) / 2 + (wheel.shift ?? 0) * w.module,
    ratio,
    locks: w.locks,
    efficiency: w.efficiency,
    leadAngle: w.leadAngle,
    findings: out,
  };
}
