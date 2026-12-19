// A lamina's frames: the sequence drawn step by step for an animation, as the kinematic model plans it and, with the
// physics, as the beams solved it (the shot too), each flexure bent as it really bends; and the room every moving
// part needs in them, against the frame (checks.mjs). Stages of lamina() (mechanism.mjs says what the stages are).

import { FRAMES, I, apply, moved, all } from './plane.mjs';
import { shapeOf, equilibrium } from './beams.mjs';
import { bend } from './physics.mjs';
import { checksStage, kinematicRoom } from './checks.mjs';

const round3 = (a) => a.map((o) => o.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]));

/**
 * The frames as the kinematic model plans them: FRAMES a step of the sequence, from where the last step settled, the
 * followers solved in each, and the last state; each with every part's outline (rounded to a thousandth of a mm).
 * Adds the mechanism's `outline` (every part's outline for a set of travels) and fills its `frames`.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, its kinematics done (kinematics.mjs)
 * @returns {object} the same mechanism
 */
export function planFrames(mech) {
  const { seq, reached, solved, state, solve, shapesAt, frames } = mech;
  const outline = (v) =>
    Object.fromEntries(
      Object.entries(shapesAt(v)).map(([n, g]) => [n, g.map((o) => o.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]))]),
    );
  mech.outline = outline;
  for (let i = 0; i + 1 < seq.length; i++) {
    const a = reached[seq[i]] ?? state(seq[i]),
      said = state(seq[i]),
      b = { ...state(seq[i + 1]) };
    for (const k of Object.keys(b)) if (said[k] === b[k] && a[k] != null) b[k] = a[k];
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])],
      active = new Set(keys.filter((x) => Math.abs((a[x] || 0) - (b[x] || 0)) > 1e-9)); // followers solved per frame
    for (let k = 0; k < FRAMES; k++) {
      const t = k / FRAMES,
        v = solve(Object.fromEntries(keys.map((x) => [x, (a[x] || 0) + ((b[x] || 0) - (a[x] || 0)) * t])), active).v;
      frames.push({ from: seq[i], to: seq[i + 1], t, v, parts: outline(v) });
    }
  }
  if (seq.length)
    frames.push({
      from: seq[seq.length - 1],
      to: seq[seq.length - 1],
      t: 0,
      v: solved[seq[seq.length - 1]],
      parts: outline(solved[seq[seq.length - 1]]),
    });
  return mech;
}

// A body's place in a solved state q (the beams' degrees of freedom), as a plane transform
function poseOf({ parts, sim }) {
  return (n, q) => {
    if (parts[n].kind === 'ground') return I;
    const d = sim.sys.body[n].dof,
      c = sim.centre[n],
      cs = Math.cos(q[d + 2]),
      sn = Math.sin(q[d + 2]);
    return [cs, -sn, c[0] + q[d] - cs * c[0] + sn * c[1], sn, cs, c[1] + q[d + 1] - sn * c[0] - cs * c[1]];
  };
}

// A flexure bent along its centrelines as the beams solved them (shape: the solve's lines and turns at q)
function bentFlexure({ joints, sim }, n, p, still, sh, poseT, q) {
  const j = joints[n],
    lines = Object.keys(sim.beamOf)
      .filter((b) => sim.beamOf[b] === n)
      .map((b) => ({
        rest: still.lines[b],
        now: sh.lines[b],
        turn: sh.turns[b],
        from: poseT(j.from, q),
        to: poseT(j.to, q),
      }));
  return round3(bend(p.shape, lines));
}

// How far a frame's bodies are from where they're meant to be (the kinematic model): a flood's first pass, solved
// without a frame, lets a body tip in its play, and its flexures fling about with it
function offPlanOf({ parts, reached, state, places, solve, corners }, poseT) {
  return (fr) => {
    const a = reached[fr.from] ?? state(fr.from),
      b = state(fr.to),
      keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    const at = places(
      solve(Object.fromEntries(keys.map((x) => [x, (a[x] || 0) + ((b[x] || 0) - (a[x] || 0)) * fr.t]))).v,
    );
    return Math.max(
      0,
      ...Object.keys(parts)
        .filter((n) => parts[n].kind === 'body')
        .map((n) =>
          Math.max(
            ...corners(n).map((c) => Math.hypot(...apply(poseT(n, fr.q), c).map((x, k) => x - apply(at[n], c)[k]))),
          ),
        ),
    );
  };
}

// Where everything is at a step of the shot (a state q): each body moved, each flexure bent, the loose parts flying
function firedPartsOf(mech, still, poseT) {
  const { parts, sim, spec } = mech;
  return (q) => ({
    ...Object.fromEntries(
      Object.entries(parts).map(([n, p]) => {
        if (p.kind !== 'flexure') return [n, round3(moved(poseT(n, q), p.shape))];
        return [n, bentFlexure(mech, n, p, still, shapeOf(sim.sys, Float64Array.from(q)), poseT, q)];
      }),
    ),
    ...Object.fromEntries(
      Object.keys(spec.free || {}).map((n) => {
        const d = sim.sys.body[n].dof,
          c = sim.centre[n],
          cs = Math.cos(q[d + 2]),
          sn = Math.sin(q[d + 2]);
        return [
          n,
          round3(
            moved(
              [cs, -sn, c[0] + q[d] - cs * c[0] + sn * c[1], sn, cs, c[1] + q[d + 1] - sn * c[0] - cs * c[1]],
              all(spec.free[n].shape),
            ),
          ),
        ];
      }),
    ),
  });
}

