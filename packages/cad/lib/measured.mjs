// A bench exists so measurements replace estimates and the predictions move. cad measured writes a measured value where
// the estimate was (in the workspace's copy of the rule set), or a measurement of something a check predicts (a figure
// no rule holds, like the pen's error at the far corner), runs the assembly's checks either side, says what moved, and
// keeps a ledger of predicted against measured beside prints.jsonl. The rules the fixings coupon measures (a pilot or an
// insert hole per thread, the nut fits, the thread gap and flank form), the slot coupon's fits and a slot nut's hold
// along its slot need no --rule: what each is comes from here; a slot's figures go in the workspace's copy of its set,
// checked as a slot. A drop measured on the joint rig (join.drop's <beam>.drop) also writes the join's spring, worked
// out from it, to the rule the spring came from: the joins set (the workspace's copy, started from @rulecad/frames'
// estimates), a bought fitting's set, or a printed fitting's share of its finite-element figure. The beam coupon's sag
// and the mass it broke at (beam.coupon's <beam>.sag and <beam>.break) write the modulus and strength a printed beam has
// to its plastic's set (beam_modulus, beam_strength; _z standing up). The holds coupon's fits (a snap pin's socket, a
// plain pin's press and slip, a magnet's press, glue and crush ribs, and the snap pins' barb as a record) need no --rule
// either, and each is refused outside what a fit of its kind can be; its pull bolt writes the plastic's strength_z.
// A rule measured on a coupon needs no assembly: written the same, its row goes in the workspace's own ledger, with
// nothing said to have moved. The coupons come into a maker's workspace with cad coupons (packages/cad/templates/
// coupons), and each source names the coupon's MEASURE.md there. exportMeasured gives what a workspace measured that
// the kit lacks, as a diff of the kit's rule sets, to send upstream.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import fs from '#fs';
import path from '#path';
import { setAt } from './jsonedit.mjs';
import { CadError } from './errors.mjs';
import { paths, wsRoot, workspace, RULE_DIRS, printerOf, ruleSetOf } from './workspace.mjs';
import { peekRuleSet, insideWorkspace } from './rules.mjs';
import { readOwnText } from './host.mjs';
import { checkDesign, writeDesign, writeOutput } from './own-files.mjs';
import { buildAssembly, checkAssembly, assemblyPath } from './assembly.mjs';
import { slotModel, JOIN_SET, joinRuleSet } from '@rulecad/frames';
import { fixingsContext } from './design.mjs';
import { fixingsFor, threads } from '@rulecad/fixings';
import { couponFigure } from './frameprint.mjs';
import { springFor } from './joins.mjs';
import { reason } from './helpers.mjs';

const today = () => new Date().toISOString().slice(0, 10),
  n = (x) => String(Number(Number(x).toFixed(4)));
/**
 * The ledger a measurement is kept in: its project's, beside its assemblies, or with no project (a figure measured on
 * a coupon and written back without an assembly) the workspace's own, ledger.jsonl beside cad.config.json.
 * @param {string | null} project
 */
export const ledgerFile = (project) =>
  project ? path.join(paths.project(project), 'ledger.jsonl') : path.join(wsRoot(), 'ledger.jsonl');
// a project's folder, or with no project the workspace (whose printer is cad.config.json's, and which has no plastic)
const projectDir = (project) => (project ? paths.project(project) : wsRoot());

// The coupons that settle a figure, each as a source names it: where it is in this workspace (the MEASURE.md of the
// project that holds it: the project measured first, then the one cad coupons adds, then any other), so a rule set
// names a file the maker has, never a path in the kit's repository. One that no project here holds is said by how to
// get it: cad coupons for the three it adds, the kit's bench for the rig and the beam coupon (the beam coupon is in the
// assembly measured, so only that project is looked in).
const COUPON_AT = {
  fixings: { said: 'the fixings coupon', object: 'fixings-coupon', from: 'cad coupons adds it to your workspace' },
  holds: { said: 'the holds coupon', object: 'holds-coupon', from: 'cad coupons adds it to your workspace' },
  slot: { said: 'the slot coupon', object: 'slot-coupon', from: 'cad coupons adds it to your workspace' },
  rig: {
    said: 'the joint rig',
    object: 'joint-hanger',
    from: "the kit's bench, examples/bench/projects/benchmarks/MEASURE.md in the rulecad repository",
  },
  beam: {
    said: 'the beam coupon',
    object: null,
    from: "the kit's bench, examples/bench/projects/benchmarks/MEASURE.md in the rulecad repository",
  },
};
function couponAt(which, project) {
  const { said, object, from } = COUPON_AT[which];
  let all = [];
  try {
    all = object ? fs.readdirSync(paths.projects).sort() : [];
  } catch {
    // (no projects folder: none holds it)
  }
  const at = [...new Set([project, ...(object ? ['coupons', ...all] : [])])].filter(Boolean).find((p) => {
    const dir = path.join(paths.projects, p);
    return (
      fs.existsSync(path.join(dir, 'MEASURE.md')) &&
      (!object || fs.existsSync(path.join(dir, 'objects', `${object}.json`)))
    );
  });
  return `${said} (${at ? `projects/${at}/MEASURE.md` : from})`;
}
export const readLedger = (project) => {
  const f = ledgerFile(project);
  return fs.existsSync(f)
    ? readOwnText(f)
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
};

const findingsOf = async (ref) => checkAssembly(await buildAssembly(ref));

// A finding's identity, to pair it with itself on the other side of a measurement: its code and the refs that name
// what it is about (a fasten's index, a fit's a and b, a join, a beam, a part), never the refs that hold its results.
// Those move with the measurement: a fasten's list of screws comes in another order once its holes change size, a
// fit's outOfRange and a deflection's springs change with the figures. A finding about one screw of several names it.
const NAMING = [
  'fasten',
  'fit',
  'join',
  'joint',
  'item',
  'items',
  'beam',
  'part',
  'a',
  'b',
  'through',
  'into',
  'screw',
  'where',
  'pose',
  'place',
  'side',
  'fitting',
  'set',
  'profile',
  'rule',
  'guide',
  'motor',
  'wire',
  'panel',
  'mount',
  'object',
  'nut',
  'kind',
  'name',
];
const naming = (v) =>
  typeof v === 'string' ||
  Number.isInteger(v) ||
  (Array.isArray(v) && v.every((x) => typeof x === 'string' || Number.isInteger(x)));
/**
 * A finding's identity for matching before and after: its code and what it is about.
 * @param {{ code?: string, refs?: Record<string, any> }} x a finding
 * @returns {string}
 */
export function identityOf(x) {
  const r = x.refs ?? {},
    own = NAMING.filter((k) => naming(r[k])).map((k) => [k, r[k]]);
  if (Array.isArray(r.screws) && r.screws.length === 1) own.push(['screws', r.screws]);
  return `${x.code}|${JSON.stringify(own)}`;
}
/**
 * The findings before and after a change, paired like with like: by identity, and where several share one (a fasten's
 * two clearance findings, its hole's and its slot's), in the order the checks gave them, which is the same each run.
 * @param {object[]} before
 * @param {object[]} after
 * @returns {[object, object][]} each finding after with its own before (findings on one side only are left out)
 */
export function pairFindings(before, after) {
  const was = new Map();
  for (const x of before) {
    const k = identityOf(x);
    was.set(k, [...(was.get(k) ?? []), x]);
  }
  const taken = new Map(),
    pairs = [];
  for (const x of after) {
    const k = identityOf(x),
      i = taken.get(k) ?? 0,
      y = was.get(k)?.[i];
    taken.set(k, i + 1);
    if (y) pairs.push([y, x]);
  }
  return pairs;
}
/**
 * What moved between two runs of an assembly's checks: each prediction whose figure changed, and each other finding
 * whose words changed.
 * @param {object[]} before
 * @param {object[]} after
 */
