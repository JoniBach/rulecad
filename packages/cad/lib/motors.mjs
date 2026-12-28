// Motors in assemblies: an item with "motor" is drawn from @rulecad/motors, its shaft turns a joint (the assembly's
// slider is the motor turning), and the assembly can say what it has to do: "loads" on joints or masses on links.
// From those, what reaches each loaded joint through the meshes and planetaries, whether the joint holds with the
// power on and off, and whether the shaft and its mount are fit for it.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { motorModel, motorParts, mountModel, performance } from '@rulecad/motors';
import { env } from './env.mjs';
import { stageEfficiency } from '@rulecad/gears';
import { screwGroup } from '@rulecad/fixings';
import { classOfModulus } from '@rulecad/fixings/internal';
import { screwBuckling, screwWhip } from '@rulecad/frames';
import { named } from './parts.mjs';
import { referenceBuilt } from './bought.mjs';
import { grid as makeGrid, analyse, positions } from '@rulecad/fea';
import { backendFor } from '#fea-threads';
import { writeCacheFile, readCacheJson } from './cache-file.mjs';
import { feKey } from './fe-key.mjs';
import { slowSolve } from './fe-note.mjs';
import { paths, printerOf } from './workspace.mjs';
import { peekRuleSet, resolve } from './rules.mjs';
import { figuresFor } from './printer.mjs';
import { partMaterials, judgedIn } from './materials.mjs';
import { positive, within } from './ranges.mjs';
import { solidFill } from './optimise.mjs';
import { axisOf, partMasses, pointMasses, driveLoadAt, countedFor } from './carried.mjs';
import { sub, add, dot, cross, norm, top } from './helpers.mjs';
import { jointDrive, jointSlides, jointTurns } from './joint-kinds.mjs';

const n3 = (x, d = 3) => String(Number(x.toFixed(d)));
const G = 9.80665; // m/s²

/**
 * The working figures of the motor checks that no motor's rule set holds, each with what it rests on, in fasten.mjs's
 * FASTEN shape. A finding that rests on one names it in its refs (`figures: ['MOTOR_CHECK.margin']`), so it can be
 * traced, and replaced by a measurement where the design gives its own figure.
 */
