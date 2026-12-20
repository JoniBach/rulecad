// A lamina's parts at rest: the ground, the bodies and the flexures, each a 2D shape, with the pins printed in place,
// the rounds where a flexure meets its bodies and the seats a curve's ends stand in; and the tree of joints from the
// ground. A stage of lamina() (mechanism.mjs says what the stages are); it refuses, by name, a spec that isn't one
// mechanism.

import { KINDS } from './kinds.mjs';
import { ports, models } from './compose.mjs';
import {
  AREA,
  TOUCH,
  GAMMA,
  rad,
  mul,
  apply,
  shift,
  turn,
  union,
  intersect,
  subtract,
  grow,
  shrink,
  area,
  apart,
  moved,
  flat,
  all,
} from './plane.mjs';
import { refuse } from '@rulecad/fea';

// A joint's flexure placed: its shape, how its `to` end moves, and the model it carries (a generator's kind), or your
// own shape and motion
function placed(n, j, place, height, material) {
  const dir = (v) => apply([place[0], place[1], 0, place[3], place[4], 0], v);
  const kind = j.kind;
  if (!kind) {
    if (!j.shape || (!j.axis && !j.pivot))
      refuse('lamina.joint', `joint ${n}: give a flexure kind, or a shape and an axis or pivot`, {
        field: `joints.${n}`,
        got: j,
      });
    const len = j.axis ? Math.hypot(...j.axis) : 1;
    return {
      shape: all(j.shape),
      motion: j.axis ? { axis: j.axis.map((c) => c / len) } : { pivot: j.pivot },
      model: null,
      params: null,
      leafy: false,
    };
  }
  if (!Object.hasOwn(KINDS, kind))
    refuse('flexure.kind', `joint ${n}: no flexure "${kind}": give one of ${Object.keys(KINDS).join(', ')}`, {
      field: `joints.${n}.kind`,
      got: kind,
    }); // (only a kind in the registry: kinds.mjs)
  const params = { ...j.params, width: j.params?.width ?? height };
  let shape = moved(place, flat(KINDS[kind].shape(params)));
  // A flexure given rounds has every inside corner rounded to that radius, wherever its parts meet (a round meeting
  // a tapered beam, a beam meeting a block): grown by it, then shrunk
  if (params.fillet > 0 && kind !== 'curve') shape = shrink(grow(shape, params.fillet), params.fillet, 'Round'); // (a curve has no corners of its own, and rounding it whole would close the gaps between its loops)
  let model = models[kind](params, material);
  const p = ports(kind, params);
  let leafy = KINDS[kind].leafLike;
  const gam = params.gamma ?? GAMMA; // (a leaf turned by a moment at its tip, not pushed, bends round evenly: about its middle, γ ½)
  let motion = leafy
    ? { pivot: apply(place, [(1 - gam) * params.length, 0]), leaf: gam * params.length }
    : p.moves === 'turn'
      ? { pivot: apply(place, p.pivot.at) }
      : {
          axis: dir(p.moves === 'x' ? [1, 0] : [0, 1]),
          ...(model.drop ? { drop: model.drop, along: dir([-1, 0]) } : {}),
        }; // a guide's shuttle drops towards its base
  // Pinned: a pin printed in place carries the load and the body turns about it; the flexure only springs it (a
  // pawl's), bent as the physics bends it, so the model of it alone (its travel, its stiffness) no longer holds
  if (j.pin) {
    if (!(j.pin.d > 0) || !j.pin.at)
      refuse('lamina.joint', `joint ${n}: a pin needs its diameter (d) and where it is (at)`, {
        field: `joints.${n}.pin`,
        got: j.pin,
      });
    motion = { pivot: j.pin.at };
    model = null;
    leafy = false;
  }
  return { shape, motion, model, params, leafy };
}

// A round of radius r about c, as a 2D shape (48 sides)
const ring = (c, r) => [
  Array.from({ length: 48 }, (_, i) => [
    c[0] + r * Math.cos((i * Math.PI) / 24),
    c[1] + r * Math.sin((i * Math.PI) / 24),
  ]),
];

// A pin printed in place: a round post on the body it's from, through a hole in the body it carries a clearance
// round (the printer's fit), joined to its body under the other by a floor (`under`) and held down by a cap. In
// the plane it's a post in a hole; the floor and the cap are put on in 3D
function pinsOf({ parts, joints, printer, gap }) {
  return Object.entries(joints)
    .filter(([, j]) => j.pin)
    .map(([n, j]) => {
      const fit = printer?.fit ?? gap,
        P = {
          joint: n,
          from: j.from,
          to: j.to,
          at: j.pin.at,
          r: j.pin.d / 2,
          c: j.pin.clearance ?? fit,
          lip: j.pin.lip ?? 1,
          lift: j.pin.lift ?? printer?.support_gap ?? 0.2,
          base: j.pin.base ?? (printer?.layer ?? 0.2) * 6,
          under: j.pin.under ? all(j.pin.under) : null,
        };
      parts[j.from].shape = union([parts[j.from].shape, ring(P.at, P.r)]);
      parts[j.to].shape = subtract(parts[j.to].shape, ring(P.at, P.r + P.c));
      return P;
    });
}

