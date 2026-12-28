// The worst way the loads on a frame's joints can act, for each figure the frame check judges.
//
// A load on a joint (a force on a slide, a torque on a hinge, a belt's push, a motor's reaction) may act either way:
// nothing says which, and which way the joint's axis is written says nothing of it. So several may act in any mix of
// senses, and each figure has a mix of its own that makes it worst. The frame's statics are linear: a pose is solved
// once under its weights and once under each such load by itself, and every mix is a sum of those, each load's part
// taken as solved or turned round. No mix is solved for by itself, so the solves grow with the loads, not with the
// mixes (2 to the power of the loads).
//
// How each figure is bounded. In each case the figure given is that of a real mix, and no mix gives a worse one:
// - a sum of the solve's own figures (a place's sag, a beam's push along itself, a foot's load): the weights' part and
//   the size of each load's part, added up;
// - the worst along a beam (its sag, its stress): at each place that sum is a polynomial between the places where a
//   load's part changes its sign, so its largest value is at one of them, at an end, or where its slope is 0 (all of
//   them are tried, not a row of stations);
// - a beam's stress (|N|/A + |My|/Wy + |Mz|/Wz): it is the largest of eight plain sums, one for each choice of the
//   three signs, so the worst of each of the eight is found as above and the largest taken. The worst push along the
//   beam and the worst bending are not added up where no one mix gives both;
// - a join's moment, the length of (My, Mz): the mixes that can make a vector's length largest are those that send it
//   furthest along some direction. As the direction goes round, that mix changes only where a load's own vector lies
//   across it, so there are few of them, and each is tried;
// - the whole frame's buckling factor, which is not a sum: see worstMix.
//
// What may not be turned apart is frame.tip's rule (check-tip.mjs, which reads the groups below): a weight is never
// turned; a stalled motor's push and its reaction are a pair in a case of their own, with no other joint's load; and of
// the reactions one motor gives on several joints only one is taken, the worst, as they share its torque.
// Units: mm, N, N·mm, MPa.

/** @typedef {{ i: number, k: number }[]} Mix the loads that act, by their place in the list, each as solved (1) or turned round (-1) */

/**
 * The loads on joints in groups of which one acts at a time: each by itself, but the reactions of one motor together
 * (it gives its most torque to one of them, or shares it, so the worst it does is what the worst of them does alone).
 * @param {{ motor?: string }[]} ons @returns {number[][]} their places in the list
 */
export function oneAtATime(ons) {
  const by = new Map();
  ons.forEach((on, i) => {
    const key = on.motor ?? i;
    by.set(key, [...(by.get(key) ?? []), i]);
  });
  return [...by.values()];
}

/** How many mixes there are, each load acting one way or the other @param {number[][]} groups */
export const mixCount = (groups) => groups.reduce((n, g) => n * 2 * g.length, 1);

/** Every mix, the first with each load as solved @param {number[][]} groups @returns {Mix[]} */
export const everyMix = (groups) =>
  groups.reduce(
    (all, g) => all.flatMap((mix) => [1, -1].flatMap((k) => g.map((i) => [...mix, { i, k }]))),
    /** @type {Mix[]} */ ([[]]),
  );

// of each group, the load whose part is the largest, the way that adds to the sum
function furthest(parts, groups) {
  const mix = [];
  for (const g of groups) {
    let best = g[0];
    for (const i of g) if (Math.abs(parts[i]) > Math.abs(parts[best])) best = i;
    if (parts[best]) mix.push({ i: best, k: Math.sign(parts[best]) });
  }
  return mix;
}
/** A figure in one mix: the weights' part and each load's, its own way @param {number} base @param {number[]} parts @param {Mix} mix */
export const inMix = (base, parts, mix) => mix.reduce((t, { i, k }) => t + k * parts[i], base);

/**
 * The largest a sum gets in any mix, and the mix. @param {number} base the weights' part @param {number[]} parts each
 * load's @param {number[][]} groups @returns {{ value: number, mix: Mix }}
 */
