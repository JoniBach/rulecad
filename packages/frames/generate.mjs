// Frames from a size: a box, a portal, a table, a gantry on its base and a shelf, each asked for by the volume it must
// enclose (inside) or fit within (outside), in one square profile, with a kind of join. Each expands into beams placed
// by their ends, the joins between them, the fittings at the ends no join covers (a foot or an end cap) and, where
// asked, panels and gusset braces: plain data in an assembly's own words, so a person can write it out and edit it.
//
// The corner arrangement follows the join. A join that puts an end against a face (blind, end-tap, bracket, gusset,
// hidden, anchor) has the upright beams run through, top to bottom, and every other beam butt against their faces, so
// a butting beam is shorter than the span it closes by the profile's width at each end. A cube join puts every beam's
// end into a three-way corner node, so every beam is as long as the inside it bounds and the corners are the nodes'.
// An end-tap join's screw runs right across the upright it meets, so two of them at one height on an upright (one from
// a beam across, one from a beam along) would cross inside it: with end-tap, each ring's beams along (y) sit one width
// above its beams across (x), and a table's one width below, so each screw has the upright to itself. The rings are
// that width deeper, and the outside grows by it.
//
// Axes: x is the width, y the depth, z up; the frame's outside starts at the origin. Units: mm.
import { profileModel } from './profile.mjs';
import { JOINS, joinTapDepth } from './join.mjs';
import { footModel, levellingFootModel, stackingFootModel, castorPlateModel, END_DEFAULTS } from './ends.mjs';
import { boughtFittings, boughtFittingModel } from './bought.mjs';
import { nutFor } from './slotnut.mjs';
import { fixingModel } from '@rulecad/fixings';
import { beamModel } from './beam.mjs';
import { blindKeyBlocked } from './keyreach.mjs';
// (generate's messages say three decimals, fixings' mm, where the rest of frames says two)
import { shown, r3, mm, passOn, reason, rethrowUnloaded } from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
import { needThreads, every } from './catalogue.mjs';

/**
 * The kinds of frame there are, each with the size it takes (inside and outside: [width, depth, height], or a
 * portal's [width, height]) and what it is.
 * @type {Record<string, { size: string[], what: string, sides: string[] }>}
 */
export const FRAME_KINDS = {
  box: {
    size: ['width', 'depth', 'height'],
    what: 'four upright beams and a ring of four beams at the bottom and at the top',
    sides: ['front', 'back', 'left', 'right'],
  },
  portal: {
    size: ['width', 'height'],
    what: 'two upright legs and a beam across their tops, standing in the x-z plane',
    sides: [],
  },
  table: {
    size: ['width', 'depth', 'height'],
    what: 'four legs and a ring of four beams at the top; height is the clear height under the ring',
    sides: [],
  },
  gantry: {
    size: ['width', 'depth', 'height'],
    what: 'a box without its two top beams across, and a beam g lying across the two top side beams, riding along them (y) on a sliding joint; height is the clear height under the side beams',
    sides: ['left', 'right'],
  },
  shelf: {
    size: ['width', 'depth', 'height'],
    what: 'a box with rings between the bottom and the top, spacing its height into equal clear bays',
    sides: ['front', 'back', 'left', 'right'],
  },
};

/**
 * The joins a generator arranges its corners for, each with how (corners: by face, the posts run through, or by node,
 * every beam butts into a corner) and whether the kit can build it (builds): 'yes', a screw the kit draws (blind,
 * end-tap); 'with a fitting', once its fitting is given, printed (a bracket or gusset) or bought, a set by name; 'no',
 * its fitting comes with a later release (cube). One that cannot be built as asked is refused unless the join asks for
 * an estimate ({ kind, estimate: true }): it is then made, and cad checks it by its estimate, warning at every join.
 * Checked by building and checking a box with each (#400): blind, end-tap, a printed bracket and gusset, and a bought
 * bracket, inner connector and anchor connector check with no join.fitting warning; with no fitting, a bracket,
 * gusset, hidden or anchor join warns at every join that its fitting is added once one is chosen, and cube that its
 * corner comes with a later release.
 * @type {Record<string, { corners: 'face' | 'node', builds: 'yes' | 'with a fitting' | 'no' }>}
 */
export const FRAME_JOINS = {
  blind: { corners: 'face', builds: 'yes' },
  'end-tap': { corners: 'face', builds: 'yes' },
  bracket: { corners: 'face', builds: 'with a fitting' },
  gusset: { corners: 'face', builds: 'with a fitting' },
  hidden: { corners: 'face', builds: 'with a fitting' },
  anchor: { corners: 'face', builds: 'with a fitting' },
  cube: { corners: 'node', builds: 'no' },
};

/** The feet a generator puts under the upright beams' lower ends, by name: the printed fitting's kind. */
export const FRAME_FEET = {
  foot: 'foot',
  levelling: 'levelling-foot',
  castor: 'castor-plate',
  stacking: 'stacking-foot',
};

/** The working figures of the generators, each with what it rests on. */
export const FRAME_GEN = {
  clear: {
    value: 2,
    unit: 'mm',
    rule: "A gantry's moving beam stops this far short of the upright beams at either end of its travel, so it never rubs their end caps",
    kind: 'default',
    source: 'A working figure of @rulecad/frames',
    checked: '2026-11-17',
  },
};

const KEYS = ['inside', 'outside', 'profile', 'join', 'feet', 'caps', 'braces', 'panels', 'shelves', 'given'];
const THROUGH = ['drop-in', 'roll-in', 'hammer', 't-bolt']; // (the slot nuts that go in through the opening)
const SIDE_OUT = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] };
// the printed feet screwed into an upright's end, by the model that says the tap and screw they take
const FOOT_MODELS = {
  foot: footModel,
  'levelling-foot': levellingFootModel,
  'castor-plate': castorPlateModel,
  'stacking-foot': stackingFootModel,
};
// the keys a foot given as an object takes beside its kind: a castor's hole spacing, its bolts' thread and the thickness
// of its top plate, from its maker's drawing (#377)
const FOOT_KEYS = { castor: ['holes', 'thread', 'top'] };
// the joins that drill an upright where a butting beam meets it (an access hole for the key, a clearance hole)
const DRILLS_POST = ['blind', 'end-tap', 'hidden', 'anchor'];
const feetFix = new Map(); // (each kind's tap and screw in each profile, worked out once)
function footFix(kind, profile, given, more = {}) {
  const key = `${kind}|${typeof profile === 'string' ? profile : profile?.name}|${JSON.stringify(given ?? {})}|${JSON.stringify(more)}`;
  if (!feetFix.has(key)) {
    const m = FOOT_MODELS[kind](profile, { end: 'a', ...more, ...(given ? { given } : {}) }),
      t = m.ops.find((x) => x.op === 'tap'),
      sc = m.screws.find((x) => x.into === 'bore'),
      bolts = m.screws.filter((x) => x.into === 'castor');
    feetFix.set(key, {
      fix: t && sc ? { thread: t.thread, depth: t.depth, head: sc.head, bore: t.at.slice(1) } : null,
      reach: footReach(m),
      // (a castor plate's bolts through its castor's top plate, as its model draws them: #648)
      bolts: bolts.length
        ? { screw: `${bolts[0].thread} ${bolts[0].head}`, count: bolts.length, washer: !!bolts[0].washer }
        : null,
    });
  }
  return feetFix.get(key);
}