export function movedBetween(before, after) {
  const moved = [];
  for (const [y, x] of pairFindings(before, after)) {
    if (x.predict && y.predict) {
      if (Math.abs(x.predict.value - y.predict.value) > 1e-9)
        moved.push({
          code: x.code,
          figure: x.predict.figure,
          unit: x.predict.unit,
          from: y.predict.value,
          to: x.predict.value,
        });
    } else if (y.text !== x.text) moved.push({ code: x.code, text: x.text, was: y.text });
  }
  return moved;
}
// A prediction's name, as cad measured takes it: the check's code, and the part or joint it's about if there are several
export const predictionsOf = (findings) => findings.filter((x) => x.predict);

// A rule's set, read and not written: its text as it starts (the workspace's copy, else the kit's, else for the joins
// set @rulecad/frames' estimates), so nothing is written until every value has been checked
function ruleFile(name) {
  const dot = name.indexOf('.');
  if (dot < 1)
    throw new CadError(
      'measured.name',
      `"${name}": name a rule as <set>.<rule> (x1c.press), or a prediction by its check's code (task.accuracy)`,
    );
  const set = name.slice(0, dot),
    rule = name.slice(dot + 1);
  const file = path.join(wsRoot(), 'rules', `${set}.json`);
  // the workspace's copy is written, so never through a link (own-files.mjs): a rules/<set>.json that is a link to a
  // file not there yet (fs.existsSync says false) would otherwise have the kit's set copied outside through it
  checkDesign(file);
  const from = RULE_DIRS.map((d) => path.join(d, `${set}.json`)).find((f) => fs.existsSync(f));
  // the joins set has no file in the kit: the workspace's copy starts from @rulecad/frames' estimates
  if (set === JOIN_SET && !from) {
    const text = JSON.stringify(joinRuleSet(), null, 2) + '\n';
    return {
      set,
      rule,
      data: JSON.parse(text),
      file,
      text,
      copied: `started rules/${set}.json from @rulecad/frames' estimates: yours to keep and edit`,
    };
  }
  const data = peekRuleSet(set); // (the measurement goes in your copy: the tool's set is copied there when it is written)
  return {
    set,
    rule,
    data,
    file,
    text: readOwnText(from),
    copied: from === file ? null : `copied the ${set} rule set into rules/${set}.json: yours to keep and edit`,
  };
}

// The slot coupon (examples/bench/projects/benchmarks/MEASURE.md, rows 29 to 33): the two fits it measures, which a
// printer's set may not hold yet, each with what it is and what the kit drew before (the printer's fit), so the ledger
// shows predicted against measured; and a slot's own figures, measured by caliper on the person's beam
function slotRule(project, set, key, data) {
  const slotAt = couponAt('slot', project);
  if (set === printerOf(project) && ['slot_fit', 'printed_slot_fit'].includes(key)) {
    const fit = data.rules?.fit,
      was = typeof fit?.value === 'number' ? fit.value : null;
    return {
      unit: 'mm',
      predicted: was,
      was: `${set}.fit, ${fit?.kind ?? 'none'}`,
      source: slotAt,
      rule:
        key === 'slot_fit'
          ? `Clearance each side between a printed part and a bought beam's slot it slides in (a tongue in the opening, a carrier in the cavity): the tightest on ${slotAt} that slid the beam's length by hand without rattling. Printed carriers are drawn with it (@rulecad/frames carrierModel) before the general fit`
          : `Clearance each side a slot printed in a part is opened by, so a bought slot nut slides in it: the tightest printed slot on ${slotAt} a slide-in nut ran the length of by hand without catching. For printed beams and plates with slots`,
      kind: 'measured',
    };
  }
  if (data.part === 'slot' && data.rules?.[key]) return { source: `calipers on your own beam (${slotAt}, row 32)` };
  return null;
}

// The joint rig (examples/bench/projects/benchmarks/MEASURE.md, rows 34 to 37): a join's bending spring, written to the
// joins set or a bought fitting's set, and a slot nut's hold along its slot, which no maker publishes, so a nut's set
// has no rule for it until it is measured
function rigRule(project, set, key, data, frame = null) {
  const rigAt = couponAt('rig', project);
  if (data.part === 'slot_nut' && key === 'hold_along')
    return {
      unit: 'N',
      predicted: null,
      was: 'no figure: no maker publishes it',
      source: `${rigAt}, a luggage scale`,
      rule: `The pull along its slot at which this nut slips, its screw tightened as its maker says (or firmly by hand with a hex key where it says nothing): the reading on ${rigAt}'s luggage scale as the nut moved`,
    };
  // what a spring measured on the rig is, in place of the estimate's sentence ("a working guess ... until the joint rig
  // measures it"); the drop it came from goes in its source
  // (or on a frame of the maker's own: the spring that gives the drop read in that frame's solve)
  const RIG = frame ? `the frame ${frame}, a dial on a beam held out by the join` : rigAt,
    how = frame
      ? `measured on the frame ${frame}: a beam held out by the join, the drop of its end under a hung mass, and the spring that gives that drop in the frame's own solve`
      : `measured on ${RIG}: a beam held out by the join, the drop of its end under a hung mass less the beam's own bending (F L² / that)`;
  const turn = (who) => ({
    bending: `How stiffly ${who} holds the end of a beam against turning across its axis`,
    twist: `How stiffly ${who} holds the end of a beam against twisting about its own axis`,
  });
  if (set === JOIN_SET) {
    const j = key.match(/^(.+)_(bending|twist|printed_share)$/),
      kind = j?.[1].replace(/_/g, '-');
    if (!j) return { source: RIG };
    return {
      source: RIG,
      measuredRule:
        j[2] === 'printed_share'
          ? `A ${kind} join with a printed fitting, as a share of the fitting's own bending stiffness by finite elements: the join's spring ${how}, over the fitting's figure`
          : `${turn(`a ${kind} join`)[j[2]]}, for a 20 mm series profile: ${how}`,
    };
  }
  if (data.part === 'fitting' && /_stiffness$/.test(key)) {
    const k = key.replace(/_stiffness$/, '');
    return {
      source: RIG,
      ...(turn('this fitting')[k] ? { measuredRule: `${turn('this fitting')[k]}, its screws tight: ${how}` } : {}),
    };
  }
  return null;
}

// The beam coupon (examples/bench/projects/benchmarks/MEASURE.md, rows 38 and 39): the modulus a printed beam bends at
// and the stress it breaks at, which no plastic's data sheet gives for a beam of walls and infill, so a plastic's set has
// no rule for them until the coupon is measured
function couponRule(project, set, key, data) {
  const m = key.match(/^beam_(modulus|strength)(_z)?$/);
  if (!m || data.rules?.density == null) return null;
  const beamAt = couponAt('beam', project);
  const how = m[2] ? 'printed standing up, bent across its layers' : 'printed lying down, its layers along it';
  return {
    unit: 'MPa',
    source: beamAt,
    predicted: data.rules?.[m[2] && data.rules[`${m[1]}_z`] ? `${m[1]}_z` : m[1]]?.value ?? null,
    was: `${set}.${m[1]}${m[2] && data.rules[`${m[1]}_z`] ? '_z' : ''}, the data sheet's`,
    measuredRule:
      m[1] === 'modulus'
        ? `The modulus a printed beam of ${set.toUpperCase()} bends at, ${how}, with its section counted from its walls and infill (@rulecad/frames printedSection): the sag of ${beamAt} under a hung mass, measured with a dial, and the solve's sag scaled to it. A printed beam takes it before the plastic's own modulus`
        : `The stress a printed beam of ${set.toUpperCase()} breaks at in bending, ${how}, its section counted from its walls and infill: the mass ${beamAt} broke at, as the stress the solve gives under it. A printed beam takes it before the plastic's own strength, and its creep limit follows it`,
  };
}

