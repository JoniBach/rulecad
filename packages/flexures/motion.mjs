// How a lamina moves: each joint's motion at a travel, every part's place and shape for a set of travels (a flexure
// drawn bent by its own shape), what may touch what, the followers solved (each gives as far as it must to clear what
// drives it), and a path walked from one set of travels to another in small steps: what jams, what runs into what. A
// stage of lamina() (mechanism.mjs says what the stages are): it adds these to the mechanism as its own functions,
// for every later stage to call.

import {
  AREA,
  TOUCH,
  NONE,
  MARCH,
  FINE,
  REFINE,
  rad,
  deg,
  I,
  mul,
  apply,
  shift,
  turn,
  intersect,
  grow,
  area,
  box,
  moved,
  collide,
} from './plane.mjs';
import { shares, split, fromOutlines, smooth } from './bent.mjs';

/**
 * The inverse of a plane transform [a, b, c, d, e, f] (x' = a x + b y + c, y' = d x + e y + f).
 * @param {number[]} m @returns {number[]}
 */
export function inverse(m) {
  const d = m[0] * m[4] - m[1] * m[3];
  return [m[4] / d, -m[1] / d, (m[1] * m[5] - m[4] * m[2]) / d, -m[3] / d, m[0] / d, (m[3] * m[2] - m[0] * m[5]) / d];
}

// How a joint moves its body at a travel q (mm or degrees)
function motionAt(j, q) {
  const m = j.motion;
  if (m.axis) {
    const d = m.drop ? m.drop(q) : 0,
      a = m.along || [0, 0];
    return shift([m.axis[0] * q + a[0] * d, m.axis[1] * q + a[1] * d]);
  }
  if (j.leafy) return turn(Math.asin(Math.max(-1, Math.min(1, q / m.leaf))), m.pivot); // a leaf's tip travel, as the pseudo-rigid-body angle
  return turn(rad(q), m.pivot);
}

// Every part's place for a set of travels; each flexure's points with their share of the motion, worked out once;
// and every part's shape for a set of travels (only those in `only`, when given)
function placing(mech) {
  const { parts, joints, parent, gap, spec } = mech;
  const places = (values) => {
    const out = { ground: I },
      of = (b) => {
        if (out[b]) return out[b];
        const jn = parent[b],
          j = joints[jn];
        return (out[b] = mul(of(j.from), motionAt(j, values[jn] || 0)));
      };
    for (const n of Object.keys(parts)) if (parts[n].kind === 'body') of(n);
    return out;
  };
  // Bending: each flexure's points with their share of the motion, worked out once
  const thinnest = Math.min(
    gap * 4,
    ...Object.values(joints).flatMap((j) => [j.params?.thickness ?? j.params?.neck ?? gap * 4].flat()),
  ); // (a curve's thickness is a list)
  const cell = spec.check?.cell ?? Math.max(0.02, thinnest / 4);
  const bendable = {};
  const bending = (n) => {
    if (bendable[n]) return bendable[n];
    const j = joints[n],
      shape = parts[n].shape,
      touch = (b) => intersect(shape, grow(parts[b].shape, TOUCH));
    const share = shares(shape, touch(j.from), touch(j.to), cell),
      outlines = split(shape, Math.max(cell * 4, 0.3));
    return (bendable[n] = outlines.map((o) => o.map((p) => [p, smooth(share(p))])));
  };
  const shapesAt = (values, only = null) => {
    const at = places(values),
      out = {};
    for (const [n, p] of Object.entries(parts)) {
      if (only && !only.has(n)) continue;
      if (p.kind !== 'flexure') {
        out[n] = moved(at[n], p.shape);
        continue;
      }
      const j = joints[n],
        q = values[n] || 0,
        base = at[j.from];
      if (!q && base === I) {
        out[n] = p.shape;
        continue;
      }
      out[n] = fromOutlines(bending(n).map((o) => o.map(([pt, w]) => apply(mul(base, motionAt(j, q * w)), pt))));
    }
    return out;
  };
  return { motionAt, places, thinnest, cell, shapesAt };
}