// How far a printed foot, fitted, reaches out of the beam's end (along) and from the beam's centre line each way
// (across): a plate its thickness and its outline's widest; a levelling foot to its pad screwed to the middle of its
// range (reach), the pad's edge round its bore; a castor plate's castor is bought and not drawn, so how far it reaches
// is not known (null)
function footReach(m) {
  if (m.fitting === 'castor-plate') return null;
  if (m.fitting === 'levelling-foot')
    return m.reach == null ? null : { along: m.reach, across: r3(Math.max(...m.bore.map(Math.abs)) + m.pad / 2) };
  return { along: m.thickness, across: r3(Math.max(...m.outline.flat().map(Math.abs))) };
}

// The feet asked for: a kind by name (foot, levelling, stacking), a bought foot's set, or a castor as { kind: 'castor',
// holes, thread, top }, whose plate cannot be drawn without its hole spacing and bolts (#377). Refused by name otherwise
function feetOf(w, f) {
  const kinds = `${Object.keys(FRAME_FEET)
    .filter((k) => !FOOT_KEYS[k])
    .join(
      ', ',
    )}, a bought foot's set by name (fitting-motedis-foot-m6-d19), or { kind: 'castor', holes: [x, y], thread: 'M6' }`;
  if (f == null) return { feet: null, footWith: {} };
  if (typeof f === 'string') {
    if (FOOT_KEYS[f])
      refuse(
        'frames.input',
        `${w}: feet ${shown(f)} needs its ${f}'s own figures, from its maker's drawing: give feet { kind: '${f}', holes: [x, y], thread: 'M6' }, holes its bolt holes' spacing in mm and thread its bolts' (top, its top plate's thickness, is taken as ${END_DEFAULTS.top.value} mm where left out, an estimate)`,
        { field: 'input' },
      );
    if (!FRAME_FEET[f] && !f.startsWith('fitting-'))
      refuse('frames.input', `${w}: feet is ${kinds} (got ${shown(f)})`, { field: 'feet', got: f });
    return { feet: f, footWith: {} };
  }
  if (typeof f !== 'object' || Array.isArray(f) || !FOOT_KEYS[f.kind])
    refuse('frames.input', `${w}: feet is ${kinds} (got ${shown(f)})`, { field: 'feet', got: f });
  const { kind, ...rest } = f;
  for (const k of Object.keys(rest))
    if (!FOOT_KEYS[kind].includes(k))
      refuse('frames.input', `${w}: feet { kind: '${kind}' } has no "${k}": it takes ${FOOT_KEYS[kind].join(', ')}`, {
        field: k,
      });
  for (const k of ['holes', 'thread'])
    if (rest[k] == null)
      refuse(
        'frames.input',
        `${w}: feet { kind: '${kind}' } needs holes (its bolt holes' spacing [x, y] in mm) and thread (its bolts', as 'M6'), from its maker's drawing (got no ${k})`,
        { field: 'input' },
      );
  return { feet: kind, footWith: rest };
}

/**
 * A frame from a size: its beams (each { id, role, length, from, to }, placed by its ends, a its from), its joins
 * ({ kind, a, b } and the fitting or screw the join was given), the fittings at the ends no join covers ({ id, at,
 * fitting, with } for a printed one by kind, with its own options where it takes them: a castor plate's holes, thread
 * and top, and bolts, { screw, count, washer }: those that hold its castor; or { id, at, bought } for a set), its panels ({ id, sheet, thickness, bay, out }),
 * a gantry's moving beam (moving: { id, length, from, to, track, along, travel }), and its sizes: inside and outside
 * [x, y, z] (a portal's y is the profile's width; outside is the beams'), the envelope round the beams with their feet
 * and end caps fitted ({ size, from }, from its lowest corner; null on castors, whose castor is not drawn) and the cut
 * lengths. An outside asked for is the envelope's: the beams come out smaller by what the feet and caps add. Refused
 * by name: an unknown kind or key, no size or both, a size that leaves no room for the beams, a profile that is not
 * square, a join the generators do not arrange, a join that holds by slots on a profile with none, a join the kit
 * cannot build as asked (FRAME_JOINS' builds) unless it asks for an estimate, a blind or end-tap join on a profile with
 * no bore in its ends or an inside too short for its taps, a join's nut that slides in or that has no printed fitting
 * to hold, castor feet without their holes and thread, an outside with feet whose height is not known, feet with a cube join, braces on a bracket join not printed, and a side with no bay.
 * Braces add a printed corner bracket beside the join at each corner of the sides named (braced counts those corners).
 * @param {string} kind box, portal, table, gantry or shelf (FRAME_KINDS)
 * @param {{ inside?: number[], outside?: number[], profile: string, join?: string | { kind: string, fitting?: string, screw?: string, nut?: string, estimate?: boolean }, feet?: string | { kind: 'castor', holes: number[], thread: string, top?: number } | null, caps?: boolean | string, braces?: string[], panels?: { sheet: string, thickness: number, sides?: string[] }, shelves?: number, given?: object }} o
 * @returns {{ kind: string, profile: string, width: number, join: object, arrangement: 'face' | 'node', inside: number[], outside: number[], envelope: { size: number[], from: number[] } | null, beams: object[], joins: object[], braced: number, ends: object[], panels: object[], moving: object | null, lengths: { length: number, count: number, ids: string[] }[] }}
 */
export function frameModel(kind, o = {}) {
  if (o === null || typeof o !== 'object' || Array.isArray(o))
    refuse(
      'frames.input',
      `frameModel: the options are an object, { inside or outside, profile, ... } (got ${shown(o)})`,
      {
        field: 'options',
        got: o,
      },
    );
  // an outside is the whole frame's, its feet and end caps with its beams: made once to find what they add round the
  // beams, then again with the beams that much smaller
  let m;
  try {
    m = generate(kind, o, [0, 0, 0]);
  } catch (e) {
    rethrowUnloaded(e);
    // an outside too small for the beams, or for the join's taps, is refused counting the feet and caps as well: what
    // they add does not hang on the size, so it is read from the same frame made a metre larger each way
    const roomy = Array.isArray(o.outside) && o.inside == null && o.outside.every((v) => typeof v === 'number');
    let less = null;
    try {
      if (roomy) less = addedBy(kind, generate(kind, { ...o, outside: o.outside.map((v) => v + 1000) }, [0, 0, 0]));
    } catch (failed) {
      rethrowUnloaded(failed);
      less = null; // (the larger frame is refused as well: the refusal at the size asked stands)
    }
    if (!less?.some((x) => Math.abs(x) > 1e-9)) throw e;
    return generate(kind, o, less);
  }
  if (m.by !== 'outside') return m;
  const less = addedBy(kind, m);
  return less.some((x) => Math.abs(x) > 1e-9) ? generate(kind, o, less) : m;
}

// What the feet and end caps of a frame made from an outside add round its beams, along each axis (a portal's depth
// is the profile's own, so nothing there)
function addedBy(kind, m) {
  const asked = kind === 'portal' ? [m.outside[0], m.width, m.outside[2]] : m.outside;
  return m.envelope.size.map((v, k) => (kind === 'portal' && k === 1 ? 0 : r3(v - asked[k])));
}

