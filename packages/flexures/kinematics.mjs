// A lamina's kinematics: the sequence walked from state to state (nothing runs into anything, nothing jams), each
// state as the sequence reaches it, the latches (pushing back towards rest jams on the catch, or runs into it), each
// flexure's strain and stop, and the energy stored. Stages of lamina() (mechanism.mjs says what the stages are); the
// kinematics are kept between builds (cache.mjs), by the mechanism in the plane.

import * as flexures from './core.mjs';
import { stage } from './cache.mjs';
import { rad, collide } from './plane.mjs';
import { strainAndStops } from './strain.mjs';
import { refuse } from '@rulecad/fea';

/**
 * The states, as every later stage reads them: rest and the spec's own (each travel a number, refused by name if
 * not), `state` (a state's travels by its name, or travels as they are), the sequence, and where the kinematics put
 * them (reached, solved, frames, filled by the later stages). @internal: a stage of lamina() (mechanism.mjs), not
 * part of the package's public names.
 * @param {object} mech the mechanism, with its motion (motion.mjs)
 * @returns {object} the same mechanism
 */
export function statesOf(mech) {
  const { spec } = mech;
  // (a state's values are numbers: a NaN or a string would run through every check and pass)
  for (const [s, v] of Object.entries(spec.states || {}))
    for (const [k, q] of Object.entries(v || {}))
      if (typeof q !== 'number' || !Number.isFinite(q))
        refuse(
          'lamina.state',
          `state ${s}: ${k} is ${flexures.said(q)}, not a number (how far the joint moves, mm or degrees)`,
          { field: `states.${s}.${k}`, got: q },
        );
  const states = { rest: {}, ...(spec.states || {}) },
    state = (s) => {
      const v = typeof s === 'string' ? states[s] : s;
      if (!v) refuse('lamina.state', `no state "${s}"`, { field: 'state', got: s });
      return v;
    };
  return Object.assign(mech, {
    states,
    state,
    seq: spec.sequence || [],
    frames: [],
    reached: {},
    solved: {},
    planned: null,
  });
}

// A step into a state that a catch holds may end on the catch: the [joint, catch] it settles on, if the walk `r`
// stopped there
function caughtBy(mech, r, a, b, into) {
  const { spec, carries, follows, joints } = mech;
  const catches = (spec.holds?.[into] || []).filter(([jn]) => Math.abs((a[jn] || 0) - (b[jn] || 0)) > 1e-9);
  return (
    r &&
    catches.find(([jn, by]) => {
      const mine = (x) => carries[jn].has(x),
        theirs = (x) => x === by || Object.keys(follows).some((fn) => carries[fn].has(by) && carries[fn].has(x));
      return (
        (r.kind === 'jam' && (mine(r.by) || r.by === joints[jn].to) && carries[r.joint].has(by)) ||
        (r.kind === 'jam' && carries[jn].has(r.joint) && theirs(r.by)) ||
        (r.kind === 'hit' && ((mine(r.a) && theirs(r.b)) || (mine(r.b) && theirs(r.a))))
      );
    })
  );
}

// What a step that didn't get through says: a jam, a follower past its limit, a follower pushed into something, or
// a part running into another
function stepFailed(mech, from, to, r) {
  const { joints, follows, mu, what, f } = mech;
  const pct = `${Math.round(r.t * 100)}% of the way`;
  if (r.kind === 'jam')
    f(
      'fail',
      `${from} to ${to}: ${r.by} jams on ${joints[r.joint].to} ${pct}: it meets a face too steep to push aside (at a friction of ${mu.pass})`,
      'lamina.jam',
      { from, to, joint: r.joint, t: r.t },
    );
  else if (r.kind === 'over')
    f('fail', `${from} to ${to}: ${r.joint} would have to give past its limit ${pct}`, 'lamina.follow', {
      from,
      to,
      joint: r.joint,
      t: r.t,
    });
  else if (r.pushing)
    f(
      'fail',
      `${from} to ${to}: ${follows[r.pushing].by.join(' and ')} pushes ${joints[r.pushing].to} aside until ${what(r.a)} and ${what(r.b)} meet, ${pct}: it can't get out of the way (give it more room, or a shallower face)`,
      'lamina.sequence',
      { from, to, parts: [r.a, r.b], joint: r.pushing, at: r.at, t: r.t },
    );
  else
    f('fail', `${from} to ${to}: ${what(r.a)} runs into ${what(r.b)} ${pct}`, 'lamina.sequence', {
      from,
      to,
      parts: [r.a, r.b],
      at: r.at,
      t: r.t,
    });
}

