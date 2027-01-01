// @rulecad/frames/check: a frame's own checks (@rulecad/fea/frame) from plain data. Its beams and joins become beam
// elements joined at nodes, and the frame is solved under its weight and what it carries. It reads no file and imports
// nothing of Node's own, so it runs in a browser; the cad command reads an assembly into this input (its
// lib/framecheck.mjs) and says what it finds.
//
// The model. Each beam is cut into elements at every place something meets it: its ends, each join that lands on it,
// each item mounted on it, each load and named point, each support. A join puts a's end on a node at b's axis through
// a rigid link (a's end stands half b's width off b's axis), with the join's spring (its bending and twist, as
// joinStiffness gives it, an estimate until the joint rig measures it) at a's element end. Supports are the ones said
// where given, else the feet (the beam ends a foot, a levelling foot, a castor plate or a stacking foot stands under),
// else the lowest beam ends: each held from moving and free to turn (pinned), as a foot on a floor is.
//
// The loads. Gravity on every beam (its mass per metre, else its section and alloy), on every item mounted on a beam
// (its mass at its centre, as a force and a moment at the node where it is mounted), and the loads that are masses. A
// mass carried by a moving joint (a carriage on a guide, a door on its hinge) is solved at each pose the input gives:
// the cad command gives the joint at each end of its travel, every named pose, and as drawn; the worst is named.
// A load on a joint may act either way: each figure is given with every such load the way that makes that figure worst
// (check-senses.mjs says how), whichever way the joint's axis is written.
//
// Every figure is worked out twice: with the joins' springs, and with the joins rigid. The springs are the honest
// estimate; rigid joins bound it from the stiff side. Each finding gives both and says which joins it rests on.
// Units: mm, N, N·mm, MPa, kg.
import { frame as solveFrame, subdivide } from '@rulecad/fea/frame';
import { refuse } from '@rulecad/fea';
import { shown, rethrowUnloaded } from '@rulecad/fixings/internal';
import { joinStiffness } from './join.mjs';
import { PANEL_DEFAULTS } from './panel.mjs';
import { baysOf as findBays } from './check-bays.mjs';
import { tipOf, tipCheck, tipsWay } from './check-tip.mjs';
import { n3, andList, solveText } from './check-text.mjs';
import { dot, sub, add, scale, cross } from './check-vectors.mjs';
import {
  oneAtATime,
  mixCount,
  everyMix,
  inMix,
  worstSagAlong,
  worstStress,
  worstLength,
  worstMix,
  worstOf,
  jointsIn,
  mixSaid,
} from './check-senses.mjs';

export { baysOf } from './check-bays.mjs';
export { worstOf } from './check-senses.mjs';
export { tipOf, tipCheck, tipsWay } from './check-tip.mjs';
export * from './check-text.mjs';

const G = 9.80665;
const rowsAt = (W, p) =>
  [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
const r3 = (x) => +Number(x).toFixed(3),
  r4 = (p) => p.map(r3);
const fig = (x) => String(+Number(x).toPrecision(3));
// a sag in mm to three places, or where that gives fewer than three figures (under 0.1 mm), to three figures: a stiff
// frame's micrometres are still figures
const small = (x) => x && Math.abs(x) < 0.1;
const sagN = (x) => (small(x) ? fig(x) : n3(x)),
  sagR = (x) => (small(x) ? +Number(x).toPrecision(3) : r3(x));

/** The working figures of the frame checks, each with what it rests on. */
export const FRAME_CHECK = {
  sag: {
    value: 360,
    unit: 'span per mm',
    rule:
      'Where nothing else sets a limit, a beam may sag by its span over this much: a floor ' +
      "member's limit under the load it carries, a starting figure for a frame that holds things " +
      `still. A guide's own tolerance, the assembly's frame.limit or its task's accuracy set a tighter one`,
    kind: 'default',
    source:
      'International Building Code, Table 1604.3, floor members under live load, l/360 (as ' +
      "reproduced in 780 CMR 1604.3, Massachusetts State Building Code); a building's " +
      "serviceability figure taken as a frame's starting point",
    checked: '2026-11-17',
  },
  margin: {
    value: 2,
    unit: '×',
    rule: 'A beam, a join or a beam in compression is checked against about twice its load: under this margin it warns, under 1 it fails',
    kind: 'default',
    source: "The kit's standard of sizing from the load with about twice the margin (issue 240)",
    checked: '2026-11-17',
  },
  link: {
    value: 1000,
    unit: '×',
    rule: "A join's link from b's axis to a's end is a beam this many times stiffer than the stiffest beam it joins: rigid beside them, and not so stiff that the solve loses its digits",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: doubles keep about 16 digits, and a ratio of 1000 costs 3 of them',
    checked: '2026-11-17',
  },
  euler: {
    value: 1,
    unit: '',
    rule:
      "A beam in compression is checked against Euler's load for its length with both ends " +
      'pinned (effective length factor 1). That rests on its ends being held from moving ' +
      'sideways, as in a braced bay or on fixed feet, where a join holding an end more than a ' +
      'pin does only raises the load. A post of a frame free to sway (an open frame on pinned ' +
      'feet) buckles sooner, at an effective length factor of 2 or more: that is left to the ' +
      "whole frame's own buckling factor, frame.buckling's second finding, solved with the joins' springs",
    kind: 'default',
    source:
      "Euler's column, P = π² E I / (K L)², K = 1 for both ends pinned (Roark's Formulas for Stress and Strain, 7th ed., table 15.1, case 1a)",
    checked: '2026-11-17',
  },
  push: {
    value: 20,
    unit: 'N',
    rule:
      'Where the assembly gives no frame.rack.load, the side push a frame is racked by at its ' +
      'top: a hand steadying it, or a bump while working at it. The stiffness it reports does ' +
      'not depend on this figure; only the sway against the limit does',
    kind: 'estimate',
    source: 'A working figure of @rulecad/cad, with no measurement behind it',
    checked: '2026-11-17',
  },
  sway: {
    value: 400,
    unit: 'height per mm',
    rule:
      'Where nothing else sets a limit, a frame may sway at its top by its height over this much ' +
      'under the side push: the lenient end of the drift limits in common use for buildings ' +
      "under wind, taken as a frame's starting point. The task's accuracy or frame.rack.limit " +
      'set a tighter one',
    kind: 'default',
    source:
      'ASCE/SEI 7-22, Commentary to Appendix C, section CC.2.2: drift limits in common usage are on the order of 1/600 to 1/400 of the building or storey height',
    checked: '2026-11-17',
  },
  order: {
    value: ['gusset', 'brace', 'panel'],
    unit: '',
    rule:
      'The changes that stiffen a bay against racking, cheapest first: gussets at its corners ' +
      "(four printed or bought plates), one diagonal brace (a length of the bay's own profile " +
      'and two fittings), a panel (a sheet and its clips). The first in this order that brings ' +
      'the sway under the limit is advised, in one bay before every bay that way',
    kind: 'default',
    source: 'A working order of @rulecad/cad, by the parts each needs; cad list prices them',
    checked: '2026-11-17',
  },
  reach: {
    value: 50,
    unit: 'mm',
    rule:
      "A foot placed by a point, not at a beam's end, stands under the beam end nearest it where " +
      "that end's axis is within this distance of the point: a foot's own height and a profile's " +
      'half width, with room to spare. Farther off, it is matched to no end, and said to be',
    kind: 'default',
    source:
      "A working figure of @rulecad/cad: the kit's feet stand at most about 40 mm below the end they are screwed into",
    checked: '2026-12-06',
  },
  clip: {
    value: 200,
    unit: 'N/mm',
    rule:
      "How stiffly one panel clip holds the sheet's edge from sliding along the beam: the clip " +
      'grips the sheet by friction and its edge sits half a millimetre off the step, so this is ' +
      "a guess at the friction's stiffness, the weak link of a panel as a shear web",
    kind: 'estimate',
    source: 'A working guess of @rulecad/cad, with no measurement behind it: a panel on the joint rig would measure it',
    checked: '2026-11-17',
  },
  band: {
    value: 0.2,
    unit: '',
    rule: "A mode within this share of a frequency the machine dwells at (a stepper's full-step rate at its working speed) is near enough to ring",
    kind: 'estimate',
    source:
      'A working figure of @rulecad/cad: a lightly damped mode amplifies a forcing within about ±20% of it several times over',
    checked: '2026-11-17',
  },
  together: {
    value: 32,
    unit: 'poses',
    rule:
      "Where two or more moving joints are mounted on the frame's beams, they are also swept " +
      'together: every joint at each end and each step of frame.sweep, all combined, where that ' +
      'makes no more than this many poses; else each at its ends and middle combined, where that ' +
      'makes no more than this many; else every joint at the same share of its travel at once, ' +
      "and at its ends in every combination that fits under this many. So a gantry's carriage at " +
      'the middle of a beam that is itself at the middle of its travel is found',
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: each pose is a solve of the whole frame, so the combinations are held to a number a check takes seconds over',
    checked: '2026-11-25',
  },
  sweep: {
    value: 4,
    unit: 'steps',
    rule:
      'A moving joint mounted on a beam is solved at each end of its travel and at this many ' +
      'equal steps of it between (its quarters), so a worst place between the ends is found: a ' +
      'carriage between two supports at its middle, an arm on a hinge where it lies level',
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: quarters hold a middle and the quarter points, each step one more solve of every check',
    checked: '2026-11-24',
  },
  ramp: {
    value: 500,
    unit: 'mm/s²',
    rule: "Where the task gives no accel, the acceleration a move ramps at: a move at the task's speed ramps for speed over this many seconds, and shakes the frame at about one over that time",
    kind: 'default',
    source: "The same default as cad machine's task.accel (lib/machine.mjs)",
    checked: '2026-11-17',
  },
};

/** The sheets a panel is cut from as a shear web: each one's modulus and Poisson's ratio, with what each rests on. */
export const SHEET_STIFFNESS = {
  acrylic: {
    E: 3300,
    nu: 0.37,
    kind: 'spec',
    source:
      "Evonik PLEXIGLAS GS technical information (2025): modulus of elasticity 3300 MPa (ISO 527-2, short-term), Poisson's ratio 0.37 (ISO 527-1)",
  },
  polycarbonate: {
    E: 2400,
    nu: 0.38,
    kind: 'community',
    source: "Typical figures for solid polycarbonate sheet, not checked against one maker's data sheet",
  },
  aluminium: {
    E: 70000,
    nu: 0.33,
    kind: 'community',
    source: 'Typical figures for wrought aluminium alloys, not checked against a 5754 data sheet',
  },
};

// A web's bar is of a made-up material this stiff, its area chosen to give the stiffness wanted along it
const WEB_E = 1000;
const unitv = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};

// The bays of a frame (check-bays.mjs, the finder cad order and the build page share), each corner snapped to the node
// nearest where its two beams' axes cross, on either of them or on the beam both join there (a join puts a station on
// the beam it lands on there). A bay with a corner that has no node within a profile's width is left out.
const reachOf = (b) => Math.max(b.width, b.height);
function meshBays(beams, joins, nodes, nodeAt) {
  const lines = [...beams.values()].map((b) => ({
    id: b.id,
    A: b.A,
    u: b.u,
    L: b.L,
    reach: reachOf(b),
  }));
  const out = [];
  for (const bay of findBays(
    lines,
    joins.map((x) => ({ a: x.A.id, b: x.B.id, za: x.za, zb: x.zb })),
  )) {
    const B = bay.beams.map((id) => beams.get(id)),
      reach = Math.max(...B.map(reachOf));
    const corners = B.map((p, i) => {
      const q = B[(i + 1) % 4],
        X = bay.corners[i].at;
      let best = null,
        gap = Infinity;
      for (const r of [p, q, ...bay.corners[i].through.map((id) => beams.get(id))])
        for (const z of r.stations) {
          const nm = nodeAt(r, z),
            g = Math.hypot(...sub(nodes[nm], X));
          if (g < gap) {
            gap = g;
            best = nm;
          }
        }
      return gap <= reach ? best : null;
    });
    if (corners.some((x) => !x) || new Set(corners).size < 4) continue;
    const P = corners.map((x) => nodes[x]);
    out.push({
      beams: bay.beams,
      n: bay.n,
      corners,
      size: [Math.hypot(...sub(P[1], P[0])), Math.hypot(...sub(P[2], P[1]))],
      name: bay.name,
    });
  }
  return out;
}

/**
 * A panel on a bay as a shear web: one diagonal bar across the bay, free to bend at both ends, as stiff along it as the sheet
 * in shear in series with its clips' grip. Racked along a side of the bay (width a, height h, diagonal d), a bar of
 * stiffness k along it gives k (a/d)²; the sheet in shear gives G t a / h, so the sheet's bar is G t d² / (a h). The
 * clips: shear flow q = F/a round all four edges, each of n clips (k_c each, at a pitch 2(a + h)/n) carrying q times
 * its pitch; their strain energy equal to F δ / 2 gives d² n k_c / (4 (a + h)²) for the clips' bar. The two in series.
 * Its ends: a ball at one corner and pinned at the other. Both free to bend, so it carries only its pull or push; the
 * pinned end holds its spin, so a solve that splits it into pieces (modes, buckling) finds no free twist at the inner
 * nodes. It carries no twist into the frame either, as the ball end lets it turn freely about its own length.
 * @param {{ corners: string[], size: number[] }} bay @param {string} sheet @param {number} t mm @param {number} clips how many hold it (0: worked out from the pitch) @param {string} id
 */
function webOf(bay, sheet, t, clips, id) {
  const m = SHEET_STIFFNESS[sheet] ?? SHEET_STIFFNESS.acrylic,
    [a, h] = bay.size,
    d = Math.hypot(a, h),
    Gs = m.E / (2 * (1 + m.nu));
  const n =
    clips > 0
      ? clips
      : 2 *
        (Math.max(2, Math.ceil(a / PANEL_DEFAULTS.pitch.value) + 1) +
          Math.max(2, Math.ceil(h / PANEL_DEFAULTS.pitch.value) + 1));
  const sheetBar = (Gs * t * d * d) / (a * h),
    clipBar = (d * d * n * FRAME_CHECK.clip.value) / (4 * (a + h) ** 2),
    k = 1 / (1 / sheetBar + 1 / clipBar),
    A = (k * d) / WEB_E;
  return {
    id,
    sheet,
    thickness: t,
    clips: n,
    sheetBar,
    clipBar,
    k,
    rests: [
      { name: `${sheet} sheet`, E: m.E, nu: m.nu, kind: m.kind, source: m.source },
      { name: 'frame.clip', value: FRAME_CHECK.clip.value, kind: FRAME_CHECK.clip.kind },
    ],
    element: {
      id: `panel ${id}`,
      a: bay.corners[0],
      b: bay.corners[2],
      section: { A, Iy: A * (d / 10) ** 2, Iz: A * (d / 10) ** 2, J: A * (d / 10) ** 2 },
      material: { E: WEB_E, G: WEB_E / 2.6, density: 0 },
      ends: { a: 'ball', b: 'pinned' },
    },
  };
}