// A frame from a size, with an outside request less what the feet and end caps add along each axis (less)
function generate(kind, o, less) {
  const spec = FRAME_KINDS[kind];
  if (!spec)
    refuse(
      'frames.name',
      `frameModel: no kind of frame ${shown(kind)}: there are ${Object.keys(FRAME_KINDS).join(', ')}`,
      { field: 'name' },
    );
  const w = `frameModel: a ${kind}`;
  if (!o || typeof o !== 'object' || Array.isArray(o))
    refuse(
      'frames.input',
      `${w} takes { inside or outside, profile, join, feet, caps, braces, panels${kind === 'shelf' ? ', shelves' : ''} } (got ${shown(o)})`,
      { field: 'options', got: o },
    );
  for (const k of Object.keys(o))
    if (!KEYS.includes(k))
      refuse('frames.input', `${w} has no "${k}": it takes ${KEYS.filter((x) => x !== 'given').join(', ')}`, {
        field: k,
      });
  if ((o.inside == null) === (o.outside == null))
    refuse(
      'frames.input',
      `${w} is asked for by one size: inside (the volume it encloses) or outside (the volume it must fit in), [${spec.size.join(', ')}] in mm (got ${o.inside == null ? 'neither' : 'both'})`,
      { field: 'input' },
    );
  const by = o.inside != null ? 'inside' : 'outside',
    size = o[by];
  if (
    !Array.isArray(size) ||
    size.length !== spec.size.length ||
    !size.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0)
  )
    refuse(
      'frames.input',
      `${w}: ${by} is [${spec.size.join(', ')}], each a number of mm above 0 (got ${shown(size)})`,
      { field: 'size', got: size },
    );
  if (o.shelves != null && kind !== 'shelf')
    refuse('frames.input', `${w} has no shelves: give them on a shelf`, { field: 'input' });
  const shelves = kind === 'shelf' ? (o.shelves ?? 1) : 0;
  if (kind === 'shelf' && (!Number.isInteger(shelves) || shelves < 1 || shelves > 20))
    refuse(
      'frames.input',
      `${w}: shelves is a whole number of rings between the bottom and the top, 1 to 20 (got ${shown(o.shelves)})`,
      { field: 'shelves', got: o.shelves },
    );
  // the profile: square, so each beam's width is the same whichever way it lies
  if (typeof o.profile !== 'string' || !o.profile)
    refuse('frames.input', `${w}: profile names a square profile, such as 2020-misumi-hfs5 (got ${shown(o.profile)})`, {
      field: 'profile',
      got: o.profile,
    });
  let P;
  try {
    P = profileModel(o.profile, {}, o.given ?? {});
  } catch (e) {
    rethrowUnloaded(e);
    passOn(e, `${w}: ${reason(e)}`);
  }
  if (Math.abs(P.width - P.height) > 1e-9)
    refuse(
      'frames.fit',
      `${w}: a generated frame takes a square profile, and ${o.profile} is ${mm(P.width)} x ${mm(P.height)} mm: its beams would face differently by which way they lie. Choose a square one (2020, 3030, 4040), or write the frame out (cad frame --expand) and change its beams by hand`,
      { field: 'sizes' },
    );
  const p = P.width;
  // the join, and the arrangement it asks for
  const join = typeof o.join === 'string' ? { kind: o.join } : o.join == null ? { kind: 'blind' } : { ...o.join };
  if (!join || typeof join !== 'object' || Array.isArray(o.join))
    refuse('frames.input', `${w}: join is a kind (blind) or { kind, fitting, screw, nut } (got ${shown(o.join)})`, {
      field: 'join',
      got: o.join,
    });
  for (const k of Object.keys(join))
    if (!['kind', 'fitting', 'screw', 'nut', 'estimate'].includes(k))
      refuse('frames.input', `${w}: join takes kind, fitting, screw, nut and estimate (got "${k}")`, { field: 'join' });
  if (!FRAME_JOINS[join.kind])
    refuse(
      'frames.input',
      `${w}: join is one of ${Object.keys(FRAME_JOINS).join(', ')} (got ${shown(join.kind)})${JOINS[join.kind] ? `: a ${join.kind} join is ${JOINS[join.kind].what}, and no generator arranges corners for it. Generate with blind and change the joins by hand` : ''}`,
      { field: 'join', got: join.kind },
    );
  const arrangement = FRAME_JOINS[join.kind].corners;
  // the slots of the profile's faces: a join that holds by them is refused on a profile with none (a tube, a bar, an
  // angle), as cad's check would fail it at every join
  const slotted = Object.keys(P.faces).filter((f) => P.faces[f].some((q) => q.slot));
  if (JOINS[join.kind].slot && !slotted.length)
    refuse(
      'frames.fit',
      `${w}: a ${join.kind} join is ${JOINS[join.kind].what}, and ${o.profile} has no slot in any face, so no join a generator arranges holds a frame of it. Choose a slotted profile (2020, 3030, 4040), or draw its beams and joins by hand`,
      { field: 'sizes' },
    );
  // a printed fitting's slot nuts: every butting beam is shut at both ends by the joins there, so a nut that slides in
  // from an end cannot reach its place. The generator asks for nuts that go in through the slot's opening (drop-in)
  if (join.nut != null && join.fitting !== 'printed')
    refuse(
      'frames.input',
      `${w}: join.nut names the slot nuts a printed fitting is drawn for: give "fitting": "printed" on a bracket or gusset join, or leave nut out (got ${shown(join.nut)})`,
      { field: 'join.nut', got: join.nut },
    );
  if (join.nut != null && !THROUGH.includes(join.nut))
    refuse(
      'frames.input',
      `${w}: join.nut is a slot nut that goes in through the slot's opening, ${THROUGH.join(', ')}: every butting beam of a generated frame is shut at both ends by its joins, so a nut that slides in from an end cannot reach its place (got ${shown(join.nut)})`,
      { field: 'join.nut', got: join.nut },
    );
  buildable(w, join, o.given);
  // (every thread it may try is loaded first, or all are named at once: issue #509)
  needThreads(['M3', 'M4', 'M5', 'M6', 'M8', 'M10'], w);
  // the slot nut a printed fitting (the join's, or a brace's bracket) is drawn for: the first that goes in through the
  // opening and that the kit (or given) has for the profile's slot, drop-in first
  const nutKinds = (kind) =>
    ['M3', 'M4', 'M5', 'M6', 'M8', 'M10'].some((t) =>
      slotted.every((f) => {
        try {
          return !!nutFor(P, f, t, { kind, given: o.given ?? {} });
        } catch (failed) {
          rethrowUnloaded(failed);
          return false;
        }
      }),
    );
  const throughNut = () => THROUGH.find(nutKinds) ?? null,
    slotNames = [...new Set(slotted.flatMap((f) => P.faces[f].filter((q) => q.slot).map((q) => q.slot)))].join(', ');
  if (join.fitting === 'printed' && join.nut == null) {
    join.nut = throughNut();
    if (!join.nut)
      refuse(
        'frames.fit',
        `${w}: a printed ${join.kind} is held by slot nuts that go in through the slot's opening (${THROUGH.join(', ')}), and the kit has none for ${o.profile}'s slot (${slotNames}): give a nut set of your own in given.sets, or ${joinsInstead(P, 'printed', o.profile, slotNames, null)}`,
        { field: 'input' },
      );
  }
  if (join.fitting === 'printed' && join.nut != null && !nutKinds(join.nut))
    refuse(
      'frames.name',
      `${w}: the kit has no ${join.nut} slot nut for ${o.profile}'s slot (${slotNames})${throughNut() ? `: ${throughNut()} has one` : `: give a nut set of your own in given.sets, or ${joinsInstead(P, 'printed', o.profile, slotNames, null)}`}`,
      { field: 'input' },
    );
  if (['blind', 'end-tap'].includes(join.kind) && !P.bores.length)
    refuse(
      'frames.fit',
      `${w}: a ${join.kind} join screws into the bore in a beam's end, and ${o.profile} has none: join it with bracket or gusset`,
      { field: 'sizes' },
    );
  if (['blind', 'end-tap'].includes(join.kind)) screwFits(w, P, join, o.profile, slotNames, throughNut());
  if (arrangement === 'node' && o.feet != null && !['table', 'portal'].includes(kind))
    refuse(
      'frames.fit',
      `${w}: feet stand under an upright beam's end, and with a cube join every end of a ${kind}'s goes into a corner node: leave feet out (the node's own foot comes with the cube's fitting), or join with blind`,
      { field: 'sizes' },
    );
  if (arrangement === 'node' && o.braces?.length)
    refuse(
      'frames.fit',
      `${w}: braces put a printed corner bracket at each of a side's joins against a face, and a cube join's beams meet at nodes: brace a frame joined blind (or by another face join)`,
      { field: 'sizes' },
    );
  // a brace is a printed corner bracket beside each join of the side, where a bracket join's own bracket stands: a
  // printed one takes the brace as its web, and a bought one (or one not chosen yet) would stand in the same place
  if (o.braces?.length && join.kind === 'bracket' && join.fitting !== 'printed')
    refuse(
      'frames.fit',
      `${w}: braces put a printed corner bracket beside each of a side's joins, and a bracket join's own bracket stands where it would: join with { kind: 'bracket', fitting: 'printed' }, whose brackets the braces draw with a web across the inside corner, or join blind and brace it, or leave braces out`,
      { field: 'sizes' },
    );
  const { feet, footWith } = feetOf(w, o.feet);
  // a printed foot is screwed into its upright's end bore: its tap and screw, from its own model. Where the join drills
  // the uprights (an access or clearance hole across, at the bottom ring's centre line), the bottom ring rises up the
  // uprights by the tap's depth, so those holes, within half a width of its centre line, stand clear of the tapped end
  let fix = null,
    reach = null,
    bolts = null;
  if (FOOT_MODELS[FRAME_FEET[feet]]) {
    try {
      ({ fix, reach, bolts } = footFix(FRAME_FEET[feet], o.profile, o.given, footWith));
    } catch (e) {
      rethrowUnloaded(e);
      passOn(e, `${w}: feet: ${reason(e)}`);
    }
  }
  const lift =
    fix && arrangement === 'face' && ['box', 'shelf', 'gantry'].includes(kind) && DRILLS_POST.includes(join.kind)
      ? r3(fix.depth)
      : 0;
  // end-tap: the beams along a ring stand one width off its beams across, so their screws do not cross in the uprights
  const st = join.kind === 'end-tap' && kind !== 'portal' ? p : 0;
  const caps = o.caps ?? true;
  if (typeof caps !== 'boolean' && !(typeof caps === 'string' && caps.startsWith('fitting-')))
    refuse(
      'frames.input',
      `${w}: caps is true (printed end caps), false (none) or a bought end cap's set by name (fitting-motedis-end-cap-20-b6) (got ${shown(o.caps)})`,
      { field: 'caps', got: o.caps },
    );
  for (const k of ['braces', 'panels']) {
    const list = k === 'braces' ? o.braces : o.panels?.sides;
    if (list == null) continue;
    if (!Array.isArray(list) || !list.every((x) => typeof x === 'string'))
      refuse(
        'frames.input',
        `${w}: ${k === 'braces' ? 'braces' : 'panels.sides'} is a list of sides (${spec.sides.join(', ') || 'none on a ' + kind}) (got ${shown(list)})`,
        { field: k, got: list },
      );
    for (const s of list)
      if (!spec.sides.includes(s))
        refuse(
          'frames.fit',
          `${w}: ${k === 'braces' ? 'braces' : 'panels.sides'}: ${shown(s)} is not a side of a ${kind} closed by four beams${spec.sides.length ? `: it has ${spec.sides.join(', ')}` : ': it has none'}`,
          { field: 'sizes' },
        );
  }
  if (o.panels != null) {
    if (!spec.sides.length)
      refuse(
        'frames.fit',
        `${w} has no side closed by four beams for a panel: its legs stand open below. Panel a box or a shelf`,
        { field: 'input' },
      );
    if (
      typeof o.panels !== 'object' ||
      Array.isArray(o.panels) ||
      typeof o.panels.sheet !== 'string' ||
      !(typeof o.panels.thickness === 'number' && o.panels.thickness > 0)
    )
      refuse('frames.input', `${w}: panels is { sheet, thickness, sides } (got ${shown(o.panels)})`, {
        field: 'panels',
        got: o.panels,
      });
    for (const k of Object.keys(o.panels))
      if (!['sheet', 'thickness', 'sides'].includes(k))
        refuse('frames.input', `${w}: panels takes sheet, thickness and sides (got "${k}")`, { field: 'panels' });
  }

  // the inside and outside, [x, y, z]: what the beams add round the inside, by kind
  const add =
    kind === 'portal'
      ? [2 * p, 0, p]
      : kind === 'table'
        ? [2 * p, 2 * p, p + st]
        : kind === 'gantry'
          ? [2 * p, 2 * p, 3 * p + lift + st]
          : [2 * p, 2 * p, 2 * p + lift + 2 * st];
  const given3 = kind === 'portal' ? [size[0], null, size[1]] : size;
  const inside = [0, 1, 2].map((k) =>
    kind === 'portal' && k === 1 ? 0 : by === 'inside' ? given3[k] : given3[k] - add[k] - less[k],
  );
  const outside = inside.map((v, k) => (kind === 'portal' && k === 1 ? p : v + add[k]));
  const bay = shelves ? (inside[2] - shelves * (p + st)) / (shelves + 1) : inside[2];
  const short = [0, 1, 2].filter((k) => !(kind === 'portal' && k === 1) && !(inside[k] > 0));
  const named = (k) => spec.size[kind === 'portal' && k === 2 ? 1 : k];
  if (short.length) {
    const k = short[0];
    refuse(
      'frames.fit',
      `${w}: ${by === 'outside' ? `an outside ${named(k)} of ${mm(given3[k])} mm leaves no room inside: its beams take ${mm(add[k])} mm of it in ${o.profile}${less[k] > 0 ? `, and its feet and end caps ${mm(less[k])} mm` : ''}` : `the ${named(k)} is above 0`}`,
      { field: 'sizes' },
    );
  }
  if (!(bay > 0))
    refuse(
      'frames.fit',
      `${w}: ${shelves} shelves of ${mm(p)} mm leave no clear bay in ${mm(inside[2])} mm${by === 'outside' ? ' inside' : ''}${st ? ` (an end-tap ring takes two widths)` : ''}`,
      { field: 'sizes' },
    );
  // a blind or end-tap join taps each end of a beam that butts between two uprights: the beam holds both taps
  if (['blind', 'end-tap'].includes(join.kind)) tapsFit(w, P, join, kind, by, inside, add, less);
  const [OW, OD, OH] = outside,
    h = p / 2;
  const beams = [],
    joins = [],
    ends = [],
    panels = [];
  const beam = (id, role, from, to) => {
    const length = r3(Math.hypot(...to.map((v, k) => v - from[k])));
    beams.push({ id, role, length, from: from.map(r3), to: to.map(r3) });
    return id;
  };

  // the levels: the heights of the rings' centre lines, from the bottom
  const rings =
    kind === 'table'
      ? [OH - h]
      : kind === 'portal'
        ? [OH - h]
        : Array.from({ length: shelves + 2 }, (_, k) => k * (bay + p + st) + h + lift);
  const xs = [h, OW - h],
    ys = kind === 'portal' ? [h] : [h, OD - h];
  const corners = ys.flatMap((y) => xs.map((x) => [x, y])); // z1 (front left), z2 (front right), z3 (back left), z4 (back right)
  const top = kind === 'gantry' ? rings.length - 1 : -1; // (a gantry's top ring has no beams across x: g rides there)
  const alongAt = (z, r) => (r === top ? z : kind === 'table' ? z - st : z + st); // (a ring's beams along y, end-tap's off its beams across)
  if (arrangement === 'face') {
    corners.forEach(([x, y], i) => beam(`z${i + 1}`, 'upright', [x, y, 0], [x, y, OH]));
    let nx = 0,
      ny = 0;
    rings.forEach((z, r) => {
      if (r !== top) for (const y of ys) beam(`x${++nx}`, 'across', [p, y, z], [OW - p, y, z]);
      if (kind !== 'portal')
        for (const x of xs) beam(`y${++ny}`, 'along', [x, p, alongAt(z, r)], [x, OD - p, alongAt(z, r)]);
    });
  } else {
    // every beam into the corner nodes: the uprights in a length between each pair of rings
    const nodes = kind === 'table' || kind === 'portal' ? [null, OH - h] : rings; // (a table's legs stand on the floor)
    corners.forEach(([x, y], i) => {
      for (let k = 0; k < nodes.length - 1; k++) {
        const z0 = nodes[k] == null ? 0 : nodes[k] + h,
          z1 = nodes[k + 1] - h;
        beam(nodes.length > 2 ? `z${i + 1}-${k + 1}` : `z${i + 1}`, 'upright', [x, y, z0], [x, y, z1]);
      }
    });
    let nx = 0,
      ny = 0;
    rings.forEach((z, r) => {
      if (r !== top) for (const y of ys) beam(`x${++nx}`, 'across', [p, y, z], [OW - p, y, z]);
      if (kind !== 'portal') for (const x of xs) beam(`y${++ny}`, 'along', [x, p, z], [x, OD - p, z]);
    });
  }

  // the joins, found from where the beams are: each end that stops short of the outside meets a beam's face (face) or
  // a corner node (node). Each is the join asked, less its estimate: that is the generator's to take, not the join's
  const each = Object.fromEntries(Object.entries(join).filter(([k]) => k !== 'estimate'));
  const braced = new Set(o.braces ?? []);
  const sideOf = (b) => {
    const m = b.from.map((v, k) => (v + b.to[k]) / 2),
      out = [];
    if (b.role !== 'along' && Math.abs(m[1] - h) < 1e-6) out.push('front');
    if (b.role !== 'along' && Math.abs(m[1] - (OD - h)) < 1e-6 && kind !== 'portal') out.push('back');
    if (b.role !== 'across' && Math.abs(m[0] - h) < 1e-6) out.push('left');
    if (b.role !== 'across' && Math.abs(m[0] - (OW - h)) < 1e-6) out.push('right');
    return out;
  };
  const endOf = (b, e) => ({
    at: e === 'a' ? b.from : b.to,
    out: unit(sub(e === 'a' ? b.from : b.to, e === 'a' ? b.to : b.from)),
  });
  // the bore a blind or end-tap join screws into: where the end has several, the threaded one nearest the middle
  const threaded = P.bores
    .map((b, k) => ({ k, b, r: Math.hypot(...(b.at ?? [0, 0])) }))
    .filter((x) => x.b.thread)
    .sort((u, v) => u.r - v.r)[0];
  const bore = ['blind', 'end-tap'].includes(join.kind) && P.bores.length > 1 && threaded ? `.${threaded.k + 1}` : '';
  const braceNut = braced.size && arrangement === 'face' ? throughNut() : null;
  if (braced.size && arrangement === 'face' && !braceNut)
    refuse(
      'frames.fit',
      `${w}: braces put a printed corner bracket at each of a side's joins, held by slot nuts that go in through the slot's opening (${THROUGH.join(', ')}), and the kit has none for ${o.profile}'s slot (${slotNames}): give a nut set of your own in given.sets, or leave braces out`,
      { field: 'input' },
    );
  // a brace is added to the join asked for at each corner of a braced side, never in its place: the join stays (its
  // screw, its drilling), and a printed corner bracket on slot nuts goes in beside it, so bracing a side only stiffens
  // it (cad's frame model adds the two springs at that end). Where the join asked is a printed bracket already, the
  // brace is its web: the bracket is drawn braced, about twice as stiff, as two brackets would stand in one place
  let bracedAt = 0; // (the corners a brace stiffens)
  const braceOf = () => ({ kind: 'bracket', fitting: 'printed', nut: braceNut });
  if (arrangement === 'face') {
    for (const b of beams.filter((x) => x.role !== 'upright'))
      for (const e of ['a', 'b']) {
        const E = endOf(b, e),
          meet = E.at.map((v, k) => v + E.out[k] * h); // the centre line of the beam it meets
        const post = beams.find(
          (q) =>
            q.role === 'upright' &&
            Math.abs(q.from[0] - meet[0]) < 1e-6 &&
            Math.abs(q.from[1] - meet[1]) < 1e-6 &&
            meet[2] >= q.from[2] - 1e-6 &&
            meet[2] <= q.to[2] + 1e-6,
        );
        if (!post)
          refuse(
            'frames.fault',
            `${w}: ${b.id}'s end ${e} meets no upright beam (this is a fault in the generator, not in the request)`,
            { field: 'sizes' },
          );
        const face = faceOf(
            post,
            E.out.map((c) => -c),
          ),
          along = r3(E.at[2] - post.from[2]);
        const side = sideOf(b).find((s) => braced.has(s));
        // a printed gusset lies on a face of the post square to this beam: the one looking out of the frame, so it never
        // lands on the face where the corner's third beam butts (across the frame's middle from the post)
        const k = Math.abs(E.out[0]) > 0.5 ? 1 : 0,
          out = [0, 0, 0];
        out[k] = post.from[k] < (k === 0 ? OW : OD) / 2 ? -1 : 1;
        // On a gantry's top side beams (the moving beam's track) it is an L: the post runs one width above them, so a T's
        // bar would rise beside the post, and the inside round between it and the arm along the side beam stands in the
        // moving beam's path, where its end and end cap pass at either end of its travel
        const track = kind === 'gantry' && b.role === 'along' && Math.abs(E.at[2] - rings.at(-1)) < 1e-6;
        const plate =
          join.kind === 'gusset' && join.fitting === 'printed'
            ? { face: faceOf(post, out), ...(track ? { shape: 'L' } : {}) }
            : {};
        const at = { a: `${b.id}.${e}`, b: `${post.id}.${face}@${mm(along)}` };
        const webbed = side && join.kind === 'bracket' && join.fitting === 'printed';
        joins.push({ ...each, ...at, a: at.a + bore, ...plate, ...(webbed ? { brace: true } : {}) });
        if (side && !webbed) joins.push({ ...braceOf(), ...at });
        if (side) bracedAt++;
      }
  } else {
    // ends grouped by the node they reach; one beam's end is the node's hub (the beam along x, else along y), every
    // other end there joined to it, so no two joined beams lie on one line
    const nodes = new Map();
    for (const b of beams)
      for (const e of ['a', 'b']) {
        const E = endOf(b, e),
          c = E.at.map((v, k) => r3(v + E.out[k] * h)),
          key = c.join(',');
        if (b.role === 'upright' && E.at[2] < 1e-6) continue; // a leg's foot on the floor
        if (!nodes.has(key)) nodes.set(key, []);
        nodes.get(key).push({ b, e });
      }
    const rank = { across: 0, along: 1, upright: 2 };
    for (const list of nodes.values()) {
      list.sort((u, v) => rank[u.b.role] - rank[v.b.role]);
      const [hub, ...rest] = list;
      for (const x of rest) joins.push({ ...each, a: `${x.b.id}.${x.e}`, b: `${hub.b.id}.${hub.e}` }); // (braces are refused with cube corners)
    }
  }

  // the ends no join covers: feet under the uprights' lower ends, caps on the rest
  const covered = new Set();
  for (const j of joins) {
    covered.add(j.a.split('.').slice(0, 2).join('.'));
    if (/\.[ab]$/.test(j.b)) covered.add(j.b);
  }
  for (const b of beams)
    for (const e of ['a', 'b']) {
      const at = `${b.id}.${e}`;
      if (covered.has(at)) continue;
      const low = b.role === 'upright' && e === 'a' && b.from[2] < 1e-6;
      if (low && o.feet != null)
        ends.push({
          id: `foot-${b.id}`,
          at,
          ...(FRAME_FEET[feet] ? { fitting: FRAME_FEET[feet] } : { bought: feet }),
          ...(Object.keys(footWith).length ? { with: { ...footWith } } : {}),
          role: 'foot',
          ...(fix
            ? {
                tap: { op: 'tap', at: `${e}${fix.bore}`, thread: fix.thread, depth: fix.depth },
                screw: `${fix.thread} ${fix.head}`,
              }
            : {}),
          ...(bolts ? { bolts: { ...bolts } } : {}),
        });
      else if (caps)
        ends.push({
          id: `cap-${b.id}-${e}`,
          at,
          ...(caps === true ? { fitting: 'end-cap' } : { bought: caps }),
          role: 'cap',
        });
    }

  // a gantry's moving beam: across the two top side beams, lying on them, from the front to the back. The uprights run
  // one width above the side beams, to the outside height, so g lies between their tops: its bottom on the side beams'
  // top faces (OH - p), its top level with the uprights' (OH), and FRAME_GEN.clear keeps it off them at either end
  let moving = null;
  if (kind === 'gantry') {
    const clear = FRAME_GEN.clear.value,
      z = OH - h,
      start = p + clear + h,
      travel = r3(OD - 2 * p - 2 * clear - p);
    if (!(travel > 0))
      refuse(
        'frames.fit',
        `${w}: its depth leaves the moving beam no travel: ${mm(inside[1])} mm inside, less the beam's own ${mm(p)} mm and ${mm(clear)} mm clear at each end (FRAME_GEN.clear)`,
        { field: 'sizes' },
      );
    const track = beams.find(
      (b) => b.role === 'along' && Math.abs(b.from[2] - rings.at(-1)) < 1e-6 && Math.abs(b.from[0] - h) < 1e-6,
    );
    moving = {
      id: 'g',
      role: 'moving',
      length: r3(OW),
      from: [0, r3(start), r3(z)],
      to: [r3(OW), r3(start), r3(z)],
      track: track.id,
      along: [0, 1, 0],
      travel,
    };
    if (caps)
      for (const e of ['a', 'b'])
        ends.push({
          id: `cap-g-${e}`,
          at: `g.${e}`,
          ...(caps === true ? { fitting: 'end-cap' } : { bought: caps }),
          role: 'cap',
        });
  }

  // the whole frame's envelope: the beams' outside, and the feet and end caps fitted at their ends, each reaching out
  // of its end and past the beam's outline (from: its lowest corner, the beams' outside starting at the origin). An
  // outside request is held to it; where a foot's reach is not known (a castor), the envelope is not either
  const envelope = envelopeOf([...beams, ...(moving ? [moving] : [])], ends, outside, h, (e) =>
    e.role === 'foot' ? (e.bought ? boughtReach(e.bought, o.given) : reach) : capReach(e, o.given),
  );
  if (by === 'outside' && !envelope)
    refuse(
      'frames.fit',
      `${w}: an outside is the space the whole frame fits in, its feet with it, and ${feet === 'castor' ? "a castor plate's castor is bought and not drawn" : `${shown(feet)} gives no height`}, so how far it reaches below the beams is not known: ask for the frame by its inside, and allow for its feet's height from their maker's drawing`,
      { field: 'sizes' },
    );

  // panels: one sheet over each side, from its lowest beam to its highest, on the two uprights at its edges (a shelf's
  // rings between lie under it, so the sheet closes every bay of the side, its clips only round its edge)
  if (o.panels) {
    if (arrangement === 'node' && shelves)
      refuse(
        'frames.fit',
        `${w}: a panel lies on one upright beam at each edge, and a shelf joined by cube nodes has its uprights in lengths between the rings: join it blind (or by another face join) to panel it`,
        { field: 'sizes' },
      );
    for (const s of o.panels.sides ?? spec.sides) {
      const inSide = (b) => sideOf(b).includes(s),
        flat = beams.filter((b) => b.role !== 'upright' && inSide(b)).sort((u, v) => u.from[2] - v.from[2]);
      const ups = beams
        .filter((b) => b.role === 'upright' && inSide(b))
        .sort((u, v) => (s === 'left' || s === 'right' ? u.from[1] - v.from[1] : u.from[0] - v.from[0]));
      panels.push({
        id: `panel-${s}`,
        sheet: o.panels.sheet,
        thickness: o.panels.thickness,
        bay: [flat[0].id, ups[1].id, flat.at(-1).id, ups[0].id],
        out: SIDE_OUT[s],
        nut: 'drop-in',
      });
    }
  }

  const lengths = [];
  for (const b of [...beams, ...(moving ? [moving] : [])]) {
    const l = lengths.find((x) => Math.abs(x.length - b.length) < 1e-6);
    if (l) {
      l.count++;
      l.ids.push(b.id);
    } else lengths.push({ length: b.length, count: 1, ids: [b.id] });
  }
  lengths.sort((u, v) => v.length - u.length);
  return {
    kind,
    profile: o.profile,
    width: p,
    join,
    arrangement,
    by,
    lift,
    inside: inside.map(r3),
    outside: outside.map(r3),
    envelope,
    ...(kind === 'shelf' ? { shelves, bay: r3(bay) } : {}),
    beams,
    joins,
    braced: bracedAt,
    ends,
    panels,
    moving,
    lengths,
  };
}

