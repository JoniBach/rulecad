// A frame's own checks, read from a built assembly: @rulecad/frames/check holds the frame's model and its checks
// (frame.solve, frame.deflection, frame.stress, frame.buckling, frame.tip, frame.rack, frame.frequency) over plain data,
// and this file is the cad command's adapter to it. It reads the assembly into that plain input: its still beams
// placed, the joins between them with their springs, its supports and feet, and what weighs on the frame and pushes on
// it, each mounted where its chain of mounts meets a still beam. It places the items in every pose the frame is solved
// in (@rulecad/model-link's placeItems), works out what joints and motors push with (cad's motors.mjs), and hands each
// pose's places in the input, so the frame package depends on neither. What is cad's own stays here: the assembly's
// "frame" options read and refused by name, the printed beams' coupons and printability (frameprint.mjs, run on the
// model the frame package returns), what the machine shakes the frame at, and the check views written to exports.
//
// How the model is made and solved, what the loads are and why every figure is worked out twice (with the joins'
// springs, and rigid) is said at the head of packages/frames/check.mjs.
// Units: mm, N, N·mm, MPa, kg.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import {
  structuralModel,
  frameChecks as checkFrame,
  rackOf as rackOfModel,
  frameMode as modeOf,
  frameShape as shapeOf,
  frameModeSvg,
  frameShapeSvg,
  solveAll,
  sideways,
  tipOf,
  tipCheck,
  FRAME_CHECK,
  n3,
} from '@rulecad/frames/check';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { paths } from './workspace.mjs';
import { massesOf, plannedAccel } from './loads.mjs';
import { loadsOn } from './belts.mjs';
import { axisOf, workingSpeed, trainFrom, atCurrent, mountTorque } from './motors.mjs';
import { printableCheck, couponChecks, printedOption } from './frameprint.mjs';
import { writeOutput, removeOutput } from './own-files.mjs';
import { positive } from './ranges.mjs';
import { isCastor } from './fittings.mjs';
import { dot, sub, add, scale } from './helpers.mjs';

// (what other parts of cad, and its tests, read of the frame check through this file)
export {
  FRAME_CHECK,
  SHEET_STIFFNESS,
  endSprings,
  mountStation,
  joinDropOf,
  heldAlong,
  sideways,
  freeSaid,
  frameModeSvg,
  frameShapeSvg,
} from '@rulecad/frames/check';
import { jointDrive, jointMoves, jointSlides, jointTurns } from './joint-kinds.mjs';

