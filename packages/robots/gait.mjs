// Legs and gaits: a leg is a chain from the body to a foot, in stance (the foot on the ground, the body carried over it) or
// in swing (the foot lifted and carried forward). A gait is the legs' timing, as a duty factor and a phase each; through
// its cycle, the support polygon against the centre of mass, the load each stance foot takes, the torques that follow.
// Statics only: a quasi-static gait, where the body moves slowly enough that its own acceleration doesn't count.
import { chain, fk, ik, jacobian, refusal } from './kinematics.mjs';

const num = Number.isFinite,
  G = 9.80665;

/** Duty factors and phases of the patterns the package knows, for legs given front left, front right, back left, back right
 * (a tripod: three each side, alternating). The phase is a share of the cycle. */
export const PATTERNS = {
  crawl: {
    duty: 0.8,
    phase: [0.5, 0, 0.75, 0.25],
    legs: 4,
    note: 'one foot at a time, each hind foot before the front one on its side: back left, front left, back right, front right',
    surge: 0.25,
  },
  walk: { duty: 0.65, phase: [0.5, 0, 0.75, 0.25], legs: 4, note: 'a crawl with less overlap', surge: 0.25 },
  trot: { duty: 0.5, phase: [0, 0.5, 0.5, 0], legs: 4, note: 'diagonals together' },
  tripod: { duty: 0.5, phase: [0, 0.5, 0, 0.5, 0, 0.5], legs: 6, note: 'three feet up, three down' },
};

/**
 * A two-joint leg, hip and knee both turning about y, swinging in the x-z plane below its hip; a straight-down leg is at
 * hip 90°, knee 0°. As a chain, with the foot as its tool.
 * @param {string} name @param {{ at: number[], upper: number, lower: number, hip?: [number, number], knee?: [number, number] }} o
 *   at: the hip in the body's frame, mm; hip and knee: limits, degrees
 */
export function leg(name, { at, upper, lower, hip = [0, 180], knee = [-150, 0] } = {}) {
  if (typeof name !== 'string' || !name) throw refusal('leg.name', `leg: give it a name (got ${JSON.stringify(name)})`);
  if (!Array.isArray(at) || at.length !== 3 || !at.every(num))
    throw refusal('leg.at', `leg ${name}: at is the hip in the body's frame, [x, y, z] (got ${JSON.stringify(at)})`);
  for (const [k, v] of [
    ['upper', upper],
    ['lower', lower],
  ])
    if (!num(v) || !(v > 0))
      throw refusal('leg.size', `leg ${name}: ${k} is a length above 0 mm (got ${JSON.stringify(v)})`);
  const c = chain({
    joints: [
      { name: `${name}.hip`, type: 'revolute', origin: at, axis: [0, 1, 0], limits: hip },
      { name: `${name}.knee`, type: 'revolute', origin: [upper, 0, 0], axis: [0, 1, 0], limits: knee },
    ],
    tool: [lower, 0, 0],
  });
  return { name, chain: c, at: [...at], upper, lower };
}

const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const lo = [],
    hi = [];
  for (const x of p) {
    while (lo.length >= 2 && cross2(lo.at(-2), lo.at(-1), x) <= 0) lo.pop();
    lo.push(x);
  }
  for (const x of [...p].reverse()) {
    while (hi.length >= 2 && cross2(hi.at(-2), hi.at(-1), x) <= 0) hi.pop();
    hi.push(x);
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
/**
 * How far a point is inside the support polygon, mm: below 0, outside it. Two feet make a line and no area: at best 0.
 * @param {number[][]} feet [x, y] @param {number[]} com [x, y] @returns {number}
 */
export function stabilityMargin(feet, com) {
  if (feet.length < 2) return -Infinity;
  const distTo = (a, b) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return (dx * (com[1] - a[1]) - dy * (com[0] - a[0])) / l;
  };
  const P = hull(feet);
  if (P.length < 3) {
    const [a, b] = [P[0], P.at(-1)],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l2 = dx * dx + dy * dy || 1,
      t = Math.max(0, Math.min(1, ((com[0] - a[0]) * dx + (com[1] - a[1]) * dy) / l2));
    return -Math.hypot(com[0] - a[0] - t * dx, com[1] - a[1] - t * dy);
  }
  let m = Infinity;
  for (let i = 0; i < P.length; i++) m = Math.min(m, distTo(P[i], P[(i + 1) % P.length]));
  return m;
}