// How far a bought foot reaches below the beam's end (along, as the kit draws it: a levelling foot screwed fully home,
// to its stand height) and from the beam's centre line (across, its base's half), or null where its set does not say
function boughtReach(name, given) {
  let m;
  try {
    m = boughtFittingModel(name, { given: given ?? {} });
  } catch (failed) {
    rethrowUnloaded(failed);
    return null; // (cad names a set it cannot read where the foot is fitted)
  }
  return m.stand != null ? { along: m.stand, across: (m.base ?? 0) / 2 } : null;
}

// How far an end cap reaches out of the beam's end and from its centre line: a printed one its plate (END_DEFAULTS.cap)
// within the beam's outline, a bought one its set's thickness and width
function capReach(e, given) {
  if (!e.bought) return { along: END_DEFAULTS.cap.value, across: 0 };
  try {
    const m = boughtFittingModel(e.bought, { given: given ?? {} });
    return { along: m.thickness || 2, across: (m.width ?? 0) / 2 }; // (2: as bought.mjs draws one that gives none)
  } catch (failed) {
    rethrowUnloaded(failed);
    return { along: 0, across: 0 }; // (cad names a set it cannot read where the cap is fitted)
  }
}

// The box round the beams' outside and every end fitting, as { size, from }, or null where a fitting's reach is not
// known. Each fitting lies on its beam's end (bars: the beams, a gantry's moving beam among them), reaching along
// out of it and across from its centre line each way, never less than the beam's own half width h
function envelopeOf(bars, ends, outside, h, reachOf) {
  const lo = [0, 0, 0],
    hi = [...outside];
  for (const e of ends) {
    const r = reachOf(e);
    if (!r) return null;
    const [id, end] = e.at.split('.'),
      b = bars.find((x) => x.id === id);
    if (!b) continue;
    const at = end === 'a' ? b.from : b.to,
      out = unit(sub(at, end === 'a' ? b.to : b.from));
    for (let k = 0; k < 3; k++) {
      const reach =
        Math.abs(out[k]) > 0.5
          ? [at[k] + out[k] * r.along]
          : [at[k] - Math.max(h, r.across), at[k] + Math.max(h, r.across)];
      lo[k] = Math.min(lo[k], ...reach);
      hi[k] = Math.max(hi[k], ...reach);
    }
  }
  return { size: hi.map((v, k) => r3(v - lo[k])), from: lo.map((v) => r3(v) || 0) };
}