export function worstSum(base, parts, groups) {
  const mix = furthest(parts, groups);
  return { value: inMix(base, parts, mix), mix };
}

// ---- polynomials, their coefficients from the constant up, in t from 0 to 1 along an element ----
const at = (c, t) => c.reduceRight((s, q) => s * t + q, 0);
const slope = (c) => c.slice(1).map((q, i) => q * (i + 1));
const plus = (a, b, k = 1) =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + k * (b[i] ?? 0));
const polyInMix = (base, parts, mix) => mix.reduce((t, { i, k }) => plus(t, parts[i], k), base);
// the most a polynomial can be anywhere on the element: no more than its coefficients' sizes added up
const atMost = (c) => c.reduce((t, q) => t + Math.abs(q), 0);

// where a polynomial crosses 0 strictly between a and b: between each two places its slope is 0 it crosses once or not
// at all, so each crossing is closed in on by halving
function crossings(c, a, b) {
  let n = c.length;
  while (n > 1 && c[n - 1] === 0) n--;
  if (n < 2) return [];
  if (n === 2) {
    const t = -c[0] / c[1];
    return t > a && t < b ? [t] : [];
  }
  const q = c.slice(0, n),
    cuts = [a, ...crossings(slope(q), a, b), b],
    out = [];
  for (let j = 0; j + 1 < cuts.length; j++) {
    let [lo, hi] = [cuts[j], cuts[j + 1]];
    const up = at(q, hi) > 0;
    if (j > 0 && at(q, lo) === 0) out.push(lo);
    if (at(q, lo) * at(q, hi) >= 0) continue;
    for (let mid = (lo + hi) / 2; mid > lo && mid < hi; mid = (lo + hi) / 2)
      if (at(q, mid) > 0 === up) hi = mid;
      else lo = mid;
    out.push(hi);
  }
  return out;
}

/**
 * The largest a sum of polynomials gets anywhere from a to b in any mix. Between the places where a load's part is 0 (or
 * where one of a motor's overtakes another) one mix is the worst throughout, and its sum is largest at an end or where
 * its slope is 0.
 * @param {number[]} base @param {number[][]} parts @param {number[][]} groups @param {number} [a] @param {number} [b]
 * @returns {{ value: number, t: number, mix: Mix }}
 */
export function worstAlong(base, parts, groups, a = 0, b = 1) {
  const cuts = [a, b];
  for (const g of groups)
    g.forEach((i, n) => {
      cuts.push(...crossings(parts[i], a, b));
      for (const j of g.slice(n + 1))
        for (const k of [1, -1]) cuts.push(...crossings(plus(parts[i], parts[j], k), a, b));
    });
  cuts.sort((p, q) => p - q);
  let best = null;
  for (let n = 0; n + 1 < cuts.length; n++) {
    const [lo, hi] = [cuts[n], cuts[n + 1]],
      mid = (lo + hi) / 2,
      mix = furthest(
        parts.map((c) => at(c, mid)),
        groups,
      ),
      sum = polyInMix(base, parts, mix);
    for (const t of [lo, ...crossings(slope(sum), lo, hi), hi]) {
      const value = at(sum, t);
      if (!best || value > best.value) best = { value, t, mix };
    }
  }
  return best;
}

// The polynomial through an element's stations: `values` at `along.x`, of this degree, in t = x / length. The solve
// gives eleven even stations (and others between them, passed over here), and its figures are polynomials along an
// element: a push along it to the first degree, a moment to the second, a movement to the fourth, so that many
// stations and one more give each exactly
const PICKED = { 1: [0, 10], 2: [0, 5, 10], 4: [0, 2, 5, 8, 10] };
function through(e, values, degree) {
  const ts = PICKED[degree].map((n) => n / 10),
    d = PICKED[degree].map((n) => values[e.along.x.indexOf((e.length * n) / 10)]);
  for (let k = 1; k <= degree; k++) for (let i = degree; i >= k; i--) d[i] = (d[i] - d[i - 1]) / (ts[i] - ts[i - k]);
  let c = [d[degree]];
  for (let i = degree - 1; i >= 0; i--) c = plus([d[i]], plus([0, ...c], c, -ts[i]));
  return c;
}