/**
 * The vertical load on each stance foot: balances the weight and its moments, spread as evenly as balance allows, and
 * never below zero, since a foot can push on the ground but not pull. On three feet the answer is the only one; on four or
 * more it is an assumption: the stance is statically indeterminate (how the weight is shared hangs on how stiff each leg
 * is and how level the ground), and this takes the most even share, least squares, with no foot pulling. A foot whose
 * even share would go below zero carries nothing and the rest are solved again. On two feet the lever rule along the
 * line between them. With the centre of mass outside the feet no share holds the moment: the weight goes on the
 * nearest edge (or foot), the one the body tips about.
 * @param {number[][]} feet [x, y] @param {number[]} com [x, y] @param {number} weight N @returns {number[]} N, up on each foot
 */
export function footLoads(feet, com, weight) {
  const n = feet.length;
  if (!n) return [];
  if (n === 1) return [weight];
  if (n === 2) return lever(feet[0], feet[1], com, weight);
  // The least-squares share with no load below zero: at the best one the feet that carry something take the
  // least-norm share among themselves, so it is the least-norm share, all at or above zero and in balance, of some set
  // of the feet. A few legs make few sets: try each, three feet or more (a set of two balances only on its line).
  const span = Math.max(1, ...feet.flat().map(Math.abs), ...com.slice(0, 2).map(Math.abs)),
    tol = 1e-6 * Math.abs(weight) * span;
  let best = null,
    bestNorm = Infinity;
  const sets = n <= 12 ? subsets(n) : [[...Array(n).keys()]];
  for (const set of sets) {
    const f = leastNorm(
      set.map((k) => feet[k]),
      com,
      weight,
    );
    if (f.some((x) => x < -tol)) continue;
    const p = set.map((k) => feet[k]),
      sum = f.reduce((t, x) => t + x, 0),
      mx = f.reduce((t, x, k) => t + x * p[k][0], 0),
      my = f.reduce((t, x, k) => t + x * p[k][1], 0);
    if (
      Math.abs(sum - weight) > tol ||
      Math.abs(mx - weight * com[0]) > tol * span ||
      Math.abs(my - weight * com[1]) > tol * span
    )
      continue;
    const norm = f.reduce((t, x) => t + x * x, 0);
    if (norm < bestNorm) {
      bestNorm = norm;
      best = feet.map(() => 0);
      set.forEach((k, j) => (best[k] = Math.max(0, f[j])));
    }
  }
  if (best) return best;
  // Outside the feet: the nearest edge of the support polygon carries it all, by the lever rule held to its ends
  const P = hull(feet);
  let near = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length],
      d = -stabilityMargin([a, b], com);
    if (!near || d < near.d) near = { a, b, d };
  }
  const [la, lb] = lever(near.a, near.b, com, weight),
    out = feet.map(() => 0);
  out[feet.indexOf(near.a)] += la;
  out[feet.indexOf(near.b)] += lb;
  return out;
}
// The lever rule along the line from a to b, the centre of mass's place along it held between the two feet: a centre
// of mass off the line is a moment this doesn't hold; past an end, that foot takes it all
function lever(a, b, com, weight) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy || 1,
    u = Math.max(0, Math.min(1, ((com[0] - a[0]) * dx + (com[1] - a[1]) * dy) / l2));
  return [weight * (1 - u), weight * u];
}
// Every set of at least three of n feet, by index
function subsets(n) {
  const out = [];
  for (let m = 1; m < 1 << n; m++) {
    const set = [];
    for (let k = 0; k < n; k++) if (m & (1 << k)) set.push(k);
    if (set.length >= 3) out.push(set);
  }
  return out;
}
// The least-norm solution of A f = b, b the weight and its moments about x and y
function leastNorm(feet, com, weight) {
  const rows = [feet.map(() => 1), feet.map((p) => p[0]), feet.map((p) => p[1])],
    b = [weight, weight * com[0], weight * com[1]];
  const M = rows.map((r, i) => rows.map((s, j) => r.reduce((t, x, k) => t + x * s[k], 0) + (i === j ? 1e-9 : 0)));
  const y = solve3(M, b);
  return feet.map((_, k) => rows[0][k] * y[0] + rows[1][k] * y[1] + rows[2][k] * y[2]);
}
function solve3(A, b) {
  const n = 3,
    M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) continue;
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
  }
  return M.map((r, i) => (Math.abs(r[i]) < 1e-12 ? 0 : r[n] / r[i]));
}

