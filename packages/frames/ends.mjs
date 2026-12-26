// Printed parts for a beam's end: an end cap pushed into the slots and the bore, a foot and a stacking foot screwed into
// the end's tapped bore, a levelling foot whose pad screws up and down a printed thread (or holds a bought foot's stud
// in a nut), and a castor plate that carries a castor's top plate under the end. Each is drawn from the profile's, the
// thread's and the printer's rules, prints without supports with a plain first layer, and reports its grams and its
// margin at a named load.
//
// The frame of each (its fitted pose) is the end's address frame on the beam (x1.a, x1.b): z out of the end, the
// part on +z from the end's face at z = 0, x along the beam's top (its section's y), y = z × x. Seen from outside end
// a the section lies mirrored, so a section's point (sx, sy) is at (sy, sx) at end a and (sy, -sx) at end b. Units: mm,
// N, grams.
import jscad from '@jscad/modeling';
import {
  hole,
  counterbore,
  nutPocket,
  thread as printedThread,
  fixingModel,
  holeModel,
  engagement,
  DEFAULTS as FIX,
  nutModel,
  washerModel,
  lengthFor,
} from '@rulecad/fixings';
import { FITTING_DEFAULTS, options, profileOf, ccw, combine, screwOf, seatLimit, seatSays } from './fitting.mjs';
import { partSetup, loadOk, weigh, closingFindings, bendMargin, marginFinding } from './panel.mjs';
import { JOIN_TAP } from './join.mjs';
import { section } from './profile.mjs';
import {
  isNum,
  shown,
  mm2 as mm,
  r3,
  up,
  finding,
  ruleAt,
  passOn,
  reason,
  rethrowUnloaded,
} from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
/**
 * @typedef {import('./profile.mjs').FrameModel} FrameModel a part's model: its kind, name, figures and findings
 */
/**
 * @typedef {import('./profile.mjs').Solid} Solid a JSCAD solid (geom3)
 */

const { polygon, cylinder, circle } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions,
  { union, subtract } = jscad.booleans,
  { hull } = jscad.hulls;
const { translate, transform } = jscad.transforms,
  { offset } = jscad.expansions;
const CHECKED = '2026-11-17';
const an = (t) => `${/^(M|[aeiou8])/i.test(String(t)) ? 'an' : 'a'} ${t}`; // (an M5, a 6-32)
const rule = ruleAt(CHECKED);
const prism = (loop, h) => extrudeLinear({ height: h }, polygon({ points: ccw(loop) }));
const short = (p) => p.name.replace(/^profile-/, '');

/**
 * The working figures of the end parts, each with what it rests on.
 * @type {Record<string, import('@rulecad/fixings/internal').Rule>}
 */
export const END_DEFAULTS = {
  cap: rule(
    2,
    'mm',
    "An end cap's plate is this thick",
    'default',
    'A working figure of @rulecad/frames: ten layers, stiff enough to push on by hand',
  ),
  plug: rule(
    5,
    'mm',
    "How far an end cap's pegs reach into the slots and the bore",
    'estimate',
    'A working figure of @rulecad/frames, to be checked by a test print',
  ),
  root: rule(
    0.4,
    'mm',
    "A peg's root is chamfered this much at 45°, so it has no square inside corner",
    'default',
    "A working figure of @rulecad/frames: the printer's chamfer (x1c.chamfer)",
  ),
  rim: rule(
    2,
    'mm',
    "A foot reaches this far past the beam's outline each way",
    'default',
    'A working figure of @rulecad/frames',
  ),
  load: rule(
    250,
    'N',
    'The design load on one foot or castor where none is given: a quarter of a 100 kg machine with some over',
    'default',
    'A working figure of @rulecad/frames, so every foot is sized and compared at one named load',
  ),
  stud: rule(
    'M12',
    '',
    "A printed levelling foot's thread: coarse enough to print well and to turn by hand. Where the screw into the beam's end is too big a head to pass its bore, the foot takes the first of END_DEFAULTS.studs that it does pass",
    'default',
    'A working figure of @rulecad/frames: @rulecad/fixings prints threads of M6 and over',
  ),
  studs: rule(
    ['M12', 'Tr16x4', 'Tr20x4', 'Tr24x5'],
    '',
    "The printed levelling foot's threads, in order of size: the foot takes the first whose bore (its minor diameter: 0.8 of an M thread's, the diameter less the pitch for a trapezoidal one) passes the head of the screw into the beam's end. Trapezoidal threads print well large and turn smoothly",
    'spec',
    'DIN 103 (ISO metric trapezoidal threads): Tr16x4, Tr20x4 and Tr24x5 with internal minor diameters 12, 16 and 19 mm, as tabled at amesweb.info/Screws/trapezoidal-thread-chart.aspx; M12 from @rulecad/fixings',
  ),
  range: rule(
    10,
    'mm',
    "How far a levelling foot's pad screws in and out",
    'default',
    'A working figure of @rulecad/frames',
  ),
  engage: rule(
    1,
    '× diameter',
    "A levelling foot's pad keeps at least this much of its thread engaged at its lowest",
    'estimate',
    "A working figure of @rulecad/frames: a printed thread's engagement",
  ),
  top: rule(
    3,
    'mm',
    "A castor's top plate is taken as this thick, for the length of the bolts through it, where its castor plate is given no top",
    'estimate',
    "A working figure of @rulecad/frames: pressed-steel castor top plates are commonly 2 to 3 mm thick. Give the castor's own, from its maker's drawing",
  ),
  socket: rule(
    5,
    'mm',
    "How deep a stacking foot's socket goes over the end of the beam below",
    'default',
    'A working figure of @rulecad/frames',
  ),
};

// A levelling foot's stud: its major diameter and the bore through it (an M thread's from @rulecad/fixings, its core
// taken as 0.8 of the major; a trapezoidal one's minor diameter, its diameter less its pitch, as DIN 103 gives)
const TR_STUD = /^tr\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)$/i;
function studOf(stud) {
  const t = TR_STUD.exec(String(stud).trim());
  if (t) return { major: Number(t[1]), core: r3(Number(t[1]) - Number(t[2])) };
  const f = fixingModel(stud);
  return { major: f.major, core: r3(f.major * 0.8) };
}