/**
 * A pose's solves, under its weights (`base`) and under each load on a joint by itself (`each`), as solved.
 * @typedef {{ base: any, each: any[] }} Solves
 */

/**
 * The most a beam moves down, from `from` to `to` mm along it, in any mix (or in the one given), its movement less a
 * straight line where `line` gives one for a solve (its value at a place along the beam).
 * @param {Solves} s @param {number[][]} groups
 * @param {{ beam: { id: string }, from: number, to: number, down: number[], line?: (res: any) => (z: number) => number, mix?: Mix }} o
 * @returns {{ sag: number, z: number, mix: Mix, parts: number[], base: number }} -Infinity where nothing of it is there
 */
export function worstSagAlong(s, groups, { beam, from, to, down, line, mix }) {
  const all = [s.base, ...s.each],
    lines = line ? all.map(line) : null;
  let best = { sag: -Infinity, z: from, mix: [], parts: [], base: 0 };
  s.base.elements.forEach((e, n) => {
    if (e.of !== beam.id) return;
    const z0 = e._from ?? 0,
      L = e.length,
      a = Math.max(0, (from - z0) / L),
      b = Math.min(1, (to - z0) / L);
    if (!(b > a)) return;
    const [base, ...parts] = all.map((res, j) => {
      const q = res.elements[n],
        c = through(
          q,
          q.along.d.map((d) => d[0] * down[0] + d[1] * down[1] + d[2] * down[2]),
          4,
        );
      if (!lines) return c;
      const h = lines[j](z0);
      return plus(c, [h, lines[j](z0 + L) - h], -1);
    });
    const w = mix ? worstAlong(polyInMix(base, parts, mix), [], [], a, b) : worstAlong(base, parts, groups, a, b);
    if (w.value > best.sag)
      best = {
        sag: w.value,
        z: z0 + w.t * L,
        mix: mix ?? w.mix,
        parts: parts.map((c) => at(c, w.t)),
        base: at(base, w.t),
      };
  });
  return best;
}

const SIGNS = [1, -1].flatMap((n) => [1, -1].flatMap((y) => [1, -1].map((z) => [n, y, z])));

/**
 * The largest stress in a beam in any mix: |N|/A + |My|/Wy + |Mz|/Wz along its elements, as @rulecad/fea/frame reads it.
 * @param {Solves} s @param {number[][]} groups @param {{ id: string, section: any }} beam
 * @returns {{ peak: number, bending: number, axial: number, x: number, mix: Mix, parts: number[], base: number, e: any } | null}
 *   the element (`e`) and the place along it (`x`), the largest bending part along it and the push's part there, all in
 *   that mix; null where the solve reads no stress in it
 */
export function worstStress(s, groups, { id, section: q }) {
  const over = [1 / q.A, 1 / (q.Wy ?? q.Iy / q.cz), 1 / (q.Wz ?? q.Iz / q.cy)];
  let best = null;
  s.base.elements.forEach((e, n) => {
    if (e.of !== id || !e.stress) return;
    // each solve's three parts of the stress: the push's, and the bending's about y and z
    const [base, ...parts] = [s.base, ...s.each].map((res) => {
      const el = res.elements[n];
      return [through(el, el.along.N, 1), through(el, el.along.My, 2), through(el, el.along.Mz, 2)].map((c, j) =>
        c.map((v) => v * over[j]),
      );
    });
    const sizeOf = (three) => three.reduce((t, c) => t + atMost(c), 0);
    if (best && sizeOf(base) + parts.reduce((t, p) => t + sizeOf(p), 0) <= best.peak) return;
    const signed = (three, signs) => signs.reduce((t, k, j) => plus(t, three[j], k), [0]);
    for (const signs of SIGNS) {
      const sums = parts.map((p) => signed(p, signs)),
        w = worstAlong(signed(base, signs), sums, groups);
      if (best && !(w.value > best.peak)) continue;
      best = {
        peak: w.value,
        t: w.t,
        x: w.t * e.length,
        mix: w.mix,
        parts: sums.map((c) => at(c, w.t)),
        base: at(signed(base, signs), w.t),
        e,
        three: [0, 1, 2].map((j) =>
          polyInMix(
            base[j],
            parts.map((p) => p[j]),
            w.mix,
          ),
        ),
      };
    }
  });
  if (!best) return null;
  const { three, t, ...w } = best,
    bends = SIGNS.filter(([n]) => n > 0).map(([, y, z]) =>
      worstAlong(plus(plus([0], three[1], y), three[2], z), [], []),
    );
  return { ...w, bending: Math.max(...bends.map((x) => x.value)), axial: at(three[0], t) };
}

