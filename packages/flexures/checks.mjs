// The checks on the mechanism as it moved, for lamina.mjs (see checksStage below).
import {
  AREA,
  FE_MOST,
  STRAIGHT,
  TOUCH,
  rad,
  empty,
  union,
  intersect,
  subtract,
  grow,
  shrink,
  area,
  box,
  all,
  gapBetween,
} from './plane.mjs';
import { split, coverage } from './bent.mjs';
import { fixedLoads } from './beams.mjs';
import { CLUSTER, TURN } from './physics.mjs';
import { acrossThePlane } from './outofplane.mjs';
import { stage } from './cache.mjs';
import { grid as feaGrid, solve as feaSolve, cellStiffness } from '@rulecad/fea';
import { pointInPolygon, pointSegmentDistance } from '@rulecad/fea/geom';

/**
 * The corners of the hull round some points (the outline a band drawn tight round them would take), anticlockwise from
 * the leftmost, the lower of two as far left. A point on a straight side is no corner. What is made of them depends on
 * where the points are, not on their order.
 * @internal: a part of lamina()'s checks, not part of the package's public names.
 * @param {number[][]} points
 * @returns {number[][]} the points themselves; one or two where they are all in one place or in line
 */
export function hullOf(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = (from) => {
      const h = [];
      for (const q of from) {
        while (h.length >= 2 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop();
        h.push(q);
      }
      return h.slice(0, -1);
    };
  const round = [...half(p), ...half(p.reverse())];
  return round.length ? round : p.slice(0, 1);
}

/**
 * The push that moves a body furthest out of the plane, of all those at the hull of its outline: at each corner, and
 * along each side between two where what holds the body has play.
 *
 * Why the hull is enough. The body is rigid: it lifts and tips as a flat sheet does, so the point of it that moves most
 * is a corner. Where nothing that holds it has play, how far each point moves changes evenly as the push is moved along
 * a line, so the furthest is with the push at one end of the line: no push inside the hull, or inside a side, is worse
 * than at its corners. The same goes for the flexures that hold it, which lift evenly with it.
 *
 * Play breaks that. A guide or a bridge bears once the body has crossed its gap, so as the push is moved some holds are
 * met and others let go, and the figure has a ridge where that changes. A push at the middle of a plate's far end bends
 * its leaf until the guide bears. One at a corner twists the leaf too, so the guide bears sooner and holds it. The middle
 * moved it up to 30% further than either corner, in searches over thousands of parts drawn at random. To push at the
 * corners alone would also bring a jump back: a nose on that end, too small to print, is one corner more. Where the
 * same holds bear with the push at both ends of a stretch, they bear all along it, the figure changes evenly and there is
 * no ridge. Where they are not the same, the stretch is halved and each half looked at, down to a hundredth of a
 * millimetre (TOUCH). Further in than the sides a ridge can be worse still, but by little: 1.5% at most in the same
 * searches. That is tried, not proved, and it is not looked for: the hull's sides move with the outline, so leaving it
 * out makes no jump.
 * @internal: a part of lamina()'s across-the-plane check, not part of the package's public names.
 * @template {{ most: number, touching: number[] }} R
 * @param {number[][]} hull the hull's corners, in order round it
 * @param {(at: number[], up: boolean) => R} push what a push at a point does, up or down: how far the body moves at
 *   most, and which of its holds bear, each which way
 * @returns {R & { at: number[], between: boolean }} the worst push, and whether it is between two corners. That can be
 *   over a hollow in the outline, where there is no part: it does what the push shared by the two corners does. Of two
 *   that move it as far, a corner before a point between two, and the one to the left, then the lower
 */
export function worstPush(hull, push) {
  const place = (x) => Math.round(x / STRAIGHT),
    corners = [],
    between = [];
  for (const up of [true, false]) {
    const at = (p, inSide) => ({ ...push(p, up), at: p, between: inSide }),
      round = hull.map((p) => at(p, false));
    corners.push(...round);
    const look = (a, b) => {
      if (a.touching.every((x, k) => x === b.touching[k])) return;
      if (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) <= TOUCH) return;
      const mid = at([(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2], true);
      between.push(mid);
      look(a, mid);
      look(mid, b);
    };
    round.forEach((a, i) => look(a, round[(i + 1) % round.length]));
  }
  const inOrder = (rs) => rs.sort((a, b) => place(a.at[0]) - place(b.at[0]) || place(a.at[1]) - place(b.at[1]));
  let worst = null;
  // (two pushes that move it as far, to rounding, are one figure: the first is the one named)
  for (const r of [...inOrder(corners), ...inOrder(between)]) if (!worst || r.most > worst.most * (1 + 1e-9)) worst = r;
  return worst;
}

// How far a point is from a shape (its loops, holes in them as the loops say by even and odd): 0 inside it
function distanceTo(shape, p) {
  if (pointInPolygon(p, shape)) return 0;
  let d = Infinity;
  for (const l of shape)
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) d = Math.min(d, pointSegmentDistance(p, l[j], l[i]));
  return d;
}

// The room check's measure: in each frame, what moves (a flexure, a body, a loose part) and runs into the frame deeper
// than half the gap, a flexure where it grows from the frame aside; for each part, its worst frame ({ a: mm², fr, at })
function roomHits({ parts, joints, gap, spec, frames, only = null }) {
  const G = parts.ground.shape,
    deep = gap / 2,
    worst = {};
  const own = Object.fromEntries(
    Object.entries(parts)
      .filter(([n, p]) => p.kind === 'flexure' && joints[n].from === 'ground')
      .map(([n, p]) => [n, grow(intersect(p.shape, G), Math.max(gap * 2, 0.5))]),
  ); // (where a flexure grows from the frame, and a little round it)
  for (const fr of frames)
    for (const [n, o] of Object.entries(fr.parts)) {
      if (n === 'ground' || (!parts[n] && !spec.free?.[n]) || empty(o) || (only && !only(n))) continue;
      let hit = intersect(o, G);
      if (own[n]) hit = subtract(hit, own[n]);
      if (empty(shrink(hit, deep))) continue;
      const a = area(hit);
      if (!worst[n] || a > worst[n].a) worst[n] = { a, fr, at: box(hit) };
    }
  return worst;
}

/**
 * The room check with physics off: each flexure, bent as the kinematic model draws it (smeared from its root to its
 * tip, the bodies where they're meant to be), against the frame in every planned frame. That bend is near a plain
 * leaf's and far from a folded spring's, so what it finds is a warning, and a clear run says what it rests on. (The
 * bodies against the frame are the sequence check's, physics or not.)
 * @param {{ parts: Record<string, { kind: string, shape: number[][][] }>, joints: Record<string, { from: string }>, gap: number,
 *   spec: object, frames: { from: string, to: string, t: number, parts: Record<string, number[][][]> }[],
 *   what: (name: string) => string, f: Function }} o
 */