// ---- the sequence: each step walked from where the last one settled; a joint both states set alike stays where it
// settled, so it isn't moved ----
function sequenceCheck(mech) {
  const { seq, state, reached, joints, walk, f } = mech;
  for (let i = 0; i + 1 < seq.length; i++) {
    const a = reached[seq[i]] ?? state(seq[i]),
      said = state(seq[i]),
      b = { ...state(seq[i + 1]) };
    for (const k of Object.keys(b)) if (said[k] === b[k] && a[k] != null) b[k] = a[k];
    const r = walk(a, b);
    const caught = caughtBy(mech, r, a, b, seq[i + 1]);
    if (caught) {
      const [jn, by] = caught,
        at = r.last[jn] || 0;
      reached[seq[i + 1]] ??= r.last;
      f(
        'pass',
        `${seq[i]} to ${seq[i + 1]}: settles on ${by} at ${+Math.abs(at).toFixed(2)}${joints[jn].turning ? '°' : ' mm'} (${jn})`,
        'lamina.sequence',
        { from: seq[i], to: seq[i + 1], settles: at },
      );
    } else if (!r) {
      reached[seq[i + 1]] ??= mech.reachedLast;
      f('pass', `${seq[i]} to ${seq[i + 1]}: clear all the way`, 'lamina.sequence', {
        from: seq[i],
        to: seq[i + 1],
      });
    } else stepFailed(mech, seq[i], seq[i + 1], r);
  }
}

// ---- each state as the sequence reaches it (or solved from its own travels): nothing runs into anything ----
function statesCheck(mech) {
  const { states, state, reached, solved, follows, joints, solve, note, clashes, shapesAt, slack, what, f } = mech;
  for (const s of Object.keys(states)) {
    const r = reached[s]
        ? {
            v: reached[s],
            over: [],
            pushed: Object.fromEntries(
              Object.keys(follows).map((n) => [n, Math.abs((reached[s][n] || 0) - (state(s)[n] || 0))]),
            ),
          }
        : solve(state(s)),
      { v, over, pushed } = r;
    solved[s] = v;
    note(v);
    if (s === 'rest') continue;
    const hits = clashes(shapesAt(v));
    for (const n of over)
      f(
        'fail',
        `${s}: ${n} would have to give past its limit to clear ${follows[n].by.join(' and ')}`,
        'lamina.follow',
        {
          state: s,
          joint: n,
        },
      );
    for (const h of hits)
      f('fail', `${s}: ${what(h.a)} runs into ${what(h.b)}`, 'lamina.collide', {
        state: s,
        parts: [h.a, h.b],
        at: h.at,
      });
    if (!hits.length && !over.length)
      f(
        'pass',
        `${s}: nothing runs into anything${
          Object.keys(follows).some((n) => pushed[n] > slack)
            ? ` (${Object.keys(follows)
                .filter((n) => pushed[n] > slack)
                .map((n) => `${n} pushed ${+pushed[n].toFixed(2)}${joints[n].turning ? '°' : ' mm'} by what it meets`)
                .join(', ')})`
            : ''
        }`,
        'lamina.collide',
        { state: s },
      );
  }
}

