// A belt guide's load, worked out once the assembly is built: the carriage and everything it carries, pushed at the
// carriage's acceleration (the guide's accel, else the task's, else BELT_DEFAULTS.accel). That force is a load on the
// drive's joint, so the motor's checks hold the motor to it through the belt's ratio (motor.torque, motor.speed), and
// the belt's stretch under it is a term of the error budget (task.mjs reads the joint's slide). Where the travel is not
// level, the belt also carries the weight's part along it all the time: belt.tension and the stretch read the two
// together (the motor's checks already have the weight, from the loads). Units: kg, mm/s², N.
//
// beltLoads returns what it works out and writes nothing on the assembly (issue #471): each check that needs the belt's
// push is handed it (motorChecks, guideFindings, taskChecks) or asks for it here (loadsOn), so the checks give the same
// findings in any order. The order rule: a belt's push is at the guide's or the task's own acceleration, or the
// default, never at the acceleration the motor checks plan (lib/loads.mjs plannedAccel), which itself counts the push.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { BELT_DEFAULTS, beltRub } from '@rulecad/frames';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { axisOf, beyond, partMasses, pointMasses } from './carried.mjs';
import { materialOf } from './list.mjs';

const G = 9.80665;
const invAt = (W, p) => {
  const q = [p[0] - W[3], p[1] - W[7], p[2] - W[11]];
  return [
    W[0] * q[0] + W[4] * q[1] + W[8] * q[2],
    W[1] * q[0] + W[5] * q[1] + W[9] * q[2],
    W[2] * q[0] + W[6] * q[1] + W[10] * q[2],
  ];
};

// An item's box in the belt's own frame (the face's: x along the beam from end a, y across, z over the face), from its
// drawn triangles, which are in the world at the motion's pose
function boxIn(W, parts) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (const t of p.triangles)
      for (const v of t) {
        const q = invAt(W, v);
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], q[k]);
          hi[k] = Math.max(hi[k], q[k]);
        }
      }
  return Number.isFinite(lo[0]) ? { lo, hi } : null;
}

const HELPERS = { placeItems, jointValues, mul };
// worked out once for each built assembly: what beltLoads gives depends only on the assembly as built
const known = new WeakMap();

/**
 * Each belt guide's carried mass and the force that pushes it: the loads on the drives' joints, each guide's figures
 * (what belt.tension and belt.rub say) and each joint's belt stretch under the push. Nothing is written on the assembly;
 * the same object comes back for the same assembly, so treat it as read only.
 * @param {object} s a built assembly
 * @param {{ placeItems: Function, jointValues: Function, mul: Function }} [helpers] @rulecad/model-link's, the default
 * @returns {{ loads: object[], guides: Map<string, object>, stretch: Map<string, { load: number, length: number }> }}
 */
export function beltLoads(s, helpers = HELPERS) {
  if (!known.has(s)) known.set(s, workOut(s, helpers));
  return known.get(s);
}

/**
 * The loads on an assembly's joints: those it declares ("loads") and each belt's push at its carriage.
 * @param {object} s a built assembly @param {ReturnType<typeof beltLoads>} [belts] beltLoads(s), when the caller has it
 * @returns {object[]}
 */
export const loadsOn = (s, belts = beltLoads(s)) => [...(s.motion?.loads ?? []), ...belts.loads];

function workOut(s, helpers) {
  const motion = s.motion,
    belts = (s.guides ?? []).filter((x) => x.kind === 'belt'),
    out = { loads: [], guides: new Map(), stretch: new Map() };
  if (!motion || !belts.length) return out;
  const ids = motion.items.map((x) => x[0]),
    worlds = helpers.placeItems(motion, helpers.jointValues(motion, motion.pose ?? undefined)),
    masses = pointMasses(s, partMasses(s, worlds, materialOf(s.project).density));
  const g = motion.gravity || [0, 0, -1],
    gn = Math.hypot(...g);
  for (const r of belts) {
    const j = motion.joints.find((x) => x.id === r.joints[0]);
    if (!j) continue;
    // the masses the motor checks count (lib/carried.mjs pointMasses): a mass declared at the tool is the task's
    // payload, counted once (the larger), so the belt and the motor carry the same
    let kg = 0,
      own = 0; // (the parts' own: the carriage, the clamp, what is drawn on them; the loads' masses the motor checks have)
    for (const q of masses)
      if (beyond(motion, j, q.item)) {
        kg += q.kg;
        if (q.kind === 'part') own += q.kg;
      }
    const accel = r.accel ?? s.task?.accel ?? BELT_DEFAULTS.accel.value,
      force = (kg * accel) / 1000;
    // the weight's part along the travel: kg × g × the cosine between the slide and gravity (0 on a level axis)
    const { Z } = axisOf(motion, worlds, j, helpers.mul),
      cos = (Z[0] * g[0] + Z[1] * g[1] + Z[2] * g[2]) / (Math.hypot(...Z) * gn),
      along = Math.abs(cos) > 1e-9 ? cos : 0,
      weight = kg * G * Math.abs(along);
    const fig = {
      carried: kg,
      accelUsed: accel,
      accelFrom: r.accel != null ? 'the guide' : s.task?.accel != null ? 'the task' : 'BELT_DEFAULTS.accel',
      force,
      weight,
    };
    out.guides.set(r.id, fig);
    // the push, either way along the travel (motors.mjs adds it in the worse direction); off level, the parts' own weight
    // along it too, signed as gravity's (the declared loads' weight the motor checks read from their masses)
    out.loads.push(
      { joint: j.id, value: force, note: `${r.id}: ${(kg * 1000).toFixed(0)} g pushed at ${accel} mm/s²`, belt: r.id },
      ...(along && own
        ? [
            {
              joint: j.id,
              value: own * G * along,
              note: `${r.id}: the carriage's own ${(own * 1000).toFixed(0)} g along the travel`,
              beltWeight: r.id,
            },
          ]
        : []),
    );
    if (j.slide?.stretch) out.stretch.set(j.id, { load: force + weight, length: r.layout.span });
    // what else the carriage carries, by its box: held against the belt's runs through the travel (belt.rub), as the
    // beam, the rail, the carriage and the clamp are
    const kb = ids.indexOf(r.items.belt),
      kc = ids.indexOf(r.carriage),
      mine = new Set([r.carriage, r.items.clamp, r.items.belt]),
      partsOf = (id) => s.parts.filter((p) => p.item === id && p.role !== 'support' && p.triangles?.length);
    const cbox = kb >= 0 && kc >= 0 ? boxIn(worlds[kb], partsOf(r.carriage)) : null;
    if (!cbox) continue;
    const xc = (cbox.lo[0] + cbox.hi[0]) / 2,
      carried = [];
    ids.forEach((id, k) => {
      if (mine.has(id) || !beyond(motion, j, k)) return;
      const b = boxIn(worlds[kb], partsOf(id));
      if (b) carried.push({ part: id, lo: [b.lo[0] - xc, b.lo[1], b.lo[2]], hi: [b.hi[0] - xc, b.hi[1], b.hi[2]] });
    });
    if (carried.length)
      Object.assign(fig, { rub: beltRub(r.layout, { carried }), carriedParts: carried.map((x) => x.part) });
  }
  return out;
}