/**
 * The torque at each joint of a leg for a force on its foot: J transposed. N and N m.
 * @param {object} c the leg's chain @param {number[]} q @param {number[]} force the ground's force on the foot, world axes, N
 * @returns {number[]} N m, a joint's torque that resists the load
 */
export function legTorques(c, q, force) {
  if (!Array.isArray(force) || force.length !== 3 || !force.every(num))
    throw refusal('leg.force', `legTorques: the force is three numbers, [x, y, z] in N (got ${JSON.stringify(force)})`);
  const J = jacobian(c, q);
  return J[0].map((_, i) => ((J[0][i] * force[0] + J[1][i] * force[1] + J[2][i] * force[2]) * (180 / Math.PI)) / 1000);
}

// A phase is a share of the cycle, from 0 up to (not including) 1
const isPhase = (x) => num(x) && x >= 0 && x < 1;

/** The options of gait(), checked: what would mislead is refused rather than taken. */
function gaitOptions(o) {
  if (!o || typeof o !== 'object')
    throw refusal('gait.input', 'gait: give { legs, pattern, stride, lift, height, period, mass }');
  const { legs, stride, lift, height, period, mass, com = [0, 0, 0], steps = 48 } = o;
  if (!Array.isArray(legs) || !legs.length || legs.some((l) => !l?.chain))
    throw refusal('gait.legs', 'gait: legs is a list of leg()s');
  const p = typeof o.pattern === 'string' ? PATTERNS[o.pattern] : o.pattern;
  if (!p || typeof p !== 'object')
    throw refusal(
      'gait.pattern',
      `gait: no pattern "${o.pattern}" (${Object.keys(PATTERNS).join(', ')}, or { duty, phase })`,
    );
  if (!Array.isArray(p.phase))
    throw refusal('gait.pattern', 'gait: a pattern of your own is { duty, phase }, phase a share of the cycle per leg');
  if (p.phase.length !== legs.length)
    throw refusal('gait.pattern', `gait: the pattern has ${p.phase.length} phases, and there are ${legs.length} legs`);
  const off = p.phase.findIndex((x) => !isPhase(x));
  if (off >= 0)
    throw refusal(
      'gait.phase',
      `gait: leg ${legs[off].name ?? off + 1}'s phase is a share of the cycle, from 0 up to but not including 1 (got ${JSON.stringify(p.phase[off])})`,
    );
  if (!(p.duty > 0 && p.duty <= 1)) throw refusal('gait.duty', `gait: duty is above 0 and at most 1 (got ${p.duty})`);
  for (const [k, v] of [
    ['stride', stride],
    ['lift', lift],
    ['height', height],
    ['period', period],
    ['mass', mass],
  ])
    if (!num(v) || !(v > 0)) throw refusal(`gait.${k}`, `gait: ${k} is above 0 (got ${JSON.stringify(v)})`);
  if (!Number.isInteger(steps) || steps < 1)
    throw refusal('gait.steps', `gait: steps is a whole number of frames, 1 or more (got ${JSON.stringify(steps)})`);
  // Friction was taken and never used: no check reads it, so it is refused rather than seeming to guard against a slip
  if ('friction' in o)
    throw refusal(
      'gait.friction',
      "gait: friction isn't checked (nothing here tells whether a foot slips), so it is not an option: leave it out",
    );
  return { legs, p, stride, lift, height, period, mass, com, steps };
}