// One latch: in state s, joint jn pushed back towards rest must jam on its catch `by`, or run into it; and the
// follower that is the catch must let go within its travel, by more than a gap
function holdCheck(mech, s, jn, by) {
  const { solved, state, solve, follows, carries, joints, shapesAt, walk, limitOf, gap, slack, mu, f } = mech;
  const v = solved[s] ?? solve(state(s)).v,
    q = v[jn] || 0,
    back = Math.sign(q) * Math.max(gap * 2, Math.abs(q) * 0.1);
  // The follower that is the catch (or carries it): how far it must move to let go is found by moving it along its give
  const fn = Object.keys(follows).find((x) => carries[x].has(by) || joints[x].to === by),
    unit = fn && joints[fn].turning ? '°' : ' mm';
  const grips = [];
  // A catch that bites presses into what it holds as it's moved to let go (its face leaning back): what it holds is
  // cammed back first, out of it, then pushed towards rest from there
  const cammed = (vals) => {
    const out = { ...vals },
      mine = carries[jn],
      sgn = Math.sign(q) || -1,
      touching = (x) => {
        const sh = shapesAt(x);
        return [...mine].some((a) => collide(sh[a], sh[by], slack));
      };
    for (let k = 0; k < 80 && touching(out); k++) out[jn] += (sgn * gap) / 4;
    return out;
  };
  const holding = (vals0) => {
    const vals = fn && vals0[fn] ? cammed(vals0) : vals0,
      r = walk(vals, { ...vals, [jn]: (vals[jn] ?? q) - back }, { record: false, friction: mu.hold });
    grips.push(r?.kind === 'jam' ? r.grip : mech.walkRatio > 0 ? 1 / mech.walkRatio : null);
    return (
      !!r &&
      (r.kind === 'jam' ||
        r.kind === 'over' ||
        (r.kind === 'hit' &&
          [r.a, r.b].some((x) => carries[jn].has(x)) &&
          [r.a, r.b].some((x) => x === by || (fn && carries[fn].has(x)))))
    );
  }; // held: it jams, or what it moves runs into the catch
  const held = holding(v),
    grip = grips[0]; // the least friction it holds at: 0 when it holds whatever the friction
  let lets = null;
  if (held && fn) {
    const g = follows[fn].give ?? 1,
      most = Math.min(limitOf(fn, g), follows[fn].most ?? Infinity),
      reach = Number.isFinite(most) ? most : gap * 100;
    if (!holding({ ...v, [fn]: g * reach })) {
      let lo = 0,
        hi = reach;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        if (holding({ ...v, [fn]: g * mid })) lo = mid;
        else hi = mid;
      }
      lets = hi;
    }
  }
  const tight = lets != null && lets < gap; // a catch that lets go within a print gap holds by luck
  f(
    held && !tight ? 'pass' : 'fail',
    `${s}: ${held ? `${by} holds ${joints[jn].to} against the ${jn} flexure ${grip > 0 ? `at any friction over ${+grip.toFixed(2)} (checked at ${mu.hold})` : 'whatever the friction'}${lets != null ? `, and lets go once ${fn} moves ${+lets.toFixed(2)}${unit}${tight ? `: less than the ${gap} mm gap, too shallow to trust` : ''}` : fn ? `, and ${fn} can't move far enough to let go` : ''}` : `nothing holds ${joints[jn].to}: pushed ${+Math.abs(back).toFixed(2)} back towards rest it passes ${by}${grip ? `, pushing it aside: it would take a friction over ${+grip.toFixed(2)} to hold (checked at ${mu.hold}); tilt the catch so the load presses it in` : ''}`}`,
    'lamina.holds',
    { state: s, joint: jn, catch: by, ...(lets != null ? { release: lets } : {}) },
  );
}

// ---- holds: a latch. Pushing back towards rest jams on the catch, or runs into it ----
function holdsCheck(mech) {
  const { spec, joints, parts, seq, reached, f } = mech;
  for (const [s, list] of Object.entries(spec.holds || {}))
    for (const [jn, by] of list) {
      if (!joints[jn] || !parts[by])
        refuse('lamina.hold', `holds in ${s}: no joint "${jn}" or part "${by}"`, { field: `holds.${s}`, got: jn });
      if (seq.includes(s) && !reached[s]) {
        f('info', `${s}: the sequence doesn't reach it, so whether ${by} holds isn't checked`, 'lamina.holds', {
          state: s,
          joint: jn,
          catch: by,
        });
        continue;
      }
      holdCheck(mech, s, jn, by);
    }
}

/**
 * The kinematics: the sequence walked, each state, the latches, the strain and stops. A stage kept between builds
 * (cache.mjs), by the mechanism in the plane: nothing of the 3D (straps, guides, the finish) or the physics is part
 * of them. What it found, and what the later stages read of it (where the sequence reached, each state solved, how
 * far each joint was used), is kept with it; a build gets the kept copy whether it ran or not. With the kinematics
 * off (kinematic: false), each state is solved as its own travels, and the physics says the rest.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, with its states (statesOf)
 * @returns {Promise<object>} the same mechanism
 */