export function kinematicRoom({ parts, joints, gap, spec, frames, what, f }) {
  if (empty(parts.ground.shape) || !Object.values(parts).some((p) => p.kind === 'flexure')) return;
  const worst = roomHits({ parts, joints, gap, spec, frames, only: (n) => parts[n]?.kind === 'flexure' });
  for (const [n, w] of Object.entries(worst))
    f(
      'warn',
      `${what(n)} looks to run into the frame ${w.fr.from === w.fr.to ? `at ${w.fr.from}` : `going from ${w.fr.from} to ${w.fr.to}`}, ${w.a.toFixed(1)} mm² of it at worst, near (${((w.at.lo[0] + w.at.hi[0]) / 2).toFixed(1)}, ${((w.at.lo[1] + w.at.hi[1]) / 2).toFixed(1)}), bent as the kinematic model draws it, not as the physics bends it: give it room there, or check it with physics on`,
      'lamina.room',
      { part: n, from: w.fr.from, to: w.fr.to, t: w.fr.t, area: w.a, at: w.at, physics: false },
    );
  if (!Object.keys(worst).length)
    f(
      'info',
      `without the physics, each flexure was checked against the frame bent as the kinematic model draws it (smeared from its root to its tip), and runs into nothing: a folded or curved spring bends otherwise, so check its room with physics on`,
      'lamina.room',
      { physics: false },
    );
}

// The frame's plate, to be solved under its loads a few at a time (one force on each node's two ways, per load), its
// stiffness worked out once for them all: for each load, how far each node moves, or null for a load the plate, as it's
// held, can slide or turn under (nothing to measure its bending against). As @rulecad/fea's analyse solves it (a cell's
// stiffness as its share of the material, a hair's where it's empty), and it says a load is unheld the same way (most of
// the plate moves many times its own size), each load on its own. (A few at a time: a shot can have hundreds of moments,
// and each load and what it moves is as long as the plate has nodes, twice over)
function frameSolver({ g, fill, material, height, fixed }) {
  const E = material.E,
    Emin = E * 1e-9,
    scale = Float64Array.from(fill, (x) => (Emin + Math.min(1, x) * (E - Emin)) * height);
  const solidNode = new Uint8Array(g.nodes);
  for (let e = 0; e < g.cells; e++)
    if (fill[e] >= 0.5) for (let k = 0; k < 4; k++) solidNode[g.edof[e * g.cellDofs + 2 * k] / 2] = 1;
  const span = Math.max(g.nx, g.ny) * g.h;
  let again = null;
  const held = (x) => {
    let solid = 0,
      adrift = 0;
    for (let n = 0; n < g.nodes; n++)
      if (solidNode[n]) {
        solid++;
        if (!(Math.abs(x[2 * n]) < 1e4 * span && Math.abs(x[2 * n + 1]) < 1e4 * span)) adrift++;
      }
    return adrift > solid / 2 ? null : x;
  };
  return (loads) => {
    if (!loads.length) return [];
    if (again && loads.every((l) => l.every(Number.isFinite))) return again(loads).map(held);
    // (a load that is not a number goes to fea's solve, which says so)
    const r = feaSolve(g, { scale, ke: cellStiffness(0.38, 2), fixed, loads, method: 'direct' });
    again = r.again;
    return r.u.map(held);
  };
}
const FRAME_BATCH = 16; // the frame's moments solved at a time

/**
 * Where the frame's plate is held, and whether that is only a spot: the cells both frame and grip, the box round them,
 * how far across it is (its diagonal, mm) and its middle. A plate held at a spot, small beside the frame (under a tenth
 * of its longest side), turns about it under load, so the solve gives a bend of that spot, not of the frame. In the
 * plane, a hold over a length (a strip along the back wall) holds the plate from turning as well as one over an area,
 * so a long, thin hold is not a spot.
 * @param {ArrayLike<number>} held each cell's share of the grip
 * @param {ArrayLike<number>} fill each cell's share of the frame
 * @param {{ cells: number }} g the plate's grid
 * @param {number} nx cells across
 * @param {number} x0 the grid's left edge (mm)
 * @param {number} y0 the grid's bottom edge (mm)
 * @param {number} side a cell's side (mm)
 * @param {number} size the frame's longest side (mm)
 * @returns {{ cells: number, across: number, at: number[], spot: boolean }}
 */
export function holdOf(held, fill, g, nx, x0, y0, side, size) {
  let cells = 0,
    lo = [Infinity, Infinity],
    hi = [-Infinity, -Infinity];
  for (let e = 0; e < g.cells; e++)
    if (fill[e] >= 0.5 && held[e] > 0.5) {
      const i = e % nx,
        j = (e - i) / nx;
      cells++;
      lo = [Math.min(lo[0], x0 + i * side), Math.min(lo[1], y0 + j * side)];
      hi = [Math.max(hi[0], x0 + (i + 1) * side), Math.max(hi[1], y0 + (j + 1) * side)];
    }
  if (!cells) return { cells, across: 0, at: [NaN, NaN], spot: false };
  const across = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
  return { cells, across, at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], spot: across < HOLD_SPOT * size };
}
const HOLD_SPOT = 0.1; // a hold under this share of the frame's longest side is a spot

/**
 * The most energy any blow in the shot can carry onto the frame (mJ, which is N mm): what the shot stores when it is
 * let go (the springs drawn), and what was pressed in at the start. Nothing else does work in the shot (a hold keeps a
 * part still, which does none), so no part strikes the frame with more. 0 without a shot.
 * @param {{ stored?: number, pressed?: number } | null | undefined} fire the physics' shot (its energies in J)
 * @returns {number}
 */
export function shotEnergyOf(fire) {
  const e = ((fire?.stored ?? 0) + (fire?.pressed ?? 0)) * 1000;
  return Number.isFinite(e) && e > 0 ? e : 0;
}

/**
 * The frame bent at a moment of the shot that has blows in it, from the plate solved twice: under the moment's steady
 * loads (the springs' pull) and under its blows. The plate is solved as if each push were held, but a blow lasts a few
 * hundredths of a millisecond: a frame soft enough, or held far enough from it, would take more energy from a held push
 * than the whole shot has. A struck frame bends until the energy it stores is what the blow brought (its strain energy,
 * half each push times how far it moves its point, the work of a push let on slowly), and no blow brings more than the
 * shot stores, so the blows' bending is scaled down, in the shape the plate takes under them, until it stores that, when
 * it would store more; the steady loads bend it as before. (A frame's own mass, which slows how far a short blow bends
 * it, is still not counted: the figure stays on the safe side.)
 * @param {(Float64Array | null)[]} nodal the steady loads' forces on the plate's nodes, then the blows' (N)
 * @param {(Float64Array | null)[]} u how far each moves the nodes (mm), in the same order
 * @param {number} energy the most a blow can bring (mJ, shotEnergyOf)
 * @returns {{ u: Float64Array, kept: { energy: number, work: number } | null }} the nodes' moves, and when the blows'
 *   bending was kept to the energy, the energy and what the blows held as steady pushes would have put into the frame
 */
export function blowBent([, blowF], [steadyU, blowU], energy) {
  const n = (steadyU || blowU).length;
  let work = 0;
  if (blowF && blowU) for (let i = 0; i < n; i++) work += 0.5 * blowF[i] * blowU[i];
  const s = work > energy ? Math.sqrt(energy / work) : 1,
    u = new Float64Array(n);
  for (let i = 0; i < n; i++) u[i] = (steadyU ? steadyU[i] : 0) + (blowU ? s * blowU[i] : 0);
  return { u, kept: s < 1 ? { energy: +energy.toFixed(3), work: +work.toFixed(3) } : null };
}

// Whether a push is on the face the pushes put together in `s` are on: the same part's, pushing the same way (within
// TURN of their push so far) and bearing in line with them across that way (within CLUSTER of the line through their
// middle, square to their push). The physics hands over a part's push on each face it bears on, by the same two
// figures, but a face on which both sides' corners bear comes twice, once from each side: those two are one face's.
function onFace(s, L) {
  if (s.blow || !s.face || s.kind !== L.kind || s.by !== L.by) return false;
  const m = Math.hypot(...L.force),
    sm = Math.hypot(...s.force);
  if (!(m > 0 && sm > 0 && s.w > 0)) return false;
  if (L.force[0] * s.force[0] + L.force[1] * s.force[1] < Math.cos(TURN) * m * sm) return false;
  const across = ((L.at[0] - s.at[0] / s.w) * s.force[0] + (L.at[1] - s.at[1] / s.w) * s.force[1]) / sm;
  return Math.abs(across) <= CLUSTER;
}