const FEET = ['foot', 'levelling-foot', 'castor-plate', 'stacking-foot'];
const rowsAt = (W, p) =>
  [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
const r3 = (x) => +Number(x).toFixed(3);
const shown = (v) => (v === undefined ? 'nothing' : JSON.stringify(v));

// Where a frame option is read: the assembly's file, for a refusal to name
const frameWhere = (s) => (s.file ? `${s.file}: ` : '');
// A frame option as a number, an expression read in the assembly's names: one that does not read names its field
// (frame.limit), not only the expression it could not read (issue #524)
const frameOption = (s, x, field) => s.num(x, `${frameWhere(s)}${field}`);
// The assembly's frame.limit, the sag allowed in mm: above 0
const frameLimit = (s) =>
  positive(frameOption(s, s.a.frame.limit, 'frame.limit'), `${frameWhere(s)}frame`, 'limit', 'the sag allowed', 'mm');

// ---- The assembly read into the frame's input, step by step ----
// frameInputOf reads a built assembly in named steps (test/frame-model.test.mjs calls each on a small frame): the
// setting (the assembly's motion at its drawn pose, and which way is down), the beams, the poses it is solved in, the
// loads on it, its supports and feet, and its joins. Each gives plain data; @rulecad/frames/check's structuralModel puts the
// stations on the beams and makes the mesh from it.

const FRAME_KEYS = ['supports', 'limit', 'points', 'rack', 'cut', 'heat', 'printed', 'size'];

/**
 * The assembly's "frame" options, checked: refused by name where one is not an object, or names a key it has not.
 * @param {object} s a built assembly @returns {object} the options ({} where none are given)
 */
export function frameOptions(s) {
  const opts = s.a.frame ?? {};
  if (typeof opts !== 'object' || Array.isArray(opts))
    throw new Error(
      `frame is { "supports", "limit", "points", "rack", "cut", "heat", "printed", "size" } (got ${shown(opts)})`,
    );
  for (const k of Object.keys(opts))
    if (!FRAME_KEYS.includes(k))
      throw new Error(`frame has no "${k}": it takes supports, limit, points, rack, cut, heat, printed, size`);
  printedOption(opts.printed);
  if (opts.rack != null) rackOption(s, opts.rack);
  // (the sag allowed, held above 0 beside rack's: a limit of 0 gave "Infinity times over", and -1 a negative margin)
  if (opts.limit != null) frameLimit(s);
  return opts;
}

function rackOption(s, rack) {
  if (typeof rack !== 'object' || Array.isArray(rack))
    throw new Error(
      `frame.rack is { "load": 20, "limit": 1 }: the side push in N and the sway allowed in mm (got ${shown(rack)})`,
    );
  for (const k of Object.keys(rack))
    if (!['load', 'limit'].includes(k)) throw new Error(`frame.rack has no "${k}": it takes load (N) and limit (mm)`);
  for (const k of ['load', 'limit'])
    if (rack[k] != null && !(frameOption(s, rack[k], `frame.rack.${k}`) > 0))
      throw new Error(
        `${frameWhere(s)}frame.rack.${k} is ${k === 'load' ? 'the side push in N' : 'the sway allowed in mm'}, ` +
          `above 0 (got ${shown(rack[k])})`,
      );
}

/**
 * What the frame's checks are held to from the assembly (@rulecad/frames/check's options): frame.limit, the task's
 * accuracy, frame.rack's push and sway allowed, each read in the assembly's names, and what the machine shakes the
 * frame at (excitesOf, read only when frame.frequency asks: a motor it cannot read is said there, not refused here).
 * Read after frameOptions has refused what it refuses. @param {object} s a built assembly @returns {object}
 */
export function frameCheckOptions(s) {
  const rack = s.a.frame?.rack ?? {};
  return {
    ...(s.a.frame?.limit != null ? { limit: frameLimit(s) } : {}),
    ...(s.task?.accuracy != null ? { accuracy: s.task.accuracy } : {}),
    rack: {
      ...(rack.load != null ? { load: frameOption(s, rack.load, 'frame.rack.load') } : {}),
      ...(rack.limit != null ? { limit: frameOption(s, rack.limit, 'frame.rack.limit') } : {}),
    },
    get excites() {
      return excitesOf(s);
    },
  };
}

/**
 * The setting every step reads: the assembly's motion, its items' ids and their places at the drawn pose, its
 * "frame" options (frameOptions), which way is down, and each joint by the item it carries.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 */
export function frameSetting(s, helpers) {
  const motion = s.motion,
    ids = motion.items.map((x) => x[0]),
    base = helpers.jointValues(motion, motion.pose ?? undefined),
    worlds = helpers.placeItems(motion, base),
    opts = frameOptions(s);
  const g = motion.gravity || [0, 0, -1],
    l = Math.hypot(...g) || 1;
  return {
    s,
    motion,
    ids,
    base,
    worlds,
    opts,
    helpers,
    down: g.map((c) => c / l),
    byChild: new Map(motion.joints.map((j) => [j.child, j])),
  };
}

// a joint that moves: not fixed, and not one placed by an address
const moving = (j) => !j.at && jointMoves(j);
// whether item k rides a moving joint somewhere up its chain of mounts
function movesWith(set, k) {
  for (let i = k, n = 0; n < 99; n++) {
    const j = set.byChild.get(i);
    if (!j) return false;
    if (moving(j)) return true;
    i = j.parent;
  }
  return false;
}

// a beam model's moduli, strength and alloy: a printed beam's strength is the plastic's for its pose, along its layers
// lying down, across them standing up
function beamMaterial(m) {
  const mat = m.profile.material,
    E = m.material?.modulus ?? mat?.modulus,
    nu = mat?.poisson ?? mat?.figures?.poisson?.value;
  return {
    E,
    G: mat?.figures?.shear_modulus?.value ?? (E && nu != null ? E / (2 * (1 + nu)) : null),
    strength: m.printed?.strength ?? mat?.strength ?? mat?.figures?.strength?.value ?? null,
    alloy: m.material?.name ?? mat?.name ?? null,
  };
}
// one still beam of the frame, as the frame's input takes it: its place, axis and section, its size across, and its
// beam model (`m`, which cad's sizing and printed-beam checks read, and `model`, which the frame's gussets read)
function frameBeam(o, k, W) {
  const m = o.beam,
    F = m.figures;
  return {
    id: o.id,
    k,
    m,
    model: m,
    L: m.length,
    W,
    A: rowsAt(W, [0, 0, 0]),
    u: [W[2], W[6], W[10]],
    top: [W[1], W[5], W[9]],
    ...beamMaterial(m),
    grams: m.weight?.sheet ?? m.mass ?? 0,
    width: m.profile.width,
    height: m.profile.height,
    ...(m.printed?.creep?.modulus > 0 ? { creep: m.printed.creep.modulus } : {}),
    section: {
      A: F.area.value,
      Iy: F.inertiaX.value,
      Iz: F.inertiaY.value,
      J: F.torsion.value,
      Wy: F.modulusX.value,
      Wz: F.modulusY.value,
    },
  };
}

/**
 * The beams step: each placed beam that no moving joint carries is a beam of the frame (a beam on a carriage is a
 * load, not the frame: its weight is carried below, `riding`). A beam with no modulus, shear modulus or second moments
 * is left out, by name (`missing`, and in `left`).
 * @param {object} set frameSetting's
 * @returns {{ beams: Map<string, object>, left: string[], riding: { o: object, k: number }[], missing: string[] }}
 */
export function frameBeams(set) {
  const beams = new Map(),
    riding = [];
  for (const o of set.s.objects) {
    if (!o.beam || o.unplaced) continue;
    const k = set.ids.indexOf(o.id);
    if (k < 0) continue;
    if (movesWith(set, k)) riding.push({ o, k });
    else beams.set(o.id, frameBeam(o, k, set.worlds[k]));
  }
  const missing = [...beams.values()]
    .filter((b) => !(b.E > 0 && b.G > 0 && b.section.Iy > 0 && b.section.J > 0))
    .map((b) => b.id);
  for (const id of missing) beams.delete(id);
  return { beams, left: [...missing], riding, missing };
}

// where an item's chain of mounts meets a still beam: that joint, and whether anything on the way moves
function mountOf(set, beams, k) {
  let mover = null;
  for (let i = k, n = 0; n < 99; n++) {
    const j = set.byChild.get(i);
    if (!j) return null;
    if (moving(j)) mover = mover ?? j;
    // (the joint as @rulecad/frames/check takes it: its facts as plain data, slides: whether it moves the mount along)
    if (beams.has(set.ids[j.parent]))
      return { beam: beams.get(set.ids[j.parent]), joint: { ...j, slides: jointSlides(j) }, mover };
    i = j.parent;
  }
  return null;
}
// a mount as the frame's input takes it: its beam by its id
const mountIn = (mt) => ({ ...mt, beam: mt.beam.id });

// the beams a riding beam o (item k, its joint mt on a still beam) lies on: its joint's beam, at the joint's anchor
// along o, and one other still beam parallel to it, square to o, its axis as far below o's and under o's length.
// Each takes the share of o's weight the lever rule gives (o's weight at its middle); null where there is no other
// such beam, more than one, or o's middle is not between them (then its joint's beam carries it all)
function restsAcross(set, beams, o, k, mt) {
  const W = set.worlds[k],
    u = [W[2], W[6], W[10]],
    O = rowsAt(W, [0, 0, 0]),
    L = o.beam.length,
    T = mt.beam,
    down = set.down;
  if (Math.abs(dot(u, T.u)) > 1e-3) return null;
  const s1 = mt.joint.b[11],
    P1 = rowsAt(W, [0, 0, s1]),
    drop = dot(sub(add(T.A, scale(T.u, dot(sub(P1, T.A), T.u))), P1), down);
  const under = (b) => {
    const s2 = dot(sub(b.A, O), u),
      P2 = add(O, scale(u, s2)),
      foot = add(b.A, scale(b.u, dot(sub(P2, b.A), b.u)));
    return {
      b,
      s2,
      gap: Math.hypot(...sub(sub(foot, P2), scale(down, dot(sub(foot, P2), down)))),
      drop: dot(sub(foot, P2), down),
    };
  };
  const others = [...beams.values()]
    .filter((b) => b !== T && Math.abs(Math.abs(dot(b.u, T.u)) - 1) < 1e-6)
    .map(under)
    .filter(
      (x) => x.s2 >= -1e-6 && x.s2 <= L + 1e-6 && Math.abs(x.s2 - s1) > 1 && x.gap < 1 && Math.abs(x.drop - drop) < 1,
    );
  if (others.length !== 1) return null;
  const { b, s2 } = others[0],
    c = L / 2,
    p1 = (s2 - c) / (s2 - s1);
  if (!(p1 >= 0 && p1 <= 1)) return null;
  const sign = Math.sign(dot(b.u, T.u)),
    shift = dot(sub(T.A, b.A), b.u);
  return [
    { mount: mt, part: p1, s: s1 },
    { mount: { ...mt, beam: b, sign, shift }, part: 1 - p1, s: s2 },
  ];
}

/**
 * The poses step: as drawn, each named pose, and each moving joint mounted on a beam swept through its travel: each
 * end and frame.sweep steps between (a step where it is drawn is the drawn pose); then swept together (togetherPoses).
 * @param {object} set frameSetting's @param {Map<string, object>} beams frameBeams'
 * @returns {{ poses: { label: string, values: object }[], movers: object[], together: { joints: string[], how: string | null } }}
 */
export function framePoses(set, beams) {
  const { motion, base } = set;
  const poses = [{ label: 'as drawn', values: base }];
  for (const p of Object.keys(motion.poses || {}))
    poses.push({ label: `pose ${p}`, values: set.helpers.jointValues(motion, p) });
  const movers = motion.joints.filter((j) => moving(j) && beams.has(set.ids[j.parent]) && j.dofs?.length === 1),
    steps = FRAME_CHECK.sweep.value;
  for (const j of movers) {
    const [lo, hi] = j.dofs[0],
      drawn = base[j.id]?.[0],
      between = Array.from({ length: steps - 1 }, (_, k) => lo + ((hi - lo) * (k + 1)) / steps).filter(
        (v) => !(drawn != null && Math.abs(drawn - v) < 1e-6),
      );
    for (const v of [lo, hi, ...between])
      poses.push({ label: `${j.id} at ${n3(v, 1)}`, values: { ...base, [j.id]: [v] } });
  }
  const together = { joints: movers.map((j) => j.id), how: null };
  if (movers.length > 1) togetherPoses(set, movers, poses, together);
  return { poses, movers, together };
}

// the movers swept together (frame.together): every combination of their steps, else of their ends and middles, else
// all at one share of their travel at once and their ends combined; a combination already solved is not solved again
function togetherPoses(set, movers, poses, together) {
  const steps = FRAME_CHECK.sweep.value,
    cap = FRAME_CHECK.together.value,
    at = (j, share) => j.dofs[0][0] + (j.dofs[0][1] - j.dofs[0][0]) * share;
  const shares = (n) => Array.from({ length: n + 1 }, (_, k) => k / n),
    grid = (sh) => movers.reduce((acc, j) => acc.flatMap((c) => sh.map((x) => [...c, [j, at(j, x)]])), [[]]);
  let combos;
  if ((steps + 1) ** movers.length <= cap) {
    combos = grid(shares(steps));
    together.how = `every combination of their ${steps + 1} places each`;
  } else if (3 ** movers.length <= cap) {
    combos = grid(shares(2));
    together.how = 'every combination of their ends and middles';
  } else {
    combos = shares(steps).map((x) => movers.map((j) => [j, at(j, x)]));
    const ends = 2 ** movers.length <= cap;
    if (ends) combos.push(...grid([0, 1]));
    together.how =
      `all at one share of their travel at once, in ${steps} steps${ends ? ', and their ends in every combination' : ''}` +
      ` (too many joints to combine every place: ${3 ** movers.length} poses for their ends and middles alone)`;
  }
  const seen = new Set(poses.map((c) => JSON.stringify(movers.map((j) => r3(c.values[j.id]?.[0] ?? 0)))));
  for (const c of combos) {
    const key = JSON.stringify(c.map(([, v]) => r3(v)));
    if (seen.has(key)) continue;
    seen.add(key);
    poses.push({
      label: c.map(([j, v]) => `${j.id} at ${n3(v, 1)}`).join(', '),
      values: { ...set.base, ...Object.fromEntries(c.map(([j, v]) => [j.id, [v]])) },
    });
  }
}

// What a joint must push or turn against ("loads" on joints: a force on a slide, a torque on a hinge, and a belt's
// push at its carriage's acceleration), carried through the joint, held by its motor, into the beam its chain is
// mounted on: each in every pose, either way (none says which way it acts). A belt's share of its
// carriage's own weight along the travel is that weight, already on the frame, so it is not counted again
function jointLoads(set, beams, onJoints, loose) {
  const { motion } = set;
  for (const l of loadsOn(set.s)) {
    if (l.joint == null || l.beltWeight || !(Math.abs(l.value) > 0)) continue;
    const j = motion.joints.find((x) => x.id === l.joint),
      mt = j ? mountOf(set, beams, j.child) : null;
    if (!j) continue;
    if (!mt) {
      loose.push(`the load on ${j.id}`);
      continue;
    }
    onJoints.push({
      joint: j,
      value: Math.abs(l.value),
      unit: jointDrive(j).effortUnit,
      note: l.note ?? null,
      belt: l.belt ?? null,
      brief: l.belt != null, // (a belt's push lasts while its carriage accelerates; a load said on a joint may be held)
      mount: mt,
    });
  }
}

// A motor turning a joint mounted on a beam, the motor itself on a still beam: what it does to the frame. Driving a
// hinge, the torque it turns the arm with is held at its own mount (the arm's inertia pushes back through it): its
// most torque at its working speed, through its gearing, one way and the other in every pose, as a joint's load at the
// motor's mount. Run into a hard stop at an end of the travel, it stalls there with its holding torque: the stop and
// the motor's mount take that push (or turn) equal and opposite, a pair inside the frame, along the joint's line
function motorLoads(set, beams, onJoints, stalls, loose) {
  const { motion } = set;
  const driven = motion.joints.filter(
    (x) => moving(x) && x.dofs?.length === 1 && !motion.joints.some((y) => y.follow?.[0] === x.id),
  );
  for (const d of motion.drives || []) {
    if (!d.joint) continue;
    const fg = (x) => d.model?.figures?.[x]?.value,
      hold = atCurrent(d.model, d.spec, fg('holding_torque') ?? fg('stall_torque') ?? 0);
    for (const j of driven) {
      let t;
      try {
        t = trainFrom(motion, j.id);
      } catch {
        continue;
      }
      if (t.root !== d.joint) continue;
      const mt = mountOf(set, beams, j.child),
        mm = mountOf(set, beams, d.item);
      if (!mt) continue;
      if (!mm || mm.mover) {
        loose.push(`${d.id}'s push on ${j.id} (the motor moves with what it drives, or is on no beam)`);
        continue;
      }
      motorOnJoint(set, { d, j, t, mt, mm, hold }, onJoints, stalls);
    }
  }
}

// one motor d driving joint j through its train t: its reaction at its mount mm (a hinge), and its stall at each end,
// each stall with the joint values it is solved at (the drawn pose, the joint at its stop)
function motorOnJoint(set, { d, j, t, mt, mm, hold }, onJoints, stalls) {
  const out = (T) =>
      t.slide != null ? (T * t.ratio * t.efficiency * 1000 * Math.PI) / (180 * t.slide) : T * t.ratio * t.efficiency,
    unit = t.slide != null ? 'N' : 'N m';
  if (jointTurns(j)) {
    let avail = 0;
    try {
      avail = mountTorque(d);
    } catch {
      avail = 0;
    }
    if (avail > 0)
      onJoints.push({
        joint: j,
        value: out(avail),
        unit,
        note: `${d.id}'s reaction, the most torque it turns ${j.id} with`,
        belt: null,
        brief: true,
        mount: mm,
        motor: d.id,
      });
  }
  if (hold > 0)
    for (const [end, sign] of [
      [j.dofs[0][0], -1],
      [j.dofs[0][1], 1],
    ])
      stalls.push({
        joint: j,
        motor: d.id,
        value: out(hold),
        unit,
        sign,
        end,
        mount: mt,
        motorMount: mm,
        hold,
        label: `${j.id} at ${n3(end, 1)}, ${d.id} stalled against its stop`,
        values: { ...set.base, [j.id]: [end] },
      });
}

// What weighs on the frame: items (beams' own weight is the elements'), each carried where its chain of mounts meets a
// still beam. A panel (not a door) on a bay of frame beams is a shear web of the frame (`sheets`): its weight goes to
// its bay's corners; on beams that make no bay, its weight is spread along those of the frame
function carriedItems(set, beams, left, riding, out) {
  const masses = massesOf(set.s, { placeItems: set.helpers.placeItems, jointValues: set.helpers.jointValues });
  out.sheets = (set.s.panels ?? [])
    .filter((p) => !p.door && p.bay?.some((id) => beams.has(id)))
    .map((p) => ({ ...p, kg: (p.model?.grams ?? 0) / 1000, clips: p.items.length }));
  const skip = (id) =>
    beams.has(id) || left.includes(id) || riding.some((x) => x.o.id === id) || out.sheets.some((p) => p.id === id);
  for (const q of masses) {
    if (skip(q.id)) continue;
    if (!q.known) {
      out.unknown.push(q.id);
      continue;
    }
    if (!(q.kg > 0)) continue;
    const mt = mountOf(set, beams, q.item);
    if (!mt) {
      out.loose.push(q.id);
      continue;
    }
    out.carried.push({ id: q.id, item: q.item, kg: q.kg, centre: q.centre, mount: mt });
  }
}

// A beam riding a moving joint (a gantry's cross beam on its carriages): its sheet's weight at its middle, carried
// where its chain of mounts meets a still beam, like any mounted item. A riding beam lying across two parallel beams
// at one level (a gantry's beam on its two side beams) rests on both, though its joint is on one: its weight is shared
// between them by the lever rule, as a beam on two supports
function ridingBeams(set, beams, riding, out) {
  for (const { o, k } of riding) {
    const kg = (o.beam.weight?.sheet ?? o.beam.mass ?? 0) / 1000,
      mt = mountOf(set, beams, k),
      on = set.byChild.get(k);
    if (!(kg > 0)) {
      out.unknown.push(o.id);
      continue;
    }
    if (!mt) {
      out.loose.push(o.id);
      continue;
    }
    const share = mt.joint.child === k ? restsAcross(set, beams, o, k, mt) : null;
    if (share)
      for (const x of share)
        out.carried.push({ id: o.id, item: k, kg: kg * x.part, centre: [0, 0, x.s], mount: x.mount });
    else out.carried.push({ id: o.id, item: k, kg, centre: [0, 0, o.beam.length / 2], mount: mt });
    out.rides.push({
      id: o.id,
      joint: (mt.mover ?? on)?.id ?? null,
      kg,
      on: share ? share.map((x) => ({ beam: x.mount.beam.id, share: x.part })) : [{ beam: mt.beam.id, share: 1 }],
    });
  }
}

// where the assembly's load i is said to be, in words: its address, or its item and point
function loadWhere(set, i, l) {
  const said = set.s.a.loads?.[i]?.at;
  if (typeof said === 'string') return said;
  if (!said?.item) return set.ids[l.item];
  return `${said.item}${said.at ? ` at (${said.at.map((x) => n3(set.s.num(x), 1)).join(', ')})` : ''}`;
}

// the assembly's "loads" that are masses: on a beam of the frame at their place along it, else where their item's
// chain of mounts meets one
function massLoads(set, beams, out) {
  (set.motion.loads || []).forEach((l, i) => {
    if (l.mass == null) return;
    const where = loadWhere(set, i, l),
      point = [l.frame[3], l.frame[7], l.frame[11]],
      b = beams.get(set.ids[l.item]);
    if (b) {
      out.loads.push({ index: i, kg: l.mass, where, item: l.item, point, beam: b, z: point[2], note: l.note });
      return;
    }
    const mt = mountOf(set, beams, l.item);
    if (!mt) {
      out.loose.push(`load ${i + 1} (${where})`);
      return;
    }
    out.loads.push({ index: i, kg: l.mass, where, item: l.item, point, mount: mt, note: l.note });
  });
}

// named points (frame.points), each on its beam: refused by name where one is not on a beam of the frame
function namedPoints(set, beams) {
  return (set.opts.points ?? []).map((p, i) => {
    const t = String(p),
      b = beams.get(t.split('.')[0]);
    if (!b)
      throw new Error(
        `frame.points ${i + 1}: ${shown(p)} is on a beam of the frame, as x1.top@50% ` +
          `(beams: ${[...beams.keys()].join(', ')})`,
      );
    const r = set.motion.address(t, `frame.points ${i + 1}`);
    return { where: t, beam: b.id, z: r.frame[11] };
  });
}

// every guide on a beam of the frame, its travel along it and its own tolerance (its rail's parallelism)
function guideTravels(set, beams) {
  return (set.s.guides || [])
    .filter((g) => beams.has(g.beam))
    .map((g) => ({
      id: g.id,
      kind: g.kind,
      beam: g.beam,
      from: g.from,
      length: g.length,
      tolerance: (g.terms ?? g.model?.terms ?? []).find((x) => x.term === 'rail parallelism') ?? null,
    }));
}

/**
 * The loads step: what weighs on the frame and pushes on it. Loads on joints and motors' reactions and stalls
 * (onJoints, stalls), the items carried and the beams riding moving joints (carried, rides), the assembly's masses
 * (loads), the panels on its bays (sheets), and the named points and guides' travels. What is on no beam is named in
 * `loose`, what has no mass in `unknown`.
 * @param {object} set frameSetting's @param {{ beams: Map<string, object>, left: string[], riding: object[] }} fb
 *   frameBeams'
 */
export function frameLoads(set, { beams, left, riding }) {
  const out = { onJoints: [], stalls: [], carried: [], rides: [], loads: [], unknown: [], loose: [], sheets: [] };
  jointLoads(set, beams, out.onJoints, out.loose);
  motorLoads(set, beams, out.onJoints, out.stalls, out.loose);
  carriedItems(set, beams, left, riding, out);
  ridingBeams(set, beams, riding, out);
  massLoads(set, beams, out);
  out.points = namedPoints(set, beams);
  out.guides = guideTravels(set, beams);
  return out;
}

// The frame's feet (a foot, a levelling foot, a castor plate or a stacking foot, printed or bought), each by its
// address on a beam's end (z1.a), or placed by a point (or any other address) where it stands
function footKind(it, boughtSets) {
  // (a bought item is the kind of foot its set says it is, whatever the set is named; a set that says nothing is
  // taken for a foot by its name, as before)
  const set = it.bought ? boughtSets.get(it.id) : null;
  const named = it.bought && /foot|castor/i.test(it.bought) && !set ? 'foot' : null;
  return { set, kind: it.fitting?.kind ?? (FEET.includes(set) ? set : named) };
}
function footItemsOf(set, beams) {
  const { s, ids, worlds } = set,
    out = [],
    boughtSets = new Map(s.objects.filter((o) => o.bought).map((o) => [o.id, o.bought.fitting?.fitting]));
  for (const it of s.a.items || []) {
    const { set: fitting, kind } = footKind(it, boughtSets);
    if (!FEET.includes(kind) || isCastor(it)) continue; // (a castor hangs under its plate, which is the foot)
    const m = typeof it.at === 'string' ? /^([\w-]+)\.([ab])(\.\d+)?$/.exec(it.at.trim()) : null;
    if (m) {
      if (beams.has(m[1])) out.push({ id: it.id, kind, end: `${m[1]}.${m[2]}` });
      continue;
    }
    // (a bought item placed by a point is a foot only where its set says it is one: a levelling foot)
    if (it.bought && fitting !== 'levelling-foot') continue;
    const k = ids.indexOf(it.id);
    if (k < 0 || !worlds[k]) continue;
    out.push({ id: it.id, kind, at: [worlds[k][3], worlds[k][7], worlds[k][11]] });
  }
  return out;
}

// the supports the assembly says, in "frame": { "supports" }: refused by name where one is not on a beam of the frame
// or says neither pinned, fixed nor resting
function saidSupports(set, beams, given) {
  if (typeof given !== 'object' || Array.isArray(given))
    throw new Error(`frame.supports is { "z1.a": "pinned", "z2.a": "fixed" } (got ${shown(given)})`);
  if (!Object.keys(given).length)
    throw new Error(
      'frame.supports names no support: give at least one place the frame is held, as { "z1.a": "pinned" }, ' +
        'or leave supports out to stand the frame on its feet or its lowest ends',
    );
  const out = [];
  for (const [addr, how] of Object.entries(given)) {
    const id = addr.split('.')[0],
      b = beams.get(id);
    if (!b)
      throw new Error(
        `frame.supports: "${addr}" is on a beam of the frame, as z1.a or x1.bottom@50% ` +
          `(beams: ${[...beams.keys()].join(', ')})`,
      );
    if (!['pinned', 'fixed', 'resting'].includes(how))
      throw new Error(
        `frame.supports: "${addr}" is held pinned (from moving), fixed (from turning too) or resting (from moving ` +
          `and from twisting about the beam's length: a beam lying across a round bar) (got ${shown(how)})`,
      );
    const k = b.u.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-6);
    if (how === 'resting' && k < 0)
      throw new Error(
        `frame.supports: "${addr}" rests on a bar, held from twisting about its length, and ${id} does not run ` +
          'along x, y or z: hold it pinned or fixed',
      );
    const r = set.motion.address(addr, 'frame.supports');
    out.push({ where: addr, beam: id, z: r.frame[11], how });
  }
  return out;
}