export async function kinematics(mech) {
  const { findings, reached, solved, used, states, state, mark } = mech;
  if (!mech.kinematic) {
    for (const s of Object.keys(states)) solved[s] = state(s);
    return mech;
  }
  const start = findings.length;
  const kept = await stage('kinematics', mech.kinematicSpec, async () => {
    mark('free');
    sequenceCheck(mech);
    statesCheck(mech);
    mark('sequence');
    holdsCheck(mech);
    strainAndStops(mech);
    return {
      findings: findings.slice(start),
      reached,
      solved,
      used: Object.fromEntries(Object.entries(used).map(([k, u]) => [k, { most: u.most, signs: [...u.signs] }])),
      reachedLast: mech.reachedLast,
    };
  });
  findings.splice(start);
  findings.push(...kept.findings);
  for (const k of Object.keys(reached)) delete reached[k];
  Object.assign(reached, kept.reached);
  for (const k of Object.keys(solved)) delete solved[k];
  Object.assign(solved, kept.solved);
  for (const k of Object.keys(used)) delete used[k];
  for (const [k, u] of Object.entries(kept.used)) used[k] = { most: u.most, signs: new Set(u.signs) };
  mech.reachedLast = kept.reachedLast;
  return mech;
}

// A slider whose force isn't its stiffness times its travel gives its own: a constant-force linkage, whose stiffness
// is its leaf's, torsional; a contact-aided leaf, two rates
const ownForce = (j) =>
  !j.turning &&
  (j.model?.torsional || j.model?.second != null) &&
  typeof j.model.force === 'function' &&
  typeof j.model.energy === 'function';

// What a set of travels stores in the flexures, in J
function storedIn(joints, v) {
  let e = 0;
  for (const [jn, q] of Object.entries(v)) {
    // a model's turning stiffness is a radian's; your own pivot's is a degree's
    const j = joints[jn];
    if (!j?.stiffness) continue;
    // (a model that isn't a linear spring along its own motion gives its own energy: a constant-force slider's
    // stiffness is its leaf's, torsional, and its force along x comes from the linkage)
    if (ownForce(j)) {
      const u = j.model.energy(Math.abs(q));
      if (Number.isFinite(u)) {
        e += u;
        continue;
      }
    }
    e += j.turning ? (j.stiffness * (j.model ? rad(q) : q) * rad(q)) / 2 : (j.stiffness * q * q) / 2;
  }
  return e / 1000; // N·mm to J
}

/**
 * Energy and forces: what each state stores, and each joint's force at the most it was moved (lamina.energy). Adds
 * the mechanism's `energy` (J, by state). @internal: a stage of lamina() (mechanism.mjs), not part of the package's
 * public names.
 * @param {object} mech the mechanism, its states solved (kinematics)
 * @returns {object} the same mechanism
 */
export function energyCheck(mech) {
  const { joints, solved, used, f } = mech;
  const energy = {};
  for (const [s, v] of Object.entries(solved)) energy[s] = storedIn(joints, v);
  const forces = Object.entries(joints)
    .filter(([n]) => used[n]?.most)
    .map(([n, j]) => {
      const q = used[n].most;
      const along = ownForce(j) ? Math.abs(j.model.force(Math.abs(q))) : NaN; // (its own force along its motion)
      return j.turning
        ? `${n} ${Math.abs(j.stiffness * (j.model ? rad(q) : q)).toFixed(1)} N·mm at ${+Math.abs(q).toFixed(1)}°`
        : `${n} ${(Number.isFinite(along) ? along : Math.abs(j.stiffness * q)).toFixed(2)} N at ${+Math.abs(q).toFixed(2)} mm`;
    });
  const most = Object.entries(energy).sort((x, y) => y[1] - x[1])[0],
    joules = (e) => (e < 0.01 ? `${(e * 1000).toFixed(1)} mJ` : `${e.toFixed(3)} J`);
  if (most && most[1] > 0)
    f(
      'info',
      `the most stored is ${joules(most[1])}, in ${most[0]}${forces.length ? `; at their most: ${forces.join(', ')}` : ''}`,
      'lamina.energy',
      { energy },
    );
  mech.energy = energy;
  return mech;
}