// A leg that can't reach a foot: the gait stops there, failing
const reachFail = (frames, l, t, r) => ({
  ok: false,
  frames,
  summary: {},
  findings: [
    {
      level: 'fail',
      text: `leg ${l.name} can't reach its foot at ${(t * 100).toFixed(0)}% of the cycle: ${r.reason}${r.miss ? ` (${r.miss.toFixed(2)} mm short)` : ''}. A shorter stride or a lower body`,
      code: 'gait.reach',
      refs: { leg: l.name },
      values: { miss: r.miss ?? null, at: t },
    },
  ],
});

// The signed distance of the centre of mass from the line through two feet, and how far along it from the first
function sideOf(a, b, com) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy || 1;
  return {
    d: cross2(a, b, com) / Math.sqrt(l2),
    u: ((com[0] - a[0]) * dx + (com[1] - a[1]) * dy) / l2,
  };
}

/**
 * Balance through the cycle. Every frame on three feet or more is judged: its centre of mass inside its feet, or it
 * tips. A frame on two feet can't be statically balanced, but the body must at least come over its feet at some time
 * of the cycle: inside a polygon of three or more, or across the line between two (a trot rocks over each diagonal).
 * @returns {{ standing: boolean, stable: boolean, best: number, tip: { margin: number, at: number, feet: number } | null, never: boolean }}
 */
function balanceOf(frames, com, legs) {
  const down = (f) => f.feet.filter((e) => e.stance);
  let tip = null,
    best = -Infinity;
  for (const f of frames) {
    const n = down(f).length;
    if (n >= 3 && (!tip || f.margin < tip.margin)) tip = { margin: f.margin, at: f.t, feet: n };
    if (n >= 2) best = Math.max(best, f.margin);
  }
  // Between two frames on the same two feet, the centre of mass crossing their line is over them at that moment
  for (const [k, f] of frames.entries()) {
    const g = frames[(k + 1) % frames.length],
      a = down(f),
      b = down(g);
    if (a.length !== 2 || b.length !== 2 || a.some((e, i) => e.leg !== b[i].leg)) continue;
    const s = sideOf(a[0].foot, a[1].foot, com),
      e = sideOf(b[0].foot, b[1].foot, com),
      w = s.d === e.d ? 0 : s.d / (s.d - e.d),
      u = s.u + (e.u - s.u) * w;
    if (s.d * e.d <= 0 && u >= 0 && u <= 1) best = Math.max(best, 0);
  }
  const standing = frames.every((f) => down(f).length >= 3),
    tips = !!tip && tip.margin < -1e-6,
    never = legs.length > 1 && !tips && !(best >= -1e-6);
  return { standing, stable: !tips && !never, best, tip: tips ? tip : null, never, worst3: tip };
}

/**
 * How high the swinging legs keep off the ground: each leg's links, its joints and its foot, through the middle third of
 * its swing (the first and last thirds are where the foot leaves the ground and meets it again). A foot that lifts as
 * it should is at least sin 60° of the lift up there; a knee or shin can be lower than the foot.
 */
function clearanceOf(legs, frames, p, lift, height, footAt) {
  if (p.duty >= 1) return { clear: { least: null, lift, leg: null, point: null, at: null } };
  let least = null;
  for (const [i, l] of legs.entries()) {
    const ph = p.phase[i],
      sOf = (t) => (t + ph) % 1;
    // start each leg's solve from the frame nearest in its swing, so the knee stays the way it bends there
    let q = frames.at(-1).feet[i].q,
      near = Infinity;
    const first = p.duty + (1 - p.duty) / 3;
    for (const f of frames)
      if (!f.feet[i].stance && Math.abs(sOf(f.t) - first) < near) {
        near = Math.abs(sOf(f.t) - first);
        q = f.feet[i].q;
      }
    for (let j = 0; j <= 8; j++) {
      const s = p.duty + (1 - p.duty) * (1 / 3 + j / 24),
        t = (((s - ph) % 1) + 1) % 1,
        { foot } = footAt(l, s, t),
        r = ik(l.chain, foot, { start: q, tolerance: 1e-3, maxIterations: 200 });
      if (!r.ok) return { fail: reachFail(frames, l, t, r) };
      q = r.q;
      const k = fk(l.chain, q),
        pts = [...k.frames.map((x) => [x.name, x.at[2]]), ['foot', k.position[2]]];
      for (const [point, z] of pts)
        if (least == null || z + height < least.least) least = { least: z + height, lift, leg: l.name, point, at: t };
    }
  }
  return { clear: least };
}