/**
 * The supports step: the supports said in "frame": { "supports" } (null where none are: the frame then stands on its
 * feet, else its lowest beam ends), and its feet.
 * @param {object} set frameSetting's @param {Map<string, object>} beams frameBeams'
 * @returns {{ supports: object[] | null, feet: object[] }}
 */
export function frameSupports(set, beams) {
  const feet = footItemsOf(set, beams);
  return { supports: set.opts.supports != null ? saidSupports(set, beams, set.opts.supports) : null, feet };
}

/**
 * The joins step: each join between two beams of the frame, a's end ("a" or "b") at its place along b (its end, or
 * its distance from b's end a), with the join's spring. The frame package leaves out a beam no support holds.
 * @param {object} set frameSetting's @param {Map<string, object>} beams frameBeams'
 * @returns {object[]} each join as given, with beams, end, at and stiffness
 */
export function frameJoins(set, beams) {
  const out = [];
  for (const j of set.s.joins || []) {
    const [ai, bi] = j.items,
      A = beams.get(ai),
      B = beams.get(bi);
    if (!A || !B) continue;
    const at = j.model.b.end != null ? (j.model.b.end === 'a' ? 0 : B.L) : j.model.b.distance;
    out.push({ ...j, beams: [ai, bi], end: j.end[0], at, stiffness: j.model.stiffness });
  }
  return out;
}