// A blind or end-tap join taps both ends of every beam butting between two uprights as deep as its screw's engagement
// asks (joinTapDepth): an inside across or along shorter than two of those leaves the taps no room, and cad's check
// would fail every join's engagement and every post's overlap with its screws. Refused by name, with the least inside
function tapsFit(w, P, join, kind, by, inside, add, less) {
  const thread = join.screw
    ? String(join.screw)
        .trim()
        .split(/\s+/)[0]
        .replace(/x\d+(\.\d+)?$/i, '')
    : endBore(P)?.thread;
  let d;
  try {
    d = joinTapDepth(thread, P.material);
  } catch (failed) {
    rethrowUnloaded(failed);
    return; // (a screw that cannot be read is refused where the join is made, by name)
  }
  const least = r3(2 * d),
    span = kind === 'portal' ? [0] : [0, 1],
    k = span.find((x) => inside[x] < least - 1e-9);
  if (k == null) return;
  const n = ['width', 'depth'][k];
  refuse(
    'frames.fit',
    `${w}: ${join.kind === 'end-tap' ? 'an' : 'a'} ${join.kind} join taps each end of a beam between two uprights ${mm(d)} mm deep for its ${thread} screw (the engagement it needs, with JOIN_TAP), so that beam is at least ${mm(least)} mm long, and an inside ${n} of ${mm(inside[k])} mm makes it shorter: give an inside of at least ${mm(least)} mm across and along${by === 'outside' ? ` (an outside ${n} of ${mm(least + add[k] + less[k])} mm)` : ''}`,
    { field: 'input' },
  );
}

