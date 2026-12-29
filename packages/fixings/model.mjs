// A fixing as a model from its rules: a thread, or a whole screw, nut, washer or insert on that thread, by name. Every
// thread is one rule set in @rulecad/rules, so its numbers are open data and live there, not here; a workspace's own
// rule set for a thread is used before the kit's. Also here: the name grammar, the printer's rules as fixings reads
// them, and the few rules this package adds. Units: mm, degrees, grams.
import x1c from '@rulecad/rules/x1c.mjs';
import { r3, mm, isNum, shown, near, finding, refuse } from './util.mjs';
import engagementSet from '@rulecad/rules/engagement.mjs';
import s275 from '@rulecad/rules/s275.mjs';
import ss304 from '@rulecad/rules/ss304.mjs';
import { fixingsRuleSets } from './catalogue.mjs';

// The kit's thread sets, by name, each loaded when asked (catalogue.mjs, issue #509): the index says each set's thread
// without loading it, so a thread is found by how it is written before its set is loaded
const KIT = fixingsRuleSets;
const kitThread = (name) => KIT.entry(name)?.thread;

/**
 * The rules this package adds to the threads' and the printer's own, each with what it comes from.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string, source: string, checked: string }>}
 */
export const DEFAULTS = {
  nut_sink: {
    value: 2,
    unit: 'layers',
    rule: 'A nut pocket is this many layers deeper than the nut is tall, so the nut sits under the face it went in by',
    kind: 'community',
    source: "How the kit's lever bench draws its M4 and M5 nut pockets (examples/bench: nut_height + layer * 2)",
    checked: '2026-11-15',
  },
  nut_slack: {
    value: 1,
    unit: 'layers',
    rule:
      'A nut dropped in mid-print lies at least this far under the layer printed over it, so the nozzle clears ' +
      'a nut that sits a little high',
    kind: 'estimate',
    source: 'A working margin of this package, to be measured on the fixings coupon',
    checked: '2026-11-15',
  },
  bridge_share: {
    value: 0.8,
    unit: "× the printer's bridge",
    rule:
      "A seat's flat roof is drawn no wider than this share of the longest bridge the printer spans, rising at 45° " +
      'to it where the seat is wider, so a roof that sags or a slicer that measures a little wide still prints',
    kind: 'estimate',
    source:
      'A working margin of this package (#393): the X1C slices a roof drawn 5 mm wide as 4.56 to 4.76 mm, its whole ' +
      'bridge; to be confirmed on the fixings coupon',
    checked: '2026-12-01',
  },
  pitch_diameter: {
    value: (3 * Math.sqrt(3)) / 8,
    unit: '× pitch',
    rule:
      "A 60° thread's pitch diameter is its major diameter less 0.6495 of its pitch: the diameter a threaded " +
      'length weighs as',
    kind: 'spec',
    source:
      'The ISO 68-1 basic profile, as worked at https://en.wikipedia.org/wiki/ISO_metric_screw_thread (D_p = ' +
      'D_maj - 0.649519 P)',
    checked: '2026-11-15',
  },
  steel_density: {
    ...s275.rules.density,
    rule:
      "Density of steel, for a screw's, nut's or washer's mass (the kit's S275 figure: carbon steels differ by " +
      'under 1%)',
  },
  stainless_density: { ...ss304.rules.density, rule: 'Density of 304 stainless steel (A2), for stainless hardware' },
  thread_layers: {
    value: 5,
    unit: 'layers',
    rule:
      'A printed thread needs this many layers to a pitch: a layer or two on each flank and one on the crest. ' +
      'Finer, and the layers no longer draw the tooth',
    kind: 'estimate',
    source:
      'A working figure of this package: at a 0.2 mm layer it makes M6 (1 mm pitch) the smallest metric ' +
      'thread drawn. To be measured on the fixings coupon',
    checked: '2026-11-15',
  },
  thread_lines: {
    value: 1,
    unit: 'lines',
    rule:
      "A printed thread's tooth is at least this many print lines deep, measured on the standard's basic " +
      "profile: a shallower tooth is lost in the wall's outer line",
    kind: 'estimate',
    source: 'A working figure of this package, to be measured on the fixings coupon',
    checked: '2026-11-15',
  },
  thread_crest: {
    value: 0.125,
    unit: '× pitch',
    rule:
      'The least flat left on the crest of a printed tooth whose down-facing flank has been laid back: an ' +
      'eighth of the pitch, the crest flat ISO 68-1 gives an external thread',
    kind: 'default',
    source:
      "ISO 68-1 basic profile (the outermost eighth of the triangle's height is cut off), as worked at " +
      'https://en.wikipedia.org/wiki/ISO_metric_screw_thread',
    checked: '2026-11-15',
  },
  thread_overlap: {
    value: 0.5,
    unit: "× the standard's overlap",
    rule:
      "A thread pair whose flanks overlap by less than this share of the standard's overlap, on the radius, is " +
      'warned of: its teeth are shallow, so they strip at a lower load and may skip under a load. A screw in a ' +
      'hole too wide for its thread is held to the same share of the standard tooth',
    kind: 'estimate',
    source:
      'A working line of this package (issue #391), half the standard tooth: a reasoned guess. To be checked on ' +
      'the fixings coupon, which prints M6 to M12 threads at three clearances (docs/fixings-and-frames.md, ' +
      'section 2.5)',
    checked: '2026-11-30',
  },
  shear_ratio: {
    value: 1 / Math.sqrt(3),
    unit: '× strength',
    rule:
      "A material's shear strength is taken as its tensile strength (a plastic's) or yield strength (a " +
      "metal's) over the square root of 3: an estimate. In a printed part the bond between layers and the " +
      'walls round the hole decide the real figure',
    kind: 'estimate',
    source:
      'The von Mises criterion: in pure shear a material yields at its tensile yield stress over √3, ' +
      'https://en.wikipedia.org/wiki/Von_Mises_yield_criterion',
    checked: '2026-11-15',
  },
  nut_factor: {
    value: 0.2,
    unit: 'T / (d F)',
    rule:
      'The nut factor K in T = K d F, for plain steel threads with a friction of about 0.15: an estimate. ' +
      'Preload from a torque wrench scatters by 25% lubricated and 35% dry, and a lubricated or plated screw ' +
      'has a lower K',
    kind: 'estimate',
    source:
      'Bolted joint, https://en.wikipedia.org/wiki/Bolted_joint (K about 0.20 at a friction of 0.15; the ' +
      'accuracy of each tightening method)',
    checked: '2026-11-15',
  },
  preload_share: {
    value: 0.75,
    unit: '× proof load',
    rule:
      'A screw tightened fully carries about three quarters of its proof load: the preload taken where none is ' +
      'given',
    kind: 'community',
    source:
      'Bolted joint, https://en.wikipedia.org/wiki/Bolted_joint (a preload of at least 75% of the proof load ' +
      'for structural joints, up to 90% for permanent ones)',
    checked: '2026-11-15',
  },
  insert_engagement: {
    value: 1,
    unit: '× diameter',
    rule:
      'A screw engages a brass heat-set insert by at least its own diameter, or the whole insert where that is ' +
      'shorter: an estimate, the figure the engagement rules give for steel',
    kind: 'estimate',
    source:
      "A working figure of this package, after engagement.steel in @rulecad/rules; no insert maker's figure was found",
    checked: '2026-11-15',
  },
  boss_diameter: {
    value: 2,
    unit: '× diameter',
    rule:
      'Plastic a screw forms or cuts its own thread in (a pilot, a tapped or a printed thread) stands at least ' +
      "this many of the screw's diameters across round the hole, so it does not split as the thread is formed: a " +
      "screw maker's guide for moulded bosses, taken for printed ones too",
    kind: 'community',
    source:
      'TR Fastenings, Plas-Tech 30-20 technical information (a boss of at least twice the nominal diameter, ' +
      'physical testing recommended), ' +
      'https://trfastenings.com/knowledge-base/fasteners-for-plastic/plas-tech-30-20-technical-information',
    checked: '2026-11-29',
  },
  tip_room: {
    value: 1,
    unit: 'mm',
    rule:
      "A screw's tip stops at least this far short of the bottom of a blind hole, so it tightens on its head " +
      "and not on its tip: an estimate, the millimetre an insert's blind hole is given past the insert",
    kind: 'estimate',
    source:
      "A working figure of this package, after insert_depth in the thread rule sets (the insert's length and 1 mm)",
    checked: '2026-11-15',
  },
  load_margin: {
    value: 2,
    unit: '× load',
    rule: 'A printed joint is sized to hold about twice the load it is given',
    kind: 'default',
    source: "The kit's standard for printed parts: sized from the load with about twice the margin",
    checked: '2026-11-15',
  },
  clamp_friction: {
    value: 0.3,
    unit: '× clamp force',
    rule:
      'The friction between two printed parts clamped by screws, for whether a joint slips before its screws ' +
      'bear on their holes: an estimate. No measured figure for PLA on PLA at rest was found; the figures ' +
      'found are for printed PLA sliding on steel, about 0.38 to 0.57, and 0.3 is taken under them',
    kind: 'estimate',
    source:
      'Sliding friction of printed PLA on steel: Pawlak, kinetic 0.49 ' +
      '(https://yadda.icm.edu.pl/baztech/element/' +
      'bwmeta1.element.baztech-f7c60c77-2f7e-4c4f-8d4e-f962d0c503e7/c/pawlak.pdf), ' +
      'and Sirin et al., Rapid Prototyping Journal 2023, 0.38 to 0.57 pin on disc ' +
      '(https://www.emerald.com/insight/content/doi/10.1108/RPJ-03-2022-0081/full/html); to be measured on ' +
      'the fixings coupon',
    checked: '2026-11-15',
  },
  snap_play: {
    value: 0.5,
    unit: 'mm',
    rule:
      "A snap pin's shaft may be at most this much longer than the parts it goes through: the barb clicks out " +
      'that far past the far face. Longer, and the pin rattles in its hole',
    kind: 'estimate',
    source:
      "A working figure of this package: the launcher's pins are drawn 0.2 mm (x1c.fit) longer than their " +
      'parts. No coupon row measures it, so it stays an estimate: snap pins a step longer each through one ' +
      'plate, the longest that does not rattle, would measure it',
    checked: '2026-11-21',
  },
  pin_least: {
    value: 2,
    unit: 'mm',
    rule:
      'The thinnest snap pin or printed plain pin: under this a peg is a few print lines across and breaks as ' +
      'it goes in. Thinner pins are filament or steel',
    kind: 'estimate',
    source:
      'A working figure of this package: about five 0.42 mm lines across, the thinnest the kit draws a snap ' +
      "pin (2.5 mm, the tensioner's) less a margin. No coupon row measures it (the holds coupon's thinnest " +
      'snap pin is 3 mm), so it stays an estimate: snap pins of 1.5, 2 and 2.5 mm pushed through their ' +
      'sockets, the thinnest that does not break, would measure it',
    checked: '2026-11-21',
  },
  magnet_floor: {
    value: 3,
    unit: 'layers',
    rule:
      "The least floor left under a magnet's pocket: three solid layers, so the floor prints whole and the " +
      'magnet cannot be pulled through it. A floor the magnet pulls through is also its gap, so thinner pulls ' +
      'harder',
    kind: 'estimate',
    source:
      "A working figure of this package, after Bambu Studio's default of three bottom shell layers. No " +
      "coupon row measures it (the holds coupon's pockets have a hole under them), so it stays an estimate: " +
      'pockets with floors of 2, 3 and 4 layers, the thinnest a magnet does not pull through or show ' +
      'through, would measure it',
    checked: '2026-11-21',
  },
  brass_density: {
    value: 8.47,
    unit: 'g/cm³',
    rule:
      "Density of free-machining brass CW614N (CuZn39Pb3), taken for a heat-set insert. The insert maker's " +
      'sheet names no alloy, so the alloy is assumed',
    kind: 'estimate',
    source:
      'Aalco, CW614N brass rod datasheet, ' +
      'https://www.aalco.co.uk/datasheets/Copper-and-Copper-Alloys-CW614N-Brass-Rod_31.ashx',
    checked: '2026-11-15',
  },
  snap_brief: {
    value: 0.7,
    unit: '× yield strain',
    rule:
      'An annular snap may strain a plastic to this share of its yield strain as it snaps: the guide gives ' +
      'about 70% for an amorphous plastic in a single brief snap (a partly crystalline one may go almost to ' +
      'yield). Printed PLA and PETG are amorphous and the guide lists neither, so it is applied to them ' +
      'unchecked; the yield strain is taken as strength over modulus, which sits below the real one, on the ' +
      'safe side',
    kind: 'community',
    source:
      'Bayer MaterialScience, Snap-Fit Joints for Plastics: A Design Guide, copy at ' +
      'https://fab.cba.mit.edu/classes/S62.12/people/vernelle.noel/Plastic_Snap_fit_design.pdf, page 11, ' +
      'Permissible undercut',
    checked: '2026-11-23',
  },
  snap_pin_brief: {
    value: 2.2,
    unit: '× yield strain',
    rule:
      "A snap pin's two halves may strain the plastic to this many times its yield strain at their roots as the " +
      'barb closes them, in one brief snap: each half reckoned as a springy arm from the end of its slot to the ' +
      "barb's widest point, bent by the whole barb (3 t y / 2L²), the yield strain taken as strength over modulus. " +
      "Past the 70% an annular snap may take (fixings.snap_brief), because the kit's printed pins have taken it: " +
      "by this sum the fit test's pins A, B and C bent 1.95%, 3.10% and 3.10% in PLA, up to 2.13 times the " +
      '1.46% its set gave then, and clicked through their sockets whole. It is applied to other plastics unchecked; ' +
      'pla has the strain itself (fixings.snap_pin_pla)',
    kind: 'estimate',
    source:
      "The launcher's fit test plate (examples/bench/projects/launcher/objects/fittest, PR #99): 4 mm pins, shaft " +
      '7.2 mm, the slot 9.2 mm down from the tip (ending 0.8 to 1.2 mm above the foot), barbs 0.4 and 0.6 mm, ' +
      'pushed through their sockets by hand (user, PLA, 2026-11-02, the source of x1c.snap_clearance). The ' +
      "highest, 2.13 times, is taken to the next tenth. An estimate until the holds coupon's six loose snap pins " +
      '(examples/bench/projects/benchmarks/MEASURE.md row 40) show which barbs click through without breaking: ' +
      'its 4 mm pins, the default snap pin 4x6 with barbs 0.3, 0.4 and 0.5 mm, bend 2.4%, 3.1% and 3.7%',
    checked: '2026-12-05',
  },
  snap_pin_pla: {
    value: 3.2,
    unit: '%',
    rule:
      "What a snap pin's two halves may strain at their roots in pla, by the same sum as fixings.snap_pin_brief: the " +
      "strain the kit's printed pins have taken, itself, so that it stays what was tried when pla's data sheet " +
      'gives another strength or modulus. A strength measured by whoever prints it lowers it, where ' +
      'fixings.snap_pin_brief gives less',
    kind: 'estimate',
    source:
      "The launcher's fit test plate, as for fixings.snap_pin_brief: its pins B and C bent 3.10% and clicked through " +
      "whole. The limit is that rule's 2.2 times the yield strain of the sheet pla was read from when they were " +
      'printed (39 MPa over 2680 MPa, edition V2.0)',
    checked: '2026-12-29',
  },
  snap_often: {
    value: 0.6,
    unit: '× brief strain',
    rule: 'A snap opened and closed often, as a lid is, is held to this share of the brief-snap strain',
    kind: 'community',
    source:
      'Bayer MaterialScience, Snap-Fit Joints for Plastics: A Design Guide, copy at ' +
      'https://fab.cba.mit.edu/classes/S62.12/people/vernelle.noel/Plastic_Snap_fit_design.pdf, page 12, ' +
      'Table 2: for frequent separation and rejoining, use about 60% of these values',
    checked: '2026-11-23',
  },
  snap_remote: {
    value: 3,
    unit: '× near-end force',
    rule:
      "An annular snap at least 1.8 √(d t) in from its tube's free end is about this many times as stiff as " +
      'one at the end: four times in theory, and tests rarely give more than three. Between the two the kit ' +
      'takes a straight line, an estimate',
    kind: 'community',
    source:
      'Bayer MaterialScience, Snap-Fit Joints for Plastics: A Design Guide, copy at ' +
      'https://fab.cba.mit.edu/classes/S62.12/people/vernelle.noel/Plastic_Snap_fit_design.pdf, page 22',
    checked: '2026-11-23',
  },
  snap_friction: {
    value: 0.5,
    unit: 'μ',
    rule:
      'Friction between two printed parts of one plastic sliding over each other as a snap goes home: an ' +
      'estimate. The guide lists no PLA or PETG; for the glassy plastics nearest them it gives 0.40 to 0.60 on ' +
      'steel (PS, SAN, PC, PMMA), and 1.2 times that for a plastic on itself',
    kind: 'estimate',
    source:
      'Bayer MaterialScience, Snap-Fit Joints for Plastics: A Design Guide, copy at ' +
      'https://fab.cba.mit.edu/classes/S62.12/people/vernelle.noel/Plastic_Snap_fit_design.pdf, page 15, ' +
      'Table 3',
    checked: '2026-11-23',
  },
  snap_least: {
    value: 0.2,
    unit: 'mm',
    rule:
      'The least radial undercut an annular snap is drawn with: twice x1c.hole_comp, the error a printed round ' +
      "comes out with, so the print's own error cannot take the whole of it",
    kind: 'estimate',
    source:
      'A working figure of this package, from x1c.hole_comp (0.1 mm); the fixings coupon has no snap ring ' +
      'yet to measure it',
    checked: '2026-11-23',
  },
  snap_slot: {
    value: 1,
    unit: 'mm',
    rule:
      "The width a slotted snap skirt's slots are drawn: wide enough to print apart with room to spare " +
      '(x1c.print_gap, 0.3 mm, is the narrowest gap that does) and to keep clean, and narrow enough to leave ' +
      'the fingers most of the skirt. An estimate',
    kind: 'estimate',
    source:
      'A working figure of this package, over x1c.print_gap (0.3 mm); the fixings coupon has no slotted ' +
      'skirt yet to measure it',
    checked: '2026-11-23',
  },
};