/**
 * The longest a sum of vectors in a plane gets in any mix. @param {number[]} base @param {number[][]} parts
 * @param {number[][]} groups @returns {{ value: number, mix: Mix }}
 */
export function worstLength(base, parts, groups) {
  // the directions across which the mix that goes furthest changes: across a load's own vector, and where two of one
  // motor's go as far as each other
  const across = [];
  const turn = ([y, z]) => {
    if (y || z) across.push((Math.atan2(y, -z) + 2 * Math.PI) % Math.PI);
  };
  for (const g of groups)
    g.forEach((i, n) => {
      turn(parts[i]);
      for (const j of g.slice(n + 1)) for (const k of [1, -1]) turn(plus(parts[i], parts[j], k));
    });
  across.sort((p, q) => p - q);
  let best = { value: Math.hypot(...base), mix: /** @type {Mix} */ ([]) };
  across.forEach((a, n) => {
    const mid = (a + (across[n + 1] ?? across[0] + Math.PI)) / 2;
    for (const way of [mid, mid + Math.PI]) {
      const u = [Math.cos(way), Math.sin(way)],
        mix = furthest(
          parts.map((v) => v[0] * u[0] + v[1] * u[1]),
          groups,
        ),
        value = Math.hypot(...polyInMix(base, parts, mix));
      if (value > best.value) best = { value, mix };
    }
  });
  return best;
}

// how many buckling solves the search below may take: enough for every mix of six loads in the worst case (138)
const MOST_SOLVES = 150;
// how many mixes are each solved where a load by itself tips the frame over, so that no bound can be had from it: every
// mix of eight loads
const MOST_EVERY = 256;

/**
 * The worst mix of a figure that is not a sum: the whole frame's buckling, as `closeness`, 1 over its first buckling
 * factor (0 where nothing is squeezed, Infinity where it tips over before it buckles). The closeness is the largest, over
 * every shape the frame can take, of what its squeezed beams give in that shape over what its stiffness takes, and that
 * is a sum over the loads. So the closeness under two loads together is never more than their two closenesses added up,
 * and a mix of which some loads are settled can come to no more than its closeness so far and the larger of each other
 * load's two, by itself. The search settles the loads one at a time, always going on with the mix that could still come
 * to the most, and stops at the first that is settled in full: no other can pass it. With few mixes each is just solved.
 * So is each, up to MOST_EVERY, where a load by itself comes to Infinity: with no weight on the frame it tips it over (a
 * load up on a frame that hangs), though with the weights no mix may, and it bounds nothing.
 * @param {number[][]} groups @param {(mix: Mix) => { closeness: number }} under the figure with the weights and these
 *   loads @param {(i: number, k: number) => number} alone the closeness under one load by itself, with no weight
 * @param {number} [most] how many solves it may take
 * @returns {{ mix: Mix, closeness: number, bound: number, solves: number }} what `under` gave for the worst mix, the
 *   mix, and `bound`: the most any mix comes to (the closeness itself, but where the solves ran out before it was shown;
 *   Infinity where a load that bounds nothing was still unsettled then)
 */
