// A lamina as it would behave: its flexures as beams bending as far as they bend, its bodies touching, a hand driving,
// holding and letting go (physics.mjs). solvePhysics runs the solve (the slow stage, kept between builds); readPhysics
// says what it found: the force each step takes, where a latch lets go, whether everything comes home, whether a
// catch holds when let go of and bites, what a key's feel must be, the trip and the shot, the strain all the way, and
// any step the solver didn't settle. Stages of lamina() (mechanism.mjs says what the stages are).

import { simulate, systemOf } from './physics.mjs';
import { stage } from './cache.mjs';
import { deg, union, all } from './plane.mjs';
import { strainAndStops } from './strain.mjs';

/**
 * The physics solved, when it's on and there is a sequence: adds the mechanism's `sim` (null when off, or when nothing
 * has a centreline to solve as beams), `physicsInputs` (what the solve was made from, its key between builds),
 * `fixtures` (fixed shapes the physics sees but the print leaves out) and `handMost` (N, the most a hand pulls).
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, its kinematics done (kinematics.mjs)
 * @returns {Promise<object>} the same mechanism
 */
export async function solvePhysics(mech) {
  const { spec, parts, joints, material, height, gap, states, seq, places, f } = mech;
  mech.sim = null;
  mech.physicsInputs = null;
  // The fixtures' outline, kept apart from the printed frame's: the physics sees the two as one ground, so a push on a
  // fixture comes back from it as a push on the ground; the frame check tells the two apart by this outline
  mech.fixtures = spec.fixtures ? all(spec.fixtures) : null;
  mech.handMost = (typeof spec.physics === 'object' && spec.physics.force) || 50; // N: the most a hand pulls or pushes
  if (spec.physics === false || !seq.length) return mech;
  const o = typeof spec.physics === 'object' ? spec.physics : {};
  const loose = Object.fromEntries(
    Object.entries(spec.free || {}).map(([n, l]) => [n, { shape: all(l.shape), mass: l.mass }]),
  );
  const seen = mech.fixtures
    ? { ...parts, ground: { ...parts.ground, shape: union([parts.ground.shape, mech.fixtures]) } }
    : parts; // fixtures: fixed, in the physics, not in the print
  const model = {
    parts: seen,
    joints,
    material,
    height,
    gap,
    states,
    sequence: seq,
    holds: spec.holds,
    loose,
    grips: spec.grips,
    ...(spec.fire ? { fire: spec.fire } : {}),
  };
  // (the solve is the slow stage, kept between builds by what it's made from; the system it ran on is made afresh)
  mech.physicsInputs = { m: model, o };
  const S = systemOf(model),
    run = await stage('physics', mech.physicsInputs, () => {
      const { sys, centre, beamOf, ...rest } = simulate({ ...model, kinematic: places }, { ...o, system: S });
      return rest;
    });
  let sim = run.skipped ? run : { ...run, sys: S.sys, centre: S.centre, beamOf: S.beamOf };
  if (sim.skipped) {
    f(
      'info',
      `${sim.skipped.join(', ')}: no centreline to solve as beams (a notch, a cartwheel, a shape of your own), so how it behaves comes from the kinematic model only`,
      'lamina.physics',
    );
    sim = null;
  }
  mech.sim = sim;
  return mech;
}