// A flexure given rounds meets its bodies in rounds too, whatever their shape: the round filling the corner between the
// flexure and a band of each body, outside the body, is added to the flexure
// (only round where it meets them: within two radii of where they touch, so a gap beside the flexure stays open;
// flexures with blocks of their own, guides and serpentines, round into those already)
function roundsInto({ parts, joints, spec }) {
  for (const [n, j] of Object.entries(joints)) {
    const r = j.params?.fillet;
    if (!(r > 0) || !j.kind || KINDS[j.kind].ownRounds) continue; // (a curve draws its own rounds, as true quarter circles)
    let F = parts[n].shape;
    for (const b of [j.from, j.to]) {
      if (b === 'ground' && spec.groundRounded) continue; // (a flooded frame draws its own rounds at each root: rounding into it here would close the room beside the flexure)
      const B = parts[b].shape,
        touch = intersect(F, grow(B, TOUCH)),
        near = intersect(B, grow(F, r * 3));
      if (area(touch) <= AREA) continue;
      F = union([F, intersect(subtract(shrink(grow(union([F, near]), r), r, 'Round'), B), grow(touch, r * 1.2))]);
    }
    parts[n].shape = F;
  }
}

// One end of a curve on its body: where it is, what of the flexure must lie in the body (its flare's foot and run on),
// and the seat (a block square to it) given to the body where the body doesn't lie there already
function seatEnd({ parts, spec, gap }, n, j, [end, b, t], { p, r, into }) {
  const c = apply(j.place, p[end].at),
    d = apply([j.place[0], j.place[1], 0, j.place[3], j.place[4], 0], p[end].dir),
    l = Math.hypot(...d) || 1,
    u = [d[0] / l, d[1] / l],
    v = [-u[1], u[0]];
  const w = t / 2 + r + Math.max(gap, r / 2),
    deep = into + Math.max(t, r),
    at = (s, across) => [c[0] + u[0] * s + v[0] * across, c[1] + u[1] * s + v[1] * across];
  const k = Math.min(r || spec.round || gap, w / 2, deep / 2),
    block = [[at(0 - k, -w), at(deep, -w), at(deep, w), at(0 - k, w)]],
    behind = [[at(0, -w * 4), at(deep * 4, -w * 4), at(deep * 4, w * 4), at(0, w * 4)]]; // (behind its face: the half of the plane the body lies in)
  const plug = intersect(parts[n].shape, intersect(behind, [[at(0, -w), at(deep, -w), at(deep, w), at(0, w)]])); // (its flare's foot and run on)
  const theEnd = { joint: n, end, body: b, at: c, plug };
  if (b === 'ground' && spec.groundRounded) return { end: theEnd }; // (only checked: a flooded frame builds its own block at each root)
  const B = parts[b].shape,
    seat = intersect(grow(shrink(block, k), k), behind); // its back corners rounded (its face square)
  const out = subtract(seat, B),
    blend = r || spec.round || 0;
  if (area(out) <= AREA) return { end: theEnd }; // (seated already)
  const S = union([B, seat]),
    fill =
      blend > 0
        ? apart(
            intersect(subtract(shrink(grow(S, blend), blend, 'Round'), S), intersect(grow(seat, blend * 2), behind)),
          ).filter((a) => area(intersect(a, grow(seat, 0.05))) > AREA)
        : []; // (only the rounds against the seat: not what rounding the whole body would fill elsewhere)
  parts[b].shape = shrink(grow(union([S, ...fill]), 0.01), 0.01); // (closed by a hair: where the seat and its rounds meet edge on, no crack between them)
  return { end: theEnd, seat: { joint: n, end, body: b, at: c, added: area(out) } };
}

// A curve's end is drawn for a block square to it: it runs on into it, and flares into its face in a quarter circle.
// Each body it ends on is given that block, its seat: as wide as the flare and a margin either side, from the end on
// into the body for its run on and as much again, its outside corners rounded and blended into the body in rounds
// behind its face. Where the body already lies there the seat is lost in it; where it doesn't, the seat stands out of
// it, a shoulder (lamina.seat). (A flooded frame builds its own block at each root: those are only checked)
function seatsOf(mech) {
  const seats = [],
    ends = [];
  for (const [n, j] of Object.entries(mech.joints)) {
    if (j.kind !== 'curve') continue;
    const p = ports('curve', j.params),
      r = j.params.fillet ?? 0,
      T = [j.params.thickness].flat(),
      into = j.params.into ?? Math.max(...T);
    for (const side of [
      ['end', j.to, T.at(-1)],
      ['root', j.from, T[0]],
    ]) {
      const s = seatEnd(mech, n, j, side, { p, r, into });
      ends.push(s.end);
      if (s.seat) seats.push(s.seat);
    }
  }
  return { seats, ends };
}