// The printer's rules the fixings read that a printer's set may not hold yet, each measured on the fixings coupon
// (examples/bench/projects/benchmarks/MEASURE.md): what it is, its unit, and what the kit drew before it was measured,
// so the ledger shows predicted against measured. A pilot or an insert hole is per thread, and may name a plastic
// (x1c.pilot_m4, x1c.pilot_m4_petg); the rest are one per printer.
function fixingsRule(project, set, key) {
  if (set !== printerName(project)) return null;
  const fixAt = couponAt('fixings', project),
    holdsAt = couponAt('holds', project);
  let fx;
  const f = () =>
    (fx ||= (() => {
      const { context } = fixingsContext({ project, dir: projectDir(project) });
      return { ...fixingsFor({ sets: context.sets, printer: context.printer }), material: context.material };
    })());
  const plastic = (p) => (p ?? f().material)?.toUpperCase() ?? 'the plastic it was printed in';
  const hole = key.match(/^(pilot|insert)_(.+)$/);
  if (hole) {
    const bySet = new Map(threads().map((t) => [fixingsFor().fixingModel(t).set, t]));
    const [setName, thread] =
      [...bySet]
        .filter(([k]) => hole[2] === k || hole[2].startsWith(`${k}_`))
        .sort((a, b) => b[0].length - a[0].length)[0] ?? [];
    if (!thread) return null;
    const own = hole[2].slice(setName.length + 1) || null;
    if (own && !/^[a-z][a-z0-9]*$/.test(own)) return null;
    const h = f().holeModel(thread, { kind: hole[1], ...(own ? { material: own } : {}) });
    return {
      unit: 'mm',
      predicted: h.nominal,
      was: `${h.basis.rule}, ${h.basis.kind}`,
      rule:
        hole[1] === 'pilot'
          ? `Hole to draw for ${/^(M|8|11|18)/.test(thread) ? 'an' : 'a'} ${thread} screw to form its own thread in ${plastic(own)}, standing upright: the one on ${fixAt} the screw went into straight and held in, turned by hand. Drawn as it is: no hole compensation`
          : `Hole to draw for ${/^(M|8|11|18)/.test(thread) ? 'an' : 'a'} ${thread} heat-set insert in ${plastic(own)}: the one on ${fixAt} the insert went into straight and flush, and held when a screw was tightened in it. Drawn as it is: no hole compensation`,
      source: fixAt,
    };
  }
  if (key === 'nut_fit')
    return {
      unit: 'mm',
      predicted: f().nutPocketModel('M3').clearance,
      was: 'snug, no clearance',
      source: fixAt,
      rule: `Clearance across the flats of a nut pocket let in from a face, on top of hole_comp: the tightest on ${fixAt} a hex nut dropped into by hand and did not turn in as its screw was tightened. A nut pocket's snug fit`,
    };
  if (key === 'nut_slip') {
    const t = f().nutTrapModel('M3', { depth: 1 });
    return {
      unit: 'mm',
      predicted: t.clearance,
      was: t.rests.find((r) => /slip$/.test(r.name))?.name ?? 'slip',
      source: fixAt,
      rule: `Clearance across the flats of a nut slot a nut slides into from the side, on top of hole_comp: the tightest on ${fixAt} a hex nut slid into by hand, stayed in turned over, and did not turn as its screw was tightened. A nut slot's slip fit`,
    };
  }
  // The holds coupon's fits (rows 40 to 45): each the printer's rule a pin, a snap pin's socket or a magnet's pocket is
  // drawn from, read through the model that draws it, so the ledger's prediction is what the kit drew; and the snap
  // pins' barb, a record as the flank form is. Each is held to what a fit of its kind can be, so a slip of the pen
  // (a diameter for a clearance) is refused before anything is written
  const fit = HOLDS[key];
  if (fit) {
    const r = fit.model(f()).rests.find((x) => x.name.endsWith(`.${key}`) || x.name.endsWith(`'s ${key}`));
    return {
      unit: 'mm',
      predicted: r?.value ?? fit.kit,
      was: r ? `${r.name}, ${r.kind}` : fit.was,
      source: holdsAt,
      measuredRule: fit.rule(holdsAt),
      check: (x) =>
        x < fit.range[0] || x > fit.range[1] || (fit.above && x === 0)
          ? `is ${fit.above ? 'above' : 'from'} ${fit.range[0]}${fit.above ? ' and up' : ''} to ${fit.range[1]} mm: ${fit.why}`
          : null,
    };
  }
  if (key === 'thread_flank') {
    const t = f().threadModel('M8', { length: f().holeModel('M8', { kind: 'thread' }).depth, internal: true });
    return {
      unit: '°',
      predicted: t.overhang.drawn,
      was: 'flanks: printed, the default',
      source: fixAt,
      allowed: [t.overhang.drawn, t.overhang.standard],
      rule: `The down-facing flank of a printed thread standing upright, as an overhang from upright: ${t.overhang.drawn} is the form laid back to the printer's overhang (flanks: 'printed', the kit's default), ${t.overhang.standard} the standard's own form (flanks: 'standard'). The one on ${fixAt} that held, turned smoothly and printed clean. A record for choosing the default: designs still draw flanks: 'printed' unless they say otherwise`,
    };
  }
  return null;
}
// The holds coupon's fits: the rule each writes once measured, what bounds it, and the model that draws from it
const HOLDS = {
  snap_clearance: {
    range: [0, 0.5],
    above: true,
    model: (f) => f.pinModel('snap pin 4x6'),
    why: 'its gap is drawn with no hole compensation, so at 0 the printed socket comes out smaller than the peg and pinches it: a press, not a snap. Past half a millimetre a pin rocks; the coupon prints 0.1 to 0.3, and never a socket at 0',
    rule: (holdsAt) =>
      `Gap round a printed snap pin's peg in its socket, each side, as drawn (no hole compensation): the socket on ${holdsAt} a snap pin clicked through by hand and then held without rocking`,
  },
  pin_press: {
    range: [0, 0.3],
    model: (f) => f.pinModel('dowel 3x12', { fit: 'press' }),
    why: 'how much smaller a hole is drawn than the pin it grips, past hole_comp, and more than 0.3 mm splits a printed boss; the coupon prints 0 to 0.1',
    rule: (holdsAt) =>
      `How much smaller across a printed hole is drawn than a plain pin pressed into it, past hole_comp: the hole on ${holdsAt} a 3 mm dowel (or 1.75 mm filament) pressed into by hand or in a vice, stood straight, and could not be pulled out by hand`,
  },
  pin_slip: {
    range: [0, 0.6],
    model: (f) => f.pinModel('dowel 3x12', { fit: 'slip' }),
    why: "how much larger a hole is drawn than the pin that turns in it, past hole_comp, and past 0.6 mm it is a loose hole. At 0 the hole is the pin and hole_comp, the pin's own size once printed: a close slip; the coupon prints 0.1 to 0.3, and 0 once it is centred on 0.1",
    rule: (holdsAt) =>
      `How much larger across a printed hole is drawn than a plain pin that turns in it, past hole_comp: the tightest hole on ${holdsAt} a 3 mm dowel (or 1.75 mm filament) slid into by hand and turned freely in`,
  },
  magnet_press: {
    range: [0, 0.4],
    model: (f) => f.magnetSeatModel('disc magnet 8x3', { fit: 'press' }),
    why: 'how much smaller a pocket is drawn than the magnet it grips, past hole_comp, and more than 0.4 mm splits its wall; the coupon prints 0 to 0.2',
    rule: (holdsAt) =>
      `How much smaller across a printed pocket is drawn than a disc magnet pressed into it, past hole_comp: the pocket on ${holdsAt} a 6x3 and an 8x3 magnet went into with a thumb or a vice, flush, without splitting the wall, and stayed in when the plate was turned over and tapped`,
  },
  magnet_glue: {
    range: [0, 0.6],
    model: (f) => f.magnetSeatModel('disc magnet 8x3', { fit: 'glue' }),
    why: "room for a film of glue across the pocket, past hole_comp, and past 0.6 mm the magnet sits off centre; the coupon's press row shows where a magnet drops in",
    rule: (holdsAt) =>
      `How much larger across a printed pocket is drawn than a magnet glued into it, past hole_comp: the least on ${holdsAt} a magnet dropped into freely, which leaves room for glue`,
  },
  magnet_crush: {
    range: [0, 0.6],
    model: (f) => f.magnetSeatModel('disc magnet 8x3', { fit: 'ribs' }),
    why: "how far inside the magnet the crush ribs' tips stand, past hole_comp, and past 0.6 mm a rib no longer crushes but splits. At 0 the ribs' tips stand at the magnet and hole_comp, a light crush once printed; the coupon prints 0.1 to 0.3, and 0 once it is centred on 0.1",
    rule: (holdsAt) =>
      `With crush ribs, how much smaller across the ribs' tips stand than the magnet, past hole_comp: the ribbed pocket on ${holdsAt} an 8x3 magnet pressed into by hand, flush, and held when the plate was turned over and tapped`,
  },
  snap_barb: {
    range: [0, 1],
    above: true,
    kit: 0.4,
    was: 'barb 0.4, the default',
    model: () => ({ rests: [] }),
    why: "a snap pin's barb past its peg, and past a millimetre the halves cannot close enough to let it through; the coupon prints 0.3 to 0.5",
    rule: (holdsAt) =>
      `A snap pin's barb past its peg: the one on ${holdsAt} that clicked through its socket by hand and held when pulled. A record for choosing the default: pins are still drawn with a 0.4 mm barb unless their name says barb N`,
  },
};