/**
 * Whether an assembly has a frame: a placed beam, and joins or something said of the frame in "frame" (parts held by
 * other means are none: fastened to a plate, a lone upright on a printed base). @param {object} s a built assembly
 */
export const isFrame = (s) =>
  !!s.motion &&
  s.objects.some((o) => o.beam && !o.unplaced) &&
  (!!s.joins?.length || ['supports', 'limit', 'points', 'rack', 'printed', 'size'].some((k) => s.a.frame?.[k] != null));

/**
 * The frame's input (@rulecad/frames/check's structuralModel) read from a built assembly, with the setting it was read in:
 * each pose with every item's place in it and each pushing joint's axis, so the frame package need not place them.
 * Null where the assembly has no frame (isFrame). Refused by name: the "frame" options as frameOptions refuses them,
 * frame.points or frame.supports that name no beam of the frame, or say neither pinned, fixed nor resting.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 * @returns {{ input: object, set: object, fb: object } | null}
 */
export function frameInputOf(s, helpers) {
  if (!isFrame(s)) return null;
  const set = frameSetting(s, helpers),
    fb = frameBeams(set),
    { beams, missing } = fb;
  const plainBeams = [...beams.values()];
  if (!beams.size) return { input: { beams: plainBeams, missing, down: set.down }, set, fb };
  const fp = framePoses(set, beams),
    fl = frameLoads(set, fb),
    sp = frameSupports(set, beams),
    joins = frameJoins(set, beams);
  // each pose's places, and the axis of each joint that pushes in it (a stall's at its stop)
  const pushing = [...new Map(fl.onJoints.map((x) => [x.joint.id, x.joint])).values()],
    axesAt = (W, js) => Object.fromEntries(js.map((j) => [j.id, axisOf(set.motion, W, j, helpers.mul)]));
  const poses = fp.poses.map((p) => {
    const W = helpers.placeItems(set.motion, p.values);
    return { ...p, places: W, axes: axesAt(W, pushing) };
  });
  const stalls = fl.stalls.map((x) => {
    const W = helpers.placeItems(set.motion, x.values);
    return { ...x, mount: mountIn(x.mount), motorMount: mountIn(x.motorMount), places: W, axes: axesAt(W, [x.joint]) };
  });
  const input = {
    down: set.down,
    beams: plainBeams,
    missing,
    joins,
    ...(sp.supports ? { supports: sp.supports } : {}),
    feet: sp.feet,
    items: fl.carried.map((c) => ({ ...c, mount: mountIn(c.mount) })),
    loads: fl.loads.map((l) => (l.beam ? { ...l, beam: l.beam.id } : { ...l, mount: mountIn(l.mount) })),
    panels: fl.sheets,
    points: fl.points,
    guides: fl.guides,
    poses,
    together: fp.together,
    onJoints: fl.onJoints.map((x) => ({ ...x, mount: mountIn(x.mount) })),
    stalls,
    rides: fl.rides,
    loose: fl.loose,
    unknown: fl.unknown,
  };
  return { input, set, fb };
}

