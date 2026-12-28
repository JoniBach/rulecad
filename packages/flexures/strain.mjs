// A lamina's flexures against their material: each one's strain at the most the sequence moved it, by its model and
// by finite elements (the corners beam theory doesn't see), how it prints, and a hard stop before its limit
// (displacement-driven design: the travel, not the force, sets the stress). A stage of lamina() (mechanism.mjs says
// what the stages are): it reads the travels the sequence reached, the kinematic walk's or the physics'.

import * as flexures from './core.mjs';
import { STOP_STEPS, FE_CELLS, SHARP_TURN, rad, union, intersect, grow, box, collide } from './plane.mjs';
import { fePeak } from './bent.mjs';

const centroid = (a) => {
  const { lo, hi } = box(a);
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
};

// Corners where the outline turns into the material, the turn measured over `span` either side (so a round of a
// radius well over the span turns a little, a square corner a right angle, and a booleans' wiggle not at all)
const reentrant = (a, span) =>
  a.flatMap((l) =>
    l
      .map((p, k) => {
        const reach = (dir) => {
          for (let i = 1; i < l.length; i++) {
            const q = l[(k + dir * i + l.length * i) % l.length];
            if (Math.hypot(q[0] - p[0], q[1] - p[1]) >= span) return q;
          }
          return l[(k + dir + l.length) % l.length];
        };
        const o = reach(-1),
          q = reach(1),
          u1 = [p[0] - o[0], p[1] - o[1]],
          u2 = [q[0] - p[0], q[1] - p[1]];
        return { p, turn: Math.atan2(u1[0] * u2[1] - u1[1] * u2[0], u1[0] * u2[0] + u1[1] * u2[1]) };
      })
      .filter((c) => c.turn < -rad(SHARP_TURN))
      .map((c) => c.p),
  );

// The finite elements' push: along the axis of a slide, or the tangent at the moved body's middle about a pivot;
// and how far, for the travel `most`
function pushOf(j, c, most) {
  const m = j.motion;
  const dir = m.axis
    ? m.axis
    : (() => {
        const r = [c[0] - m.pivot[0], c[1] - m.pivot[1]],
          l = Math.hypot(...r);
        return [-r[1] / l, r[0] / l];
      })();
  const travel = m.axis
    ? most
    : j.leafy
      ? (most * Math.hypot(c[0] - m.pivot[0], c[1] - m.pivot[1])) / m.leaf
      : rad(most) * Math.hypot(c[0] - m.pivot[0], c[1] - m.pivot[1]);
  return { dir, travel };
}