// How a frame moves where nothing holds it, in words, from each way @rulecad/fea finds it moves (frame().mechanisms,
// each node's six, its largest movement 1): its top moving across "down" with its feet still is the frame tipping over
// that way (named by the world axis nearest), a movement mostly along "down" a beam dropping, and a way that only
// turns a beam spinning on its own axis (or turning about the axis nearest, where that is not its own). Each said once,
// with the freedoms that showed it.
const beamOfNode = (n) => String(n).split(/[.@#/]/)[0];
function howFree(fm, ways) {
  const out = new Map();
  for (const w of ways ?? []) {
    const sh = w.shape ?? {};
    let lead = null,
      most = 0,
      spin = null,
      turn = 0;
    for (const [n, v] of Object.entries(sh)) {
      const t = Math.hypot(v[0], v[1], v[2]),
        r = Math.hypot(v[3], v[4], v[5]);
      if (t > most) {
        most = t;
        lead = n;
      }
      if (r > turn) {
        turn = r;
        spin = n;
      }
    }
    const nearest = (v) => 'xyz'[[0, 1, 2].reduce((p, q) => (Math.abs(v[q]) > Math.abs(v[p]) ? q : p), 0)];
    let says;
    if (lead && most > 1e-6) {
      const d = sh[lead].slice(0, 3),
        v = dot(d, fm.down),
        h = sub(d, scale(fm.down, v));
      says =
        Math.hypot(...h) >= Math.abs(v)
          ? `the frame tips over along ${nearest(h)}`
          : `${beamOfNode(lead)} drops at ${lead}`;
    } else if (spin) {
      const r = sh[spin].slice(3),
        b = fm.beams.get(beamOfNode(spin));
      says =
        b && Math.abs(Math.abs(dot(unitv(r), b.u)) - 1) < 1e-3
          ? `${b.id} spins on its own axis`
          : `it turns about ${nearest(r)} at ${spin}`;
    } else says = `it moves at ${w.node} (${w.freedom})`;
    out.set(says, [...(out.get(says) ?? []), { node: w.node, freedom: w.freedom }]);
  }
  return [...out].map(([says, at]) => ({ says, at }));
}
// the ways in one clause each, and where each is free: "the frame tips over along y (free at z2.b: rx)"
const howSaid = (hs) =>
  hs
    .map(
      (h) =>
        `${h.says} (free at ${[...h.at.reduce((m, l) => m.set(l.node, [...(m.get(l.node) ?? []), l.freedom]), new Map())].map(([n, fr]) => `${n}: ${fr.join(', ')}`).join('; ')})`,
    )
    .join(', and ');
// the mechanisms of a solved frame that match freedoms named (a refusal's or buckling's), by node and freedom
const waysAt = (solved, ls) =>
  (solved?.mechanisms ?? []).filter((m) => ls.some((l) => l.node === m.node && l.freedom === m.freedom));

/**
 * The springs at an element's ends from the joins there, { a, b }: where two joins hold one end (a printed brace
 * bracket beside the blind join asked for), their springs stand side by side, so their stiffnesses add, each way. Each
 * axis takes the join's own figure about it where the join gives one (k.end: a 20 x 80's join is stiffer about the
 * axis its long side lies across), else its bending.
 * @param {{ end: 'a' | 'b', k: { twist: number, bending: number, end?: { rx: number, ry: number, rz: number } } }[]} list @returns {Record<string, { rx: number, ry: number, rz: number }>}
 */
export function endSprings(list) {
  const out = {};
  for (const { end, k } of list) {
    const e = (out[end] ??= { rx: 0, ry: 0, rz: 0 });
    e.rx += k.end?.rx ?? k.twist;
    e.ry += k.end?.ry ?? k.bending;
    e.rz += k.end?.rz ?? k.bending;
  }
  return out;
}

// what a join's spring rests on, in a few words
const restsWord = (k) =>
  k.measured?.bending && k.measured?.twist
    ? 'measured'
    : k.fitting
      ? 'a printed fitting by finite elements'
      : k.bought?.own
        ? `${k.bought.set}'s own figures, ${k.kind}`
        : 'an estimate';

// ---- The frame model, from plain data ----
// structuralModel reads its input in steps, each a function of plain data: the beams, the loads and what else puts a
// station on a beam (items, loads, joints' pushes, named points, guides' travels), the supports and feet, the joins, and
// the mesh solved: nodes, elements, springs, bays, webs and the supports guessed. A step that places something on a
// beam adds a station there (snapStation), so the steps run in this order and no other: each element ends at every
// station.

// a refusal of the input, as every refusal of @rulecad/frames is made (README, Refusal codes): its words, the code
// frames.input and the field refused
const refused = (field, text) => refuse('frames.input', text, { field });
const isPoint = (p) =>
  Array.isArray(p) && p.length === 3 && p.every((c) => typeof c === 'number' && Number.isFinite(c));
const isObject = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const listOf = (x, field) => {
  if (x == null) return [];
  if (!Array.isArray(x)) refused(field, `frame: ${field} is a list (got ${shown(x)})`);
  return x;
};
// a way square to u, for a beam that names no top: the world's z laid across it, else its x
const squareTo = (u) => {
  const ref = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0],
    t = sub(ref, scale(u, dot(ref, u)));
  return unitv(t);
};

// a place along a beam, in the world
const beamPoint = (b, z) => add(b.A, scale(b.u, z));
// a station on a beam: one already there within 0.05 mm, else z, added
function snapStation(b, z) {
  for (const q of b.stations) if (Math.abs(q - z) < 0.05) return q;
  b.stations.add(z);
  return z;
}
const clampTo = (b, z) => Math.max(0, Math.min(b.L, z));

/**
 * A mount's station on its beam at a set of joint values: where it is fixed (z), or where a moving joint puts it, a
 * slide along the beam moving it (a beam a riding beam also rests on, parallel to its joint's beam: the same station
 * there, turned by sign and moved by shift). Always on the beam, from 0 to its length.
 * @param {{ beam: { L: number }, z?: number, joint?: { id: string, slides?: boolean, a: number[] }, sign?: number, shift?: number }} mt
 *   joint: @rulecad/model-link's, its anchor `a` a 4 × 4 matrix by rows (a[11] the place along the beam, a[10] the
 *   slide's way along it), and slides: true where it moves the mount along (a prismatic joint; the caller reads that
 *   from the joint's type, so this module needs no table of joint types)
 * @param {Record<string, number[]>} values each joint's value
 */
export function mountStation(mt, values) {
  const j = mt.joint;
  if (!j) return clampTo(mt.beam, mt.z ?? 0);
  const z = j.a[11],
    v = j.slides ? (values[j.id]?.[0] ?? 0) : 0;
  return clampTo(mt.beam, (mt.shift ?? 0) + (mt.sign ?? 1) * (z + v * j.a[10]));
}

// one beam of the frame from its plain description: its place, axis, section and material, and the stations its
// elements will end at (its two ends so far). Every other field it has is kept as given
function beamOf(given, i) {
  if (!isObject(given))
    refused('beams', `frame: beam ${i + 1} is { id, from, to, E, G, section, width, height } (got ${shown(given)})`);
  const id = given.id;
  if (typeof id !== 'string' || !id)
    refused('beams', `frame: beam ${i + 1} has no id, a name as "x1" (got ${shown(id)})`);
  let { A, u, L } = given;
  if (given.from != null || given.to != null) {
    if (!isPoint(given.from) || !isPoint(given.to) || !(Math.hypot(...sub(given.to, given.from)) > 0))
      refused(
        'beams',
        `frame: beam ${id}'s from and to are its two ends, each [x, y, z] in mm and apart ` +
          `(got ${shown(given.from)} and ${shown(given.to)})`,
      );
    const d = sub(given.to, given.from);
    L = Math.hypot(...d);
    A = given.from;
    u = scale(d, 1 / L);
  }
  if (!isPoint(A) || !isPoint(u) || !(L > 0))
    refused(
      'beams',
      `frame: beam ${id} is placed by from and to (its two ends), or by A, u and L (its end a, its axis and its ` +
        `length in mm)`,
    );
  const sec = given.section;
  if (!isObject(sec))
    refused('beams', `frame: beam ${id} has no section: { A, Iy, Iz, J } in mm² and mm⁴ (got ${shown(sec)})`);
  for (const k of ['width', 'height'])
    if (!(given[k] > 0))
      refused(
        'beams',
        `frame: beam ${id}'s ${k} is its section's size across, in mm, above 0 (got ${shown(given[k])})`,
      );
  const E = given.E,
    shear = given.G ?? (E > 0 && given.nu != null ? E / (2 * (1 + given.nu)) : null);
  return {
    ...given,
    id,
    A,
    u,
    L,
    top: given.top ?? squareTo(u),
    E,
    G: shear,
    strength: given.strength ?? null,
    alloy: given.alloy ?? null,
    grams: given.grams ?? 0,
    stations: new Set([0, L]),
  };
}

// What joinStiffness reads of a beam (gussets tried in a bay by frame.rack): its own beam model where it gives one,
// else one made of its figures (a beam with no bores is taken with an M5's joins)
const beamModelOf = (b) =>
  b.model ?? {
    profile: { width: b.width, height: b.height },
    material: { modulus: b.E },
    length: b.L,
    figures: { inertiaX: { value: b.section.Iy }, inertiaY: { value: b.section.Iz } },
  };

/**
 * The beams step: each beam of the frame, by its id. A beam with no modulus, shear modulus or second moments is left
 * out, by name (`missing`, and in `left`, after any the input already names as missing).
 * @param {object[]} list the input's beams @param {string[]} [given] beams the input left out already
 * @returns {{ beams: Map<string, object>, left: string[], missing: string[] }}
 */
export function frameBeams(list, given = []) {
  const beams = new Map();
  listOf(list, 'beams').forEach((x, i) => {
    const b = beamOf(x, i);
    if (beams.has(b.id)) refused('beams', `frame: two beams are named ${b.id}: each beam has a name of its own`);
    beams.set(b.id, b);
  });
  const missing = [
    ...given,
    ...[...beams.values()].filter((b) => !(b.E > 0 && b.G > 0 && b.section.Iy > 0 && b.section.J > 0)).map((b) => b.id),
  ];
  for (const id of missing) beams.delete(id);
  return { beams, left: [...missing], missing };
}

// a mount, its beam read by its id: { beam, z }, or { beam, joint, sign?, shift? } where a moving joint moves it
function mountIn(beams, mt, what) {
  if (!isObject(mt)) refused('items', `frame: ${what} is mounted as { beam, z } (got ${shown(mt)})`);
  const b = beams.get(mt.beam);
  if (!b)
    refused(
      'items',
      `frame: ${what} is mounted on ${shown(mt.beam)}, which is no beam of the frame ` +
        `(beams: ${[...beams.keys()].join(', ')})`,
    );
  if (!mt.joint && !(typeof mt.z === 'number' && Number.isFinite(mt.z)))
    refused('items', `frame: ${what} is mounted at z, mm along ${b.id} from its end a (got ${shown(mt.z)})`);
  return { ...mt, beam: b };
}
const kgOf = (x, what, field) => {
  if (!(typeof x.kg === 'number' && x.kg >= 0 && Number.isFinite(x.kg)))
    refused(field, `frame: ${what}'s kg is its mass in kg, 0 or more (got ${shown(x.kg)})`);
  return x.kg;
};
// an item's mount: its own, or { beam, z } given on it
const mountGiven = (x) => x.mount ?? { beam: x.beam, z: x.z };

/**
 * The poses the frame is solved in (as drawn where none is given), each `{ label, values, places?, axes? }`: values
 * each joint's value, places each item's place (a 3 × 4 matrix by rows, by the item's index, for what is placed by
 * `item`), and axes each pushing joint's axis ({ O, Z }) in that pose.
 * @param {object[] | undefined} list
 */
function posesOf(list) {
  const poses = listOf(list, 'poses');
  if (!poses.length) return [{ label: 'as drawn', values: {} }];
  poses.forEach((p, i) => {
    if (!isObject(p) || typeof p.label !== 'string' || !isObject(p.values))
      refused('poses', `frame: pose ${i + 1} is { label, values } (got ${shown(p)})`);
  });
  return poses;
}

// each pose, twice where joints carry loads (one way, then the other), each marked held or brief as said, and with its
// pose's own name (frame.tip reads the loads either way, whichever way a case was solved)
const pushedBothWays = (poses, onJoints, what, marked) =>
  onJoints.length
    ? poses.flatMap((c) => [
        { ...c, label: `${c.label}, ${what} +`, pose: c.label, push: 1, ...marked },
        { ...c, label: `${c.label}, ${what} -`, pose: c.label, push: -1, ...marked },
      ])
    : poses.map((c) => ({ ...c, ...marked }));

// the load cases: each pose with the joints' loads, and each motor's stall. A case is held where every load in it may
// last (weights, a load said on a joint), or brief where one lasts a moment: a joint's load marked brief (a belt's push
// or a motor's reaction while it accelerates), or a stall
function frameCases(poses, onJoints, stalls) {
  const held = !onJoints.some((x) => x.brief);
  return [
    ...pushedBothWays(poses, onJoints, 'joint loads', { held }),
    ...stalls.map((x) => ({ label: x.label, values: x.values, stall: x, held: false })),
  ];
}

// The cases with every mix of the joints' loads, each acting one way or the other, for what solves a frame anew for each
// design it tries (cad's sizing, and its beams tried printed): in place of a pose's two cases, one for each mix, its push
// a map of each load's way. Of one motor's reactions one acts at a time (oneAtATime). They are solved as sums (summed,
// below), so a mix costs little: MOST_MIXES, those of eight loads, is what a design can be tried in within a few seconds.
// Where a pose would take more, it keeps its two, all one way and all the other
const MOST_MIXES = 256;
const tooMany = (ons) => mixCount(oneAtATime(ons)) > MOST_MIXES;
function mixCases(cases, ons) {
  const groups = oneAtATime(ons);
  if (tooMany(ons)) return cases;
  const mixes = everyMix(groups).map((mix) => ({
    push: new Map(mix.map(({ i, k }) => [ons[i], k])),
    label:
      ons.length === groups.length && mix.every((x) => x.k === mix[0].k)
        ? (mix[0]?.k ?? 1) > 0
          ? '+'
          : '-'
        : `${mix.map(({ i, k }) => `${ons[i].joint.id} ${k > 0 ? '+' : '-'}`).join(', ')}`,
  }));
  return cases.flatMap((c) => {
    if (!c.push) return [c];
    // (the pose's case one way, `as drawn, joint loads +`, stands for them all, its + made each mix's own)
    return c.push > 0 ? mixes.map((m) => ({ ...c, push: m.push, label: c.label.replace(/\+$/, () => m.label) })) : [];
  });
}

// the cases of the loads that last, for what takes months (creep): the held cases, and in place of each brief one its
// pose with the brief loads left out (`lasting`, as nodeLoads takes it)
function lastingCases(poses, onJoints) {
  const last = onJoints.filter((x) => !x.brief);
  return pushedBothWays(poses, last, last.length < onJoints.length ? 'lasting joint loads' : 'joint loads', {
    held: true,
    lasting: true,
  });
}

// The loads step's pieces: the masses said (loads), each on a beam at its place along it (a station) or at a mount;
// the items carried, each at a mount; the joints' loads and motors' stalls, each at a mount
function massLoadsOf(list, beams, out) {
  listOf(list, 'loads').forEach((x, i) => {
    if (!isObject(x)) refused('loads', `frame: load ${i + 1} is { kg, beam, z } (got ${shown(x)})`);
    const what = `load ${i + 1}`,
      kg = kgOf(x, what, 'loads'),
      index = x.index ?? i;
    if (x.mount) {
      out.loads.push({ ...x, index, kg, where: x.where ?? what, mount: mountIn(beams, x.mount, what) });
      return;
    }
    const b = beams.get(x.beam);
    if (!b || !(typeof x.z === 'number' && Number.isFinite(x.z)))
      refused(
        'loads',
        `frame: ${what} is on a beam of the frame at z, mm from its end a, as { "beam": "x1", "z": 300 } ` +
          `(got beam ${shown(x.beam)}, z ${shown(x.z)}; beams: ${[...beams.keys()].join(', ')})`,
      );
    const z = snapStation(b, clampTo(b, x.z));
    out.loads.push({ ...x, index, kg, where: x.where ?? `${b.id}@${n3(z, 1)}`, beam: b, z });
  });
}
function carriedOf(input, beams, out) {
  listOf(input.items, 'items').forEach((x, i) => {
    if (!isObject(x)) refused('items', `frame: item ${i + 1} is { id, kg, beam, z } (got ${shown(x)})`);
    const what = x.id ?? `item ${i + 1}`;
    out.carried.push({ ...x, id: what, kg: kgOf(x, what, 'items'), mount: mountIn(beams, mountGiven(x), what) });
  });
  for (const [i, x] of listOf(input.onJoints, 'onJoints').entries())
    out.onJoints.push({ ...x, mount: mountIn(beams, x.mount, `the load on joint ${x.joint?.id ?? i + 1}`) });
  for (const [i, x] of listOf(input.stalls, 'stalls').entries()) {
    const what = `the stall ${x.label ?? i + 1}`;
    out.stalls.push({ ...x, mount: mountIn(beams, x.mount, what), motorMount: mountIn(beams, x.motorMount, what) });
  }
}

// named points, each a station on its beam
function namedPointsOf(list, beams) {
  return listOf(list, 'points').map((p, i) => {
    const b = beams.get(p?.beam);
    if (!b || !(typeof p.z === 'number' && Number.isFinite(p.z)))
      refused(
        'points',
        `frame.points ${i + 1}: ${shown(p?.where ?? p)} is on a beam of the frame, as { "beam": "x1", "z": 300 } ` +
          `(beams: ${[...beams.keys()].join(', ')})`,
      );
    const z = snapStation(b, clampTo(b, p.z));
    return { where: p.where ?? `${b.id}@${n3(z, 1)}`, beam: b, z };
  });
}

// every guide's travel on a beam of the frame: its ends and middle are stations
function guideTravelsOf(list, beams) {
  return listOf(list, 'guides').map((g, i) => {
    const b = beams.get(g?.beam);
    if (!b || !(Number.isFinite(g.from) && Number.isFinite(g.length) && g.length > 0))
      refused(
        'guides',
        `frame: guide ${g?.id ?? i + 1} is { id, beam, from, length } on a beam of the frame, from and length in mm, ` +
          `its length above 0 (got from ${shown(g?.from)}, length ${shown(g?.length)}; ` +
          `beams: ${[...beams.keys()].join(', ')})`,
      );
    const from = Math.max(0, g.from),
      to = Math.min(b.L, g.from + g.length);
    snapStation(b, from);
    snapStation(b, to);
    snapStation(b, (from + to) / 2);
    return { id: g.id ?? `guide ${i + 1}`, kind: g.kind, beam: b, from, to, tolerance: g.tolerance ?? null };
  });
}

/**
 * The loads step: what weighs on the frame and pushes on it, each at a station on a beam. The masses said (loads), the
 * items carried (items), loads on joints and motors' stalls (onJoints, stalls), the load cases they make of the poses,
 * the same with only the loads that last (lasting: what creep is solved in), and the named points and guides' travels,
 * which are stations too. A mount moved by a joint takes a station in every pose, and a stall at its stop and its
 * motor's mount.
 * @param {object} input structuralModel's input @param {Map<string, object>} beams frameBeams' @param {object[]} poses
 */
export function frameLoads(input, beams, poses) {
  const out = { onJoints: [], stalls: [], carried: [], loads: [] };
  massLoadsOf(input.loads, beams, out);
  carriedOf(input, beams, out);
  out.cases = frameCases(poses, out.onJoints, out.stalls);
  out.lasting = lastingCases(poses, out.onJoints);
  // each mount's station in every pose, and a stall's at its stop and its motor's mount
  for (const c of [...out.carried, ...out.loads.filter((l) => l.mount), ...out.onJoints])
    for (const cs of poses) snapStation(c.mount.beam, mountStation(c.mount, cs.values));
  for (const x of out.stalls) {
    snapStation(x.mount.beam, mountStation(x.mount, x.values));
    snapStation(x.motorMount.beam, mountStation(x.motorMount, x.values));
  }
  out.points = namedPointsOf(input.points, beams);
  out.guides = guideTravelsOf(input.guides, beams);
  return out;
}

// The frame's feet, each with the beam end it stands under: by its end (z1.a), or for one placed by a point, the beam
// end whose axis is nearest where it stands, to be taken within FRAME_CHECK.reach
const endOf = (b, e) => ({ where: `${b.id}.${e}`, beam: b, z: e === 'a' ? 0 : b.L });
function footItemsOf(list, beams) {
  return listOf(list, 'feet').map((ft, i) => {
    const kind = ft?.kind ?? 'foot';
    if (typeof ft?.end === 'string') {
      const m = /^(.+)\.([ab])$/.exec(ft.end),
        b = m && beams.get(m[1]);
      if (!b)
        refused(
          'feet',
          `frame: foot ${ft.id ?? i + 1} stands under a beam's end, as "z1.a" ` +
            `(got ${shown(ft.end)}; beams: ${[...beams.keys()].join(', ')})`,
        );
      return { id: ft.id ?? `foot ${i + 1}`, kind, end: endOf(b, m[2]) };
    }
    if (!isPoint(ft?.at))
      refused(
        'feet',
        `frame: foot ${ft?.id ?? i + 1} is placed by end ("z1.a") or at a point [x, y, z] (got ${shown(ft)})`,
      );
    let near = null;
    for (const b of beams.values())
      for (const e of ['a', 'b']) {
        const x = endOf(b, e),
          d = Math.hypot(...sub(beamPoint(b, x.z), ft.at));
        if (!near || d < near.distance) near = { ...x, distance: d };
      }
    return { id: ft.id ?? `foot ${i + 1}`, kind, at: ft.at, near };
  });
}

// the supports said, each on a beam of the frame: refused by name where one is not, or says neither pinned, fixed nor
// resting
function saidSupportsOf(list, beams) {
  if (!Array.isArray(list))
    refused(
      'supports',
      `frame: supports is a list, as [{ "beam": "z1", "z": 0, "how": "pinned" }] (got ${shown(list)})`,
    );
  if (!list.length)
    refused(
      'supports',
      'frame.supports names no support: give at least one place the frame is held, as { "z1.a": "pinned" }, ' +
        'or leave supports out to stand the frame on its feet or its lowest ends',
    );
  return list.map((sp, i) => {
    const b = beams.get(sp?.beam),
      addr = sp?.where ?? (b ? `${b.id}@${n3(sp.z, 1)}` : `support ${i + 1}`);
    if (!b || !(typeof sp.z === 'number' && Number.isFinite(sp.z)))
      refused(
        'supports',
        `frame.supports: "${addr}" is on a beam of the frame, as z1.a or x1.bottom@50% ` +
          `(beams: ${[...beams.keys()].join(', ')})`,
      );
    const how = sp.how;
    if (!['pinned', 'fixed', 'resting'].includes(how))
      refused(
        'supports',
        `frame.supports: "${addr}" is held pinned (from moving), fixed (from turning too) or resting (from moving ` +
          `and from twisting about the beam's length: a beam lying across a round bar) (got ${shown(how)})`,
      );
    const k = b.u.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-6);
    if (how === 'resting' && k < 0)
      refused(
        'supports',
        `frame.supports: "${addr}" rests on a bar, held from twisting about its length, and ${b.id} does not run ` +
          'along x, y or z: hold it pinned or fixed',
      );
    return {
      where: addr,
      beam: b,
      z: snapStation(b, clampTo(b, sp.z)),
      how,
      why: 'frame.supports',
      said: true,
      ...(how === 'resting' ? { twist: `r${'xyz'[k]}` } : {}),
    };
  });
}