/**
 * The frame of a built assembly as @rulecad/fea/frame's model, with what it rests on (@rulecad/frames/check's
 * structuralModel, on frameInputOf's input), and the items' places as drawn (worlds) and each joint's axis there (axisOf).
 * Null where the assembly has no frame; { beams, left, missing, empty: true } where no beam of it can be solved.
 * Refused by name as frameInputOf refuses.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 */
export function frameModelOf(s, helpers) {
  const read = frameInputOf(s, helpers);
  if (!read) return null;
  if (!read.fb.beams.size) {
    const { beams, left, missing } = read.fb;
    return { beams, left, missing, empty: true };
  }
  const fm = structuralModel(read.input),
    { set } = read;
  return { ...fm, worlds: set.worlds, axisOf: (j) => axisOf(s.motion, set.worlds, j, helpers.mul) };
}

/**
 * frame.solve, frame.deflection, frame.stress, frame.buckling, frame.tip, frame.rack and frame.frequency on a built
 * assembly (@rulecad/frames/check's frameChecks on frameModelOf's model), then the printed beams' coupons and
 * printability (frameprint.mjs) on the same solve. A refusal is said as frame.solve's fail.
 * @param {object} s a built assembly @param {Function} f the findings' sink
 * @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 * @returns {{ model: object, results: object[], pushes: object[], guideSag: Map<string, { sag: number, rigid: number,
 *   pose: string, restsOn: string, beam: string }> } | null} the solve, and each rail guide's beam sag (by the guide's
 *   id) for guideBudgetFindings and the task's error budget; null where the frame is not solved
 */
