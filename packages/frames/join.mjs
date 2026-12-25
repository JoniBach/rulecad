// Joins between beams: how two beams are joined says what is done to each (its operations), what holds them (the
// screws now, the fittings in later releases), and how stiff the joint is taken to be when a frame is solved.
//
// A join names an end of one beam (a) and a place on another (b): a face with a distance from b's end a for a join
// that puts an end against a face (blind, end-tap, bracket and the rest), or b's end for one that meets end to end or
// at a corner (splice, mitre, cube). The addresses are beam.mjs's (back@120, a, a.1). Units: mm, N, radians.
import { parseName, engagement, fixingModel, DEFAULTS as FIX } from '@rulecad/fixings';
import { beamAnchor } from './beam.mjs';
import { boughtFittings, boughtFittingModel } from './bought.mjs';
import { shown, classOfStock, passOn, reason, rethrowUnloaded } from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
import { every } from './catalogue.mjs';

const CHECKED = '2026-11-16';
const SIDES = {
  face: 'a face with a distance (back@120, top@50%)',
  end: 'an end, a or b',
  either: 'a face with a distance (back@120), or an end (a or b)',
};
const FITTINGS = ['printed', 'bought']; // (or a bought fitting's set by name: bought.mjs)

/**
 * The kinds of join, each with what it derives, what b is (a face, an end, or either), whether the end must meet a
 * slot, and, for a kind with a fitting, what that fitting is, the printed fitting (fitting.mjs) that "fitting":
 * "printed" draws where there is one, the kind of bought fitting (bought.mjs) a set's name gives where one is taken,
 * and the release that brings the rest.
 * @type {Record<string, { what: string, b: 'face' | 'end' | 'either', slot: boolean, head?: string, made: boolean, fitting?: string, printed?: 'bracket' | 'gusset' | 'splice', bought?: string, later?: string }>}
 */
export const JOINS = {
  blind: {
    what: 'a tap in the end of a, a button-head screw in it, the head in a slot of b, and an access hole across b for the key',
    b: 'face',
    slot: true,
    head: 'button',
    made: true,
  },
  'end-tap': {
    what: 'a tap in the end of a, and a cap screw into it through a hole drilled across b',
    b: 'face',
    slot: false,
    head: 'cap',
    made: true,
  },
  bracket: {
    what: 'a corner bracket, printed or bought, with its slot nuts and screws',
    b: 'face',
    slot: true,
    made: false,
    fitting: 'a corner bracket',
    printed: 'bracket',
    bought: 'corner-bracket',
  },
  gusset: {
    what: 'a flat plate (L, T or cross), printed or bought, over the joint',
    b: 'face',
    slot: true,
    made: false,
    fitting: 'a gusset plate',
    printed: 'gusset',
    bought: 'joining-plate',
  },
  cube: {
    what: 'a three-way corner taking the beam ends',
    b: 'end',
    slot: false,
    made: false,
    fitting: 'a three-way corner',
    later: 'a later release (printed and bought)',
  },
  hidden: {
    what: 'a bought inner connector in the slots',
    b: 'face',
    slot: true,
    made: false,
    fitting: 'an inner connector',
    bought: 'inner-connector',
  },
  anchor: {
    what: 'a bought anchor connector, and its pocket in the end of a',
    b: 'face',
    slot: true,
    made: false,
    fitting: 'an anchor connector',
    bought: 'anchor-connector',
  },
  mitre: {
    what: 'two mitred ends, and a corner key or plate',
    b: 'end',
    slot: false,
    made: false,
    fitting: 'a corner key or plate',
    later: 'a later release (printed and bought)',
  },
  pivot: {
    what: 'a hinge or pivot, which also adds a joint so it moves',
    b: 'face',
    slot: true,
    made: false,
    fitting: 'a pivot and its joint',
    later: 'a later release, with the joint it adds (a hinge goes on a door as an item now)',
  },
  splice: {
    what: 'two beams end to end, with a joining plate',
    b: 'end',
    slot: false,
    made: false,
    fitting: 'a splice plate',
    printed: 'splice',
    bought: 'joining-plate',
  },
  printed: {
    what: 'a printed node that sockets the beam ends',
    b: 'either',
    slot: false,
    made: false,
    fitting: 'a printed node',
    later: 'a later release',
  },
};

// One kind's stiffness for a 20 mm series profile: bending (about either axis across the beam) and twist, N mm/rad
const guess = (kind, bending, twist, why) => ({
  bending: {
    value: bending,
    unit: 'N mm/rad',
    rule: `How stiffly a ${kind} join holds the end of a against turning across its axis, for a 20 mm series profile: ${why}`,
    kind: 'estimate',
    source:
      'A working guess of @rulecad/frames, made without a measurement or a published figure: the joint rig (issue 264) measures it and cad measured replaces it',
    checked: CHECKED,
  },
  twist: {
    value: twist,
    unit: 'N mm/rad',
    rule: `How stiffly a ${kind} join holds the end of a against twisting about its own axis, for a 20 mm series profile: ${why}`,
    kind: 'estimate',
    source:
      'A working guess of @rulecad/frames, made without a measurement or a published figure: the joint rig (issue 264) measures it and cad measured replaces it',
    checked: CHECKED,
  },
});