/**
 * Run a gait through its cycle.
 * @param {{ legs: object[], pattern: string | { duty: number, phase: number[] }, stride: number, lift: number, height: number, period: number, mass: number, com?: number[], steps?: number, surge?: number }} o
 *   legs: from leg(), in the pattern's order; stride: how far a foot travels along x in stance, mm; lift: the foot's height in swing;
 *   height: body above the ground, mm; period: one cycle, s; mass: kg; com: the centre of mass in the body's frame;
 *   steps: frames in a cycle, a whole number from 1 (48); a phase is a share of the cycle, from 0 up to 1
 * @returns {{ ok: boolean, frames: object[], summary: object, findings: object[] }} summary.clearance is
 *   { least, lift, leg, point, at }: the lowest point of any swinging leg (a joint by its name, or 'foot') over the middle
 *   third of its swing, mm above the ground, against the lift asked; summary.best is how near the centre of mass comes
 *   to being over the feet, mm (0 or more: over them at some time of the cycle)
 */
export function gait(o) {
  const { legs, p, stride, lift, height, period, mass, com, steps } = gaitOptions(o);
  const weight = mass * G,
    frames = [],
    findings = [],
    surge = o.surge ?? (p.surge ?? 0) * stride;
  // The body surges forward when a hind foot swings and back when a front one does (a crawl's centre of mass, with no
  // side-to-side, would sit on the line between two feet)
  const gap = Math.max(0, 0.25 - (1 - p.duty)),
    shift = (t) => surge * Math.sin(4 * Math.PI * (t - gap / 2)); // through zero while all four feet are down
  const footAt = (l, s, t) => {
    // s in [0, 1): 0 to duty in stance, duty to 1 in swing; a neutral foot under the hip
    const x0 = l.at[0] - shift(t),
      y0 = l.at[1];
    if (s < p.duty) {
      const u = s / p.duty;
      return { stance: true, foot: [x0 + stride / 2 - stride * u, y0, -height] };
    }
    const u = (s - p.duty) / (1 - p.duty),
      arc = Math.sin(Math.PI * u) * lift;
    return { stance: false, foot: [x0 - stride / 2 + stride * u, y0, -height + arc] };
  };
  let lastQ = legs.map(() => null),
    worstMargin = Infinity,
    worstFrame = null;
  const torque = Object.fromEntries(legs.flatMap((l) => l.chain.names.map((n) => [n, 0])));
  for (let k = 0; k < steps; k++) {
    const t = k / steps,
      each = [];
    for (const [i, l] of legs.entries()) {
      const { stance, foot } = footAt(l, (t + p.phase[i]) % 1, t),
        r = ik(l.chain, foot, { ...(lastQ[i] ? { start: lastQ[i] } : {}), tolerance: 1e-3, maxIterations: 200 });
      if (!r.ok) return reachFail(frames, l, t, r);
      lastQ[i] = r.q;
      each.push({ leg: l.name, stance, foot, q: r.q });
    }
    const down = each.filter((e) => e.stance),
      pts = down.map((e) => e.foot.slice(0, 2)),
      margin = stabilityMargin(pts, com.slice(0, 2));
    const loads = footLoads(pts, com.slice(0, 2), weight);
    down.forEach((e, j) => {
      e.load = loads[j];
    });
    for (const e of down) {
      const l = legs.find((x) => x.name === e.leg),
        tau = legTorques(l.chain, e.q, [0, 0, e.load]);
      e.torque = tau;
      l.chain.names.forEach((n, i) => {
        torque[n] = Math.max(torque[n], Math.abs(tau[i]));
      });
    }
    if (margin < worstMargin) {
      worstMargin = margin;
      worstFrame = t;
    }
    frames.push({ t, time: t * period, margin, feet: each });
  }
  const { clear, fail } = clearanceOf(legs, frames, p, lift, height, footAt);
  if (fail) return fail;
  const b = balanceOf(frames, com.slice(0, 2), legs),
    { standing, stable } = b,
    kind = b.never
      ? 'not stable: its centre of mass is never over its feet'
      : standing
        ? stable
          ? 'statically stable'
          : 'not statically stable'
        : 'quasi-static: it rests on two feet';
  const worst = Object.entries(torque).sort((a, c) => c[1] - a[1])[0];
  const summary = {
    standing,
    stable,
    margin: worstMargin,
    at: worstFrame,
    best: b.best,
    torque,
    worst: { joint: worst[0], torque: worst[1] },
    kind,
    clearance: clear,
  };
  findings.push(stableFinding(b, legs, worstMargin, worstFrame));
  if (clear.least != null) findings.push(clearanceFinding(clear));
  findings.push({
    level: 'info',
    text: `the worst joint is ${worst[0]}, ${worst[1].toFixed(3)} N m, at a body of ${mass} kg`,
    code: 'gait.torque',
    values: { torque },
  });
  return { ok: !findings.some((x) => x.level === 'fail'), frames, summary, findings };
}