export function frameChecks(s, f, helpers) {
  let fm;
  try {
    fm = frameModelOf(s, helpers);
  } catch (e) {
    f('fail', `frame: ${e.message}`, 'frame: refused', { code: 'frame.solve' });
    return null;
  }
  if (!fm) return null;
  const solved = checkFrame(fm, f, fm.empty ? {} : frameCheckOptions(s));
  if (!solved) return null;
  const ctx = { ...solved.said, excitesOf };
  try {
    couponChecks(s, fm, f, ctx);
  } catch (e) {
    f('info', `the beam coupon's figures are not predicted: ${e.message}`, null, { code: 'beam.coupon' });
  }
  if (s.a.frame?.printed != null)
    try {
      printableCheck(s, fm, f, ctx);
    } catch (e) {
      f('info', `which beams can be printed is not found: ${e.message}`, null, { code: 'beam.printable' });
    }
  return { model: fm, results: solved.results, pushes: solved.pushes, guideSag: solved.guideSag };
}

/**
 * How a frame is racked (@rulecad/frames/check's rackOf), with the assembly's frame.rack and the task's accuracy:
 * frame.rack and the sizing's racking limit both read it. @param {object} s a built assembly @param {object} fm
 * frameModelOf's
 * @returns {{ F: number, loadFrom: string, top: string[], H: number, lim: { value: number, from: string } } | null}
 */