/**
 * Each kind's stiffness, bending and twist, for a 20 mm series profile, as springs at the end of a in a frame's solve
 * (@rulecad/fea/frame's end joins). Every one is an estimate: a joint's stiffness is the honest unknown of a frame, and
 * the joint rig measures it. A profile of another size is scaled about each axis by the side across it, by its screw,
 * and never past the beam's own end (JOIN_SCALE.size, joinStiffness).
 * @type {Record<string, { bending: object, twist: object }>}
 */
export const JOIN_STIFFNESS = {
  blind: guess(
    'blind',
    1.5e6,
    3e5,
    "one screw on the beam's axis, clamped by its head on the slot's lips: the lips bend first, and twist is held by friction alone",
  ),
  'end-tap': guess(
    'end-tap',
    2e6,
    4e5,
    "one screw on the beam's axis, its head on the far face of b: stiffer than a blind join, as b's far wall clamps too; twist by friction alone",
  ),
  bracket: guess(
    'bracket',
    3e6,
    1e6,
    'a bought cast bracket and two slot nuts; a printed bracket is taken at JOIN_PRINTED of it',
  ),
  gusset: guess(
    'gusset',
    6e6,
    3e6,
    'a flat plate over the joint with two or more screws each side: the widest stance of any kind',
  ),
  cube: guess('cube', 3e6, 2e6, 'a three-way corner with the ends screwed into it'),
  hidden: guess('hidden', 1.5e6, 5e5, 'an inner connector clamped in the slots, held by friction and a set screw'),
  anchor: guess('anchor', 2e6, 5e5, 'an anchor connector in a pocket, pulled tight by its screw'),
  mitre: guess('mitre', 1e6, 5e5, "two mitred ends held by a corner key or plate: the key's own stiffness"),
  pivot: guess(
    'pivot',
    1.5e6,
    5e5,
    'a pivot, free about its pin (its joint says which way): this figure is for the other two rotations',
  ),
  splice: guess('splice', 5e6, 3e6, 'two ends held by a plate along both beams'),
  printed: guess('printed', 5e5, 3e5, 'a printed node: plastic, so far softer than the aluminium it joins'),
};
// One kind's play: how far the end of a may sit off where it was squared, along the beam it meets, once its screws are tight
const slip = (
  kind,
  value,
  why,
  source = "A working guess of @rulecad/frames, made without a measurement or a published figure: measuring a squared bay's diagonals (cad measured) shows what it comes to",
) => ({
  value,
  unit: 'mm',
  rule: `How far the end of a beam in a ${kind} join may sit off where it was squared, along the beam it meets, once its screws are tightened: ${why}`,
  kind: 'estimate',
  source,
  checked: '2026-11-17',
});

/**
 * Each kind's play, in mm: how far the end of a may move along the beam it meets between squaring a bay and its screws
 * being tight. frame.square stacks it with the cut tolerances across a bay's diagonals. Every one is an estimate.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string, source: string, checked: string }>}
 */
export const JOIN_PLAY = {
  blind: slip(
    'blind',
    0.1,
    'its head slides in the slot until it clamps, so it sits where it was pushed, less what turning the key drags it',
  ),
  'end-tap': slip(
    'end-tap',
    0.25,
    "its screw passes a hole drilled across b, which sets where it goes to within half the hole's clearance: an M5 in ISO 273's medium 5.5 mm hole",
    "Half the clearance of ISO 273's medium series for M5 (5.5 mm, the m5 rule set's clearance), taken for every thread a 20 series end tap takes",
  ),
  bracket: slip(
    'bracket',
    0.2,
    'its slot nuts slide until clamped, and its own screws sit in clearance holes in the bracket, so the corner it holds may turn a little as they are tightened',
  ),
  gusset: slip(
    'gusset',
    0.1,
    'a plate over the joint with two or more screws each side: its wide stance holds the corner where it was squared',
  ),
  cube: slip('cube', 0.2, 'a three-way corner: the ends sit in its sockets with a clearance'),
  hidden: slip('hidden', 0.1, 'an inner connector clamped in the slots, held by friction and a set screw'),
  anchor: slip('anchor', 0.1, 'an anchor connector pulled tight in its pocket'),
  mitre: slip('mitre', 0.2, 'two mitred ends held by a corner key or plate, which sits in the slots with a clearance'),
  pivot: slip('pivot', 0.3, 'a pivot: its pin in its bore with a clearance'),
  splice: slip('splice', 0.1, 'two ends held by a plate along both beams'),
  printed: slip('printed', 0.2, "a printed node: the ends sit in its sockets with the printer's fit"),
};