// The bought sets of a kind of fitting (bought.mjs' fitting_kind), the kit's and those given
function setsOf(fittingKind, given) {
  every('fitting', 'a generated join'); // (the kit's bought fittings are all read: refused until they are loaded)
  return boughtFittings(given ?? {}).filter((n) => {
    try {
      return boughtFittingModel(n, { given: given ?? {} }).fittingKind === fittingKind;
    } catch (failed) {
      rethrowUnloaded(failed);
      return false; // (a set that cannot be read is no choice; cad names its fault where it is used)
    }
  });
}

// Whether the kit can build the join asked (FRAME_JOINS' builds): refused by name where it cannot, unless the join
// asks for an estimate, and an estimate refused where the join is built as it stands
function buildable(w, join, given) {
  const spec = JOINS[join.kind],
    builds = FRAME_JOINS[join.kind].builds,
    est = `join { kind: '${join.kind}', estimate: true }`;
  if (join.estimate != null && join.estimate !== true)
    refuse(
      'frames.input',
      `${w}: join.estimate is true, to make a frame whose join the kit cannot build yet and have cad check it by its estimate, or left out (got ${shown(join.estimate)})`,
      { field: 'join.estimate', got: join.estimate },
    );
  if (join.fitting != null && !spec.fitting)
    refuse(
      'frames.input',
      `${w}: ${/^[aeiou]/.test(join.kind) ? 'an' : 'a'} ${join.kind} join has no fitting to choose: its screws hold it. Leave fitting out (got ${shown(join.fitting)})`,
      { field: 'fitting', got: join.fitting },
    );
  if (join.fitting === 'printed' && !spec.printed)
    refuse(
      'frames.input',
      `${w}: a ${join.kind} join's fitting is ${spec.fitting}, which the kit does not print: give a bought one's set by name${setsOf(spec.bought, given).length ? ` (${setsOf(spec.bought, given).join(', ')})` : ''}`,
      { field: 'input' },
    );
  const fitted = join.fitting != null && builds === 'with a fitting';
  if (builds === 'yes' || fitted) {
    if (join.estimate)
      refuse(
        'frames.fit',
        `${w}: a ${join.kind} join is built as it stands${fitted ? `, with its ${join.fitting === 'printed' ? 'printed' : 'bought'} fitting` : ''}: leave estimate out`,
        { field: 'sizes' },
      );
    return;
  }
  if (join.estimate) return;
  if (builds === 'no')
    refuse(
      'frames.fit',
      `${w}: a ${join.kind} join is ${spec.what}, and ${spec.fitting} comes with ${spec.later}: a frame joined ${join.kind} cannot be built yet. Join it with blind, end-tap, or a printed bracket or gusset, or give ${est} to make it all the same, its joins checked by their estimate (cad warns at every one that no fitting is drawn)`,
      { field: 'sizes' },
    );
  const sets = setsOf(spec.bought, given),
    ways = [
      ...(spec.printed ? ['"printed", which the kit draws'] : []),
      ...(sets.length
        ? [`a bought one by its set, ${sets.map((x) => `"${x}"`).join(' or ')}`]
        : spec.printed
          ? []
          : [`a bought one's set of your own in given.sets (the kit has none)`]),
    ];
  refuse(
    'frames.fit',
    `${w}: a ${join.kind} join is ${spec.what}, and no fitting is given, so the kit draws no ${spec.fitting.replace(/^an? /, '')} and buys none: give its fitting, ${ways.join(', or ')}, or give ${est} to make it all the same, its joins checked by their estimate (cad warns at every one that no fitting is drawn)`,
    { field: 'sizes' },
  );
}