// A joint's own value at q, in the units its states are set in (mm along a slide's axis, mm of a leaf's tip travel,
// degrees about a pivot): the body it moves as seen from the body it starts on, converted back through the joint's
// motion. The hand drives a body's centre (or its grip) along a straight line, which is not the joint's own travel: a
// leaf's tip swings on an arc, so its centre goes further than the tip travel the state sets (#532)
function ownValue(sim, j, q) {
  const pose = (name) => {
    const B = sim.sys.body[name];
    return !B || B.fixed ? [0, 0, 0] : [q[B.dof], q[B.dof + 1], q[B.dof + 2]];
  };
  const [fx, fy, ff] = pose(j.from),
    [tx, ty, tf] = pose(j.to),
    m = j.motion;
  // where the moved body's centre is, in the drawing's frame of the body it starts on
  const cf = sim.centre[j.from] ?? [0, 0],
    ct = sim.centre[j.to],
    rx = ct[0] + tx - cf[0] - fx,
    ry = ct[1] + ty - cf[1] - fy,
    c = Math.cos(ff),
    s = Math.sin(ff),
    p = [cf[0] + c * rx + s * ry, cf[1] - s * rx + c * ry];
  if (m.axis) return (p[0] - ct[0]) * m.axis[0] + (p[1] - ct[1]) * m.axis[1];
  // about a pivot: the turn of the centre about it, which is where the hand takes it (a leaf's body turns further
  // than its pseudo-rigid-body angle as the beam bends, so its own turn would overstate the tip travel); a body
  // centred on its pivot, by its own turn
  const a = [ct[0] - m.pivot[0], ct[1] - m.pivot[1]],
    b = [p[0] - m.pivot[0], p[1] - m.pivot[1]],
    th = Math.hypot(...a) > 1 ? Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) : tf - ff;
  return j.leafy ? Math.sin(th) * m.leaf : deg(th);
}

// The force each driven joint takes in a step (lamina.force), against what a hand can give
function forceFindings(mech, tr, i) {
  const { sim, joints, state, gap, handMost, f } = mech;
  // (where it set out from: the step before's end, or the first step's first frame)
  const before = i ? sim.transitions[i - 1].end : sim.frames.find((x) => x.from === tr.from && x.to === tr.to)?.q;
  for (const c of tr.curve) {
    // the travel as the states set it, in the joint's own units; how far the physics took it, read back through
    // the motion; and how far the hand's point went along its straight line (the force curve's millimetres)
    const j = joints[c.joint],
      peak = Math.max(...c.points.map(([, F]) => Math.abs(F))),
      line = Math.abs(c.points.at(-1)[0]),
      travel = Math.abs((state(tr.to)[c.joint] ?? 0) - (state(tr.from)[c.joint] ?? 0)),
      went = before ? Math.abs(ownValue(sim, j, tr.end) - ownValue(sim, j, before)) : null,
      unit = j.turning ? '°' : ' mm',
      short = went != null && Math.abs(went - travel) > Math.max(0.05 * travel, j.turning ? 0.5 : gap),
      own = j.leafy ? 'its tip' : j.turning ? 'its turn' : 'along its axis';
    f(
      peak <= handMost ? 'info' : 'fail',
      `${tr.from} to ${tr.to}: driving ${c.joint} ${+travel.toFixed(2)}${unit} (${own}${short ? `, though the physics took it ${+went.toFixed(2)}${unit}` : ''}; the hand moved ${+line.toFixed(2)} mm along its line) takes up to ${peak.toFixed(2)} N${peak <= handMost ? '' : `, more than a hand's ${handMost} N: it jams`}`,
      'lamina.force',
      {
        from: tr.from,
        to: tr.to,
        joint: c.joint,
        peak,
        travel,
        reached: went,
        unit: unit.trim(),
        line,
        curve: c.points,
      },
    );
  }
}

// Where a body is let go in a step, and how far it jumps (lamina.release)
function releaseFindings({ f }, tr) {
  const seen = new Set();
  for (const ev of tr.events) {
    if (seen.has(ev.body)) continue;
    seen.add(ev.body);
    const by = ev.hand
      .map((h) => `${h.joint} moved ${+Math.abs(h.travel).toFixed(2)} mm under ${Math.abs(h.force).toFixed(2)} N`)
      .join(', ');
    f(
      'info',
      `${tr.from} to ${tr.to}: ${ev.body} is let go ${Math.round(ev.t * 100)}% of the way${by ? `, with ${by}` : ''}, and jumps ${ev.jump.toFixed(1)} mm`,
      'lamina.release',
      { from: tr.from, to: tr.to, body: ev.body, t: ev.t, hand: ev.hand },
    );
  }
}