export function worstMix(groups, under, alone, most = MOST_SOLVES) {
  let solves = 0;
  const solve = (mix) => (solves++, { ...under(mix), mix });
  const larger = (p, q) => (q.closeness > p.closeness ? q : p);
  const every = () => {
    const worst = everyMix(groups).map(solve).reduce(larger);
    return { ...worst, bound: worst.closeness, solves };
  };
  if (mixCount(groups) <= 8) return every();
  const each = groups
    .map((g) => {
      const ways = [1, -1].flatMap((k) => g.map((i) => ({ i, k, c: (solves++, alone(i, k)) })));
      return { ways, most: Math.max(...ways.map((w) => w.c)) };
    })
    .sort((p, q) => (q.most === p.most ? 0 : q.most - p.most));
  if (each[0].most === Infinity && mixCount(groups) <= MOST_EVERY) return every();
  const rest = (n) => each.slice(n).reduce((t, g) => t + g.most, 0),
    next = (x) => each[x.mix.length].ways.map(({ i, k }) => solve([...x.mix, { i, k }])),
    could = (x) => x.closeness + rest(x.mix.length),
    settled = (x) => x.mix.length === each.length;
  let open = [{ closeness: 0, mix: /** @type {Mix} */ ([]) }];
  open = next(open[0]);
  for (;;) {
    // (of two that could come to as much, the one with more loads settled)
    const x = open.reduce((p, q) =>
      could(q) > could(p) || (could(q) === could(p) && q.mix.length > p.mix.length) ? q : p,
    );
    if (settled(x)) return { ...x, bound: x.closeness, solves };
    if (solves >= most) {
      let end = x;
      while (!settled(end)) end = next(end).reduce(larger);
      const found = open.filter(settled).reduce(larger, end);
      return { ...found, bound: Math.max(could(x), found.closeness), solves };
    }
    open = [...open.filter((y) => y !== x), ...next(x)];
  }
}

// The share of a figure under which a load's part in it is rounding: its joint is not named with the case
const NAMED = 2e-5;

/**
 * The joints whose loads make a figure what it is in a mix, each once.
 * @param {{ joint: { id: string } }[]} ons @param {Mix} mix @param {number[]} parts each load's part, by its size
 * @param {number} base the weights' part @returns {string[]}
 */
export function jointsIn(ons, mix, parts, base) {
  const size = mix.reduce((t, { i }) => Math.max(t, Math.abs(parts[i])), Math.abs(base));
  return [
    ...new Set(
      mix
        .filter(({ i }) => Math.abs(parts[i]) > NAMED * size)
        .map(({ i }) => i)
        .sort((p, q) => p - q)
        .map((i) => ons[i].joint.id),
    ),
  ];
}

/**
 * A case in words: its pose, and the joints whose loads are each taken the worst way.
 * @param {string} pose @param {string[]} joints @param {string} does what that way does ("sags it most")
 */
export function mixSaid(pose, joints, does) {
  if (!joints.length) return pose;
  const many = joints.length > 1,
    list = many ? `${joints.slice(0, -1).join(', ')} and ${joints[joints.length - 1]}` : joints[0];
  return `${pose}, with the load${many ? 's' : ''} on ${list}${many ? ' each' : ''} the way that ${does}`;
}

/**
 * The largest of a figure that is a sum (a movement, a reaction) in a solved case: with loads on joints, in their worst
 * mix; without, as solved.
 * @param {{ case: { label: string }, spring: any, rigid: any, senses?: any }} r one of the check's `results`
 * @param {(res: any) => number} read the figure in one solve, linear in the loads
 * @param {{ rigid?: boolean, does?: string }} [o] rigid: with the joins rigid; does: what the worst way does, in words
 * @returns {{ value: number, pose: string, said: string, joints: string[], mix: Mix }}
 */
export function worstOf(r, read, { rigid = false, does = 'makes it largest' } = {}) {
  const which = rigid ? 'rigid' : 'spring';
  if (!r.senses) return { value: read(r[which]), pose: r.case.label, said: r.case.label, joints: [], mix: [] };
  const { ons, groups, pose } = r.senses,
    base = read(r.senses[which].base),
    parts = r.senses[which].each.map(read),
    w = worstSum(base, parts, groups),
    joints = jointsIn(ons, w.mix, parts, base);
  return { ...w, pose, said: mixSaid(pose, joints, does), joints };
}
