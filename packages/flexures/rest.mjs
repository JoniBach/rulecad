// A lamina's checks at rest, before anything moves: no thin arm of the frame or a body tied on at one end only
// (lamina.rigid), each curve's ends held in their bodies (lamina.seat), and everything clear of what it isn't joined
// to by the printer's gap, each flexure on its two bodies only (lamina.free, lamina.attached). A stage of lamina()
// (mechanism.mjs says what the stages are).

import { curveClearance } from './curves.mjs';
import { KINDS } from './kinds.mjs';
import { centrelines } from './physics.mjs';
import {
  AREA,
  TOUCH,
  empty,
  intersect,
  subtract,
  grow,
  shrink,
  area,
  pieces,
  apart,
  box,
  within,
  gapBetween,
} from './plane.mjs';

const SLENDER = 2; // a thin piece reaching out more than this many times its width is an arm (the rigid check)

// How far a piece reaches out of a shape: the furthest of its corners from the shape's edges (mm)
function reachOutOf(piece, shape) {
  let most = 0;
  for (const loop of piece)
    for (const [x, y] of loop) {
      let near = Infinity;
      for (const edge of shape)
        for (let i = 0; i < edge.length; i++) {
          const [ax, ay] = edge[i],
            [bx, by] = edge[(i + 1) % edge.length],
            ex = bx - ax,
            ey = by - ay,
            l2 = ex * ex + ey * ey,
            u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
          near = Math.min(near, Math.hypot(x - ax - u * ex, y - ay - u * ey));
        }
      most = Math.max(most, near);
    }
  return most;
}

/**
 * Rigid: no thin arm of the frame or a body tied on at one end only (it bends under load, and spoils what it holds:
 * a rail a stop hits, a hanger a hinge hangs from). Thinner than `check.rigid` (3 mm) and joined to the rest at one
 * place, it's a free end. A thin piece is an arm by its size (as big as a square rigidW across) or by its shape: it
 * reaches out from the thick of the part at least half of rigidW, and that reach is more than SLENDER times its width
 * (its area over its reach), as a hook lip is. A nib, short every way, the sliver the rounding leaves at a square
 * corner (it reaches out 0.6 mm and is as wide as long) and a stout point (60° reaches 1.5 times its width) are
 * neither. The pieces are cut `cell` clear of the thick so that they come apart, and the reach is measured to the
 * thick itself: so a small piece's width is taken with that strip at its root put back, or a point would read thinner
 * than it is. @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, with its motion (motion.mjs)
 */
export function rigidCheck(mech) {
  const { spec, parts, cell, what, f } = mech;
  const rigidW = spec.check?.rigid ?? 3;
  for (const [n, p] of Object.entries(parts)) {
    if (p.kind === 'flexure') continue;
    const core = grow(shrink(p.shape, rigidW / 2, 'Round'), rigidW / 2),
      thin = subtract(p.shape, grow(core, cell));
    for (const piece of apart(thin)) {
      if (area(piece) < rigidW * rigidW) {
        const out = empty(core) ? 0 : reachOutOf(piece, core);
        if (out < rigidW / 2) continue; // a nib, not an arm
        if ((out * out) / area(intersect(grow(piece, cell), p.shape)) <= SLENDER) continue; // short for its width
      }
      if (pieces(intersect(grow(piece, cell * 2), core)) <= 1) {
        const b = box(piece);
        f(
          'warn',
          `${what(n)} has an arm narrower than ${rigidW} mm tied on at one end only, near (${((b.lo[0] + b.hi[0]) / 2).toFixed(1)}, ${((b.lo[1] + b.hi[1]) / 2).toFixed(1)}): it bends under load. Fill it in, or tie its other end back`,
          'lamina.rigid',
          { part: n, at: b },
        );
      }
    }
  }
}

/**
 * Seat: each curve's end in a block square to it, all of its flare and run on inside its body; where a seat had to
 * stand out of the body, said so. (Whether it then hits anything is the free and collide checks', which see it as part
 * of the body.) @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, laid out (layout.mjs)
 */
export function seatCheck(mech) {
  const { seats, ends, parts, gap, what, f } = mech;
  for (const s of seats) {
    f(
      'info',
      `the ${s.joint} flexure's ${s.end === 'end' ? 'end' : 'root'} at (${s.at.map((x) => x.toFixed(1)).join(', ')}) is seated on ${what(s.body)} by a block standing ${s.added.toFixed(1)} mm² out of it, rounded into it`,
      'lamina.seat',
      { joint: s.joint, end: s.end, part: s.body, at: s.at, added: s.added },
    );
  }
  let loose = 0;
  for (const e of ends) {
    const out = area(subtract(e.plug, grow(parts[e.body].shape, 0.02)));
    if (out > Math.max(AREA, gap * gap)) {
      loose++;
      f(
        'fail',
        `the ${e.joint} flexure's ${e.end === 'end' ? 'end' : 'root'} at (${e.at.map((x) => x.toFixed(1)).join(', ')}) sticks ${out.toFixed(1)} mm² out of ${what(e.body)}: its flare and run on aren't held. Fill ${what(e.body)} out there, or move the end in`,
        'lamina.seat',
        { joint: e.joint, end: e.end, part: e.body, at: e.at, out },
      );
    }
  }
  if (!loose && ends.length)
    f(
      'pass',
      `every curve's ends are in their bodies${seats.length ? ` (${seats.length} on a seat)` : ''}`,
      'lamina.seat',
    );
}