export const MOTOR_CHECK = {
  margin: {
    value: 2,
    unit: '× torque',
    rule: 'A motor passes motor.torque when it gives this many times the torque its load needs, where its drive gives no "margin": under it, a warning; under 1, a failure. A stepper\'s torque falls with speed, heat and a supply below its rating, and a stepper that is short of torque skips steps without saying so',
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: the cautious end of the 1.5 to 2 times that stepper sizing guides commonly advise',
    checked: '2026-12-11',
  },
  axis: {
    value: 0.05,
    unit: 'mm',
    rule: "A motor's shaft is on the axis of the joint it drives when it lies this near it and parallel: the play of floating point and of anchors placed by expressions, far under any coupling's allowance",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: the same as FASTEN.align',
    checked: '2026-12-11',
  },
  screw_friction: {
    value: 0.15,
    unit: '',
    rule: "A lead screw's thread friction where its drive gives none: igus's figure for iglidur J running dry, assumed for a brass or POM nut. It sets the screw's efficiency and whether it holds with the power off: measure it",
    kind: 'estimate',
    source:
      "The t8-screw rule set's friction_coefficient (igus blog on lead screw efficiency, https://blog.igus.eu/?p=19485)",
    checked: '2026-12-11',
  },
  screw_flank: {
    value: 15,
    unit: 'deg',
    rule: "A lead screw's flank angle, half its thread's included angle, where its drive gives none: a trapezoidal thread's 30° thread has 15° flanks. Friction on a flank pushes harder than on a square thread, by one over the cosine of this angle",
    kind: 'standard',
    source:
      'ISO 2904 trapezoidal threads, 30° included angle (Roymech, https://roymech.org/Useful_Tables/Screws/Trapezoidal.html)',
    checked: '2026-12-11',
  },
  screw_diameter: {
    value: 8,
    unit: 'mm',
    rule: "A lead screw's outside diameter where its drive gives none: a T8, the common hobby lead screw",
    kind: 'default',
    source: "The t8-screw rule set's diameter",
    checked: '2026-12-11',
  },
  screw_pitch: {
    value: 2,
    unit: 'mm',
    rule: "The thread pitch a lead screw's pitch diameter is worked out from where its drive gives no pitch_diameter: the outside diameter less half this (the ISO 2904 formula d2 = d - 0.5 P), at a T8's pitch",
    kind: 'default',
    source: "The t8-screw rule set's pitch and pitch_diameter (ISO 2904 formula, as that set gives it)",
    checked: '2026-12-11',
  },
  belt: {
    value: 0.95,
    unit: '',
    rule: "The share of a motor's work a toothed belt passes to the slide it drives: the rest goes in the belt's flexing and the bearings of its pulleys",
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: the low, cautious end of what toothed belt drives are usually said to pass (about 95 to 98%)',
    checked: '2026-12-11',
  },
  mount: {
    value: 2,
    unit: '× strength',
    rule: "The part a motor is screwed to passes when the plastic under its screws bears at most half its material's strength, and when the part bends and is stressed at most half the fit and the strength allow, under the motor's full torque",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: the factor of two the kit puts on printed parts under a known load',
    checked: '2026-12-11',
  },
  mount_fit: {
    value: 0.2,
    unit: 'mm',
    rule: 'How far a motor\'s shaft tip may move as its mount bends, where the drive gives no "deflection" and the printer\'s rule set no fit: the usual fit between printed parts',
    kind: 'default',
    source: "A working figure of @rulecad/cad: the fit most printers' rule sets give (x1c.fit)",
    checked: '2026-12-11',
  },
  room: {
    value: 25,
    unit: 'degC',
    rule: "The room a motor works in, which its maker's temperature rise is added to for its case's temperature against what it is mounted on",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: a warm room; a motor in an enclosure runs hotter',
    checked: '2026-12-11',
  },
  bore_slack: {
    value: 0.5,
    unit: 'mm',
    rule: 'A bore on a motor shaft fails as too slack when it is this far clear of the shaft at its closest: it does not hold the part true',
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  bore_tight: {
    value: 0.2,
    unit: 'mm',
    rule: "A bore on a motor shaft fails as too tight when it is this much smaller than the shaft: a printed hub does not stretch that far and won't go on",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  grip: {
    value: 1.5,
    unit: '× shaft diameter',
    rule: "A part on a motor shaft wants at least this many of the shaft's diameters of it in its bore (or, on a flatted shaft, the lesser of that and grip_flat of the flat), or it rocks and rounds its bore out",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  grip_flat: {
    value: 0.8,
    unit: '× flat length',
    rule: "On a flatted shaft, the share of the flat's length a part wants in its bore, where that is less than grip's diameters: a short flat can't give more",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
};
const mc = (k) => `MOTOR_CHECK.${k}`;

/**
 * A lead screw's efficiency forwards, as the t8-screw rule set works it out: tan(λ) / tan(λ + atan(f / cos α)), with λ the
 * lead angle at the pitch diameter, f the thread's friction and α its flank angle (half the thread's angle). It holds
 * with the power off while λ is under atan(f / cos α).
 * @param {{ lead: number, pitch_diameter: number, friction: number, flank: number }} o mm, mm, a fraction, degrees
 * @returns {{ efficiency: number, lead: number, friction: number, locks: boolean }} the efficiency, a fraction; the lead
 *   angle and the friction angle, radians; whether it locks
 */
export function leadScrewEfficiency({ lead, pitch_diameter, friction, flank }) {
  const lambda = Math.atan(lead / (Math.PI * pitch_diameter)),
    phi = Math.atan(friction / Math.cos((flank * Math.PI) / 180));
  return { efficiency: Math.tan(lambda) / Math.tan(lambda + phi), lead: lambda, friction: phi, locks: lambda < phi };
}

// A motor item, built: its parts (body and shaft), anchors from its model, its figures as values and rules
export function motorBuilt(spec, num, id) {
  const what = `item ${id}: motor`;
  if (!spec || typeof spec !== 'object' || !spec.model)
    throw new Error(`${what}: give { "model": "nema17", "drives": "<joint>" }`);
  const set = Object.fromEntries(
    Object.entries(spec.set || {}).map(([k, v]) => {
      if (typeof v !== 'string') return [k, v];
      try {
        return [k, num(v)];
      } catch {
        return [k, v];
      }
    }),
  );
  const model = motorModel(spec.model, set),
    { body, shaft } = motorParts(model);
  const parts = named(shaft ? { body, shaft } : { body }, {
    body: { label: `${model.name} body` },
    ...(shaft ? { shaft: { label: `${model.name} shaft` } } : {}),
  });
  const anchors = Object.fromEntries(
    Object.entries(model.anchors).map(([k, a]) => [k, { at: a.origin, axis: a.axis }]),
  );
  const values = Object.fromEntries(
    Object.entries(model.figures)
      .filter(([, f]) => typeof f.value === 'number')
      .map(([k, f]) => [k, f.value]),
  );
  const entries = Object.entries(model.figures).map(([k, f]) => ({
    name: `${model.name}.${k}`,
    value: f.value,
    unit: f.unit,
    rule: f.rule,
    kind: f.kind,
    source: f.source,
    checked: f.checked,
    set: model.name,
  }));
  return referenceBuilt({
    id,
    key: 'motor',
    objName: `motor:${model.name}`,
    name: model.name,
    parts,
    anchors,
    entries,
    values,
    extra: {
      motor: model,
      spec,
      bought: {
        set: model.name,
        variant: String(spec.model).toLowerCase() === model.name.toLowerCase() ? null : String(spec.model),
        part: 'motor',
        mass: model.mass ?? null,
      },
    },
  });
}

// Which joint each motor drives, checked by name; a servo's range and a stepper's step go on the joint. The shaft
// turns in what it drives, so that pair may overlap: the body is still checked against everything.
export function motorDrives(a, placed, joints, num, file) {
  const drives = [],
    taken = new Map();
  placed.forEach(([it, c], k) => {
    if (!it.motor) return;
    const what = `item ${c.id}: motor`,
      id = it.motor.drives,
      where = `${file ? `${file}: ` : ''}${what}`,
      spec = motorFigures(it.motor, where, num);
    if (id == null) {
      drives.push({ item: k, id: c.id, model: c.src.motor, spec, joint: null });
      return;
    } // on the bench, turning nothing
    const j = joints.find((x) => x.id === id);
    if (!j)
      throw new Error(`${what}: drives "${id}", which isn't a joint (${joints.map((x) => x.id).join(', ') || 'none'})`);
    if (jointSlides(j) && (spec.leadscrew || spec.belt)) j.slide = slideDrive(spec, where, j, num);
    else if (!jointTurns(j))
      throw new Error(
        `${what}: a motor turns a revolute (${j.id} is a ${j.type}): drive the gear and let the slide follow it, or give "leadscrew" or "belt"`,
      );
    if (j.follow)
      throw new Error(`${what}: ${j.id} follows ${j.follow[0]}: a motor drives the joint that leads the train`);
    if (taken.has(id)) throw new Error(`${what}: ${id} is driven by ${taken.get(id)} already: one motor to a joint`);
    taken.set(id, c.id);
    const model = c.src.motor,
      written = (a.joints || []).find((x) => x.id === id);
    if (model.range != null) {
      const half = model.range / 2,
        d = j.dofs[0];
      if (written.min == null && written.max == null) {
        d[0] = -half;
        d[1] = half;
        d[2] = Math.min(half, Math.max(-half, d[2]));
      } else if (d[0] < -half - 1e-9 || d[1] > half + 1e-9)
        throw new Error(`${what}: a ${model.name} turns ${model.range}°, and ${j.id} asks for ${d[0]}° to ${d[1]}°`);
    }
    if (model.stepAngle) j.step = model.stepAngle;
    drives.push({ item: k, id: c.id, model, spec, joint: id });
  });
  return drives;
}

// A motor item's own figures, each read as the expression the schema types it as and held to its range, so a typo is
// refused by its file and field (issue #524) rather than carried into the torque, heat and mount findings: the spec
// as given, with these as numbers. `where` names the file and the item
function motorFigures(spec, where, num) {
  const read = (field) => (spec[field] == null ? undefined : num(spec[field], `${where}: ${field}`)),
    out = { ...spec };
  const figures = {
    speed: (v) => positive(v, where, 'speed', 'the speed it works at', 'rpm'),
    margin: (v) => positive(v, where, 'margin', 'how many times the torque needed it must give'),
    duty: (v) => within(v, [0, 1], where, 'duty', 'the share of the time it is powered', { above: true }),
    current: (v) => positive(v, where, 'current', 'the current its driver is set to', 'A'),
    deflection: (v) => positive(v, where, 'deflection', 'the most its mount may bend under it', 'mm'),
  };
  for (const [field, check] of Object.entries(figures)) {
    const v = read(field);
    if (v !== undefined) out[field] = check(v);
  }
  return out;
}

// A motor driving a slide directly, through a lead screw or a belt: mm per turn, how much power gets through, and whether
// it holds with the power off. A screw locks when its lead angle is under its friction angle. A screw's efficiency is
// the t8-screw rule set's formula (leadScrewEfficiency), at its pitch diameter and flank; what the drive leaves out is
// MOTOR_CHECK's, and `figures` names those entries for the findings that rest on them
function slideDrive(spec, what, j, num) {
  // (each figure as an expression, held to its range by its field: a diameter of 0 is refused, not worked into a
  // torque of -1e18 N, issue #524)
  const figure = (on, field, fallback) => (on[field] == null ? fallback : num(on[field], `${what}: ${field}`));
  if (spec.leadscrew) {
    const L = spec.leadscrew,
      lead = positive(figure(L, 'lead'), what, 'leadscrew.lead', "the lead screw's lead, the travel of a turn", 'mm'),
      d = positive(
        figure(L, 'diameter', MOTOR_CHECK.screw_diameter.value),
        what,
        'leadscrew.diameter',
        "the lead screw's diameter",
        'mm',
      ),
      d2 = figure(L, 'pitch_diameter', d - 0.5 * MOTOR_CHECK.screw_pitch.value),
      mu = figure(L, 'friction', MOTOR_CHECK.screw_friction.value),
      flank = figure(L, 'flank', MOTOR_CHECK.screw_flank.value);
    if (!(d2 > 0))
      throw new Error(
        `${what}: "leadscrew.pitch_diameter" is the lead screw's pitch diameter, above 0 mm (got ${d2}${L.pitch_diameter == null ? `: its ${d} mm diameter less half a ${MOTOR_CHECK.screw_pitch.value} mm pitch` : ''})`,
      );
    within(mu, [0, Infinity], what, 'leadscrew.friction', "the friction of the lead screw's nut on its thread");
    if (!(flank >= 0 && flank < 90))
      throw new Error(`${what}: "leadscrew.flank" is the lead screw's flank angle, 0° to under 90° (got ${flank})`);
    const e = leadScrewEfficiency({ lead, pitch_diameter: d2, friction: mu, flank }),
      figures = [
        ...(L.diameter == null && L.pitch_diameter == null ? [mc('screw_diameter')] : []),
        ...(L.pitch_diameter == null ? [mc('screw_pitch')] : []),
        ...(L.friction == null ? [mc('screw_friction')] : []),
        ...(L.flank == null ? [mc('screw_flank')] : []),
      ];
    return {
      kind: 'screw',
      mmPerTurn: lead,
      efficiency: e.efficiency,
      locks: e.locks
        ? `the lead screw (its ${n3((e.lead * 180) / Math.PI, 1)}° lead is under the ${n3((e.friction * 180) / Math.PI, 1)}° friction angle)`
        : null,
      detail: `a ${lead} mm lead`,
      figures,
    };
  }
  const B = spec.belt;
  if (B.teeth == null) throw new Error(`${what}: a belt needs its pulley's "teeth"`);
  const pitch = positive(figure(B, 'pitch', 2), what, 'belt.pitch', "the belt's pitch, from tooth to tooth", 'mm'),
    teeth = positive(figure(B, 'teeth'), what, 'belt.teeth', "the number of teeth on the belt's pulley");
  const stretch = (field, fallback, meaning, unit) =>
    positive(figure(B, field, fallback), what, `belt.${field}`, meaning, unit);
  return {
    kind: 'belt',
    mmPerTurn: teeth * pitch,
    efficiency: MOTOR_CHECK.belt.value,
    locks: null,
    detail: `a ${teeth} T pulley`,
    figures: [mc('belt')],
    stretch:
      B.stiffness != null
        ? {
            k: stretch('stiffness', null, "the belt's stiffness"),
            width: stretch('width', 6, "the belt's width", 'mm'),
            length: stretch('length', 300, "the belt's length", 'mm'),
            // (0 or more: a guide's belt gives 0, its load found from the carriage's (belts.mjs))
            load: within(figure(B, 'load', 5), [0, Infinity], what, 'belt.load', 'the load the stretch is worked at', {
              unit: 'N',
            }),
          }
        : null,
  };
}

// The fits a motor brings with it, in the assembly's own shape
export const shaftFits = (drives, joints, ids) =>
  drives
    .filter((d) => d.joint && d.model.shaft.length)
    .map((d) => ({
      a: `${d.id}.shaft`,
      b: ids[joints.find((j) => j.id === d.joint).child],
      overlap: 'allowed',
      silent: true,
    }));

// "loads": [{ "joint": "elbow", "torque": 0.5 }, { "joint": "slide", "force": 12 }, { "mass": 0.2, "at": "forearm.tip" }]
export function loadsOf(a, anchor, num, joints, file) {
  return (a.loads || []).map((l, i) => {
    const what = `load ${i + 1}`,
      where = `${file ? `${file}: ` : ''}${what}`;
    if (l.mass != null) {
      if (l.at == null) throw new Error(`${what}: a mass needs "at", an anchor on what carries it`);
      const m = positive(num(l.mass, `${where}: mass`), where, 'mass', 'the mass it carries', 'kg');
      return { mass: m, ...anchor(l.at, what), note: l.note };
    }
    const j = joints.find((x) => x.id === l.joint);
    if (!j)
      throw new Error(
        `${what}: give a "mass" and "at", or a "joint" with its "torque" or "force" (joints: ${joints.map((x) => x.id).join(', ')})`,
      );
    const { effort: field, effortUnit } = jointDrive(j);
    if (l[field] == null) throw new Error(`${what}: ${j.id} is a ${j.type}, so give its ${field} (${effortUnit})`);
    const value = num(l[field], `${where}: ${field}`);
    // (either way along the joint, so any sign: but a number, not an expression that came to NaN or Infinity)
    if (!Number.isFinite(value))
      throw new Error(`${where}: "${field}" is a number, ${field === 'force' ? 'in N' : 'in N m'} (got ${value})`);
    return { joint: j.id, value, note: l.note };
  });
}

// ---------- the train from a motor to a joint ----------
// Walks up the follow links from a joint to the one that leads it: the turns of that lead per turn of this joint
// (or per mm, where the joint slides), the share of power that gets through, what's in the way.
export function trainFrom(motion, id) {
  const stages = [],
    meshes = motion.meshes || [];
  let j = motion.joints.find((x) => x.id === id),
    ratio = 1,
    efficiency = 1,
    slide = jointSlides(j) ? 1 : null,
    locks = null;
  if (j.slide)
    return {
      root: j.id,
      ratio: 1,
      efficiency: j.slide.efficiency,
      stages: [{ joint: j.id, kind: j.slide.kind, ratio: 1, efficiency: j.slide.efficiency }],
      slide: j.slide.mmPerTurn / 360,
      locks: j.slide.locks,
      figures: j.slide.figures ?? [],
    };
  while (j.follow) {
    const [lead, r] = j.follow,
      m = meshes.find((x) => x.joint === j.id) || meshes.find((x) => x.planetary && (x.members || []).includes(j.id));
    const kind = m?.kind === 'external' ? 'spur' : m?.kind || 'spur';
    const eff = m?.efficiency ?? stageEfficiency(kind, kind === 'worm' ? { worm: m.worm } : {});
    efficiency *= eff;
    stages.push({ joint: j.id, kind, ratio: r, efficiency: eff });
    if (kind === 'worm' && m.worm.locks)
      locks = `the worm (its ${n3(m.worm.leadAngle, 1)}° lead is under the friction angle)`;
    if (slide != null && stages.length === 1)
      slide = Math.abs(r); // mm of slide for each degree of the gear
    else ratio *= 1 / Math.abs(r);
    j = motion.joints.find((x) => x.id === lead);
  }
  return { root: j.id, ratio, efficiency, stages, slide, locks };
}

// The world position of a point on an item (a joint's axis, the masses it carries and their sum: lib/carried.mjs)
const rowsAt = (W, p) =>
  [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
export { axisOf };

// The worst load on a joint (N m, or N on a slide): at each named pose, and with the motor run through its range. The
// masses are everything the machine carries (pointMasses: its parts, the declared masses, the task's payload); the loads
// are the torques and forces declared on joints
function worstLoad(motion, masses, loads, j, drive, { placeItems, jointValues, mul }) {
  let worst = 0,
    where = null;
  const look = (values, label) => {
    const t = driveLoadAt(motion, masses, loads, placeItems(motion, values), j, mul);
    if (Math.abs(t) > Math.abs(worst)) {
      worst = t;
      where = label;
    }
  };
  const poses = Object.keys(motion.poses || {});
  for (const p of poses.length ? poses : [null]) look(jointValues(motion, p ?? undefined), p);
  const root = drive && motion.joints.find((x) => x.id === drive.joint);
  if (root) {
    const base = jointValues(motion, motion.pose ?? undefined),
      [lo, hi] = root.dofs[0];
    for (let k = 0; k <= 24; k++) {
      const a = lo + ((hi - lo) * k) / 24,
        set = Object.fromEntries(
          Object.entries(base).filter(([id]) => !motion.joints.find((x) => x.id === id)?.follow),
        );
      look(jointValues(motion, { ...set, [root.id]: [a] }), `${root.id} at ${n3(a, 1)}°`);
    }
  }
  return { torque: Math.abs(worst), where };
}

// What a stepper gives at the current it's set to: torque goes with the current, up to its rating
export const atCurrent = (m, spec, torque) =>
  m.type === 'stepper' && spec.current != null && m.figures.rated_current?.value
    ? torque * Math.min(1, spec.current / m.figures.rated_current.value)
    : torque;

/**
 * The torque a motor puts on its own screws, as a reaction about its shaft: what it gives at its working speed (the
 * assembly's, else workingSpeed), at the current it's set to. motor.torque, motor.mount and fasten.load all read this one.
 * @param {{ model: object, spec: object }} d a drive (an assembly's motor item) @returns {number} N m
 */
export const mountTorque = (d) =>
  atCurrent(
    d.model,
    d.spec,
    performance(d.model, { speed: workingSpeed(d.model, d.spec, d.supply), supply: d.supply }).motor.torque,
  );

// A motor's speed if the assembly doesn't say: its corner speed, its rated speed, or half its free speed (a stepper's
// at its driver's supply, volts: the assembly's, else the package's default). A geared stepper works at the step rate
// its pull-in torque is measured at, where that torque is its own (past it @rulecad/motors lets the torque fall)
export function workingSpeed(model, spec, supply) {
  if (spec.speed != null) return spec.speed;
  const p = performance(model, { supply });
  const tested = model.figures.pull_in_rate?.value,
    starts = model.figures.step_rate?.value;
  return model.type === 'dc'
    ? p.limit / 2
    : model.figures.pull_in_torque
      ? tested && starts && tested < starts
        ? (p.limit * tested) / starts
        : p.limit
      : model.type === 'servo'
        ? p.limit
        : model.type === 'brushless'
          ? p.limit / 4
          : p.limit / 5;
}

// A screw guide's lead screw (lib/guides.mjs), against what its motor can do to it: Euler's buckling load on its root
// diameter against the thrust the motor pushes with at its holding torque (a stall, or a crash into an end), and its
// first critical speed against the fastest the motor turns it (the assembly's speed, else the motor's top speed). Its
// ends from the guide's supports: a bearing in each holder is pinned at both ends; with none, the coupler holds it at
// one end and nothing at the other. Its length is the screw's whole length, coupler to end: more than between its
// supports, so the checks err on the cautious side. A lead screw an assembly draws itself (no screw guide) has no
// length or root known, and is not checked here.
function screwChecks(s, d, j, f, at) {
  const g = (s.guides ?? []).find((x) => x.kind === 'screw' && x.motor === d.id),
    L = g?.layout;
  if (!g || !L?.screw?.root) return;
  const m = d.model,
    fig = (k) => m.figures[k]?.value,
    kt = m.type === 'brushless' ? 60 / (2 * Math.PI * fig('kv')) : 0,
    hold = atCurrent(m, d.spec, fig('holding_torque') ?? fig('stall_torque') ?? (kt ? kt * fig('rated_current') : 0)),
    thrust = (2 * Math.PI * hold * 1000 * j.slide.efficiency) / j.slide.mmPerTurn, // N: T 2π η / lead
    fastest = d.spec.speed ?? performance(m, { supply: d.supply }).limit,
    screw = { name: L.screw.set, part: 'leadscrew', rules: { root_diameter: { value: L.screw.root } } },
    o = { length: g.length, fixity: L.support ? 'pinned-pinned' : 'fixed-free' },
    refs = { item: d.id, joint: d.joint, guide: g.id, screw: g.items.screw };
  const ends = L.support ? `in a ${L.support.set} in each holder` : 'held by its coupler at the motor alone';
  if (thrust > 0) {
    const b = screwBuckling(screw, { ...o, thrust }),
      [x] = b.findings;
    f(
      x.level,
      `${g.id}: ${x.text}. The thrust is ${d.id}'s ${n3(hold)} N m holding torque through the ${n3(j.slide.mmPerTurn)} mm lead at ${n3(j.slide.efficiency * 100, 0)}% (a stall, or a crash into an end); the screw ${ends}, its whole length taken (an estimate)`,
      x.level === 'pass' ? null : `${g.id}: screw buckles ${n3(b.margin, 2)}×`,
      { code: 'screw.buckling', at, refs, values: { ...x.values, torque: hold, lead: j.slide.mmPerTurn } },
    );
  }
  if (fastest > 0) {
    const w = screwWhip(screw, { ...o, rpm: fastest }),
      [x] = w.findings;
    f(
      x.level,
      `${g.id}: ${x.text}. ${d.spec.speed != null ? `The speed is the ${n3(fastest, 1)} rpm the assembly gives ${d.id}` : `The speed is the most ${m.name} turns${d.supply ? ` on ${n3(d.supply, 1)} V` : ''}${x.level === 'pass' ? '' : ': give the motor a "speed" if it never runs that fast'}`}; the screw ${ends}, its whole length taken (an estimate)`,
      x.level === 'pass' ? null : `${g.id}: screw whips`,
      { code: 'screw.whip', at, refs, values: { ...x.values, speedGiven: d.spec.speed != null } },
    );
  }
}

/**
 * Everything an assembly's motors lift, as points on its items: the parts as drawn and the bought parts (their centres
 * read against the frames the parts were built at), the declared masses and the task's payload. motorChecks and
 * motor.accel (lib/loads.mjs) both read this, so they count the same weight.
 * @param {object} s a built assembly @param {number[][]} worlds each item's world matrix as the parts were built
 * @param {import('./materials.mjs').PartMaterial | string} [project] the project's material, or its name (read from the
 *   project unless given): each part is weighed in its own where it names one (lib/materials.mjs)
 */
export function carriedMasses(s, worlds, project) {
  return pointMasses(s, partMasses(s, worlds, partMaterials(s, project)));
}

/**
 * The motor checks' findings: f(level, text, card, extra), as the assembly's check makes them. A belt's push is a load
 * on its drive's joint: lib/belts.mjs beltLoads works it out and the caller hands it in (nothing reads it off the
 * assembly, so the findings are the same whichever check runs first).
 * @param {object} s a built assembly @param {Function} f the findings' sink
 * @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 * @param {import('./materials.mjs').PartMaterial | string} [project] the project's material, or its name (read from the
 *   project unless given)
 * @param {{ loads: object[] }} [belts] beltLoads(s): needed when the assembly has a belt guide
 */
export function motorChecks(s, f, helpers, project, belts) {
  if (!belts && s.guides?.some((r) => r.kind === 'belt'))
    throw new Error("motorChecks: a belt guide's push is a load on its motor: give beltLoads(s) from lib/belts.mjs");
  const motion = s.motion,
    drives = motion?.drives || [],
    loads = [...(motion?.loads || []), ...(belts?.loads ?? [])],
    { placeItems, jointValues, mul } = helpers;
  if (!drives.length) {
    if (loads.length && !s.a.fasten?.length)
      f(
        'warn',
        `there are loads, but no motor: nothing has been checked against them (add a "motor" item that "drives" a joint)`,
        null,
        { code: 'motor.loads' },
      );
    return;
  }
  const worlds = placeItems(motion, s.jointValues ?? jointValues(motion, motion.pose ?? undefined));
  // everything the motors lift: the parts as drawn (their frames as built), the bought parts, the declared masses and the
  // task's payload, under gravity (down, -Z, when the assembly gives none). motor.accel reads the same (lib/loads.mjs)
  const masses = carriedMasses(s, worlds, project),
    materials = partMaterials(s, project);
  for (const d of drives) {
    const m = d.model,
      grams = n3(m.mass * 1000, 1),
      K = d.spec.margin != null ? d.spec.margin : MOTOR_CHECK.margin.value,
      W = worlds[d.item];
    f(
      'info',
      `${d.id}: ${m.name}, ${grams} g${d.joint ? `, drives ${d.joint}` : ''}${m.stepAngle ? `, ${n3(m.stepAngle, 4)}° a step` : ''}${m.range ? `, ${m.range}° of travel` : ''}`,
      null,
      {
        code: 'motor.model',
        refs: { item: d.id, joint: d.joint },
        values: { model: m.name, grams: m.mass * 1000, stepAngle: m.stepAngle },
      },
    );
    if (!d.joint) continue;
    // Its shaft on the joint's axis
    const j = motion.joints.find((x) => x.id === d.joint),
      { O, Z } = axisOf(motion, worlds, j, mul),
      S = rowsAt(W, m.anchors.shaft.origin),
      A = [W[2], W[6], W[10]];
    const off = cross(sub(S, O), Z),
      apart = Math.hypot(...off),
      tilt = Math.abs(1 - Math.abs(dot(A, Z)));
    // (a belt's pulley turns square to the slide, the belt's line tangent to it: belt.line holds that line; a check drawn
    // with the motor on the slide's axis, as before, still passes)
    if (j.slide?.kind === 'belt' && Math.abs(dot(A, Z)) < 1e-6) {
      f('pass', `${d.id}'s shaft turns square to ${d.joint}'s travel, as a belt's pulley does`, null, {
        code: 'motor.axis',
        at: S,
      });
    } else if (apart > MOTOR_CHECK.axis.value || tilt > 1e-6) {
      f(
        'fail',
        `${d.id}'s shaft isn't on ${d.joint}'s axis: ${n3(apart, 2)} mm off${tilt > 1e-6 ? ', and not parallel to it' : ''}`,
        `${d.id}: shaft off axis`,
        { code: 'motor.axis', at: S, refs: { item: d.id, joint: d.joint, figures: [mc('axis')] } },
      );
      continue;
    } else
      f('pass', `${d.id}'s shaft is on ${d.joint}'s axis`, null, {
        code: 'motor.axis',
        at: S,
        refs: { figures: [mc('axis')] },
      });
    if (j.slide?.kind === 'screw') screwChecks(s, d, j, f, S);
    // Everything it drives that carries a load
    const driven = motion.joints
      .filter((x) => trainFrom(motion, x.id).root === d.joint)
      .map((x) => ({ j: x, t: trainFrom(motion, x.id), load: worstLoad(motion, masses, loads, x, d, helpers) }))
      .filter((x) => x.load.torque > 1e-9);
    const motorSpeed = workingSpeed(m, d.spec, d.supply),
      loaded = driven.length ? driven : [];
    if (!loaded.length) {
      const here = performance(m, { speed: motorSpeed, supply: d.supply });
      f(
        'info',
        `${d.id} gives ${n3(here.motor.torque)} N m at ${n3(motorSpeed, 1)} rpm; nothing it drives is pushed along its motion (${countedFor(s, masses, loads, j).text}), so nothing to check that against (add "loads" for what it works against)`,
        null,
        { code: 'motor.torque', values: { counted: countedFor(s, masses, loads, j).values } },
      );
      continue;
    }
    // Reflected to the motor's own shaft: what each load needs of it, and what it would take to hold against it
    let need = 0,
      back = 0,
      backOn = 0;
    const lines = [],
      at = (x) => axisOf(motion, worlds, x, mul).O;
    let locked = null;
    for (const { j: x, t, load } of loaded) {
      // the lead's torque for a load here: a slide's force through the pinion, a revolute's torque down the ratio; what
      // holds it still reads only the loads there at rest (a belt's push at the carriage's acceleration is not, lib/belts.mjs)
      const lead = (q) => (t.slide != null ? (q * t.slide * 180) / Math.PI / 1000 : q),
        atLead = lead(load.torque);
      const still = loads.some((l) => l.belt && l.joint === x.id)
        ? lead(
            worstLoad(
              motion,
              masses,
              loads.filter((l) => !l.belt),
              x,
              d,
              helpers,
            ).torque,
          )
        : atLead;
      const unit = t.slide != null ? 'N' : 'N m',
        reduction = t.ratio;
      const η = t.efficiency,
        needed = atLead / (reduction * η);
      need += needed;
      const ηback = Math.max(0, 2 - 1 / η);
      if (t.locks) locked = t.locks;
      else if (η <= 0.5)
        locked = `the gears (${n3(η * 100, 0)}% forwards, under the 50% where they can't be driven backwards)`;
      back += (still / reduction) * ηback;
      backOn += still / reduction;
      lines.push({ x, t, load, unit, reduction, atLead, η, needed });
    }
    // the MOTOR_CHECK figures a slide's drive rests on (a screw's friction and flank, a belt's efficiency)
    const through = [...new Set(lines.flatMap((l) => l.t.figures ?? []))],
      offRefs = through.length ? { refs: { figures: through } } : {};
    const speedOut = motorSpeed / loaded[0].t.ratio,
      rated = performance(m, { speed: motorSpeed, supply: d.supply }),
      avail = mountTorque(d),
      margin = need ? avail / need : Infinity;
    // what reaches the loaded joint, in its own unit: N m about a revolute, N along a slide (the torque at the slide's
    // lead over its mm per radian)
    // the finding names the joint that asks most of the motor (now that the parts' own weight is counted, a gear on the
    // motor's shaft carries a little load of its own, and would otherwise be named with 0 N m needed)
    const main = lines.reduce((a, b) => (b.needed > a.needed ? b : a)),
      atJoint = avail * main.reduction * main.η,
      available = main.unit === 'N m' ? atJoint : (atJoint * Math.PI * 1000) / (main.t.slide * 180),
      what = main.unit === 'N m' ? `${n3(main.load.torque)} N m` : `${n3(main.load.torque, 2)} N`,
      gives = main.unit === 'N m' ? `${n3(available)} N m` : `${n3(available, 1)} N`,
      counted = countedFor(s, masses, loads, main.x);
    const trust = rated.rests.filter((k) => k !== 'spec' && k !== 'measured'),
      caveat = trust.length ? ` (rests on ${trust.join(' and ')} figures: measure it)` : '';
    const level = margin < 1 ? 'fail' : margin < K ? 'warn' : 'pass',
      fix =
        margin < 1 && main.t.slide == null
          ? ` A ratio of ${n3((main.reduction * K) / margin, 1)}:1 would give it ${K} times`
          : '';
    f(
      level,
      `${d.id} into ${main.x.id}${lines.length > 1 ? ` and ${lines.length - 1} more` : ''}: ${gives} there against ${what} needed${main.load.where ? ` (worst: ${main.load.where})` : ''}, ${n3(margin, 2)} times over${d.supply ? `, at ${n3(motorSpeed, 1)} rpm on its supply's ${n3(d.supply, 1)} V` : ''}${caveat}; ${counted.text}.${fix}`,
      level === 'pass' ? null : `${d.id}: ${n3(margin, 2)}× torque`,
      {
        code: 'motor.torque',
        at: at(main.x),
        refs: {
          item: d.id,
          joint: main.x.id,
          figures: [...(d.spec.margin == null ? [mc('margin')] : []), ...through],
        },
        values: {
          available,
          needed: main.load.torque,
          unit: main.unit,
          shaft: avail,
          margin,
          counted: counted.values,
          ...(d.supply ? { supply: d.supply, rpm: motorSpeed } : {}),
        },
      },
    );
    if (
      d.spec.speed != null &&
      performance(m, { speed: motorSpeed, supply: d.supply }).findings.some((x) => x.code === 'motor.speed')
    )
      f('fail', `${d.id} is asked for ${motorSpeed} rpm, past what a ${m.name} does`, `${d.id}: too fast`, {
        code: 'motor.speed',
        refs: { item: d.id },
      });
    else {
      const slideRate = jointSlides(main.x) ? (speedOut * 360 * main.t.slide) / 60 : null,
        span = slideRate ? main.x.dofs[0][1] - main.x.dofs[0][0] : 0,
        time = slideRate ? span / slideRate : 60 / speedOut; // along a slide's travel, or a turn
      f(
        'info',
        `${main.x.id} moves at ${slideRate ? `${n3(slideRate, 2)} mm/s` : `${n3(speedOut, 2)} rpm`} with ${d.id} at ${n3(motorSpeed, 1)} rpm: ${slideRate ? 'its whole range' : 'a turn'} in ${n3(time, 1)} s`,
        null,
        { code: 'motor.speed', at: at(main.x), values: { rpm: speedOut, time } },
      );
    }
    mountCheck(s, d, f, W, avail, materials, { worlds, mul });
    // Does it hold?
    const fig = (k) => m.figures[k]?.value,
      kt = m.type === 'brushless' ? 60 / (2 * Math.PI * fig('kv')) : 0;
    const on = atCurrent(
        m,
        d.spec,
        fig('holding_torque') ?? fig('stall_torque') ?? (kt ? kt * fig('rated_current') : 0),
      ),
      off_ = fig('detent_torque') ?? fig('friction_torque') ?? null,
      brake =
        lines.map((l) => motion.joints.find((x) => x.id === l.x.id)?.brake).find(Boolean) ??
        motion.joints.find((x) => x.id === d.joint)?.brake;
    const backS = n3(back),
      pmargin = backOn ? on / backOn : Infinity;
    if (locked || brake)
      f(
        'pass',
        `${main.x.id} holds with the power off: ${brake ? `its brake (${brake})` : locked} is what holds it`,
        null,
        { code: 'motor.holds', at: at(main.x), ...offRefs },
      );
    else if (off_ != null && back <= off_)
      f(
        'pass',
        `${main.x.id} holds with the power off: ${backS} N m back at the motor against ${n3(off_)} N m of ${fig('detent_torque') != null ? 'detent' : 'gearbox friction'} (${counted.text})`,
        null,
        {
          code: 'motor.holds',
          at: at(main.x),
          ...offRefs,
          values: { back, holds: off_, counted: counted.values },
        },
      );
    else if (off_ != null)
      f(
        'warn',
        `${main.x.id} drops with the power off: ${backS} N m back at the motor against ${n3(off_)} N m of ${fig('detent_torque') != null ? 'detent' : 'gearbox friction'} (${counted.text}). A worm, a ratchet, or more ratio`,
        `${main.x.id}: drops unpowered`,
        {
          code: 'motor.holds',
          at: at(main.x),
          ...offRefs,
          values: { back, holds: off_, counted: counted.values },
        },
      );
    else
      f(
        'warn',
        `${main.x.id}: there's no figure for what holds it with the power off (${m.name} gives none): assume it can be turned back, and measure it`,
        `${main.x.id}: unpowered unknown`,
        { code: 'motor.holds', at: at(main.x) },
      );
    if (pmargin < 1)
      f(
        'fail',
        `${main.x.id} slips with the power on: ${n3(backOn)} N m back at the motor against ${n3(on)} N m of ${fig('holding_torque') != null ? 'holding' : 'stall'} torque (${counted.text})`,
        `${main.x.id}: slips`,
        { code: 'motor.holds', at: at(main.x), values: { back: backOn, holds: on, counted: counted.values } },
      );
    else
      f('pass', `${main.x.id} holds with the power on, ${n3(pmargin, 1)} times over (${counted.text})`, null, {
        code: 'motor.holds',
        at: at(main.x),
        values: { margin: pmargin, counted: counted.values },
      });
    // The case, against what it's bolted to (the part's own material; the project's where no fit names the part)
    const mat = judgedIn(mountPlate(s, d, W)?.parts ?? [{}], materials).figures,
      rise = fig('temperature_rise');
    // (a metal does not soften at a motor's heat; a plastic whose set does not say where it does is not passed over)
    if (rise != null && mat && classOfModulus(mat.modulus) === 'plastic') {
      // (the rise is the maker's at rated current; the heat goes as the current squared, so a driver set lower runs cooler)
      const I = fig('rated_current'),
        set = d.spec.current != null && I ? Math.min(1, (d.spec.current / I) ** 2) : 1;
      const duty = d.spec.duty != null ? d.spec.duty : 1,
        room = MOTOR_CHECK.room.value,
        caseT = room + rise * duty * set,
        ok = caseT <= mat.softening,
        name = mat.name.toUpperCase();
      if (mat.softening == null) {
        f(
          'info',
          `${d.id}'s case can reach ${n3(caseT, 1)} °C, and ${name} gives no softening point to check that against: give its set a softening rule`,
          null,
          {
            code: 'motor.heat',
            at: S,
            refs: { item: d.id, material: mat.name },
            values: { case: caseT, rise, room, scale: set * duty },
          },
        );
        continue;
      }
      const how =
        [set < 1 ? `at ${n3(d.spec.current, 2)} A` : null, duty < 1 ? `at ${n3(duty * 100, 0)}% duty` : null]
          .filter(Boolean)
          .join(' and ') || 'at rated current';
      const est = `an estimate: ${m.name}'s ${n3(rise, 1)} °C rise at rated current${set < 1 ? ', scaled by the current squared (its copper loss)' : ''}${duty < 1 ? ', by the duty' : ''}, over a ${room} °C room`;
      if (ok)
        f(
          'pass',
          `${d.id}'s case reaches at most ${n3(caseT, 1)} °C ${how}, under ${name}'s ${mat.softening} °C (${est})`,
          null,
          {
            code: 'motor.heat',
            at: S,
            refs: { item: d.id, figures: [mc('room')] },
            values: { case: caseT, softening: mat.softening, rise, room, scale: set * duty },
          },
        );
      else {
        const k = Math.sqrt((mat.softening - room) / (rise * duty));
        f(
          'warn',
          `${d.id}'s case can reach ${n3(caseT, 1)} °C ${how} (${est}), past where ${name} softens (${mat.softening} °C). Set the driver to ${I ? `${n3(I * k, 2)} A` : `${n3(k * 100, 0)}% of its current`} (${n3(k * 100, 0)}% of the torque), or print the mount in a material that takes it`,
          `${d.id}: mount will soften`,
          {
            code: 'motor.heat',
            at: S,
            refs: { item: d.id, figures: [mc('room')] },
            values: { case: caseT, softening: mat.softening, rise, room, scale: set * duty },
          },
        );
      }
    }
  }
}

// The part a motor is fastened to, under the motor's full torque as a reaction at its screws: how thick it is at the
// holes (read from the part as drawn), the screws' bearing on the plastic, and how far the whole part bends (mountBends).
// The part a motor is fastened to, read at its screw holes in the motor's frame: the thinnest wall at a hole (t) and the
// plate round them (plate), or null where no fit that fastens names the motor
function mountPlate(s, d, W) {
  const m = d.model,
    fit = s.fits.find((x) => x.fastens && [top(x.a), top(x.b)].includes(d.id));
  if (!fit || !m.mount.holes.length) return null;
  const other = top(fit.a) === d.id ? top(fit.b) : top(fit.a),
    parts = s.parts.filter((p) => !p.hardware && (p.item === other || p.leaf === other));
  if (!parts.length) return null;
  const inv = (p) => {
    const q = [p[0] - W[3], p[1] - W[7], p[2] - W[11]];
    return [
      W[0] * q[0] + W[4] * q[1] + W[8] * q[2],
      W[1] * q[0] + W[5] * q[1] + W[9] * q[2],
      W[2] * q[0] + W[6] * q[1] + W[10] * q[2],
    ];
  };
  const pts = parts.flatMap((p) => p.triangles.flat().map(inv)),
    side = m.mount.side,
    nominal = mountModel(m, { plate: 10 }),
    hd = nominal.holes[0].diameter;
  let t = Infinity,
    plate = 0; // the shortest wall a hole has, and the plate round it (more, if the screw's head is sunk)
  for (const [hx, hy] of m.mount.holes)
    for (const p of pts) {
      const r = Math.hypot(p[0] - hx, p[1] - hy),
        z = p[2] * side;
      if (r < hd / 2 + 2 && z > 0.5) {
        t = Math.min(t, z);
        plate = Math.max(plate, z);
      }
    }
  return { fit, other, parts, inv, t, plate, hd };
}

// The screws a motor is held by on a plate this thick: mountModel's (from @rulecad/fixings), at a length sold, the
// longest that does not take them past mountModel's length into the motor's own thread, or through plain holes the
// shortest that reaches; or the length the motor item names ("screw": "M3x8 cap"). Where the wall at the holes (t) is
// thinner than the plate round them, the heads are sunk in counterbores (mount()'s, as deep as the head is high), and
// the screws are chosen for the plate under them
function screwsFor(d, plate, t = plate) {
  const here = mountModel(d.model, {
      plate,
      ...(t < plate - 0.5 ? { counterbore: true } : {}),
      ...(d.spec.screw ? { screw: d.spec.screw } : {}),
    }),
    fx = here.screw.model,
    L = here.screwLength,
    sold = fx.figures.lengths?.value;
  const length =
    fx.length ??
    (!Array.isArray(sold) || !sold.length
      ? L
      : d.model.mount.thread
        ? ([...sold].reverse().find((l) => l <= L) ?? sold[0])
        : (sold.find((l) => l >= L) ?? sold.at(-1)));
  return { here, fx, length, wanted: L, name: `${fx.thread}x${length} ${fx.head.form}` };
}

/**
 * The screws that hold each motor to the part it is fastened to by a fit with "fastens" (a motor named in a "fasten"
 * has its screws counted there): as many as its mounting holes, @rulecad/fixings' screw on the thread mountModel takes,
 * at the length mountModel works out for the plate as drawn taken to a length sold (the longest that does not pass it
 * into the motor's own thread; through plain holes, the shortest that reaches), or the length the motor item names.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function }} helpers
 * @returns {{ item: string, other: string, fit: object, thread: string, head: string, name: string, key: number | null, tool: string | null, length: number, wanted: number, count: number }[]}
 *   tool: what turns them, as the order says it: a hex key in a socket head, a socket or spanner on a hexagon head
 */
export function motorScrews(s, { placeItems, jointValues }) {
  const drives = s.motion?.drives || [];
  if (!drives.length) return [];
  const named = new Set((s.a.fasten || []).flatMap((x) => [...(x.through || []), x.into].map(top)));
  const worlds = placeItems(s.motion, s.jointValues ?? jointValues(s.motion, s.motion.pose ?? undefined)),
    out = [];
  for (const d of drives) {
    if (named.has(d.id)) continue;
    const p = mountPlate(s, d, worlds[d.item]);
    if (!p || p.t === Infinity) continue;
    const { fx, length, wanted, name } = screwsFor(d, +p.plate.toFixed(2), +p.t.toFixed(2));
    if (!(wanted > 0)) continue;
    const tool =
      fx.head.form === 'hex' && fx.head.flats
        ? `${+fx.head.flats.toFixed(3)} mm socket or spanner`
        : fx.head.key != null
          ? `${+fx.head.key.toFixed(3)} mm hex key`
          : null;
    out.push({
      item: d.id,
      other: p.other,
      fit: p.fit,
      thread: fx.thread,
      head: fx.head.form,
      name,
      key: fx.head.key ?? null,
      tool,
      length,
      wanted,
      count: d.model.mount.holes.length,
    });
  }
  return out;
}

function mountCheck(s, d, f, W, avail, materials, frame) {
  const m = d.model,
    at = mountPlate(s, d, W);
  if (!at) return;
  const { other, parts, inv, t, plate, hd } = at;
  if (t === Infinity)
    return f('warn', `${d.id}: couldn't find the plate at its screw holes in ${other}`, `${d.id}: mount not found`, {
      code: 'motor.mount',
    });
  // the screws as bought (screwsFor), so the engagement mountModel checks is the bought screw's
  const sunk = t < plate - 0.5,
    here = mountModel(m, {
      plate: +plate.toFixed(2),
      ...(sunk ? { counterbore: true } : {}),
      screw: screwsFor(d, +plate.toFixed(2), +t.toFixed(2)).name,
    }),
    { figures: mat, unknown } = judgedIn(parts, materials),
    // (avail is in N m; @rulecad/fixings takes a moment in N·mm, issue #493)
    each = Math.max(...screwGroup(m.mount.holes, { moment: [0, 0, avail * 1000] }).screws.map((x) => x.shear)),
    bearing = each / (hd * t);
  // mount.printable is left out: it is about the solid mount() cuts for a pose, and neither is known here (the part
  // may be drawn for the other pose, or by hand), so it would say what is not true of this part. How the part prints
  // is read from its own mesh, by the print checks
  for (const x of here.findings.filter((y) => y.code !== 'mount.printable'))
    f(x.level, `${d.id} on ${other}: ${x.text}`, x.level === 'pass' ? null : `${d.id}: ${x.code.split('.')[1]}`, {
      code: 'motor.mount',
      ...(x.values ? { values: x.values } : {}),
      ...(x.refs ? { refs: { item: d.id, ...x.refs } } : {}),
    });
  if (!mat)
    return f('info', `${d.id} on ${other}: the plate is not judged under the motor's torque: ${unknown}`, null, {
      code: 'motor.mount',
      refs: { item: d.id, part: other },
      values: { plate, bearing },
    });
  const margin = mat.strength / bearing,
    pulls = margin < MOTOR_CHECK.mount.value;
  f(
    pulls ? 'fail' : 'pass',
    `${d.id} on ${other}: ${n3(plate, 2)} mm of plate at the screws, each taking ${n3(each, 1)} N against the torque (bearing ${n3(bearing, 1)} MPa, ${n3(margin, 0)} times under ${mat.name.toUpperCase()}'s ${mat.strength} MPa)`,
    pulls ? `${d.id}: screws pull through` : null,
    { code: 'motor.mount', refs: { item: d.id, figures: [mc('mount')] }, values: { plate, bearing, margin } },
  );
  mountBends(s, d, f, W, avail, mat, { other, parts, inv, plate, hd, ...frame });
}

// ---------- the mount, bent ----------
// The part as a whole under the motor: its weight (gravity as the assembly has it, in the pose it's checked in) at its
// centre and its full torque about the shaft, both carried into the part where the screws clamp it, by FE on the part as
// drawn (cubes, two across the plate at the screws). The part is held where it meets the printed parts it's fastened to,
// or at the joint it turns on; failing both, where it stands (its lowest face). Reported: how far the shaft's tip moves,
// against the printer's fit clearance (what the parts it drives are drawn with), and the peak stress against the
// material's strength. Kept in .cache, like the other FE checks.
function box3(pts) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let k = 0; k < 3; k++) {
      if (p[k] < lo[k]) lo[k] = p[k];
      if (p[k] > hi[k]) hi[k] = p[k];
    }
  return { lo, hi };
}
// A small dense solve (Gaussian elimination, partial pivoting); a pivot near nothing is held at a hair, not divided by
function solveSmall(A, b) {
  const n = b.length,
    M = A.map((r, i) => [...r, b[i]]),
    big = Math.max(1e-30, ...A.map((r, i) => Math.abs(r[i])));
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12 * big) M[c][c] = 1e-12 * big;
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const k = M[r][c] / M[c][c];
        for (let q = c; q <= n; q++) M[r][q] -= k * M[c][q];
      }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * The FE itself, in the motor's frame (the mounting face at z = 0, the shaft along z). tris: the part; holes: the screws'
 * [x, y]; hole: their diameter; held: boxes ({ lo, hi }) and balls ({ at, r }) where the part is held, or null for its
 * lowest face along `down`; weight: N at `centre`, along `down`; torque: N mm about z; tip: the shaft's tip.
 * @returns {{ deflection: number, stress: number, atHoles: boolean, cell: number, across: number, held: string, slow?: string } | { missing: string }}
 *   slow: the FE solver's warning, where it took the slow way
 */
export function mountFE({
  tris,
  holes,
  hole,
  plate,
  side,
  held,
  down,
  weight,
  centre,
  torque,
  tip,
  ref = null,
  E,
  nu,
  budget = 9000,
}) {
  const file = paths.cache(
    'mount',
    `${feKey('mount', [tris, holes, hole, plate, side, held, down, weight, centre, torque, tip, ref, E, nu, budget])}.json`,
  );
  const kept = !env.CAD_NO_CACHE && readCacheJson(file);
  if (kept) return kept;
  const { lo, hi } = box3(tris.flat()),
    span = sub(hi, lo);
  let cell = Math.max(0.4, plate / 2);
  const count = (h) => span.reduce((t, x) => t * Math.max(1, Math.ceil(x / h)), 1);
  while (count(cell) > budget) cell *= 1.1;
  const n = span.map((x) => Math.max(1, Math.ceil(x / cell))),
    gr = { nx: n[0], ny: n[1], nz: n[2], h: cell };
  const density = solidFill(tris, gr, lo),
    g = makeGrid(gr),
    at = positions(g),
    pos = (id) => add(lo, at[id]),
    onPart = new Uint8Array(g.nodes);
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) for (let k = 0; k < 8; k++) onPart[g.edof[e * 24 + 3 * k] / 3] = 1;
  // Clamped: the plate round each screw, under its head (about twice the hole across), through the plate's thickness
  const grip = hole / 2 + Math.max(hole / 2, 1.5 * cell),
    clamp = [],
    hold = [];
  const inHeld = (p) =>
    held.some((b) =>
      b.r != null
        ? norm(sub(p, b.at)) <= Math.max(b.r, 2.5 * cell)
        : p.every((x, k) => x >= b.lo[k] - cell && x <= b.hi[k] + cell),
    );
  let lowest = Infinity;
  if (!held)
    for (const t of tris)
      for (const p of t) lowest = Math.min(lowest, -(p[0] * down[0] + p[1] * down[1] + p[2] * down[2]));
  for (let id = 0; id < g.nodes; id++) {
    if (!onPart[id]) continue;
    const p = pos(id),
      z = p[2] * side; // (the screws' clamp first: a part held all over its face is still loaded at them)
    if (z >= -cell && z <= plate + cell && holes.some(([x, y]) => Math.hypot(p[0] - x, p[1] - y) <= grip))
      clamp.push(id);
    else if (held ? inHeld(p) : -(p[0] * down[0] + p[1] * down[1] + p[2] * down[2]) <= lowest + cell * 0.75)
      hold.push(id);
  }
  const heldBy = !held
    ? 'on its lowest face'
    : held.some((b) => b.r != null)
      ? 'at the joint that carries it'
      : 'where it is fastened';
  if (!hold.length) return { missing: `nothing of it is held ${heldBy}` };
  if (!clamp.length) return { missing: 'the screws are where it is held', cell };
  // The motor's weight and torque, shared over the clamped nodes as a rigid body would put them there
  const P = clamp.map(pos),
    c = P.reduce((t, p) => add(t, p), [0, 0, 0]).map((x) => x / P.length),
    R = P.map((p) => sub(p, c));
  const J = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const r of R) {
    const rr = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) J[a][b] += (a === b ? rr : 0) - r[a] * r[b];
  }
  const Fw = down.map((x) => x * weight),
    arm = sub(centre, c),
    Mw = cross(arm, Fw);
  const loads = [1, -1].map((sign) => {
    const M = [Mw[0], Mw[1], Mw[2] + sign * torque],
      w = solveSmall(J, M),
      out = new Float64Array(g.dofs);
    clamp.forEach((id, i) => {
      const t = cross(w, R[i]);
      for (let k = 0; k < 3; k++) out[3 * id + k] = Fw[k] / clamp.length + t[k];
    });
    return out;
  });
  const fixed = new Uint8Array(g.dofs);
  for (const id of hold) for (let k = 0; k < 3; k++) fixed[3 * id + k] = 1;
  let a;
  try {
    a = analyse({ grid: g, density, material: { E, nu }, fixed, loads, backend: backendFor(g) });
  } catch (e) {
    // (a worker thread that stopped is no fault of the mount's, and running again may pass: said as it is, not as a
    // mount to fasten)
    if (e.code === 'fea.thread') throw e;
    return { missing: e.code === 'fea.unheld' ? `it isn't held still ${heldBy}` : e.message, cell };
  }
  // The motor moves as a rigid body with the clamped plate: the best fit of a shift and a small turn, at the shaft's tip
  // Where the driven joint stands on this same part, the shaft is measured against the part there (they move together)
  let base = null;
  if (ref) {
    let best = Infinity;
    for (let id = 0; id < g.nodes; id++) if (onPart[id]) best = Math.min(best, norm(sub(pos(id), ref)));
    base = [];
    for (let id = 0; id < g.nodes; id++) if (onPart[id] && norm(sub(pos(id), ref)) <= best + cell) base.push(id);
  }
  const rigid = (u) => {
    const A = Array.from({ length: 6 }, () => new Array(6).fill(0)),
      b = new Array(6).fill(0);
    clamp.forEach((id, i) => {
      const [x, y, z] = R[i],
        rows = [
          [1, 0, 0, 0, z, -y],
          [0, 1, 0, -z, 0, x],
          [0, 0, 1, y, -x, 0],
        ]; // u = t + θ × r
      rows.forEach((row, k) => {
        for (let p = 0; p < 6; p++) {
          b[p] += row[p] * u[3 * id + k];
          for (let q = 0; q < 6; q++) A[p][q] += row[p] * row[q];
        }
      });
    });
    const s6 = solveSmall(A, b),
      moved = add(s6.slice(0, 3), cross(s6.slice(3), sub(tip, c)));
    return norm(
      base
        ? sub(
            moved,
            [0, 1, 2].map((q) => base.reduce((t, id) => t + u[3 * id + q], 0) / base.length),
          )
        : moved,
    );
  };
  const deflection = Math.max(...a.u.map(rigid));
  // The stress at the plate's surface (fea's analyse().surface), where bending puts its peak: a cell's centre stress,
  // half a cell inside, reads it low (it was once lifted here by k / (k - 1) for k cells across, which fea now does
  // properly for every caller)
  const across = Math.max(2, Math.round(plate / cell));
  let stress = 0,
    atHoles = false;
  for (const st of a.surface)
    for (let e = 0; e < density.length; e++) {
      if (density[e] < 0.5 || st[e] <= stress) continue;
      const p = add(lo, [
        ((e % n[0]) + 0.5) * cell,
        ((Math.floor(e / n[0]) % n[1]) + 0.5) * cell,
        (Math.floor(e / (n[0] * n[1])) + 0.5) * cell,
      ]);
      stress = st[e];
      atHoles = holes.some(([x, y]) => Math.hypot(p[0] - x, p[1] - y) <= grip + cell);
    }
  const out = {
    deflection,
    relative: !!base,
    stress,
    atHoles,
    cell,
    across,
    held: heldBy,
    cells: g.cells,
    ...(a.warning ? { slow: a.warning } : {}),
  };
  writeCacheFile(file, JSON.stringify(out));
  return out;
}