export function rackOf(s, fm) {
  return rackOfModel(fm, frameCheckOptions(s));
}

/**
 * frame.tip alone: the frame solved under its weight in each case (as frameChecks does), and whether it tips over on its
 * feet under that and under frame.rack's push, without the other checks. For a quick look over many sizes (the
 * create-rulecad sizes test). Null where there is no frame to solve; throws where it is not solved.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 * @returns {{ findings: import('../finding-type.mjs').Finding[], tip: object, rack: object | null } | null}
 */
export function frameTip(s, helpers) {
  const fm = frameModelOf(s, helpers);
  if (!fm || fm.empty) return null;
  const solved = solveAll(fm);
  if (solved.error) throw new Error(`the frame is not solved: ${solved.error}`);
  const rack = rackOf(s, fm),
    tip = tipOf(fm, solved.results, rack, sideways(fm.down)),
    findings = [];
  tipCheck(tip, rack, (level, text, card, extra = {}) => findings.push({ level, text, ...extra }));
  return { findings, tip, rack };
}

/**
 * What the machine shakes its frame at: each stepper drive's full-step rate at its working speed, and the task's moves
 * (a move ramping in t seconds shakes the frame at about 1/t).
 * @param {object} s a built assembly
 * @returns {{ kind: 'step' | 'move', what: string, Hz: number, from: string }[]}
 */