// The pull bolt on the holds coupon (row 46): an M8 printed bolt whose waist breaks across its layers, so it measures
// how strongly a plastic holds across its layers on the user's printer, where the data sheet's figure comes from test
// bars printed at 100% infill (or a plastic of their own gives none). It goes in the plastic's set
// as strength_z, which a printed bolt standing on its head, and every part pulled across its layers, then reads
function boltRule(project, set, key, data) {
  if (key !== 'strength_z' || data.rules?.density == null || typeof data.rules?.strength?.value !== 'number')
    return null;
  const holdsAt = couponAt('holds', project);
  const along = data.rules.strength.value,
    z = data.rules.strength_z;
  return {
    unit: 'MPa',
    predicted: z?.value ?? along,
    was: z ? `${set}.strength_z, ${z.kind}` : `${set}.strength, along the layers: no figure across them`,
    source: `${holdsAt}, the pull bolt broken on a luggage scale`,
    measuredRule: `Tensile strength of ${set.toUpperCase()} across its printed layers: the pull bolt on ${holdsAt}, printed standing, broken on a luggage scale at its 3.5 mm waist (the kilograms × 9.81 over 9.62 mm²). A printed bolt standing on its head, and any part pulled across its layers, takes it before the along-layer strength`,
    check: (x) =>
      !(x > 0) || x > along
        ? `is above 0 and no more than ${set}.strength, ${along} MPa: a print holds less across its layers than along them, so read the scale's peak again, and work it as kilograms × 9.81 over the waist's 9.62 mm²`
        : null,
  };
}
const printerName = (project) => {
  try {
    return fixingsContext({ project, dir: projectDir(project) }).context.printer?.name ?? 'x1c';
  } catch {
    return 'x1c';
  }
};
// A rule the workspace's copy lacks and the kit's own set of that name holds (a set copied before the rule was added)
function kitRule(set, key) {
  try {
    return JSON.parse(fs.readFileSync(path.join(RULE_DIRS.at(-1), `${set}.json`), 'utf8')).rules?.[key] ?? null;
  } catch {
    return null;
  }
}

// A typed figure that is most likely a slip: of the other sign from the one it replaces, or under half or over twice it.
// An estimate is a guess the measurement is there to correct, so it may move further: a tenth to ten times, which
// still catches a figure in the wrong unit or a diameter for a clearance. Nothing is said where there is no figure to
// compare with (a new rule, a fit the kit drew at 0)
const RATIO = { settled: [0.5, 2, 'half to twice it'], estimate: [0.1, 10, 'a tenth to ten times it, as an estimate'] };
function slipOf(value, prior, unit, kind) {
  if (typeof prior !== 'number' || !Number.isFinite(prior) || prior === 0) return null;
  const was = `${n(prior)}${unit ? ` ${unit}` : ''}`;
  if (value !== 0 && Math.sign(value) !== Math.sign(prior)) return `is of the other sign from the ${was} it replaces`;
  const r = value / prior,
    [least, most, said] = kind === 'estimate' ? RATIO.estimate : RATIO.settled;
  if (r < least || r > most) return `is ${n(r)} times the ${was} it replaces, outside ${said}`;
  return null;
}

// The assembly a measurement is for, from <project>/<assembly>; or with no ref, none: a coupon's figure, kept in the
// workspace's ledger. `what` says what the assembly is for, where it is not there
function assemblyOf(ref, what) {
  if (ref == null) return { project: null, assembly: null, shown: 'ledger.jsonl', history: 'cad history' };
  const [project, assembly] = String(ref).split('/');
  if (!project || !assembly || !fs.existsSync(assemblyPath(ref)))
    throw new CadError('measured.assembly', `no assembly "${ref}": give <project>/<assembly>, ${what}`);
  return { project, assembly, shown: ref, history: `cad history ${ref}` };
}

/**
 * Write measurements back.
 * @param {string | null} ref project/assembly, the one whose predictions it moves and whose checks are run either
 *   side; or null for a rule measured on a coupon with no assembly to run: written the same, kept in the workspace's
 *   ledger, with nothing said to have moved
 * @param {Record<string, number>} values name → measured value
 * @param {{ unit?: string, source?: string, rule?: string, date?: string, force?: boolean }} [options] force: write
 *   a figure under half or over twice the one it replaces, or of the other sign, which is otherwise refused as a slip
 * @returns {Promise<{ entries: object[], moved: { from: string, to: string }[] }>}
 */