/** A printed fitting's stiffness beside a bought one's, and the size scale, each with what it rests on. */
export const JOIN_SCALE = {
  printed: {
    value: 0.3,
    unit: '',
    rule: "A printed fitting's stiffness as a share of the bought one's: PLA or PETG has a modulus of about 2 to 3.5 GPa against cast aluminium's 70 GPa, and a printed fitting is drawn thicker to make some of that up",
    kind: 'estimate',
    source: 'A working guess of @rulecad/frames: the joint rig (issue 264) measures it',
    checked: CHECKED,
  },
  size: {
    value: 2,
    unit: '',
    rule: "A join on a profile of another size is scaled, about each axis across the beam, by the side across that axis over 20 mm to this power, and by its screw's stress area over an M5's: one screw's pull turns the end about the edge it tips on, so the spring goes with the screw's own stiffness times the lever squared. Its twist is scaled by both sides' product over 20 mm squared. The scaling never takes a bending figure stiffer than the beam's own end about that axis, 4EI/L (a beam held at its far end): a join is no stiffer than what it joins; nor does it cut a figure below the 20 mm one (or the joint rig's). The twist is not held so",
    kind: 'estimate',
    source:
      'A working guess of @rulecad/frames, until the joint rig (issue 264) measures a series of sizes (it was the larger side cubed on every axis, which made a 2080 blind join, still one M5 screw, 64 times a 2020 one: issue 402)',
    checked: '2026-12-05',
  },
};
// A thread's tensile stress area, mm² (ISO 898-1: π/4 (d - 0.9382 P)²; a unified thread 0.9743 P), or null
function stressArea(thread) {
  try {
    const fx = fixingModel(thread);
    return (Math.PI / 4) * (fx.major - (fx.form === 'unified' ? 0.9743 : 0.9382) * fx.pitch) ** 2;
  } catch (failed) {
    rethrowUnloaded(failed);
    return null;
  }
}

/** How deep a join taps the end of a, with what it rests on. */
export const JOIN_TAP = {
  value: 1.5,
  unit: 'diameters',
  rule: "A join taps the end of a as deep as the thread engagement asks in the beam's metal (engagement in @rulecad/fixings), with the screw's tip room (fixings.tip_room) and this many diameters more, so a screw of a sold length both engages fully and stops short of the bottom: the step between sold lengths is up to one diameter, and half a diameter more keeps a screw that only just needs the next length off the bottom",
  kind: 'default',
  source: "A working figure of @rulecad/frames, from the steps in the m5 set's sold lengths (20, 25, 30, 35 mm)",
  checked: CHECKED,
};

/**
 * How deep a blind or end-tap join taps the end of a beam of this material for this thread (JOIN_TAP): the engagement
 * the metal asks, the screw's tip room and JOIN_TAP's diameters more. A frame generator holds a butting beam to two of
 * these, one from each end. Refused by @rulecad/fixings where it cannot read the thread.
 * @param {string} thread as 'M5' @param {{ modulus?: number } | null} [material] the beam's (aluminium where not known)
 * @returns {number} mm
 */
export function joinTapDepth(thread, material = null) {
  const need = engagement(thread, { depth: 1, material: classOfStock(material) }).need;
  return +(need + FIX.tip_room.value + JOIN_TAP.value * fixingModel(thread).major).toFixed(2);
}

/**
 * The rule set a workspace keeps its measured joins in, by name: "joins" (part "joins"). The kit holds no file of it:
 * its starting figures are JOIN_STIFFNESS's estimates, and cad measured writes a copy into the workspace the first time
 * the joint rig is measured, each figure the rig measured then marked measured with its date.
 */
export const JOIN_SET = 'joins';
const ruleKey = (kind) => kind.replace(/-/g, '_');
/** The kinds whose fitting can be printed (a bracket, a gusset, a splice), each with a share of its fitting's own stiffness. */
const SHARED = Object.keys(JOINS).filter((k) => JOINS[k].printed);
/**
 * A printed fitting's joint as a share of the fitting's own stiffness by finite elements: the slot nuts, the lips and
 * the contact are not in that figure, so the joint is softer. 1 until the joint rig measures it.
 * @param {string} kind
 */
const printedShare = (kind) => ({
  value: 1,
  unit: '',
  rule: `A ${kind} join with a printed fitting, as a share of the fitting's own bending stiffness by finite elements: that figure leaves out the slot nuts, the lips and where the faces touch, so the joint is softer than it. Taken whole until the joint rig measures the joint`,
  kind: 'estimate',
  source:
    'A working figure of @rulecad/frames, with no measurement behind it: the joint rig (issue 264) measures it and cad measured replaces it',
  checked: CHECKED,
});