// with no supports said: the beam ends its feet stand under, else its lowest beam ends, each pinned
function footSupports(beams, footItems, down) {
  const out = [];
  for (const ft of footItems) {
    const e = ft.end ?? (ft.near && ft.near.distance <= FRAME_CHECK.reach.value ? ft.near : null);
    if (!e) continue;
    if (!out.some((x) => x.beam === e.beam && x.z === e.z))
      out.push({ where: e.where, beam: e.beam, z: e.z, how: 'pinned', why: `${ft.id}, a ${ft.kind}` });
  }
  if (out.length) return out;
  const ends = [...beams.values()].flatMap((b) =>
    [
      ['a', 0],
      ['b', b.L],
    ].map(([e, z]) => ({ b, e, z, h: -dot(beamPoint(b, z), down) })),
  );
  const low = Math.min(...ends.map((x) => x.h));
  for (const x of ends)
    if (x.h <= low + 1) out.push({ where: `${x.b.id}.${x.e}`, beam: x.b, z: x.z, how: 'pinned', why: 'a lowest end' });
  return out;
}

// each foot and the place the frame stands on it: its beam end, or for a foot placed by a point the support nearest
// it within FRAME_CHECK.reach; else why it is matched to none (cad's footFindings reads the frame's reaction there)
function footPlaces(footItems, supports, said) {
  const reach = FRAME_CHECK.reach.value,
    feet = new Map();
  for (const ft of footItems) {
    if (ft.end) {
      feet.set(ft.id, { where: ft.end.where, beam: ft.end.beam, z: ft.end.z, by: 'address' });
      continue;
    }
    let best = null;
    for (const sp of supports) {
      const d = Math.hypot(...sub(beamPoint(sp.beam, sp.z), ft.at));
      if (!best || d < best.distance) best = { where: sp.where, beam: sp.beam, z: sp.z, distance: d };
    }
    feet.set(
      ft.id,
      best && best.distance <= reach ? { ...best, by: 'point' } : { miss: footMissed(ft, best, reach, said) },
    );
  }
  return feet;
}
// why a foot placed by a point holds nothing up
function footMissed(ft, best, reach, said) {
  if (!best) return 'it is placed by a point, and the frame has no support to match it to';
  const away =
    `it is placed by a point, and the support nearest it, ${best.where}, is ${n3(best.distance, 1)} mm from where ` +
    `it stands, more than the ${reach} mm a foot is matched to a support within (frame.reach)`;
  if (said) return away;
  return (
    `${away}: no beam end of the frame is that near it, so it holds nothing up. ` +
    `Place it at a beam's end by its address, as "at": "${ft.near?.where ?? 'z1.a'}"`
  );
}

/**
 * The supports step: where the frame is held, and its feet. The supports said, else the beam ends its feet stand
 * under, else its lowest beam ends, pinned (as a foot on a floor is); and each foot with the place it stands under, or
 * why it holds nothing up.
 * @param {object} input structuralModel's input @param {Map<string, object>} beams frameBeams' @param {number[]} down
 * @returns {{ supports: object[], feet: Map<string, object> }}
 */
export function frameSupports(input, beams, down) {
  const footItems = footItemsOf(input.feet, beams),
    said = input.supports != null,
    supports = said ? saidSupportsOf(input.supports, beams) : footSupports(beams, footItems, down);
  return { supports, feet: footPlaces(footItems, supports, said) };
}

/**
 * The joins step: each join between two beams of the frame, a's end on its station on b; then only what a support
 * holds through joins stays in the frame: a beam held by none is taken out of `beams` and named in `left`. A join to a
 * beam left out (one with no modulus) is left out with it; a join to a beam the input does not have is refused.
 * @param {object[]} list the input's joins: { beams: [a, b], end, at, stiffness, index?, kind?, label? }
 * @param {{ beams: Map<string, object>, left: string[] }} fb frameBeams' (changed) @param {object[]} supports
 * @returns {object[]} the joins: { j, A, B, e, za, zb, k }, j the join as given
 */
export function frameJoins(list, { beams, left }, supports) {
  const joins = [];
  listOf(list, 'joins').forEach((given, i) => {
    if (!isObject(given) || !Array.isArray(given.beams) || given.beams.length !== 2)
      refused('joins', `frame: join ${i + 1} is { beams: [a, b], end, at, stiffness } (got ${shown(given)})`);
    const [ai, bi] = given.beams,
      A = beams.get(ai),
      B = beams.get(bi);
    // (a join to a beam left out, as one with no modulus, is left out with it; one to a beam the input has not is refused)
    const unknown = [ai, bi].filter((id) => !beams.has(id) && !left.includes(id));
    if (unknown.length)
      refused(
        'joins',
        `frame: join ${i + 1} is between two beams of the frame, and ${unknown.map((x) => shown(x)).join(' and ')} ` +
          `${unknown.length > 1 ? 'are' : 'is'} none (beams: ${[...beams.keys()].join(', ')})`,
      );
    if (!A || !B) return;
    const e = given.end ?? 'a';
    if (!['a', 'b'].includes(e) || !(typeof given.at === 'number' && Number.isFinite(given.at)))
      refused(
        'joins',
        `frame: join ${i + 1} puts ${ai}'s end ("a" or "b") at a place along ${bi}, mm from its end a ` +
          `(got end ${shown(given.end)}, at ${shown(given.at)})`,
      );
    // (on b, not past its ends: a place beyond them would lengthen b in the solve)
    if (given.at < -1 || given.at > B.L + 1)
      refused(
        'joins',
        `frame: join ${i + 1} puts ${ai}'s end on ${bi} at ${n3(given.at, 1)} mm from its end a, which is off ${bi}: ` +
          `give a place from 0 to its length, ${n3(B.L, 1)} mm`,
      );
    const k = given.stiffness;
    if (!isObject(k) || !(k.bending >= 0) || !(k.twist >= 0))
      refused(
        'joins',
        `frame: join ${i + 1}'s stiffness is its spring, { bending, twist } in N·mm/rad, as joinStiffness gives ` +
          `(got ${shown(k)})`,
      );
    const j =
      given.index != null && given.kind != null && given.label != null
        ? given
        : {
            ...given,
            index: given.index ?? i,
            kind: given.kind ?? 'join',
            label: given.label ?? `join ${i + 1} (${ai}.${e} on ${bi})`,
          };
    joins.push({ j, A, B, e, za: e === 'a' ? 0 : A.L, zb: snapStation(B, given.at), k });
  });
  const group = new Map([...beams.keys()].map((id) => [id, id])),
    root = (x) => {
      while (group.get(x) !== x) x = group.get(x);
      return x;
    };
  for (const x of joins) group.set(root(x.A.id), root(x.B.id));
  const held = new Set(supports.map((x) => root(x.beam.id)));
  for (const id of [...beams.keys()])
    if (!held.has(root(id))) {
      left.push(id);
      beams.delete(id);
    }
  return joins;
}

/**
 * The mesh: each beam cut into elements at its stations (a node at each), a rigid link from b's place to a's end for
 * each join (with the join's spring at a's element end), the bays four joined beams make, and each panel on a bay as a
 * shear web (one on beams that make no bay lies on them, `laid`).
 * @param {Map<string, object>} beams @param {object[]} joins frameJoins' @param {object[]} sheets frameLoads'
 */
export function frameMesh(beams, joins, sheets) {
  const mesh = { nodes: {}, elements: [], sections: {}, materials: {}, springs: [], loose: [] };
  const nameAt = beamElements(beams, mesh);
  mesh.nodeAt = (b, z) => {
    for (const q of b.stations) if (Math.abs(q - z) < 0.05) return nameAt.get(`${b.id}|${q}`);
    return undefined;
  };
  joinLinks(joins, beams, mesh);
  // bays: four beams joined round a rectangle in one plane, two each way; each corner the node where two of their
  // axes cross (the station a join put on the beam it lands on)
  mesh.bays = meshBays(
    beams,
    joins.filter((x) => beams.has(x.A.id) && beams.has(x.B.id)),
    mesh.nodes,
    mesh.nodeAt,
  );
  Object.assign(mesh, panelWebs(beams, sheets, mesh));
  return mesh;
}

// each beam's nodes, elements, section and material; the stiffest beam sets the rigid link's stiffness
function beamElements(beams, mesh) {
  const { nodes, elements, sections, materials } = mesh,
    nameAt = new Map();
  const nodeName = (b, z) => (z === 0 ? `${b.id}.a` : z === b.L ? `${b.id}.b` : `${b.id}@${n3(z)}`);
  let stiffest = 0;
  for (const b of beams.values()) {
    const zs = [...b.stations].sort((p, q) => p - q);
    for (const z of zs) {
      const n = nodeName(b, z);
      nodes[n] = beamPoint(b, z);
      nameAt.set(`${b.id}|${z}`, n);
    }
    sections[b.id] = b.section;
    materials[b.id] = { E: b.E, G: b.G, density: b.grams > 0 ? b.grams / 1000 / b.L / (b.section.A * 1e-6) : 0 };
    stiffest = Math.max(stiffest, b.E * Math.max(b.section.Iy, b.section.Iz), b.E * b.section.A);
    for (let i = 0; i + 1 < zs.length; i++)
      elements.push({
        id: `${b.id}#${i + 1}`,
        of: b.id,
        a: nodeName(b, zs[i]),
        b: nodeName(b, zs[i + 1]),
        section: b.id,
        material: b.id,
        up: b.top,
      });
  }
  const rigidE = (stiffest * FRAME_CHECK.link.value) / 1e6;
  materials.link = { E: rigidE, G: rigidE / 2.6 };
  sections.link = { A: 1e6 / 1e3, Iy: 1e6, Iz: 1e6, J: 1e6 }; // (E × these: the link a thousand times the stiffest beam's EI and EA)
  return nameAt;
}

// each join: a rigid link from b's place to a's end, and its spring at a's element end
function joinLinks(joins, beams, mesh) {
  const { nodes, elements, nodeAt } = mesh;
  for (const x of joins) {
    if (!beams.has(x.A.id)) continue;
    const an = nodeAt(x.A, x.za),
      bn = nodeAt(x.B, x.zb),
      gap = Math.hypot(...sub(nodes[an], nodes[bn]));
    // (one rigid link from b's place to a's end, however many joins hold that end there: a brace beside a blind join)
    if (gap > 1e-6 && !elements.some((q) => q.section === 'link' && q.a === bn && q.b === an))
      elements.push({ id: `join ${x.j.index + 1}`, a: bn, b: an, section: 'link', material: 'link', whole: true });
    const el = elements.find((q) => q.of === x.A.id && (x.e === 'a' ? q.a === an : q.b === an));
    mesh.springs.push({ x, el, end: x.e === 'a' ? 'a' : 'b' });
  }
}

// each panel on a bay as a shear web: one diagonal bar, free to bend at both ends, as stiff along it as the sheet in
// shear in series with its clips' grip. A panel whose beams make no bay (not joined round it) is no web, but it lies
// on its beams: its weight is spread along each of them, a quarter each
function panelWebs(beams, sheets, mesh) {
  const webs = [],
    heldSheets = [],
    laid = [];
  for (const p of sheets) {
    const bay = mesh.bays.find((b) => b.beams.length === p.bay.length && p.bay.every((id) => b.beams.includes(id)));
    if (!bay) {
      const on = p.bay.filter((id) => beams.has(id));
      if (p.kg > 0 && on.length) laid.push({ id: p.id, kg: p.kg, beams: on });
      else if (!on.length) mesh.loose.push(p.id);
      continue;
    }
    const w = webOf(bay, p.sheet, p.thickness, p.clips ?? 0, p.id);
    webs.push(w);
    heldSheets.push({ ...p, bay: mesh.bays.indexOf(bay) });
    mesh.elements.push(w.element);
  }
  return { webs, heldSheets, laid };
}

// the model @rulecad/fea/frame solves: the mesh on its supports, under gravity, with the joins' springs or rigid.
// (a freedom nothing holds, which the loads do not move, is held for the solve and named in frame.solve: a frame in
// one plane on pinned feet sways out of it, a beam pinned at both ends spins on its axis)
function solveModel(mesh, supportMap, down, rigid) {
  return {
    nodes: mesh.nodes,
    sections: mesh.sections,
    materials: mesh.materials,
    supports: supportMap,
    gravity: scale(down, G),
    loose: 'hold',
    elements: mesh.elements.map((q) => {
      const sp = rigid ? [] : mesh.springs.filter((p) => p.el === q);
      return sp.length ? { ...q, ends: endSprings(sp.map((p) => ({ end: p.end, k: p.x.k }))) } : q;
    }),
  };
}
// each support kept as the node it holds, and how: fixed, or its three movements (and its twist, resting)
function supportsMap(supports, keep, nodeAt, into = {}) {
  for (const sp of supports.filter(keep))
    into[nodeAt(sp.beam, sp.z)] =
      sp.how === 'fixed' ? 'fixed' : { x: true, y: true, z: true, ...(sp.twist ? { [sp.twist]: true } : {}) };
  return into;
}

/**
 * Supports guessed at the lowest ends are pinned. Where that leaves the frame free to move (two posts and a rail
 * leaning over out of their plane, a beam on the floor rolling on its axis with a post on it), the guess takes what a
 * beam on the floor has: a beam with both ends lowest lies on its face and rests (held from twisting about its length,
 * as "resting" holds it), and a beam standing on its lowest end stands on its end face, held from turning (fixed).
 * Supports said in "frame": { "supports" } or by feet are never changed. The guess is said: frame.solve warns that the
 * frame would be free on pinned feet, so every figure rests on ends held that nobody gave, and frame.rack,
 * frame.buckling and frame.frequency say they rest on it (fm.guess). Changes the supports guessed, and supportMap.
 * @returns {{ free: object[], ways: object[], supports: object[] } | null} null where nothing is guessed or changed
 */
export function guessSupports({ supports, keep, mesh, supportMap, down }) {
  const guessed = supports.filter((x) => x.why === 'a lowest end' && keep(x));
  if (!guessed.length || !supports.every((x) => x.why === 'a lowest end')) return null;
  const free = [];
  // (in the model as solved and in the pieces modes and buckling are solved in, where a freedom can show that
  // rounding hid in the whole: either says the frame is free)
  for (const rigid of [false, true])
    for (const m of [
      solveModel(mesh, supportMap, down, rigid),
      subdivide(solveModel(mesh, supportMap, down, rigid), 4),
    ])
      try {
        free.push(...solveFrame(m).mechanisms);
      } catch (failed) {
        rethrowUnloaded(failed);
        /* refused: said by the solve itself */
      }
  if (!free.length) return null;
  const axisOfBeam = (b) => b.u.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-6);
  for (const x of guessed) {
    const lies = supports.some((y) => y !== x && y.beam === x.beam) && axisOfBeam(x.beam) >= 0,
      stands = Math.abs(dot(x.beam.u, down)) > 1 - 1e-6;
    if (lies)
      Object.assign(x, {
        how: 'resting',
        why: 'a lowest end of a beam lying on its face',
        twist: `r${'xyz'[axisOfBeam(x.beam)]}`,
      });
    else if (stands) Object.assign(x, { how: 'fixed', why: 'a lowest end, standing on its end face' });
  }
  supportsMap(supports, keep, mesh.nodeAt, supportMap);
  const seen = new Set();
  const ways = free.filter((l) => {
    const k = `${l.node} ${l.freedom}`;
    return !seen.has(k) && seen.add(k);
  });
  const changed = guessed
    .filter((x) => x.why !== 'a lowest end')
    .map((x) => ({ where: x.where, how: x.how, why: x.why }));
  // (nothing changed: the guess stays pinned, and the solve says what is free)
  return changed.length
    ? { free: ways.map(({ node, freedom }) => ({ node, freedom })), ways, supports: changed }
    : null;
}

// The loads at a pose: every carried item's and load's weight as a force and a moment at its node, each panel's at
// its bay's corners or along its beams, each joint's load one way (push 1) or the other (-1; or a map of the loads that
// act, each to its way; with lasting, only those not brief), and a motor's stall
function nodeLoadsOf(fr) {
  const { mesh, keep } = fr,
    { nodes, nodeAt, elements } = mesh;
  return (values, only, push, stall, lasting = false) => {
    const at = fr.placed(values),
      out = [];
    const put = (b, z, C, kg) => {
      const n = nodeAt(b, z);
      if (!n)
        refuse(
          'frames.fault',
          `frame: no node on ${b.id} at ${n3(z)} mm for a load (a pose this check did not foresee)`,
          { field: 'mount' },
        );
      const F = scale(fr.down, kg * G);
      out.push({ node: n, force: F, moment: cross(sub(C, nodes[n]), F) });
    };
    for (const c of only ? [] : fr.carried.filter(keep)) {
      const z = mountStation(c.mount, values);
      put(c.mount.beam, z, centreAt(c, c.centre, at, c.mount.beam, z), c.kg);
    }
    for (const l of fr.loads.filter(keep)) {
      if (only && only !== l) continue;
      const b = l.beam ?? l.mount.beam,
        z = l.beam ? l.z : mountStation(l.mount, values);
      put(b, z, centreAt(l, l.point, at, b, z), l.kg);
    }
    for (const p of only ? [] : mesh.heldSheets)
      for (const n of mesh.bays[p.bay].corners)
        out.push({ node: n, force: scale(fr.down, (p.kg / 4) * G), moment: [0, 0, 0] });
    // (by the elements' names in the frame as solved. A solve on the frame cut finer, for buckling, takes the same names:
    // subdivide's pieces keep the name of what they were cut from)
    for (const p of only ? [] : mesh.laid)
      for (const id of p.beams) {
        const b = fr.beams.get(id),
          w = scale(fr.down, ((p.kg / p.beams.length) * G) / b.L);
        for (const q of elements) if (q.of === id) out.push({ element: q.id, spread: w });
      }
    if (!only && push) jointPushes(fr, at, values, push, lasting, out);
    if (stall && !only && keep(stall) && keep({ mount: stall.motorMount })) stallPushes(fr, at, values, stall, out);
    return out;
  };
}
// a joint's load, one way (push 1) or the other (-1): a slide's force along its axis through the joint's place, a
// hinge's torque about its axis, each at the node where its chain meets the beam
function jointPush(fr, at, values, push, x) {
  const { nodes, nodeAt } = fr.mesh;
  const n = nodeAt(x.mount.beam, mountStation(x.mount, values));
  if (!n)
    refuse(
      'frames.fault',
      `frame: no node on ${x.mount.beam.id} for the load on ${x.joint.id} (a pose this check did not foresee)`,
      { field: 'mount' },
    );
  const { O, Z } = axisAt(at, x.joint.id),
    F = x.unit === 'N' ? scale(Z, push * x.value) : [0, 0, 0];
  return {
    node: n,
    force: F,
    moment: x.unit === 'N' ? cross(sub(O, nodes[n]), F) : scale(Z, push * x.value * 1000),
  };
}
// the loads on joints that act in a case (with lasting, only those not brief), and which way each acts
const waysOf = (fr, push, lasting) =>
  !push
    ? []
    : fr.onJoints
        .filter(fr.keep)
        .map((on) => ({ on, k: typeof push === 'number' ? push : (push.get(on) ?? 0) }))
        .filter(({ on, k }) => k && !(lasting && on.brief));