// What may touch what: a flexure its two bodies; nothing else. Which parts a joint carries; a pair a follower clears
// for itself; the pairs that run into each other in a set of shapes; and how far a joint may go at a strain
function touching(mech) {
  const { parts, joints, follows, slack, material } = mech;
  const names = Object.keys(parts),
    joined = (a, b) =>
      [a, b].some((x) => parts[x].kind === 'flexure' && [joints[x].from, joints[x].to].includes(x === a ? b : a));
  const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b]));
  const what = (n) => (parts[n]?.kind === 'flexure' ? `the ${n} flexure` : n === 'ground' ? 'the ground' : n);
  // Which parts a joint carries: its body, the bodies below it, and their flexures
  const carried = (jn) => {
    const out = new Set([joints[jn].to, jn]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const [n, j] of Object.entries(joints))
        if (out.has(j.from) && !out.has(n)) {
          out.add(n);
          out.add(j.to);
          grew = true;
        }
    }
    return out;
  };
  const carries = Object.fromEntries(Object.keys(joints).map((n) => [n, carried(n)]));
  // A pair a follower clears for itself (when it's free to give): the solve keeps them apart, so they aren't a clash
  const driven = (a, b, active = NONE) =>
    Object.entries(follows).some(
      ([n, fo]) =>
        !active.has(n) && ((carries[n].has(a) && fo.by.includes(b)) || (carries[n].has(b) && fo.by.includes(a))),
    );
  const clashes = (shapes, only = null, active = NONE) => {
    const out = [];
    for (const [a, b] of pairs) {
      if (joined(a, b) || driven(a, b, active) || (only && !(only.has(a) !== only.has(b)))) continue;
      const hit = collide(shapes[a], shapes[b], slack);
      if (hit) out.push({ a, b, at: hit });
    }
    return out;
  };
  // How far a joint's model lets it go at a strain (a model with no travel to ask, such as a bistable beam's, sets no limit)
  const travelAt = (j, strain, sign) => {
    const t = typeof j.model?.travel === 'function' ? j.model.travel(strain, sign) : Infinity;
    return j.turning ? deg(t) : t;
  };
  const limitOf = (n, sign) => travelAt(joints[n], material.strainLimit, sign); // (sign: the way it moves, for a flexure that isn't the same both ways)
  return { names, joined, pairs, what, carries, driven, clashes, travelAt, limitOf };
}