// ---- the peak strain by finite elements: the corners beam theory doesn't see ----
function feCheck(mech, n, j, most, beam) {
  const { parts, gap, material, used, what, f } = mech;
  const t = Math.min(...[j.params?.thickness ?? j.params?.neck ?? gap * 4].flat()),
    to = parts[j.to].shape,
    from = parts[j.from].shape,
    c = centroid(to);
  const m = j.motion;
  // The finite elements push the moved body along a line, the tangent at its middle. A spiral spring's hub turns in
  // place, and a body centred on its pivot has no tangent there: neither is a push along a line
  if (j.kind === 'spiralSpring' || (!m.axis && Math.hypot(c[0] - m.pivot[0], c[1] - m.pivot[1]) < t)) {
    f(
      'info',
      `${n}: its peak strain isn't worked out by finite elements: they push the body along a line, and ${j.kind === 'spiralSpring' ? "a spiral spring's hub turns in place" : `${what(j.to)} turns about its own middle`}. Its strain is the model's${j.kind === 'spiralSpring' ? ", with the strip's ends thickened to twice it so the joins stay under the strip's strain" : ''}`,
      'lamina.peak',
      { joint: n },
    );
    return null;
  }
  const { dir, travel } = pushOf(j, c, most);
  const r = fePeak({
    flexure: parts[n].shape,
    held: from,
    moved: to,
    direction: dir,
    travel,
    E: material.E,
    cell: t / FE_CELLS,
    band: Math.max(2 * t, gap * 4),
  });
  if (!r) {
    f(
      'info',
      `${n}: its peak strain couldn't be worked out by finite elements (nothing held, or nothing to push)`,
      'lamina.peak',
      { joint: n },
    );
    return null;
  }
  const sharp = reentrant(
    union([parts[n].shape, intersect(from, grow(parts[n].shape, t * 2)), intersect(to, grow(parts[n].shape, t * 2))]),
    r.cell,
  ).some((p) => Math.hypot(p[0] - r.at[0], p[1] - r.at[1]) <= r.cell * 2.01);
  // The finite elements are linear: what they say at the full travel is a concentration over what a linear beam says
  // there. A model solved for large deflections (a curve) is asked for its own linear strain (at a twentieth of the
  // travel, scaled up), the concentration taken over that, and applied to what it says at the full travel
  const lin = j.model.signed ? Math.abs(j.model.strain((Math.sign(used[n]?.most || 1) * most) / 20)) * 20 : beam;
  const ratio = lin > 0 ? r.peak / lin : null;
  r.peak = ratio && j.model.signed ? ratio * beam : r.peak;
  const where = `at (${r.at.map((x) => x.toFixed(1)).join(', ')})`,
    limit = material.strainLimit;
  if (sharp)
    f(
      'fail',
      `${n}: its strain peaks at a square corner ${where}, ${(r.peak * 100).toFixed(2)}% on ${r.cell.toFixed(2)} mm cells and more on finer ones: a sharp inside corner has no bound, and it's where a print yields. Round it (a radius about the flexure's thickness), or taper into it`,
      'lamina.peak',
      { joint: n, strain: r.peak, at: r.at, sharp: true },
    );
  if (!sharp)
    f(
      r.peak <= limit ? 'pass' : 'fail',
      `${n}: finite elements give a peak of ${(r.peak * 100).toFixed(2)}% ${where}${ratio ? ` (${ratio.toFixed(2)} × beam theory)` : ''}, ${r.peak <= limit ? 'within' : 'over'} the limit of ${(limit * 100).toFixed(2)}%`,
      'lamina.peak',
      { joint: n, strain: r.peak, at: r.at, ratio },
    );
  return { ...r, sharp, ratio: sharp ? Infinity : ratio };
}

// A joint with no model of its strain to ask (on a pin, your own shape, a bistable beam's one snap): said as such.
// True when that is all there is to say of it
function unmodelled(mech, n, j) {
  const { material, f } = mech,
    m = j.model;
  if (!m && j.pin) {
    f('info', `${n}: turns on a pin, its flexure only springs it: its strain comes from the physics`, 'lamina.model', {
      joint: n,
    });
    return true;
  }
  if (!m) {
    f('info', `${n}: your own flexure, with no model: its strain and stop aren't checked`, 'lamina.model', {
      joint: n,
    });
    return true;
  }
  if (typeof m.strain !== 'function') {
    // a bistable beam: it has one travel, to its other shape, and one strain on the way
    if (typeof m.strain === 'number')
      f(
        m.strain <= material.strainLimit ? 'pass' : 'fail',
        `${n}: snapping through, it sees ${(m.strain * 100).toFixed(2)}% strain, ${m.strain <= material.strainLimit ? 'within' : 'over'} the limit of ${(material.strainLimit * 100).toFixed(2)}%`,
        'lamina.strain',
        { joint: n, strain: m.strain },
      );
    return true;
  }
  return false;
}

// A stop: swept from rest to the limit (less a margin), its body, or what it carries, runs into something. One
// finding a way it moves: stopped, and by what, or nothing stops it
function stopCheck(mech, n, j, { reach, limit, sgn, many, unit }) {
  const { solve, shapesAt, pairs, joined, driven, carries, joints, kinematic, slack, what, f } = mech;
  let hits = [],
    at = 0;
  for (let k = 1; k <= STOP_STEPS && !hits.length; k++) {
    at = (sgn * reach * 0.95 * k) / STOP_STEPS;
    const { v: sv, over } = solve({ [n]: at }, new Set([n])),
      sh = shapesAt(sv);
    hits = pairs
      .filter(
        ([a, b]) =>
          !joined(a, b) &&
          !driven(a, b) &&
          carries[n].has(a) !== carries[n].has(b) &&
          (kinematic || a === 'ground' || b === 'ground') &&
          collide(sh[a], sh[b], slack),
      )
      .map(([a, b]) => ({ a, b })); // (with the physics alone, another moving part would just move: only the frame stops it)
    if (!hits.length && over.length) hits = [{ a: joints[n].to, b: joints[over[0]].to }]; // what it drives has reached its own limit
  }
  const side = many ? (sgn > 0 ? ' one way' : ' the other way') : '';
  const lim = `${+reach.toFixed(2)}${unit}${reach < limit ? ' (by its finite-element peak)' : ''}`;
  if (hits.length)
    f(
      'pass',
      `${n}: stopped by ${what(carries[n].has(hits[0].a) ? hits[0].b : hits[0].a)} at ${+Math.abs(at).toFixed(2)}${unit}${side}, before its limit of ${lim}`,
      'lamina.stop',
      { joint: n, at },
    );
  else
    f(
      'fail',
      `${n}: nothing stops it${side} before ${lim}, where it breaks: add a hard stop (a post or a wall it meets)`,
      'lamina.stop',
      {
        joint: n,
        limit: reach,
      },
    );
}