// Back to rest at the end of the sequence: does everything come home? (lamina.home)
function homeFinding({ sim, gap, f }, tr) {
  const away = Object.keys(sim.sys.body)
    .filter((b) => !sim.sys.body[b].fixed)
    .map((b) => {
      const d = sim.sys.body[b].dof;
      return [b, Math.hypot(tr.end[d], tr.end[d + 1])];
    })
    .filter(([, x]) => x > gap);
  f(
    away.length ? 'fail' : 'pass',
    away.length
      ? `back at rest, ${away.map(([b, x]) => `${b} is ${x.toFixed(2)} mm from where it started`).join(', ')}: it doesn't come home`
      : 'back at rest, everything is where it started',
    'lamina.home',
    { away },
  );
}

// The bite: which way the load on the catch pushes it, against the way it moves to let go. Leaning into the catch
// (pressed in), it holds by its shape; square, or leaning out, only friction holds it, and a printed face is slicker
// than any figure and a little twist walks it off. The normal force alone, so friction can't flatter it (lamina.bite)
function biteFinding(mech, tr, jn, by, b) {
  const { sim, spec, follows, carries, joints, solved, solve, state, pointStep, f } = mech;
  const fn = Object.keys(follows).find((x) => carries[x].has(by) || joints[x].to === by),
    last = sim.frames.filter((fr) => fr.from === tr.from && fr.to === tr.to).at(-1);
  const touches = fn
    ? (last?.forces || []).filter(
        (x) => x.kind === 'contact' && ((carries[fn].has(x.on) && x.by === b) || (x.on === b && carries[fn].has(x.by))),
      )
    : [];
  if (!touches.length) return;
  // every contact's normal force on the catch, against how that point moves as the catch lets go: the work they do on
  // it letting go, over the most they could (sin of the lean, summed over the contacts)
  const v = solved[tr.to] ?? solve(state(tr.to)).v,
    g = follows[fn].give ?? 1,
    small = joints[fn].turning ? 0.5 : 0.05;
  let work = 0,
    most = 0,
    total = 0;
  for (const t of touches) {
    const sgn = carries[fn].has(t.on) ? 1 : -1,
      F = [sgn * (t.force[0] - t.friction[0]), sgn * (t.force[1] - t.friction[1])],
      r = pointStep(joints[fn].to, v, { ...v, [fn]: (v[fn] || 0) + g * small }, t.at);
    work += F[0] * r[0] + F[1] * r[1];
    most += Math.hypot(...F) * Math.hypot(...r);
    total += Math.hypot(...F);
  }
  if (!(most > 1e-12)) return;
  const bite = deg(Math.asin(Math.max(-1, Math.min(1, -work / most)))),
    least = spec.check?.bite ?? 5,
    at = touches.sort((x, y) => Math.hypot(...y.force) - Math.hypot(...x.force))[0].at;
  f(
    bite >= least ? 'pass' : 'fail',
    `${tr.to}: the load on ${by} (${total.toFixed(1)} N, near (${at.map((x) => x.toFixed(1)).join(', ')})) ${bite >= 0 ? `presses it ${bite.toFixed(1)}° into the catch` : `pushes it ${(-bite).toFixed(1)}° towards letting go`}${bite >= least ? '' : `: under the ${least}° a printed catch needs, it holds by friction (or its own spring) alone, and slips. Lean the hooked face back so the pull draws ${by} into it, and let the finger lift it out`}`,
    'lamina.bite',
    { state: tr.to, joint: jn, catch: by, bite, at },
  );
}