// A curve folded into its room mustn't come nearer itself than the gap either, or its loops print fused: false
// when one does
function curvesClear({ joints, gap, f }) {
  let free = true;
  for (const [n, j] of Object.entries(joints)) {
    if (j.kind !== 'curve') continue;
    const c = curveClearance(j.params);
    if (c && c.clear < gap * 0.98) {
      free = false;
      f(
        'fail',
        `the ${n} flexure comes ${Math.max(0, c.clear).toFixed(2)} mm from ${c.mirror ? 'its mirror image' : 'itself'}, near (${c.at[0].map((x) => x.toFixed(1)).join(', ')}): under the ${gap} mm gap, its loops fuse there`,
        'lamina.free',
        { joint: n, gap: c.clear, at: c.at },
      );
    }
  }
  return free;
}

// A flexure and one of its two bodies: it reaches the body, runs into it by more than an edge, meets it in no more
// places than it has leaves, and away from its root keeps the gap from it. False when it doesn't
function flexureOnBody({ parts, joints, gap, cell, what, f }, a, b) {
  const [fx, body] = parts[a].kind === 'flexure' ? [a, b] : [b, a],
    F = parts[fx].shape,
    Bd = parts[body].shape;
  const contact = intersect(F, grow(Bd, TOUCH));
  if (area(contact) <= AREA) {
    f('fail', `the ${fx} flexure doesn't reach ${what(body)}: it would print loose`, 'lamina.attached', {
      parts: [fx, body],
    });
    return false;
  }
  if (area(intersect(F, Bd)) <= AREA) {
    f(
      'fail',
      `the ${fx} flexure only meets ${what(body)} along an edge: run it into it (by a line or two), or it prints as two pieces`,
      'lamina.attached',
      { parts: [fx, body], at: box(contact) },
    );
    return false;
  }
  // Overlapping it in two places is fused (touching along a line, flush, is one material)
  const k = joints[fx].kind && KINDS[joints[fx].kind],
    legs = !k || k.ownBlocks ? 1 : (centrelines(joints[fx].kind, joints[fx].params)?.length ?? 1); // a flexure of several leaves meets each body once a leaf (one drawn by its shape, once)
  if (pieces(intersect(F, Bd)) > legs) {
    f(
      'fail',
      `the ${fx} flexure touches ${what(body)} in more than one place: it's fused to it away from its root`,
      'lamina.free',
      { parts: [fx, body], at: box(contact) },
    );
    return false;
  }
  // The flexure away from where it grows out of the body, and its round if it has one (a round lies on the body out to
  // its radius past the flexure's side, and the rounding reaches no further than 1.2 radii)
  const rest = subtract(F, grow(contact, gap * 2 + cell + 1.25 * (joints[fx].params?.fillet ?? 0)));
  if (area(rest) > AREA && within(rest, Bd, gap * 0.98)) {
    const g = gapBetween(rest, Bd, gap);
    f(
      'fail',
      `the ${fx} flexure runs ${g ? `${g} mm` : 'touching'} from ${what(body)} away from its root: under the ${gap} mm gap, it fuses there`,
      'lamina.free',
      { parts: [fx, body], gap: g, at: box(intersect(grow(rest, gap / 2), grow(Bd, gap / 2))) },
    );
    return false;
  }
  return true;
}

/**
 * Free: at rest, the gap between everything that isn't joined; each flexure on its two bodies only.
 * @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, with its motion (motion.mjs)
 */
export function freeCheck(mech) {
  const { parts, pairs, joined, gap, what, f } = mech;
  let free = curvesClear(mech);
  for (const [a, b] of pairs) {
    const A = parts[a].shape,
      B = parts[b].shape;
    if (joined(a, b)) {
      if (!flexureOnBody(mech, a, b)) free = false;
      continue;
    }
    if (within(A, B, gap * 0.98)) {
      free = false;
      const g = gapBetween(A, B, gap);
      f(
        'fail',
        `${what(a)} and ${what(b)} are ${g ? `${g} mm` : 'touching'} apart at rest: under the ${gap} mm gap, they print as one`,
        'lamina.free',
        { parts: [a, b], gap: g, at: box(intersect(grow(A, gap / 2), grow(B, gap / 2))) },
      );
    }
  }
  if (free)
    f(
      'pass',
      `everything clears what it isn't joined to by ${gap} mm, and each flexure touches only its two bodies: it prints free`,
      'lamina.free',
    );
}