export function excitesOf(s) {
  const excites = [];
  for (const d of s.motion.drives ?? [])
    if (d.model?.stepAngle) {
      const rpm = workingSpeed(d.model, d.spec, d.supply),
        at = (rpm / 60) * (360 / d.model.stepAngle);
      excites.push({
        kind: 'step',
        what: `${d.id}'s full steps at ${n3(rpm, 1)} rpm`,
        Hz: at,
        from: d.spec.speed != null ? "the motor item's speed" : `the working speed of a ${d.model.name}`,
      });
    }
  if (s.task?.speed) {
    // (the acceleration the task is planned at, the figure cad check says and cad machine writes: the task's own, else
    // what its motors give, else frame.ramp)
    const planned = plannedAccel(s).accel,
      acc = planned ?? FRAME_CHECK.ramp.value,
      t = s.task.speed / acc;
    excites.push({
      kind: 'move',
      what: `the task's moves, ramping to ${n3(s.task.speed, 1)} mm/s in ${n3(t, 3)} s`,
      Hz: 1 / t,
      from:
        s.task.accel != null
          ? "the task's speed and accel"
          : planned != null
            ? "the task's speed and the acceleration its motors are planned at"
            : "the task's speed and frame.ramp",
    });
  }
  return excites;
}

/**
 * The frame's lowest mode for a check view (@rulecad/frames/check's frameMode), on a built assembly. Null where the
 * frame is refused, not solved or has no mode found.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers
 */
export function frameMode(s, helpers) {
  try {
    return modeOf(frameModelOf(s, helpers));
  } catch {
    return null;
  }
}

/**
 * The check view cad beams writes beside the sag: the frame's lowest mode, animated, from the front and the side, as
 * exports/<project>/<assembly>.frame-mode.svg, in the two views that hold its largest movement. Null where the frame is not solved.
 * @param {object} s a built assembly @returns {{ file: string, Hz: number, beam: string } | null}
 */
export function writeFrameMode(s) {
  const md = frameMode(s, { placeItems, jointValues, mul }),
    file = paths.exports(s.project, `${s.name}.frame-mode.svg`);
  removeOutput(file); // (never through a link: own-files.mjs)
  if (!md) return null;
  // the two views that hold the mode's largest movement, the one across the frame's larger extent first
  const move = [0, 1, 2].map((k) => md.lines.reduce((t, l) => t + Math.abs(l.da[k]) + Math.abs(l.db[k]), 0)),
    most = move.indexOf(Math.max(...move));
  const extent = [0, 1, 2].map(
    (k) =>
      Math.max(...md.lines.flatMap((l) => [l.a[k], l.b[k]])) - Math.min(...md.lines.flatMap((l) => [l.a[k], l.b[k]])),
  );
  const VIEWS = { front: [0, 2], side: [1, 2], top: [0, 1] },
    names = { front: 'from the front', side: 'from the side', top: 'from above' };
  const [v1, v2] = Object.keys(VIEWS)
    .filter((v) => VIEWS[v].includes(most))
    .sort((p, q) => extent[VIEWS[q].find((k) => k !== most)] - extent[VIEWS[p].find((k) => k !== most)]);
  const front = frameModeSvg(md, { view: v1, title: `${s.a.title || s.name}, ${names[v1]}` }),
    side = frameModeSvg(md, { view: v2, title: names[v2] });
  const h = (t) => Number(/height="(\d+)"/.exec(t)[1]),
    inner = (t) => t.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '');
  writeOutput(
    file,
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${h(front) + h(side)}" ` +
      `viewBox="0 0 640 ${h(front) + h(side)}" font-family="system-ui, sans-serif">\n` +
      `${inner(front)}\n<g transform="translate(0 ${h(front)})">${inner(side)}</g>\n</svg>\n`,
  );
  return { file, Hz: md.Hz, beam: md.beam };
}

/**
 * The frame's deflected shape for a check view (@rulecad/frames/check's frameShape), on a built assembly. Null where
 * the frame is refused or not solved.
 * @param {object} s a built assembly @param {{ placeItems: Function, jointValues: Function, mul: Function }} helpers @param {{ scale?: number }} [o]
 */
export function frameShape(s, helpers, o = {}) {
  let fm;
  try {
    fm = frameModelOf(s, helpers);
  } catch {
    return null;
  }
  return shapeOf(fm, o);
}

/**
 * The check view cad beams writes beside the beams' sheets: the frame's deflected shape seen from the front and from the
 * side, scaled and saying so, as exports/<project>/<assembly>.frame-sag.svg. Null where the frame is not solved.
 * @param {object} s a built assembly @returns {{ file: string, scale: number, most: number } | null}
 */
export function writeFrameShape(s) {
  const sh = frameShape(s, { placeItems, jointValues, mul }),
    file = paths.exports(s.project, `${s.name}.frame-sag.svg`);
  removeOutput(file); // (never through a link: own-files.mjs)
  if (!sh) return null;
  const front = frameShapeSvg(sh, { view: 'front', title: `${s.a.title || s.name}, from the front` }),
    side = frameShapeSvg(sh, { view: 'side', title: 'from the side' });
  const h = (t) => Number(/height="(\d+)"/.exec(t)[1]),
    inner = (t) => t.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '');
  writeOutput(
    file,
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${h(front) + h(side)}" ` +
      `viewBox="0 0 640 ${h(front) + h(side)}" font-family="system-ui, sans-serif">\n` +
      `${inner(front)}\n<g transform="translate(0 ${h(front)})">${inner(side)}</g>\n</svg>\n`,
  );
  return { file, scale: sh.scale, most: sh.most };
}