/**
 * What bears on the frame, by what bears and how hard (N), for the finding: each spring's pull and each contact's push
 * added up, the hardest first; in the shot, each blow on its own (a disc squeezed between two walls is two blows, which
 * added together would all but cancel), with its impulse (N ms), how long it lasted (ms) and its peak (N).
 *
 * A part's push on each face of the frame it bears on is its own (`face`): summed, a part wedged between two faces
 * would show as pushing next to nothing. A face is told by itself, where it is and which way it is pushed (onFace
 * above), not by the way it is pushed alone. Told by that way to a quarter turn, as it was, the two faces of a
 * V-notch under 90° apart were named as one push, their sum (#865), while the frame was loaded on each.
 * @internal: a part of lamina()'s frame check, not part of the package's public names.
 * @param {{ kind: string, by: string, at: number[], force: number[], face?: boolean, blow?: { impulse: number[], duration: number, peak: number } }[]} loads
 *   the frame's loads at one moment: what bears (a `spring` or a `contact`, by its name), where (mm) and how hard (N)
 * @returns {{ kind: string, by: string, force: number, face?: true, blow?: { impulse: number, duration: number, peak: number } }[]}
 */
export function sharesOf(loads) {
  const shares = [],
    keyed = new Map();
  for (const L of loads) {
    // a blow is its own; a push on a face goes with the others on that face; the rest add up by what bears
    const key = L.blow ?? (L.face ? null : `${L.kind}|${L.by}`),
      m = Math.hypot(...L.force);
    let s = key === null ? shares.find((x) => onFace(x, L)) : keyed.get(key);
    if (!s) {
      s = { kind: L.kind, by: L.by, force: [0, 0], at: [0, 0], w: 0, blow: L.blow, face: L.face };
      shares.push(s);
      if (key !== null) keyed.set(key, s);
    }
    s.force[0] += L.force[0];
    s.force[1] += L.force[1];
    s.at[0] += L.at[0] * m;
    s.at[1] += L.at[1] * m;
    s.w += m;
  }
  return shares
    .map((s) => ({
      kind: s.kind,
      by: s.by,
      force: +Math.hypot(...s.force).toFixed(3),
      ...(s.face ? { face: true } : {}),
      ...(s.blow
        ? {
            blow: {
              impulse: +(Math.hypot(...s.blow.impulse) * 1000).toFixed(4),
              duration: +(s.blow.duration * 1000).toFixed(4),
              peak: +s.blow.peak.toFixed(3),
            },
          }
        : {}),
    }))
    .filter((s) => s.force > 1e-3)
    .sort((a, b) => b.force - a.force);
}

/**
 * The shot's moments for the frame check: its frames kept (every 0.3 ms), and a moment at each blow on the frame's
 * peak, wherever that falls between the frames; each with the blows on the frame in progress then. The blows are the
 * physics' (fire's `blows`), followed through every step of it, not only at the frames kept: a pusher striking its stop
 * can be on it for a tenth of the time between two frames. A blow is told apart by where it lands, so a part squeezed
 * between two faces of the frame is a blow on each, though the two all but cancel on the part; and a contact that goes
 * on at one place is cut where its push changes in kind (a strike, then a rest), so a blow is not averaged with a touch.
 *
 * Each blow is loaded with its fair push: its impulse (what it changes the striking part's momentum by, which the
 * contact's stiffness doesn't change) over how long it lasted, the push that, held for as long, passes the same
 * impulse. Not the contact's peak: the contact is a stiff spring, and the frame is solved as if the push were held, so
 * a peak would load the frame with a force it isn't under for long enough to bend to (DECISIONS.md, Hardening 10.33).
 * A short blow's fair push is about two thirds of its peak (a half sine's mean, 2/π); a long squeeze's is its steady
 * push. The frame's own mass, which a blow far shorter than the frame's own swing has to move first, is not counted, so
 * it is still on the safe side.
 * @param {{ frames: { t: number, q: number[], forces?: object[] }[], blows?: { on: string, by: string, at: number[], force: number[], impulse: number[], duration: number, peak: number, start: number, end: number, t: number, q: number[] }[] }} fire
 * @returns {{ steps: object[], moments: object[], blows: number }}
 */
export function shotBlows(fire) {
  const blows = (fire.blows || []).filter((b) => b.on === 'ground'),
    during = (t) => blows.filter((b) => b.start <= t + 1e-12 && t < b.end - 1e-12);
  // (a part chattering on one place can strike it a hundred times in a shot: the hardest blow by each part at each place,
  // PLACE square, and each way, a quarter turn, is the moment kept, and the rest are in the loads of whatever moment they
  // are in progress at. Each way: a part that strikes the tip of an arm end on, hard, and from the side, less hard, bends
  // it most by the second, which isn't loaded if the first stands for it)
  const hardest = new Map();
  for (const b of blows) {
    const way = Math.round(Math.atan2(b.force[1], b.force[0]) / (Math.PI / 2)) & 3,
      k = `${b.by}|${Math.round(b.at[0] / PLACE)}|${Math.round(b.at[1] / PLACE)}|${way}`,
      was = hardest.get(k);
    if (!was || Math.hypot(...b.force) > Math.hypot(...was.force)) hardest.set(k, b);
  }
  return {
    steps: fire.frames.map((x) => ({ t: x.t, q: x.q, forces: x.forces, blows: during(x.t) })),
    moments: [...hardest.values()].map((b) => ({ t: b.t, q: b.q, blows: during(b.t) })),
    blows: blows.length,
  };
}
const PLACE = 3; // mm