export async function recordMeasured(ref, values, { unit, source, rule, date = today(), force = false } = {}) {
  const { project, assembly: name } = assemblyOf(
    ref,
    'the one whose predictions it moves, or leave it out to write a rule measured on a coupon (cad measured x1c.pilot_m3=2.9)',
  );
  if (!Object.keys(values).length)
    throw new CadError(
      'measured.usage',
      'usage: cad measured [<project>/<assembly>] <name>=<value> … [--unit mm] [--source "how it was measured"]',
    );
  const before = ref == null ? [] : await findingsOf(ref),
    entries = [],
    predictions = predictionsOf(before);
  const writes = [],
    slots = new Map(), // (every value is checked before any is written, so a refusal leaves the rule sets as they were)
    slips = [];
  // a rule's new value, checked before anything is written (a refusal leaves the rule sets as they were)
  const writeRule = (k, value, { from = null, unit: u = unit, frame = null } = {}) => {
    // printer.<rule>: the project's printer (cad.config.json's with no assembly named), written in its own set
    if (k.startsWith('printer.')) k = `${ruleSetOf('printer', project)}${k.slice('printer'.length)}`;
    const { set, rule: key, data, file, text, copied } = ruleFile(k);
    const old = data.rules?.[key],
      known =
        slotRule(project, set, key, data) ??
        rigRule(project, set, key, data, frame) ??
        couponRule(project, set, key, data) ??
        boltRule(project, set, key, data) ??
        fixingsRule(project, set, key) ??
        (old ? null : kitRule(set, key));
    if (known?.allowed && !known.allowed.includes(value))
      throw new CadError(
        'measured.value',
        `${k} is ${known.allowed.join(' or ')}: the flank forms the coupon prints (got ${value})`,
      );
    const wrong = known?.check?.(value);
    if (wrong) throw new CadError('measured.value', `${k} ${wrong} (got ${value})`);
    if (!old && !rule && !known)
      throw new CadError(
        'measured.rule',
        ref == null
          ? `${set} has no rule "${key}": --rule "what it is" to add it, or give the assembly first to measure one of its checks' predictions (cad measured <project>/<assembly> ${k}=${value})`
          : `${set} has no rule "${key}" (and no check here predicts "${k}"): --rule "what it is" to add it (checks: ${[...new Set(predictions.map((x) => x.code))].join(', ') || 'none'})`,
      );
    const had = old ?? known,
      prior = typeof had?.value === 'number' ? had.value : (known?.predicted ?? null);
    if (u && had?.unit && u !== had.unit)
      throw new CadError('measured.unit', `${k} is in ${had.unit}, and this is in ${u}: give it in ${had.unit}`);
    // a figure typed for a rule, held to the one it replaces (a figure worked out from a drop or a sag is not: the
    // estimate it replaces may be far out, and the drop or sag is checked where it is read; nor is a fit the coupon
    // bounds by what a fit of its kind can be, where 0 may be right). Said once every firmer check has had its say
    if (!from && !force && !known?.check && !known?.allowed) {
      // (a 0 where a coupon in the kit measures the figure is one it prints: it steps either side of the kit's figure,
      // and the fixings coupon's nut slots start at 0. An empty figure, which reads as 0, is refused at the command line)
      const kind = old?.kind ?? (/\bestimate\b/.test(known?.was ?? '') ? 'estimate' : null),
        slip =
          value === 0 && couponOf(set, key, data, printerName(project))
            ? null
            : slipOf(value, prior, had?.unit ?? u ?? '', kind);
      if (slip)
        slips.push(
          `${k}=${value} ${slip} (${old ? old.kind : (known?.was ?? 'the kit')}). That is most often a slip of the pen: a diameter for a clearance, a point in the wrong place. Measure it again; if it is right, give --force to write it as it is`,
        );
    }
    // its sentence: what was measured, never the estimate's "until it is measured": the one given, else the rig's, else the rule's own
    const entry = {
      value,
      unit: u ?? had?.unit ?? '',
      rule: (from ? null : rule) ?? known?.measuredRule ?? had.rule,
      kind: 'measured',
      source: [source || known?.source || 'measured on the bench', from].filter(Boolean).join(': '),
      checked: date,
    };
    if (data.part === 'slot') slots.set(set, { data, change: { ...slots.get(set)?.change, [key]: value } });
    writes.push({ file, key, entry, text, copied, set });
    entries.push({
      date,
      assembly: name,
      name: k,
      figure: entry.rule,
      unit: entry.unit,
      predicted: prior,
      was: old ? old.kind : (known?.was ?? known?.kind ?? null),
      measured: value,
      ratio: prior ? value / prior : null,
      ...(source ? { source } : {}),
    });
  };
  for (const [k, value] of Object.entries(values)) {
    if (!Number.isFinite(value)) throw new CadError('measured.value', `${k}: a measurement is a number (got ${value})`);
    const named = predictions.filter((x) => x.code === k || x.predict.name === k);
    if (named.length) {
      const p = named[0].predict;
      entries.push({
        date,
        assembly: name,
        name: k,
        code: named[0].code,
        figure: p.figure,
        unit: p.unit,
        predicted: p.value,
        measured: value,
        ratio: p.value ? value / p.value : null,
        ...(source ? { source } : {}),
      });
      // a drop on the joint rig: what the beam bends of it is the beam's own; the rest is the join turning, so its spring
      if (p.rig) {
        const r = p.rig,
          n = (x) => String(Number(Number(x).toFixed(3)));
        const frame = r.from === 'frame',
          rigidSaid = frame
            ? `the ${n(r.rigid)} mm the frame gives under ${n(r.force)} N at ${n(r.arm)} mm with the join${r.others ? ` and the ${r.others} other${r.others > 1 ? 's' : ''} on the same rule` : ''} held rigid`
            : `the ${n(r.rigid)} mm the beam bends by itself under ${n(r.force)} N at ${n(r.arm)} mm`;
        // the spring that gives the drop read, from the same model the prediction came from: the frame solved again at
        // each step of a bounded search, or the rig's closed form
        const found = typeof r.dropAt === 'function' ? springFor(r, value) : { refused: 'unsolved' };
        if (found.refused === 'stiff')
          throw new CadError(
            'measured.value',
            `${k}: ${n(value)} mm is no more than ${rigidSaid}, so the join would be stiffer than solid metal: read the drop again, from the dial's reading with the mass hung less its reading without`,
          );
        if (found.refused === 'soft')
          throw new CadError(
            'measured.value',
            `${k}: ${n(value)} mm is more than the join can give: even a million times softer than its ${(r.spring / 1e6).toFixed(3)} N·m/mrad it drops ${n(found.most)} mm, so something else gives (a support or another join loose, the dial's arm moving): look at what holds the frame and the dial, and read the drop again`,
          );
        if (found.refused)
          throw new CadError(
            'measured.value',
            `${k}: no join spring was found that gives ${n(value)} mm${frame ? " in the frame's solve" : ''}, so nothing is written: read the drop again, and check the frame's supports`,
          );
        const spring = found.spring,
          figure = Number((spring * r.per).toPrecision(4));
        writeRule(r.rule, figure, {
          unit: r.unit,
          frame: frame ? `${project}/${name}` : null,
          from: frame
            ? `${n(value)} mm drop of ${k.replace(/\.drop$/, '')} under ${n(r.force)} N at ${n(r.arm)} mm (${r.join}), in the frame's solve where ${n(r.rigid)} mm of it is the frame with the join${r.others ? ` and the ${r.others} other${r.others > 1 ? 's' : ''} on the same rule` : ''} held rigid, is a spring of ${(spring / 1e6).toFixed(3)} N·m/mrad`
            : `${n(value)} mm drop of ${k.replace(/\.drop$/, '')} under ${n(r.force)} N at ${n(r.arm)} mm (${r.join}), less the beam's own ${n(r.beam)} mm, is a spring of ${(spring / 1e6).toFixed(3)} N·m/mrad`,
        });
      }
      // the beam coupon: the modulus from its sag, the strength from the mass it broke at
      if (p.coupon) {
        const c = p.coupon,
          figure = couponFigure(c, p.value, value);
        if (!(value > 0))
          throw new CadError(
            'measured.value',
            `${k}: a ${c.kind === 'modulus' ? 'sag' : 'mass'} is above 0 (got ${value})`,
          );
        writeRule(c.rule, figure, {
          unit: c.unit,
          from:
            c.kind === 'modulus'
              ? `${n(value)} mm sag of ${k.replace(/\.sag$/, '')} under ${c.what}, against ${n(p.value)} mm at ${n(c.base)} MPa`
              : `broke at ${n(value)} kg ${c.what}, ${n(c.perKg)} MPa a kilogram on its own weight's ${n(c.self)} MPa`,
        });
      }
      continue;
    }
    writeRule(k, value);
  }
  // a slot's figures together still make a slot (an opening narrower than its cavity, lips thinner than it is deep)
  for (const [set, { data, change }] of slots) {
    try {
      slotModel(data, change);
    } catch (e) {
      throw new CadError('measured.value', `${set}: ${reason(e, 'slotModel')}`);
    }
  }
  if (slips.length) throw new CadError('measured.value', slips.join('\n'));
  // every value checked: now each set is written, the workspace's copy made from where it started where there is none
  const texts = new Map();
  for (const w of writes)
    texts.set(w.file, { ...w, text: setAt(texts.get(w.file)?.text ?? w.text, ['rules', w.key], w.entry) });
  insideWorkspace(ledgerFile(project)); // (the ledger, written after them, held to the guard before the first set is)
  for (const [file, w] of texts) {
    writeDesign(file, w.text); // (never through a link: own-files.mjs)
    if (w.copied) workspace().note(w.copied);
  }
  // (with no assembly there are no checks to run again: nothing is said to have moved)
  const after = ref == null ? [] : await findingsOf(ref),
    moved = movedBetween(before, after);
  fs.appendFileSync(
    insideWorkspace(ledgerFile(project)), // (never through a link: rules.mjs)
    entries.map((e) => JSON.stringify({ ...e, moved: moved.filter((m) => m.figure) })).join('\n') + '\n',
  );
  return { entries, moved, findings: after };
}