// Each joint read: its two ends checked, its flexure placed (its root at `at`, turned `angle` degrees) and its part
// added to `parts`
function jointsOf({ spec, parts, height, material }) {
  const joints = {};
  for (const [n, j] of Object.entries(spec.joints || {})) {
    if (parts[n]) refuse('lamina.joint', `joint "${n}" has a body's name`, { field: `joints.${n}`, got: n });
    for (const end of ['from', 'to'])
      if (!parts[j[end]] || parts[j[end]].kind === 'flexure')
        refuse('lamina.joint', `joint ${n}: ${end} "${j[end]}" is not the ground or a body`, {
          field: `joints.${n}.${end}`,
          got: j[end],
        });
    if (j.to === 'ground')
      refuse('lamina.joint', `joint ${n}: the ground doesn't move; join from it`, {
        field: `joints.${n}.to`,
        got: j.to,
      });
    const place = mul(shift(j.at || [0, 0]), turn(rad(j.angle || 0)));
    const { shape, motion, model, params, leafy } = placed(n, j, place, height, material);
    joints[n] = {
      ...j,
      kind: j.kind,
      params,
      model,
      motion,
      place,
      leafy,
      turning: !leafy && !!motion.pivot,
      stiffness: j.stiffness ?? model?.stiffness,
    };
    parts[n] = { kind: 'flexure', shape, joint: n };
  }
  return joints;
}

// Each body hangs from one joint: the tree from the ground; and every name the followers and the states give is
// a part or a joint
function treeOf({ spec, parts, joints }) {
  const parent = {};
  for (const [n, j] of Object.entries(joints)) {
    if (parent[j.to])
      refuse(
        'lamina.joint',
        `${j.to} hangs from two joints (${parent[j.to]} and ${n}): give it one, a guide is one joint`,
        { field: `joints.${n}.to`, got: j.to },
      );
    parent[j.to] = n;
  }
  for (const [n, p] of Object.entries(parts))
    if (p.kind === 'body' && !parent[n])
      refuse('lamina.joint', `body ${n} isn't joined to anything: join it, or print it loose`, {
        field: `bodies.${n}`,
        got: n,
      });
  const follows = spec.follows || {};
  for (const [n, fo] of Object.entries(follows)) {
    if (!joints[n]) refuse('lamina.follows', `follows: no joint "${n}"`, { field: `follows.${n}`, got: n });
    for (const b of fo.by || [])
      if (!parts[b]) refuse('lamina.follows', `follows ${n}: no part "${b}"`, { field: `follows.${n}.by`, got: b });
  }
  for (const [s, v] of Object.entries(spec.states || {}))
    for (const k of Object.keys(v)) {
      if (!joints[k]) refuse('lamina.state', `state ${s}: no joint "${k}"`, { field: `states.${s}.${k}`, got: k });
    }
  return { parent, follows };
}

/**
 * The parts at rest, each a 2D shape: the ground and the bodies (their inside corners rounded to `round`), each
 * joint's flexure placed, the pins printed in place, the rounds where a flexure meets its bodies and the seats of a
 * curve's ends; then the tree of joints from the ground. Adds to the mechanism: parts, joints, pinsOf, ring, seats,
 * ends, parent, follows. @internal: a stage of lamina() (mechanism.mjs), not part of the package's public names.
 * @param {object} mech the mechanism, from readSpec
 * @returns {object} the same mechanism
 */
export function layOut(mech) {
  const { spec } = mech;
  // round: the inside corners of the frame and the bodies rounded to this radius (grown by it, then shrunk), so no thin
  // arm meets its body at a square corner
  const rounded = (a) => (spec.round > 0 ? shrink(grow(a, spec.round), spec.round, 'Round') : a);
  const parts = {
    ground: { kind: 'ground', shape: spec.groundRounded ? all(spec.ground) : rounded(all(spec.ground)) },
  }; // (a flooded frame isn't rounded again: its pockets are the moving parts' room, rounded already by the clearance)
  for (const [n, s] of Object.entries(spec.bodies || {})) {
    if (parts[n]) refuse('lamina.body', `"${n}" is used twice`, { field: `bodies.${n}`, got: n });
    parts[n] = { kind: 'body', shape: rounded(all(s)) };
  }
  mech.parts = parts;
  mech.joints = jointsOf(mech);
  mech.ring = ring;
  mech.pinsOf = pinsOf(mech);
  roundsInto(mech);
  Object.assign(mech, seatsOf(mech), treeOf(mech));
  return mech;
}