// The printer's fit, resolved, as the limit a motor's mount may bend by: { value } (null where no printer is named, or
// its rule set is not there, or it gives no fit: MOTOR_CHECK.mount_fit is then the limit), or { broken: why } where the
// set is there but does not resolve (a bad reference), so the mount is not quietly held to another figure (issue #524)
function printerFit(project) {
  let name;
  try {
    name = printerOf(project);
    peekRuleSet(name);
  } catch {
    return { value: null }; // (no printer named, or no rule set of that name: said where a print is checked)
  }
  try {
    const fit = resolve({ uses: [name] }).values[name]?.fit;
    return { value: typeof fit === 'number' ? fit : null };
  } catch (e) {
    return { broken: `"${name}" does not resolve (${e.message})` };
  }
}

function mountBends(s, d, f, W, avail, mat, { other, parts, inv, plate, hd, worlds, mul }) {
  const m = d.model,
    motion = s.motion,
    ids = motion.items.map((x) => x[0]);
  if (!(mat?.modulus > 0) || !(mat?.strength > 0)) return;
  const tris = parts.filter((p) => p.role !== 'support').flatMap((p) => p.triangles.map((t) => t.map(inv)));
  // Where it's held: at the joint it hangs from, if it's carried by one (fixed to a link, or turning on a joint); else at
  // the printed parts it's fastened to that sit below it (along gravity), not the motor nor anything bought
  const g = motion.gravity || [0, 0, -1],
    gl = Math.hypot(...g) || 1,
    down = [0, 1, 2].map((r) => (W[r] * g[0] + W[4 + r] * g[1] + W[8 + r] * g[2]) / gl);
  const k = ids.indexOf(other),
    from = motion.joints.find((j) => j.child === k),
    boxes = [];
  if (from && worlds) boxes.push({ at: inv(axisOf(motion, worlds, from, mul).O), r: 8 });
  else {
    const motors = new Set((motion.drives || []).map((x) => x.id)),
      mine = box3(tris.flat()),
      depth = (b) => [0, 1, 2].reduce((t, q) => t + ((b.lo[q] + b.hi[q]) / 2) * down[q], 0);
    for (const x of s.fits) {
      if (!x.fastens || ![top(x.a), top(x.b)].includes(other)) continue;
      const them = top(x.a) === other ? top(x.b) : top(x.a);
      if (them === d.id || motors.has(them)) continue;
      const theirs = s.parts.filter(
        (p) => (p.item === them || p.leaf === them) && p.role !== 'reference' && p.role !== 'support',
      );
      const b = theirs.length && box3(theirs.flatMap((p) => p.triangles.flat().map(inv)));
      if (b && depth(b) > depth(mine)) boxes.push(b);
    }
  }
  const fig = (x) => m.figures[x]?.value,
    hold = atCurrent(m, d.spec, fig('holding_torque') ?? fig('stall_torque') ?? 0),
    T = Math.max(avail, hold); // N m: the most it can put on its screws
  const side = m.mount.side,
    centre = [m.body.centre[0], m.body.centre[1], (-side * m.body.length) / 2],
    tip = m.anchors.tip?.origin ?? [0, 0, m.shaft.tip];
  const driven = motion.joints.find((j) => j.id === d.joint),
    ref = driven && driven.parent === k && worlds ? inv(axisOf(motion, worlds, driven, mul).O) : null;
  const fe = mountFE({
    tris,
    holes: m.mount.holes,
    hole: hd,
    plate,
    side,
    held: boxes.length ? boxes : null,
    down,
    weight: (m.mass ?? 0) * G,
    centre,
    torque: T * 1000,
    tip,
    ref,
    E: mat.modulus,
    nu: mat.poisson ?? 0.36,
  });
  const S = rowsAt(W, tip),
    refs = { item: d.id, part: other },
    name = mat.name.toUpperCase();
  if (fe.missing)
    return f(
      'warn',
      `${d.id} on ${other}: couldn't bend the part under the motor: ${fe.missing}. Fasten it to what holds it (a "fastens" fit)`,
      `${d.id}: mount not solved`,
      { code: 'motor.mount', at: S, refs },
    );
  slowSolve(f, `${d.id} on ${other}: the mount`, fe.slow, null, refs);
  // The limit: the motor's own deflection (read and held above 0 when the assembly was built, issue #524), else the
  // printer's fit, else MOTOR_CHECK.mount_fit where the printer has no rule set or no fit
  let limit = MOTOR_CHECK.mount_fit.value,
    fromFit = true;
  const fit = d.spec.deflection != null ? { value: d.spec.deflection } : printerFit(s.project);
  if (fit.broken)
    return f(
      'fail',
      `${d.id} on ${other}: the mount's limit is the printer's fit, and its rule set ${fit.broken}: put the set right, or give the motor a "deflection"`,
      `${d.id}: printer rule set does not resolve`,
      { code: 'motor.mount', at: S, refs },
    );
  if (fit.value != null) [limit, fromFit] = [fit.value, false];
  const bend = limit / Math.max(fe.deflection, 1e-9),
    strong = mat.strength / Math.max(fe.stress, 1e-9),
    margin = Math.min(bend, strong),
    K = MOTOR_CHECK.mount.value,
    bad = margin < K;
  const where = fe.atHoles ? 'at the screw holes' : 'in the part, away from the screws';
  const how = `FE on ${n3(fe.cell, 2)} mm cubes, ${fe.across} across the plate, held ${fe.held}; an estimate: cells this coarse read a plate 10 to 20% stiffer than it is`;
  const said = `${d.id} on ${other}: under the motor's ${n3((m.mass ?? 0) * 1000, 0)} g and ${n3(T, 3)} N m, the shaft's tip moves ${n3(fe.deflection, 3)} mm${fe.relative ? ` against ${d.joint}'s seat on ${other}` : ''}, ${bend >= 1 ? `${n3(bend, 1)} times inside` : `${n3(1 / bend, 1)} times`} the ${n3(limit, 2)} mm fit the parts it drives are drawn with, and the stress peaks at ${n3(fe.stress, 2)} MPa ${where}, ${strong >= 1 ? `${n3(strong, 1)} times under` : `${n3(1 / strong, 1)} times`} ${name}'s ${mat.strength} MPa (${how})`;
  let fix = '';
  if (bad) {
    const grow = Math.max(bend < K ? Math.cbrt(K / bend) : 1, strong < K ? Math.sqrt(K / strong) : 1),
      want = Math.ceil(plate * grow * 5) / 5; // bending goes with the cube of the thickness, stress with its square
    fix = `. A plate about ${n3(want, 1)} mm thick where it bends (${n3(plate, 2)} mm at the screws now), or ribs under it, or a stiffer material (${bend < K ? `${n3(K / bend, 1)} times ${name}'s ${mat.modulus} MPa modulus` : `${n3((mat.strength * K) / strong, 0)} MPa strength or more`}), or hold it closer to the motor`;
  }
  f(
    bad ? 'fail' : 'pass',
    said + fix,
    bad ? `${d.id}: mount ${bend < strong ? 'bends' : 'overstressed'} ${n3(margin, 1)}×` : null,
    {
      code: 'motor.mount',
      at: S,
      refs: { ...refs, figures: [mc('mount'), ...(fromFit ? [mc('mount_fit')] : [])] },
      values: {
        deflection: fe.deflection,
        relative: fe.relative,
        limit,
        stress: fe.stress,
        strength: mat.strength,
        margin,
        cell: fe.cell,
        held: fe.held,
      },
    },
  );
}

// How near a ray an edge's end lies to be on it (mm): past what a sum rounds off, and far under any real edge
const ON_RAY = 1e-9;
// How far to the side of a corner a ray passes it (mm, at the shaft's face). A gap of less than two of them is where two
// parts meet, rounded apart, not a slit
const HAIR = 0.0005;
// The way from the axis to the nearest point of a slice's outline (segments [p, q]), an angle: 0 where there is no outline
function nearestWall(segs) {
  let least = Infinity,
    way = 0;
  for (const [p, q] of segs) {
    const ex = q[0] - p[0],
      ey = q[1] - p[1],
      l2 = ex * ex + ey * ey,
      u = l2 > 0 ? Math.min(1, Math.max(0, -(p[0] * ex + p[1] * ey) / l2)) : 0,
      x = p[0] + u * ex,
      y = p[1] + u * ey,
      d = Math.hypot(x, y);
    if (d < least - 1e-9) [least, way] = [d, Math.atan2(y, x)]; // (of facets as near as each other, the first)
  }
  return way;
}
// The ways to look out from the axis for a slice's thinnest wall and for a gap right through it: just each side of every
// corner of its outline, `hair` (an angle) off it, and at most `step` apart between two corners. They are read from the
// outline alone, so a narrow groove or slit is met however the part is turned (issue #1080)
function outlineWays(segs, hair, step) {
  const corners = segs
      .flat()
      .map(([x, y]) => Math.atan2(y, x))
      .sort((a, b) => a - b),
    ways = [];
  corners.forEach((c, i) => {
    const from = c + hair,
      to = (corners[i + 1] ?? corners[0] + 2 * Math.PI) - hair;
    if (to < from) return; // (the same corner, met by its other edge)
    const n = Math.max(1, Math.ceil((to - from) / step));
    for (let k = 0; k <= n; k++) ways.push(from + ((to - from) * k) / n);
  });
  return ways;
}
// Why a fit on a shaft is not judged where the printer's rule set gives no number for hole_comp
const noHoleComp = (P) => `${P.broken}: how much smaller across a hole prints`;

// What pressing a hub on does to it, by its thinnest wall (Lamé's thick ring): the wall's stress against what the
// plastic takes. A stress that is no number is over no limit and under none, so it is never a pass (issue #1080)
function pressSays(f, label, extra, { figures: mat, unknown, radius: a, wall, gap, printer: P }) {
  if (!mat)
    return f('info', `${label}: pressing it on stretches the wall, and that is not judged: ${unknown}`, null, extra);
  const cannot = (why) =>
    f(
      'warn',
      `${label}: the stress in its wall as it is pressed on could not be worked out: ${why}. Measure the hub, or try the press on a spare`,
      `${label}: press not judged`,
      extra,
    );
  if (P.broken) return cannot(noHoleComp(P));
  const holeComp = P.hole_comp.value,
    u = Math.max(0, holeComp / 2 - gap),
    b = a + wall,
    Kf = (b * b + a * a) / (b * b - a * a),
    E = mat.modulus,
    nu = mat.poisson ?? 0.36,
    sigma = (E * (u / a) * Kf) / (Kf + nu),
    limit = mat.strength,
    name = mat.name.toUpperCase(),
    printed = `with the bore ${n3(holeComp, 3)} mm smaller across as printed (${P.hole_comp.rule})`;
  if (!Number.isFinite(sigma) || !Number.isFinite(limit))
    return cannot('no thickness of wall was read round the shaft');
  const values = { stress: sigma, strength: limit, wall, holeComp };
  if (sigma > limit)
    f(
      'fail',
      `${label}: pressing it on stretches a ${n3(wall, 2)} mm wall to ${n3(sigma, 1)} MPa, past ${name}'s ${limit} MPa, ${printed}: it splits. A thicker hub or a slide fit${P.instead}`,
      `${label}: hub splits`,
      { ...extra, values },
    );
  else
    f(
      'pass',
      `${label}: pressing it on stretches the wall to ${n3(sigma, 1)} MPa (${name} takes ${limit} MPa), ${printed}${P.instead}`,
      null,
      { ...extra, values },
    );
}