// The kinematic frames' flexures as they really bend: every body held where it's meant to be, the beams solved
// between them (the kinematic model only smears each flexure from its root to its tip: a folded spring isn't bent
// like that, and its room cut from that shape is the wrong room). Each solve starts from the last, in smaller steps
// where it doesn't settle
function bentAtOf(mech, still, poseT) {
  const { parts, sim, places } = mech;
  let last = new Float64Array(sim.sys.dofs),
    lastHeld = null;
  const heldAt = (v) => {
    const at = places(v),
      held = new Map();
    for (const [n, b] of Object.entries(sim.sys.body)) {
      if (b.fixed) continue;
      const M = at[n] ?? I,
        c = sim.centre[n],
        P = apply(M, c);
      held.set(b.dof, P[0] - c[0]);
      held.set(b.dof + 1, P[1] - c[1]);
      held.set(b.dof + 2, Math.atan2(M[3], M[0]));
    }
    return held;
  };
  return (v) => {
    const target = heldAt(v),
      from = lastHeld ?? new Map([...target.keys()].map((d) => [d, 0]));
    let r = equilibrium(sim.sys, { held: target, start: last, iterations: 80 });
    for (let k = 2; !r.converged && k <= 16; k *= 2) {
      let q = last;
      for (let i = 1; i <= k; i++)
        q = equilibrium(sim.sys, {
          held: new Map([...target].map(([d, x]) => [d, from.get(d) + (x - from.get(d)) * (i / k)])),
          start: q,
          iterations: 80,
        }).q;
      r = equilibrium(sim.sys, { held: target, start: q, iterations: 80 });
    }
    last = r.q;
    lastHeld = target;
    const sh = shapeOf(sim.sys, r.q);
    return {
      converged: r.converged,
      parts: Object.fromEntries(
        Object.entries(parts)
          .filter(([, p]) => p.kind === 'flexure')
          .map(([n, p]) => [n, bentFlexure(mech, n, p, still, sh, poseT, r.q)]),
      ),
    };
  };
}

/**
 * With the physics: the frames as the beams solved them (each body where it went, each flexure bent along its
 * centreline, the shot's too) become the mechanism's `frames`, and the planned ones, their flexures bent as the beams
 * bend them between the bodies held where they're meant to be, its `planned`; a planned frame the beams didn't settle
 * in is said (lamina.room). Adds `physical` (the solved frames) and `shotParts` (every part at a step of the shot).
 * Nothing to do without a solve. @internal: a stage of lamina() (mechanism.mjs), not part of the package's public
 * names.
 * @param {object} mech the mechanism, its frames planned (planFrames) and its physics solved (behaviour.mjs)
 * @returns {object} the same mechanism
 */
export function beamFrames(mech) {
  const { sim, parts, spec, frames, f } = mech;
  if (!sim) return mech;
  // the frames as the beams solved them: each body where it went, each flexure bent along its centreline
  const still = shapeOf(sim.sys, new Float64Array(sim.sys.dofs));
  const poseT = poseOf(mech),
    offPlan = offPlanOf(mech, poseT);
  const physical = sim.frames
    .filter((fr, i, every) => fr.t === 0 || i % 2 === 0 || i === every.length - 1)
    .map((fr) => ({
      from: fr.from,
      to: fr.to,
      t: fr.t,
      off: offPlan(fr),
      forces: fr.forces,
      energy: fr.energy,
      strain: fr.strain,
      parts: Object.fromEntries(
        Object.entries(parts).map(([n, p]) => {
          if (p.kind !== 'flexure') return [n, round3(moved(poseT(n, fr.q), p.shape))];
          return [n, bentFlexure(mech, n, p, still, fr.shape, poseT, fr.q)];
        }),
      ),
    }));
  const firedParts = firedPartsOf(mech, still, poseT);
  if (sim.fire)
    for (const fr of sim.fire.frames)
      physical.push({
        from: `${spec.fire.from}, fired`,
        to: `${spec.fire.from}, fired`,
        t: fr.t,
        label: `fired, ${(fr.t * 1000).toFixed(1)} ms`,
        forces: fr.forces,
        energy: fr.energy,
        strain: fr.strain,
        speeds: sim.fire.speeds,
        parts: firedParts(fr.q),
      });
  const bentAt = bentAtOf(mech, still, poseT);
  let unsettled = 0;
  for (const fr of frames) {
    if (!fr.v) continue;
    const b = bentAt(fr.v);
    if (!b.converged) unsettled++;
    Object.assign(fr.parts, b.parts);
  }
  if (unsettled)
    f(
      'warn',
      `${unsettled} of the ${frames.length} planned frames' flexures didn't settle in the beam solver: their room may be wrong there`,
      'lamina.room',
    );
  mech.planned = [...frames]; // (the kinematic frames: where the bodies are meant to go, the flexures bent between them)
  frames.length = 0;
  frames.push(...physical);
  mech.physical = physical;
  mech.shotParts = firedParts;
  return mech;
}

/**
 * Room: in every frame, planned or as the physics moved it (the shot too), nothing that moves runs into the frame
 * deeper than half the gap (a flexure where it's anchored aside): a frame that fills a spring's room stops it; and the
 * frame's own checks (checks.mjs). With the physics off (or nothing to solve as beams), each flexure as the kinematic
 * model bends it, against the frame: what it finds is a warning, as that bend is an estimate.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, its frames made (planFrames, beamFrames) and its print built (print3d.mjs)
 * @returns {Promise<object>} the same mechanism
 */
export async function roomCheck(mech) {
  if (mech.sim) {
    mech.mark('print and frames');
    await checksStage(mech);
  } else if (mech.frames.length) {
    kinematicRoom(mech);
    mech.mark('room');
  }
  return mech;
}