// The coupons that settle a printer's or a plastic's figures (examples/bench/projects/benchmarks/MEASURE.md): the
// object printed, its rows there, and the rules it measures (a pattern for one per thread). `names` are the ones it
// settles that a set may not hold yet, listed for an assembly the coupon is in until each is measured
const COUPONS = [
  { object: 'fit-bar', said: 'the fit bar', rows: '4', printer: ['hole_comp'] },
  { object: 'seats-coupon', said: 'the seats coupon', rows: '21', printer: ['press', 'slip'] },
  {
    object: 'fixings-coupon',
    said: 'the fixings coupon',
    rows: '22 to 28',
    printer: [
      /^pilot_m[\d_]+(_[a-z][a-z0-9]*)?$/,
      /^insert_m[\d_]+(_[a-z][a-z0-9]*)?$/,
      'nut_fit',
      'nut_slip',
      'thread_gap',
      'thread_flank',
    ],
    names: [
      'pilot_m2',
      'pilot_m2_5',
      'pilot_m3',
      'pilot_m4',
      'pilot_m5',
      'insert_m2',
      'insert_m3',
      'nut_fit',
      'nut_slip',
      'thread_gap',
      'thread_flank',
    ],
    // (a thread set's pilot and insert hole are the starting figures the coupon's x1c.pilot_m3 and the like replace)
    other: (set, key) => /^m\d[\d_]*$/.test(set) && ['pilot', 'insert_hole'].includes(key),
  },
  {
    object: 'holds-coupon',
    said: 'the holds coupon',
    rows: '40 to 46',
    printer: ['snap_barb', 'snap_clearance', 'pin_press', 'pin_slip', 'magnet_press', 'magnet_crush'],
    plastic: ['strength_z'],
    names: ['snap_barb', 'snap_clearance', 'pin_press', 'pin_slip', 'magnet_press', 'magnet_crush'],
  },
  {
    object: 'slot-coupon',
    said: 'the slot coupon',
    rows: '29 to 33',
    printer: ['slot_fit', 'printed_slot_fit'],
    names: ['slot_fit', 'printed_slot_fit'],
  },
  // (these two are settled through the drops and sags their assemblies predict: cad measured <ref> c1.drop=<mm>)
  {
    object: 'joint-hanger',
    said: 'the joint rig',
    rows: '34 to 37',
    other: (set, key, data) =>
      set === JOIN_SET || (data?.part === 'fitting' && /_stiffness$/.test(key)) || key === 'hold_along',
  },
  {
    said: 'the beam coupon',
    rows: '38 and 39',
    plastic: [/^beam_(modulus|strength)(_z)?$/],
    here: (findings) => findings.some((x) => x.code === 'beam.coupon'),
  },
];
const SETTLED = new Set(['measured', 'spec', 'derived']); // (a derived rule follows others, which are listed themselves)
const UNSETTLED = ['estimate', 'community', 'default'];
// the coupon that measures a rule, if one in the kit does
function couponOf(set, key, data, printer) {
  const is = (list) => (list ?? []).some((p) => (typeof p === 'string' ? p === key : p.test(key)));
  return (
    COUPONS.find(
      (c) =>
        (set === printer && is(c.printer)) ||
        (data?.rules?.density != null && is(c.plastic)) ||
        c.other?.(set, key, data),
    ) ?? null
  );
}
// whether an assembly is that coupon: it prints the coupon's object, or makes its predictions
const isHere = (c, objects, findings) => (c.object ? objects.has(c.object) : !!c.here?.(findings));
// every rule an assembly's build and checks read: its objects' own (estimates among their variables too), the rules
// its positions and checks named, the holes v.fixings drew (and the hole compensation added to them), and what its
// findings say they rest on
function rulesUsed(s, findings, printer) {
  const names = new Set();
  for (const o of s.objects) {
    for (const e of o.built?.entries ?? [])
      if (e.used || (!e.name.includes('.') && e.kind === 'estimate')) names.add(e.name);
    for (const h of o.built?.fixings ?? []) {
      if (typeof h.refs?.rule === 'string') names.add(h.refs.rule);
      if (h.values?.comp > 0) names.add(`${printer}.hole_comp`);
    }
  }
  for (const x of s.seen ?? []) names.add(x);
  for (const x of findings) {
    const r = x.refs ?? {};
    for (const v of [
      r.rule,
      ...(Array.isArray(r.rests) ? r.rests : []),
      ...(x.code === 'rules.estimate' ? (r.rules ?? []) : []),
    ])
      if (typeof v === 'string') names.add(v);
  }
  // printer.<rule>, as a design that names the project's printer reads it: listed once, by the printer's own set
  return new Set([...names].map((x) => (x.startsWith('printer.') ? `${printer}${x.slice('printer'.length)}` : x)));
}
// a rule set read and not written: the workspace's copy, else the kit's, else for the joins set @rulecad/frames' estimates
const setOf = (name) => {
  try {
    return peekRuleSet(name);
  } catch (e) {
    if (name === JOIN_SET) return joinRuleSet();
    throw e;
  }
};
const ruleAt = (name) => {
  const dot = name.indexOf('.');
  if (dot < 1) return null;
  try {
    const set = setOf(name.slice(0, dot));
    return {
      set: name.slice(0, dot),
      key: name.slice(dot + 1),
      data: set,
      rule: set.rules?.[name.slice(dot + 1)] ?? null,
    };
  } catch {
    return null; // (an item's or another object's value, not a rule set's)
  }
};

/**
 * What an assembly still assumes: every rule it reads that is an estimate, a community figure or a default (its
 * figure, what it is, the coupon in the kit that measures it, and whether this assembly is that coupon), each figure
 * a coupon in it measures that its set does not hold yet, and each prediction its checks make.
 * @param {string} ref project/assembly
 * @returns {Promise<{ assembly: string, printer: string, rows: { name: string, value: any, unit: string, rule: string, trust: string,
 *   coupon: string | null, here: boolean, settle: string, was?: string, code?: string }[] }>} trust is the rule's kind
 *   (estimate, community, default), "none yet" for a coupon's figure the set lacks, or "prediction" (code: the check's);
 *   printer is the rule set of the project's printer, by its own name (x1c), as the rows name its rules
 */