// The bore a blind or end-tap join screws into: where the end has several, the threaded one nearest the middle (any,
// where none names a thread)
const endBore = (P) =>
  [...P.bores].sort(
    (u, v) => !!v.thread - !!u.thread || Math.hypot(...(u.at ?? [0, 0])) - Math.hypot(...(v.at ?? [0, 0])),
  )[0] ?? null;
// the threads a generator tries in an end bore when it says which screw would do
const END_THREADS = ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'];
const headOf = (kind) => (kind === 'blind' ? 'button' : 'cap');

// What stops a blind or end-tap join's screw in this profile, as cad's check would find it, or null where it fits: its
// thread is cut in the end bore (so wider than the bore), it passes between the lips of the post's slot (blind: into
// its cavity; end-tap: right across the post), a blind join's head goes into the cavity under the lips, and an end-tap
// join's clearance hole drilled across the post (ISO 273's medium series) is no wider than the slot's opening, which it
// would otherwise break into on both sides (cad's beam.op, fasten.clearance and fasten.seat)
function screwFault(P, kind, thread, head, profile, from = 'join.screw') {
  let fx;
  try {
    fx = fixingModel(thread.replace(/x\d+(\.\d+)?$/, ''));
  } catch (failed) {
    rethrowUnloaded(failed);
    return null;
  } // (joinModel refuses a screw it cannot read)
  const f = fx.figures,
    val = (k) => f[k]?.value ?? null,
    hole = val('clearance'),
    across = head === 'button' ? val('button_head') : val('head'),
    high = head === 'button' ? val('button_head_height') : val('head_height');
  const bore = endBore(P),
    a = `${kind === 'end-tap' ? 'an' : 'a'} ${kind} join's ${thread} screw (${from})`;
  if (bore && bore.diameter >= fx.major - 1e-9)
    return {
      why: 'tap',
      text: `${a} is cut in ${profile}'s end bore, and the bore is Ø${mm(bore.diameter)} mm, as wide as its ${mm(fx.major)} mm thread, so no thread can be cut in it`,
    };
  for (const name of new Set(
    Object.values(P.faces)
      .flat()
      .filter((q) => q.slot)
      .map((q) => q.slot),
  )) {
    const sl = P.slots[name],
      room = sl.straight > 0 ? sl.straight : sl.cavityDepth - sl.lip;
    if (fx.major > sl.opening + 1e-9)
      return {
        why: 'opening',
        text: `${a} passes between the lips of the post's slot, and ${name} opens ${mm(sl.opening)} mm, narrower than its ${mm(fx.major)} mm`,
      };
    if (kind === 'end-tap' && hole != null && hole > sl.opening + 1e-9)
      return {
        why: 'lips',
        text: `${a} passes a Ø${mm(hole)} mm clearance hole drilled across the post (ISO 273's medium series), and ${name} opens ${mm(sl.opening)} mm, so the hole breaks into the slot's lips on both sides, where a nut loses its grip (cad's beam.op warns of it twice a join)`,
      };
    if (kind === 'blind' && across != null && across > sl.cavityWidth + 1e-9)
      return {
        why: 'head',
        text: `${a}: its ${head} head, ${mm(across)} mm across, goes into the post's slot, and ${name} is ${mm(sl.cavityWidth)} mm wide under its lips`,
      };
    if (kind === 'blind' && high != null && high > room + 1e-9)
      return {
        why: 'head',
        text: `${a}: its ${head} head, ${mm(high)} mm high, goes under the lips of the post's slot, and ${name} has ${mm(room)} mm there`,
      };
  }
  const key = kind === 'blind' && head === 'button' ? keyFault(P, thread.replace(/x\d+(\.\d+)?$/, '')) : null;
  if (key) return { why: 'key', text: `${a}: ${key}` };
  return null;
}