function jointPushes(fr, at, values, push, lasting, out) {
  for (const { on, k } of waysOf(fr, push, lasting)) out.push(jointPush(fr, at, values, k, on));
}
/**
 * Cases as sums of loads that are each solved once: a pose's weights (with its stall's pushes), and each load on a joint
 * by itself, taken as it is written (1) or turned round (-1). What several poses share is one part.
 * @param {any} fr @param {ReturnType<typeof nodeLoadsOf>} nodeLoads @param {any} model the frame as solved
 * @returns {(cases: any[]) => { parts: Record<string, { loads: any[], gravity?: number[] }>, sums: Record<string, number>[] }}
 *   as @rulecad/fea/frame takes them (combine, and sizing's `parts`): each case's sum in turn
 */
function summedOf(fr, nodeLoads, model) {
  return (cases) => {
    const parts = {},
      names = new Map(),
      weights = new Map();
    const part = (what, p) => {
      const key = JSON.stringify([what, p]);
      if (!names.has(key)) {
        names.set(key, `${what} ${names.size + 1}`);
        parts[names.get(key)] = p;
      }
      return names.get(key);
    };
    // (a pose's cases share its values: what it is under each stall, and each load on a joint, is worked out once)
    const once = (c, of, make) => {
      if (!weights.has(c.values)) weights.set(c.values, new Map());
      const mine = weights.get(c.values);
      if (!mine.has(of)) mine.set(of, make());
      return mine.get(of);
    };
    const sums = cases.map((c) => {
      const base = once(c, c.stall ?? null, () =>
          part('weights', { loads: nodeLoads(c.values, null, 0, c.stall), gravity: model.gravity }),
        ),
        sum = { [base]: 1 };
      for (const { on, k } of waysOf(fr, c.push, c.lasting)) {
        const name = once(c, on, () => part('push', { loads: [jointPush(fr, fr.placed(c.values), c.values, 1, on)] }));
        sum[name] = (sum[name] ?? 0) + k;
      }
      return sum;
    });
    return { parts, sums };
  };
}
// each joint's load of a load case, alone: the load and what it puts on its node. frame.tip takes them off the case, to
// put each back the way that tips the frame. A stall is not among them: it pushes on its stop and back on its motor's
// mount, equal and opposite, so it turns the frame over nothing
function jointPushesOf(fr) {
  return (c) =>
    c.push
      ? fr.onJoints
          .filter(fr.keep)
          .map((x) => ({ on: x, load: jointPush(fr, fr.placed(c.values), c.values, c.push, x) }))
      : [];
}
// a motor stalled against a stop: the push (or turn) on the stop at the joint's place, and back on the motor's mount,
// both along the joint's line, so they cancel in the whole and load the frame between them
function stallPushes(fr, at, values, stall, out) {
  const { nodes, nodeAt } = fr.mesh;
  const { O, Z } = axisAt(at, stall.joint.id);
  for (const [mt, k] of [
    [stall.mount, 1],
    [stall.motorMount, -1],
  ]) {
    const n = nodeAt(mt.beam, mountStation(mt, values));
    if (!n)
      refuse(
        'frames.fault',
        `frame: no node on ${mt.beam.id} for ${stall.motor}'s stall (a pose this check did not foresee)`,
        { field: 'mount' },
      );
    const F = stall.unit === 'N' ? scale(Z, k * stall.sign * stall.value) : [0, 0, 0];
    out.push({
      node: n,
      force: F,
      moment: stall.unit === 'N' ? cross(sub(O, nodes[n]), F) : scale(Z, k * stall.sign * stall.value * 1000),
    });
  }
}
// the same masses for a modal solve: each at the node it is carried at, in kg (its offset's rotary inertia left out)
function nodeMassesOf(fr) {
  const { mesh, keep } = fr,
    { nodes, nodeAt, elements } = mesh;
  return (values) => {
    const out = {},
      put = (b, z, kg) => {
        const n = nodeAt(b, z);
        out[n] = (out[n] ?? 0) + kg;
      };
    for (const c of fr.carried.filter(keep)) put(c.mount.beam, mountStation(c.mount, values), c.kg);
    for (const l of fr.loads.filter(keep)) {
      if (l.beam) put(l.beam, l.z, l.kg);
      else put(l.mount.beam, mountStation(l.mount, values), l.kg);
    }
    for (const p of mesh.heldSheets) for (const n of mesh.bays[p.bay].corners) out[n] = (out[n] ?? 0) + p.kg / 4;
    // (a panel laid on its beams: each beam's share at its elements' ends, half an element's length each)
    for (const p of mesh.laid)
      for (const id of p.beams) {
        const b = fr.beams.get(id);
        for (const q of elements)
          if (q.of === id) {
            const share = ((p.kg / p.beams.length) * Math.hypot(...sub(nodes[q.b], nodes[q.a]))) / b.L / 2;
            out[q.a] = (out[q.a] ?? 0) + share;
            out[q.b] = (out[q.b] ?? 0) + share;
          }
      }
    return out;
  };
}

// each pose's places and axes by its values: the poses' and the stalls' own (a case's values are its pose's), else any
// with the same values
function placesBy(poses, stalls) {
  const by = new Map(),
    byKey = new Map();
  for (const p of [...poses, ...stalls]) {
    by.set(p.values, p);
    const key = JSON.stringify(p.values);
    if (!byKey.has(key)) byKey.set(key, p);
  }
  return (values) => by.get(values) ?? byKey.get(JSON.stringify(values)) ?? null;
}
const placeAt = (at, k) => {
  const W = at?.places?.[k];
  if (!W)
    refused('poses', `frame: no place for item ${k} in this pose: a pose gives "places" for what is placed by "item"`);
  return W;
};
const axisAt = (at, id) => {
  const ax = at?.axes?.[id];
  if (!ax)
    refused('poses', `frame: no axis for joint ${id} in this pose: a pose gives "axes" for the joints that push`);
  return ax;
};
// where a mass's centre is in a pose: given in the world (at), else its item's place times its own point, else its
// place on its beam
const centreAt = (x, local, at, b, z) =>
  x.at ?? (x.item != null && local ? rowsAt(placeAt(at, x.item), local) : beamPoint(b, z));

/**
 * A frame as @rulecad/fea/frame's model, from plain data, with what it rests on: the beams it holds, its nodes and
 * elements (with the joins' springs, and a copy with the joins rigid), its supports, and each load case. Refused by
 * name (an Error whose message starts "frame"): a beam with no place, section or size, a support that is on no beam or
 * says neither pinned, fixed nor resting, a join, item, load, point or guide on no beam of the frame. Read in steps, in
 * this order (each a station-adding step before the mesh): frameBeams, frameLoads, frameSupports, frameJoins,
 * frameMesh, guessSupports.
 *
 * The input, in mm, kg, N and N·mm (see the package's README):
 * - beams: each { id, from, to } (or { id, A, u, L }: its end a, its axis and its length), E and G (or nu) in MPa,
 *   section { A, Iy, Iz, J } (Iy about the axis across top), width and height (its section's size), top (the way its
 *   top face looks; square to it by default), strength (MPa, for frame.stress), alloy (its name), grams (its mass;
 *   none: no weight), creep (the share of its modulus a printed beam keeps under a load held for months). Every other
 *   field is kept as given.
 * - joins: each { beams: [a, b], end, at, stiffness }: a's end ('a' or 'b') on b at `at` mm from b's end a, with its
 *   spring (joinStiffness's: bending and twist in N·mm/rad, `end` each axis's); index, kind, label and fitted
 *   (a printed fitting's { item, model }) name it in the findings.
 * - supports: each { beam, z, how } ('pinned', 'fixed' or 'resting'), where: its name. None given: the feet, else the
 *   lowest beam ends, pinned.
 * - feet: each { id, kind, end: 'z1.a' } or { id, kind, at: [x, y, z] }.
 * - items: each { id, kg, beam, z, at? }: a mass carried, mounted on a beam at z (or by `mount`, below), its centre at
 *   `at` (on the beam where not given).
 * - loads: each { kg, beam, z, where?, at? }, or { kg, mount }: a mass the frame is checked to hold, its sag named.
 * - panels: each { id, bay: [four beams], sheet, thickness, clips, kg }: a panel on a bay, a shear web of the frame.
 * - points: each { beam, z, where? }: a place whose sag is checked. guides: each { id, beam, from, length,
 *   tolerance? }: a rail's travel along a beam, its sag checked against its own tolerance where given.
 * - down: the way gravity pulls ([0, 0, -1]).
 * What moves (the cad command's input): poses ({ label, values, places, axes }), a mount moved by a joint ({ beam,
 * joint, sign?, shift? }, joint as @rulecad/model-link gives it), an item placed by `item` and `centre` (or a load by
 * `item` and `point`) in each pose's places, onJoints and stalls (a joint's load and a motor stalled at a stop, each
 * at its mount; a joint's load that lasts a moment says brief: true: creep is not solved under it, and frame.tip warns
 * where the frame tips only while it acts), and together, rides, loose, unknown and missing, said as given.
 * @param {object} input
 * @returns {object} the model; { beams, left, missing, empty: true } where no beam is left to solve
 */
export function structuralModel(input) {
  if (!isObject(input))
    refused(
      'input',
      `frame: structuralModel takes the frame as { beams, joins, supports, items, loads } (got ${shown(input)})`,
    );
  const g = input.down ?? [0, 0, -1];
  if (!isPoint(g) || !(Math.hypot(...g) > 0))
    refused('down', `frame: down is the way gravity pulls, [x, y, z] (got ${shown(input.down)})`);
  const down = g.map((c) => c / Math.hypot(...g));
  const fb = frameBeams(input.beams, input.missing),
    { beams, left, missing } = fb;
  if (!beams.size) return { beams, left, missing, empty: true };
  const poses = posesOf(input.poses),
    fl = frameLoads(input, beams, poses),
    { supports, feet } = frameSupports(input, beams, down),
    joins = frameJoins(input.joins, fb, supports);
  const keep = (x) => beams.has(x.beam?.id ?? x.mount?.beam.id);
  const mesh = frameMesh(beams, joins, listOf(input.panels, 'panels')),
    supportMap = supportsMap(supports, keep, mesh.nodeAt),
    guess = guessSupports({ supports, keep, mesh, supportMap, down });
  const fr = { ...fl, down, beams, mesh, keep, placed: placesBy(poses, fl.stalls) },
    pushesOf = jointPushesOf(fr);
  const kept = new Set(fl.carried.filter(keep).map((c) => c.id)),
    onJoints = fl.onJoints.filter(keep),
    stalls = fl.stalls.filter((x) => keep(x) && keep({ mount: x.motorMount }));
  // what is mounted only on beams left out (not held by a support through joins): not weighed, and named
  const off = [
    ...new Map(
      [...fl.carried, ...fl.loads]
        .filter((c) => !keep(c) && !kept.has(c.id))
        .map((c) => [c.id ?? `load ${c.index + 1} at ${c.where}`, (c.mount?.beam ?? c.beam).id]),
    ),
  ].map(([id, on]) => ({ id, on }));
  const model = solveModel(mesh, supportMap, down, false),
    nodeLoads = nodeLoadsOf(fr);
  return {
    beams,
    left,
    missing,
    loose: [...(input.loose ?? []), ...mesh.loose],
    unknown: input.unknown ?? [],
    off,
    riding: (input.rides ?? []).filter((x) => kept.has(x.id)),
    carried: fl.carried.filter(keep),
    loads: fl.loads.filter(keep),
    points: fl.points,
    guides: fl.guides.filter(keep),
    supports: supports.filter(keep),
    feet, // (each foot's id and the place it stands under: { where, beam, z, by, distance? }, or { miss })
    joins: joins.filter((x) => beams.has(x.A.id)),
    cases: fl.cases,
    mixes: mixCases(fl.cases, onJoints), // (the cases, each pose in every mix of its joints' loads: what solves many designs takes)
    lasting: fl.lasting,
    lastingMixes: mixCases(
      fl.lasting,
      onJoints.filter((x) => !x.brief),
    ),
    poses,
    onJoints,
    stalls,
    // (what a sag after creep leaves out, in words: the pushes that last a moment, where there are any)
    briefLeftOut:
      stalls.length || onJoints.some((x) => x.brief)
        ? ' (a brief push, of a belt or a motor while it accelerates or stalls, is left out)'
        : '',
    // (what `mixes` leaves out, in words, where a pose would take too many: what is worked out from them says so)
    mixesLeftOut: tooMany(onJoints)
      ? 'its joints carry too many loads to try every mix of the ways they can act: it is tried with them all one way ' +
        'and all the other only, so another mix may be worse'
      : '',
    together: input.together ?? { joints: [], how: null },
    down,
    nodes: mesh.nodes,
    nodeAt: mesh.nodeAt,
    guess,
    model,
    rigid: solveModel(mesh, supportMap, down, true),
    springs: mesh.springs, // (each join's spring: the join, the element at a's end and which end of it; cad's frame sizing rebuilds them)
    nodeLoads,
    summed: summedOf(fr, nodeLoads, model), // (cases, as sums of the loads solved once each: what solves many mixes takes)
    jointPushes: pushesOf, // (c) => each joint's load of case c alone, as { on, load }: frame.tip reads them, each either way
    briefPushes: (c) => pushesOf(c).filter((x) => x.on.brief), // (those of them that last a moment)
    nodeMasses: nodeMassesOf(fr),
    bays: mesh.bays,
    webs: mesh.webs,
    sheets: mesh.heldSheets,
    laid: mesh.laid,
    elements: mesh.elements,
    mountStation,
  };
}

// the downward movement of a node, and along a beam between two stations (the worst of the element stations there)
const sagAt = (r, node, down) => dot(r.displacements[node].slice(0, 3), down);

/**
 * A join's part in the drop of one load, from the frame's own solve (join.drop, and cad measured working back to the
 * spring): the load alone, its own weight left out (a dial set to 0 with the hook on and read with the mass hung), as
 * drawn, with the join's bending spring set to any figure. The joins in `together` take their spring from the same
 * rule, so a figure written back moves them too: each is set to the figure times its factor. Every other join's spring
 * is as it is. Null where the solve has no spring for the join or no node for the load.
 * @param {object} fm structuralModel's @param {number} index the join's index @param {object} load one of fm.loads
 * @param {Map<number, number>} [together] other joins' indices, each with its spring as a multiple of this join's
 * @returns {{ dropAt: (bending: number) => number, spring: number } | null} the drop in mm at the load's node, for a
 *   bending spring in N·mm/rad (Infinity: the join, and those with it, held rigid in bending), and the spring it has
 */
export function joinDropOf(fm, index, load, together = new Map()) {
  const factor = (p) => (p.x.j.index === index ? 1 : together.get(p.x.j.index)),
    mine = fm.springs.filter((p) => p.el && factor(p) > 0);
  if (!mine.some((p) => p.x.j.index === index) || !fm.cases.length) return null;
  const loads = fm.nodeLoads(fm.cases[0].values, load),
    node = loads[0]?.node;
  if (!node) return null;
  const dropAt = (bending) => {
    const model = {
      ...fm.model,
      elements: fm.model.elements.map((q) => {
        const sp = mine.filter((p) => p.el.id === q.id);
        if (!sp.length) return q;
        const ends = { ...q.ends };
        for (const p of sp) {
          const k = bending * factor(p);
          ends[p.end] = { ...ends[p.end], ry: k, rz: k };
        }
        return { ...q, ends };
      }),
    };
    return sagAt(solveFrame(model).statics({ loads, gravity: [0, 0, 0] }), node, fm.down);
  };
  return { dropAt, spring: mine.find((p) => p.x.j.index === index).x.k.bending };
}
function sagAlong(r, beam, from, to, down) {
  let most = -Infinity,
    where = from;
  for (const e of r.elements)
    if (e.of === beam.id)
      e.along.x.forEach((x, i) => {
        const z = (e._from ?? 0) + x,
          v = dot(e.along.d[i], down);
        if (z >= from - 1e-6 && z <= to + 1e-6 && v > most) {
          most = v;
          where = z;
        }
      });
  return { sag: most, z: where };
}

/**
 * Where a beam of a frame is held: each support on it, and each join's end on it (a's end, or where it lands on b) whose
 * other beam reaches a support without passing through this one, in mm from its end a, least first. A beam that only
 * hangs from it (a stub on a cantilever arm) is carried, not holding: it does not count, so the arm keeps its tip's whole
 * drop. @param {object} fm structuralModel's @param {object} beam one of fm.beams
 * @returns {number[]}
 */
export function heldAlong(fm, beam) {
  const grounded = new Set(fm.supports.map((x) => x.beam).filter((b) => b !== beam)),
    reaches = new Set(grounded),
    todo = [...grounded];
  while (todo.length) {
    const b = todo.pop();
    for (const x of fm.joins)
      for (const [p, q] of [
        [x.A, x.B],
        [x.B, x.A],
      ])
        if (p === b && q !== beam && !reaches.has(q)) {
          reaches.add(q);
          todo.push(q);
        }
  }
  const joined = (holding) =>
    fm.joins.flatMap((x) => [
      ...(x.A === beam && (!holding || reaches.has(x.B)) ? [x.za] : []),
      ...(x.B === beam && (!holding || reaches.has(x.A)) ? [x.zb] : []),
    ]);
  const own = fm.supports.filter((x) => x.beam === beam).map((x) => x.z),
    held = [...own, ...joined(true)],
    // held through nothing that reaches a support (a part on its own): every join, as before
    at = held.length ? held : joined(false);
  return [...new Set(at)].sort((p, q) => p - q);
}