/**
 * The joins rule set as the kit starts it: each kind's bending and twist (<kind>_bending, <kind>_twist, a kind's
 * hyphen as an underscore: end_tap_bending) from JOIN_STIFFNESS, and for each kind with a printed fitting its share
 * (<kind>_printed_share). cad measured writes the workspace's copy from it.
 * @returns {{ name: string, part: string, _doc: string, rules: Record<string, { value: number, unit: string, rule: string, kind: string, source: string, checked: string }> }}
 */
export function joinRuleSet() {
  const rules = {};
  for (const [kind, s] of Object.entries(JOIN_STIFFNESS))
    for (const k of ['bending', 'twist']) rules[`${ruleKey(kind)}_${k}`] = { ...s[k] };
  for (const kind of SHARED) rules[`${ruleKey(kind)}_printed_share`] = printedShare(kind);
  return {
    _doc: "How stiff each kind of join between two beams is, for a 20 mm series profile: the springs at a beam's end in a frame's solve. Started from @rulecad/frames' estimates (JOIN_STIFFNESS); the joint rig (examples/bench/projects/benchmarks/MEASURE.md) measures them and cad measured writes each here as measured.",
    name: JOIN_SET,
    part: 'joins',
    rules,
  };
}

// A figure of the workspace's joins set where it has one, else the kit's
const ownRule = (given, key) => {
  const r = given?.sets?.[JOIN_SET]?.rules?.[key];
  return r && typeof r.value === 'number' && Number.isFinite(r.value) && r.value > 0 ? r : null;
};
const measuredOn = (r) => (r?.kind === 'measured' ? (r.checked ?? null) : null);

/**
 * The stiffness a join of this kind is taken to have between these beams, as numbers and as an end join for
 * @rulecad/fea/frame ({ rx: twist, ry, rz: bending, in N mm/rad }), with what it rests on. A figure the workspace's
 * joins set holds (given.sets.joins, measured on the joint rig) is taken before the kit's estimate; measured says the
 * date each was measured, or null.
 * A profile other than a 20 x 20 is scaled about each axis (JOIN_SCALE.size): by the side across that axis and the
 * screw's stress area over an M5's, and never past the beam's own end, 4EI/L. `bending` is the softer of the two
 * axes, `end` has each; `scale` is bending's over the 20 mm figure, `scales` each axis's, `capped` the axes held to 4EI/L.
 * @param {string} kind @param {object} beam the beam whose end is joined (a) @param {{ fitting?: 'printed' | 'bought', given?: { sets?: object }, thread?: string }} [o]
 *   thread: the join's screw (default the thread of a's end bores; an M5's where they name none)
 * @returns {{ bending: number, twist: number, scale: number, scales: { rx: number, ry: number, rz: number }, thread: string | null, capped: string[], printed: boolean, end: { rx: number, ry: number, rz: number }, kind: string, measured: { bending: string | null, twist: string | null }, share: object | null, rests: object[] }}
 */
export function joinStiffness(kind, beam, o = {}) {
  const s = JOIN_STIFFNESS[kind];
  if (!s)
    refuse('frames.name', `joinStiffness: no kind of join ${shown(kind)}: there are ${Object.keys(JOINS).join(', ')}`, {
      field: 'name',
    });
  const key = ruleKey(kind),
    rb = ownRule(o.given, `${key}_bending`) ?? s.bending,
    rt = ownRule(o.given, `${key}_twist`) ?? s.twist;
  const share = SHARED.includes(kind) ? (ownRule(o.given, `${key}_printed_share`) ?? printedShare(kind)) : null;
  // the size: about each axis by the side across it (ry turns about the section's x, so its lever is the height; rz
  // about its y, the width), and by the screw's stress area over an M5's; never past the beam's own end, 4EI/L
  const w = beam.profile.width,
    h = beam.profile.height,
    p = JOIN_SCALE.size.value,
    thread = o.thread ?? beam.bores?.find((x) => x.thread)?.thread ?? null,
    own = thread ? stressArea(thread) : null,
    screw = own ? own / stressArea('M5') : 1,
    scales = { rx: ((w * h) / 400) * screw, ry: (h / 20) ** p * screw, rz: (w / 20) ** p * screw },
    printed = o.fitting === 'printed' && JOINS[kind].fitting && kind !== 'printed' ? JOIN_SCALE.printed.value : 1;
  const E = beam.material?.modulus,
    L = beam.length,
    I = { ry: beam.figures?.inertiaX?.value, rz: beam.figures?.inertiaY?.value },
    end = (k) => (E > 0 && L > 0 && I[k] > 0 ? (4 * E * I[k]) / L : Infinity),
    // (the size's scale is held there, but the 20 mm figure itself, or the joint rig's, is never cut below what it is:
    // a 2020's join on a long beam keeps its figure)
    cap = (k) => Math.max(end(k), rb.value * printed),
    axis = (k) => Math.min(rb.value * scales[k] * printed, cap(k));
  const ry = axis('ry'),
    rz = axis('rz'),
    bending = Math.min(ry, rz),
    twist = rt.value * scales.rx * printed,
    capped = ['ry', 'rz'].filter((k) => rb.value * scales[k] * printed > cap(k)),
    scale = bending / (rb.value * printed),
    measured = { bending: measuredOn(rb), twist: measuredOn(rt) };
  const named = (r, k) => ({
    value: r.value,
    unit: r.unit,
    kind: r.kind,
    source: r.source,
    name: `${JOIN_SET}.${key}_${k}`,
    ...(r.kind === 'measured' ? { checked: r.checked } : {}),
  });
  const sized = Object.values(scales).some((x) => Math.abs(x - 1) > 1e-12);
  return {
    bending,
    twist,
    scale,
    scales: { rx: twist / (rt.value * printed), ry: ry / (rb.value * printed), rz: rz / (rb.value * printed) },
    thread,
    capped,
    printed: printed !== 1,
    end: { rx: twist, ry, rz },
    kind: measured.bending && measured.twist ? 'measured' : 'estimate',
    measured,
    share,
    rests: [
      named(rb, 'bending'),
      named(rt, 'twist'),
      ...(sized ? [JOIN_SCALE.size] : []),
      ...(printed !== 1 ? [JOIN_SCALE.printed] : []),
      ...capped.map((k) => ({
        value: cap(k),
        unit: 'N mm/rad',
        kind: 'derived',
        source: `the beam's own end about ${k === 'ry' ? "its section's x" : "its section's y"}, 4EI/L: ${E} MPa, ${I[k]} mm⁴ (${k === 'ry' ? 'inertia_x' : 'inertia_y'}), ${L} mm long; the join is scaled for its size no stiffer than that${cap(k) > end(k) ? `, and no softer than its 20 mm figure (${+cap(k).toPrecision(4)} N mm/rad)` : ''}`,
      })),
    ].map((r) => ({
      value: r.value,
      unit: r.unit,
      kind: r.kind,
      source: r.source,
      ...(r.name ? { name: r.name } : {}),
      ...(r.checked ? { checked: r.checked } : {}),
    })),
  };
}