export async function assumptions(ref) {
  const [project] = String(ref).split('/');
  if (!fs.existsSync(assemblyPath(ref)))
    throw new CadError(
      'measured.assembly',
      `no assembly "${ref}": give <project>/<assembly>, the one whose figures it lists`,
    );
  const s = await buildAssembly(ref),
    findings = checkAssembly(s),
    printer = printerName(project),
    objects = new Set(s.objects.map((o) => o.objName)),
    settle = (name) => `cad measured ${ref} ${name}=<value>`,
    rows = [],
    listed = new Set();
  const est = new Set(findings.find((x) => x.code === 'rules.estimate')?.refs?.rules ?? []);
  const row = (name, { set, key, data, was, ...shown }) => {
    const c = set ? couponOf(set, key, data, printer) : null;
    listed.add(name);
    rows.push({
      name,
      ...shown,
      coupon: c ? `${c.said} (MEASURE.md ${c.rows.includes(' ') ? 'rows' : 'row'} ${c.rows})` : null,
      here: !!c && isHere(c, objects, findings),
      settle: settle(name),
      ...(was ? { was } : {}),
    });
  };
  for (const name of rulesUsed(s, findings, printer)) {
    const r = unsettledRow(name, est);
    if (r) row(name, r);
  }
  // what a coupon in this assembly measures that the printer's set does not hold as measured yet
  for (const c of COUPONS.filter((x) => x.names && isHere(x, objects, findings)))
    for (const key of c.names) {
      const r = listed.has(`${printer}.${key}`) ? null : couponFigureRow(project, printer, key);
      if (r) row(`${printer}.${key}`, r);
    }
  // the least settled first: what the set has no figure for, then estimates, community figures and defaults
  const order = ['none yet', ...UNSETTLED];
  rows.sort((a, b) => order.indexOf(a.trust) - order.indexOf(b.trust));
  for (const x of predictionsOf(findings))
    rows.push({
      name: x.predict.name ?? x.code,
      value: x.predict.value,
      unit: x.predict.unit ?? '',
      rule: x.predict.figure,
      trust: 'prediction',
      code: x.code,
      coupon: null,
      here: true,
      settle: settle(x.predict.name ?? x.code),
    });
  return { assembly: ref, printer, rows };
}
// a rule the assembly reads, as a row of the table if it is not settled (an estimate, a community figure, a default)
function unsettledRow(name, est) {
  const at = ruleAt(name);
  // (an object's own estimate, or a rule that could not be read)
  if (!at?.rule) return est.has(name) ? { value: null, unit: '', rule: '', trust: 'estimate' } : null;
  const kind = at.rule.kind ?? (est.has(name) ? 'estimate' : null);
  if (!UNSETTLED.includes(kind) && !est.has(name)) return null;
  return {
    value: at.rule.value,
    unit: at.rule.unit ?? '',
    rule: at.rule.rule ?? '',
    trust: kind ?? 'estimate',
    set: at.set,
    key: at.key,
    data: at.data,
  };
}
// a figure a coupon measures, as a row of the table unless the printer's set holds it settled: what the set holds, else
// what the kit draws in its place (the model's figure, or the kit's own set's where the workspace's copy is older)
function couponFigureRow(project, printer, key) {
  const name = `${printer}.${key}`,
    at = ruleAt(name);
  if (at?.rule) {
    if (SETTLED.has(at.rule.kind)) return null;
    const { value, unit = '', rule = '', kind } = at.rule;
    return { value, unit, rule, trust: kind ?? 'estimate', set: printer, key, data: at.data };
  }
  let known = null;
  try {
    known = at ? (slotRule(project, printer, key, at.data) ?? fixingsRule(project, printer, key)) : null;
  } catch {
    // (a figure the fixings cannot work out here: listed without what it was drawn with)
  }
  const kit = known ? null : kitRule(printer, key); // (a set copied before the kit had the rule)
  const from = known
    ? { value: known.predicted, unit: known.unit, rule: known.rule ?? known.measuredRule, was: known.was }
    : { value: kit?.value, unit: kit?.unit, rule: kit?.rule, was: kit ? `the kit's ${name}, ${kit.kind}` : undefined };
  return {
    value: from.value ?? null,
    unit: from.unit ?? '',
    rule: from.rule ?? '',
    trust: 'none yet',
    set: printer,
    key,
    data: at?.data,
    was: from.was,
  };
}

// What the kit assumes, as a Markdown table: each rule used that is not yet settled, its trust, what measures it (this
// assembly, where it is that coupon), and each prediction to measure
export async function assumptionsTable(ref) {
  const { rows } = await assumptions(ref),
    figure = (r) =>
      r.value == null ? '' : `${typeof r.value === 'number' ? n(r.value) : r.value}${r.unit ? ` ${r.unit}` : ''}`;
  const cell = (t) => String(t ?? '').replace(/\|/g, '\\|');
  return [
    '| What the kit assumes | What it is | Trust | Measured by | How to settle it |',
    '|---|---|---|---|---|',
    ...rows.map((r) =>
      r.trust === 'prediction'
        ? `| ${cell(r.rule)} | ${figure(r)}, predicted by \`${r.code}\` | prediction | this assembly | \`${r.settle}\` |`
        : `| \`${r.name}\` | ${[figure(r), cell(r.rule)].filter(Boolean).join(': ')}${r.was ? ` (drawn with ${cell(r.was)})` : ''} | ${r.trust} | ${r.here ? `this assembly, ${r.coupon}` : (r.coupon ?? 'no coupon in the kit: a test print of your own')} | \`${r.settle}\` |`,
    ),
  ].join('\n');
}
/**
 * Take a row out of an assembly's ledger: a figure written by mistake. The rule it went into is in a file of its own
 * (rules/<set>.json), which this leaves as it is: what that file still holds for the name is returned, so the person
 * can set it back there.
 * @param {string | null} ref project/assembly, or null for a row written with no assembly (the workspace's ledger)
 * @param {string} date the row's date, YYYY-MM-DD, as cad history shows it
 * @param {string} which the row's name (x1c.fit, c1.drop), or its name and figure (x1c.fit=0.9) where the ledger holds
 *   that name more than once that day
 * @returns {{ struck: object[], lines: string[], rule: { file: string, name: string, value: any, kind: string | null,
 *   same: boolean, said: string } | null }}
 */
export function strikeLedger(ref, date, which) {
  // (rows written with no assembly: the workspace's ledger, which cad history alone shows)
  const { project, assembly, shown, history } = assemblyOf(ref, 'the one the row is for');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)))
    throw new CadError(
      'measured.usage',
      `--strike takes the row's date, as ${history} shows it (2026-12-01), then its name (got "${date}")`,
    );
  const eq = String(which).indexOf('='),
    given = eq > 0 ? which.slice(0, eq) : String(which),
    // printer.<rule>: written to the ledger under the printer's own name, as cad measured wrote it
    name = given.startsWith('printer.') ? `${ruleSetOf('printer', project)}${given.slice('printer'.length)}` : given,
    figure = eq > 0 ? Number(which.slice(eq + 1)) : null;
  if (eq > 0 && (!which.slice(eq + 1).trim() || !Number.isFinite(figure)))
    throw new CadError('measured.usage', `${which}: give the row's figure after the "=", as cad history shows it`);
  const rows = readLedger(project),
    hit = (e) =>
      (e.assembly ?? null) === assembly &&
      e.date === date &&
      e.name === name &&
      (figure == null || Math.abs(e.measured - figure) < 1e-9);
  const struck = rows.filter(hit);
  if (!struck.length) {
    const dates = rows.filter((e) => (e.assembly ?? null) === assembly && e.name === name).map((e) => e.date);
    throw new CadError(
      'measured.strike',
      `${shown}: no row for ${which} on ${date} in the ledger` +
        (dates.length ? ` (it has ${name} on ${[...new Set(dates)].join(', ')})` : ` (${history} lists its rows)`),
    );
  }
  // two measurements of one figure on one day: which is the slip is the person's to say
  if (figure == null && new Set(struck.map((e) => e.measured)).size > 1)
    throw new CadError(
      'measured.strike',
      `${shown}: the ledger has ${name} ${struck.length} times on ${date} (${struck.map((e) => n(e.measured)).join(', ')}): name the one to strike with its figure, ${name}=${n(struck.at(-1).measured)}`,
    );
  const kept = rows.filter((e) => !hit(e));
  fs.writeFileSync(
    insideWorkspace(ledgerFile(project)), // (never through a link: rules.mjs)
    kept.map((e) => JSON.stringify(e)).join('\n') + (kept.length ? '\n' : ''),
  );
  // the rule set the figure went into: the workspace's copy, if the name is a rule's
  let rule = null;
  const dot = name.indexOf('.'),
    file = dot > 0 ? path.join(wsRoot(), 'rules', `${name.slice(0, dot)}.json`) : null;
  if (file && fs.existsSync(file)) {
    let held;
    try {
      held = JSON.parse(readOwnText(file)).rules?.[name.slice(dot + 1)];
    } catch {
      held = undefined; // (a set that does not read: nothing to say of it)
    }
    if (held) {
      const rel = path.relative(wsRoot(), file).split(path.sep).join('/'),
        same = struck.some((e) => e.measured === held.value);
      rule = {
        file: rel,
        name,
        value: held.value,
        kind: held.kind ?? null,
        same,
        said: same
          ? `${rel} still holds ${name} = ${held.value} (${held.kind ?? 'no kind'}): the ledger and the rule set are kept apart, so set it back there too (git checkout ${rel}, or cad measured with the right figure)`
          : `${rel} holds ${name} = ${held.value} (${held.kind ?? 'no kind'}), not the struck figure: the rule set is as it was`,
      };
    }
  }
  return { struck, lines: ledgerLines(struck), rule };
}