// The end's place of a section's point
const toEnd = (end) => (end === 'b' ? ([sx, sy]) => [sy, -sx] : ([sx, sy]) => [sy, sx]);
function endSetup(what, profile, o, keys) {
  options(what, o, keys);
  const end = o.end ?? 'a';
  if (!['a', 'b'].includes(end))
    refuse('frames.input', `${what}: end is a or b, the beam's end it goes on (got ${shown(o.end)})`, {
      field: 'end',
      got: o.end,
    });
  const p = profileOf(what, profile, o.given ?? {}),
    k = partSetup(what, o);
  const rect = (m, rad) => {
    const hw = p.width / 2 + m,
      hh = p.height / 2 + m,
      map = toEnd(end);
    return roundRect(
      [
        [-hw, -hh],
        [hw, hh],
      ],
      rad,
    ).map(map);
  };
  return { end, p, k, rect, map: toEnd(end) };
}
// A rectangle [lo, hi] with its corners rounded r, as a loop
function roundRect([[x0, y0], [x1, y1]], r, n = 6) {
  if (!(r > 0))
    return [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
  const out = [],
    cs = [
      [x1 - r, y0 + r, -Math.PI / 2],
      [x1 - r, y1 - r, 0],
      [x0 + r, y1 - r, Math.PI / 2],
      [x0 + r, y0 + r, Math.PI],
    ];
  for (const [cx, cy, a0] of cs)
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (Math.PI / 2);
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  return out;
}
// The end's tapped bore: refused by name where the profile has none
function boreOf(what, p) {
  const b = (p.bores ?? []).find((x) => x.thread);
  if (!b)
    refuse(
      'frames.fit',
      `${what}: ${p.name} has no bore with a thread in its end, so nothing screws into it: an end cap pushes in, or a bracket holds the end`,
      { field: 'sizes' },
    );
  if ((p.bores ?? []).filter((x) => x.thread).length > 1)
    refuse('frames.fit', `${what}: ${p.name} has ${p.bores.length} end bores: a foot is drawn for one in the middle`, {
      field: 'sizes',
    });
  return b;
}
// The screw into the end's bore through a floor f thick: the shortest sold that engages the aluminium as fixings asks
// and stops short of a tap as deep as a join's (JOIN_TAP)
function endScrew(thread, f) {
  const fx = fixingModel(thread),
    need = engagement(thread, { depth: 1, material: 'aluminium' }).need,
    tap = r3(need + FIX.tip_room.value + JOIN_TAP.value * fx.major);
  const L =
    [...(fx.figures.lengths?.value ?? [])]
      .sort((a, b) => a - b)
      .find((x) => x >= f + need - 1e-9 && x <= f + tap + 1e-9) ?? null;
  return { thread: fx.thread, need: r3(need), tap, length: L };
}
// A peg's root: a 45° chamfer r round its foot (a hull of the peg's outline grown by r at z0 and the outline at z0 + r)
function rooted(loop, h, r, z0 = 0) {
  const g = polygon({ points: ccw(loop) }),
    wide = offset({ delta: r, corners: 'chamfer' }, g);
  const slab = (s, z) => translate([0, 0, z], extrudeLinear({ height: 0.01 }, s));
  return union(translate([0, 0, z0], extrudeLinear({ height: h }, g)), hull(slab(wide, z0), slab(g, z0 + r)));
}
function ending(m, k, fits) {
  if (fits?.printed)
    m.findings.unshift(
      finding(
        'info',
        `${fits.thread} cap through ${mm(fits.floor)} mm of floor into the printed end's own ${fits.thread} fixing, a heat-set insert or a captive nut in its bore's place (the beam's printed ends say which): the fasten check chooses its length`,
        'fitting.screw',
        { values: { floor: fits.floor } },
      ),
    );
  else if (fits)
    m.findings.unshift(
      finding(
        fits.length ? 'pass' : 'warn',
        fits.length
          ? `${fits.thread}x${fits.length} cap into the end's tapped bore: through ${mm(fits.floor)} mm of floor, ${mm(fits.need)} mm or more into the aluminium, inside a tap ${mm(fits.tap)} mm deep (the beam's end is tapped ${fits.thread} that deep: a tap op at its bore)`
          : `no ${fits.thread} cap screw sold reaches ${mm(fits.need)} mm into the tapped end and stops inside a ${mm(fits.tap)} mm tap: the fasten check chooses`,
        'fitting.screw',
        { values: { length: fits.length, need: fits.need, tap: fits.tap, floor: fits.floor } },
      ),
    );
  // the plastic under the screw's head: what it takes, and so the torque to tighten the screw to (#377)
  if (fits) {
    const st = seatOf(fits.thread, k);
    m.findings.splice(
      1,
      0,
      finding(
        'info',
        `tighten the ${fits.thread} cap into the end to ${mm(st.torque)} N·m at most: its head bears on ${mm(st.area)} mm² of ${k.mat.name.toUpperCase()}, ${seatSays(st)}`,
        'fitting.torque',
        { values: { torque: st.torque, takes: st.takes, clamp: st.clamp, full: st.full, area: st.area } },
      ),
    );
  }
}
// What the plastic under a cap head takes, and the most torque to tighten its screw to (fitting.mjs's seatLimit)
const seatOf = (thread, k, washer = false) => seatLimit(thread, 'cap', k.mat, k.pr, washer);

// ---------- an end cap ----------
/**
 * A printed end cap: a plate the size of the beam's outline, pegs pushed into each slot's opening and into the end's
 * bore, their roots chamfered. It prints plate down, pegs up. @param {string | object} profile
 * @param {{ end?: 'a' | 'b', thickness?: number, printer?: object, material?: string | object, given?: object }} [o]
 * @returns {FrameModel} its model
 */
export function endCapModel(profile, o = {}) {
  const what = 'endCapModel',
    { end, p, k, rect, map } = endSetup(what, profile, o, ['end', 'thickness', 'printer', 'material', 'given']);
  const t = o.thickness ?? END_DEFAULTS.cap.value;
  if (!(isNum(t) && t >= 2 * k.layer))
    refuse('frames.input', `${what}: thickness is the plate's, in mm, two layers or more (got ${shown(o.thickness)})`, {
      field: 'thickness',
      got: o.thickness,
    });
  const pegs = [];
  for (const face of ['top', 'bottom', 'front', 'back'])
    for (const pl of p.faces[face] ?? []) {
      if (!pl.slot) continue;
      const s = p.slots[pl.slot],
        a = s.opening / 2 - k.fit,
        n0 = -s.lip,
        n1 = -k.fit,
        P = (u, v) => [pl.at[0] + pl.along[0] * u + pl.normal[0] * v, pl.at[1] + pl.along[1] * u + pl.normal[1] * v];
      if (a > k.line && s.lip > 2 * k.fit)
        pegs.push({ slot: pl.slot, loop: [P(-a, n0), P(a, n0), P(a, n1), P(-a, n1)].map(map) });
    }
  for (const b of p.bores ?? [])
    pegs.push({
      bore: true,
      loop: Array.from({ length: 24 }, (_, i) => {
        const r = b.diameter / 2 - k.fit / 2,
          q = (i / 24) * 2 * Math.PI;
        return [b.at[0] + r * Math.cos(q), b.at[1] + r * Math.sin(q)];
      }).map(map),
    });
  const m = {
    kind: 'fitting',
    fitting: 'end-cap',
    name: `end-cap-${short(p)}`,
    title: `printed end cap for ${short(p)}`,
    profile: p.name,
    end,
    thickness: t,
    plug: END_DEFAULTS.plug.value,
    outline: rect(-k.fit / 2, Math.max(0, p.cornerRadius ?? 0)),
    pegs,
    screws: [],
    load: { force: 0, what: 'none: it is pushed on' },
    stress: 0,
    margin: Infinity,
    size: { thickness: t, pegs: pegs.length, plug: END_DEFAULTS.plug.value },
    volume: 0,
    grams: 0,
    material: k.mat.name,
    printer: k.pr.name,
    findings: [],
    rests: ['cap', 'plug', 'root'].map((x) => ({
      name: `END_DEFAULTS.${x}`,
      value: END_DEFAULTS[x].value,
      kind: END_DEFAULTS[x].kind,
    })),
  };
  weigh(m, endCap(m), k.density);
  m.findings.push(
    finding(
      'info',
      `${m.title}: a ${mm(t)} mm plate the beam's outline less half the fit, ${pegs.filter((x) => x.slot).length} pegs ${mm(m.plug)} mm into the slots' openings and ${pegs.some((x) => x.bore) ? 'one into the bore' : 'no bore'}, each the opening less the fit (an estimate of a push fit: try one)`,
      'fitting.size',
      { values: { ...m.size } },
    ),
  );
  m.findings.push(
    finding(
      'info',
      'it is drawn to print plate down, its pegs up, their roots chamfered 45°: a plain first layer, no supports',
      'fitting.printable',
      { values: { pose: 'plate down' } },
    ),
  );
  m.findings.push(
    finding('info', `it weighs ${mm(m.grams)} g of ${m.material} (${mm(m.volume)} mm³)`, 'fitting.mass', {
      values: { grams: m.grams, volume: m.volume },
    }),
  );
  return m;
}
/**
 * An end cap's solid: plate down, pegs up to print (pose 'print'), or fitted on the end (pose 'fit'), its pegs into
 * the beam; `tongues: false` leaves the pegs off (the plate alone, as an overlap check measures it, since the pegs
 * stand inside the beam's envelope). @param {object} m @param {{ pose?: 'print' | 'fit', tongues?: boolean }} [o] @returns {Solid}
 */
export function endCap(m, o = {}) {
  if (m?.fitting !== 'end-cap')
    refuse('frames.kind', `endCap: give an end cap's model (endCapModel), not ${shown(m)}`, { field: 'model', got: m });
  const t = m.thickness,
    flip = (pts) => pts.map(([x, y]) => [x, -y]),
    pegs = o.tongues === false ? [] : m.pegs;
  const g = union(
    prism(flip(m.outline), t),
    ...pegs.map((q) => rooted(flip(q.loop), m.plug, END_DEFAULTS.root.value, t)),
  );
  return Object.assign(o.pose === 'fit' ? transform([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, t, 1], g) : g, {
    model: m,
  });
}

// ---------- feet ----------
const FEET = ['foot', 'levelling-foot', 'castor-plate', 'stacking-foot'];
const PAD_FOOT = 4; // (a printed levelling foot's pad: the disc it stands on is this high, under its chamfer and stem)
// What bears a foot's load: the smaller of its pad (or a bought stud's nut seat) and the beam's own section, which is
// all of the beam's end that touches it (#378)
function bearsOn(p, pad, nut = null) {
  const sec = section(p, { torsion: false }).area,
    on = [['pad', pad], ['section', sec], ...(nut != null ? [['nut', nut]] : [])].reduce((a, b) =>
      b[1] < a[1] ? b : a,
    );
  return { on: on[0], area: r3(on[1]), pad: r3(pad), section: r3(sec), ...(nut != null ? { nut: r3(nut) } : {}) };
}
const bearSaid = (b) =>
  !b
    ? ''
    : ` on ${mm(b.area)} mm² ${b.on === 'section' ? "of the beam's section (its pad is wider)" : b.on === 'nut' ? "under the stud's nut (its hex seat less the stud's hole)" : 'of its pad (less its counterbore)'}`;
// A foot's load in words, at F N
function loadWhat(kind, F, o = {}) {
  if (kind === 'foot') return `${mm(F)} N down the beam onto the floor`;
  if (kind === 'levelling-foot')
    return o.printed
      ? `${mm(F)} N down the foot, and a tenth of it across the pad's stem`
      : `${mm(F)} N down the stud's nut onto the body`;
  if (kind === 'castor-plate')
    return `${mm(F)} N up the castor, half on each pair of its bolts, ${mm(o.lever)} mm past the beam's edge`;
  return `${mm(F)} N of the frame above on the beam below, through the floor`;
}
// What a foot's load does to it, for its fitting.margin
function marginSaid(m) {
  const at = `${mm(m.stress)} MPa`;
  if (m.fitting === 'castor-plate') return `under ${m.load.what}, it bends at the beam's edge to ${at}`;
  if (m.fitting === 'levelling-foot' && m.printed) return `under ${m.load.what}, the stem bends to ${at}`;
  if (m.fitting === 'levelling-foot') return `under ${m.load.what}, the body bears to ${at}${bearSaid(m.bearing)}`;
  return `under ${m.load.what}, it bears at ${at}${bearSaid(m.bearing)}`;
}
// A castor plate's bolts: tightened as the seat allows, each clamps the castor with twice its share of the load
// (a quarter of it), or the seat warns
function boltsFinding(m, F) {
  const share = F / 4,
    enough = m.bolts.clamp >= FITTING_DEFAULTS.margin.value * share;
  return finding(
    enough ? 'pass' : 'warn',
    `${m.bolts.said}. ${enough ? `That clamps it with ${Math.round(m.bolts.clamp)} N, more than twice its share of the load (${mm(share)} N)` : `That clamps it with ${Math.round(m.bolts.clamp)} N, less than twice its share of the load (${mm(share)} N): a castor with more or larger bolts`}. The plastic's strength under a head is an estimate`,
    'fitting.seat',
    { values: { ...m.bolts.values, share: r3(share) } },
  );
}

/**
 * A foot, a levelling foot, a castor plate or a stacking foot as drawn, judged at another load: the frame's reaction
 * at the end it stands under, where that is known. Its sizes stay as drawn (a castor plate's thickness is sized from
 * the load it was drawn for: give that load to size it for this one), its stress scales with the load, and its
 * fitting.margin (and a castor plate's fitting.seat) are said again at this load.
 * @param {object} m the part's model (footModel, levellingFootModel, castorPlateModel, stackingFootModel)
 * @param {number} F the load, N @param {{ from?: string }} [o] from: where the load comes from, said after it
 * @returns {FrameModel} the model at that load: load, stress, margin and findings changed, drawnFor the load it was drawn for
 */
export function footAt(m, F, o = {}) {
  if (!FEET.includes(m?.fitting))
    refuse(
      'frames.kind',
      `footAt: give a foot's, a levelling foot's, a castor plate's or a stacking foot's model, not ${shown(m?.fitting ?? m)}`,
      { field: 'input' },
    );
  loadOk('footAt', F, 'the force on the foot');
  if (o.from != null && typeof o.from !== 'string')
    refuse('frames.input', `footAt: from is where the load comes from, in words (got ${shown(o.from)})`, {
      field: 'from',
      got: o.from,
    });
  const was = m.load.force,
    stress = r3((m.stress * F) / was),
    at = {
      ...m,
      load: {
        ...m.load,
        force: F,
        what: `${loadWhat(m.fitting, F, { printed: m.printed, lever: m.load.lever })}${o.from ? ` (${o.from})` : ''}`,
      },
      stress,
      margin: r3(m.strength / stress),
      drawnFor: m.drawnFor ?? was,
    };
  at.findings = m.findings.map((x) =>
    x.code === 'fitting.margin'
      ? marginFinding(at, m.strength, marginSaid(at))
      : x.code === 'fitting.seat' && m.bolts
        ? boltsFinding(at, F)
        : x,
  );
  return at;
}
// A pad on the end: the outline grown by rim, a counterbore for the screw into the end's bore from its far side
function padModel(what, kind, profile, o, keys, printedEnd = null) {
  const { end, p, k, rect, map } = endSetup(what, profile, o, keys),
    bore = boreOf(what, p);
  // (a foot's thread given: the end is a printed beam's, its screw into an insert or a captive nut in the bore's place)
  if (printedEnd != null) {
    let fx;
    try {
      fx = fixingModel(printedEnd);
    } catch (failed) {
      rethrowUnloaded(failed);
      refuse('frames.input', `${what}: thread is the printed end's thread, as 'M3' (got ${shown(printedEnd)})`, {
        field: 'thread',
        got: printedEnd,
      });
    }
    if (fx.major > bore.diameter + 1e-9)
      refuse(
        'frames.fit',
        `${what}: an ${printedEnd} screw does not pass up ${p.name}'s ${mm(bore.diameter)} mm bore: a printed end takes a thread no wider than its bore`,
        { field: 'sizes' },
      );
  }
  const b = printedEnd != null ? { ...bore, thread: printedEnd, printed: true } : bore;
  loadOk(what, o.load, 'the force on the foot, down the beam');
  const F = o.load ?? END_DEFAULTS.load.value,
    sc = screwOf(what, b.thread, 'cap', k.pr),
    rim = END_DEFAULTS.rim.value;
  // (the tap goes in that bore alone: where the end has several, by its number, a.1, so the others stay plain holes)
  const tapAt = p.bores.length > 1 ? `${end}.${p.bores.indexOf(bore) + 1}` : end;
  return { end, p, k, rect, map, b, F, sc, rim, tapAt };
}

/**
 * A printed foot under a beam's end: a pad the beam's outline and a rim wider, screwed into the end's tapped bore
 * through a counterbore in its underside. It prints as it stands, the beam's side down. Its margin is the plastic's
 * strength over the bearing stress under the named load.
 * @param {string | object} profile @param {{ end?: 'a' | 'b', thread?: string, load?: number, printer?: object, material?: string | object, given?: object }} [o]
 *   thread: for a printed beam's end, which takes a screw of this thread in an insert or a captive nut in its bore's place
 * @returns {FrameModel} its model: screws (into the bore), ops (the tap the beam's end needs)
 */
export function footModel(profile, o = {}) {
  const what = 'footModel',
    s = padModel(
      what,
      'foot',
      profile,
      o,
      ['end', 'thread', 'load', 'printer', 'material', 'given'],
      o?.thread ?? null,
    ),
    { p, k, b, F, sc, rim } = s;
  const floor = Math.max(up(FITTING_DEFAULTS.least.value * sc.major, k.layer), up(4 * k.layer, k.layer)),
    sink = up((fixingModel(b.thread).figures.head_height?.value ?? sc.major) + 0.5, k.layer),
    t = r3(floor + sink);
  // the end bears on the pad over the smaller of the pad (less its counterbore) and the beam's own section (#378)
  const bearing = bearsOn(p, (p.width + 2 * rim) * (p.height + 2 * rim) - (Math.PI * (sc.dk + 1) ** 2) / 4),
    stress = r3(F / bearing.area),
    margin = r3(k.S / stress),
    fits = b.printed
      ? { thread: b.thread, floor, printed: true, length: null, tap: null }
      : { ...endScrew(b.thread, floor), floor };
  const at = s.map(b.at);
  const m = {
    kind: 'fitting',
    fitting: 'foot',
    name: `foot-${short(p)}`,
    title: `printed foot for ${short(p)}`,
    profile: p.name,
    end: s.end,
    thread: b.thread,
    thickness: t,
    floor,
    sink,
    rim,
    outline: s.rect(rim, rim + (p.cornerRadius ?? 0)),
    bore: at,
    screws: [
      {
        thread: b.thread,
        head: 'cap',
        grip: floor,
        at: [at[0], at[1], floor],
        axis: [0, 0, -1],
        into: 'bore',
        length: fits.length,
      },
    ],
    ops: [{ op: 'tap', at: s.tapAt, thread: b.thread, ...(fits.tap != null ? { depth: fits.tap } : {}) }],
    load: { force: F, what: loadWhat('foot', F) },
    stress,
    margin,
    strength: k.S,
    bearing,
    size: { thickness: t, floor, rim },
    volume: 0,
    grams: 0,
    material: k.mat.name,
    printer: k.pr.name,
    findings: [],
    rests: [
      { name: `${k.mat.name}.strength`, value: k.S },
      ...['rim', 'load'].map((x) => ({
        name: `END_DEFAULTS.${x}`,
        value: END_DEFAULTS[x].value,
        kind: END_DEFAULTS[x].kind,
      })),
    ],
  };
  weigh(m, foot(m, { printer: k.pr }), k.density);
  ending(m, k, fits);
  closingFindings(m, {
    S: k.S,
    sizeText: `${mm(t)} mm thick (a ${mm(floor)} mm floor under a ${mm(sink)} mm counterbore for the head), ${mm(rim)} mm past the beam each way`,
    marginText: marginSaid(m),
    pose: "as it stands, the beam's side down, its counterbore opening up",
  });
  return m;
}
/** A foot's solid, as it prints and as it is fitted (the same pose). @param {object} m @param {{ printer?: object, pose?: string }} [o] @returns {Solid} */
export function foot(m, o = {}) {
  if (m?.fitting !== 'foot')
    refuse('frames.kind', `foot: give a foot's model (footModel), not ${shown(m)}`, { field: 'model', got: m });
  const pr = o.printer,
    cb = counterbore(m.thread, {
      head: 'cap',
      depth: m.sink + 0.01,
      length: m.thickness + 2,
      into: '-z',
      at: [m.bore[0], m.bore[1], m.thickness],
      ...(pr ? { printer: pr } : {}),
    });
  return Object.assign(combine([prism(m.outline, m.thickness)], [cb], o.ops), { model: m });
}

/**
 * A printed levelling foot: a body screwed to the end's tapped bore, and a pad that screws up and down in it, on a
 * printed thread (stud 'printed', default, M12 from @rulecad/fixings' threads) or a bought levelling foot's stud held
 * in a hex nut sunk in the body (stud: its thread, as 'M8'). The body's screw goes in first, through the stud's bore.
 * Both parts print as they stand, threads upright.
 * @param {string | object} profile @param {{ end?: 'a' | 'b', stud?: string, range?: number, load?: number, printer?: object, material?: string | object, given?: object }} [o]
 * @returns {FrameModel} its model: parts body and pad (or the bought stud), range, screws, ops
 */
export function levellingFootModel(profile, o = {}) {
  const what = 'levellingFootModel',
    s = padModel(what, 'levelling', profile, o, ['end', 'stud', 'range', 'load', 'printer', 'material', 'given']),
    { p, k, b, F, sc } = s;
  const tr = typeof o.stud === 'string' && TR_STUD.test(o.stud.trim()),
    auto = o.stud == null || o.stud === 'printed',
    printed = auto || tr,
    range = o.range ?? END_DEFAULTS.range.value;
  if (!(isNum(range) && range > 0 && range <= 40))
    refuse(
      'frames.input',
      `${what}: range is how far the pad screws in and out, in mm, above 0 and up to 40 (got ${shown(o.range)})`,
      { field: 'range', got: o.range },
    );
  // the printed thread: the first of END_DEFAULTS.studs whose bore passes the head of the screw into the beam's end
  const passes = (x) => studOf(x).core >= sc.dk + 2 * k.fit,
    first = END_DEFAULTS.studs.value.find(passes);
  let stud = auto ? first : tr ? o.stud.trim().replace(/^tr/i, 'Tr') : o.stud,
    st;
  if (auto && !stud)
    refuse(
      'frames.fit',
      `${what}: no printed stud of ${END_DEFAULTS.studs.value.join(', ')} (END_DEFAULTS.studs) has a bore wide enough for ${b.thread}'s ${mm(sc.dk)} mm head to pass: give a bought foot's stud, as 'M10'`,
      { field: 'input' },
    );
  try {
    st = studOf(stud);
  } catch (e) {
    rethrowUnloaded(e);
    passOn(
      e,
      `${what}: stud is 'printed' (the first of ${END_DEFAULTS.studs.value.join(', ')} that fits), a printed trapezoidal thread as 'Tr20x4', or a bought foot's thread, as 'M8' (got ${shown(o.stud)}): ${reason(e)}`,
    );
  }
  const head = fixingModel(b.thread).figures.head_height?.value ?? sc.major;
  if (printed && !passes(stud))
    refuse(
      'frames.fit',
      `${what}: a printed ${stud} stud's bore (${mm(st.core)} mm) is too small for ${b.thread}'s ${mm(sc.dk)} mm head to pass${first ? `: give stud ${JSON.stringify(first)}, or leave stud out and the foot takes it` : ''}`,
      { field: 'sizes' },
    );
  const floor = up(Math.max(FITTING_DEFAULTS.least.value * sc.major, 4 * k.layer), k.layer),
    well = up(head + 0.5, k.layer),
    engage = r3(END_DEFAULTS.engage.value * st.major);
  const nutH = printed ? 0 : nutModel(stud).height,
    threadLen = r3(engage + range),
    wall = up(3 * k.line, 0.1) * 2;
  const across = r3(Math.max(Math.min(p.width, p.height), st.major + 2 * wall + (printed ? 0 : st.major * 0.8))),
    pad = r3(across + 2 * s.rim);
  const fits = { ...endScrew(b.thread, floor), floor },
    at = s.map(b.at);
  // printed: the pad's stem bent at its root by a side push of a tenth of the load, as on uneven ground; bought (a steel
  // stud): the stud's nut bearing on the body over its hex seat less the stud's hole, or the body on the beam's end
  // where that is smaller (#378)
  const side = F / 10,
    root = st.core,
    studHole = (Math.PI / 4) * (st.major + 0.6) ** 2,
    bearing = printed
      ? null
      : bearsOn(p, (Math.PI / 4) * across ** 2 - studHole, (Math.sqrt(3) / 2) * nutModel(stud).flats ** 2 - studHole),
    stress = r3(printed ? (32 * side * threadLen) / (Math.PI * root ** 3) : F / bearing.area),
    margin = r3(k.S / stress);
  const m = {
    kind: 'fitting',
    fitting: 'levelling-foot',
    name: `levelling-foot-${short(p)}-${printed ? `printed-${stud.toLowerCase()}` : stud.toLowerCase()}`,
    title: `printed levelling foot for ${short(p)}, ${printed ? `a printed ${stud} thread` : `a bought ${stud} stud`}`,
    profile: p.name,
    end: s.end,
    thread: b.thread,
    stud,
    printed,
    range,
    engage,
    floor,
    well,
    height: r3(floor + well + threadLen + (printed ? 0 : nutH)),
    // fitted, how far it reaches below the beam's end: the body and the pad screwed to the middle of its range (a bought
    // foot's own height is not known here, so null)
    reach: printed ? r3(floor + well + threadLen + range / 2 + PAD_FOOT) : null,
    across,
    pad,
    bore: at,
    nut: printed ? null : nutModel(stud).name,
    parts: printed ? ['body', 'pad'] : ['body'],
    screws: [
      {
        thread: b.thread,
        head: 'cap',
        grip: floor,
        at: [at[0], at[1], floor],
        axis: [0, 0, -1],
        into: 'bore',
        length: fits.length,
      },
    ],
    ops: [{ op: 'tap', at: s.tapAt, thread: b.thread, depth: fits.tap }],
    hardware: printed
      ? []
      : [
          { kind: 'nut', name: nutModel(stud).name, thread: stud, count: 1 },
          { kind: 'foot', name: `a levelling foot on an ${stud} stud`, thread: stud, count: 1 },
        ],
    load: { force: F, what: loadWhat('levelling-foot', F, { printed }) },
    stress,
    margin,
    strength: k.S,
    bearing,
    size: { height: r3(floor + well + threadLen + nutH), range, across },
    volume: 0,
    grams: 0,
    material: k.mat.name,
    printer: k.pr.name,
    findings: [],
    rests: [
      { name: `${k.mat.name}.strength`, value: k.S },
      ...['stud', 'range', 'engage', 'load'].map((x) => ({
        name: `END_DEFAULTS.${x}`,
        value: END_DEFAULTS[x].value,
        kind: END_DEFAULTS[x].kind,
      })),
    ],
  };
  weigh(m, levellingFoot(m, { printer: k.pr }), k.density);
  if (printed) {
    const pg = levellingFoot(m, { part: 'pad', printer: k.pr });
    m.padGrams = r3((jscad.measurements.measureVolume(pg) * k.density) / 1000);
    m.grams = r3(m.grams + m.padGrams);
  }
  ending(m, k, fits);
  closingFindings(m, {
    S: k.S,
    sizeText: `a body ${mm(across)} mm across and ${mm(floor + well + (printed ? threadLen : nutH + range))} mm high, ${printed ? `its ${stud} thread printed, the pad's stem ${mm(threadLen)} mm: ${mm(range)} mm of travel with ${mm(engage)} mm always engaged` : `an ${stud} nut sunk in its top for the bought foot's stud`}`,
    marginText: marginSaid(m),
    pose: `as they stand, threads upright${printed ? ', the pad on its foot' : ''}`,
  });
  return m;
}
/**
 * A levelling foot's solid: the body (part 'body', default) or the pad (part 'pad'), each as it prints; fitted, the
 * pad sits screwed in at the middle of its range. @param {object} m @param {{ part?: 'body' | 'pad', pose?: 'print' | 'fit', printer?: object }} [o] @returns {Solid}
 */
export function levellingFoot(m, o = {}) {
  if (m?.fitting !== 'levelling-foot')
    refuse('frames.kind', `levellingFoot: give a levelling foot's model (levellingFootModel), not ${shown(m)}`, {
      field: 'model',
      got: m,
    });
  const part = o.part ?? 'body',
    pr = o.printer,
    fx = pr ? { printer: pr } : {},
    [cx, cy] = m.bore,
    R = m.across / 2;
  if (!['body', 'pad'].includes(part) || (part === 'pad' && !m.printed))
    refuse('frames.input', `levellingFoot: part is body${m.printed ? ' or pad' : ''} (got ${shown(o.part)})`, {
      field: 'part',
      got: o.part,
    });
  const st = studOf(m.stud),
    body = m.floor + m.well + (m.printed ? m.engage + m.range : nutModel(m.stud).height + m.range);
  if (part === 'body') {
    const outer = translate([cx, cy, 0], cylinder({ radius: R, height: body, center: [0, 0, body / 2], segments: 48 }));
    const cuts = [
      counterbore(m.thread, {
        head: 'cap',
        depth: m.well + 0.01,
        diameter: st.core,
        length: m.floor + m.well + 2,
        into: '-z',
        at: [cx, cy, m.floor + m.well],
        ...fx,
      }),
    ];
    if (m.printed)
      cuts.push(
        translate(
          [cx, cy, m.floor + m.well],
          printedThread(m.stud, { length: body - m.floor - m.well, internal: true, ...fx }),
        ),
      );
    else
      cuts.push(
        nutPocket(m.stud, { at: [cx, cy, body], into: '-z', ...fx }),
        translate(
          [cx, cy, m.floor + m.well - 0.01],
          cylinder({ radius: st.major / 2 + 0.3, height: body, center: [0, 0, body / 2], segments: 32 }),
        ),
      );
    return Object.assign(combine([outer], cuts, o.ops), { model: m });
  }
  const foot = cylinder({ radius: m.pad / 2, height: PAD_FOOT, center: [0, 0, PAD_FOOT / 2], segments: 48 }),
    chamfer = hull(
      translate([0, 0, PAD_FOOT], cylinder({ radius: m.pad / 2, height: 0.01, segments: 48 })),
      translate(
        [0, 0, PAD_FOOT + ((m.pad - st.major) / 2) * 0.5],
        cylinder({ radius: st.major / 2, height: 0.01, segments: 48 }),
      ),
    );
  const stem = translate([0, 0, PAD_FOOT], printedThread(m.stud, { length: m.engage + m.range, ...fx }));
  const g = union(foot, chamfer, stem);
  return Object.assign(
    o.pose === 'fit'
      ? transform([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, cx, cy, body + m.range / 2 + PAD_FOOT, 1], g)
      : g,
    { model: m },
  );
}

// A castor's bolts' heads on the plastic: a plain washer under each where the bare seat cannot take a full tightening
// and the washer has room beside the beam (its edge a reach clear of the beam's half width); where it has none
// (cramped), the bare head, tightened to what its own seat takes. room(d): how far from the middle a hole must lie
// for a bearing d across beside the beam; near: the holes' least distance from the middle
function castorSeat(thread, k, bolt, half, near) {
  const seat = seatOf(thread, k),
    room = (d) => half + d / 2 + FITTING_DEFAULTS.reach.value,
    wants = !seat.within && seat.hasWasher ? washerModel(thread) : null,
    washer = !!wants && near >= room(Math.max(bolt.dk, wants.diameter)) - 1e-9;
  return {
    seat,
    room,
    wants,
    washer,
    cramped: !!wants && !washer,
    held: washer ? seatOf(thread, k, true) : seat,
    wm: washer ? wants : null,
    bearing: Math.max(bolt.dk, washer ? wants.diameter : 0),
  };
}

/**
 * A printed castor plate: a plate under a beam's end that a castor's top plate bolts to, screwed into the end's tapped
 * bore through a counterbore on its castor side. The castor's holes are given (its maker's drawing): they must lie
 * outside the beam's outline by a head, so the bolts' heads sit on the plate's top beside the beam and the nuts under
 * the castor's plate. Sized from the named load, half of it on each pair of bolts, bending the plate from the beam's
 * edge each way, each on its own lever over its own section, the worse taken. Its four bolts are chosen to length
 * (through the plate and the castor's top plate into a nut) and listed as its hardware, with a plain washer under each
 * head where the bare seat on the plastic cannot take a full tightening and the washer has room beside the beam, and the
 * torque the seat takes. It prints its
 * beam side down.
 * @param {string | object} profile @param {{ holes: number[], thread: string, top?: number, end?: 'a' | 'b', load?: number, printer?: object, material?: string | object, given?: object }} o
 *   holes: [x, y] the castor's hole spacing, from its maker's drawing; thread: its bolts'; top: its top plate's
 *   thickness in mm (END_DEFAULTS.top, an estimate, where not given)
 * @returns {FrameModel} its model: screws (into the bore, and the castor's four bolts), hardware (the bolts, their nuts
 *   and any washers), torque (the bolts' tightening, N·m), ops (the tap the beam's end needs)
 */
export function castorPlateModel(profile, o = {}) {
  const what = 'castorPlateModel',
    s = padModel(what, 'castor', profile, o, ['holes', 'thread', 'top', 'end', 'load', 'printer', 'material', 'given']),
    { p, k, b, F, sc } = s;
  if (!(Array.isArray(o.holes) && o.holes.length === 2 && o.holes.every((x) => isNum(x) && x > 0)))
    refuse(
      'frames.input',
      `${what}: holes is the castor's hole spacing [x, y] in mm, from its maker's drawing (got ${shown(o.holes)})`,
      { field: 'holes', got: o.holes },
    );
  if (typeof o.thread !== 'string')
    refuse('frames.input', `${what}: thread is the castor's bolts', as 'M6' (got ${shown(o.thread)})`, {
      field: 'thread',
      got: o.thread,
    });
  const bolt = screwOf(what, o.thread, 'cap', k.pr),
    [hx, hy] = o.holes.map((x) => x / 2),
    half = Math.max(p.width, p.height) / 2;
  const top = o.top ?? END_DEFAULTS.top.value;
  if (!(isNum(top) && top > 0 && top <= 20))
    refuse(
      'frames.input',
      `${what}: top is the castor's top plate's thickness, in mm, above 0 and up to 20, from its maker's drawing (got ${shown(o.top)})`,
      { field: 'top', got: o.top },
    );
  const { seat, room, wants, washer, cramped, held, wm, bearing } = castorSeat(
    o.thread,
    k,
    bolt,
    half,
    Math.min(hx, hy),
  );
  const need = room(bearing);
  if (Math.min(hx, hy) < need - 1e-9)
    refuse(
      'frames.fit',
      `${what}: the castor's holes ${mm(o.holes[0])} x ${mm(o.holes[1])} mm apart lie ${mm(Math.min(hx, hy))} mm from the middle, under the beam's outline and ${an(o.thread)} head (${mm(need)} mm): its bolts' heads would sit under the beam. A castor with wider holes, or a plate between`,
      { field: 'sizes' },
    );
  const endBy = Math.max(FITTING_DEFAULTS.end.value * bolt.hd, bearing / 2 + FITTING_DEFAULTS.reach.value),
    X = r3(hx + endBy),
    Y = r3(hy + endBy);
  // bending at the beam's edge each way, half the load on each pair of bolts: across x, the pair at ±hx on a lever of
  // hx less the beam's half width over the plate's whole depth (2Y); across y, the same with hy over its width (2X).
  // A rectangular castor's long lever governs, over its own section (#377)
  const ways = [
      { lever: hx - half, width: 2 * Y },
      { lever: hy - half, width: 2 * X },
    ].map((w) => ({ ...w, M: (F / 2) * w.lever })),
    worst = ways.reduce((a, w) => (w.M / w.width > a.M / a.width ? w : a)),
    { M, width } = worst,
    head = fixingModel(b.thread).figures.head_height?.value ?? sc.major;
  const sink = up(head + 0.5, k.layer),
    floor = Math.max(
      up(FITTING_DEFAULTS.least.value * sc.major, k.layer),
      up(Math.sqrt((6 * M * FITTING_DEFAULTS.margin.value) / (width * k.S)), k.layer),
    );
  const t = r3(floor + sink),
    stress = r3((6 * M) / (width * t * t)),
    margin = r3(bendMargin(M, width, t, k.S)),
    fits = { ...endScrew(b.thread, floor), floor },
    at = s.map(b.at);
  // the bolts: through the plate (and a washer) and the castor's top plate into a nut under it
  let len;
  try {
    len = lengthFor([t, top], o.thread, { into: 'nut', head: 'cap', washer });
  } catch (e) {
    rethrowUnloaded(e);
    passOn(
      e,
      `${what}: no ${o.thread} cap bolt sold reaches through ${mm(t)} mm of plate and the castor's ${mm(top)} mm top plate into a nut: ${reason(e)}`,
    );
  }
  const corners = [
    [hx, hy],
    [-hx, hy],
    [-hx, -hy],
    [hx, -hy],
  ];
  const m = {
    kind: 'fitting',
    fitting: 'castor-plate',
    name: `castor-plate-${short(p)}-${mm(o.holes[0])}x${mm(o.holes[1])}-${o.thread.toLowerCase()}`,
    title: `printed castor plate for ${short(p)}, castor holes ${mm(o.holes[0])} x ${mm(o.holes[1])} mm, ${o.thread}`,
    profile: p.name,
    end: s.end,
    thread: b.thread,
    bolt: o.thread,
    holes: o.holes,
    top,
    thickness: t,
    floor,
    sink,
    outline: roundRect(
      [
        [-X, -Y],
        [X, Y],
      ],
      2,
    ),
    bore: at,
    // (the screw into the end: its head on the counterbore's floor, its shank down through the floor into the beam)
    screws: [
      {
        thread: b.thread,
        head: 'cap',
        grip: floor,
        at: [at[0], at[1], floor],
        axis: [0, 0, -1],
        into: 'bore',
        length: fits.length,
      },
      ...corners.map(([x, y]) => ({
        thread: o.thread,
        head: 'cap',
        grip: t,
        at: [x, y, 0],
        axis: [0, 0, 1],
        into: 'castor',
        length: len.length,
        ...(washer ? { washer: true } : {}),
      })),
    ],
    hardware: [
      {
        kind: 'screw',
        name: len.name,
        thread: o.thread,
        length: len.length,
        head: 'cap',
        count: 4,
        why: "the castor's bolts, through the plate and the castor's top plate",
      },
      ...(washer
        ? [
            {
              kind: 'washer',
              name: wm.name,
              thread: o.thread,
              count: 4,
              why: "under the castor's bolts' heads, on the plastic",
            },
          ]
        : []),
      {
        kind: 'nut',
        name: nutModel(o.thread).name,
        thread: o.thread,
        count: 4,
        why: "on the castor's bolts, under the castor's top plate",
      },
    ],
    torque: held.torque,
    ops: [{ op: 'tap', at: s.tapAt, thread: b.thread, depth: fits.tap }],
    load: { force: F, what: loadWhat('castor-plate', F, { lever: worst.lever }), lever: r3(worst.lever) },
    stress,
    margin,
    strength: k.S,
    size: { thickness: t, x: 2 * X, y: 2 * Y },
    volume: 0,
    grams: 0,
    material: k.mat.name,
    printer: k.pr.name,
    findings: [],
    rests: [
      { name: `${k.mat.name}.strength`, value: k.S },
      { name: 'END_DEFAULTS.load', value: END_DEFAULTS.load.value, kind: END_DEFAULTS.load.kind },
      ...(o.top == null ? [{ name: 'END_DEFAULTS.top', value: top, kind: END_DEFAULTS.top.kind }] : []),
    ],
  };
  weigh(m, castorPlate(m, { printer: k.pr }), k.density);
  // (its screw into the end goes in from the castor's side, before the castor)
  ending(m, k, fits);
  // the castor's bolts: their heads on the plate's beam side, what the plastic under each takes and the torque for it.
  // Tightened so, each clamps the castor with twice its share of the load, a quarter of it, or more
  m.bolts = {
    clamp: held.clamp,
    said: `four ${len.name} bolts hold the castor, their heads on the plate's beam side${washer ? `, each on ${an(wm.name)}` : ''}, through ${mm(t)} mm of plate and the castor's ${mm(top)} mm top plate${o.top == null ? ' (END_DEFAULTS.top, an estimate: give top from its drawing)' : ''} into ${an(nutModel(o.thread).name)} under it. ${washer ? `A bare head's seat on ${k.mat.name.toUpperCase()} takes ${mm(seat.takes)} N, short of the bolt tightened fully (${mm(seat.full)} N), so each has a washer, ${mm(wm.diameter)} mm across: ` : ''}${cramped ? `A bare head's seat on ${k.mat.name.toUpperCase()} takes ${mm(seat.takes)} N, short of the bolt tightened fully (${mm(seat.full)} N), and ${an(wants.name)}, ${mm(wants.diameter)} mm across, has no room beside the beam (the holes lie ${mm(Math.min(hx, hy))} mm from the middle, ${mm(room(Math.max(bolt.dk, wants.diameter)))} mm wanted), so each head bears on the plate bare: ` : ''}tighten each to ${mm(held.torque)} N·m at most: ${washer ? 'the washer' : 'its head'} bears on ${mm(held.area)} mm² of ${k.mat.name.toUpperCase()}, ${seatSays(held).replace(/\. The plastic's.*$/, '')}`,
    values: {
      torque: held.torque,
      clamp: held.clamp,
      takes: held.takes,
      full: held.full,
      washer,
      length: len.length,
      count: 4,
    },
  };
  m.findings.push(boltsFinding(m, F));
  closingFindings(m, {
    S: k.S,
    sizeText: `${mm(2 * X)} x ${mm(2 * Y)} mm, ${mm(t)} mm thick, a counterbore ${mm(sink)} mm deep on its castor side for the screw into the end, four ${o.thread} holes for the castor`,
    marginText: marginSaid(m),
    pose: 'its beam side down, the counterbore opening up',
  });
  return m;
}
/**
 * A castor plate's solid (part 'plate', default): beam side down to print; fitted, on the end with its castor side out.
 * Or the top plate of the castor it carries (part 'castor'), bought and never printed, as a stand-in for its bolts to
 * be followed through: as thick as the model's top and against the plate, its four holes the bolts' clearance holes, as
 * wide as the printed plate since its own outline is not known, with no wheel under it.
 * @param {object} m @param {{ part?: 'plate' | 'castor', pose?: 'print' | 'fit', printer?: object }} [o] @returns {Solid}
 */
export function castorPlate(m, o = {}) {
  if (m?.fitting !== 'castor-plate')
    refuse('frames.kind', `castorPlate: give a castor plate's model (castorPlateModel), not ${shown(m)}`, {
      field: 'model',
      got: m,
    });
  const part = o.part ?? 'plate';
  if (!['plate', 'castor'].includes(part))
    refuse('frames.input', `castorPlate: part is plate or castor (got ${shown(o.part)})`, {
      field: 'part',
      got: o.part,
    });
  const pr = o.printer ? { printer: o.printer } : {},
    t = m.thickness,
    [hx, hy] = m.holes.map((x) => x / 2),
    corners = [
      [hx, hy],
      [-hx, hy],
      [-hx, -hy],
      [hx, -hy],
    ];
  if (part === 'castor') {
    // (drilled by its maker, not printed: each hole at the thread's clearance figure as it stands, its flats on that
    // circle. Drawn flat and raised, so its two faces lie exactly where the plate and the nuts meet them: a solid cut by
    // JSCAD's booleans has them a ten-thousandth of a millimetre off)
    const n = 48,
      radius = holeModel(m.bolt, { kind: 'clearance', printed: false }).diameter / 2 / Math.cos(Math.PI / n),
      drilled = corners.map((center) => circle({ radius, center, segments: n })),
      flat = subtract(polygon({ points: ccw(m.outline) }), ...drilled);
    return Object.assign(translate([0, 0, t], extrudeLinear({ height: m.top }, flat)), { model: m });
  }
  const cuts = [
    counterbore(m.thread, {
      head: 'cap',
      depth: m.sink + 0.01,
      length: t + 2,
      into: '-z',
      at: [m.bore[0], m.bore[1], t],
      ...pr,
    }),
    ...corners.map(([x, y]) => hole(m.bolt, { kind: 'clearance', into: '-z', depth: t + 2, at: [x, y, t + 1], ...pr })),
  ];
  return Object.assign(combine([prism(m.outline, t)], cuts, o.ops), { model: m });
}

/**
 * A printed stacking foot: a plate on a beam's end, screwed into its tapped bore, with a socket under it that fits
 * over the end of a beam of the same profile below, so one frame stands on another. Its socket's corners are rounded
 * as the beam's, with the fit. It prints its beam side down, the socket up.
 * @param {string | object} profile @param {{ end?: 'a' | 'b', depth?: number, load?: number, printer?: object, material?: string | object, given?: object }} [o]
 * @returns {FrameModel} its model
 */
export function stackingFootModel(profile, o = {}) {
  const what = 'stackingFootModel',
    s = padModel(what, 'stacking', profile, o, ['end', 'depth', 'load', 'printer', 'material', 'given']),
    { p, k, b, F, sc } = s;
  const depth = o.depth ?? END_DEFAULTS.socket.value;
  if (!(isNum(depth) && depth > 0))
    refuse('frames.input', `${what}: depth is the socket's, in mm, above 0 (got ${shown(o.depth)})`, {
      field: 'depth',
      got: o.depth,
    });
  const head = fixingModel(b.thread).figures.head_height?.value ?? sc.major,
    wall = up(3 * k.line, 0.1),
    floor = up(Math.max(FITTING_DEFAULTS.least.value * sc.major, 4 * k.layer), k.layer),
    sink = up(head + 0.5, k.layer);
  const t = r3(floor + sink + depth),
    fits = { ...endScrew(b.thread, floor), floor },
    at = s.map(b.at);
  // the beam above bears on the floor over the smaller of the floor (less its counterbore) and the beam's own section,
  // and the floor on the beam below the same way (#378)
  const area = 2 * (p.width + p.height + 4 * k.fit) * wall,
    bearing = bearsOn(p, (p.width + 2 * wall) * (p.height + 2 * wall) - Math.PI * (sc.dk / 2 + 0.5) ** 2),
    stress = r3(F / bearing.area),
    margin = r3(k.S / stress);
  const m = {
    kind: 'fitting',
    fitting: 'stacking-foot',
    name: `stacking-foot-${short(p)}`,
    title: `printed stacking foot for ${short(p)}`,
    profile: p.name,
    end: s.end,
    thread: b.thread,
    thickness: t,
    floor,
    sink,
    depth,
    wall,
    outline: s.rect(k.fit + wall, (p.cornerRadius ?? 0) + k.fit + wall),
    socket: s.rect(k.fit, (p.cornerRadius ?? 0) + k.fit),
    bore: at,
    wallArea: r3(area),
    screws: [
      {
        thread: b.thread,
        head: 'cap',
        grip: floor,
        at: [at[0], at[1], floor],
        axis: [0, 0, -1],
        into: 'bore',
        length: fits.length,
      },
    ],
    ops: [{ op: 'tap', at: s.tapAt, thread: b.thread, depth: fits.tap }],
    load: { force: F, what: loadWhat('stacking-foot', F) },
    stress,
    margin,
    strength: k.S,
    bearing,
    size: { thickness: t, depth, wall },
    volume: 0,
    grams: 0,
    material: k.mat.name,
    printer: k.pr.name,
    findings: [],
    rests: [
      { name: `${k.mat.name}.strength`, value: k.S },
      ...['socket', 'load'].map((x) => ({
        name: `END_DEFAULTS.${x}`,
        value: END_DEFAULTS[x].value,
        kind: END_DEFAULTS[x].kind,
      })),
    ],
  };
  weigh(m, stackingFoot(m, { printer: k.pr }), k.density);
  ending(m, k, fits);
  closingFindings(m, {
    S: k.S,
    sizeText: `${mm(t)} mm thick: a ${mm(floor)} mm floor, a ${mm(sink)} mm counterbore for the head, a socket ${mm(depth)} mm deep the beam's outline and the fit, its wall ${mm(wall)} mm`,
    marginText: marginSaid(m),
    pose: 'its beam side down, the socket up',
  });
  return m;
}
/** A stacking foot's solid: beam side down to print, as it is fitted. @param {object} m @param {{ printer?: object }} [o] @returns {Solid} */
export function stackingFoot(m, o = {}) {
  if (m?.fitting !== 'stacking-foot')
    refuse('frames.kind', `stackingFoot: give a stacking foot's model (stackingFootModel), not ${shown(m)}`, {
      field: 'model',
      got: m,
    });
  const pr = o.printer ? { printer: o.printer } : {},
    t = m.thickness;
  const cuts = [
    translate([0, 0, t - m.depth], prism(m.socket, m.depth + 1)),
    counterbore(m.thread, {
      head: 'cap',
      depth: m.sink + 0.01,
      length: m.floor + m.sink + 2,
      into: '-z',
      at: [m.bore[0], m.bore[1], m.floor + m.sink],
      ...pr,
    }),
  ];
  return Object.assign(combine([prism(m.outline, t)], cuts, o.ops), { model: m });
}