// Into a state a catch holds: let go of, does it stay? (lamina.held), and does the load press it in? (the bite)
function heldFindings(mech, tr) {
  const { sim, spec, joints, places, state, f } = mech;
  for (const [jn, by] of spec.holds?.[tr.to] || []) {
    const b = joints[jn].to,
      d = sim.sys.body[b].dof,
      now = Math.hypot(tr.end[d], tr.end[d + 1]),
      T = places(state(tr.to))[b],
      c = sim.centre[b];
    const meant = Math.hypot(T[0] * c[0] + T[1] * c[1] + T[2] - c[0], T[3] * c[0] + T[4] * c[1] + T[5] - c[1]),
      kept = meant > 0 ? now / meant : 1;
    f(
      kept > 0.75 ? 'pass' : 'fail',
      `${tr.to}: let go of, ${b} ${kept > 0.75 ? `stays on ${by}, ${now.toFixed(2)} mm from rest${tr.holding?.[jn] != null ? `, which takes ${tr.holding[jn].toFixed(1)} N` : ''} (beams and contact, ${sim.friction ? `friction ${sim.friction}` : 'no friction'})` : `doesn't stay: it runs back to ${now.toFixed(2)} mm from rest, past ${by}`}`,
      'lamina.held',
      { state: tr.to, joint: jn, kept },
    );
    if (kept > 0.75) biteFinding(mech, tr, jn, by, b);
  }
}

// The click: the deepest fall from a peak before the force climbs back over it; the peak is that one (the tactile
// bump), or the highest when nothing falls
function clickOf(F) {
  let drop = 0,
    top = Math.max(...F);
  F.forEach((x, i) => {
    if (!(x > 0)) return;
    let low = x;
    for (let k = i + 1; k < F.length && F[k] <= x; k++) low = Math.min(low, F[k]);
    const d = (x - low) / x;
    if (d > drop) {
      drop = d;
      if (d > 0.05) top = x;
    }
  });
  return { drop, top };
}

// Requirements on the force curves: [{ step: 'from>to', joint, peak: [least, most], click: least share it drops after
// the peak, end: [least, most] }], in N: what a key's feel or a latch's push must be (lamina.requires)
function requiresFindings({ spec, sim, f }) {
  for (const req of spec.requires || []) {
    const [from, to] = req.step.split('>'),
      tr = sim.transitions.find((x) => x.from === from && x.to === to),
      c = tr?.curve.find((x) => !req.joint || x.joint === req.joint);
    if (!c) {
      f('fail', `${req.step}: no driven ${req.joint || 'joint'} to measure`, 'lamina.requires', { step: req.step });
      continue;
    }
    const F = c.points.map(([, x]) => Math.abs(x)),
      end = F.at(-1),
      { drop, top } = clickOf(F);
    const within = (x, [lo, hi]) => x >= lo - 1e-9 && x <= hi + 1e-9,
      said = [];
    if (req.peak)
      said.push([
        within(top, req.peak),
        `peaks at ${top.toFixed(2)} N${drop > 0.05 ? ' (its click)' : ''} (wanted ${req.peak[0]} to ${req.peak[1]})`,
      ]);
    if (req.click != null)
      said.push([
        drop >= req.click,
        `falls ${Math.round(drop * 100)}% after it (a click wants ${Math.round(req.click * 100)}% or more)`,
      ]);
    if (req.end)
      said.push([within(end, req.end), `ends at ${end.toFixed(2)} N (wanted ${req.end[0]} to ${req.end[1]})`]);
    f(
      said.every(([ok]) => ok) ? 'pass' : 'fail',
      `${req.step}: ${c.joint} ${said.map(([, t]) => t).join(', ')}`,
      'lamina.requires',
      { step: req.step, joint: c.joint, peak: top, drop, end },
    );
  }
}