const boughtKindOf = (name, given) => {
  try {
    return boughtFittingModel(name, { given }).fittingKind;
  } catch (failed) {
    rethrowUnloaded(failed);
    return null;
  }
};

/**
 * A join's stiffness with a bought fitting: its set's own figures (each an estimate until the joint rig measures it,
 * and saying so), or the kind's estimate where the set gives none, in joinStiffness's shape.
 * @param {string} kind @param {object} beam a's @param {object} fm boughtFittingModel's
 */
export function boughtStiffness(kind, beam, fm) {
  const k = joinStiffness(kind, beam);
  if (!fm.stiffness) return { ...k, bought: { set: fm.set, own: false } };
  const bending = fm.stiffness.bending,
    twist = fm.stiffness.twist ?? k.twist,
    measured = {
      bending: fm.stiffness.measured?.bending ?? null,
      twist: fm.stiffness.twist != null ? (fm.stiffness.measured?.twist ?? null) : k.measured.twist,
    };
  return {
    bending,
    twist,
    scale: 1,
    printed: false,
    end: { rx: twist, ry: bending, rz: bending },
    kind: fm.stiffness.kind,
    measured,
    share: null,
    bought: { set: fm.set, own: true, rule: fm.stiffness.rule, source: fm.stiffness.source },
    rests: fm.stiffness.rests.map((r) => ({
      value: r.value,
      unit: r.unit,
      kind: r.kind,
      source: `${r.name}: ${r.source}`,
    })),
  };
}

// The place across the beam from a place, on the same line (front.1 for back.1), or null
function across(b, p) {
  return (
    b.places.find(
      (q) =>
        Math.abs(q.normal[0] + p.normal[0]) < 1e-9 &&
        Math.abs(q.normal[1] + p.normal[1]) < 1e-9 &&
        Math.abs(p.normal[0] * (q.at[1] - p.at[1]) - p.normal[1] * (q.at[0] - p.at[0])) < 1e-6,
    ) ?? null
  );
}

/**
 * A join between two beams as numbers: the operations it puts on each, the screws that hold it (each by the bore in
 * a's end it goes into), the fitting a later release draws for it, its stiffness, and what to know. Bad input is
 * refused by name.
 * @param {string} kind one of JOINS
 * @param {{ beam: object, end: string }} a a beam's model and its end: a, b, or one bore of it (a.2) where the end has several
 * @param {{ beam: object, address: string }} b a beam's model and a place on it: a face with a distance (back@120), or an end
 * @param {{ screw?: string, fitting?: string, given?: object, mitre?: { angle: number, a: { about: string, long: string }, b: { about: string, long: string } } }} [o] screw: the screw a blind or end-tap join takes, by its thread and head ("M5 button"; the bore's thread with the kind's head where left out);
 *   mitre: for a mitre join, each end's cut from square in degrees and, for each beam, the face the corner lies in (about)
 *   and the side its length is measured on (long, the outside): worked out from where the beams are (cad does)
 * @returns {{ kind: string, what: string, says: string, a: { end: string, bores: string[], ops: object[] }, b: { address: string, place: string | null, face: string | null, slot: string | null, distance: number | null, end: string | null, ops: object[], across?: { place: string, slot: string | null } },
 *   screws: { screw: string, thread: string, head: string, bore: string }[], fitting: { what: string, later: string, choice: string | null } | null, stiffness: object, findings: object[] }}
 */