function stableFinding(b, legs, worstMargin, worstFrame) {
  const pc = (t) => (t * 100).toFixed(0);
  if (b.tip)
    return {
      level: 'fail',
      text: `the body tips: at ${pc(b.tip.at)}% of the cycle, on ${b.tip.feet} feet, its centre of mass is ${(-b.tip.margin).toFixed(1)} mm outside them. Move the centre of mass over the feet, or set them wider`,
      code: 'gait.stable',
      values: { margin: b.tip.margin, at: b.tip.at },
    };
  if (b.never && !Number.isFinite(b.best))
    return {
      level: 'fail',
      text: 'the body falls: at no time of the cycle are two feet or more on the ground together. Give each foot longer on the ground (a higher duty) or set the phases so that the feet overlap',
      code: 'gait.stable',
      values: { margin: null },
    };
  if (b.never)
    return {
      level: 'fail',
      text: `the body falls: its centre of mass is never over its feet, at best ${(-b.best).toFixed(1)} mm off them through the cycle. Move the centre of mass between the feet`,
      code: 'gait.stable',
      values: { margin: b.best },
    };
  if (b.standing)
    return {
      level: 'pass',
      text: `statically stable: the least margin is ${worstMargin.toFixed(1)} mm, at ${pc(worstFrame)}% of the cycle`,
      code: 'gait.stable',
      values: { margin: worstMargin, at: worstFrame },
    };
  if (legs.length === 1)
    return {
      level: 'info',
      text: 'one leg, on a stand: it steps but has nothing to balance',
      code: 'gait.stable',
      values: {},
    };
  return {
    level: 'info',
    text: `quasi-static: at times it rests on two feet${Number.isFinite(worstMargin) ? '' : ' or fewer'}, so its balance depends on moving, and is not static (${Number.isFinite(worstMargin) ? `the worst moment is ${Math.max(0, -worstMargin).toFixed(1)} mm off the support line` : 'at the worst moment one foot or none is down'}${b.worst3 ? `; on three feet or more, the least margin is ${b.worst3.margin.toFixed(1)} mm` : ''})`,
    code: 'gait.stable',
    values: { margin: worstMargin },
  };
}

function clearanceFinding(c) {
  const what = c.point === 'foot' ? `leg ${c.leg}'s foot` : `leg ${c.leg}'s joint ${c.point}`;
  return c.least < 0
    ? {
        level: 'fail',
        text: `${what} goes ${(-c.least).toFixed(1)} mm below the ground in the middle of its swing: the leg drags. A higher body, a shorter upper leg or a knee bent the other way keeps it up`,
        code: 'gait.clearance',
        refs: { leg: c.leg },
        values: { least: c.least, lift: c.lift, at: c.at },
      }
    : {
        level: 'pass',
        text: `in the middle of each swing the lowest point is ${what}, ${c.least.toFixed(1)} mm above the ground (the lift is ${c.lift} mm)`,
        code: 'gait.clearance',
        refs: { leg: c.leg },
        values: { least: c.least, lift: c.lift, at: c.at },
      };
}