// With the kinematics off: how far the physics moved each joint, as the kinematic model counts it, and each
// flexure's strain and stop from that
function physicsTravels(mech) {
  const { joints, sim, gap, note } = mech;
  for (const [jn, j] of Object.entries(joints)) {
    const d = sim.sys.body[j.to].dof;
    for (const fr of sim.frames) {
      const [dx, dy, phi] = [fr.q[d], fr.q[d + 1], fr.q[d + 2]],
        m = j.motion;
      const q = m.axis ? dx * m.axis[0] + dy * m.axis[1] : j.leafy ? Math.sin(phi) * m.leaf : deg(phi);
      if (Math.abs(q) > (j.turning ? 0.5 : gap)) note({ [jn]: q }); // a twitch isn't a travel
    }
  }
  strainAndStops(mech);
}

// Tripped: pulling the trigger let the catch go. How far and how hard the finger pulled, against what the catch held
function tripFinding({ sim, f }) {
  const t = sim.trip,
    h = t.hand[0],
    held = sim.transitions.find((x) => x.to === t.from)?.holding,
    most = held ? Math.max(...Object.values(held)) : null;
  if (h)
    f(
      'info',
      `${t.from} to ${t.to}: pulling ${h.joint} ${+Math.abs(h.travel).toFixed(2)} mm, at up to ${h.force.toFixed(2)} N, lets ${t.body} go${most ? `: the catch held ${most.toFixed(1)} N, ${(h.force / most).toFixed(2)} of it on the finger` : ''}${sim.friction ? ` (friction ${sim.friction})` : ' (no friction)'}`,
      'lamina.trip',
      { ...t, held: most },
    );
}

// What the shot says, for a disc that leaves: its speed and energy against what the springs stored and `most`, and
// where the rest of the stored energy is as it leaves
function shotText({ spec, sim }, fr, ex, { share, least, weak, ledger }) {
  const quick = Object.entries(fr.speeds)
    .filter(([b]) => b !== spec.fire.disc)
    .sort((a, b) => b[1] - a[1])[0];
  const rest =
    ex && weak
      ? Object.entries(ex.kinetic || {})
          .filter(([, e]) => e > 0.01 * fr.stored)
          .sort((a, b) => b[1] - a[1])
          .map(([b, e]) => `${b} still moving with ${(e * 1000).toFixed(1)} mJ`)
      : [];
  const pressed =
    ex && weak && ex.contacts > 0.01 * fr.stored
      ? `${(ex.contacts * 1000).toFixed(1)} mJ held where parts are pressed into what they hit`
      : null;
  return (
    (ex && weak
      ? `fired from ${spec.fire.from}: ${spec.fire.disc} leaves at ${ex.speed.toFixed(1)} m/s with ${(ex.energy * 1000).toFixed(1)} mJ, ${Math.round(share * 100)}% of the ${(fr.stored * 1000).toFixed(1)} mJ stored, under the ${Math.round(least * 100)}% it should get. As it leaves, ${[...rest, ex.spring > 0.01 * fr.stored ? `${(ex.spring * 1000).toFixed(1)} mJ still in the springs` : null, pressed].filter(Boolean).join(', ') || 'the rest has gone into what the pusher hit'}: lighten what moves with the disc, let the springs bring it to rest rather than a stop, keep the disc on the nose to the end of the stroke`
      : ex
        ? `fired from ${spec.fire.from}${sim.trip ? ' (from the moment the trigger lets go)' : ''}: ${quick ? `${quick[0]} reaches ${quick[1].toFixed(1)} m/s; ` : ''}${spec.fire.disc} leaves at ${ex.speed.toFixed(1)} m/s after ${(ex.t * 1000).toFixed(1)} ms, with ${(ex.energy * 1000).toFixed(1)} mJ: ${Math.round(share * 100)}% of the ${(fr.stored * 1000).toFixed(1)} mJ stored${spec.fire.most != null ? (ex.energy > spec.fire.most ? `, over the ${spec.fire.most * 1000} mJ allowed` : `, within the ${spec.fire.most * 1000} mJ allowed`) : ''}`
        : `fired from ${spec.fire.from}: ${spec.fire.disc} never leaves`) + ledger
  );
}