// ---- one flexure: its travel against its limit, how it prints, its finite-element peak, and a hard stop before it ----
function jointStrain(mech, n, j) {
  const { used, material, printer, wall, spec, follows, limitOf, travelAt, f } = mech;
  const u = used[n],
    m = j.model;
  const toModel = (q) => (j.turning ? rad(q) : q),
    unit = j.turning ? '°' : ' mm',
    limit = limitOf(n),
    most = Math.abs(u?.most || 0);
  if (printer)
    for (const x of flexures.printable(
      {
        thickness: Math.min(...[j.params.thickness ?? j.params.neck].flat()),
        width: j.params.width,
        material,
        model: m,
      },
      printer,
    ))
      f(x.level, `${n}: ${x.text}`, x.code, { joint: n });
  const e = Math.abs(m.strain(toModel(m.signed ? u?.most || 0 : most))); // (a curve isn't the same both ways: its strain the way it's moved)
  f(
    e <= material.strainLimit ? 'pass' : 'fail',
    `${n}: ${u?.most ? `at its most (${+most.toFixed(2)}${unit}) it sees ${(e * 100).toFixed(2)}% strain, ${e <= material.strainLimit ? 'within' : 'over'} the limit of ${(material.strainLimit * 100).toFixed(2)}% (${+limit.toFixed(2)}${unit})` : 'nothing moves it'}`,
    'lamina.strain',
    { joint: n, strain: e, limit },
  );
  if (j.model.least != null && wall != null && j.model.least < wall - 1e-6)
    f(
      'fail',
      `${n}: tapered to ${j.model.least.toFixed(2)} mm, under the thinnest wall that prints (${wall} mm)`,
      'flexure.thin',
      {
        joint: n,
      },
    );
  const fe = u?.most && spec.check?.fe !== false ? feCheck(mech, n, j, most, e) : null;
  // A spiral spring's coils close up as it winds, on one side when its hub is held: the stop below sweeps the bodies,
  // not the coils, so where they touch is left to the beam solver
  if (j.kind === 'spiralSpring' && u?.most)
    f(
      'warn',
      `${n}: its coils close up as it winds (${+m.gap.toFixed(2)} mm apart at rest), and where they touch isn't checked here: stop it before they do, and check a wide turn with the beam solver`,
      'lamina.coils',
      { joint: n, gap: m.gap },
    );
  // Where the real peak is over beam theory's, the travel it may go is that much less
  const reachOf = (sg) =>
    fe && !fe.sharp && fe.ratio > 1 ? travelAt(j, material.strainLimit / fe.ratio, sg) : limitOf(n, sg); // (a sharp corner fails on its own; the model asked, not scaled, since a large deflection isn't linear)
  const signs = follows[n] ? [follows[n].give ?? 1] : u?.signs.size ? [...u.signs] : [1, -1]; // a follower only ever gives one way
  for (const sgn of signs)
    stopCheck(mech, n, j, { reach: reachOf(sgn), limit: limitOf(n, sgn), sgn, many: signs.length > 1, unit }); // (the limit the way it moves)
}

/**
 * The strain, finite-element peak and hard stop of each flexure, from the travels the sequence reached (the
 * mechanism's `used`: the kinematic walk's, or the physics'). @internal: a stage of lamina() (mechanism.mjs), not
 * part of the package's public names.
 * @param {object} mech the mechanism, with its motion (motion.mjs) and the travels it reached
 */
export function strainAndStops(mech) {
  for (const [n, j] of Object.entries(mech.joints)) {
    if (unmodelled(mech, n, j)) continue;
    jointStrain(mech, n, j);
  }
}