// A beam's own sag along its length: its movement down, less the line through its movement where it is held first and
// last (or, held at one place, less that place's movement), so that a short beam hanging from a long rail is not
// failed for the rail's sag, and a cantilever is still held to its tip's drop. Held nowhere: its movement as it is.
function ownSagAlong(r, beam, held, down) {
  const pts = pointsAlong(r, beam);
  if (!pts.length) return { sag: -Infinity, z: 0 };
  const base = heldLine(pts, held);
  let most = -Infinity,
    where = 0;
  for (const p of pts) {
    const v = dot(sub(p.d, base(p.z)), down);
    if (v > most) {
      most = v;
      where = p.z;
    }
  }
  return { sag: most, z: where };
}
// a beam's movement at each station along it, and the line through it where the beam is held first and last
function pointsAlong(r, beam) {
  const pts = [];
  for (const e of r.elements)
    if (e.of === beam.id) e.along.x.forEach((x, i) => pts.push({ z: (e._from ?? 0) + x, d: e.along.d[i] }));
  return pts;
}
function heldLine(pts, held) {
  const near = (z) => pts.reduce((p, q) => (Math.abs(q.z - z) < Math.abs(p.z - z) ? q : p));
  const h0 = held.length ? near(held[0]) : null,
    h1 = held.length > 1 ? near(held.at(-1)) : h0;
  return (z) => {
    if (!h0) return [0, 0, 0];
    if (h1 === h0 || Math.abs(h1.z - h0.z) < 1e-9) return h0.d.slice(0, 3);
    const t = (z - h0.z) / (h1.z - h0.z);
    return [0, 1, 2].map((c) => h0.d[c] + (h1.d[c] - h0.d[c]) * t);
  };
}

// The frame check's readings of a sag, each two ways: `solved`, in one solve (a pose with no load on a joint, a stall),
// and `mixed`, the worst of every mix of the loads on joints in a pose solved load by load (check-senses.mjs), or that
// of the mix given
const nodeSag = (nodeOf, down) => ({
  solved: (res, values) => ({ sag: sagAt(res, nodeOf(values), down) }),
  mixed: (r, which, mix) => {
    const read = (res) => sagAt(res, nodeOf(r.values), down);
    if (mix) return { sag: inMix(read(r.senses[which].base), r.senses[which].each.map(read), mix) };
    const w = worstOf(r, read, { rigid: which === 'rigid', does: SAGS });
    return { sag: w.value, mix: w.mix, joints: w.joints };
  },
});
const alongSag = (beam, { from, to, line }, solved, down) => ({
  solved,
  mixed: (r, which, mix) => {
    const { ons, groups } = r.senses,
      w = worstSagAlong(r.senses[which], groups, { beam, from, to, down, line, mix });
    return { sag: w.sag, z: w.z, mix: w.mix, joints: jointsIn(ons, w.mix, w.parts, w.base) };
  },
});
const SAGS = 'sags it most';
// where a figure was found: the case, and for a pose with loads on joints its pose by name, the mix in words (`said`)
// and the joints whose loads make the figure
const foundIn = (r, joints = [], does = '') => {
  const pose = r.senses?.pose ?? r.case.label;
  return { ...r.case, label: pose, said: mixSaid(pose, joints, does), joints, values: r.values, alone: r.alone };
};
const jointRefs = (c) => (c?.joints?.length ? { joints: c.joints } : {});

/**
 * What the frame's checks are held to, beyond the frame itself (each optional):
 * - limit: the sag allowed in mm at every load, point and beam (the cad command's frame.limit), in place of a beam's
 *   span over frame.sag
 * - accuracy: the sag allowed at a load or point, and the sway racked, where no limit is given (a task's accuracy)
 * - rack: { load, limit }, the side push in N frame.rack and frame.tip push the top with (frame.push where not given)
 *   and the sway allowed in mm (the frame's height over frame.sway where not given)
 * - excites: what the machine shakes the frame at, each { kind: 'step' | 'move', what, Hz, from } (frame.frequency;
 *   none: an info)
 * @typedef {{ limit?: number, accuracy?: number, rack?: { load?: number, limit?: number },
 *   excites?: { kind: 'step' | 'move', what: string, Hz: number, from: string }[] }} FrameOptions
 */

/**
 * frame.solve (what the frame's model holds and what it leaves out), frame.deflection, frame.stress, frame.buckling,
 * frame.tip, frame.rack and frame.frequency on a frame model (structuralModel's), each said through `f`.
 * @param {object} fm structuralModel's @param {(level: string, text: string, card: string | null, extra?: object) => void} f
 *   the findings' sink: each finding's level, words, the card a fault goes on (null for none), and its code, values,
 *   refs and place @param {FrameOptions} [options]
 * @returns {{ model: object, results: object[], pushes: object[], guideSag: Map<string, { sag: number, rigid: number,
 *   pose: string, restsOn: string, beam: string }>, said: object } | null} the solve, the side push's reactions at the
 *   supports, each rail guide's beam sag (by the guide's id) for a guide's error budget, and what the checks rest on
 *   (`said`: results, limitFor, sagAt, sagAlong, stressIn, restsJoins, restsOn, margin, for checks of one's own on the
 *   same solve); null where the frame is not solved
 */