// ---------- small things every module here uses ----------
// (r3, mm, isNum, shown, near and finding are shared with frames and motors: util.mjs)
export { r3, mm, isNum, shown, near, finding };
// A key that says its own unit, last thing in its brackets: 'load (in N)', 'torque (the tightening torque, in N·mm)',
// 'hole (its diameter, in mm)'. (Not 'depth (thread engaged in the nut)', which names none and is said in mm.)
const SAYS_UNIT = /\bin (?:mm|N|N·mm|N·m|MPa)\)$/;
/**
 * A figure held to a number above 0: refused by name, with its unit, where it is not one. A key that says its own unit
 * ('load (in N)', 'torque (the tightening torque, in N·mm)') is said as it is; any other is said in `unit`, so a force
 * or a torque is never said to be in mm.
 * @param {string} what the function asking, for its refusal
 * @param {string} k the figure's name, as the refusal says it and as its field
 * @param {unknown} v the value given
 * @param {string} [unit] the unit of a key that does not say its own (default mm, as every length is)
 * @returns {number} v, where it is a number above 0
 */
export function positive(what, k, v, unit = 'mm') {
  if (!(isNum(v) && v > 0)) {
    const inUnit = SAYS_UNIT.test(k) ? '' : `, in ${unit}`;
    refuse('fixings.input', `${what}: ${k} is a number above 0${inUnit} (got ${shown(v)})`, { field: k, got: v });
  }
  return /** @type {number} */ (v);
}
/**
 * The one of `list` a mistyped word is one or two letters from (one, for a word of four letters or fewer, which two
 * edits make into most others: "slot" is no "pilot"), or null (near: the edits between them).
 * @param {unknown} v the word given @param {readonly unknown[]} list the words there are
 * @returns {unknown} the nearest of them, or null
 */