// The checks on the mechanism as it moved, for lamina.mjs: nothing that moves runs into the frame in any frame
// (planned, or as the physics moved it), a loose part (a disc) is held across the plane where it lies, the frame
// bent by the flexures' pull and what pushes on it, at the end of each step and of the shot and at their worst
// moments, closes no gap to what moves (finite elements, a stage kept between builds), and each moving body pushed
// across the plane stays in it. A stage of lamina(): it says what it finds through f.
export async function checksStage({
  arches,
  bridges,
  cuts,
  f,
  findings,
  fixtures,
  frames,
  gap,
  guidesHeld,
  height,
  joints,
  kinematicSpec,
  mark,
  material,
  parts,
  physical,
  physicsInputs,
  pinsOf,
  planned,
  shotParts,
  sim,
  spec,
  what,
}) {
  if (!empty(parts.ground.shape)) {
    const worst = roomHits({ parts, joints, gap, spec, frames: [...planned, ...physical] });
    for (const [n, w] of Object.entries(worst))
      f(
        'fail',
        `${what(n)} runs into the frame${w.fr.label ? ` (${w.fr.label})` : ` going from ${w.fr.from} to ${w.fr.to}`}, ${w.a.toFixed(1)} mm² of it at worst, near (${((w.at.lo[0] + w.at.hi[0]) / 2).toFixed(1)}, ${((w.at.lo[1] + w.at.hi[1]) / 2).toFixed(1)}): the frame is in its room, so it can't move there`,
        'lamina.room',
        { part: n, from: w.fr.from, to: w.fr.to, t: w.fr.t, area: w.a, at: w.at },
      );
    if (!Object.keys(worst).length)
      f(
        'pass',
        `in all ${planned.length + physical.length} frames, planned and as the physics moved them, nothing runs into the frame`,
        'lamina.room',
      );
  }

  mark('room');
  // ---- carried: a loose part lying in the plane (a disc) falls out of it unless something holds it across the plane
  // on both faces, a roof (a bridge) over it and a floor under it, all the way it goes while it's in the frame: its
  // middle over what holds it each side (else it tips off the edge), loaded and through the shot ----
  if (spec.free && !empty(parts.ground.shape)) {
    const within = (h, [x, y]) =>
      h.length >= 3 &&
      h.every((a, i) => {
        const b = h[(i + 1) % h.length];
        return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= -1e-9;
      });
    const faces = {
        over: union(bridges.filter((b) => !b.bottom && b.owner === 'ground').map((b) => b.shape)),
        under: union(bridges.filter((b) => b.bottom && b.owner === 'ground').map((b) => b.shape)),
      },
      G = box(parts.ground.shape);
    for (const n of Object.keys(spec.free)) {
      const along = [
        { label: 'loaded', shape: all(spec.free[n].shape) },
        ...physical.filter((fr) => fr.parts[n] && fr.label).map((fr) => ({ label: fr.label, shape: fr.parts[n] })),
      ];
      const lost = {};
      for (const fr of along) {
        const { lo, hi } = box(fr.shape),
          mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
        if (mid[0] < G.lo[0] || mid[0] > G.hi[0] || mid[1] < G.lo[1] || mid[1] > G.hi[1]) break; // (out of the frame: gone)
        for (const [side, F] of Object.entries(faces)) {
          if (lost[side]) continue;
          const o = intersect(fr.shape, F);
          if (empty(o) || !within(hullOf(o.flat()), mid)) lost[side] = { label: fr.label, mid };
        }
      }
      for (const [side, w] of Object.entries(lost))
        f(
          'fail',
          `${n} isn't held ${side === 'over' ? 'from above' : 'from below'} ${w.label === 'loaded' ? 'where it is loaded' : `(${w.label})`}, at (${w.mid.map((x) => x.toFixed(1)).join(', ')}): ${side === 'over' ? 'nothing over' : 'nothing under'} its middle, so it falls out of the plane. ${side === 'over' ? 'Bridge over' : 'Floor under'} its way, from where it's loaded to where it leaves`,
          'lamina.carried',
          { part: n, side, at: w.mid, frame: w.label },
        );
      if (!Object.keys(lost).length)
        f('pass', `${n} is held over and under all the way it goes in the frame`, 'lamina.carried', { part: n });
    }
  }

  mark('carried');
  // ---- the frame under the mechanism's own forces: in each step and in the shot, at the moment the most bears on
  // the frame and at the end, what the flexures pull on the frame with at their roots (from the beams) and what
  // pushes on it where things touch it (a catch something rides over, a stop, a wall: the physics' contact forces,
  // friction included), the frame an elastic plate as tall as the print, held where a hand holds it (`grip`, or its back
  // quarter: the hand's own push or pull on what it drives comes back to the frame there, so it bends nothing); every
  // clearance to what moves then checked on the frame as it bends. A frame that closes onto what moves (prongs either
  // side of a channel pulled together, a catch's arm pushed onto what passes it) fails ----
  // (a stage kept between builds, by the mechanism in the plane, the physics it ran, the frame's own bridges and where
  // it's held: a strap or a check after it doesn't start it again. `loads` names what loads it, so a build kept from
  // when only the end of each step and the flexures' pull were used is made again)
  const frameStart = findings.length,
    frameKept =
      spec.check?.frame !== false && !empty(parts.ground.shape)
        ? await stage(
            'frame',
            {
              loads:
                'worst step and end, and of the shot with each blow on the frame at its fair push; springs and contacts on the frame tied to the grip; each face a contact bears on apart; pushes on fixtures left out; a flexure push less its touching beam; the blows in the shot bending it with no more energy than it stores',
              spec: kinematicSpec,
              physics: physicsInputs,
              bridges: bridges.filter((x) => x.owner === 'ground').map((x) => x.shape),
              grip: spec.grip,
              // (the physics sees the fixtures only joined to the ground: what the frame check leaves out is read from
              // their own outline)
              fixtures,
            },
            async () => {
              const G = parts.ground.shape,
                { lo, hi } = box(G),
                side = Math.max(0.25, Math.sqrt(((hi[0] - lo[0]) * (hi[1] - lo[1])) / FE_MOST));
              const nx = Math.ceil((hi[0] - lo[0]) / side) + 2,
                ny = Math.ceil((hi[1] - lo[1]) / side) + 2,
                x0 = lo[0] - side,
                y0 = lo[1] - side;
              const g = feaGrid({ nx, ny, h: side }),
                fill = coverage(G, g, x0, y0);
              // Bridges and floors are frame too, as thick as they are: a roof over a channel ties its two sides
              for (const br of bridges.filter((x) => x.owner === 'ground')) {
                const c = coverage(br.shape, g, x0, y0);
                for (let e = 0; e < g.cells; e++)
                  fill[e] = Math.min(1, fill[e] + c[e] * (1 - Math.min(1, fill[e])) * (br.depth / height));
              }
              const grip = spec.grip
                ? all(spec.grip)
                : [
                    [
                      [lo[0] - 1, lo[1] - 1],
                      [lo[0] + (hi[0] - lo[0]) / 4, lo[1] - 1],
                      [lo[0] + (hi[0] - lo[0]) / 4, hi[1] + 1],
                      [lo[0] - 1, hi[1] + 1],
                    ],
                  ];
              const held = coverage(grip, g, x0, y0),
                fixed = new Uint8Array(g.dofs);
              for (let e = 0; e < g.cells; e++)
                if (fill[e] >= 0.5 && held[e] > 0.5) {
                  const i = e % nx,
                    j = (e - i) / nx;
                  for (const n of [g.node(i, j), g.node(i + 1, j), g.node(i + 1, j + 1), g.node(i, j + 1)])
                    fixed[2 * n] = fixed[2 * n + 1] = 1;
                }
              // How much of the frame the hold takes: a frame held at a spot (a grip that only clips a corner of it) turns
              // about it under load, and how far it bends then is a figure of that spot, not of the frame (holdOf)
              const size = Math.max(hi[0] - lo[0], hi[1] - lo[1]),
                hold = holdOf(held, fill, g, nx, x0, y0, side, size);
              const cellAt = ([x, y]) => {
                const i = Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / side))),
                  j = Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / side)));
                return { i, j, s: (x - x0) / side - i, t: (y - y0) / side - j };
              };
              // A load where the flexure meets the frame's face lands in a cell that's mostly empty: put it on the nearest
              // solid one (within 12 cells; further, it's on no frame). One that lands off the frame altogether (a flexure
              // rooted where there is no frame) is moved there too, and how far is kept for the finding (movedBy)
              const solidAt = (p) => {
                const c = cellAt(p);
                let best = null;
                for (let r = 0; r < 12 && !best; r++)
                  for (let di = -r; di <= r; di++)
                    for (let dj = -r; dj <= r; dj++) {
                      const i = c.i + di,
                        j = c.j + dj;
                      if (i < 0 || j < 0 || i >= nx || j >= ny || fill[j * nx + i] < 0.5) continue;
                      const d = Math.hypot(di, dj);
                      if (!best || d < best.d) best = { d, p: [x0 + (i + 0.5) * side, y0 + (j + 0.5) * side] };
                    }
                return best ? best.p : p;
              };
              // (a load on the frame's face, in a cell the frame only touches, is where it is: one off the frame was moved.
              // Two are where the frame bears though they are off it: a spring rooted in its own base block, and a
              // flexure's push, measured at its beam's middle, half the touching beam's thickness off the face, L.half)
              const movedBy = (L, P) => {
                const p = L.at,
                  { i, j } = cellAt(p);
                if (fill[j * nx + i] > 1e-6 || (L.kind === 'spring' && inOwnBlock(L.by, p))) return 0;
                const d = Math.hypot(P[0] - p[0], P[1] - p[1]);
                return L.kind === 'contact' && L.half ? Math.max(0, d - L.half) : d;
              };
              // Each flexure's half thickness, its thickest beam's (how far its own blocks stand out of its beams, below)
              const halfOf = {};
              for (const e of sim.sys?.elements || []) {
                const n = sim.beamOf[e.beam];
                halfOf[n] = Math.max(halfOf[n] ?? 0, e.t / 2);
              }
              // Where a flexure touches something, the physics measures the push at the middle of its beam, at the node
              // that touches, as far from the face it pushes on as half that node's beam (the thicker of the two elements
              // either side of it, as the physics takes it). A tapered flexure's touching beam can be far thinner than its
              // thickest, at its ends: its node nearest the push, where the flexure was then (q), is the one taken
              const nodeHalf = new Map();
              for (const e of sim.sys?.elements || [])
                for (const end of [e.a, e.b])
                  if (end.dof != null) nodeHalf.set(end, Math.max(nodeHalf.get(end) ?? 0, e.t / 2));
              const halfNear = (n, p, q) => {
                let best = null;
                for (const [nd, h] of nodeHalf) {
                  if (sim.beamOf[nd.beam] !== n) continue;
                  const d = Math.hypot(nd.at[0] + (q?.[nd.dof] ?? 0) - p[0], nd.at[1] + (q?.[nd.dof + 1] ?? 0) - p[1]);
                  if (!best || d < best.d) best = { d, h };
                }
                return best ? best.h : halfOf[n];
              };
              // A flexure's own blocks (a guide's base, a hinge's ends): its shape where it is thicker than its beams, the
              // beams opened out of it (shrunk by a little over half their thickness, then grown back). A spring rooted in
              // its own base block, where that block stands on the frame, bears on the frame through the block, which is as
              // stiff as the frame: the root is on the frame, not moved. The block is followed cell by cell from the root to
              // the frame, so a block standing in the air, with no frame under it, still leaves its root off the frame
              const blocks = new Map();
              const inOwnBlock = (n, p) => {
                if (!blocks.has(n)) {
                  const F = parts[n]?.shape,
                    r = (halfOf[n] ?? 0) * 1.1;
                  const B = F && r > 0 ? grow(shrink(F, r), r) : null;
                  blocks.set(n, B && !empty(B) ? coverage(grow(B, side / 2), g, x0, y0) : null);
                }
                const cov = blocks.get(n);
                if (!cov) return false;
                const { i, j } = cellAt(p),
                  start = j * nx + i;
                if (!(cov[start] > 1e-6)) return false;
                const seen = new Uint8Array(g.cells),
                  queue = [start];
                seen[start] = 1;
                while (queue.length) {
                  const e = queue.pop();
                  if (fill[e] >= 0.5) return true;
                  const a = e % nx,
                    b = (e - a) / nx;
                  for (const [c, d] of [
                    [a + 1, b],
                    [a - 1, b],
                    [a, b + 1],
                    [a, b - 1],
                  ]) {
                    const k = d * nx + c;
                    if (c >= 0 && d >= 0 && c < nx && d < ny && !seen[k] && cov[k] > 1e-6) {
                      seen[k] = 1;
                      queue.push(k);
                    }
                  }
                }
                return false;
              };
              const cornersOf = ({ i, j, s, t }) => [
                [g.node(i, j), (1 - s) * (1 - t), [i, j]],
                [g.node(i + 1, j), s * (1 - t), [i + 1, j]],
                [g.node(i + 1, j + 1), s * t, [i + 1, j + 1]],
                [g.node(i, j + 1), (1 - s) * t, [i, j + 1]],
              ];
              let worst = null,
                most = 0,
                shown = null,
                unheld = null; // shown: the frame where it bends most, its outline and how far each point moves
              // What bears on the frame at a step of the physics: each flexure's pull at its root, and each contact's push on it
              // (a pair is measured on the part whose points it is: the frame's on what it touches, or what touches the frame's
              // on the frame, turned round). In the shot, each blow on it in progress then, at its fair push (shotBlows)
              // (a contact on a piece of the frame the plate doesn't tie to where it's held, a post standing apart in the plane
              // and held by straps over and under it, or a fixture the print leaves out, is left out: the plate would carry
              // that piece off on nothing)
              const tied = new Uint8Array(g.cells),
                queue = [];
              for (let e = 0; e < g.cells; e++)
                if (fill[e] >= 0.5 && held[e] > 0.5) {
                  tied[e] = 1;
                  queue.push(e);
                }
              while (queue.length) {
                const e = queue.pop(),
                  i = e % nx,
                  j = (e - i) / nx;
                for (const [a, b] of [
                  [i + 1, j],
                  [i - 1, j],
                  [i, j + 1],
                  [i, j - 1],
                ]) {
                  const k = b * nx + a;
                  if (a >= 0 && b >= 0 && a < nx && b < ny && !tied[k] && fill[k] >= 0.5) {
                    tied[k] = 1;
                    queue.push(k);
                  }
                }
              }
              const onTied = (p) => {
                const { i, j } = cellAt(solidAt(p));
                return !!tied[j * nx + i];
              };
              // A push on a fixture (another layer's wall, which the physics sees as part of the ground but the print leaves
              // out) is on no frame of this print: a contact whose point lies nearer a fixture's outline than the printed
              // frame's is left out, and named in the finding (the push measured at a flexure's beam's middle is as far
              // from either as the beam is thick, so it is told the same way)
              const fixtureAt = new Map();
              const onFixture = (p) => {
                if (empty(fixtures)) return false;
                const k = `${p[0]},${p[1]}`;
                if (!fixtureAt.has(k)) fixtureAt.set(k, distanceTo(fixtures, p) < distanceTo(G, p));
                return fixtureAt.get(k);
              };
              const onFixtures = new Set();
              const bears = (L) => {
                if (onFixture(L.at)) {
                  onFixtures.add(L.by);
                  return false;
                }
                return onTied(L.at);
              };
              // (and so is a spring rooted on such a piece: what it pulls with goes into that piece, not the plate. Each one
              // left out is named in the finding)
              const untied = new Set();
              const loadsAt = (step) =>
                [
                  ...fixedLoads(sim.sys, Float64Array.from(step.q))
                    .filter((L) => {
                      if (onTied(L.at)) return true;
                      untied.add(sim.beamOf[L.beam]);
                      return false;
                    })
                    .map((L) => ({
                      kind: 'spring',
                      by: sim.beamOf[L.beam],
                      at: L.at,
                      force: L.force,
                      moment: L.moment,
                    })),
                  ...(step.blows
                    ? step.blows.map((b) => ({
                        kind: 'contact',
                        by: b.by,
                        at: b.at,
                        force: b.force,
                        moment: 0,
                        blow: b,
                      }))
                    : (step.forces || [])
                        .filter((x) => x.kind === 'contact' && (x.on === 'ground') !== (x.by === 'ground'))
                        // (each face of a contact that bears on the frame in more than one place or way, on its own)
                        .flatMap((x) =>
                          (x.faces || [x]).map((c) => ({
                            kind: 'contact',
                            by: x.on === 'ground' ? x.by : x.on,
                            at: c.at,
                            force: x.on === 'ground' ? c.force : [-c.force[0], -c.force[1]],
                            moment: 0,
                            ...(x.faces ? { face: true } : {}),
                          })),
                        )
                  ).filter(bears),
                ].map((L) =>
                  L.kind === 'contact' && L.by in halfOf ? { ...L, half: halfNear(L.by, L.at, step.q) } : L,
                );
              // How hard what bears on it can bend it: its loads but those where it's held (a spring rooted in the grip bends
              // nothing, however hard it pulls)
              const onHeld = (p) => {
                const { i, j } = cellAt(solidAt(p)),
                  e = j * nx + i;
                return fill[e] >= 0.5 && held[e] > 0.5;
              };
              const total = (loads) => loads.reduce((a, L) => a + (onHeld(L.at) ? 0 : Math.hypot(...L.force)), 0);
              // The physics' steps, a run of them for each transition (the same number each), and the frames the checks have,
              // a run of them for each transition too, with the parts where they were then
              const per =
                sim.transitions.length && sim.frames.length % sim.transitions.length === 0
                  ? sim.frames.length / sim.transitions.length
                  : 0;
              const runs = [];
              for (const x of frames) {
                const r = runs.at(-1);
                if (r && r[0].from === x.from && r[0].to === x.to && x.t > r.at(-1).t) r.push(x);
                else runs.push([x]);
              }
              // Each moment to load the frame at, gathered first, then solved a few at a time (the plate's stiffness is the
              // same each time, so it's worked out once): the moment and its loads; the frame's forces from them (nodalOf),
              // and where the parts are then, if the shot has to work that out, are made only as each is solved
              const cases = [],
                movedLoads = {};
              const loadAt = (tr, step, fr) => {
                const loads = loadsAt(step),
                  hand = (step.forces || [])
                    .filter((x) => x.kind === 'hand')
                    .reduce((a, x) => a + Math.hypot(...x.force), 0);
                const when = {
                  from: tr.from,
                  to: tr.to,
                  t: step.t,
                  ...(tr.shot ? { shot: true } : {}),
                  loads: sharesOf(loads),
                  ...(hand > 1e-3 ? { hand: +hand.toFixed(3) } : {}),
                };
                cases.push({ tr, fr, loads, when });
              };
              const nodalOf = ({ loads }) => {
                const nodal = new Float64Array(g.dofs);
                // Each load to the corners of its cell: the force shared as the point's place in the cell, the moment as a couple
                for (const L of loads) {
                  const P = solidAt(L.at),
                    away = movedBy(L, P),
                    c = cellAt(P),
                    cs = cornersOf(c),
                    r = cs.map(([, , [i, j]]) => [x0 + i * side - P[0], y0 + j * side - P[1]]),
                    rr = r.reduce((a, [rx, ry]) => a + rx * rx + ry * ry, 0) || 1;
                  if (away > 0) {
                    const k = `${L.kind}|${L.by}`;
                    movedLoads[k] = {
                      kind: L.kind,
                      by: L.by,
                      distance: Math.max(movedLoads[k]?.distance ?? 0, +away.toFixed(3)),
                    };
                  }
                  cs.forEach(([n, w], k) => {
                    nodal[2 * n] += L.force[0] * w - (L.moment * r[k][1]) / rr;
                    nodal[2 * n + 1] += L.force[1] * w + (L.moment * r[k][0]) / rr;
                  });
                }
                return nodal.some((x) => Math.abs(x) > 1e-12) ? nodal : null;
              };
              // One moment, solved: the frame bent, and every gap to what moves (where it was then) checked on it
              const bendAt = ({ tr, fr, when }, u) => {
                const at = (p) => {
                  let dx = 0,
                    dy = 0;
                  for (const [n, w] of cornersOf(cellAt(p))) {
                    dx += w * u[2 * n];
                    dy += w * u[2 * n + 1];
                  }
                  return [dx, dy];
                };
                // The frame's outline, finely, moved as it bends
                let here = 0;
                const fine = split(G, side),
                  moves = fine.map((o) =>
                    o.map((p) => {
                      const d = at(p);
                      here = Math.max(here, Math.hypot(...d));
                      return d;
                    }),
                  );
                const bent = union([
                  fine.map((o, k) => o.map((p, i) => [p[0] + moves[k][i][0], p[1] + moves[k][i][1]])),
                ]);
                if (here > most) {
                  most = here;
                  shown = { state: tr.to, ...when, outline: fine, moves };
                }
                // What moves where it is then, and what's loose (a disc, waiting in its channel) where it was put
                // (a loose part lies in the frame and goes where the frame round it goes: moved as the frame at its edge moves on
                // average, so what's checked is its slot closing on it, not the frame bending past where it was put). In the
                // shot, the loose part is where the shot has it then, flying down its barrel
                const carried = (shape) => {
                  const pts = shape.flat(),
                    d = pts.reduce(
                      (a, p) => {
                        const m = at(p);
                        return [a[0] + m[0] / pts.length, a[1] + m[1] / pts.length];
                      },
                      [0, 0],
                    );
                  return shape.map((l) => l.map(([x, y]) => [x + d[0], y + d[1]]));
                };
                const flying = (n) => tr.shot && fr?.parts?.[n];
                const there = {
                  ...Object.fromEntries(
                    Object.entries(fr?.parts || {}).filter(([n]) => n !== 'ground' && !spec.free?.[n]),
                  ),
                  ...Object.fromEntries(
                    Object.entries(spec.free || {}).map(([n, x]) => [n, flying(n) ? fr.parts[n] : all(x.shape)]),
                  ),
                };
                const thereBent = Object.fromEntries(
                  Object.entries(there).map(([n, sh]) => [n, spec.free?.[n] && !flying(n) ? carried(sh) : sh]),
                );
                for (const [n, shape] of Object.entries(there)) {
                  const moved = thereBent[n],
                    before = gapBetween(G, shape, gap * 2) ?? gap * 2,
                    after = area(intersect(bent, moved)) > AREA ? 0 : (gapBetween(bent, moved, gap * 2) ?? gap * 2);
                  const closed = before - after;
                  if (closed > 0.01 && (!worst || after < worst.after))
                    worst = {
                      part: n,
                      state: tr.to,
                      ...when,
                      before,
                      after,
                      closed,
                      at: box(intersect(grow(bent, gap), shape)),
                    };
                }
              };
              // The step's end (what moves where the checks last have it, a step of the physics before at most), and the step
              // where most bears on the frame (a catch ridden over, a pull at its peak part-way), of those the checks have the
              // parts for (every other one)
              const worstAndEnd = (tr, steps, run, last) => {
                const kept = steps.filter((x) => run.some((y) => Math.abs(y.t - x.t) < 1e-9));
                const peak = kept
                  .map((x) => ({ x, w: total(loadsAt(x)) }))
                  .reduce((a, b) => (b.w > a.w + 1e-9 ? b : a), { x: last, w: total(loadsAt(last)) }).x;
                for (const step of peak === last ? [last] : [peak, last])
                  loadAt(tr, step, run.find((y) => Math.abs(y.t - step.t) < 1e-9) ?? run.at(-1));
              };
              sim.transitions.forEach((tr, ti) => {
                const steps = per
                  ? sim.frames.slice(ti * per, (ti + 1) * per)
                  : sim.frames.filter((x) => x.from === tr.from && x.to === tr.to);
                const nth = sim.transitions.slice(0, ti).filter((x) => x.from === tr.from && x.to === tr.to).length,
                  run = runs.filter((r) => r[0].from === tr.from && r[0].to === tr.to)[nth] || [];
                worstAndEnd(tr, steps, run, steps.at(-1) ?? { t: 1, q: tr.end, forces: [] });
              });
              // The shot as well: its blows on the frame (a disc pressing open the barrel it flies down, a pusher striking its
              // stop), each at the moment of its peak, wherever that falls between the frames kept, with every other blow on
              // the frame then; and the frame kept where most bears on it, and the end. A blow is loaded with its fair push,
              // not the contact's peak (see shotBlows)
              if (sim.fire?.frames?.length) {
                const to = `${spec.fire.from}, fired`,
                  tr = { from: spec.fire.from, to, shot: true },
                  run = frames.filter((x) => x.from === to && x.to === to),
                  { steps, moments } = shotBlows(sim.fire);
                worstAndEnd(tr, steps, run, steps.at(-1));
                for (const step of moments)
                  loadAt(
                    tr,
                    step,
                    run.find((y) => Math.abs(y.t - step.t) < 1e-9) ?? (() => ({ parts: shotParts(step.q) })),
                  );
              }
              // Every moment solved, in turn, a few at a time; one the frame, as it's held, can slide or turn under (nothing
              // to measure its bending against) is said, once
              // A moment of the shot with blows in it is solved in two: its blows, and the rest (the springs' pull), so
              // that the blows' bending can be kept to the energy the shot has (blowBent)
              const solve = frameSolver({ g, fill, material, height, fixed }),
                shotEnergy = shotEnergyOf(sim.fire);
              for (let k = 0; k < cases.length; k += FRAME_BATCH) {
                const batch = cases
                    .slice(k, k + FRAME_BATCH)
                    .map((c) => {
                      const blows = c.when.shot && shotEnergy > 0 ? c.loads.filter((L) => L.blow) : [];
                      const pieces = blows.length ? [c.loads.filter((L) => !L.blow), blows] : [c.loads];
                      return { c, nodal: pieces.map((loads) => nodalOf({ loads })) };
                    })
                    .filter((x) => x.nodal.some(Boolean)),
                  us = solve(batch.flatMap((x) => x.nodal.filter(Boolean)));
                let next = 0;
                for (const { c, nodal } of batch) {
                  const got = nodal.map((n) => (n ? us[next++] : null));
                  if (got.some((u, i) => nodal[i] && !u)) {
                    unheld ||= c.tr;
                    continue;
                  }
                  const { u, kept } = nodal.length === 1 ? { u: got[0], kept: null } : blowBent(nodal, got, shotEnergy);
                  bendAt(
                    {
                      ...c,
                      when: kept ? { ...c.when, kept } : c.when,
                      fr: typeof c.fr === 'function' ? c.fr() : c.fr,
                    },
                    u,
                  );
                }
              }
              // The springs left out, rooted on a piece of frame the plate doesn't join to where it's held
              // and the pushes on fixtures, which the print leaves out
              const apart = [...untied],
                onFixed = [...onFixtures],
                leftOut =
                  (apart.length
                    ? ` (left out: ${apart.map(what).join(', ')}, rooted on a piece of the frame that doesn't join the rest where it is held, so ${apart.length > 1 ? 'they pull' : 'it pulls'} on that piece alone)`
                    : '') +
                  (onFixed.length
                    ? ` (left out: ${onFixed.map((n) => `${what(n)}'s push`).join(', ')} on a fixture, another layer's part that this print leaves out, so ${onFixed.length > 1 ? 'they bear' : 'it bears'} on that part, not on this frame)`
                    : ''),
                untiedValues = {
                  ...(apart.length ? { untied: apart } : {}),
                  ...(onFixed.length ? { fixtures: onFixed } : {}),
                };
              // The loads that landed where there is no frame, put on the nearest of it: each named, with how far it was moved
              const shifted = Object.values(movedLoads).sort((a, b) => b.distance - a.distance),
                movedNote = shifted.length
                  ? ` (put on the nearest frame, as ${shifted.length > 1 ? 'they land' : 'it lands'} where there is none: ${shifted.map((m) => `${what(m.by)}'s ${m.kind === 'spring' ? 'root' : 'push'} ${m.distance.toFixed(2)} mm`).join(', ')})`
                  : '',
                movedValues = shifted.length ? { moved: shifted } : {};
              // A frame held only at a spot, small beside the frame, turns about it: what it bends is not the frame's
              if (hold.spot && !unheld)
                f(
                  'warn',
                  `the frame is held only over ${hold.across.toFixed(2)} mm, near (${hold.at.map((x) => x.toFixed(1)).join(', ')}), on a frame ${size.toFixed(1)} mm long: held at a spot, it turns about it under load, and how far it bends is not to be trusted. Say where it is held with grip, over more of the frame (by default, its back quarter)`,
                  'lamina.frame',
                  { held: hold.across, at: hold.at, size },
                );
              if (unheld)
                f(
                  'warn',
                  `the frame isn't held where its springs, or what pushes on it, load it (${unheld.shot ? `in the shot from ${unheld.from}` : `${unheld.from} to ${unheld.to}`}), so how it bends can't be worked out: say where it is held with grip (by default, its back quarter)${leftOut}`,
                  'lamina.frame',
                  { from: unheld.from, to: unheld.to, ...(unheld.shot ? { shot: true } : {}), ...untiedValues },
                );
              // A load moved further than two of the plate's cells is far from where it really bears: how the frame bends
              // there is a guess
              // (what to do is said for each kind: a flexure rooted off the frame is rooted in it; a push where there is no
              // frame has the frame drawn out to it, unless what it bears on is another layer's part, a fixture)
              const far = shifted.filter((m) => m.distance > 2 * side),
                advice = [
                  ...(far.some((m) => m.kind === 'spring') ? ['root the flexure in the frame'] : []),
                  ...(far.some((m) => m.kind !== 'spring')
                    ? [
                        "draw the frame out to where the push bears, or, if it bears on another layer's part, give that part as a fixture",
                      ]
                    : []),
                ].join('; and ');
              if (far.length)
                f(
                  'warn',
                  `${far.map((m) => `${what(m.by)}'s ${m.kind === 'spring' ? 'root' : 'push'}`).join(', ')} ${far.length > 1 ? 'land' : 'lands'} where there is no frame, up to ${far[0].distance.toFixed(2)} mm from it, so the frame check put ${far.length > 1 ? 'them' : 'it'} on the nearest frame and how the frame bends there is a guess: ${advice}`,
                  'lamina.frame',
                  { moved: far, cell: side },
                );
              // When it was loaded, and with what (the three that bear hardest), for the finding
              const momentOf = (w) =>
                w.shot
                  ? `in the shot from ${w.from}, ${(w.t * 1000).toFixed(1)} ms after it lets go`
                  : w.t >= 1 - 1e-9
                    ? `at ${w.to}`
                    : `going from ${w.from} to ${w.to}, ${Math.round(w.t * 100)}% of the way`;
              const withWhat = (w) =>
                `${w.loads
                  .slice(0, 3)
                  .map(
                    (s) =>
                      `${what(s.by)} ${s.kind === 'spring' ? 'pulling' : 'pushing'} ${s.force.toFixed(2)} N${s.face ? ' on one face of the frame' : ''}${s.blow ? ` (its blow, ${s.blow.impulse.toFixed(3)} N ms over ${s.blow.duration.toFixed(3)} ms: the push that passes that in that time; ${s.blow.peak.toFixed(1)} N at its peak)` : ''}`,
                  )
                  .join(
                    ', ',
                  )}${w.loads.length > 3 ? ' and more' : ''}${w.hand ? ` (the hand's ${w.hand.toFixed(2)} N comes back to the frame where it is held)` : ''}`;
              // When the most it bends is under blows kept to the shot's energy, by how much they were kept back
              const keptNote = shown?.kept
                ? ` (where it bends most, the blows on it held as steady pushes would put ${shown.kept.work >= 1000 ? `${(shown.kept.work / 1000).toFixed(1)} J` : `${shown.kept.work.toFixed(0)} mJ`} into the frame, more than the ${shown.kept.energy.toFixed(1)} mJ the shot stores, so they bend it as far as that energy does)`
                : '';
              if (most > 0) {
                const w = worst,
                  where =
                    w && !empty(w.at) && Number.isFinite(w.at.lo[0])
                      ? ` near (${((w.at.lo[0] + w.at.hi[0]) / 2).toFixed(1)}, ${((w.at.lo[1] + w.at.hi[1]) / 2).toFixed(1)})`
                      : '';
                const level = !w ? 'pass' : w.after <= 0.02 ? 'fail' : w.after < gap / 2 ? 'warn' : 'pass';
                f(
                  level,
                  w
                    ? `the frame bends up to ${most.toFixed(2)} mm under the flexures' pull and what pushes on it${keptNote}; ${momentOf(w)}, with ${withWhat(w)}, it closes ${w.closed.toFixed(2)} mm towards ${what(w.part)}${where}, leaving ${w.after.toFixed(2)} mm${leftOut}${movedNote}${level === 'fail' ? ': it pinches it. Stiffen the frame there, or tie it across' : ''}`
                    : `the frame bends up to ${most.toFixed(2)} mm under the flexures' pull and what pushes on it (most ${momentOf(shown)}, with ${withWhat(shown)})${keptNote}, closing no gap to what moves${leftOut}${movedNote}`,
                  'lamina.frame',
                  { most, size, ...(w || {}), shown, ...untiedValues, ...movedValues },
                );
                // A figure past the frame's own size is no bend of a printed frame: the plate is held too little, or too
                // far from what loads it, for the figure to mean anything (the finding above still says what it closes)
                if (most > size)
                  f(
                    'warn',
                    `the frame bends ${most.toFixed(0)} mm under what loads it (most ${momentOf(shown)}), more than its own ${size.toFixed(1)} mm: no frame bends that far, so it is held too little, or too far from what loads it, for the figure to mean anything. Hold it nearer where it is loaded (grip), or stiffen it between the two`,
                    'lamina.frame',
                    { most, size, unbelievable: true },
                  );
              } else if ((apart.length || onFixed.length) && !unheld)
                f('pass', `the frame isn't bent by what loads it${leftOut}`, 'lamina.frame', {
                  most: 0,
                  ...untiedValues,
                });
              return { findings: findings.slice(frameStart) };
            },
          )
        : null;
  if (frameKept) {
    findings.splice(frameStart);
    findings.push(...frameKept.findings);
  }

  mark('frame');
  // ---- across the plane: each moving body pushed across the print by the hand's pull 15° off the plane (a finger a
  // little off it), wherever on it that moves it most; a lamina's flexures are stiff bending across it but soft twisting,
  // so a body on long thin arms tips out of the plane. It is pushed at every corner of the hull of its outline, not only
  // the one farthest from what holds it: a nearer one can be far softer (of a bar with one end guided, the free end), and
  // worstPush says why no push inside the hull need be tried. A corner close to what holds it moves it little, and is
  // then not the one named. Bridges over it hold it from lifting, floors under it from dropping ----
  if (spec.check?.across !== false) {
    const peak = Math.max(
      0,
      ...sim.transitions.flatMap((tr) => tr.curve.flatMap((c) => c.points.map(([, F]) => Math.abs(F)))),
    );
    const push = spec.check?.side ?? Math.max(1, peak * Math.sin(rad(15))); // (a finger pulling 15° off the plane)
    // A pin holds what turns on it to what it's on, both ways (the cap over it, the floor under it), at the ring
    // where they overlap, after the lift between them
    const pinHolds = pinsOf.flatMap((P) =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3,
          R = P.r + P.c + P.lip / 2;
        return {
          body: P.to,
          ...(P.from === 'ground' ? {} : { to: P.from }),
          at: [P.at[0] + R * Math.cos(a), P.at[1] + R * Math.sin(a)],
          k: material.E * height,
          gap: P.lift,
        };
      }),
    );
    // (the flexures between the bodies are solved for once here, not again for each push: a round part has many corners)
    const pushed = acrossThePlane(sim.sys);
    for (const b of new Set(Object.values(joints).map((j) => j.to))) {
      if (!sim.sys.body[b] || sim.sys.body[b].fixed) continue;
      const hull = hullOf(parts[b].shape.flat());
      // (each with its play: a guide's ridge moves the print gap in its groove before it bears, a bridge or a floor its
      // own gap; held rigidly, a printed part looked held where it wobbles)
      const holds = (top) =>
        [
          ...cuts
            .filter((x) => x.body === b && top === !x.bottom)
            .flatMap((x) =>
              x.shape.flat().map((at) => ({ at, gap: x.gap ?? gap, ...(x.owner ? { to: x.owner } : {}) })),
            ),
          ...arches
            .filter((x) => x.body === b && !top)
            .flatMap((x) => x.shape.flat().map((at) => ({ at, gap: x.gap ?? gap }))),
          ...guidesHeld.filter((x) => x.body === b).flatMap((x) => x.shape.flat().map((at) => ({ at, gap }))),
        ].map((h) => ({ body: b, k: 1e3, ...h }));
      const springs = { up: [...holds(true), ...pinHolds], down: [...holds(false), ...pinHolds] };
      const arms = new Set(
          Object.entries(joints)
            .filter(([, j]) => j.to === b)
            .map(([n]) => n),
        ),
        beams = Object.keys(sim.beamOf).filter((x) => arms.has(sim.beamOf[x]));
      const worst = worstPush(hull, (at, up) => {
        const r = pushed({
            loads: [{ body: b, at, force: up ? push : -push }],
            springs: up ? springs.up : springs.down,
          }),
          body = Math.max(...hull.map((p) => Math.abs(r.lift(b, p)))),
          arm = Math.max(0, ...beams.map((x) => r.most(x)));
        return { most: Math.max(body, arm), arm: arm > body, touching: r.touching };
      });
      const level = worst.most > 1 ? 'fail' : worst.most > gap ? 'warn' : 'pass';
      f(
        level,
        `${b}: pushed ${push.toFixed(1)} N across the plane at (${worst.at.map((x) => x.toFixed(1)).join(', ')})${worst.between ? ', between two of its corners or shared by the two' : ''} (the hand's pull 15° off the plane), ${worst.arm ? 'the flexures holding it move' : 'it moves'} ${worst.most.toFixed(2)} mm out of the plane, its guides' play included${level === 'pass' ? '' : `: it flexes out of the plane, ${level === 'fail' ? 'far' : 'more than the print gap'}. Trap it across the plane (a guide or a bridge), or stiffen what holds it`}`,
        'lamina.across',
        { body: b, most: worst.most, push, at: worst.at },
      );
    }
  }
}
