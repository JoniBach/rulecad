// v.fixings: @rulecad/fixings as a design gets it, bound to its project. Every function is fixingsFor's, so it reads
// the workspace's own thread sets before the kit's, the project's printer, and the design's booleans (v.ops); where a
// call names no material, the part's is taken (the object's own where it names one, else the project's: design.mjs
// fixingsContext) for what a thread is in or a head sits on (a hole, engagement, stripping, seating: never a screw's
// own steel), and for what a pin, a magnet, a printed bolt or a snapped lid is held in or printed in. What each call
// found is kept, so cad check says what every hole and seat was drawn to. In an object that is not printed (a
// reference: a bought circuit board, drilled by its maker), a hole is drawn to its rule's figure as it stands, with no
// hole compensation. Each snap pin the design draws itself
// (v.fixings.snapPin, or v.flexures.snapPin, the same function) is recorded by its figures, so cad check holds it to
// the strain a pin named as a fastener is held to (lib/drawn-pins.mjs; issue #752). No files are read here: the
// sandbox's runner uses it as the build does, and hands the pins back in its reply.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { fixingsFor } from '@rulecad/fixings';
import { readMaterial, MATERIAL_SETS } from '@rulecad/fixings/internal';

// The functions whose material is the part's (the plastic a pilot is formed in, what a thread or a head bears on)
const IN_PART = ['hole', 'holeModel', 'engagement', 'stripping', 'seating'];
// And those whose sums need its strength: the part's own too, a metal's as a plastic's. "plastic" alone names none, so
// they take their own default, PLA
const BY_STRENGTH = [
  'pinModel',
  'pinHole',
  'pin',
  'magnetSeatModel',
  'magnetSeat',
  'annularSnapModel',
  'annularBead',
  'annularGroove',
];
// A printed bolt is a print whatever it is drawn in: in a metal part, the project's plastic, as a bolt an assembly names
const PRINTS = ['printedBoltModel', 'printedBolt'];
/**
 * The set whose density, stiffness and Poisson's ratio stand in for a metal named only by its class: aluminium alloys
 * differ in these by a few parts in a hundred (rules/al*.json), as steels do. Their strengths differ several times over,
 * so none is taken: what needs one says that the alloy has to be named.
 */
export const STANDS_FOR = Object.freeze({ aluminium: 'al6061', steel: 's275' });
// What a finding rests on a strength for, in a metal that names no alloy: said not to be judged, in place of a verdict on
// the figures of the set that stands in (a magnet held by glue or by the floor under it rests on none)
const RESTS_ON_STRENGTH = {
  'pin.strain': () => "the snap pin's strain",
  'pin.strength': () => 'what the pin and its hole carry',
  'magnet.wall': () => "the pocket's wall under the press",
  'magnet.pullout': (x) => (x.values?.margin != null ? "the pocket's hold on the magnet" : null),
};
/** What a check says of a part whose metal names no alloy, so has no strength known. @param {string[]} names */
export const alloyWanted = (names) =>
  `no strength is known for ${names.join(' or ')}: name the alloy, one the kit has a rule set for (al6061, al7075, s275, ss304) or a rule set of the workspace's`;
// The functions that draw a hole to a figure and add the printer's hole compensation to it, which take printed: false
const HOLES = ['hole', 'holeModel'];
// fixings' load step (issue #509): every thread set is loaded before a design runs (kit-sets.mjs), so these are no-ops
// for the kit's sets, and refuse a name fixings does not read
const LOAD_STEP = ['load', 'isLoaded', 'ruleSets'];
const isOptions = (o) => o && typeof o === 'object' && !Array.isArray(o);
/** A drawn snap pin's figures, as snapPin takes them, with its defaults: what a pin record holds besides its count. */
export const PIN_FIGURES = ['diameter', 'length', 'lip', 'slot', 'gap', 'lead', 'back', 'head'];
// snapPin's defaults (@rulecad/fixings pins.mjs): slot and head left null, worked out from the others. A figure that
// is not a number is kept as null, which cad check says it cannot check
const PIN_DEFAULTS = { lip: 0.4, slot: null, gap: 1, lead: 45, back: 45, head: null };
const figure = (x) => (x == null ? null : Number.isFinite(Number(x)) ? Number(x) : null);