// Whether a blind join's hex key reaches its button head in the post's slot through the access hole drilled across the
// post, at every slotted face a join meets (blindKeyBlocked, as cad's fasten.access asks it of the built frame): a slot
// floor that slants down to a narrow groove (OpenBeam's) stands in its way. Null where it reaches, else why not
const keyFaults = new Map();
function keyFault(P, thread) {
  const k = `${P.name}|${thread}|${JSON.stringify(P.slots)}`;
  if (!keyFaults.has(k)) {
    let why = null;
    try {
      const B = beamModel(P, { length: 100 }),
        fx = fixingModel(`${thread} button`);
      for (const place of B.places.filter((q) => q.slot && P.slots[q.slot])) {
        why = blindKeyBlocked(B, place, P.slots[place.slot], thread, fx, P.name.replace(/^profile-/, ''));
        if (why) break;
      }
    } catch (failed) {
      rethrowUnloaded(failed);
      why = null; // (a beam or screw that cannot be modelled is refused where the join is made, by name)
    }
    keyFaults.set(k, why);
  }
  return keyFaults.get(k);
}

// The screws (as join.screw takes them) a blind or end-tap join could take in this profile, none where it has no bore
const endScrews = (P, kind, profile) =>
  P.bores.length && (needThreads(END_THREADS, `${profile}'s end bore`), true)
    ? END_THREADS.filter((t) => !screwFault(P, kind, t, headOf(kind), profile)).map((t) => `${t} ${headOf(kind)}`)
    : [];

// The joins a generator takes in this profile, other than the one refused (blind, end-tap or printed), each as the
// remedy says it: the end joins with the screw they would need where their default does not fit, a printed bracket or
// gusset where the kit has a nut that goes in through the slot's opening. Where none is left, it says the two ways that
// remain, neither checked clean by the kit's own sets alone
function joinsInstead(P, but, profile, slotNames, printedNut) {
  const ok = [],
    bore = endBore(P);
  for (const kind of ['blind', 'end-tap']) {
    if (kind === but) continue;
    const s = endScrews(P, kind, profile);
    if (!s.length) continue;
    const plain = bore?.thread && s.includes(`${bore.thread} ${headOf(kind)}`);
    ok.push(plain ? kind : `${kind} with join.screw ${s.join(' or ')}`);
  }
  if (but !== 'printed' && printedNut) ok.push('a printed bracket or gusset (fitting printed)');
  if (ok.length) return `join it with ${ok.join(', or ')}`;
  const nut =
    but === 'printed'
      ? ''
      : `, or give a slot nut set of your own for ${slotNames} in given.sets and join with a printed bracket or gusset`;
  return `join it with { kind: 'bracket', estimate: true } (or a gusset): a corner the kit draws no fitting for, made all the same and checked by its estimate (join.fitting warns at every join)${nut}. The kit has no other join for ${profile} that checks clean`;
}

// A blind or end-tap join's screw against the profile's end bore and slots, refused by name where the check would fail
// it, with the screws that would fit or, where none does, the joins that are left
function screwFits(w, P, join, profile, slotNames, printedNut) {
  const [given, givenHead] = join.screw ? String(join.screw).trim().split(/\s+/) : [];
  const thread = given ?? endBore(P)?.thread,
    head = givenHead ?? headOf(join.kind);
  if (!thread) return;
  const fault = screwFault(P, join.kind, thread, head, profile, join.screw ? 'join.screw' : `${profile}'s end thread`);
  if (!fault) return;
  const fits = endScrews(P, join.kind, profile),
    instead = joinsInstead(P, join.kind, profile, slotNames, printedNut),
    bore = endBore(P);
  const what =
    join.kind === 'blind'
      ? `cuts a thread in the Ø${mm(bore.diameter)} mm end bore, passes between the slot's lips and has a button head that fits under them, where a hex key through the access hole reaches it`
      : `cuts a thread in the Ø${mm(bore.diameter)} mm end bore and passes between the slot's lips through a clearance hole no wider than their opening`;
  refuse(
    'frames.fit',
    `${w}: ${fault.text}: ${fits.length ? `give join.screw ${fits.join(' or ')}, which fit, or ${instead}` : `no screw from ${END_THREADS[0]} to ${END_THREADS.at(-1)} ${what}, so ${profile} takes no ${join.kind} join. ${instead[0].toUpperCase()}${instead.slice(1)}`}`,
    { field: 'sizes' },
  );
}

const sub = (a, b) => a.map((v, k) => v - b[k]);
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};

// The face of an upright beam (placed by its ends, roll 0: top toward +y, back toward +x) that looks along n
function faceOf(post, n) {
  const faces = { back: [1, 0, 0], front: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] };
  return Object.keys(faces).find((k) => faces[k].every((c, i) => Math.abs(c - n[i]) < 1e-6));
}

/** A box: four upright beams and a ring of four at the bottom and the top. @param {object} o as frameModel's */
export const box = (o) => frameModel('box', o);
/** A portal: two legs and a beam across their tops; inside and outside are [width, height]. @param {object} o as frameModel's */
export const portal = (o) => frameModel('portal', o);
/** A table: four legs and a ring at the top; height is the clear height under it. @param {object} o as frameModel's */
export const table = (o) => frameModel('table', o);
/** A gantry: a box without its top beams across, and a beam riding along the two top side beams. @param {object} o as frameModel's */
export const gantry = (o) => frameModel('gantry', o);
/** A shelf: a box with rings between, spacing its height into equal clear bays. @param {object} o as frameModel's */
export const shelf = (o) => frameModel('shelf', o);