export function frameChecks(fm, f, options = {}) {
  if (!fm) return null;
  if (fm.empty) {
    if (fm.missing.length)
      f(
        'info',
        `the frame is not solved: ${fm.missing.join(', ')} ${fm.missing.length > 1 ? 'give' : 'gives'} no modulus, shear modulus or second moments`,
        null,
        { code: 'frame.solve', refs: { beams: fm.missing } },
      );
    return null;
  }
  const solved = solveAll(fm);
  if (solved.error) {
    const guessed = fm.supports.every((x) => x.why.startsWith('a lowest end'));
    f(
      guessed ? 'info' : 'warn',
      `the frame is not solved: ${solved.error}. Its supports: ` +
        `${fm.supports.map((x) => `${x.where} (${x.why})`).join(', ') || 'none'}` +
        `${guessed ? '. Say where it is held: "frame": { "supports": { "z1.a": "pinned" } }, or fit its feet' : ''}`,
      guessed ? null : 'frame: not solved',
      { code: 'frame.solve', refs: { supports: fm.supports.map((x) => x.where), code: solved.code } },
    );
    return null;
  }
  const { results } = solved,
    // (a pose with loads on joints is two of the results, all one way and all the other: it is read once, in any mix)
    posed = results.filter((r) => !(r.senses && r.case.push < 0)),
    down = fm.down,
    margin = FRAME_CHECK.margin.value,
    held = solved.loose ?? [];
  // how it moves there, in words: the frame tipping over along y, a beam spinning on its axis
  const heldHow = howFree(fm, solved.mechanisms),
    heldSaid = howSaid(heldHow);
  // what the joins rest on, counted by kind
  const kinds = new Map();
  for (const x of fm.joins) {
    const key = `${x.j.kind}${x.j.fitting ? ` (${x.j.fitting})` : ''}: ${restsWord(x.k)}`;
    kinds.set(key, (kinds.get(key) ?? 0) + 1);
  }
  const estimates = fm.joins.filter((x) => !(x.k.measured?.bending && x.k.measured?.twist)).length;
  const restsJoins = fm.joins.length
    ? `${fm.joins.length} join${fm.joins.length > 1 ? 's' : ''}' springs (${[...kinds].map(([k, n]) => `${n} ${k}`).join('; ')})`
    : 'no joins';
  // what every figure rests on: the joins' springs are an estimate while any is, whether or not they move a figure
  const restsOn = estimates ? 'estimate' : fm.joins.length ? 'measured' : 'beams';
  const rests = fm.joins.map((x) => ({
    join: x.j.index,
    kind: x.j.kind,
    bending: x.k.bending,
    twist: x.k.twist,
    value: restsWord(x.k),
  }));
  // supports guessed and changed from pinned (fm.guess): the solve warns, and racking, buckling and the modes say they rest on it
  const guess = fm.guess;
  const posts = guess ? guess.supports.filter((x) => x.how === 'fixed').map((x) => x.where) : [],
    lying = guess ? guess.supports.filter((x) => x.how !== 'fixed').map((x) => x.where) : [];
  const guessHeld = [
    posts.length
      ? `${andList(posts)} fixed, standing on ${posts.length > 1 ? 'their end faces' : 'its end face'}`
      : null,
    lying.length
      ? `${andList(lying)} resting, held from twisting as ${lying.length > 1 ? 'ends of beams' : 'an end of a beam'} lying on its face`
      : null,
  ]
    .filter(Boolean)
    .join(', and ');
  const guessHow = guess ? howFree(fm, guess.ways) : [],
    guessSaid = howSaid(guessHow);
  // supports guessed at the lowest ends and left pinned: nothing in the assembly says the frame stands there
  const pinnedGuess = fm.supports.filter((x) => x.why === 'a lowest end').map((x) => x.where),
    guessedOnly = fm.supports.length > 0 && fm.supports.every((x) => x.why.startsWith('a lowest end'));
  if (guess) {
    const said = f;
    f = (level, text, card, extra = {}) =>
      ['frame.rack', 'frame.buckling', 'frame.frequency'].includes(extra.code)
        ? said(
            level,
            `${text}. This rests on supports guessed, not given: ${guessHeld}, where on pinned feet nothing would hold it: ${guessSaid}`,
            card,
            { ...extra, refs: { ...extra.refs, guessed: guess.supports.map((x) => x.where) } },
          )
        : said(level, text, card, extra);
  }
  f(
    guessedOnly ? 'warn' : 'info',
    solveText(fm, {
      restsJoins,
      estimates,
      held: held.length > 0,
      heldSaid,
      guess: !!guess,
      guessSaid,
      guessHeld,
      pinnedGuess,
      guessedOnly,
    }),
    guessedOnly ? 'frame: supports guessed' : null,
    {
      code: 'frame.solve',
      values: {
        beams: fm.beams.size,
        nodes: Object.keys(fm.nodes).length,
        cases: fm.cases.length,
        poses: fm.poses.length,
        joins: fm.joins.length,
        estimates,
      },
      refs: {
        supports: fm.supports.map((x) => x.where),
        ...(guess
          ? {
              guessed: [...guess.supports.map((x) => x.where), ...pinnedGuess],
              free: guess.free,
              how: guessHow.map((h) => h.says),
            }
          : guessedOnly
            ? { guessed: pinnedGuess }
            : {}),
        left: fm.left,
        off: fm.off,
        onJoints: fm.onJoints.map((x) => ({
          joint: x.joint.id,
          value: r3(x.value),
          unit: x.unit,
          beam: x.mount.beam.id,
          note: x.note,
          ...(x.brief ? { brief: true } : {}),
        })),
        stalls: fm.stalls.map((x) => ({
          joint: x.joint.id,
          motor: x.motor,
          end: r3(x.end),
          value: r3(x.value),
          unit: x.unit,
          hold: r3(x.hold),
          stop: x.mount.beam.id,
          mount: x.motorMount.beam.id,
        })),
        together: fm.together,
        held,
        ...(held.length ? { how: heldHow.map((h) => h.says) } : {}),
        laid: fm.laid.map((p) => ({ id: p.id, kg: r3(p.kg), beams: p.beams })),
        riding: fm.riding.map((x) => ({ ...x, kg: r3(x.kg) })),
        loose: fm.loose,
        rests,
      },
    },
  );

  // ---- frame.deflection: each load's point, each named point, every guide ----
  // A beam drawn printed creeps under a load it holds for months: the frame solved again, with the joins' springs, its
  // printed beams bending as if at their creep share of their modulus (PRINTED_DEFAULTS.creep_modulus, an estimate),
  // under the loads that last: a push of a moment (a belt's or a motor's while it accelerates, a stall) creeps nothing
  const crept = creptOf(fm);
  // the worst of a reading (nodeSag, alongSag) over every pose, each load on a joint the way that sags it most, and the
  // stalls; with the joins rigid, the figure in the same case
  const worst = (read) => {
    let w = null,
      long = null;
    for (const r of posed) {
      const v = r.senses ? read.mixed(r, 'spring') : read.solved(r.spring, r.values);
      if (w && !(v.sag > w.sag)) continue;
      const v0 = r.senses ? read.mixed(r, 'rigid', v.mix) : read.solved(r.rigid, r.values);
      w = { sag: v.sag, z: v.z, rigid: v0.sag, case: foundIn(r, v.joints, SAGS) };
    }
    for (const r of crept?.results ?? []) {
      const v = r.senses ? read.mixed(r, 'spring') : read.solved(r.spring, r.values);
      if (!long || v.sag > long.sag) long = { sag: v.sag, z: v.z, case: foundIn(r, v.joints, SAGS) };
    }
    if (w && long) w.creep = long;
    return w;
  };
  const limitFor = (b, own) => {
    if (own) return { value: own.value, from: `${own.from}` };
    if (options.limit != null) return { value: options.limit, from: "the assembly's frame.limit" };
    if (options.accuracy != null) return { value: options.accuracy, from: "the task's accuracy" };
    return {
      value: b.L / FRAME_CHECK.sag.value,
      from: `${b.id}'s span, ${n3(b.L, 1)} mm, over ${FRAME_CHECK.sag.value} (frame.sag)`,
    };
  };
  const report = (what, where, b, w, own, alone, P) => {
    // held to the worse of its sag now and after creep, where a beam of the frame is printed
    const long = w.creep && w.creep.sag > w.sag ? w.creep : null,
      sagHeld = long ? long.sag : w.sag;
    const lim = limitFor(b, own),
      level = sagHeld > lim.value ? 'fail' : 'pass',
      soft = estimates && w.sag > w.rigid * 1.001;
    const creepSaid = long
      ? `; after creep (estimate): ${sagN(long.sag)} mm` +
        `${fm.cases.length > 1 && long.case.said !== w.case.said ? `, worst ${long.case.said}` : ''}` +
        `, ${crept.said} under a load held for months (PRINTED_DEFAULTS.creep_modulus, a working ` +
        `figure with no long test behind it), held to the limit as the worse`
      : '';
    const text =
      `${what} sags ${sagN(w.sag)} mm${fm.cases.length > 1 ? `, worst ${w.case.said}` : ''}, ` +
      `with the joins' springs; ${sagN(w.rigid)} mm with the joins rigid` +
      `${alone ? ` (of these, ${sagN(alone.sag)} and ${sagN(alone.rigid)} mm from ${alone.what} alone)` : ''}` +
      `${creepSaid}. ` +
      `${soft ? `The first rests on ${restsJoins}, so the true sag lies near it, and the rigid figure is the least it can be` : `It rests on ${restsJoins}`}` +
      `: against ${n3(lim.value)} mm, ${lim.from}` +
      `${level === 'fail' ? `: ${n3(sagHeld / lim.value, 2)} times over${long ? ' after creep' : ''}. Stiffen the beam (a deeper profile), shorten its span, or stiffen its joins` : ''}`;
    f(level, text, level === 'fail' ? `${where}: sags ${n3(sagHeld, 2)} mm${long ? ' after creep' : ''}` : null, {
      code: 'frame.deflection',
      at: r4(P),
      values: {
        sag: sagR(w.sag),
        rigid: sagR(w.rigid),
        limit: r3(lim.value),
        ...(alone ? { alone: sagR(alone.sag), aloneRigid: sagR(alone.rigid) } : {}),
        ...(w.creep ? { creep: sagR(w.creep.sag) } : {}),
      },
      refs: {
        beam: b.id,
        where,
        pose: w.case.label,
        ...jointRefs(w.case),
        limit: lim.from,
        rests,
        restsOn,
        ...(w.creep ? { creep: crept.refs } : {}),
      },
    });
  };
  for (const l of fm.loads) {
    const b = l.beam ?? l.mount.beam,
      zOf = (values) => (l.beam ? l.z : fm.mountStation(l.mount, values));
    const w = worst(nodeSag((values) => fm.nodeAt(b, zOf(values)), down));
    const one = w.case.alone?.get(l);
    report(
      `${b.id} at ${l.where}`,
      l.where,
      b,
      w,
      null,
      one ? { ...one, what: `the ${n3(l.kg, 3)} kg there` } : null,
      fm.nodes[fm.nodeAt(b, zOf(w.case.values))],
    );
  }
  for (const p of fm.points) {
    const n = fm.nodeAt(p.beam, p.z),
      w = worst(nodeSag(() => n, down));
    report(`${p.beam.id} at ${p.where}`, p.where, p.beam, w, null, null, fm.nodes[n]);
  }
  // each rail guide's beam sag, kept for the error budget (guide.budget and the task's terms, lib/task.mjs frameTerms):
  // returned, not written on the assembly, so the checks that read it are handed it (#471)
  const guideSag = new Map();
  for (const g of fm.guides) {
    const w = worst(alongSag(g.beam, g, (res) => sagAlong(res, g.beam, g.from, g.to, down), down)),
      own = g.tolerance
        ? {
            value: g.tolerance.value,
            from: `the rail's own parallelism over its length (${g.tolerance.note ?? g.tolerance.term})`,
          }
        : null;
    report(
      `${g.beam.id} under guide ${g.id}, between ${n3(g.from, 1)} and ${n3(g.to, 1)} mm`,
      `${g.id}`,
      g.beam,
      w,
      own,
      null,
      add(g.beam.A, scale(g.beam.u, w.z)),
    );
    guideSag.set(g.id, {
      sag: sagR(w.sag),
      rigid: sagR(w.rigid),
      pose: w.case.label,
      restsOn,
      beam: g.beam.id,
    });
  }
  // every beam's own sag, the worst along its length (each element's stations, not its nodes alone), held to its span
  // over frame.sag (or the assembly's frame.limit, where given; never the task's accuracy, which is the tool's): a long
  // rail that carries nothing but itself is held too. Its own sag is its bending, from the line through where it is held
  // (ownSagAlong), not the movement of what carries it. Each beam over its limit fails; where none is, the one nearest
  // its limit is said as the pass
  const spans = [];
  for (const b of fm.beams.values()) {
    const holds = heldAlong(fm, b),
      line = (res) => {
        const at = heldLine(pointsAlong(res, b), holds);
        return (z) => dot(at(z), down);
      },
      w = worst(alongSag(b, { from: 0, to: b.L, line }, (res) => ownSagAlong(res, b, holds, down), down));
    if (!w || !Number.isFinite(w.sag)) continue;
    const own =
        options.limit != null
          ? { value: options.limit, from: "the assembly's frame.limit" }
          : {
              value: b.L / FRAME_CHECK.sag.value,
              from: `${b.id}'s span, ${n3(b.L, 1)} mm, over ${FRAME_CHECK.sag.value} (frame.sag)`,
            },
      kept = w.creep && w.creep.sag > w.sag ? w.creep.sag : w.sag;
    spans.push({ b, w, own, ratio: kept / own.value });
  }
  const spanOver = spans.filter((x) => x.ratio > 1),
    nearest = spans.reduce((p, q) => (!p || q.ratio > p.ratio ? q : p), null);
  for (const { b, w, own } of spanOver.length ? spanOver : nearest ? [nearest] : [])
    report(
      spanOver.length
        ? `${b.id} along its length (its own bending, from where it is held), at its worst ${n3(w.z, 1)} mm from its end a,`
        : `of the ${spans.length} beam${spans.length > 1 ? 's' : ''}, the nearest its limit is ` +
            `${b.id}: along its length (its own bending, from where it is held), at its worst ` +
            `${n3(w.z, 1)} mm from its end a, it`,
      `${b.id} along its length`,
      b,
      w,
      own,
      null,
      add(b.A, scale(b.u, w.z)),
    );

  // ---- frame.stress: the worst in each beam against its alloy; the moment at each join against its fitting ----
  // the largest stress in a beam over every pose, each load on a joint the way that stresses it most, and the stalls,
  // with the joins' springs and (rigid: true) with them rigid
  const stressIn = (b, { rigid = false } = {}) => {
    let w = null;
    for (const r of posed)
      for (const model of rigid ? ['spring', 'rigid'] : ['spring']) {
        const found = (joints) => ({ case: foundIn(r, joints, 'stresses it most'), model });
        if (r.senses) {
          const x = worstStress(r.senses[model], r.senses.groups, b);
          if (x && (!w || x.peak > w.peak)) w = { ...x, ...found(jointsIn(r.senses.ons, x.mix, x.parts, x.base)) };
        } else
          for (const e of r[model].elements)
            if (e.of === b.id && e.stress && (!w || e.stress.peak > w.peak)) w = { ...e.stress, ...found([]), e };
      }
    return w;
  };
  const beamRows = [];
  for (const b of fm.beams.values()) {
    const w = stressIn(b, { rigid: true });
    if (!w) continue;
    const m = b.strength ? b.strength / w.peak : Infinity;
    beamRows.push({ b, w, margin: m });
  }
  for (const { b, w, margin: m } of beamRows) {
    if (!b.strength) {
      f(
        'info',
        `${b.id}: ${n3(w.peak, 2)} MPa at worst, and ${b.alloy ?? 'its alloy'} gives no strength to check it against`,
        null,
        { code: 'frame.stress', values: { stress: r3(w.peak) }, refs: { beam: b.id } },
      );
      continue;
    }
    const level = m < 1 ? 'fail' : m < margin ? 'warn' : 'pass';
    if (level === 'pass' && beamRows.length > 1) continue;
    const P = add(b.A, scale(b.u, (w.e._from ?? 0) + w.x));
    f(
      level,
      `${b.id}: ${n3(w.peak, 2)} MPa at worst (${n3(w.bending, 2)} of it bending), ` +
        `${w.model === 'rigid' ? 'with the joins rigid' : "with the joins' springs"}` +
        `${fm.cases.length > 1 ? `, ${w.case.said}` : ''}, against ${b.alloy}'s ${b.strength} ` +
        `MPa: ${n3(m, 1)} times under it` +
        `${level !== 'pass' ? `, where about ${margin} is wanted. A deeper profile or a shorter span` : ''}`,
      level === 'pass' ? null : `${b.id}: stress ${n3(m, 1)}×`,
      {
        code: 'frame.stress',
        at: r4(P),
        between: [r4(b.A), r4(add(b.A, scale(b.u, b.L)))],
        values: { stress: r3(w.peak), bending: r3(w.bending), strength: b.strength, margin: r3(m) },
        refs: {
          beam: b.id,
          pose: w.case.label,
          ...jointRefs(w.case),
          joins: w.model === 'rigid' ? 'rigid' : 'springs',
        },
      },
    );
  }
  const passing = beamRows.filter((x) => x.b.strength && x.margin >= margin);
  if (beamRows.length > 1 && passing.length) {
    const low = passing.reduce((p, q) => (q.margin < p.margin ? q : p));
    f(
      'pass',
      `${passing.length === beamRows.length ? 'every beam' : `${passing.length} beams`} stays ` +
        `under its alloy's strength with ${margin} times to spare: the most stressed is ${low.b.id}` +
        `, ${n3(low.w.peak, 2)} MPa against ${low.b.strength} MPa, ${n3(low.margin, 1)} times under`,
      null,
      {
        code: 'frame.stress',
        at: r4(add(low.b.A, scale(low.b.u, low.b.L / 2))),
        values: { stress: r3(low.w.peak), strength: low.b.strength, margin: r3(low.margin), beams: passing.length },
        refs: { beam: low.b.id, beams: passing.map((x) => x.b.id), ...jointRefs(low.w.case) },
      },
    );
  }
  const rated = [],
    unrated = [];
  for (const x of fm.joins) {
    let M = 0,
      T = 0,
      at = null;
    // (what the join carries in one solve: a's end six, where the join is)
    const sixOf = (res) => {
      const mine = res.elements.filter((q) => q.of === x.A.id),
        e = x.e === 'a' ? mine[0] : mine[mine.length - 1];
      return e && (x.e === 'a' ? e.ends.a : e.ends.b);
    };
    for (const r of posed)
      for (const model of ['spring', 'rigid']) {
        const s = r.senses?.[model],
          end = sixOf(s ? s.base : r[model]);
        if (!end) continue;
        const ends = s ? s.each.map(sixOf) : [],
          w = worstLength(
            [end[4], end[5]],
            ends.map((q) => [q[4], q[5]]),
            r.senses?.groups ?? [],
          );
        if (!at || w.value > M) {
          M = w.value;
          T = Math.abs(
            inMix(
              end[3],
              ends.map((q) => q[3]),
              w.mix,
            ),
          );
          const sizes = ends.map((q) => Math.hypot(q[4], q[5])),
            joints = s ? jointsIn(r.senses.ons, w.mix, sizes, Math.hypot(end[4], end[5])) : [];
          at = { case: foundIn(r, joints, 'bends it most'), model };
        }
      }
    const fit = x.j.fitted?.model,
      cap =
        fit?.load?.force && fit.margin && Array.isArray(fit.load.at)
          ? fit.load.force * Math.hypot(...fit.load.at) * fit.margin
          : null;
    (cap ? rated : unrated).push({
      x,
      M,
      T,
      at,
      fit,
      cap,
      margin: cap ? cap / (M || 1e-9) : null,
      P: fm.nodes[fm.nodeAt(x.A, x.za)],
      refs: { join: x.j.index, kind: x.j.kind, a: x.j.a, b: x.j.b, ...jointRefs(at?.case) },
    });
  }
  for (const q of rated) {
    const level = q.margin < 1 ? 'fail' : q.margin < margin ? 'warn' : 'pass';
    if (level === 'pass' && rated.length > 1) continue;
    f(
      level,
      `${q.x.j.label}: ${n3(q.M / 1000, 3)} N·m bending at ${q.x.A.id}'s end ${q.x.e} (` +
        `${q.at.model === 'rigid' ? 'joins rigid' : "joins' springs"}` +
        `${fm.cases.length > 1 ? `, ${q.at.case.said}` : ''}), against about ` +
        `${n3(q.cap / 1000, 2)} N·m ${q.x.j.fitted.item} takes: its ${q.fit.load.force} N at ` +
        `${n3(Math.hypot(...q.fit.load.at), 1)} mm from the corner, ${n3(q.fit.margin, 1)} times ` +
        `under its plastic's strength by finite elements, scaled as the load grows: ` +
        `${n3(q.margin, 1)} times under it` +
        `${level !== 'pass' ? `, where about ${margin} is wanted. A larger design load on the join ("load") sizes a stouter fitting` : ''}`,
      level === 'pass' ? null : `${q.x.j.label}: ${n3(q.margin, 1)}×`,
      {
        code: 'frame.stress',
        at: r4(q.P),
        values: { moment: r3(q.M), twist: r3(q.T), strength: r3(q.cap), margin: r3(q.margin) },
        refs: { ...q.refs, item: q.x.j.fitted.item },
      },
    );
  }
  const okRated = rated.filter((q) => q.margin >= margin);
  if (rated.length > 1 && okRated.length) {
    const low = okRated.reduce((p, q) => (q.margin < p.margin ? q : p));
    f(
      'pass',
      `${okRated.length} joins with printed fittings each take their moment with ${margin} times ` +
        `to spare: the nearest is ${low.x.j.label}, ${n3(low.M / 1000, 3)} N·m against about ` +
        `${n3(low.cap / 1000, 2)} N·m, ${n3(low.margin, 1)} times under`,
      null,
      {
        code: 'frame.stress',
        at: r4(low.P),
        values: { moment: r3(low.M), strength: r3(low.cap), margin: r3(low.margin), joins: okRated.length },
        refs: { ...low.refs, item: low.x.j.fitted.item },
      },
    );
  }
  if (unrated.length) {
    const most = unrated.reduce((p, q) => (q.M > p.M ? q : p)),
      kindsOf = [...new Set(unrated.map((q) => q.x.j.kind))];
    f(
      'info',
      `${unrated.length} join${unrated.length > 1 ? 's' : ''} (${kindsOf.join(', ')}) ha` +
        `${unrated.length > 1 ? 've' : 's'} no strength in the kit to check against: the largest ` +
        `moment is ${n3(most.M / 1000, 3)} N·m bending and ${n3(most.T / 1000, 3)} N·m twist at ` +
        `${most.x.j.label}${most.at?.case.joints.length ? `, ${most.at.case.said}` : ''}`,
      null,
      {
        code: 'frame.stress',
        at: r4(most.P),
        values: { moment: r3(most.M), twist: r3(most.T), joins: unrated.length },
        refs: { ...most.refs, moments: unrated.map((q) => ({ join: q.x.j.index, moment: r3(q.M), twist: r3(q.T) })) },
      },
    );
  }
  // ---- frame.buckling: each beam in compression against Euler's load, and the frame's own first factor ----
  const squeezed = [];
  for (const b of fm.beams.values()) {
    let N = 0,
      w = null;
    for (const r of posed)
      for (const rigid of [false, true])
        r.spring.elements.forEach((e, i) => {
          if (e.of !== b.id) return;
          const x = worstOf(r, (res) => -res.elements[i].axial, { rigid });
          if (!(-x.value < N)) return;
          N = -x.value;
          w = foundIn(r, x.joints, 'squeezes it most');
        });
    if (N >= 0) continue;
    const I = Math.min(b.section.Iy, b.section.Iz),
      Pcr = (Math.PI ** 2 * b.E * I) / (FRAME_CHECK.euler.value * b.L) ** 2;
    squeezed.push({ b, N: -N, Pcr, margin: Pcr / -N, case: w });
  }
  for (const q of squeezed) {
    const level = q.margin < 1 ? 'fail' : q.margin < margin ? 'warn' : 'pass';
    if (level === 'pass' && squeezed.length > 1) continue;
    f(
      level,
      `${q.b.id}: ${n3(q.N, 2)} N along it in compression, against ${n3(q.Pcr, 0)} N it buckles at with both ends pinned (Euler, ${n3(q.b.L, 1)} mm): ${n3(q.margin, 1)} times under it${q.case?.joints.length ? ` (${q.case.said})` : ''}`,
      level === 'pass' ? null : `${q.b.id}: buckles ${n3(q.margin, 1)}×`,
      {
        code: 'frame.buckling',
        at: r4(add(q.b.A, scale(q.b.u, q.b.L / 2))),
        between: [r4(q.b.A), r4(add(q.b.A, scale(q.b.u, q.b.L)))],
        values: { compression: r3(q.N), euler: r3(q.Pcr), margin: r3(q.margin) },
        refs: { beam: q.b.id, pose: q.case?.label, ...jointRefs(q.case) },
      },
    );
  }
  const okSq = squeezed.filter((q) => q.margin >= margin);
  if (squeezed.length > 1 && okSq.length) {
    const low = okSq.reduce((p, q) => (q.margin < p.margin ? q : p));
    f(
      'pass',
      `${okSq.length} beam${okSq.length > 1 ? 's are' : ' is'} in compression, each far under ` +
        `its buckling load with both ends pinned: the nearest is ${low.b.id}, ${n3(low.N, 2)} N ` +
        `against ${n3(low.Pcr, 0)} N, ${n3(low.margin, 1)} times under`,
      null,
      {
        code: 'frame.buckling',
        at: r4(add(low.b.A, scale(low.b.u, low.b.L / 2))),
        values: { compression: r3(low.N), euler: r3(low.Pcr), margin: r3(low.margin), beams: okSq.length },
        refs: { beam: low.b.id, ...jointRefs(low.case) },
      },
    );
  }
  try {
    const { fine, bk, mix, joints, least } = drawnBuckling(fm, results[0]),
      factor = bk.factors[0],
      rests = bk.rests ?? [];
    const shape = bk.modes[0].shape,
      lead = Object.entries(shape).reduce((p, q) =>
        Math.hypot(...q[1].slice(0, 3)) > Math.hypot(...p[1].slice(0, 3)) ? q : p,
      ),
      beam = lead[0].split(/[.@#/]/)[0];
    const listed = (ls) =>
      [...ls.reduce((m, l) => m.set(l.node, [...(m.get(l.node) ?? []), l.freedom]), new Map())]
        .map(([n, fr]) => `${n} (${fr.join(', ')})`)
        .join(', ');
    if (bk.tipped) {
      // nothing holds the frame where it is free, and its loads as drawn lean it further that way: it tips over before anything buckles
      const how = howFree(fm, waysAt(fine, bk.tipped));
      f(
        'fail',
        `the whole frame tips over under its load as drawn${mix} before anything buckles: nothing holds ` +
          `it one way, ${how.length ? howSaid(how) : `free at ${listed(bk.tipped)}`}, and its ` +
          `squeezed beams lean it further that way, ${beam} moving most. Its buckling factor is 0. ` +
          `Hold it with "frame": { "supports" } fixed, brace it out of its plane, or join it into a box`,
        'frame tips over',
        {
          code: 'frame.buckling',
          at: r4(fm.nodes[lead[0]] ?? fm.nodes[Object.keys(fm.nodes)[0]]),
          values: { factor: 0 },
          refs: { beam, restsOn, ...jointRefs({ joints }), tipped: bk.tipped, how: how.map((h) => h.says) },
        },
      );
    } else {
      // (`least`: where not every mix of the joints' loads could be ruled out, the least any may come to. Where nothing
      // bounds them the frame is not shown to hold, nor to be near it: said for information)
      // (`hung`: the loads hold the frame up one way by less than the forces along its beams tell, so that its factor may
      // be under the margin though the one found is not: not shown to hold)
      const near = factor < margin,
        hung = !near && bk.least < margin,
        unbounded = least != null && least < margin,
        maybe = hung || unbounded,
        lowest = Math.min(hung ? bk.least : Infinity, unbounded ? least : Infinity),
        level = factor < 1 ? 'fail' : near || maybe ? 'warn' : least === null ? 'info' : 'pass';
      const others =
        least === null
          ? ', and the others could not be bounded, so one of them may be worse'
          : `, and none comes to less than ${n3(least ?? factor, 1)} times${unbounded && !near ? `, where about ${margin} is wanted` : ''}`;
      f(
        level,
        `the whole frame, with the joins' springs, buckles first at ` +
          `${n3(factor, 1)} times its load as drawn${mix}, ${beam} moving most: ` +
          `${near ? 'too near it: brace it, or a stiffer profile' : hung ? 'not shown to be far from it' : 'far from it'} ` +
          `(rests on ${restsJoins})` +
          `${least === undefined ? '' : `. Its joints have too many loads to try every mix of ways they can act: this is the worst found${others}`}` +
          `${rests.length ? `. Nothing holds it at ${listed(rests)} but its loads, which pull it back as a hanging frame's do, and it is judged as it swings there` : ''}` +
          `${hung ? `: they hold it up by less than the forces along its beams tell, so it may buckle at ${n3(bk.least, 1)} times its load, where about ${margin} is wanted. Hold it there with "frame": { "supports" } (one more, or a pinned one made fixed) and check again` : ''}`,
        near ? `frame buckles at ${n3(factor, 1)}×` : maybe ? `frame may buckle at ${n3(lowest, 1)}×` : null,
        {
          code: 'frame.buckling',
          at: r4(fm.nodes[lead[0]] ?? fm.nodes[Object.keys(fm.nodes)[0]]),
          values: {
            factor: r3(factor),
            ...(hung || least != null ? { least: r3(Math.min(lowest, least ?? Infinity)) } : {}),
          },
          refs: { beam, restsOn, ...jointRefs({ joints }), ...(rests.length ? { rests } : {}) },
        },
      );
    }
  } catch (e) {
    rethrowUnloaded(e);
    if (e.code !== 'fea.frame.compression')
      f('info', `the frame's own buckling factor is not found: ${e.message}`, null, { code: 'frame.buckling' });
  }
  // ---- frame.tip: whether it tips over on its feet, under its weight and under frame.rack's push (check-tip.mjs) ----
  let tip = null;
  try {
    const rk = rackOf(fm, options);
    tip = tipOf(fm, results, rk, sideways(down));
    tipCheck(tip, rk, f);
  } catch (e) {
    rethrowUnloaded(e);
    f('info', `whether the frame tips over is not found: ${e.message}`, null, { code: 'frame.tip' });
  }
  let pushes = [];
  try {
    pushes = pushReactions(fm, rackOf(fm, options), tip);
  } catch (failed) {
    rethrowUnloaded(failed);
    // (the push is not solved: the feet are judged at the load cases alone, as frame.rack says why)
  }
  try {
    rackCheck(fm, f, { restsJoins, restsOn, tip, options });
  } catch (e) {
    rethrowUnloaded(e);
    f('info', `the frame's racking is not found: ${e.message}`, null, { code: 'frame.rack' });
  }
  try {
    frequencyCheck(fm, f, { restsJoins, restsOn, heldSaid, excites: options.excites ?? [] });
  } catch (e) {
    rethrowUnloaded(e);
    f('info', `the frame's modes are not found: ${e.message}`, null, { code: 'frame.frequency' });
  }
  const said = { results, limitFor, sagAt, sagAlong, stressIn, restsJoins, restsOn, margin };
  return { model: fm, results, pushes, guideSag, said };
}

// The whole frame's first buckling factor under its load as drawn (each element in four, for the bow), each load on a
// joint the way that buckles it soonest: the frame cut so (`fine`), the solve (`bk`), the mix in words and its joints,
// and `least`, where the search ran out of solves before it could rule every other mix out, the least factor any of
// them may have (worstMix), or null where nothing bounds them
function drawnBuckling(fm, drawn) {
  const fine = solveFrame(subdivide(fm.model, 4));
  if (!drawn.senses) return { fine, bk: fine.buckling({ loads: drawn.loads, count: 1 }), mix: '', joints: [] };
  const { ons, groups, loads, spring } = drawn.senses;
  const turned = ({ i, k }) => ({
    ...loads.each[i],
    force: scale(loads.each[i].force, k),
    moment: scale(loads.each[i].moment, k),
  });
  let unsqueezed = null;
  const closeness = (o) => {
    try {
      const bk = fine.buckling({ ...o, count: 1 });
      return { bk, closeness: bk.tipped ? Infinity : 1 / (bk.least ?? bk.factors[0]) }; // (by the least it may be)
    } catch (e) {
      if (e.code !== 'fea.frame.compression') throw e;
      unsqueezed = e; // (nothing is squeezed: it never buckles)
      return { bk: null, closeness: 0 };
    }
  };
  const w = worstMix(
    groups,
    (mix) => closeness({ loads: [...loads.base, ...mix.map(turned)] }),
    (i, k) => closeness({ loads: [turned({ i, k })], gravity: [0, 0, 0] }).closeness,
  );
  if (!w.bk) throw unsqueezed;
  // (a load squeezes or pulls beams, or it has no part in this)
  const push = (res) => Math.max(...res.elements.map((e) => Math.abs(e.axial))),
    joints = jointsIn(ons, w.mix, spring.each.map(push), push(spring.base));
  return {
    fine,
    bk: w.bk,
    mix: mixSaid('', joints, 'buckles it soonest'),
    joints,
    ...(w.bound > w.closeness * (1 + 1e-9) ? { least: w.bound === Infinity ? null : 1 / w.bound } : {}),
  };
}

/**
 * What the side push frame.rack racks the frame with (and frame.tip tips it with: the same push) does to its supports:
 * each way across, the push alone at the top, shared among the top nodes as frame.rack shares it, solved with the
 * joins' springs and with them rigid. The reactions are linear in the push, so the push the other way gives the same
 * reactions with their signs turned, and a load case with the push gives the case's reactions plus these: footFindings
 * reads the feet's largest reaction over every case, unpushed and pushed each way. Where the push tips the frame over
 * (frame.tip fails it, or warns where it takes a brief push too), the solve still holds the lifting feet down, so the
 * figure on the feet that stay down is the least they carry as it goes over. A way the frame is free to move (nothing
 * holds it: frame.rack warns) is left out.
 * @param {object} fm structuralModel's model @param {ReturnType<typeof rackOf>} rk @param {object | null} tip tipOf's
 * @returns {{ name: string, F: number, loadFrom: string, tips: boolean, spring: object, rigid: object }[]}
 */
function pushReactions(fm, rk, tip) {
  if (!rk) return [];
  const out = [],
    fs = solveFrame(fm.model),
    fr = solveFrame(fm.rigid);
  for (const { dir, name } of sideways(fm.down)) {
    const loads = rk.top.map((n) => ({ node: n, force: scale(dir, rk.F / rk.top.length) }));
    let spring, rigid;
    try {
      spring = fs.statics({ loads, gravity: [0, 0, 0] });
      rigid = fr.statics({ loads, gravity: [0, 0, 0] });
    } catch (e) {
      rethrowUnloaded(e);
      if (e.code === 'fea.frame.mechanism') continue;
      throw e;
    }
    const { tips } = tipsWay(tip, name);
    out.push({ name, F: rk.F, loadFrom: rk.loadFrom, tips: tips != null && tips < rk.F, spring, rigid });
  }
  return out;
}

// the two directions across "down" a frame is racked in, each named by the world axis it is nearest
export function sideways(down) {
  const flat = (v) => sub(v, scale(down, dot(v, down))),
    x = flat([1, 0, 0]),
    e1 = Math.hypot(...x) > 0.5 ? unitv(x) : unitv(flat([0, 1, 0])),
    e2 = unitv(cross(down, e1));
  const name = (v) => {
    const k = [0, 1, 2].reduce((p, q) => (Math.abs(v[q]) > Math.abs(v[p]) ? q : p), 0);
    return `along ${'xyz'[k]}`;
  };
  return [e1, e2].map((v) => ({ dir: v, name: name(v) }));
}

// The panel a rack check tries in an open bay: a common sheet and thickness (both in SHEETS' stocked lists)
const RACK_PANEL = { sheet: 'acrylic', thickness: 3 };

// checkFrame's options, refused by name where a figure given is not a number above 0 (a limit of 0 gave "Infinity
// times over", and a push that is no number a racking that is not found)
function checkOptions(options) {
  if (!isObject(options))
    refused('options', `frame: checkFrame's options are { limit, accuracy, rack, excites } (got ${shown(options)})`);
  const above0 = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;
  const says = {
    limit: 'the sag allowed, in mm',
    accuracy: 'the sag and sway allowed where no limit is given, in mm',
    'rack.load': 'the side push at the top, in N',
    'rack.limit': 'the sway allowed under the side push, in mm',
  };
  if (options.rack != null && !isObject(options.rack))
    refused(
      'rack',
      `frame: rack is { load, limit }: the side push in N and the sway allowed in mm (got ${shown(options.rack)})`,
    );
  const given = {
    limit: options.limit,
    accuracy: options.accuracy,
    'rack.load': options.rack?.load,
    'rack.limit': options.rack?.limit,
  };
  for (const [k, x] of Object.entries(given))
    if (x != null && !above0(x)) refused(k, `frame: ${k} is ${says[k]}, a number above 0 (got ${shown(x)})`);
  if (options.excites != null && !Array.isArray(options.excites))
    refused('excites', `frame: excites is a list, each { kind, what, Hz, from } (got ${shown(options.excites)})`);
}

/**
 * A frame checked from plain data: structuralModel on the input, then frameChecks, each finding in the kit's finding shape
 * (level, text, code, values, refs, at, between, and card: the name of the card a fault is shown on, null for a pass
 * or a note). Refused, by an Error whose message starts "frame", as structuralModel refuses.
 * @param {object} input structuralModel's @param {FrameOptions} [options]
 * @returns {{ findings: import('./finding-type.mjs').Finding[], model: object, results: object[] | null,
 *   guideSag: Map<string, object> }} the findings, the model, each case's solve (null where the frame is not solved),
 *   and each guide's beam sag
 */
export function checkFrame(input, options = {}) {
  checkOptions(options);
  const model = structuralModel(input),
    findings = [];
  const f = (level, text, card, extra = {}) => findings.push({ level, text, card: card ?? null, ...extra });
  const solved = frameChecks(model, f, options);
  return { findings, model, results: solved?.results ?? null, guideSag: solved?.guideSag ?? new Map() };
}

/**
 * How a frame is racked: the side push (options.rack.load, else frame.push), the nodes at its top it is shared among
 * (its bays' top corners, else its highest nodes), its height above its supports, and the sway allowed
 * (options.rack.limit, options.accuracy, else its height over frame.sway). Null where it has no height to rack.
 * frame.rack and cad's sizing's racking limit both read it. @param {object} fm structuralModel's
 * @param {FrameOptions} [options]
 * @returns {{ F: number, loadFrom: string, top: string[], H: number, lim: { value: number, from: string } } | null}
 */
export function rackOf(fm, options = {}) {
  const opts = options.rack ?? {},
    F = opts.load != null ? opts.load : FRAME_CHECK.push.value,
    down = fm.down,
    height = (n) => -dot(fm.nodes[n], down);
  const feet = fm.supports.map((sp) => fm.nodeAt(sp.beam, sp.z)).filter(Boolean);
  const pool = fm.bays.length ? [...new Set(fm.bays.flatMap((b) => b.corners))] : Object.keys(fm.nodes),
    topH = Math.max(...pool.map(height)),
    top = pool.filter((n) => height(n) > topH - 1);
  const H = topH - Math.min(...feet.map(height));
  if (!(H > 1) || !top.length) return null;
  const lim =
    opts.limit != null
      ? { value: opts.limit, from: "the assembly's frame.rack.limit" }
      : options.accuracy != null
        ? { value: options.accuracy, from: "the task's accuracy" }
        : {
            value: H / FRAME_CHECK.sway.value,
            from: `its height, ${n3(H, 1)} mm, over ${FRAME_CHECK.sway.value} (frame.sway)`,
          };
  return { F, loadFrom: opts.load != null ? 'frame.rack.load' : `frame.push, an estimate`, top, H, lim };
}

/** How a frame moves where nothing holds it, in words (see howFree): for the sizing's racking limit. @param {object} fm @param {object[]} ways frame().mechanisms */
export const freeSaid = (fm, ways) => howSaid(howFree(fm, ways));

/**
 * frame.rack: each way across, a side push at the frame's top shared among its top corners, the sway it causes and the
 * stiffness that is; then each change the order names (gussets at a bay's corners, one diagonal brace, a panel), in the
 * best bay that way alone and in every open bay that way, each solved, with its gain; the cheapest that brings the sway
 * under the limit advised.
 */
function rackCheck(fm, f, { restsJoins, restsOn, tip, options: given }) {
  const rk = rackOf(fm, given);
  if (!rk) return;
  const { F, top, H, lim, loadFrom } = rk,
    down = fm.down;
  const swayOf = (model, dir) => {
    const r = solveFrame(model).statics({
      loads: top.map((n) => ({ node: n, force: scale(dir, F / top.length) })),
      gravity: [0, 0, 0],
    });
    return top.reduce((t, n) => t + dot(r.displacements[n].slice(0, 3), dir), 0) / top.length;
  };
  const base = fm.model,
    els = base.elements;
  // the changes, each as the model's elements with it made
  const brace = (bay) => {
    const lightest = bay.beams.map((id) => fm.beams.get(id)).reduce((p, q) => (q.section.Iy < p.section.Iy ? q : p));
    return [
      {
        id: `brace ${bay.name}`,
        a: bay.corners[0],
        b: bay.corners[2],
        section: lightest.section,
        material: { E: lightest.E, G: lightest.G, density: 0 },
        ends: { a: 'ball', b: 'ball' },
      },
    ];
  };
  const panel = (bay) => [webOf(bay, RACK_PANEL.sheet, RACK_PANEL.thickness, 0, bay.name).element];
  const gussetOn = (bays, list) =>
    list.map((q) => {
      if (!q.ends || q.of == null) return q;
      let ends = q.ends;
      for (const x of fm.joins) {
        const bay = bays.find((b) => b.beams.includes(x.A.id) && b.beams.includes(x.B.id));
        if (!bay || x.A.id !== q.of) continue;
        const key = x.e === 'a' ? 'a' : 'b',
          mine = list.filter((e) => e.of === x.A.id),
          el = x.e === 'a' ? mine[0] : mine[mine.length - 1];
        if (el !== q || !ends[key] || typeof ends[key] !== 'object') continue;
        const axis = Math.abs(dot(bay.n, x.A.top)) > 0.7 ? 'rz' : 'ry',
          g = joinStiffness('gusset', beamModelOf(x.A)).bending;
        ends = { ...ends, [key]: { ...ends[key], [axis]: ends[key][axis] + g } };
      }
      return ends === q.ends ? q : { ...q, ends };
    });
  const made = (kind, bays) => ({
    ...base,
    elements: kind === 'gusset' ? gussetOn(bays, els) : [...els, ...bays.flatMap(kind === 'brace' ? brace : panel)],
  });
  const what = {
    gusset: 'gussets at the corners of',
    brace: 'one diagonal brace in',
    panel: `a ${RACK_PANEL.thickness} mm ${RACK_PANEL.sheet} panel on`,
  };
  for (const { dir, name } of sideways(down)) {
    const { tips, lastingTips, tipSaid } = tipsWay(tip, name),
      // (the push that tips it standing free and, where only a brief push brings it that low, the one that does under
      // the loads that last: frame.tip)
      tipping = {
        tips: tips == null ? null : r3(tips),
        ...(lastingTips == null ? {} : { lastingTips: r3(lastingTips) }),
      };
    let sway, rigid;
    try {
      sway = swayOf(base, dir);
      rigid = swayOf(fm.rigid, dir);
    } catch (e) {
      rethrowUnloaded(e);
      if (e.code !== 'fea.frame.mechanism' || !e.driven) throw e;
      // a frame free to move this way (one plane on pinned feet, pushed across it): the push finds nothing to hold it
      const at = e.loose.map((l) => `${l.node} (${l.freedom})`).join(', '),
        how = howFree(fm, waysAt(solveFrame(base), e.loose));
      f(
        'warn',
        `racked ${name}: nothing holds the frame that way, ` +
          `${how.length ? howSaid(how) : `free at ${at}`}, so ${n3(F, 1)} N pushed at the top (` +
          `${loadFrom}) moves it with nothing resisting. Fix its feet ("frame": { "supports" } ` +
          `fixed), or join beams across it to make a bay that way and brace it`,
        `racks ${name}: nothing holds it`,
        {
          code: 'frame.rack',
          at: r4(fm.nodes[top[0]]),
          values: { load: r3(F), limit: r3(lim.value), height: r3(H), ...tipping },
          refs: {
            direction: name,
            dir: r4(dir),
            top,
            free: e.loose,
            how: how.map((h) => h.says),
            limit: lim.from,
            load: loadFrom,
            restsOn,
            advise: null,
          },
        },
      );
      continue;
    }
    const k = F / sway,
      k0 = F / rigid;
    const open = fm.bays.filter(
      (b, i) => Math.abs(dot(b.n, down)) < 0.1 && Math.abs(dot(b.n, dir)) < 0.1 && !fm.sheets.some((p) => p.bay === i),
    );
    const options = [];
    for (const kind of FRAME_CHECK.order.value) {
      if (!open.length) break;
      const one = open
        .map((b) => ({ bays: [b], sway: swayOf(made(kind, [b]), dir) }))
        .reduce((p, q) => (q.sway < p.sway ? q : p));
      options.push({ kind, ...one, every: false });
      if (open.length > 1) options.push({ kind, bays: open, sway: swayOf(made(kind, open), dir), every: true });
    }
    for (const o of options) {
      o.stiffness = F / o.sway;
      o.gain = sway / o.sway;
    }
    // open bays that hold the push by their joins' bending alone: a brace in each makes it many times stiffer
    const braced = options.find((o) => o.kind === 'brace' && (o.every || open.length === 1)),
      loose = braced && braced.gain >= 10;
    const over = sway > lim.value,
      singles = options.filter((o) => !o.every),
      pick = options
        .filter((o) => !o.every)
        .concat(options.filter((o) => o.every))
        .find((o) => o.sway <= lim.value);
    const say = (o) =>
      `${o.every ? `${what[o.kind].replace(/^one /, 'a ')} each of ${o.bays.map((b) => b.name).join(', ')}` : `${what[o.kind]} ${o.bays[0].name}`}`;
    // each change solved, the open bays all braced each way, and the cheapest that brings it under the limit
    const everyBay = options.some((o) => o.every)
      ? `; in every open bay ${name} (${open.length}): ` +
        options
          .filter((o) => o.every)
          .map((o) => `${o.kind}s ${n3(o.gain, 1)} times`)
          .join(', ')
      : '';
    const cheapest = !over
      ? 'It stands within the limit as it is'
      : pick
        ? `The cheapest that brings it under the limit: ${say(pick)}, ${n3(pick.sway)} mm`
        : 'None of these alone brings it under the limit: stiffer joins, a stiffer profile, or bracing and panels together';
    const changes = open.length
      ? `Solved with each change: ` +
        singles.map((o) => `${say(o)} makes it ${fig(o.stiffness)} N/mm (${n3(o.gain, 1)} times)`).join('; ') +
        `${everyBay}. ${cheapest}`
      : `There is no open bay of four joined beams ${name} to brace` +
        (over ? ': join beams round the sides to make one, then brace it' : '');
    const text =
      `racked ${name}: ${n3(F, 1)} N pushed at the top (${loadFrom}) sways it ${n3(sway)} mm ` +
      `with the joins' springs, ${fig(k)} N/mm` +
      `${loose ? ` (low: its open bays hold the push by their joins' bending alone)` : ''}; ` +
      `${n3(rigid)} mm, ${fig(k0)} N/mm, with the joins rigid. It rests on ${restsJoins}: ` +
      `against ${n3(lim.value)} mm, ${lim.from}` +
      `${over ? `, ${n3(sway / lim.value, 2)} times over` : ''}. ${changes}${tipSaid}`;
    f(over ? 'warn' : 'pass', text, over ? `racks ${name}: ${n3(sway, 2)} mm` : null, {
      code: 'frame.rack',
      at: r4(fm.nodes[top[0]]),
      values: {
        load: r3(F),
        sway: r3(sway),
        stiffness: r3(k),
        rigid: r3(rigid),
        rigidStiffness: r3(k0),
        limit: r3(lim.value),
        height: r3(H),
        ...tipping,
        options: options.map((o) => ({
          kind: o.kind,
          bays: o.bays.map((b) => b.name),
          every: o.every,
          sway: r3(o.sway),
          stiffness: r3(o.stiffness),
          gain: r3(o.gain),
        })),
      },
      refs: {
        direction: name,
        dir: r4(dir),
        top,
        low: !!loose,
        limit: lim.from,
        load: loadFrom,
        restsOn,
        advise: over && pick ? { kind: pick.kind, bays: pick.bays.map((b) => b.name) } : null,
        panels: fm.webs.map((w) => ({ id: w.id, sheet: w.sheet, clips: w.clips, rests: w.rests })),
      },
    });
  }
}

/**
 * frame.frequency: the frame's lowest modes in each pose, with its beams' own mass and every carried item's and load's
 * mass lumped where it is carried, against what the machine excites: each stepper's full-step rate at its working
 * speed (a mode near it rings while the motor runs at that speed), and the task's moves (a move ramping in t seconds
 * shakes the frame at about 1/t, and the lowest mode should stand twice that clear).
 */
function frequencyCheck(fm, f, { restsJoins, restsOn, heldSaid, excites }) {
  const solveIn = (model, values, count) =>
    solveFrame(subdivide({ ...model, masses: fm.nodeMasses(values) }, 4)).modes({ count });
  let worst = null;
  for (const c of fm.poses) {
    const r = solveIn(fm.model, c.values, 3);
    if (!worst || r.frequencies[0] < worst.r.frequencies[0]) worst = { c, r };
  }
  const hz = worst.r.frequencies,
    low = hz[0],
    rigid = solveIn(fm.rigid, worst.c.values, 1).frequencies[0];
  const shape = worst.r.modes[0].shape,
    lead = Object.entries(shape).reduce((p, q) =>
      Math.hypot(...q[1].slice(0, 3)) > Math.hypot(...p[1].slice(0, 3)) ? q : p,
    ),
    beam = lead[0].split(/[.@#/]/)[0];
  const carried = Object.values(fm.nodeMasses(worst.c.values)).reduce((t, x) => t + x, 0),
    own = [...fm.beams.values()].reduce((t, b) => t + b.grams / 1000, 0);
  const margin = FRAME_CHECK.margin.value,
    band = FRAME_CHECK.band.value;
  const moves = excites.filter((x) => x.kind === 'move'),
    steps = excites.filter((x) => x.kind === 'step');
  const need = moves.length ? Math.max(...moves.map((x) => x.Hz)) * margin : 0,
    near = steps
      .map((x) => ({
        ...x,
        modes: [...new Set(hz.filter((h) => Math.abs(h - x.Hz) <= band * x.Hz).map((h) => n3(h, 1)))],
      }))
      .filter((x) => x.modes.length);
  // a mode of 0 Hz is the frame moving where nothing holds it (fea's modes count a held freedom free): never a pass
  const free = worst.r.modes.filter((m) => m.free).length;
  const level0 = !excites.length
      ? 'info'
      : moves.length && low < need / margin
        ? 'fail'
        : low < need || near.length
          ? 'warn'
          : 'pass',
    level = free && (level0 === 'info' || level0 === 'pass') ? 'warn' : level0;
  const target = Math.max(need, ...near.map((x) => x.Hz * (1 + band)));
  const advice = free
    ? `. Hold it there with "frame": { "supports" } fixed, brace it, or join it into a box: then it has a mode to lift`
    : level === 'warn' || level === 'fail'
      ? `. To lift it to ${n3(target, 1)} Hz takes about ${n3((target / low) ** 2, 2)} times the ` +
        `stiffness where ${beam} moves (a deeper profile, a shorter span, stiffer joins or a ` +
        `brace), or as many times less mass moving with it`
      : '';
  // what the machine excites it with: a stepper's speeds the modes ring at, and the moves' frequency against the lowest
  const ringing = near.length
    ? `A mode within ${band * 100}% of ` +
      near
        .map((x) => `${x.what} (the mode${x.modes.length > 1 ? 's' : ''} at ${x.modes.join(' and ')} Hz)`)
        .join(', ') +
      ': it rings while the motor runs at that speed'
    : '';
  const against = !moves.length
    ? ''
    : low < need
      ? `under ${margin} times the moves' ${n3(need / margin, 1)} Hz`
      : `${n3(low / (need / margin), 1)} times over the moves' ${n3(need / margin, 1)} Hz, where ${margin} is wanted`;
  const excited = excites.length
    ? `The machine excites: ${excites.map((x) => `${x.what}, ${n3(x.Hz, 1)} Hz`).join('; ')}. ` +
      `${ringing}${near.length && moves.length ? '; ' : ''}${against}`
    : 'Nothing named excites it: no stepper drives a joint and the assembly has no task';
  const text =
    `the lowest mode is ${n3(low, 1)} Hz` +
    `${free ? `: nothing holds the frame one way${heldSaid ? `, ${heldSaid}` : ''}, so it moves that way with nothing resisting${free > 1 ? ` (${free} such modes)` : ''}` : ''}` +
    `${fm.poses.length > 1 ? `, worst ${worst.c.label}` : ''}, ${beam} moving most` +
    `${fm.joins.length ? `, with the joins' springs; ${n3(rigid, 1)} Hz with the joins rigid` : ''}. Its next: ` +
    `${hz
      .slice(1)
      .map((h) => `${n3(h, 1)} Hz`)
      .join(', ')}. With ` +
    `${n3(own, 3)} kg of beams and ${n3(carried, 3)} kg carried, each item's mass at the node ` +
    `it is carried at (its rotary inertia left out); it rests on ${restsJoins}. ${excited}${advice}`;
  f(level, text.replace(/\. $/, ''), level === 'warn' || level === 'fail' ? `frame mode ${n3(low, 1)} Hz` : null, {
    code: 'frame.frequency',
    at: r4(fm.nodes[lead[0]] ?? fm.nodes[Object.keys(fm.nodes)[0]]),
    values: {
      Hz: r3(low),
      rigid: r3(rigid),
      modes: hz.map(r3),
      ...(free ? { free } : {}),
      beams: r3(own),
      carried: r3(carried),
      ...(excites.length ? { excites: excites.map((x) => ({ what: x.what, Hz: r3(x.Hz), kind: x.kind })) } : {}),
    },
    refs: { pose: worst.c.label, beam, restsOn, excites: excites.map((x) => ({ what: x.what, from: x.from })) },
  });
}

/**
 * The frame's lowest mode for a check view: the subdivided model's elements as drawn and as the mode moves them, its
 * largest movement shown as a tenth of the frame's size, in the pose where it is lowest. Never part of the model.
 * @param {object | null} fm structuralModel's
 * @returns {{ Hz: number, pose: string, beam: string, lines: { id: string, a: number[], b: number[], da: number[], db: number[] }[], scale: number, label: string } | null}
 *   null where there is no frame or its modes are not found
 */
export function frameMode(fm) {
  if (!fm || fm.empty) return null;
  try {
    let worst = null;
    for (const c of fm.poses) {
      const m = subdivide({ ...fm.model, masses: fm.nodeMasses(c.values) }, 4),
        r = solveFrame(m).modes({ count: 1 });
      if (!worst || r.frequencies[0] < worst.r.frequencies[0]) worst = { c, r, m };
    }
    const shape = worst.r.modes[0].shape,
      pts = Object.values(worst.m.nodes),
      size = Math.max(...[0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])))),
      k = size / 10;
    const move = (n) => scale((shape[n] ?? [0, 0, 0]).slice(0, 3), k);
    const lines = worst.m.elements.map((e) => ({
      id: String(e.id),
      a: worst.m.nodes[e.a],
      b: worst.m.nodes[e.b],
      da: move(e.a),
      db: move(e.b),
    }));
    const lead = Object.entries(shape).reduce((p, q) =>
        Math.hypot(...q[1].slice(0, 3)) > Math.hypot(...p[1].slice(0, 3)) ? q : p,
      ),
      beam = lead[0].split(/[.@#/]/)[0];
    const Hz = worst.r.frequencies[0];
    return {
      Hz,
      pose: worst.c.label,
      beam,
      lines,
      scale: k,
      label: `lowest mode ${n3(Hz, 1)} Hz${fm.poses.length > 1 ? `, ${worst.c.label}` : ''}, ${beam} moving most; its movement drawn as a tenth of the frame's size (scaled)`,
    };
  } catch (failed) {
    rethrowUnloaded(failed);
    return null;
  }
}

/**
 * The mode as an animated SVG: the frame swinging through the mode's shape and back, seen from the front (x across, z
 * up) or another side, the frame as drawn faint behind. @param {ReturnType<typeof frameMode>} md @param {{ view?: 'front' | 'side' | 'top', title?: string }} [o] @returns {string}
 */
export function frameModeSvg(md, o = {}) {
  const [i, j] = o.view === 'side' ? [1, 2] : o.view === 'top' ? [0, 1] : [0, 2],
    all = md.lines.flatMap((l) => [l.a, l.b, add(l.a, l.da), add(l.b, l.db), sub(l.a, l.da), sub(l.b, l.db)]);
  const lo = [Math.min(...all.map((p) => p[i])), Math.min(...all.map((p) => p[j]))],
    hi = [Math.max(...all.map((p) => p[i])), Math.max(...all.map((p) => p[j]))];
  const W = 640,
    pad = 40,
    k = (W - 2 * pad) / Math.max(hi[0] - lo[0], hi[1] - lo[1], 1),
    H = Math.ceil((hi[1] - lo[1]) * k + 2 * pad + 56);
  const X = (p) => (pad + (p[i] - lo[0]) * k).toFixed(1),
    Y = (p) => (H - 56 - pad - (p[j] - lo[1]) * k).toFixed(1),
    pts = (a, b) => `${X(a)},${Y(a)} ${X(b)},${Y(b)}`;
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // (from one extreme: a viewer that shows no animation shows the mode at its largest)
  const swing = (l) =>
    [
      pts(add(l.a, l.da), add(l.b, l.db)),
      pts(l.a, l.b),
      pts(sub(l.a, l.da), sub(l.b, l.db)),
      pts(l.a, l.b),
      pts(add(l.a, l.da), add(l.b, l.db)),
    ].join(';');
  const stillLine = (l) =>
      `<polyline points="${pts(l.a, l.b)}" fill="none" stroke="#ddd" stroke-width="6" stroke-linecap="round"/>`,
    swingLine = (l) =>
      `<polyline points="${pts(add(l.a, l.da), add(l.b, l.db))}" fill="none" stroke="#2c6fbb" stroke-width="2" ` +
      `stroke-linecap="round"><animate attributeName="points" values="${swing(l)}" dur="1.6s" ` +
      'repeatCount="indefinite"/></polyline>',
    title = o.title ? `<text x="${pad}" y="${H - 40}" font-size="13" font-weight="600">${esc(o.title)}</text>` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ` +
      'font-family="system-ui, sans-serif">',
    '<rect width="100%" height="100%" fill="#fff"/>',
    md.lines.map(stillLine).join('\n'),
    md.lines.map(swingLine).join('\n'),
    title,
    `<text x="${pad}" y="${H - 23}" font-size="12">${esc(md.label)}</text>`,
    `<text x="${pad}" y="${H - 6}" font-size="11" fill="#666">grey: as drawn; blue: the mode, swinging (slowed down, ` +
      'scaled). A check view only, not the model</text>',
    '</svg>',
  ].join('\n');
}

// The frame after creep, where any beam is drawn printed: each printed beam's modulus at its creep share
// (PRINTED_DEFAULTS.creep_modulus, the share beamCreep takes), the joins' springs as they are, solved under the loads
// that last alone (fm.lasting). Null where no beam is printed or the solve fails.
function creptOf(fm) {
  const printed = [...fm.beams.values()].filter((b) => b.creep > 0);
  if (!printed.length) return null;
  const share = (b) => b.creep,
    model = {
      ...fm.model,
      materials: {
        ...fm.model.materials,
        ...Object.fromEntries(
          printed.map((b) => {
            const m = fm.model.materials[b.id];
            return [b.id, { ...m, E: m.E * share(b), G: m.G * share(b) }];
          }),
        ),
      },
    };
  let solver;
  try {
    solver = solveFrame(model);
  } catch (e) {
    rethrowUnloaded(e);
    // (a fault in the kit is thrown on, not taken for a frame it cannot solve)
    if (e instanceof TypeError || e instanceof ReferenceError) throw e;
    return null;
  }
  const out = [];
  for (const c of fm.lasting) {
    if (c.push < 0) continue; // (a pose with loads on joints is solved load by load, once for either way)
    const senses = c.push ? sensesOf(fm, c, { spring: solver }) : null;
    out.push({
      case: c,
      values: c.values,
      ...(senses ? { senses } : { spring: started(fm, solver.statics({ loads: fm.nodeLoads(c.values) })) }),
    });
  }
  const shares = [...new Set(printed.map(share))],
    ids = printed.map((b) => b.id);
  return {
    results: out,
    said:
      `${ids.join(', ')} printed bending as if at ${shares.join(' or ')} of ${ids.length > 1 ? 'their' : 'its'} modulus` +
      fm.briefLeftOut,
    refs: {
      beams: ids,
      share: shares.length === 1 ? shares[0] : shares,
      rule: 'PRINTED_DEFAULTS.creep_modulus',
      kind: 'estimate',
    },
  };
}

/**
 * The frame solved in every case, with the joins' springs and with them rigid, and as drawn each load alone (its sag
 * with nothing else on the frame); or why it is not solved. @param {object} fm structuralModel's
 * A pose with loads on its joints is two results, those loads all one way and all the other as the axes are written;
 * the figures of any mix of them are read from `senses`, its solve under the weights alone and each load alone (worstOf).
 * @returns {{ results: { case: object, loads: object[], spring: object, rigid: object, values: object, alone: Map<object, { sag: number, rigid: number }>, senses?: object }[], loose: object[], mechanisms: object[] } | { error: string, code?: string }}
 */
export function solveAll(fm) {
  let fs, fr, results;
  try {
    fs = solveFrame(fm.model);
    fr = solveFrame(fm.rigid);
  } catch (e) {
    rethrowUnloaded(e);
    return { error: e.message, code: e.code };
  }
  try {
    results = solveCases(fm, fs, fr);
  } catch (e) {
    rethrowUnloaded(e);
    if (e.code !== 'fea.frame.mechanism') throw e;
    return { error: e.message, code: e.code };
  }
  return { results, loose: fs.loose, mechanisms: fs.mechanisms };
}
// a solve with each element's start along its beam marked, for sagAlong and its like
function started(fm, res) {
  for (const e of res.elements)
    if (e.of != null) {
      const b = fm.beams.get(e.of),
        el = fm.model.elements.find((q) => q.id === e.id);
      e._from = dot(sub(fm.nodes[el.a], b.A), b.u);
    }
  return res;
}
// A case's pose solved under its weights (`base`) and under each load on a joint by itself (`each`, in the order of
// `ons`), with each of the solvers given: what every mix of the loads' senses is summed from (check-senses.mjs). Of a
// case of the loads that last, only those
function sensesOf(fm, c, solvers) {
  const pushed = fm.jointPushes({ ...c, push: 1 }).filter((x) => !(c.lasting && x.on.brief)),
    ons = pushed.map((x) => x.on),
    loads = { base: fm.nodeLoads(c.values), each: pushed.map((x) => x.load) },
    solve = (s) => ({
      base: started(fm, s.statics({ loads: loads.base })),
      each: loads.each.map((l) => started(fm, s.statics({ loads: [l], gravity: [0, 0, 0] }))),
    });
  return {
    pose: c.pose,
    ons,
    groups: oneAtATime(ons),
    loads,
    ...Object.fromEntries(Object.entries(solvers).map(([k, s]) => [k, solve(s)])),
  };
}
// each case solved. A pose's two cases, its joints' loads all one way and all the other, share its solve load by load
// (`senses`) and each mass by itself (`alone`), kept by the pose's own values, as placesBy finds its places: two poses may
// have one label
function solveCases(fm, fs, fr) {
  const poses = new Map();
  const poseOf = (c) => {
    if (c.push && poses.has(c.values)) return poses.get(c.values);
    const alone = new Map();
    for (const l of fm.loads) {
      const ll = fm.nodeLoads(c.values, l),
        n = ll[0]?.node;
      if (!n) continue;
      alone.set(l, {
        sag: sagAt(fs.statics({ loads: ll, gravity: [0, 0, 0] }), n, fm.down),
        rigid: sagAt(fr.statics({ loads: ll, gravity: [0, 0, 0] }), n, fm.down),
      });
    }
    const pose = { alone, ...(c.push ? { senses: sensesOf(fm, c, { spring: fs, rigid: fr }) } : {}) };
    if (c.push) poses.set(c.values, pose);
    return pose;
  };
  return fm.cases.map((c) => {
    const loads = fm.nodeLoads(c.values, null, c.push, c.stall);
    return {
      case: c,
      loads,
      spring: started(fm, fs.statics({ loads })),
      rigid: started(fm, fr.statics({ loads })),
      values: c.values,
      ...poseOf(c),
    };
  });
}

/**
 * The frame's deflected shape for a check view: each beam as a line of points, as drawn and moved by its sag times
 * `scale` (chosen so the largest movement shows as about a twentieth of the frame's size where left out), in the
 * worst pose of the joins' springs. Never part of the model: a picture of the solve.
 * @param {object | null} fm structuralModel's @param {{ scale?: number }} [o]
 * @returns {{ scale: number, most: number, beams: { id: string, drawn: number[][], moved: number[][] }[], label: string } | null}
 *   null where there is no frame or it is not solved
 */
export function frameShape(fm, o = {}) {
  if (!fm || fm.empty) return null;
  const solved = solveAll(fm);
  if (solved.error) return null;
  // the largest movement anywhere along a beam: each element's stations, where the middle of a long rail moves most,
  // not its nodes alone (its ends and joins)
  const mostOf = (res) =>
    Math.max(
      res.deflection.most,
      ...res.elements.filter((e) => e.of != null).flatMap((e) => e.along.d.map((d) => Math.hypot(d[0], d[1], d[2]))),
    );
  const r = solved.results
      .map((q) => ({ res: q.spring, most: mostOf(q.spring) }))
      .reduce((p, q) => (q.most > p.most ? q : p)),
    most = r.most;
  const pts = Object.values(fm.nodes),
    size = Math.max(...[0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c])) - Math.min(...pts.map((p) => p[c]))));
  const k = o.scale ?? (most > 0 ? size / 20 / most : 1);
  const beams = [...fm.beams.values()].map((b) => {
    const els = r.res.elements.filter((e) => e.of === b.id),
      drawn = [],
      moved = [];
    for (const e of els) {
      const el = fm.model.elements.find((q) => q.id === e.id),
        A = fm.nodes[el.a],
        B = fm.nodes[el.b];
      e.along.x.forEach((x, i) => {
        const t = x / e.length,
          P = add(A, scale(sub(B, A), t));
        drawn.push(P);
        moved.push(add(P, scale(e.along.d[i], k)));
      });
    }
    return { id: b.id, drawn, moved };
  });
  return {
    scale: k,
    most,
    beams,
    label: `deflection drawn ${fig(k)} times its size (scaled): ${n3(most)} mm at most, with the joins' springs`,
  };
}

/**
 * The deflected shape as an SVG, seen from the front (x across, z up) or another side: the frame as drawn in grey, the
 * shape it takes in colour, and the scale written on it. @param {ReturnType<typeof frameShape>} sh @param {{ view?: 'front' | 'side' | 'top', title?: string }} [o] @returns {string}
 */
export function frameShapeSvg(sh, o = {}) {
  const [i, j] = o.view === 'side' ? [1, 2] : o.view === 'top' ? [0, 1] : [0, 2],
    all = sh.beams.flatMap((b) => [...b.drawn, ...b.moved]);
  const lo = [Math.min(...all.map((p) => p[i])), Math.min(...all.map((p) => p[j]))],
    hi = [Math.max(...all.map((p) => p[i])), Math.max(...all.map((p) => p[j]))];
  const W = 640,
    pad = 40,
    k = (W - 2 * pad) / Math.max(hi[0] - lo[0], hi[1] - lo[1], 1),
    H = Math.ceil((hi[1] - lo[1]) * k + 2 * pad + 56);
  const X = (p) => (pad + (p[i] - lo[0]) * k).toFixed(1),
    Y = (p) => (H - 56 - pad - (p[j] - lo[1]) * k).toFixed(1);
  const line = (ps, attrs) => `<polyline points="${ps.map((p) => `${X(p)},${Y(p)}`).join(' ')}" fill="none" ${attrs}/>`;
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif">
<rect width="100%" height="100%" fill="#fff"/>
${sh.beams.map((b) => line(b.drawn, 'stroke="#bbb" stroke-width="6" stroke-linecap="round"')).join('\n')}
${sh.beams.map((b) => line(b.moved, 'stroke="#c0392b" stroke-width="2"')).join('\n')}
${o.title ? `<text x="${pad}" y="${H - 40}" font-size="13" font-weight="600">${esc(o.title)}</text>` : ''}
<text x="${pad}" y="${H - 23}" font-size="12">${esc(sh.label)}</text>
<text x="${pad}" y="${H - 6}" font-size="11" fill="#666">grey: as drawn; red: the shape it takes, scaled. A check view only, not the model</text>
</svg>`;
}