/**
 * @rulecad/fixings bound to a design's project, with what its calls found.
 * @param {{ sets?: object, printer?: object, material?: string | null, plastic?: string | null, ops?: object,
 *   printed?: boolean }} context sets: the workspace's rule sets by name (threads, materials); printer: the printer's
 *   rule set ({ name, rules }); material: the part's (its object's own, else the project's); plastic: the project's,
 *   where the part is of a metal, for a bolt printed for it; ops: v.ops; printed: false for an object that is not printed (a
 *   reference), whose holes then get no hole compensation unless a call says printed itself
 * @param {{ snapPin?: Function }} [flexures] @rulecad/flexures, whose snapPin is recorded as v.fixings' is
 * @returns {{ fixings: Record<string, Function>, flexures: object | undefined, found: () => object[],
 *   pins: () => object[], used: () => boolean }} fixings: v.fixings; flexures: v.flexures, its snapPin recorded;
 *   found: the findings of every model made, each said once (values.count where it came up again); pins: each snap pin
 *   drawn, by its figures (PIN_FIGURES, null where left to snapPin) and how many alike; used: whether the design called
 *   any of v.fixings
 */
export function designFixings({ sets, printer, material, plastic, ops, printed = true } = {}, flexures = undefined) {
  const bound = fixingsFor({
    ...(sets && Object.keys(sets).length ? { sets } : {}),
    ...(printer ? { printer } : {}),
    ...(ops ? { ops } : {}),
  });
  // What each function is handed as the part's material where a call names none
  const read = material ? readMaterial(material, sets) : null,
    metal = !!read && read.cls !== 'plastic',
    stand = metal && !read.set ? MATERIAL_SETS[STANDS_FOR[read.cls]] : null,
    byStrength = !read ? null : stand ? { ...stand, name: read.name } : read.set ? material : null,
    handed = (k) =>
      IN_PART.includes(k)
        ? material
        : BY_STRENGTH.includes(k)
          ? byStrength
          : PRINTS.includes(k)
            ? metal
              ? plastic
              : byStrength
            : null;
  const notJudged = (x) => {
    const what = RESTS_ON_STRENGTH[x?.code]?.(x);
    return what ? { level: 'info', code: x.code, text: `${what} is not judged: ${alloyWanted([read.name])}` } : x;
  };
  const found = new Map();
  let calls = 0;
  const keep = (r) => {
    const list = Array.isArray(r) ? r : (r?.model ?? r)?.findings;
    if (Array.isArray(list))
      for (const x of list) {
        if (!x || typeof x.text !== 'string' || typeof x.level !== 'string') continue;
        const k = `${x.level}|${x.code}|${x.text}`,
          had = found.get(k);
        if (had) had.values = { ...had.values, count: (had.values?.count ?? 1) + 1 };
        else found.set(k, { ...x });
      }
    return r;
  };
  const fixings = {};
  for (const [k, f] of Object.entries(bound)) {
    // (the load step is handed on as it is: loading a thread set is no call of the design's on v.fixings)
    if (typeof f !== 'function' || LOAD_STEP.includes(k)) {
      fixings[k] = f;
      continue;
    }
    const lead = k === 'lengthFor' ? 2 : 1; // (lengthFor takes the stack first: its options come third)
    fixings[k] = (...a) => {
      calls++;
      const drawnIn = handed(k),
        ours = drawnIn && (a[lead] === undefined || isOptions(a[lead])) && a[lead]?.material == null;
      if (ours) a[lead] = { ...a[lead], material: drawnIn };
      if (
        printed === false &&
        HOLES.includes(k) &&
        (a[lead] === undefined || isOptions(a[lead])) &&
        a[lead]?.printed == null
      )
        a[lead] = { printed: false, ...a[lead] };
      const r = f(...a),
        model = Array.isArray(r) ? null : (r?.model ?? r);
      if (ours && drawnIn === byStrength && stand && Array.isArray(model?.findings))
        model.findings = model.findings.map(notJudged);
      return keep(r);
    };
  }
  // Each snap pin drawn, by its figures: recorded once it is drawn (one snapPin refuses is no pin), alike ones counted.
  // The figures are read once, before it is drawn, and that copy is what is drawn and recorded, so the pin checked is
  // the pin drawn; a figure left out takes snapPin's default, as snapPin's own defaults do (only when left out)
  const pins = new Map();
  const drawing = (draw) => (p, o) => {
    const q = isOptions(p) ? { ...p } : p,
      g = draw(q, o),
      rec = Object.fromEntries(
        PIN_FIGURES.map((k) => [k, q?.[k] === undefined ? (PIN_DEFAULTS[k] ?? null) : figure(q[k])]),
      ),
      k = JSON.stringify(rec);
    if (pins.has(k)) pins.get(k).count++;
    else pins.set(k, { ...rec, count: 1 });
    return g;
  };
  const snap = fixings.snapPin;
  fixings.snapPin = drawing(snap);
  return {
    fixings,
    flexures: flexures && { ...flexures, snapPin: drawing(flexures.snapPin) },
    found: () => [...found.values()],
    pins: () => [...pins.values()].map((x) => ({ ...x })),
    used: () => calls > 0,
  };
}