// Where the stored energy is when the disc leaves, as shares of it: the disc (its spin as well as its flight), the
// other bodies, the springs, the parts pressed into what they hit, the flexures' own nodes, the damping (a fixed 10 a
// second, to settle the steps), and the rest, lost in the steps and the contacts; a rest below nothing is energy the
// steps made, and said so (#862). And how much mass the stability scaling added to the moving parts, which slows the
// shot (#532)
function shotLedger(spec, fr, ex, added) {
  if (!ex) return { unaccounted: null, ledger: '' };
  const pc = (x) => Math.round((x / fr.stored) * 100),
    bodies = Object.values(ex.kinetic || {}).reduce((a, x) => a + x, 0),
    disc = ex.energy + (ex.spin ?? 0),
    unaccounted =
      fr.stored - disc - bodies - (ex.spring ?? 0) - (ex.contacts ?? 0) - (ex.nodes ?? 0) - (ex.damped ?? 0),
    spin = ex.spin && pc(ex.spin) > 0 ? ` (${pc(ex.energy)}% in its flight, ${pc(ex.spin)}% in its spin)` : '',
    rest =
      pc(unaccounted) < 0
        ? `the simulation's steps gained ${-pc(unaccounted)}% more than was stored, which no design does: read its figures with care`
        : `${pc(unaccounted)}% lost in its steps and contacts`;
  return {
    unaccounted,
    ledger:
      fr.stored > 0 && ex.damped != null
        ? `. Of what was stored, as it leaves: ${pc(disc)}% in ${spec.fire.disc}${spin}, ${pc(bodies)}% in the other parts moving, ${pc(ex.spring)}% still in the springs, ${pc(ex.contacts ?? 0)}% held where parts are pressed into what they hit, ${pc(ex.nodes)}% in the flexures' own motion, ${pc(ex.damped)}% taken by the simulation's damping, and ${rest}; to keep its steps stable it added ${(added * 100).toFixed(1)}% to the moving mass`
        : '',
  };
}

// The shot, once it starts clear: the disc's exit, its share of what was stored, and where the rest went (lamina.fire)
function shotFindings(mech, fr) {
  const { spec, f } = mech;
  const ex = fr.exit,
    share = ex && fr.stored > 0 ? ex.energy / fr.stored : 0;
  const least = spec.fire.least ?? 0.25,
    weak = ex && share < least; // (the disc must get a fair share of what the spring stored: the rest is a thud)
  const added = fr.scaled ?? 0,
    { unaccounted, ledger } = shotLedger(spec, fr, ex, added);
  f(
    ex ? (spec.fire.most != null && ex.energy > spec.fire.most ? 'fail' : weak ? 'fail' : 'info') : 'fail',
    shotText(mech, fr, ex, { share, least, weak, ledger }),
    'lamina.fire',
    {
      speeds: fr.speeds,
      exit: ex,
      stored: fr.stored,
      added,
      ...(ex ? { damped: ex.damped ?? null, nodes: ex.nodes ?? null, unaccounted } : {}),
    },
  );
  if (added > 0.1)
    f(
      'warn',
      `fire: to keep its steps stable the simulation added ${(added * 100).toFixed(0)}% to the moving mass (on the flexures' lightest points), more than a tenth: the speeds it gives read low. A shorter time step (fire: { dt }, in seconds; by default it is worked out from the flexures' shortest element, at most 3 µs) needs less`,
      'lamina.fire',
      { added },
    );
}

// Firing: let go from a state, step through time (lamina.fire)
function fireFindings(mech) {
  const { spec, sim, f } = mech;
  const fr = sim.fire;
  if (!fr) f('fail', `fire: the sequence never reaches ${spec.fire.from}`, 'lamina.fire');
  else if (fr.pressed > 0.01 * fr.stored)
    f(
      'fail',
      `fire: at ${spec.fire.from}, something is already pressed into something (${(fr.pressed * 1000).toFixed(1)} mJ of it, against ${(fr.stored * 1000).toFixed(1)} mJ in the springs): put ${spec.fire.disc} clear of where the pusher is drawn to`,
      'lamina.fire',
      { pressed: fr.pressed },
    );
  else shotFindings(mech, fr);
}