/**
 * What this workspace measured that the kit does not hold yet, to send to the kit: each rule written as measured in a
 * rule set of the workspace's (rules/<set>.json) whose figure the kit's own set lacks, or holds as anything but a
 * measurement checked that day or since, as a change to the kit's file (a unified diff against
 * packages/rules/<set>.json, its layout kept, the rest of the file as the kit has it). A set the kit has no file for
 * (the joins set, a part of the maker's own) cannot be a change to one: its measured rules are listed apart, to send as
 * they are.
 * @returns {{ sets: { set: string, file: string, rules: { name: string, value: any, unit: string, checked: string |
 *   null, source: string, kit: { value: any, kind: string | null } | null }[] }[], alone: { set: string, file: string,
 *   rules: { name: string, value: any, unit: string, checked: string | null, source: string }[] }[], diff: string }}
 */
export function exportMeasured() {
  const own = path.join(wsRoot(), 'rules'),
    kitDir = RULE_DIRS.at(-1),
    sets = [],
    alone = [],
    diffs = [];
  let files = [];
  try {
    files =
      own === kitDir
        ? []
        : fs
            .readdirSync(own)
            .filter((f) => f.endsWith('.json'))
            .sort();
  } catch {
    // (no rules folder: nothing measured here)
  }
  for (const f of files) {
    let data;
    try {
      data = JSON.parse(readOwnText(path.join(own, f)));
    } catch {
      continue; // (a set that does not read is cad rules check's to name)
    }
    const set = f.slice(0, -5),
      kitFile = path.join(kitDir, f),
      kitText = fs.existsSync(kitFile) ? fs.readFileSync(kitFile, 'utf8') : null,
      kit = kitText ? (JSON.parse(kitText).rules ?? {}) : null;
    const row = (key, r) => ({
      name: `${set}.${key}`,
      value: r.value,
      unit: r.unit ?? '',
      checked: r.checked ?? null,
      source: r.source ?? '',
    });
    // a measured figure the kit has as well as this, or measured since, is the kit's already
    const theirs = (key, r) =>
      kit?.[key]?.kind === 'measured' &&
      (JSON.stringify(kit[key]) === JSON.stringify(r) || String(kit[key].checked ?? '') >= String(r.checked ?? ''));
    const mine = Object.entries(data.rules ?? {}).filter(([key, r]) => r?.kind === 'measured' && !theirs(key, r));
    if (!mine.length) continue;
    if (!kitText) {
      alone.push({ set, file: `rules/${f}`, rules: mine.map(([key, r]) => row(key, r)) });
      continue;
    }
    let text = kitText;
    for (const [key, r] of mine) text = setAt(text, ['rules', key], r);
    sets.push({
      set,
      file: `packages/rules/${f}`,
      rules: mine.map(([key, r]) => ({
        ...row(key, r),
        kit: kit[key] ? { value: kit[key].value, kind: kit[key].kind ?? null } : null,
      })),
    });
    diffs.push(unifiedDiff(`packages/rules/${f}`, kitText, text));
  }
  return { sets, alone, diff: diffs.join('') };
}

// The lines of two texts as a shortest list of steps, each [' ', line] kept, ['-', line] gone or ['+', line] new:
// Myers' method, quick where two texts differ in a few places, as a rule set with a few figures changed does
function editScript(a, b) {
  const trace = [];
  let v = new Map([[1, 0]]);
  search: for (let d = 0; d <= a.length + b.length; d++) {
    trace.push(v);
    v = new Map(v);
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v.get(k - 1) < v.get(k + 1)) ? v.get(k + 1) : v.get(k - 1) + 1,
        y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) (x++, y++);
      v.set(k, x);
      if (x >= a.length && y >= b.length) break search;
    }
  }
  const steps = [];
  let x = a.length,
    y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const t = trace[d],
      k = x - y,
      back = k === -d || (k !== d && t.get(k - 1) < t.get(k + 1)) ? k + 1 : k - 1,
      px = t.get(back),
      py = px - back;
    for (; x > px && y > py; x--, y--) steps.push([' ', a[x - 1]]);
    if (d > 0) steps.push(x === px ? ['+', b[py]] : ['-', a[px]]);
    x = px;
    y = py;
  }
  return steps.reverse();
}

// Two texts' difference as a unified diff of one file, three lines kept round each change (what git apply and patch read)
function unifiedDiff(file, before, after) {
  const lines = (t) => (t.endsWith('\n') ? t.slice(0, -1) : t).split('\n'),
    steps = editScript(lines(before), lines(after)),
    at = [], // each step's line in the old text and in the new, counted from 0
    C = 3;
  let i = 0,
    j = 0;
  for (const [op] of steps) {
    at.push([i, j]);
    if (op !== '+') i++;
    if (op !== '-') j++;
  }
  const changed = steps.flatMap(([op], s) => (op === ' ' ? [] : [s]));
  if (!changed.length) return '';
  const hunks = [];
  for (const s of changed) {
    const last = hunks.at(-1);
    if (last && s - last[1] <= 2 * C) last[1] = s;
    else hunks.push([s, s]);
  }
  const out = [`--- a/${file}`, `+++ b/${file}`];
  for (const [s, e] of hunks) {
    const from = Math.max(0, s - C),
      to = Math.min(steps.length - 1, e + C),
      part = steps.slice(from, to + 1),
      olds = part.filter(([op]) => op !== '+').length,
      news = part.filter(([op]) => op !== '-').length;
    const [oi, nj] = at[from];
    out.push(`@@ -${olds ? oi + 1 : oi},${olds} +${news ? nj + 1 : nj},${news} @@`);
    for (const [op, line] of part) out.push(`${op}${line}`);
  }
  return out.join('\n') + '\n';
}

// A table kept in a file, between two markers: the rest of the file stays as written
export const MARK = ['<!-- cad measured: start -->', '<!-- cad measured: end -->'];
export function writeTable(file, table) {
  const text = fs.existsSync(file) ? readOwnText(file) : '',
    a = text.indexOf(MARK[0]),
    b = text.indexOf(MARK[1]);
  const block = `${MARK[0]}\n${table}\n${MARK[1]}`;
  writeOutput(
    file, // (a file of the workspace never through a link, nor one with a second name elsewhere: own-files.mjs)
    a >= 0 && b > a
      ? text.slice(0, a) + block + text.slice(b + MARK[1].length)
      : `${text}${text && !text.endsWith('\n') ? '\n' : ''}\n${block}\n`,
  );
}

export const ledgerLines = (entries) =>
  entries.map(
    (e) =>
      `${e.date}  ${e.assembly ? `${e.assembly}  ` : ''}${e.name}: measured ${n(e.measured)} ${e.unit || ''}`.trimEnd() +
      (e.predicted != null
        ? `, predicted ${n(e.predicted)}${e.was ? ` (${e.was})` : ''}${e.ratio != null ? `, ratio ${n(e.ratio)}` : ''}`
        : '') +
      (e.source ? `  [${e.source}]` : ''),
  );