// ---- followers: each gives as far as it must to clear what drives it ----
function following(mech) {
  const { parts, joints, follows, carries, shapesAt, places, limitOf, gap } = mech;
  const blocked = (values, n) => {
    const fo = follows[n],
      sh = shapesAt(values, new Set([...carries[n], ...fo.by]));
    return [...carries[n]].some((p) => fo.by.some((b) => collide(sh[p], sh[b], 0))); // exact: a follower is solved to just touching, so its give is measured, not the slack
  };
  // One follower given as far as it must, from where its state put it: v and pushed are updated, and a follower
  // that would have to give past its limit is put in over
  const give = (n, fo, v, pushed, over) => {
    const g = fo.give ?? 1,
      from = g * (v[n] || 0); // where the state put it, either side: it gives on from there
    v[n] = g * from;
    if (!blocked(v, n)) return;
    const most = Math.min(limitOf(n, g), fo.most ?? Infinity),
      reach = Number.isFinite(most) ? most : gap * 100;
    // March out from where it is to the first place it clears (giving further can run it into something else), then
    // close in on it
    let lo = from,
      hi = null;
    for (let k = 1; k <= MARCH && hi == null; k++) {
      const at = from + ((reach - from) * k) / MARCH;
      if (blocked({ ...v, [n]: g * at }, n)) lo = at;
      else hi = at;
    }
    if (hi == null) {
      v[n] = g * reach;
      pushed[n] = reach - from;
      over.push(n);
      return;
    }
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (blocked({ ...v, [n]: g * mid }, n)) lo = mid;
      else hi = mid;
    }
    v[n] = g * hi;
    pushed[n] = hi - from;
  };
  const solve = (values, active = NONE) => {
    // v: every travel; pushed: how far each follower was pushed past where its state put it
    const v = { ...values },
      over = [],
      pushed = {};
    for (const [n, fo] of Object.entries(follows)) {
      pushed[n] = 0;
      if (active.has(n)) continue; // being moved: it drives, it doesn't give
      give(n, fo, v, pushed, over);
    }
    return { v, over, pushed };
  };
  // How far a part's corners move between two sets of travels: a push, or a give
  const corners = (n) => {
    const { lo, hi } = box(parts[n].shape);
    return [
      [lo[0], lo[1]],
      [hi[0], lo[1]],
      [lo[0], hi[1]],
      [hi[0], hi[1]],
    ];
  };
  const moveOf = (n, a, b) => {
    if (parts[n].kind === 'ground') return 0;
    const body = parts[n].kind === 'flexure' ? joints[n].to : n,
      pa = places(a)[body],
      pb = places(b)[body];
    return Math.max(...corners(body).map((p) => Math.hypot(...apply(pa, p).map((c, k) => c - apply(pb, p)[k]))));
  };
  // Where a follower meets what drives it (the middle of their overlap, grown by a gap), and how far a point on a body moves
  const contactOf = (values, n) => {
    const fo = follows[n],
      sh = shapesAt(values, new Set([...carries[n], ...fo.by]));
    for (const b of fo.by)
      for (const p of carries[n]) {
        const o = intersect(grow(sh[p], gap), sh[b]);
        if (area(o) > AREA) {
          const { lo, hi } = box(o);
          return { by: b, at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] };
        }
      }
    return null;
  };
  const pointStep = (n, a, b, pt) => {
    if (n === 'ground') return [0, 0];
    const body = parts[n].kind === 'flexure' ? joints[n].to : n,
      step = mul(places(b)[body], inverse(places(a)[body])),
      q = apply(step, pt);
    return [q[0] - pt[0], q[1] - pt[1]];
  };
  const pointMove = (n, a, b, pt) => Math.hypot(...pointStep(n, a, b, pt));
  return { blocked, solve, corners, moveOf, contactOf, inverse, pointStep, pointMove };
}