export function joinModel(kind, a, b, o = {}) {
  const what = `joinModel`;
  const spec = JOINS[kind];
  if (!spec)
    refuse('frames.name', `${what}: no kind of join ${shown(kind)}: there are ${Object.keys(JOINS).join(', ')}`, {
      field: 'name',
    });
  if (a?.beam?.kind !== 'beam' || b?.beam?.kind !== 'beam')
    refuse('frames.input', `${what}: a and b are each { beam, ... } with a beam's model (beamModel)`, {
      field: 'input',
    });
  if (!o || typeof o !== 'object' || Array.isArray(o))
    refuse('frames.input', `${what}: the options are { screw, fitting, mitre, given } (got ${shown(o)})`, {
      field: 'options',
      got: o,
    });
  for (const k of Object.keys(o))
    if (!['screw', 'fitting', 'mitre', 'given'].includes(k))
      refuse('frames.input', `${what}: no option "${k}": it takes screw, fitting, mitre, given`, { field: k });
  const A = a.beam,
    B = b.beam,
    w = `${what}: a ${kind} join of ${A.name} to ${B.name}`,
    given = o.given ?? {};
  // a bought fitting by its set's name: one of the kind this join takes
  // (the kit's bought fittings are all read to find those of the kind: refused until they are loaded, issue #509)
  const sets =
    spec.bought && every('fitting', w)
      ? boughtFittings(given).filter((n) => boughtKindOf(n, given) === spec.bought)
      : [];
  const named =
    o.fitting != null &&
    !FITTINGS.includes(o.fitting) &&
    typeof o.fitting === 'string' &&
    boughtFittings(given).includes(o.fitting);
  if (o.fitting != null && !FITTINGS.includes(o.fitting) && !named)
    refuse(
      'frames.input',
      `${w}: fitting is ${FITTINGS.join(' or ')}, or a bought fitting's set by name${sets.length ? ` (${sets.join(', ')})` : ''} (got ${shown(o.fitting)})`,
      { field: 'fitting', got: o.fitting },
    );
  if (o.fitting != null && !spec.fitting)
    refuse('frames.input', `${w}: a ${kind} join has no fitting to choose: its screws hold it. Leave fitting out`, {
      field: 'sizes',
    });
  if (named && !spec.bought)
    refuse(
      'frames.input',
      `${w}: a ${kind} join takes no bought fitting yet (${spec.fitting} comes with ${spec.later})${spec.printed ? ': give "fitting": "printed"' : ''}`,
      { field: 'name' },
    );
  if (o.screw != null && !['blind', 'end-tap'].includes(kind))
    refuse(
      'frames.input',
      `${w}: a ${kind} join's screws come with its fitting (${spec.printed ? "a printed one's thread is its slot nuts', its lengths chosen by its fastens" : spec.bought ? "a bought one's are its set's" : spec.later}): leave screw out`,
      { field: 'sizes' },
    );
  // a: an end, or one bore of it
  const end = typeof a.end === 'string' ? a.end.trim() : null;
  if (!end || !/^[ab](\.\d+)?$/.test(end))
    refuse('frames.input', `${w}: a is an end of the beam, a or b, or one bore in it (a.1) (got ${shown(a.end)})`, {
      field: 'end',
      got: a.end,
    });
  // b: a face with a distance, or an end, as the kind takes
  const address = typeof b.address === 'string' ? b.address.trim() : null,
    isEnd = address != null && /^[ab]$/.test(address);
  if (!address || (spec.b === 'face' && isEnd) || (spec.b === 'end' && !isEnd))
    refuse(
      'frames.input',
      `${w}: b is ${SIDES[spec.b]} on the other beam, as a ${kind} join meets it (got ${shown(b.address)})`,
      { field: 'b', got: b.address },
    );
  if (!isEnd && !address.includes('@'))
    refuse(
      'frames.input',
      `${w}: b names a face with a distance from its end a, where the end of a meets it: ${address}@120, ${address}@-20 or ${address}@50% (got ${shown(address)})`,
      { field: 'b', got: address },
    );
  const at = beamAnchor(B, address); // (refused by name where the face is not one of B's, or past its end)
  const place = isEnd
    ? null
    : B.places.find((x) => x.name === at.name || (x.face === at.name && x.name.endsWith('.1')));
  const out = {
    kind,
    what: spec.what,
    says: '',
    a: { end, bores: [], ops: [] },
    b: {
      address,
      place: place?.name ?? null,
      face: place?.face ?? null,
      slot: place?.slot ?? null,
      distance: isEnd ? null : at.distance,
      end: isEnd ? address : null,
      ops: [],
    },
    screws: [],
    fitting: spec.fitting
      ? { what: spec.fitting, ...(spec.later ? { later: spec.later } : {}), choice: o.fitting ?? null }
      : null,
    stiffness: joinStiffness(kind, A, named ? {} : o),
    findings: [],
  };
  const says = `${A.name} end ${end} to ${B.name} ${address}`;
  out.says = says;
  if (spec.slot && place && !place.slot) {
    out.findings.push({
      level: 'fail',
      code: 'join.geometry',
      text: `${says}: a ${kind} join meets a slot, and ${B.name}'s ${place.name} is a closed face: join it to a face with a slot${kind === 'blind' ? ', or use an end-tap join' : ''}`,
      refs: { kind, place: place.name },
    });
    return out;
  }
  // a mitre: each end cut at the angle that meets the other, about the face the corner lies in, long on the outside
  if (kind === 'mitre' && o.mitre != null) {
    const m = o.mitre,
      FACES = ['top', 'bottom', 'front', 'back'];
    if (!(typeof m.angle === 'number' && m.angle > 0 && m.angle < 90))
      refuse(
        'frames.input',
        `${w}: mitre.angle is each end's cut from square, above 0 and under 90 degrees (got ${shown(m.angle)}): the beams meet at a corner, not in line or doubled back`,
        { field: 'mitre.angle', got: m.angle },
      );
    for (const side of ['a', 'b'])
      if (!m[side] || !FACES.includes(m[side].about) || !FACES.includes(m[side].long))
        refuse(
          'frames.input',
          `${w}: mitre.${side} is { about, long }, each a face: ${FACES.join(', ')} (got ${shown(m[side])})`,
          { field: 'input' },
        );
    out.a.ops.push({ op: 'mitre', at: end, angle: m.angle, about: m.a.about, long: m.a.long });
    out.b.ops.push({ op: 'mitre', at: address, angle: m.angle, about: m.b.about, long: m.b.long });
  }
  // a printed fitting this release draws: the caller places it from where the beams are and adds its screws
  // (cad's joins do: lib/fittings.mjs), and its own stiffness by finite elements replaces the estimate
  if (spec.printed && o.fitting === 'printed') {
    out.fitting.made = true;
    out.fitting.printed = spec.printed;
    return out;
  }
  // a bought one: its set says its screws, nuts and holes (the caller places it from where the beams are and adds its
  // fastens: cad's joins do), the hole a beam needs for it, whether it fits these profiles, and its stiffness
  if (named) {
    let fm;
    try {
      fm = boughtFittingModel(o.fitting, { given, profile: B.profile, other: A.profile, join: kind });
    } catch (x) {
      rethrowUnloaded(x);
      passOn(x, `${w}: fitting: ${reason(x)}`);
    }
    if (kind === 'splice' && fm.shape !== 'straight')
      refuse(
        'frames.kind',
        `${w}: a splice join takes a straight joining plate, and ${fm.set} is ${fm.shape === 'L' ? 'an' : 'a'} ${fm.shape}: give it on a gusset join`,
        { field: 'sizes' },
      );
    if (kind === 'gusset' && fm.shape === 'straight')
      refuse(
        'frames.kind',
        `${w}: a gusset join takes an L, T or cross plate, and ${fm.set} is straight: give it on a splice join`,
        { field: 'sizes' },
      );
    out.fitting.made = true;
    out.fitting.bought = fm;
    out.stiffness = boughtStiffness(kind, A, fm);
    const misfit = fm.findings.filter((x) => x.code === 'fitting.fit' && x.level === 'fail');
    out.fitting.fits = !misfit.length;
    out.findings.push(
      ...misfit.map((x) => ({
        ...x,
        text: `${says}: ${x.text}. Until one fits, the join places no fitting and adds no screws`,
      })),
    );
    // an anchor's pocket: a hole across a near its end, into a slotted face, down to the bore its post goes in
    if (!misfit.length)
      for (const op of fm.ops) {
        const face = A.places.find((q) => q.slot)?.name;
        if (!face)
          refuse(
            'frames.fit',
            `${w}: ${fm.set}'s guide goes in a hole drilled into a slot of ${A.name}, and it has no slotted face`,
            { field: 'sizes' },
          );
        const e = end[0],
          d = e === 'a' ? op.distance : -op.distance;
        out.a.ops.push({
          op: 'drill',
          at: `${face}@${d}`,
          diameter: op.diameter,
          depth: +(Math.min(A.profile.width, A.profile.height) / 2).toFixed(3),
        });
      }
    return out;
  }
  if (!spec.made) {
    const cut = out.a.ops.length > 0;
    const printed = spec.printed ? ` A printed one is drawn now: give "fitting": "printed".` : '';
    const bought = spec.bought
      ? ` ${sets.length ? `A bought one is a set: give "fitting": "${sets[0]}"${sets.length > 1 ? ` (or ${sets.slice(1).join(', ')})` : ''}` : `A bought one is a rule set of part "fitting" (fitting_kind ${spec.bought}): the kit has none yet`}.`
      : '';
    const then = cut
      ? `The mitres are cut; the corner key or plate comes with ${spec.later}`
      : spec.later
        ? `${spec.fitting[0].toUpperCase()}${spec.fitting.slice(1)} comes with ${spec.later}`
        : `${spec.fitting[0].toUpperCase()}${spec.fitting.slice(1)} is added once one is chosen`;
    out.findings.push({
      level: 'warn',
      code: 'join.fitting',
      text: `${says}: a ${kind} join is ${spec.what}. ${then}: until then this join is checked where it meets and stiffens the frame by its estimate, and adds no ${cut ? '' : 'operations, '}fittings or screws.${printed}${bought}`,
      refs: { kind, ...(spec.later ? { later: spec.later } : {}), ...(sets.length ? { sets } : {}) },
    });
    return out;
  }
  // blind and end-tap: a screw in each bore of a's end named, tapped
  const e = end[0],
    bores = A.bores.filter((x) => x.end === e && (end.length === 1 || x.name === end));
  if (!A.profile.bores.length)
    refuse(
      'frames.fit',
      `${w}: ${A.profile.name} has no bore in its ends to tap, and a ${kind} join screws into one: join it with a bracket or a gusset`,
      { field: 'sizes' },
    );
  if (!bores.length)
    refuse(
      'frames.name',
      `${w}: ${A.name} has no bore ${end}: its end ${e} has ${A.bores
        .filter((x) => x.end === e)
        .map((x) => x.name)
        .join(', ')}`,
      { field: 'name' },
    );
  if (bores.length > 1)
    refuse(
      'frames.input',
      `${w}: end ${e} of ${A.name} has ${bores.length} bores (${bores.map((x) => x.name).join(', ')}), each meeting ${B.name} at its own place: give a join for each, a: ${bores.map((x) => x.name).join(' and ')}`,
      { field: 'input' },
    );
  const bore = bores[0];
  let thread = bore.thread,
    head = spec.head,
    length = null;
  if (o.screw != null) {
    let n;
    try {
      n = parseName(String(o.screw));
    } catch (x) {
      rethrowUnloaded(x);
      passOn(x, `${w}: screw: ${reason(x)}`);
    }
    if (!['screw', 'thread'].includes(n.item))
      refuse(
        'frames.name',
        `${w}: screw names a screw by its thread and head ("M5 button"): ${o.screw} is not a screw`,
        { field: 'screw' },
      );
    thread = n.thread;
    head = n.head ?? head;
    length = n.length;
  }
  if (thread == null)
    refuse(
      'frames.rule',
      `${w}: ${A.profile.name}'s bores name no thread (bore_thread): give the screw, { screw: 'M5 button' }`,
      { field: 'sizes' },
    );
  out.a.bores = [bore.name];
  // (the screw given, where it is another thread than the bores': the join is scaled by it)
  if (thread !== out.stiffness.thread) out.stiffness = joinStiffness(kind, A, { given: o.given, thread });
  let depth;
  try {
    depth = joinTapDepth(thread, A.material);
  } catch (x) {
    rethrowUnloaded(x);
    passOn(x, `${w}: screw: ${reason(x)}`);
  }
  out.a.ops.push({ op: 'tap', at: bore.name, thread, depth });
  const far = across(B, place);
  if (!far)
    refuse(
      'frames.fit',
      `${w}: ${B.name} has no face across from ${place.name} on the same line, for the ${kind === 'blind' ? "key's access hole" : "screw's hole"}`,
      { field: 'sizes' },
    );
  const there = `${far.name}@${address.split('@')[1].trim()}`;
  out.b.across = { place: far.name, slot: far.slot };
  // (a blind join's hole is for a key, and nothing stays in it: two of them at one height on an upright, one from a
  // beam across and one from a beam along, cross inside it and are meant to, so each says cross. An end-tap join's
  // hole holds its screw, and two of those that met would fail: the generators set them a width apart)
  out.b.ops.push(
    kind === 'blind'
      ? {
          op: 'access',
          at: there,
          thread,
          ...(['cap', 'button', 'countersunk'].includes(head) ? { head } : {}),
          through: 'beam',
          cross: true,
        }
      : { op: 'drill', at: there, thread, kind: 'clearance', through: 'beam' },
  );
  out.screws.push({ screw: `${thread}${length != null ? `x${length}` : ''} ${head}`, thread, head, bore: bore.name });
  if (kind === 'blind' && head !== 'button')
    out.findings.push({
      level: 'info',
      code: 'join.fitting',
      text: `${says}: a blind join's head slides in ${B.name}'s slot, and a button head is the usual one; ${head} is checked as drawn`,
      refs: { kind, head },
    });
  return out;
}