// A "shaft" fit: a motor's shaft in the bore of a part. Reads the bore from the part as drawn: a slice across the
// shaft at the grip, a ray out from the axis every few degrees, the wall inside and outside.
export function shaftFit(x, s, f, { placeItems, jointValues, materialName }) {
  const motion = s.motion,
    drives = motion?.drives || [],
    d = drives.find((y) => y.id === top(x.a) || y.id === top(x.b)),
    other = d && (top(x.a) === d.id ? top(x.b) : top(x.a)),
    label = x.note || `${d?.id ?? x.a}'s shaft in ${other ?? x.b}`;
  if (!d) return f('fail', `${label}: neither ${x.a} nor ${x.b} is a motor`, null, { code: 'shaft.motor' });
  const worlds = placeItems(motion, s.jointValues ?? jointValues(motion, motion.pose ?? undefined)),
    W = worlds[d.item],
    m = d.model,
    S = m.shaft,
    r = S.diameter / 2;
  const inv = (p) => {
    const q = [p[0] - W[3], p[1] - W[7], p[2] - W[11]];
    return [
      W[0] * q[0] + W[4] * q[1] + W[8] * q[2],
      W[1] * q[0] + W[5] * q[1] + W[9] * q[2],
      W[2] * q[0] + W[6] * q[1] + W[10] * q[2],
    ];
  };
  const parts = s.parts.filter((p) => p.item === other || p.leaf === other);
  if (!parts.length) return f('fail', `${label}: no part "${other}"`, null, { code: 'shaft.part' });
  const tris = parts.flatMap((p) => p.triangles).map((t) => t.map(inv));
  // How far along the shaft the part reaches, near the axis
  let lo = Infinity,
    hi = -Infinity;
  for (const t of tris)
    for (const p of t)
      if (Math.hypot(p[0], p[1]) < r + 6) {
        lo = Math.min(lo, p[2]);
        hi = Math.max(hi, p[2]);
      }
  const from = Math.max(lo, S.base),
    to = Math.min(hi, S.tip),
    on = to - from;
  if (!(on > 0.05))
    return f(
      'fail',
      `${label}: the part isn't on the shaft (it reaches ${n3(lo, 2)} to ${n3(hi, 2)} mm along it; the shaft runs ${n3(S.base, 2)} to ${n3(S.tip, 2)})`,
      `${label}: not on the shaft`,
      { code: 'shaft.seat' },
    );
  const flatFrom = S.flats ? S.tip - S.flatLength : S.tip,
    flatOn = Math.max(0, to - Math.max(from, flatFrom)),
    z = S.flats && flatOn > 0.2 ? (Math.max(from, flatFrom) + to) / 2 : (from + to) / 2;
  // The slice at z, as segments
  const segs = [];
  for (const t of tris) {
    const c = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3];
      if ((a[2] - z) * (b[2] - z) < 0) {
        const u = (z - a[2]) / (b[2] - a[2]);
        c.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]);
      }
    }
    if (c.length === 2) segs.push(c);
  }
  // Each ray: the nearest wall out from the axis, and the part's outside beyond it. An edge is crossed where its two ends
  // lie on different sides of the ray, and an end on the ray itself counts as on one side, always the same one: so a
  // corner two edges share is crossed once, not twice, which read as a wall of no thickness (issue #1080)
  const hits = (ang) => {
    const dx = Math.cos(ang),
      dy = Math.sin(ang),
      off = (p) => dx * p[1] - dy * p[0],
      out = [];
    for (const [p, q] of segs) {
      const a = off(p),
        b = off(q);
      if (a > -ON_RAY === b > -ON_RAY) continue;
      const u = Math.min(1, Math.max(0, a / (a - b))),
        t = dx * (p[0] + u * (q[0] - p[0])) + dy * (p[1] + u * (q[1] - p[1]));
      if (t > 1e-6) out.push(t);
    }
    return out.sort((a, b) => a - b);
  };
  // The shaft's section at an angle, its flat turned to psi: the shaft turns to meet the bore as it goes on, so the flat is
  // read from the bore. Rays at every 5°; the best angle is the one that leaves the most room at the closest point.
  const flatY = S.flats === 2 ? S.across / 2 : S.across - r;
  const section = (ang, psi) => {
    const a = Math.sin(ang - psi);
    if (S.flats === 2) return Math.min(r, flatY / Math.abs(a || 1e-9));
    if (S.flats === 1 && a > 0) return Math.min(r, flatY / a);
    return r;
  };
  // (the rays, and the turns tried, are counted from where the bore comes nearest the axis: the middle of its flat, or of a
  // facet. So they lie the same way on the hub however it is turned, and a flat between two of them is not read as tight)
  const N = 72,
    first = nearestWall(segs),
    even = Array.from({ length: N }, (_, k) => first + (2 * Math.PI * k) / N),
    walls = [...even, ...outlineWays(segs, HAIR / r, (2 * Math.PI) / N)].map(hits),
    inner = even.map((ang, k) => [ang, walls[k][0]]);
  if (walls.some((h) => !h.length))
    return f('fail', `${label}: at ${n3(z, 1)} mm along the shaft, the part doesn't go round it`, `${label}: no bore`, {
      code: 'shaft.bore',
    });
  // (a ray that only grazes the tip of a corner goes in and out at one point: no wall is there)
  let minWall = Infinity;
  for (const h of walls) if (h.length > 1 && h[1] - h[0] > 1e-6) minWall = Math.min(minWall, h[1] - h[0]);
  const gapAt = (psi) => Math.min(...inner.map(([a, h]) => h - section(a, psi)));
  const turned = S.flats ? inner.map(([psi]) => gapAt(psi)) : [gapAt(0)],
    gap = Math.max(...turned);
  const code = (c) => ({ code: c, refs: { item: d.id, part: other } }),
    press = x.shaft === 'press' || (x.shaft !== 'slide' && gap < 0);
  // A bore that leaves as much room whichever way the shaft's flat faces does not hold it. (not judged by the bore's own
  // widest and narrowest: a narrow slot in a round bore made it look flatted, on the turns where a ray met the slot)
  if (S.flats && gap - Math.min(...turned) < 0.2) {
    const radial = walls.map((h) => h[0]),
      round = Math.max(...radial) - Math.min(...radial) < 0.2;
    return f(
      'fail',
      `${label}: ${round ? 'the bore is round and the shaft has a flat' : "the shaft's flat meets no flat in the bore, whichever way it faces"}: nothing turns the part but friction. Cut the flat in the bore (bore() in @rulecad/motors), or add a grub screw`,
      `${label}: round bore`,
      { ...code('shaft.flat') },
    );
  }
  // A slide fit, as a part printed in place needs (it can't be pressed on: the push would go through its teeth, or
  // whatever holds it in place): the bore as printed, hole_comp smaller across than drawn, still clear of the shaft
  // (hole_comp of the printer the project names: a printed hole comes out that much smaller across, so a drawn bore is
  // that much tighter on the real shaft. Read once here, for the press below too)
  const P = press || x.shaft === 'slide' ? figuresFor(s, 'hole_comp') : null,
    printedCode = (c) => ({ code: c, refs: { item: d.id, part: other, ...P.refs } });
  if (x.shaft === 'slide') {
    const holeComp = P.hole_comp.value,
      printed = gap - holeComp / 2;
    if (P.broken)
      f(
        'warn',
        `${label}: whether it slides on could not be worked out: ${noHoleComp(P)}`,
        `${label}: slide not judged`,
        printedCode('shaft.slide'),
      );
    else if (printed < 0)
      f(
        'fail',
        `${label}: a slide fit, but printed the bore comes out ${n3(holeComp, 2)} mm smaller across than drawn (${P.hole_comp.rule}), ${n3(-printed, 3)} mm a side tighter than the shaft: it won't slide on, and it can't be pressed on. Draw the bore as bore() in @rulecad/motors does for a slide (the shaft, its fit each side and hole_comp)${P.instead}`,
        `${label}: no slide`,
        { ...printedCode('shaft.slide'), values: { drawn: gap, printed, holeComp } },
      );
    else
      f(
        'pass',
        `${label}: slides on by hand, ${n3(printed, 3)} mm a side as printed (${n3(gap, 3)} mm drawn, less half of ${P.hole_comp.rule}'s ${n3(holeComp, 2)} mm)${P.instead}`,
        null,
        { ...printedCode('shaft.slide'), values: { drawn: gap, printed, holeComp } },
      );
  }
  const resting = (c, ...k) => {
    const base = code(c);
    return { ...base, refs: { ...base.refs, figures: k.map(mc) } };
  };
  if (gap > MOTOR_CHECK.bore_slack.value)
    f(
      'fail',
      `${label}: the bore is ${n3(gap, 2)} mm clear of the shaft at its closest: too slack to hold`,
      `${label}: slack`,
      resting('shaft.bore', 'bore_slack'),
    );
  if (gap < -MOTOR_CHECK.bore_tight.value)
    f(
      'fail',
      `${label}: the bore is ${n3(-gap, 2)} mm tighter than the shaft: it won't go on`,
      `${label}: too tight`,
      resting('shaft.bore', 'bore_tight'),
    );
  const grip = S.flats ? Math.min(flatOn, on) : on,
    whole = MOTOR_CHECK.grip.value * S.diameter,
    want = S.flats ? Math.min(whole, MOTOR_CHECK.grip_flat.value * S.flatLength) : whole,
    gripRefs = S.flats ? resting('shaft.grip', 'grip', 'grip_flat') : resting('shaft.grip', 'grip');
  if (grip < want)
    f(
      'warn',
      `${label}: only ${n3(grip, 1)} mm of ${S.flats ? 'the flat' : 'the shaft'} is in the bore: ${n3(want, 1)} mm or more, or it rocks and rounds out`,
      `${label}: short grip`,
      gripRefs,
    );
  else
    f(
      'pass',
      `${label}: ${n3(grip, 1)} mm of ${S.flats ? 'the flat' : 'the shaft'} in the bore, ${n3(gap, 2)} mm of play at the closest`,
      null,
      gripRefs,
    );
  if (press)
    pressSays(f, label, printedCode('shaft.hoop'), {
      ...judgedIn(parts, partMaterials(s, materialName)),
      radius: r,
      wall: minWall,
      gap,
      printer: P,
    });
}