export const closestOf = (v, list) => {
  if (typeof v !== 'string') return null;
  const best = list.map((n) => [n, near(v, String(n))]).sort((x, y) => x[1] - y[1])[0];
  return best && best[1] <= (v.length <= 4 ? 1 : 2) ? best[0] : null;
};
export function oneOf(what, k, v, list) {
  if (!list.includes(v)) {
    const guess = closestOf(v, list);
    refuse(
      'fixings.input',
      `${what}: ${k} is ${list.slice(0, -1).join(', ')} or ${list.at(-1)} ` +
        `(got ${shown(v)}${guess != null ? `: did you mean ${shown(guess)}?` : ''})`,
      { field: k, got: v },
    );
  }
  return v;
}
/** What a result rests on: a figure's name, value, kind and source, without its whole rule. */
export const rest = (name, f) => ({
  name,
  value: f.value,
  ...(f.unit ? { unit: f.unit } : {}),
  kind: f.kind,
  source: f.source,
});
// (said aloud: an em-three, an eight, an eleven, an eighteen; a ten, a quarter, a tee-arr)
const article = (s) => (/^(M|8|11(?!\d)|18(?!\d)|[aeiou])/.test(s) ? 'an' : 'a');
/** "an M3", "an insert", "an 8-32 UNC", "a 1/4-20 UNC", "a PT K30", "a Tr8x2". */
export const a = (thread) => `${article(thread)} ${thread}`;

