// What a joint carries: every mass beyond it (the parts as drawn, the bought parts by their rules, the loads the
// assembly declares, the task's payload) and the force and moment their weight puts on it. The motor checks
// (motor.torque, motor.holds, lib/motors.mjs), motor.accel, joint.moment and link.deflection (lib/loads.mjs) and the
// guides' carriage checks (lib/guides.mjs carriageChecks) all read this one list (pointMasses), so they cannot disagree
// about what a joint carries. It imports nothing of the kit's own, so all of them can import it without a loop.

const G = 9.80665; // m/s²
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale = (a, k) => a.map((x) => x * k),
  norm = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rowsAt = (W, p) =>
  [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
const invAt = (W, p) => {
  const q = [p[0] - W[3], p[1] - W[7], p[2] - W[11]];
  return [
    W[0] * q[0] + W[4] * q[1] + W[8] * q[2],
    W[1] * q[0] + W[5] * q[1] + W[9] * q[2],
    W[2] * q[0] + W[6] * q[1] + W[10] * q[2],
  ];
};

/**
 * A joint's axis in the world: its origin O and its direction Z, at one placing of the items.
 * @param {object} motion @param {number[][]} worlds each item's world matrix @param {object} j the joint
 * @param {Function} mul a 4×4 matrix product @returns {{ O: number[], Z: number[] }}
 */
export const axisOf = (motion, worlds, j, mul) => {
  const P = j.parent < 0 ? j.a : mul(worlds[j.parent], j.a);
  return { O: [P[3], P[7], P[11]], Z: [P[2], P[6], P[10]] };
};

/**
 * Whether an item moves with a joint: the joint is on its chain to the base.
 * @param {object} motion @param {object} j the joint @param {number} item the item's index @returns {boolean}
 */
export const beyond = (motion, j, item) => {
  const by = new Map(motion.joints.map((x) => [x.child, x]));
  for (let i = item, n = 0; i >= 0 && n < 99; n++) {
    const x = by.get(i);
    if (!x) return false;
    if (x === j) return true;
    i = x.parent;
  }
  return false;
};

// A mesh's volume and centroid: signed tetrahedra from the origin
function solidOf(tris) {
  let V = 0;
  const c = [0, 0, 0];
  for (const [a, b, d] of tris) {
    const v = dot(a, cross(b, d)) / 6;
    V += v;
    for (let k = 0; k < 3; k++) c[k] += (v * (a[k] + b[k] + d[k])) / 4;
  }
  return { volume: Math.abs(V), centroid: V ? c.map((x) => x / V) : [0, 0, 0] };
}

/**
 * Each moving thing's mass in kg and its centre in its item's frame: a printed part by its volume and the material's
 * density, a bought part (a motor, a bearing) by the mass its rules give, or none (known: false).
 * @param {object} s a built assembly @param {number[][]} W each item's world matrix as the parts were built
 * @param {number} density g/cm³ of the printed parts
 * @returns {{ item: number, id: string, kg: number, centre: number[], known: boolean }[]}
 */
export function partMasses(s, W, density) {
  const out = [];
  s.motion.items.forEach(([id], k) => {
    const parts = s.parts.filter((p) => p.item === id && p.role !== 'support');
    if (!parts.length) return;
    const o = s.objects.find((x) => x.id === id || String(x.id).startsWith(`${id}.`)),
      reference = parts.every((p) => p.role === 'reference');
    let total = 0,
      c = [0, 0, 0];
    for (const p of parts) {
      const q = solidOf(p.triangles);
      const kg = reference ? 0 : ((q.volume / 1000) * density) / 1000;
      total += kg;
      c = add(c, scale(q.centroid, kg || q.volume));
    }
    const weightSum = reference ? parts.reduce((t, p) => t + solidOf(p.triangles).volume, 0) : total;
    const bought = reference ? (o?.bought?.mass ?? null) : null;
    out.push({
      item: k,
      id,
      kg: reference ? (bought ?? 0) : total,
      centre: invAt(W[k], weightSum ? scale(c, 1 / weightSum) : c),
      known: !reference || bought != null,
    });
  });
  return out;
}

/**
 * Every mass the machine carries, as points on its items: the parts' own (partMasses), each declared load with a
 * "mass", and the task's payload (less what is declared at the tool already). Each says what it is, so a finding can
 * say what it counted.
 * @param {object} s a built assembly @param {ReturnType<typeof partMasses>} parts
 * @returns {{ item: number, kg: number, point: number[], kind: 'part' | 'load' | 'payload' }[]}
 */
export function pointMasses(s, parts) {
  const motion = s.motion,
    ids = motion.items.map((x) => x[0]),
    out = parts.map((m) => ({ item: m.item, kg: m.kg, point: m.centre, kind: 'part' }));
  for (const l of motion.loads || [])
    if (l.mass != null && !l.belt && l.frame) {
      const item = typeof l.item === 'number' ? l.item : ids.indexOf(l.item);
      if (item >= 0) out.push({ item, kg: l.mass, point: [l.frame[3], l.frame[7], l.frame[11]], kind: 'load' });
    }
  // the task's payload, at its tool; where the assembly also declares a mass at the tool itself (as the motor checks
  // asked before they counted the payload), that mass is taken to be the payload, so it is counted once: the larger
  if (s.task?.payload) {
    const item = ids.indexOf(s.task.item),
      atTool = out
        .filter((m) => m.kind === 'load' && m.item === item && Math.hypot(...sub(m.point, s.task.point)) < 1e-6)
        .reduce((t, m) => t + m.kg, 0),
      extra = s.task.payload - atTool;
    if (item >= 0 && extra > 1e-12) out.push({ item, kg: extra, point: s.task.point, kind: 'payload' });
  }
  return out;
}

/**
 * What a check of a joint, a link or a carriage counted, in words and figures: the parts' own mass, the declared loads'
 * and the task's payload, of the masses it keeps (pointMasses' list, so every such check says the same of one design).
 * @param {{ kg: number, kind: string }[]} masses pointMasses' list, or the part of it the check counted
 * @returns {{ text: string, values: { parts: number, loads: number, payload: number } }} kg each
 */
export function massesCounted(masses) {
  const kg = (kind) => masses.filter((m) => m.kind === kind).reduce((t, m) => t + m.kg, 0),
    parts = kg('part'),
    loads = kg('load'),
    payload = kg('payload'),
    grams = (x) => `${String(Number((x * 1000).toFixed(0)))} g`;
  const bits = [
    `the parts' own ${grams(parts)}`,
    ...(loads ? [`${grams(loads)} declared`] : []),
    ...(payload ? [`${grams(payload)} of payload`] : []),
  ];
  return { text: `counted: ${bits.join(', ')}`, values: { parts, loads, payload } };
}

/**
 * The weight of every mass beyond a joint, at one placing of the items: the force (N) and its moment about the joint's
 * origin (N m), split into what bears on the joint (axial and radial force, tipping moment) and what drives it (the
 * torque about its axis, the force along its slide).
 * @param {object} motion @param {{ item: number, kg: number, point: number[] }[]} masses points on items
 * @param {number[][]} worlds @param {object} j the joint @param {Function} mul
 */
export function loadAt(motion, masses, worlds, j, mul) {
  const { O, Z } = axisOf(motion, worlds, j, mul),
    g = motion.gravity || [0, 0, -1],
    dir = scale(g, 1 / norm(g));
  let F = [0, 0, 0],
    M = [0, 0, 0],
    carried = 0;
  for (const m of masses)
    if (beyond(motion, j, m.item)) {
      const f = scale(dir, m.kg * G);
      F = add(F, f);
      M = add(M, scale(cross(sub(rowsAt(worlds[m.item], m.point), O), f), 1 / 1000));
      carried += m.kg;
    }
  const along = dot(F, Z),
    radial = norm(sub(F, scale(Z, along))),
    torque = dot(M, Z),
    tipping = norm(sub(M, scale(Z, torque)));
  return { axial: Math.abs(along), along, radial, tipping, torque, carried, F, O, Z };
}

/**
 * What a joint's motor works against at one placing: N m about a revolute, N along a slide. The weight of every mass
 * beyond it, then the torques and forces the assembly declares on it and a belt's push at the carriage's acceleration.
 * Those say what the motor has to do, not which way, so each adds in the direction that makes it worse (on a vertical
 * axis, the weight plus 12 N, never the weight less it: a declared force never cancels the parts' own weight). The
 * carriage's own weight that lib/belts.mjs also declares (beltWeight) is left out: its parts are counted here already.
 * @param {object} motion @param {{ item: number, kg: number, point: number[] }[]} masses @param {object[]} loads the
 * declared loads (motion.loads) @param {number[][]} worlds @param {object} j @param {Function} mul @returns {number}
 */
export function driveLoadAt(motion, masses, loads, worlds, j, mul) {
  const L = loadAt(motion, masses, worlds, j, mul);
  let total = j.type === 'prismatic' ? L.along : L.torque,
    push = 0;
  for (const l of loads)
    if (l.joint !== j.id || l.beltWeight) continue;
    else push += Math.abs(l.value);
  return push ? total + (total < 0 ? -push : push) : total;
}

/**
 * What a joint's motor was checked against, in words and figures: the parts' own mass beyond it, the declared and
 * task masses, the declared torques or forces, and gravity's direction (down, -Z, when the assembly gives none).
 * @param {object} s a built assembly @param {{ item: number, kg: number, kind: string }[]} masses
 * @param {object[]} loads @param {object} j @returns {{ text: string, values: object }}
 */
export function countedFor(s, masses, loads, j) {
  const motion = s.motion;
  const kg = (kind) => masses.filter((m) => m.kind === kind && beyond(motion, j, m.item)).reduce((t, m) => t + m.kg, 0),
    parts = kg('part'),
    payload = kg('load') + kg('payload'),
    declared = loads.filter((l) => l.joint === j.id && !l.belt && !l.beltWeight).length,
    pushed = loads.some((l) => l.joint === j.id && l.belt),
    given = s.a?.gravity != null,
    g = motion.gravity || [0, 0, -1];
  const grams = (x) => `${String(Number((x * 1000).toFixed(0)))} g`;
  const bits = [
    `the parts' own ${grams(parts)}`,
    ...(payload ? [`${grams(payload)} of payload`] : []),
    ...(declared
      ? [`${declared} declared ${j.type === 'prismatic' ? 'force' : 'torque'}${declared > 1 ? 's' : ''}`]
      : []),
    ...(pushed ? [`the belt's push`] : []),
    given ? `gravity along [${g.join(', ')}]` : 'gravity down (-Z, as the assembly gives no "gravity")',
  ];
  return {
    text: `counted: ${bits.join(', ')}`,
    values: { parts, payload, declared, gravity: g, gravityGiven: given },
  };
}