// A path from one set of travels to another, in steps no body moves more than a quarter of a mm in: what jams, what
// runs into what, how far the followers give. `used` counts how far each joint went, and how; the mechanism's
// reachedLast is where the last walk ended (a state as the sequence reaches it), and its walkRatio the most any
// follower gave for its push over the last walk (a contact that holds needs friction over its inverse)
function walking(mech) {
  const { parts, joints, follows, carries, solve, clashes, shapesAt, moveOf, contactOf, pointMove, pointStep } = mech;
  const used = {};
  const note = (v) => {
    for (const [k, q] of Object.entries(v)) {
      used[k] ??= { most: 0, signs: new Set() };
      if (Math.abs(q) > Math.abs(used[k].most)) used[k].most = q;
      if (q) used[k].signs.add(Math.sign(q));
    }
  };
  // Pushed further aside than the push could make it go, in a step: a face too steep, a jam
  const jam = (p, q, steep) => {
    for (const [fn, fo] of Object.entries(follows)) {
      if (q.pushed[fn] <= p.pushed[fn] + 1e-9) continue; // not pushed further (moved by its state, or springing back: fine)
      const g = fo.give ?? 1,
        asSet = { ...q.v, [fn]: q.v[fn] - g * (q.pushed[fn] - p.pushed[fn]) }; // where it would be with only the last push
      const c = contactOf(asSet, fn) ?? contactOf(p.v, fn); // (where what drives it has moved on and it hasn't given yet: a step from a hair clear meets it there)
      if (!c) continue;
      // the push: how far what drives it moves against what it hangs from (a pawl carried past a still sear is pushed as hard as one a sear moves into)
      const give = pointMove(joints[fn].to, asSet, q.v, c.at),
        by = pointStep(c.by, p.v, q.v, c.at),
        from = pointStep(joints[fn].from, p.v, q.v, c.at),
        push = Math.hypot(by[0] - from[0], by[1] - from[1]);
      if (give > FINE) mech.walkRatio = Math.max(mech.walkRatio, (give - FINE) / Math.max(push, 1e-9));
      if (give > FINE && give > steep * push + FINE) return { joint: fn, by: c.by, grip: push / give }; // grip: the least friction that jams it here
    }
    return null;
  };
  const walk = (a, b, { record = true, friction = mech.mu.pass } = {}) => {
    // record: count the travels it reaches as used (not for probes)
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])],
      at = (t) => Object.fromEntries(keys.map((x) => [x, (a[x] || 0) + ((b[x] || 0) - (a[x] || 0)) * t]));
    const active = new Set(keys.filter((x) => Math.abs((a[x] || 0) - (b[x] || 0)) > 1e-9)),
      steep = 1 / friction,
      solveAt = (t) => solve(at(t), active);
    const far = Math.max(
      0,
      ...Object.keys(parts)
        .filter((n) => parts[n].kind === 'body')
        .map((n) => moveOf(n, a, b)),
    );
    const count = Math.min(400, Math.max(mech.steps, Math.ceil(far / mech.stepMost)));
    let prev = solveAt(0),
      t0 = 0;
    mech.walkRatio = 0;
    for (let k = 1; k <= count; k++) {
      const t = k / count,
        now = solveAt(t),
        { v, over } = now;
      if (record) note(v);
      // A step that pushes a follower is looked at again in tenths, so a square face isn't taken for a ramp because
      // the step was coarse
      if (Object.keys(follows).some((fn) => now.pushed[fn] > prev.pushed[fn] + 1e-9)) {
        let p = prev;
        for (let s = 1; s <= REFINE; s++) {
          const ts = t0 + ((t - t0) * s) / REFINE,
            q = s === REFINE ? now : solveAt(ts),
            j = jam(p, q, steep);
          if (j) return { kind: 'jam', t: ts, ...j, v: q.v, last: p.v };
          p = q;
        }
      }
      if (over.length) return { kind: 'over', t, joint: over[0], v, last: prev.v };
      const hit = clashes(shapesAt(v), null, active)[0];
      if (hit)
        return {
          kind: 'hit',
          t,
          ...hit,
          v,
          last: prev.v,
          pushing: Object.keys(follows).find(
            (fn) => now.pushed[fn] > mech.slack && (carries[fn].has(hit.a) || carries[fn].has(hit.b)),
          ),
        };
      prev = now;
      t0 = t;
    }
    mech.reachedLast = prev.v;
    return null;
  };
  return { used, note, walk, reachedLast: null, walkRatio: 0 };
}

/**
 * How the mechanism moves, as functions of the mechanism for every later stage: motionAt, places and shapesAt (every
 * part's place and shape for a set of travels), cell (the grid flexures are bent on), what may touch what (joined,
 * pairs, carries, driven, clashes, what: a part's name in a finding), travelAt and limitOf (how far a joint may go),
 * the followers solved (solve, blocked, contactOf), how far things move (corners, moveOf, pointStep, pointMove,
 * inverse), and walk (a path from one set of travels to another), counting in `used` how far each joint went.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, laid out (layout.mjs)
 * @returns {object} the same mechanism
 */
export function moves(mech) {
  Object.assign(mech, placing(mech));
  Object.assign(mech, touching(mech));
  Object.assign(mech, following(mech));
  Object.assign(mech, walking(mech));
  return mech;
}