// ---------- the name grammar ----------
/**
 * The one grammar a fixing's name is read by. parseName reads it and nothing else does.
 * @type {string}
 */
export const GRAMMAR = [
  'name    = thread [ "x" length ] { word }',
  'thread  = "M" number                          metric: M3, M2.5',
  '        | size "-" count [ "UNC" | "UNF" ]    inch: 6-32, #6-32, 1/4-20, 10-32 UNF',
  '        | [ "PT" ] "K" number                 a screw for plastic: K30, PT K30',
  'length  = number [ "mm" | "in" ]              mm on a metric or plastic thread; inches on an inch thread, where',
  '                                              a fraction is read too: 1/2, 1 1/2',
  'word    = "cap" | "button" | "countersunk" | "hex" | "set" | "pan"      a screw\'s head form',
  '        | [ "hex" | "square" | "lock" ] "nut"                           a nut (hex if not said)',
  '        | "washer" | "insert"                                           a plain washer, a heat-set insert',
  "        | a variant of the thread's rule set                            torx, on a PT screw",
  '        | "printed"                                                     a screw or nut printed with its ' +
    'thread, not bought',
].join('\n');

/** The head forms a screw's name can say. */
export const HEADS = ['cap', 'button', 'countersunk', 'hex', 'set', 'pan'];
/** The kinds of nut a name can say. */
export const NUTS = ['hex', 'square', 'lock'];
const HEAD_WORDS = {
  cap: 'cap',
  socket: 'cap',
  button: 'button',
  countersunk: 'countersunk',
  csk: 'countersunk',
  flat: 'countersunk',
  hex: 'hex',
  set: 'set',
  grub: 'set',
  pan: 'pan',
};
const NUT_WORDS = { hex: 'hex', square: 'square', lock: 'lock', nyloc: 'lock' };
const NOISE = ['screw', 'bolt', 'head', 'plain', 'heat-set'];
const ITEMS = ['nut', 'washer', 'insert'];
const squash = (s) => String(s).toLowerCase().replace(/[\s#]/g, '');
// A metric size is read as a number, so 'M3.0' is M3 and 'M2.50' is M2.5: the zeros after its point say nothing
const plainSize = (s) =>
  s.replace(/^(m\d+(?:\.\d*?[1-9])?)\.?0+(?!\d)/i, (all, size) => (all.includes('.') ? size : all));
const inches = (text) => {
  const [whole, frac] = /\//.test(text)
      ? /\s/.test(text.trim())
        ? text.trim().split(/\s+/)
        : ['0', text]
      : [text, '0/1'],
    [n, d] = frac.split('/').map(Number);
  return Number(whole) + n / d;
};

/**
 * A fixing's name read by the grammar, before any rule set is looked at.
 * @param {string} name 'M3', 'M3x12 cap', '1/4-20 x 1/2 cap', 'M4 lock nut', 'K30x10 pan torx'
 * @returns {{ thread: string, form: 'metric' | 'unified' | 'plastic', length: number | null, unit: 'mm' | 'in' | null,
 * item: 'thread' | 'screw' | 'nut' | 'washer' | 'insert', head: string | null, nut: string | null, extra: string[],
 * printed?: boolean }}
 *   length: as written, in unit (null: the thread's own, mm or inches); extra: words left for the rule set's variants;
 *   printed: the word printed was said
 */
export function parseName(name) {
  const what = 'fixing name',
    help =
      `A name is a thread, then a length and what it is where it has them: 'M3', 'M3x12 cap', '1/4-20 x 1/2 ` +
      `button', 'M4 lock nut', 'M3 insert'`;
  if (typeof name !== 'string' || !name.trim())
    refuse('fixings.input', `${what}: give a name, not ${shown(name)}. ${help}`, { field: 'name', got: name });
  const s = name.trim();
  let t, thread, form;
  if ((t = /^m\s*(\d+(?:\.\d+)?)/i.exec(s))) {
    thread = plainSize(`M${t[1]}`);
    form = 'metric';
  } else if ((t = /^(?:pt\s*)?k\s*(\d+)/i.exec(s))) {
    thread = `K${t[1]}`;
    form = 'plastic';
  } else if ((t = /^#?\s*(\d+\/\d+|\d+)\s*-\s*(\d+)(?:\s*(unc|unf)\b)?/i.exec(s))) {
    thread = `${t[1]}-${t[2]}${t[3] ? ` ${t[3].toUpperCase()}` : ''}`;
    form = 'unified';
  } else
    refuse('fixings.name', `${what}: "${name}" does not start with a thread (M3, M2.5, 6-32, 1/4-20, K30). ${help}`, {
      field: 'name',
    });
  let tail = s.slice(t[0].length),
    length = null,
    unit = null;
  const l = /^\s*[x×*]\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+)\s*(mm\b|in\b|"|”)?/i.exec(tail);
  if (l) {
    length = inches(l[1]);
    unit = l[2] ? (/mm/i.test(l[2]) ? 'mm' : 'in') : null;
    tail = tail.slice(l[0].length);
    if (!(length > 0))
      refuse('fixings.input', `${what}: "${name}": a length is above 0 (got ${l[1]})`, { field: 'length', got: l[1] });
  } else if (/^\s*[x×*]/.test(tail))
    refuse('fixings.name', `${what}: "${name}": after the x comes a length (M3x12, 1/4-20 x 1/2). ${help}`, {
      field: 'sizes',
    });
  const all = tail
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean)
      .filter((w) => !NOISE.includes(w)),
    printed = all.includes('printed'),
    words = all.filter((w) => w !== 'printed');
  const items = words.filter((w) => ITEMS.includes(w));
  if (items.length > 1)
    refuse('fixings.name', `${what}: "${name}" names ${items.join(' and ')}: one thing at a time`, { field: 'sizes' });
  const item = items[0] ?? null,
    others = words.filter((w) => !ITEMS.includes(w)),
    table = item === 'nut' ? NUT_WORDS : item ? {} : HEAD_WORDS;
  const forms = [...new Set(others.filter((w) => w in table).map((w) => table[w]))],
    extra = others.filter((w) => !(w in table));
  if (forms.length > 1)
    refuse(
      'fixings.input',
      `${what}: "${name}" says ${forms.join(' and ')}: ` +
        (item === 'nut' ? 'a nut is one of' : 'a head is one of') +
        ` ${(item === 'nut' ? NUTS : HEADS).join(', ')}`,
      { field: 'input' },
    );
  if (item === 'nut' || item === 'washer') {
    if (length != null) refuse('fixings.name', `${what}: "${name}": a ${item} has no length`, { field: 'sizes' });
  }
  if (printed && (item === 'washer' || item === 'insert' || form === 'plastic'))
    refuse(
      'fixings.name',
      `${what}: "${name}": only a screw or a nut is printed with its thread` +
        (form === 'plastic' ? ' (a screw for plastic forms its own thread, and is bought)' : ''),
      { field: 'sizes' },
    );
  return {
    thread,
    form,
    length,
    unit,
    item: item ?? (length != null || forms[0] ? 'screw' : 'thread'),
    head: item ? null : (forms[0] ?? null),
    nut: item === 'nut' ? (forms[0] ?? 'hex') : null,
    extra,
    ...(printed ? { printed: true } : {}),
  };
}

// ---------- rule sets by thread ----------
// The keys a thread is found by: as written (a metric size as a number, as a name's is), and an inch thread without its
// series, a plastic screw without its maker's PT
const keysOf = (text) => {
  const k = plainSize(squash(text));
  return [...new Set([k, k.replace(/un[cf]$/, ''), k.replace(/^pt/, '')])];
};
// (the kit's: each key to its set's name, read from the index, so its set need not be loaded to be found)
const KIT_INDEX = new Map();
for (const n of KIT.names()) for (const k of keysOf(kitThread(n))) if (!KIT_INDEX.has(k)) KIT_INDEX.set(k, n);
const isSet = (s) => !!s && typeof s === 'object' && !!s.rules && typeof s.rules === 'object';
// A workspace's sets, by the thread each is for: the one its `thread` rule names, or (an older set, from before threads
// said what they were) the kit's set of the same name
const OWN = new WeakMap();
function ownIndex(what, sets) {
  if (sets == null) return new Map();
  if (typeof sets !== 'object')
    refuse(
      'fixings.input',
      `${what}: sets is the workspace's rule sets, by name ({ m3: { name, rules } }) or as a list, not ${shown(sets)}`,
      { field: 'sets', got: sets },
    );
  if (OWN.has(sets)) return OWN.get(sets);
  const out = new Map();
  for (const [n, s] of Array.isArray(sets) ? sets.map((x) => [x?.name, x]) : Object.entries(sets)) {
    if (!isSet(s)) continue;
    const text = typeof s.rules.thread?.value === 'string' ? s.rules.thread.value : kitThread(s.name ?? n);
    if (text) for (const k of keysOf(text)) if (!out.has(k)) out.set(k, { ...s, name: s.name ?? n });
  }
  OWN.set(sets, out);
  return out;
}

/**
 * The threads there are rule sets for, as each is written: the kit's, and a workspace's own first.
 * @param {{ sets?: object }} [opts] @returns {string[]}
 */
export function threads(opts = {}) {
  const own = [...new Set([...ownIndex('threads', opts?.sets).values()])].map(
    (s) => s.rules.thread?.value ?? kitThread(s.name),
  );
  return [...new Set([...own, ...KIT.names().map(kitThread)])];
}

const HEAD_FIGURES = {
  cap: { diameter: 'head', height: 'head_height', key: 'head_key' },
  button: { diameter: 'button_head', height: 'button_head_height', key: 'button_key' },
  countersunk: {
    diameter: 'countersunk_head',
    height: 'countersunk_head_height',
    key: 'countersunk_key',
    angle: 'countersunk_angle',
  },
  hex: { flats: 'hex_head_flats', height: 'hex_head_height' },
  set: { key: 'set_screw_key', point: 'set_screw_point' },
  pan: { diameter: 'pan_head', height: 'pan_head_height', drive: 'pan_head_drive' },
};
/**
 * The figure naming the hex key that turns each head form, for the forms a key turns (a cap screw's head_key, a button
 * head's button_key, a size smaller from M4 up, a countersunk head's countersunk_key, a set screw's set_screw_key):
 * read from the head forms' figures, so a head given a key there is listed here.
 * @type {Readonly<Record<string, string>>}
 */
export const HEAD_KEYS = Object.freeze(
  Object.fromEntries(
    Object.entries(HEAD_FIGURES)
      .filter(([, f]) => f.key)
      .map(([h, f]) => [h, f.key]),
  ),
);
// The flat face under each head that bears on the part (its bearing diameter, dw, at least), where the rule set
// gives it: narrower than the head's outline, as a hexagon head's corners are chamfered off underneath and a socket
// head's rim is rounded. A countersunk head bears on its cone, so it has none; nor has a set screw.
/** @type {Readonly<Record<string, string>>} the rule naming each head form's bearing face, where it has one */
export const HEAD_FACES = { cap: 'head_face', button: 'button_head_face', hex: 'hex_head_face', pan: 'pan_head_face' };
const NUT_FIGURES = {
  hex: { flats: 'nut_flats', height: 'nut_height' },
  square: { flats: 'square_nut_flats', height: 'square_nut_height' },
  lock: { flats: 'lock_nut_flats', height: 'lock_nut_height' },
};
const first = (o) => Object.values(o)[0];
const madeOf = (figures) => ({
  heads: HEADS.filter((h) => figures[first(HEAD_FIGURES[h])]),
  nuts: NUTS.filter((n) => figures[first(NUT_FIGURES[n])]),
  washer: !!figures.washer_diameter,
  insert: !!figures.insert_hole,
});
const list = (xs) => (xs.length ? xs.join(', ') : 'none');

/** @param {Fixing} m @param {string} n a figure's name @returns {string} the name it is cited by: 'm3.clearance' */
export const cite = (m, n) => `${m.set}.${n}`;

/**
 * A figure of a fixing as a number, refused by name where the thread has none or it is not a number.
 * @param {string} what @param {Fixing} m @param {string} n @returns {number}
 */
export function figure(what, m, n) {
  const f = m.figures[n];
  if (!f) refuse('fixings.rule', `${what}: ${m.thread} has no ${n} in its rule set (${m.set})`, { field: 'rules' });
  if (!isNum(f.value))
    refuse(
      'fixings.rule',
      `${what}: ${cite(m, n)} is written as ${shown(f.value)}: a number is needed here (hand in the rule set ` +
        `with its values worked out)`,
      { field: 'rules' },
    );
  return f.value;
}

/**
 * A head form of a thread, from its figures: refused by name where that size is not made with it.
 * @param {string} what @param {Fixing} m @param {string} form cap, button, countersunk, hex, set or pan
 * @returns {Head}
 */
export function headOf(what, m, form) {
  oneOf(what, 'head', form, HEADS);
  if (!m.made.heads.includes(form))
    refuse(
      'fixings.name',
      `${what}: ${m.thread} is not made with a ${form} head, by its rule set (${m.set}): it comes as ` +
        `${list(m.made.heads)}`,
      { field: 'name' },
    );
  const names = HEAD_FIGURES[form],
    h = { form, diameter: 0, height: 0, across: 0, figures: Object.values(names).filter((n) => m.figures[n]) };
  for (const [k, n] of Object.entries(names))
    if (m.figures[n]) h[k] = k === 'drive' ? m.figures[n].value : figure(what, m, n);
  h.across = h.flats ? r3(h.flats / Math.cos(Math.PI / 6)) : h.diameter; // (a hexagon's corners)
  const face = HEAD_FACES[form];
  if (face && m.figures[face]) {
    h.face = figure(what, m, face);
    h.faceFigure = face;
  }
  return h;
}

/**
 * A nut on a thread, from its figures: refused by name where that size has none.
 * @param {string} what @param {Fixing} m @param {string} kind hex, square or lock
 * @returns {{ kind: string, flats: number, height: number, across: number, figures: string[] }} across: over the
 * corners
 */
export function nutOf(what, m, kind) {
  oneOf(what, 'kind', kind, NUTS);
  if (!m.made.nuts.includes(kind))
    refuse(
      'fixings.rule',
      `${what}: ${m.thread} has no ${kind} nut in its rule set (${m.set}): its nuts are ${list(m.made.nuts)}`,
      { field: 'rules' },
    );
  const names = NUT_FIGURES[kind],
    flats = figure(what, m, names.flats);
  return {
    kind,
    flats,
    height: figure(what, m, names.height),
    across: r3(kind === 'square' ? flats * Math.SQRT2 : flats / Math.cos(Math.PI / 6)),
    figures: Object.values(names),
  };
}

const INCH = 25.4,
  frac = (x) => {
    // a length in inches as it is said: 1/2, 1 1/2, or a decimal where it is no 64th
    const n = Math.round(x * 64);
    if (Math.abs(n / 64 - x) > 1e-6) return String(+x.toFixed(4));
    const g = (p, q) => (q ? g(q, p % q) : p),
      whole = Math.floor(n / 64),
      rem = n - whole * 64,
      d = g(rem, 64);
    return rem ? `${whole ? `${whole} ` : ''}${rem / d}/${64 / d}` : String(whole);
  };
const said = (m, L) => (m.form === 'unified' ? `${frac(L / INCH)} in (${mm(L)} mm)` : `${mm(L)} mm`);

/** A screw's name in its one spelling: 'M3x12 cap', '1/4-20 UNC x 1/2
 * cap'. @param {Fixing} m @param {number | null} length mm @param {string} form @returns {string} */
export const screwName = (m, length, form) =>
  `${m.thread}${length == null ? '' : m.form === 'unified' ? ` x ${frac(length / INCH)}` : `x${mm(length)}`} ${form}`;

/**
 * A screw's length held to the lengths it is sold in: refused, naming the nearest sold, unless the caller allows it.
 * @param {string} what @param {Fixing} m @param {number} length mm @param {boolean} [allow]
 * @returns {{ length: number, sold: boolean | null }} sold: null where the thread's rule set lists no lengths
 */
export function lengthOf(what, m, length, allow = false) {
  positive(what, 'length', length);
  const f = m.figures.lengths;
  if (!f) return { length, sold: null };
  if (!Array.isArray(f.value) || !f.value.every(isNum))
    refuse('fixings.input', `${what}: ${cite(m, 'lengths')} is a list of numbers in mm (got ${shown(f.value)})`, {
      field: 'value',
      got: f.value,
    });
  const hit = f.value.find((x) => Math.abs(x - length) < 1e-3);
  if (hit != null) return { length: hit, sold: true };
  if (allow) return { length, sold: false };
  const below = f.value.filter((x) => x < length).at(-1),
    above = f.value.find((x) => x > length),
    nearest = [below, above].filter((x) => x != null).map((x) => said(m, x));
  refuse(
    'fixings.name',
    `${what}: ${a(m.thread)} screw is not sold ${said(m, length)} long: the nearest ` +
      `${nearest.length > 1 ? 'are' : 'is'} ${nearest.join(' and ')} (${cite(m, 'lengths')}: ` +
      `${f.value.map((x) => (m.form === 'unified' ? frac(x / INCH) : mm(x))).join(', ')}` +
      `${m.form === 'unified' ? ' in' : ' mm'}, the socket cap screw's). For a length you know you can buy, ` +
      `pass { anyLength: true }`,
    { field: 'name' },
  );
}

/**
 * @typedef {{ value: number | string | number[], unit?: string, kind: string, source: string, rule?: string,
 * checked?: string, from?: 'workspace' | 'kit' }} Figure
 *   one figure of a thread: its value, how far to trust it (kind: spec, measured, community, estimate, default, derived
 *   or given) and where it comes from
 * @typedef {{ form: string, diameter: number, height: number, across: number, key?: number, flats?: number,
 * angle?: number, point?: number, drive?: string, face?: number, faceFigure?: string, figures: string[] }} Head
 *   a head: its diameter (0 for a hexagon head, which has flats, and for a set screw), its height (0 for a set screw),
 *   across: the widest it is; face: the flat under it that bears on the part (its bearing diameter, dw, at least),
 *   where its rule set gives it, and faceFigure the rule it was read from; figures: the rules it was read from
 * @typedef {{ kind: 'fixing', item: 'thread' | 'screw' | 'nut' | 'washer' | 'insert', name: string, said: string,
 * set: string, thread: string,
 *   form: 'metric' | 'unified' | 'plastic', major: number, pitch: number, length: number | null, sold: boolean | null,
 *   head: Head | null, nut: { kind: string, flats: number, height: number, across: number, figures: string[] } | null,
 *   variant: string | null, made: { heads: string[], nuts: string[], washer: boolean, insert: boolean }, figures:
 *   Record<string, Figure> }} Fixing name: the name in its one spelling; said: as it was asked for; set: the rule set's
 *   name; major, pitch: the thread, mm; length: a screw's, from under its head (a countersunk screw's and a set
 *   screw's: overall), or an insert's; sold: whether that length is in the thread's list (null: it lists none); made:
 *   the head forms, nuts, washer and insert this size has figures for
 */

/**
 * A fixing by name, from its thread's rule set: a thread ('M3', '1/4-20'), or a whole screw ('M3x12 cap'), nut
 * ('M4 lock nut'), washer or insert on it. See GRAMMAR for what a name may say.
 * @param {string} name
 * @param {Record<string, number | string | number[] | Partial<Figure>>} [change] a different or measured figure, by its
 * rule's name:
 *   { clearance: 3.3 } or { pilot: { value: 2.8, kind: 'measured', source: 'my coupon, 2026-11-20' } }
 * @param {{ sets?: object, anyLength?: boolean, variant?: string }} [opts] sets: the workspace's rule sets, by name or
 * as a
 *   list, where a set for this thread is used before the kit's (its figures first, the kit's for what it lacks);
 *   anyLength: take a length the thread's list does not have; variant: a variant of the rule set, by its name
 * @returns {Fixing}
 */
export function fixingModel(name, change = {}, opts = {}) {
  const what = 'fixingModel',
    p = parseName(name);
  if (change == null || typeof change !== 'object')
    refuse(
      'fixings.input',
      `${what}: change is figures by their rules' names ({ clearance: 3.3 }), not ${shown(change)}`,
      { field: 'change', got: change },
    );
  const key = squash(p.thread),
    own = ownIndex(what, opts?.sets).get(key),
    // (the kit's set for the thread, refused (rules.not-loaded) where it is not loaded yet: await fixings.load([...]))
    kitName = KIT_INDEX.get(key),
    kit = kitName ? KIT.SETS[kitName] : undefined;
  if (!own && !kit) {
    const all = threads(opts),
      // (one near miss is a slip: 10-32 UNC; several, as round M7, are no help)
      close = all.filter((t) => keysOf(t).some((k) => near(key, k) <= 1));
    refuse(
      'fixings.name',
      `${what}: no thread "${p.thread}"` +
        (close.length === 1 ? ` (did you mean ${close[0]}?)` : '') +
        `. There are: ${all.join(', ')}. For another thread, hand in its rule set ({ sets })`,
      { field: 'name', got: name },
    );
  }
  const set = own ?? kit,
    figures = {};
  if (own && kit && own !== kit) for (const [n, r] of Object.entries(kit.rules)) figures[n] = { ...r, from: 'kit' };
  for (const [n, r] of Object.entries(set.rules))
    figures[n] = own && kit && own !== kit ? { ...r, from: 'workspace' } : { ...r };
  const variants = { ...(own && kit ? kit.variants : {}), ...set.variants },
    variantNames = Object.keys(variants);
  const apply = (v) => {
    for (const [n, value] of Object.entries(variants[v].values ?? {}))
      figures[n] = {
        ...figures[n],
        value,
        kind: variants[v].kind ?? figures[n]?.kind,
        source: variants[v].source ?? figures[n]?.source,
      };
    return v;
  };
  const find = (w) => variantNames.find((v) => squash(v) === squash(w));
  let variant = null;
  if (opts?.variant != null) {
    const v = find(opts.variant);
    if (!v)
      refuse('fixings.name', `${what}: ${set.name} has no variant "${opts.variant}" (${list(variantNames)})`, {
        field: 'name',
      });
    variant = apply(v);
  }
  for (const w of p.extra) {
    const v = find(w);
    if (!v)
      refuse(
        'fixings.name',
        `${what}: "${name}": nothing is called "${w}". A head form is one of ${HEADS.join(', ')}; a nut is ` +
          `'hex nut', 'square nut' or 'lock nut'; and there are 'washer' and 'insert'` +
          (variantNames.length ? `. ${set.name}'s variants: ${list(variantNames)}` : ''),
        { field: 'input' },
      );
    variant = apply(v);
  }
  for (const [n, c] of Object.entries(change)) {
    if (!figures[n]) {
      const guess = Object.keys(figures)
        .map((k) => [near(n, k), k])
        .sort((x, y) => x[0] - y[0])[0];
      refuse(
        'fixings.rule',
        `${what}: ${set.name} has no figure "${n}"${guess[0] <= 3 ? ` (did you mean ${guess[1]}?)` : ''}`,
        { field: 'rules' },
      );
    }
    figures[n] =
      typeof c === 'object' && c && !Array.isArray(c)
        ? { ...figures[n], ...c }
        : { ...figures[n], value: c, kind: 'given', source: 'given to fixingModel' };
    if (figures[n].value == null)
      refuse('fixings.input', `${what}: ${n} needs a value (got ${shown(c)})`, { field: n, got: c });
  }
  for (const n of ['thread', 'thread_form', 'major_diameter', 'pitch'])
    if (!figures[n])
      refuse(
        'fixings.kind',
        `${what}: ${set.name} is no thread's rule set: it has no ${n} (a thread needs thread, thread_form, ` +
          `major_diameter and pitch)`,
        { field: 'name' },
      );
  const form = oneOf(`${what}: ${set.name}.thread_form`, 'the form', figures.thread_form.value, [
    'metric',
    'unified',
    'plastic',
  ]);
  /** @type {Fixing} */
  const m = {
    kind: 'fixing',
    item: p.item,
    name: '',
    said: name,
    set: set.name,
    thread: String(figures.thread.value),
    form,
    major: 0,
    pitch: 0,
    length: null,
    sold: null,
    head: null,
    nut: null,
    variant,
    made: madeOf(figures),
    figures,
  };
  m.major = positive(`${what}: ${set.name}`, 'major_diameter', figure(what, m, 'major_diameter'));
  m.pitch = positive(`${what}: ${set.name}`, 'pitch', figure(what, m, 'pitch'));
  const given =
    p.length == null
      ? null
      : p.item === 'insert'
        ? p.unit === 'in'
          ? p.length * INCH
          : p.length
        : (p.unit ?? (form === 'unified' ? 'in' : 'mm')) === 'in'
          ? p.length * INCH
          : p.length;
  if (p.item === 'screw') {
    m.head = headOf(what, m, p.head ?? (m.made.heads.includes('cap') ? 'cap' : m.made.heads[0]));
    // (the list of lengths is the socket cap screw's: a set screw is sold shorter, so its length is not held to it)
    if (given != null && m.head.form === 'set') m.length = positive(what, 'length', given);
    // (a printed screw is printed at any length)
    else if (given != null) Object.assign(m, lengthOf(what, m, given, !!opts?.anyLength || !!p.printed));
  } else if (p.item === 'nut') m.nut = nutOf(what, m, p.nut);
  else if (p.item === 'washer') {
    if (!m.made.washer)
      refuse('fixings.rule', `${what}: ${m.thread} has no washer in its rule set (${set.name})`, { field: 'rules' });
  } else if (p.item === 'insert') {
    if (!m.made.insert)
      refuse('fixings.rule', `${what}: ${m.thread} has no heat-set insert in its rule set (${set.name})`, {
        field: 'rules',
      });
    if (given != null && Math.abs(given - figure(what, m, 'insert_length')) > 1e-3) {
      const fits = variantNames.filter((v) => Math.abs((variants[v].values?.insert_length ?? NaN) - given) < 1e-3);
      if (!fits.length) {
        const listed = [
          set.rules.insert_length?.value ?? kit?.rules.insert_length?.value,
          ...variantNames.map((v) => variants[v].values?.insert_length),
        ]
          .filter(isNum)
          .map(mm)
          .join(', ');
        refuse(
          'fixings.name',
          `${what}: ${a(m.thread)} insert is not listed ${mm(given)} mm long: its rule set (${set.name}) has ` +
            `${listed} mm`,
          { field: 'name' },
        );
      }
      m.variant = apply(fits[0]);
    }
    m.length = figure(what, m, 'insert_length');
  }
  const also = `${m.variant ? ` ${m.variant}` : ''}${p.printed ? ' printed' : ''}`;
  if (p.printed) m.printed = true;
  m.name =
    m.item === 'thread'
      ? `${m.thread}${also}`
      : m.item === 'screw'
        ? `${screwName(m, m.length, m.head.form)}${also}`
        : m.item === 'nut'
          ? `${m.thread} ${m.nut.kind} nut${also}`
          : m.item === 'washer'
            ? `${m.thread} washer`
            : form === 'unified'
              ? `${m.thread} x ${mm(m.length)} mm insert`
              : `${m.thread}x${mm(m.length)} insert`;
  return m;
}

/**
 * A fixing from what a function was handed: its model as it is, or a name read with the caller's rule sets.
 * @param {string} what the function asking, for its
 * refusals @param {Fixing | string} m @param {{ sets?: object, anyLength?: boolean }} [o]
 * @returns {Fixing}
 */
export function fixingOf(what, m, o = {}) {
  if (typeof m === 'string') return fixingModel(m, {}, { sets: o?.sets, anyLength: o?.anyLength });
  if (!m || m.kind !== 'fixing')
    refuse(
      'fixings.kind',
      `${what}: give a fixing's model (fixingModel) or its name ('M3', 'M3x12 cap'), not ${shown(m)}`,
      { field: 'model', got: m },
    );
  return m;
}

// ---------- the printer ----------
const BASICS = [
  'hole_comp',
  'fit',
  'layer',
  'line',
  'chamfer',
  'bridge',
  'overhang',
  'slip',
  'press',
  'thread_gap',
  'snap_clearance',
  'pin_press',
  'pin_slip',
  'magnet_press',
  'magnet_glue',
  'magnet_crush',
  'print_gap',
];
/**
 * The most a printer's figure may plausibly be. A figure past its line is still used as it was given, and what is drawn
 * from it warns (printer.figure): that far out it is likelier a slip, a decimal point or another unit, than a printer.
 * @type {Record<string, { most: number, unit: string, why: string }>}
 */
export const PLAUSIBLE = {
  hole_comp: {
    most: 1,
    unit: 'mm',
    why: "a printed hole comes out a tenth or two of a millimetre small (the X1C's hole_comp is 0.1 mm)",
  },
};
/**
 * @typedef {{ name: string, figure: (k: string) => (Figure & { name: string, borrowed?: boolean }) | null,
 * n: (k: string) => number, cite: (k: string) => string, rest: (k: string) => object,
 * odd: (k: string) => import('./finding-type.mjs').Finding[] }} Printer
 *   figure: a rule of the printer's own (never borrowed); n: a basic clearance as a number, the printer's own or, where
 *   it has none, the X1C's; cite: the name that number is cited by; odd: a warning where that number is past what a
 *   printer plausibly has (PLAUSIBLE), in a list to add to a model's findings, empty where it is not
 */
/**
 * The printer's rules as fixings reads them. Handed nothing, the kit's X1C. Handed a rule set ({ name, rules }), its
 * figures with their kinds and sources. Handed plain numbers (a design's v.x1c), those, marked as given. A basic
 * clearance the printer lacks (hole_comp, fit, layer, line, chamfer, bridge, overhang, slip, press, thread_gap,
 * snap_clearance, pin_press, pin_slip, magnet_press, magnet_glue, magnet_crush, print_gap) is borrowed from the X1C and
 * cited as the X1C's, with its kind, even where that is measured (snap_clearance); a figure that is only ever measured
 * (pilot_m3) is never borrowed, since it was measured on that machine.
 * @param {string} what @param {object} [p] @returns {Printer}
 */
export function printerOf(what, p) {
  let name = x1c.name,
    own = x1c.rules;
  if (p != null) {
    if (typeof p !== 'object' || Array.isArray(p))
      refuse(
        'fixings.input',
        `${what}: printer is the printer's rule set ({ name, rules }) or its values ({ hole_comp: 0.1, fit: ` +
          `0.2, layer: 0.2 }), not ${shown(p)}`,
        { field: 'printer', got: p },
      );
    if (isSet(p)) {
      name = p.name ?? 'the printer';
      own = p.rules;
    } else {
      name = typeof p.name === 'string' ? p.name : 'the printer';
      own = Object.fromEntries(
        Object.entries(p)
          .filter(([, v]) => isNum(v))
          .map(([k, v]) => [
            k,
            { value: v, kind: 'given', source: "the printer's values, handed in as plain numbers" },
          ]),
      );
    }
  }
  const sep = name === 'the printer' ? "'s " : '.';
  const figure = (k) => (own[k] ? { ...own[k], name: `${name}${sep}${k}` } : null);
  const basic = (k) => figure(k) ?? (BASICS.includes(k) ? { ...x1c.rules[k], name: `x1c.${k}`, borrowed: true } : null);
  const n = (k) => {
    const f = basic(k);
    if (!f) refuse('fixings.rule', `${what}: the printer (${name}) has no ${k}`, { field: 'rules' });
    if (!isNum(f.value) || f.value < 0)
      refuse(
        'fixings.input',
        `${what}: ${f.name} is a number of 0 or more (got ${shown(f.value)}): hand in the printer's values worked out`,
        { field: f.name, got: f.value },
      );
    return f.value;
  };
  const odd = (k) => {
    const line = PLAUSIBLE[k],
      f = basic(k);
    if (!line || !f || !isNum(f.value) || f.value <= line.most) return [];
    return [
      finding(
        'warn',
        `${f.name} is ${mm(f.value)} ${line.unit}, more than a printer plausibly has: ${line.why}, and over ` +
          `${mm(line.most)} ${line.unit} is likelier a slip of the decimal point or a figure in another unit. It is ` +
          `used as given: check it`,
        'printer.figure',
        { values: { value: f.value, most: line.most }, refs: { rule: f.name } },
      ),
    ];
  };
  return {
    name,
    figure,
    n,
    odd,
    cite: (k) => basic(k)?.name ?? `${name}${sep}${k}`,
    rest: (k) => {
      const f = basic(k);
      return { ...rest(f.name, f), ...(f.borrowed ? { borrowed: true } : {}) };
    },
  };
}

/** How much thread a screw needs in a material, in diameters: the engagement rule set's figures. */
export const ENGAGEMENT = engagementSet.rules;

/** A height rounded up to whole layers. */
export const layers = (h, layer) => r3(Math.ceil(h / layer - 1e-6) * layer);