// ---- solver: a step the beam solver didn't settle, even in smaller steps, is said; and where a hold, a strain or the
// shot rests on one, that finding can't be believed ----
function solverFindings({ spec, sim, joints, f }) {
  const per = (typeof spec.physics === 'object' && spec.physics.steps) || 24;
  for (const tr of sim.transitions) {
    const left = tr.unsettled || [];
    if (!left.length) continue;
    f(
      'warn',
      `${tr.from} to ${tr.to}: the beam solver didn't settle at ${left.length} of the ${per + 1} steps (${left.map((t) => `${Math.round(t * 100)}%`).join(', ')} of the way), even in smaller steps: the force and the shapes there are its best try, not a balance. Take more steps (physics: { steps }), or ease what changes at once there`,
      'lamina.solver',
      { from: tr.from, to: tr.to, unsettled: left },
    );
    for (const [jn] of tr.settledEnd === false ? spec.holds?.[tr.to] || [] : [])
      f(
        'fail',
        `${tr.to}: whether ${joints[jn].to} stays held rests on the last step into it, which the beam solver didn't settle: the hold isn't shown`,
        'lamina.solver',
        { state: tr.to, joint: jn, rests: 'lamina.held' },
      );
  }
  for (const [jn, settled] of Object.entries(sim.strainSettled || {}))
    if (settled === false)
      f(
        'fail',
        `${jn}: its most strain (${(sim.strain[jn] * 100).toFixed(2)}%) is from a step the beam solver didn't settle: the strain check rests on it, and isn't shown`,
        'lamina.solver',
        { joint: jn, rests: 'lamina.beams' },
      );
  if (spec.fire && sim.fire && sim.fireSettled === false)
    f(
      'fail',
      `fire: the shot starts from a step the beam solver didn't settle, so what it finds rests on a state that isn't a balance`,
      'lamina.solver',
      { rests: 'lamina.fire' },
    );
}

/**
 * What the physics found, said as findings: each step's force (lamina.force), the releases, coming home, the holds
 * and their bite, the requirements on the force curves, the trip, the shot, the strain all the way (lamina.beams)
 * and any step the solver didn't settle (lamina.solver). With the kinematics off, the travels the physics reached
 * are counted, and each flexure's strain and stop worked out from them. Nothing to say without a solve.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, solved (solvePhysics)
 * @returns {object} the same mechanism
 */
export function readPhysics(mech) {
  const { sim, spec, seq, material, f } = mech;
  if (!sim) return mech;
  for (const [i, tr] of sim.transitions.entries()) {
    forceFindings(mech, tr, i);
    releaseFindings(mech, tr);
    if (tr.to === 'rest' && seq.at(-1) === 'rest' && tr === sim.transitions.at(-1)) homeFinding(mech, tr);
    heldFindings(mech, tr);
  }
  requiresFindings(mech);
  if (!mech.kinematic) physicsTravels(mech);
  if (sim.trip) tripFinding(mech);
  if (spec.fire) fireFindings(mech);
  for (const [jn, e] of Object.entries(sim.strain))
    f(
      e <= material.strainLimit ? 'pass' : 'fail',
      `${jn}: bending as far as it bends through the sequence, it sees up to ${(e * 100).toFixed(2)}% strain (large-deflection beams), ${e <= material.strainLimit ? 'within' : 'over'} the limit of ${(material.strainLimit * 100).toFixed(2)}%`,
      'lamina.beams',
      { joint: jn, strain: e },
    );
  solverFindings(mech);
  return mech;
}
