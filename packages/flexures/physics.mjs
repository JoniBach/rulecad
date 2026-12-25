// A lamina mechanism, solved as it would behave: its flexures as beams that bend as far as they bend (beams.mjs), its
// bodies rigid, touching where they meet, and a hand that drives, holds or lets go of each joint as the sequence says.
// What comes out: the force the hand needs along each step (a force curve), where a latch lets go and how hard the
// trigger was pulled then, whether a catch holds when let go of, the strain in each flexure, and the shapes, bent as
// they bend, for an animation.
//
// The hand, step by step (from one state to the next):
//   a joint the next state sets to a new value is driven there (a stiff spring pulls its body's centre along the way
//   the kinematic model moves it), unless the next state is one a catch holds it in: then it's let go of
//   a joint the next state sets to the same value stays held, if the hand had it, unless a catch holds it there: then
//   it's let go of too, so the catch takes the load and not the hand
//   a joint the next state doesn't set is let go of, if the hand had it
//   everything else moves only as the springs and the contacts make it
// Letting go is gradual: the hand's spring softens to nothing over the step, so the mechanism finds where it rests.
import { beamSystem, equilibrium, shapeOf, energyOf, fixedLoads } from './beams.mjs';
import { kindOf } from './kinds.mjs';
import { rowCrossings } from '@rulecad/fea/geom';

// PHYS_DEBUG=1 (in Node): the solver's steps on stderr. Asked of globalThis, so a browser, which has no process, runs the same
const DEBUG = !!globalThis.process?.env?.PHYS_DEBUG;

const HAND = 1000; // N/mm: a hand's grip on a part it holds or drives (stiff beside any spring here)
const LEAP = 1; // mm: a free body jumping further than this in one step has been let go of (a latch released)

// ---------- centrelines ----------
/**
 * A flexure's centre lines in its own frame (root at the origin, along x), with the thickness of each span: its entry
 * in the registry (kinds.mjs) draws them. Null when there isn't one beam theory can follow (a notch, a cartwheel);
 * a kind with no entry is refused (code `flexure.kind`).
 * @param {string} kind @param {object} p the generator's parameters
 * @returns {{ path: number[][], thickness: number[] }[] | null}
 */
export function centrelines(kind, p) {
  const k = kindOf(kind, 'no centre lines for');
  return k.centrelines ? k.centrelines(p) : null;
}

// ---------- contact ----------
// A shape's signed distance on a grid (negative inside), worked out once: a contact query is then one interpolation,
// and the walls it sees are smooth, which Newton's method likes
function sdfOf(loops, h, margin) {
  const { lo, hi } = boxOf(loops),
    x0 = lo[0] - margin,
    y0 = lo[1] - margin,
    nx = Math.ceil((hi[0] - lo[0] + 2 * margin) / h) + 1,
    ny = Math.ceil((hi[1] - lo[1] + 2 * margin) / h) + 1;
  const d = new Float32Array(nx * ny),
    edges = loops.flatMap((l) => l.map((a, k) => [a, l[(k + 1) % l.length]]));
  // Edges in buckets a margin square: a cell only measures to the edges within its margin (further, it reads as the
  // margin: nothing reaches that far)
  const B = margin,
    bucket = new Map(),
    key = (i, j) => `${i},${j}`;
  for (const e of edges) {
    const [a, b] = e;
    for (let i = Math.floor(Math.min(a[0], b[0]) / B); i <= Math.floor(Math.max(a[0], b[0]) / B); i++)
      for (let j = Math.floor(Math.min(a[1], b[1]) / B); j <= Math.floor(Math.max(a[1], b[1]) / B); j++) {
        const k = key(i, j);
        if (!bucket.has(k)) bucket.set(k, []);
        bucket.get(k).push(e);
      }
  }
  for (let j = 0; j < ny; j++) {
    const y = y0 + j * h,
      xs = rowCrossings(loops, y);
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * h,
        bi = Math.floor(x / B),
        bj = Math.floor(y / B),
        list = [];
      for (let a = bi - 1; a <= bi + 1; a++)
        for (let b = bj - 1; b <= bj + 1; b++) {
          const l = bucket.get(key(a, b));
          if (l) list.push(...l);
        }
      let best = margin * margin;
      for (const [a, b] of list) {
        const ex = b[0] - a[0],
          ey = b[1] - a[1],
          len2 = ex * ex + ey * ey,
          u = len2 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / len2)) : 0;
        const dx = x - a[0] - u * ex,
          dy = y - a[1] - u * ey,
          dd = dx * dx + dy * dy;
        if (dd < best) best = dd;
      }
      let inside = false;
      for (const c of xs) {
        if (c > x) break;
        inside = !inside;
      }
      d[j * nx + i] = inside ? -Math.sqrt(best) : Math.sqrt(best);
    }
  }
  return { x0, y0, nx, ny, h, d };
}
// The signed distance and its gradient at a point (bilinear); null outside the grid (far from the shape)
function sdfAt(g, x, y) {
  const fx = (x - g.x0) / g.h,
    fy = (y - g.y0) / g.h,
    i = Math.floor(fx),
    j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.ny - 1) return null;
  const u = fx - i,
    v = fy - j,
    k = j * g.nx + i,
    a = g.d[k],
    b = g.d[k + 1],
    c = g.d[k + g.nx],
    e = g.d[k + g.nx + 1];
  return {
    s: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v,
    gx: ((b - a) * (1 - v) + (e - c) * v) / g.h,
    gy: ((c - a) * (1 - u) + (e - b) * u) / g.h,
  };
}
// The distance alone, as sdfAt gives it, with nothing made to hold it: most contact queries end here, touching nothing.
// Outside the grid it is `far`
function distanceAt(g, x, y, far) {
  const fx = (x - g.x0) / g.h,
    fy = (y - g.y0) / g.h,
    i = Math.floor(fx),
    j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.ny - 1) return far;
  const u = fx - i,
    v = fy - j,
    k = j * g.nx + i;
  return (
    g.d[k] * (1 - u) * (1 - v) + g.d[k + 1] * u * (1 - v) + g.d[k + g.nx] * (1 - u) * v + g.d[k + g.nx + 1] * u * v
  );
}
const boxOf = (loops) => {
  const lo = [Infinity, Infinity],
    hi = [-Infinity, -Infinity];
  for (const l of loops)
    for (const [x, y] of l) {
      lo[0] = Math.min(lo[0], x);
      lo[1] = Math.min(lo[1], y);
      hi[0] = Math.max(hi[0], x);
      hi[1] = Math.max(hi[1], y);
    }
  return { lo, hi };
};
// Points along a shape's outline, `ds` apart
const sample = (loops, ds) =>
  loops.flatMap((l) =>
    l.flatMap((a, k) => {
      const b = l[(k + 1) % l.length],
        n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / ds));
      return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    }),
  );

// Outline points in runs of a few neighbours, in their order, each with a circle round it (its middle and radius), so
// a whole run far from a shape is passed over at one look: RUN points at most, cut where the next is over `apart` away
const RUN = 8;
function runsOf(points, apart) {
  const runs = [];
  let run = null;
  for (const p of points) {
    const last = run?.at(-1);
    if (!last || run.length === RUN || Math.hypot(p[0] - last[0], p[1] - last[1]) > apart) runs.push((run = []));
    run.push(p);
  }
  return runs.map((list) => {
    const { lo, hi } = boxOf([list]),
      middle = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    return {
      points: list,
      middle,
      radius: Math.max(...list.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1]))),
    };
  });
}
// Whether p, along x or along y, is past both ends of an element (a and b) by more than r, on the same side: too far to
// touch it, so its distance need not be worked out
const beyond = (p, a, b, r) => (p < a - r && p < b - r) || (p > a + r && p > b + r);
const HAIR = 1e-6; // mm: more than the rounding in any of these, so nothing that touches is passed over

/**
 * The mechanism as beams and bodies, before anything moves: what the solve and the checks share. Cheap, so a build
 * that has the solve's results kept (cache.mjs) makes it afresh and reads them against it.
 * @param {object} m as simulate's @returns {{ skipped?: string[], sys?, bodies?, outline?, centre?, beams?, beamOf?, loose? }}
 */
export function systemOf(m) {
  const { parts, joints, material, height } = m,
    missing = Object.entries(joints)
      .filter(([, j]) => !j.kind || !centrelines(j.kind, j.params))
      .map(([n]) => n);
  if (missing.length) return { skipped: missing };
  // Bodies: the ground and each rigid body, about its box's centre
  const bodies = {},
    outline = {},
    centre = {};
  const loose = m.loose || {}; // parts that aren't joined to anything (a disc): they move only when pushed, and fire
  for (const [n, p] of [...Object.entries(parts).filter(([, p]) => p.kind !== 'flexure'), ...Object.entries(loose)]) {
    const { lo, hi } = boxOf(p.shape);
    centre[n] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    bodies[n] = { at: centre[n], fixed: p.kind === 'ground', loose: !!loose[n] };
    outline[n] = p.shape;
  }
  // Beams: each joint's centrelines, placed
  const place = (j, [x, y]) => [
    j.place[0] * x + j.place[1] * y + j.place[2],
    j.place[3] * x + j.place[4] * y + j.place[5],
  ];
  const beams = [],
    beamOf = {};
  for (const [n, j] of Object.entries(joints))
    centrelines(j.kind, j.params).forEach((c, i) => {
      const name = `${n}#${i}`;
      beamOf[name] = n;
      beams.push({
        name,
        path: c.path.map((p) => place(j, p)),
        thickness: c.thickness,
        width: height,
        E: material.E,
        from: j.from,
        to: j.to,
      });
    });
  const pins = Object.entries(joints)
    .filter(([, j]) => j.pin)
    .map(([n, j]) => ({ name: n, from: j.from, to: j.to, at: j.pin.at, E: material.E, width: height }));
  const sys = beamSystem({ bodies, beams, pins, segments: 20 });
  return { sys, bodies, outline, centre, beams, beamOf, loose };
}

/**
 * The mechanism, solved through its sequence.
 * @param {object} m lamina's own: { parts, joints, material, height, gap, states, sequence, holds, kinematic (values →
 *   each body's transform, as [a, b, c, d, e, f]) }
 * @param {{ steps?: number, contact?: number, friction?: number, system?: object, iterations?: number }} [o] steps
 *   along each transition (default 24); contact stiffness (N/mm a point); friction between bodies that touch (default
 *   0); the system from systemOf, if made already; the most Newton iterations the solver takes at a step (default 80).
 *   A step that doesn't settle in them is tried again in 2, 4 and 8 smaller steps from the last; one that still doesn't
 *   is kept as it was and listed in its transition's `unsettled` (the share of the way, t), and its frame has `settled:
 *   false`. `strainSettled` says, for each flexure, whether the step its most strain came from settled. (The most a hand
 *   pulls or pushes is read by lamina, from its spec, not here.)
 */
export function simulate(m, { steps = 24, contact, friction = 0, system, iterations = 80 } = {}) {
  const { joints, material, height } = m,
    S = system ?? systemOf(m);
  if (S.skipped) return { skipped: S.skipped };
  const { sys, bodies, outline, centre, beams, beamOf, loose } = S;

  // Contact: each moving body's outline points against every other body, each beam's nodes against every body but its
  // own two (and against the one it's rooted on, past its root: below), and against the other flexures; a penalty
  // spring on how far each goes in
  const gap = m.gap,
    k = contact ?? 50 * material.E * height * 1e-3,
    ds = Math.max(0.2, gap);
  const names = Object.keys(bodies),
    pts = Object.fromEntries(names.map((n) => [n, sample(outline[n], ds)])),
    boxes = Object.fromEntries(names.map((n) => [n, boxOf(outline[n])]));
  // A fixed body's outline points, in buckets 5 mm square, so only those near a moving body are tested
  const BUCKET = 5,
    buckets = Object.fromEntries(
      names
        .filter((n) => bodies[n].fixed)
        .map((n) => {
          const map = new Map();
          for (const p of pts[n]) {
            const k = `${Math.floor(p[0] / BUCKET)},${Math.floor(p[1] / BUCKET)}`;
            if (!map.has(k)) map.set(k, []);
            map.get(k).push(p);
          }
          return [n, new Map([...map].map(([key, list]) => [key, runsOf(list, 2 * ds)]))];
        }),
    ),
    ownRuns = Object.fromEntries(names.filter((n) => !bodies[n].fixed).map((n) => [n, runsOf(pts[n], 2 * ds)]));
  // (A's outline points that may lie in the box from lo to hi, in runs)
  const near = (A, lo, hi) => {
    if (!buckets[A]) return ownRuns[A];
    const out = [];
    for (let i = Math.floor(lo[0] / BUCKET); i <= Math.floor(hi[0] / BUCKET); i++)
      for (let j = Math.floor(lo[1] / BUCKET); j <= Math.floor(hi[1] / BUCKET); j++) {
        const b = buckets[A].get(`${i},${j}`);
        if (b) out.push(...b);
      }
    return out;
  };
  const t0 = Date.now(),
    reach = 2 + Math.max(...beams.map((b) => Math.max(...b.thickness))),
    sdfs = Object.fromEntries(names.map((n) => [n, sdfOf(outline[n], Math.min(0.12, gap / 2.5), reach)]));
  if (DEBUG)
    console.error(
      'sdfs',
      Date.now() - t0,
      'ms',
      Object.fromEntries(names.map((n) => [n, sdfs[n].nx * sdfs[n].ny])),
      'dofs',
      sys.dofs,
    );
  // Where each body is now, worked out once for all the points tested against it: its middle, and its turn's cosine and
  // sine (a fixed one stays as it is drawn)
  const pose = Object.fromEntries(
    names.map((n) => [n, { x: centre[n][0], y: centre[n][1], tx: 0, ty: 0, f: 0, cs: 1, sn: 0 }]),
  );
  const place = (q) => {
    for (const n of names) {
      if (bodies[n].fixed) continue;
      const P = pose[n],
        d = sys.body[n].dof;
      P.tx = q[d];
      P.ty = q[d + 1];
      P.f = q[d + 2];
      P.cs = Math.cos(P.f);
      P.sn = Math.sin(P.f);
    }
  };
  // How finely each shape's distance is told at a look: the distance read at one place is within `rough` of the shape's
  // own (its grid's cells are h across), so a circle of points whose middle reads further off than its radius and twice
  // that has none that touches
  const rough = Object.fromEntries(names.map((n) => [n, Math.SQRT2 * sdfs[n].h + HAIR]));
  // Whether a run of A's points is clear of B, all of it, by its circle: outside B's box, or far from its outline
  const runClear = (run, A, B) => {
    const a = pose[A],
      b = pose[B],
      bb = boxes[B],
      r = run.radius + HAIR,
      rx = run.middle[0] - a.x,
      ry = run.middle[1] - a.y,
      dx = a.x + a.tx + a.cs * rx - a.sn * ry - b.x - b.tx,
      dy = a.y + a.ty + a.sn * rx + a.cs * ry - b.y - b.ty,
      x = b.x + b.cs * dx + b.sn * dy,
      y = b.y - b.sn * dx + b.cs * dy;
    if (x < bb.lo[0] - r || x > bb.hi[0] + r || y < bb.lo[1] - r || y > bb.hi[1] + r) return true;
    return distanceAt(sdfs[B], x, y, reach) > r + 2 * rough[B];
  };
  // Each node as thick as the beam is where it is (the thicker of its two elements): a beam thicker at its root than in
  // its middle mustn't touch what it passes with its root's thickness
  const tAt = new Map();
  for (const e of sys.elements)
    for (const end of [e.a, e.b]) if (end.dof != null) tAt.set(end, Math.max(tAt.get(end) || 0, e.t));
  // Which bodies each node is tested against: every body but the two its flexure joins, and the one it is rooted on
  // (`from`) as well where the node is clear of it at rest by half the gap or more. So the root, and the run of beam
  // that goes into or along that body, is not a contact, but frame in the spring's way past it is (a block near the
  // root that the spring bends up into: #398). The body at the far end (`to`) is still not tested: the arms of the
  // kit's launcher press on the pusher they drive when it does, which changes how it cocks and catches, and that
  // waits for the owner to say whether they really touch (see the change note)
  const restClear = (B, p, r) => {
    const at = sdfAt(sdfs[B], p[0], p[1]);
    return !at || at.s - r >= gap / 2;
  };
  const nodeBeam = sys.nodes.map((nd) => {
    const joint = beamOf[nd.beam],
      j = joints[joint],
      r = (tAt.get(nd) ?? beams.find((b) => b.name === nd.beam).thickness[0] ?? 1) / 2;
    return {
      nd,
      joint,
      r,
      against: names.filter((B) => B !== j.to && (B !== j.from || restClear(B, nd.at, r))),
    };
  });
  // Flexure against flexure: each flexure's free nodes against the other flexures' elements (its own are the
  // self-contact below), by distance to the segment. A node and an element that are already within half the gap of
  // touching at rest (two springs leaving one root side by side) are never a contact
  const jointNames = Object.keys(joints),
    nodesOf = Object.fromEntries(jointNames.map((jn) => [jn, nodeBeam.filter((x) => x.joint === jn)])),
    elsOf = Object.fromEntries(
      jointNames.map((jn) => [
        jn,
        sys.elements.filter((e) => beamOf[e.beam] === jn && e.a.dof != null && e.b.dof != null),
      ]),
    );
  // Each flexure's elements in runs of a few neighbours, each run in a box as it is now (boxed, below), so a node far from
  // a run passes over all of it at one look; and, for one node, the runs of those it may touch
  const elementRuns = Object.fromEntries(
      jointNames.map((jn) => [
        jn,
        Array.from({ length: Math.ceil(elsOf[jn].length / RUN) }, (_, i) => ({
          els: elsOf[jn].slice(i * RUN, (i + 1) * RUN),
          box: [0, 0, 0, 0],
        })),
      ]),
    ),
    runsFor = (jn, may) =>
      elementRuns[jn].map(({ els, box }) => ({ els: els.filter(may), box })).filter((x) => x.els.length);
  const segment = (px, py, ax, ay, bx, by) => {
    const ex = bx - ax,
      ey = by - ay,
      l2 = ex * ex + ey * ey,
      u = l2 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / l2)) : 0,
      fx = ax + u * ex,
      fy = ay + u * ey;
    return { u, fx, fy, d: Math.hypot(px - fx, py - fy) };
  };
  const crosses = [];
  for (const A of jointNames)
    for (const B of jointNames) {
      if (A === B || !nodesOf[A].length || !elsOf[B].length) continue;
      crosses.push({
        A,
        B,
        // (as far as a node of A can be from B's centreline and still touch it)
        within: Math.max(...elsOf[B].map((e) => e.t)) / 2 + Math.max(...nodesOf[A].map((x) => x.r)),
        ends: [...new Set(elsOf[B].flatMap((e) => [e.a, e.b]))],
        own: nodesOf[A].map((x) => x.nd),
        nodes: nodesOf[A].map(({ nd, r }) => ({
          nd,
          r,
          // the elements of B this node may touch: those it is clear of at rest
          runs: runsFor(
            B,
            (e) => segment(nd.at[0], nd.at[1], e.a.at[0], e.a.at[1], e.b.at[0], e.b.at[1]).d - r - e.t / 2 >= gap / 2,
          ),
        })),
      });
    }
  // A flexure's box as it is now, grown by `grow`, so pairs far apart are passed over at once
  const boxNow = (list, grow) => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const nd of list) {
      const x = nodeX[nd.dof],
        y = nodeY[nd.dof];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0 - grow, y0 - grow, x1 + grow, y1 + grow];
  };
  // A run of elements' box as it is now, grown by half the thickest
  const boxed = ({ els, box }) => {
    box[0] = box[1] = Infinity;
    box[2] = box[3] = -Infinity;
    for (const e of els) {
      const ax = nodeX[e.a.dof],
        ay = nodeY[e.a.dof],
        bx = nodeX[e.b.dof],
        by = nodeY[e.b.dof],
        grow = e.t / 2 + HAIR;
      box[0] = Math.min(box[0], ax - grow, bx - grow);
      box[1] = Math.min(box[1], ay - grow, by - grow);
      box[2] = Math.max(box[2], ax + grow, bx + grow);
      box[3] = Math.max(box[3], ay + grow, by + grow);
    }
  };
  // Self-contact: each flexure's free nodes against its own elements further along it than a few thicknesses (a wave
  // spring's legs meeting as it stacks solid, a serpentine's folds)
  const selfs = Object.keys(joints).map((jn) => {
    const els = elsOf[jn];
    let run = 0;
    const arc = new Map();
    for (const e of sys.elements.filter((e) => beamOf[e.beam] === jn)) {
      if (e.a.dof != null && !arc.has(e.a)) arc.set(e.a, run);
      run += e.L0;
      if (e.b.dof != null) arc.set(e.b, run);
    }
    const tmax = Math.max(0, ...els.map((e) => e.t));
    const skip = 3 * tmax + 1,
      mid = (e) => (arc.get(e.a) + arc.get(e.b)) / 2;
    return [...arc.keys()].map((nd) => ({
      nd,
      r: (els.find((e) => e.a === nd || e.b === nd)?.t ?? tmax) / 2,
      runs: runsFor(jn, (e) => Math.abs(mid(e) - arc.get(nd)) >= skip + e.L0 / 2),
    }));
  });
  let withLoose = false; // loose parts (a disc) only touch anything when firing
  // The forces the contacts and the hand put in where the solver last asked (the sum of their squares, N²): what's
  // left unbalanced is judged beside them, so a step that carries a push settles once it is small beside that push
  // (with nothing to judge it by, the solver chased a millionth of a newton that the distance grid can't give)
  let pushes = 0;
  const work = () => pushes;
  // Friction (Coulomb, smoothed): each point touching a body at the start of a step is anchored where it touched, in
  // that body's own frame, with the push it touched with; sliding along the face from there costs μ times that push
  // per mm (a little less within `slip` of the anchor, so the solve stays smooth). Over a step, that's a potential, so
  // the solve is as before; step by step, it's sliding friction. The firing is solved without it
  const fric = { mu: friction, anchors: null, record: null, slip: 0.01 };
  // The forces where things touch, for a picture of them: each pair's total on the first (the part whose point it is,
  // pushed out of the other), where it acts (weighted by the push), and how much of it is friction
  // (and, in the shot, each point's own push, in points: the blows on the frame are told apart by where they land)
  const meter = {
    pairs: null,
    points: null,
    get on() {
      return !!(this.pairs || this.points);
    },
    add(A, B, w, nx, ny, tx, ty) {
      if (this.points) {
        // (a point's friction, added just after its push, is the same point's: one force, so the faces it is split
        // into by the way they push see the push and its friction together)
        const last = this.points.at(-1);
        if (last && last.a === A && last.b === B && last.at[0] === w[0] && last.at[1] === w[1]) {
          last.force[0] += nx + tx;
          last.force[1] += ny + ty;
        } else this.points.push({ a: A, b: B, at: [w[0], w[1]], force: [nx + tx, ny + ty] });
      }
      if (!this.pairs) return;
      const key = `${A}|${B}`,
        p = (this.pairs[key] ??= { a: A, b: B, n: [0, 0], f: [0, 0], at: [0, 0], w: 0 }),
        m = Math.hypot(nx + tx, ny + ty);
      p.n[0] += nx;
      p.n[1] += ny;
      p.f[0] += tx;
      p.f[1] += ty;
      p.at[0] += w[0] * m;
      p.at[1] += w[1] * m;
      p.w += m;
    },
  };
  const nodeX = new Float64Array(sys.dofs), // where each node is, by its first unknown
    nodeY = new Float64Array(sys.dofs);
  const extra = (q, g, H) => {
    pushes = 0;
    place(q);
    let U = 0;
    // One point (x, y) against body B. How it moves with the unknowns: dof is its own (a node's, or its body's), null
    // where it is fixed; arm is where it is from its body's middle, turned as the body is (a node has none). key: the
    // point's own, for its anchor
    const touch = (x, y, dof, arm, r, B, key, A) => {
      const P = pose[B],
        cs = P.cs,
        sn = P.sn,
        dx = x - P.x - P.tx,
        dy = y - P.y - P.ty,
        lx = P.x + cs * dx + sn * dy,
        ly = P.y - sn * dx + cs * dy,
        bb = boxes[B];
      if (lx < bb.lo[0] - r || lx > bb.hi[0] + r || ly < bb.lo[1] - r || ly > bb.hi[1] + r) return;
      if (distanceAt(sdfs[B], lx, ly, reach) >= r) return;
      const w = [x, y],
        L = [lx, ly, dx, dy],
        dw = [];
      if (dof != null) dw.push([dof, 1, 0], [dof + 1, 0, 1]);
      if (arm) dw.push([dof + 2, -arm[1], arm[0]]);
      const at = sdfAt(sdfs[B], L[0], L[1]);
      if (!at) return;
      const pen = r - at.s;
      if (pen <= 0) return;
      const gl = Math.hypot(at.gx, at.gy) || 1,
        dlx = -at.gx / gl,
        dly = -at.gy / gl; // ∂pen/∂local: down the distance's slope, into the shape
      // How a direction in B's frame (a point's place along it) moves with the unknowns: through the point's own, and B's
      const jac = (ex, ey) => {
        const dwx = cs * ex - sn * ey,
          dwy = sn * ex + cs * ey,
          J = new Map(),
          add = (d, v) => J.set(d, (J.get(d) || 0) + v); // ∂/∂w = R(φ_B) ∂/∂local
        for (const [d, ax, ay] of dw) add(d, dwx * ax + dwy * ay);
        if (!bodies[B].fixed) {
          const b = sys.body[B].dof;
          add(b, -dwx);
          add(b + 1, -dwy);
          add(b + 2, ex * (-sn * L[2] + cs * L[3]) + ey * (-cs * L[2] - sn * L[3]));
        }
        return J;
      };
      const J = jac(dlx, dly);
      U += 0.5 * k * pen * pen;
      pushes += (k * pen) ** 2;
      if (meter.on) {
        const fx = -(cs * dlx - sn * dly) * k * pen,
          fy = -(sn * dlx + cs * dly) * k * pen;
        meter.add(A, B, w, fx, fy, 0, 0);
      } // (on A's point, pushed out of B)
      for (const [d, v] of J) g[d] += k * pen * v;
      if (H) for (const [a, va] of J) for (const [b, vb] of J) H.add(a, b, k * va * vb);
      if (!fric.mu || key == null) return;
      if (fric.record) {
        let m = fric.record.get(B);
        if (!m) fric.record.set(B, (m = new Map()));
        m.set(key, { L: [L[0], L[1]], N: k * pen, tx: -dly, ty: dlx });
      }
      const a = fric.anchors?.get(B)?.get(key);
      if (!a) return;
      const s = a.tx * (L[0] - a.L[0]) + a.ty * (L[1] - a.L[1]),
        s0 = fric.slip,
        root = Math.sqrt(s * s + s0 * s0),
        Ft = fric.mu * a.N;
      U += Ft * (root - s0);
      const Jt = jac(a.tx, a.ty),
        c1 = (Ft * s) / root,
        c2 = (Ft * s0 * s0) / root ** 3;
      for (const [d, v] of Jt) g[d] += c1 * v;
      if (meter.on) meter.add(A, B, w, 0, 0, -(cs * a.tx - sn * a.ty) * c1, -(sn * a.tx + cs * a.ty) * c1); // friction, along the face
      if (H) for (const [a2, va] of Jt) for (const [b, vb] of Jt) H.add(a2, b, c2 * va * vb);
    };
    for (const A of names) {
      if (bodies[A].fixed && names.every((B) => B === A || bodies[B].fixed)) continue;
      if (bodies[A].loose && !withLoose) continue;
      for (const B of names) {
        if (A === B || (bodies[A].fixed && bodies[B].fixed) || (bodies[B].loose && !withLoose)) continue;
        // A's points near B (B's box, as it is now, grown a little), a run at a time
        const { tx, ty, f } = pose[B],
          bb = boxes[B],
          m0 = 2 + Math.hypot(bb.hi[0] - bb.lo[0], bb.hi[1] - bb.lo[1]) * Math.abs(f),
          lo = [bb.lo[0] + tx - m0, bb.lo[1] + ty - m0],
          hi = [bb.hi[0] + tx + m0, bb.hi[1] + ty + m0],
          P = pose[A],
          dof = bodies[A].fixed ? null : sys.body[A].dof;
        for (const run of near(A, lo, hi)) {
          if (runClear(run, A, B)) continue;
          for (const p of run.points) {
            const rx = p[0] - P.x,
              ry = p[1] - P.y,
              x = P.x + P.tx + P.cs * rx - P.sn * ry,
              y = P.y + P.ty + P.sn * rx + P.cs * ry;
            if (x < lo[0] || x > hi[0] || y < lo[1] || y > hi[1]) continue;
            const arm = dof == null ? null : [P.cs * rx - P.sn * ry, P.sn * rx + P.cs * ry];
            touch(x, y, dof, arm, 0, B, p, A);
          }
        }
      }
    }
    // Where every node is now
    for (const nd of sys.nodes) {
      nodeX[nd.dof] = nd.at[0] + q[nd.dof];
      nodeY[nd.dof] = nd.at[1] + q[nd.dof + 1];
    }
    // One node, r thick to its side, against one element of a flexure (its own, or B's: then A and B are named, for
    // the meter)
    const press = (nd, r, e, A, B) => {
      const px = nodeX[nd.dof],
        py = nodeY[nd.dof],
        ax = nodeX[e.a.dof],
        ay = nodeY[e.a.dof],
        bx = nodeX[e.b.dof],
        by = nodeY[e.b.dof],
        far = r + e.t / 2 + HAIR;
      if (beyond(px, ax, bx, far) || beyond(py, ay, by, far)) return;
      const { u, fx, fy, d } = segment(px, py, ax, ay, bx, by),
        pen = r + e.t / 2 - d;
      if (pen <= 0 || d < 1e-9) return;
      const nx = (px - fx) / d,
        ny = (py - fy) / d,
        J = [
          [nd.dof, -nx],
          [nd.dof + 1, -ny],
          [e.a.dof, nx * (1 - u)],
          [e.a.dof + 1, ny * (1 - u)],
          [e.b.dof, nx * u],
          [e.b.dof + 1, ny * u],
        ];
      U += 0.5 * k * pen * pen;
      pushes += (k * pen) ** 2;
      for (const [di, v] of J) g[di] += k * pen * v;
      if (H) for (const [a, va] of J) for (const [b, vb] of J) H.add(a, b, k * va * vb);
      if (A && meter.on) meter.add(A, B, [px, py], nx * k * pen, ny * k * pen, 0, 0); // (on A's node, pushed off B)
    };
    const pressAll = (nd, r, list, A, B) => {
      const x = nodeX[nd.dof],
        y = nodeY[nd.dof];
      for (const { els, box } of list) {
        if (x < box[0] - r || x > box[2] + r || y < box[1] - r || y > box[3] + r) continue;
        for (const e of els) press(nd, r, e, A, B);
      }
    };
    for (const list of Object.values(elementRuns)) for (const run of list) boxed(run);
    for (const nodes of selfs) for (const { nd, r, runs } of nodes) pressAll(nd, r, runs);
    for (const { A, B, within, nodes, ends, own } of crosses) {
      const bb = boxNow(ends, within),
        ba = boxNow(own, 0);
      if (ba[0] > bb[2] || ba[2] < bb[0] || ba[1] > bb[3] || ba[3] < bb[1]) continue;
      for (const { nd, r, runs } of nodes) {
        const px = nodeX[nd.dof],
          py = nodeY[nd.dof];
        if (px < bb[0] || px > bb[2] || py < bb[1] || py > bb[3]) continue;
        pressAll(nd, r, runs, A, B);
      }
    }
    for (const { nd, joint, r, against } of nodeBeam) {
      for (const B of against)
        if (withLoose || !bodies[B].loose) touch(nodeX[nd.dof], nodeY[nd.dof], nd.dof, null, r, B, nd, joint);
    }
    return U;
  };

  // The hand: a spring on a point of a body (its centre, or where `m.grips` says a finger takes it: a trigger's blade),
  // along a direction, to a target; its stiffness can fade (letting go). o: the point from the body's centre, at rest
  const offOf = (jn) => {
    const b = joints[jn].to,
      p = m.grips?.[jn];
    return p ? [p[0] - centre[b][0], p[1] - centre[b][1]] : [0, 0];
  };
  const moveOf = (d, q, o) => {
    const f = q[d + 2],
      c = Math.cos(f),
      s = Math.sin(f);
    return [
      q[d] + c * o[0] - s * o[1] - o[0],
      q[d + 1] + s * o[0] + c * o[1] - o[1],
      -s * o[0] - c * o[1],
      c * o[0] - s * o[1],
    ];
  }; // and how it moves with the turn
  const handTerm = (grips) => (q, g, H) => {
    let U = 0;
    for (const { body, u, target, stiff, o = [0, 0] } of grips) {
      if (!stiff) continue;
      const d = sys.body[body].dof,
        w = moveOf(d, q, o),
        off = w[0] * u[0] + w[1] * u[1] - target,
        J = [u[0], u[1], w[2] * u[0] + w[3] * u[1]];
      U += 0.5 * stiff * off * off;
      pushes += (stiff * off) ** 2;
      for (let a = 0; a < 3; a++) {
        g[d + a] += stiff * off * J[a];
        if (H) for (let b = 0; b < 3; b++) H.add(d + a, d + b, stiff * J[a] * J[b]);
      }
    }
    return U;
  };
  const both = (a, b) => (q, g, H) => a(q, g, H) + b(q, g, H);
  // Where the kinematic model puts a joint's body's centre (or its grip) for a set of joint values
  const centreAt = (jn, values, o = offOf(jn)) => {
    const b = joints[jn].to,
      T = m.kinematic(values)[b],
      c = [centre[b][0] + o[0], centre[b][1] + o[1]];
    return [T[0] * c[0] + T[1] * c[1] + T[2] - c[0], T[3] * c[0] + T[4] * c[1] + T[5] - c[1]];
  };

  // Friction's anchors: where everything touching touches, at q
  const anchor = (q) => {
    if (!fric.mu) return;
    fric.record = new Map();
    extra(q, new Float64Array(sys.dofs), null);
    fric.anchors = fric.record;
    fric.record = null;
  };
  // What acts where, at q: each contact pair's force (and its friction), the hand's on what it holds, what each flexure
  // pulls on the frame with, and each flexure's energy (mJ) and strain. N, mm; a force on the first part named.
  // A pair against something fixed (the frame) that bears on it in more than one place, or more than one way (a part
  // wedged between two of the frame's faces), has each face's push and where it bears too (faces), put together as
  // the blows in the shot are (groupsOf): the pair's own force is their sum, which can all but cancel, and its place
  // their push-weighted middle, which can fall between the faces, where there is no frame
  const measure = (q, grips = []) => {
    meter.pairs = {};
    meter.points = [];
    extra(q, new Float64Array(sys.dofs), null);
    const pairs = meter.pairs,
      points = meter.points;
    meter.pairs = meter.points = null;
    const r3 = (x) => +x.toFixed(3),
      forces = [],
      fixed = (x) => !!bodies[x]?.fixed;
    const facesOf = (p) => {
      if (fixed(p.a) === fixed(p.b)) return null;
      const groups = groupsOf(
        points.filter((x) => x.a === p.a && x.b === p.b),
        fixed,
      );
      if (groups.length < 2) return null;
      const s = fixed(p.a) ? 1 : -1; // (a group's push is on the fixed one: turned round onto the pair's first)
      return groups
        .filter((gr) => gr.w > 1e-6)
        .map((gr) => ({ at: [r3(gr.at[0] / gr.w), r3(gr.at[1] / gr.w)], force: gr.force.map((x) => r3(s * x)) }));
    };
    for (const p of Object.values(pairs))
      if (p.w > 1e-6) {
        const faces = facesOf(p);
        forces.push({
          kind: 'contact',
          on: p.a,
          by: p.b,
          at: [r3(p.at[0] / p.w), r3(p.at[1] / p.w)],
          force: [r3(p.n[0] + p.f[0]), r3(p.n[1] + p.f[1])],
          friction: [r3(p.f[0]), r3(p.f[1])],
          ...(faces ? { faces } : {}),
        });
      }
    const hands = {};
    for (const gr of grips) {
      if (!gr.stiff) continue;
      const d = sys.body[gr.body].dof,
        mv = moveOf(d, q, gr.o || [0, 0]),
        off = mv[0] * gr.u[0] + mv[1] * gr.u[1] - gr.target,
        c = centre[gr.body],
        o = gr.o || [0, 0],
        f = q[d + 2];
      const at = [
          c[0] + q[d] + Math.cos(f) * o[0] - Math.sin(f) * o[1],
          c[1] + q[d + 1] + Math.sin(f) * o[0] + Math.cos(f) * o[1],
        ],
        key = `${gr.body}|${o.join(',')}`;
      const h = (hands[key] ??= { kind: 'hand', on: gr.body, joint: gr.jn, at: at.map(r3), force: [0, 0] });
      h.force[0] = r3(h.force[0] - gr.stiff * off * gr.u[0]);
      h.force[1] = r3(h.force[1] - gr.stiff * off * gr.u[1]);
    }
    forces.push(...Object.values(hands).filter((h) => Math.hypot(...h.force) > 1e-3));
    const roots = {};
    for (const L of fixedLoads(sys, q)) {
      const jn = beamOf[L.beam],
        R = (roots[jn] ??= { kind: 'spring', on: 'ground', by: jn, at: [0, 0], force: [0, 0], w: 0 }),
        mag = Math.hypot(...L.force);
      R.force[0] += L.force[0];
      R.force[1] += L.force[1];
      R.at[0] += L.at[0] * mag;
      R.at[1] += L.at[1] * mag;
      R.w += mag;
    }
    for (const R of Object.values(roots))
      if (R.w > 1e-6) {
        forces.push({
          kind: 'spring',
          on: 'ground',
          by: R.by,
          at: [r3(R.at[0] / R.w), r3(R.at[1] / R.w)],
          force: R.force.map(r3),
        });
      }
    const e = energyOf(sys, q, { hessian: false }),
      energy = {},
      strain = {};
    for (const [b, x] of Object.entries(e.energies)) energy[beamOf[b]] = r3((energy[beamOf[b]] || 0) + x);
    for (const [b, x] of Object.entries(e.strain)) strain[beamOf[b]] = Math.max(strain[beamOf[b]] || 0, +x.toFixed(5));
    return { forces, energy, strain };
  };
  const seq = m.sequence,
    out = { transitions: [], frames: [], findings: [], strain: {}, friction };
  if (!seq.length) return out;
  const still = new Map(Object.keys(loose).flatMap((n) => [0, 1, 2].map((k) => [sys.body[n].dof + k, 0]))); // loose parts stay put while a hand works it
  let q = equilibrium(sys, { extra, held: still, work }).q,
    hand = new Set();
  const stateOf = (s) => m.states[s] || {};
  out.strainSettled = {};
  const mark = (sh, settled) => {
    for (const [b, s] of Object.entries(sh.strain)) {
      const jn = beamOf[b];
      if (!(jn in out.strain) || s > out.strain[jn]) {
        out.strain[jn] = s;
        out.strainSettled[jn] = settled;
      }
    }
  };
  for (let i = 0; i + 1 < seq.length; i++) {
    const A = stateOf(seq[i]),
      B = stateOf(seq[i + 1]),
      caught = new Set((m.holds?.[seq[i + 1]] || []).map(([jn]) => jn));
    const plan = {};
    for (const jn of Object.keys(joints)) {
      if (jn in B && caught.has(jn))
        plan[jn] = hand.has(jn) ? 'let go' : 'free'; // (moved or not: a catch has it now)
      else if (jn in B && B[jn] !== (A[jn] ?? 0)) plan[jn] = 'drive';
      else if (jn in B) plan[jn] = hand.has(jn) ? 'hold' : 'free';
      else plan[jn] = hand.has(jn) ? 'let go' : 'free';
    }
    // The grips: a driven joint along the way its body's centre goes; a held or let-go one where it is
    const start = Float64Array.from(q),
      dofOf = (jn) => sys.body[joints[jn].to].dof,
      grips = [];
    for (const [jn, what] of Object.entries(plan)) {
      if (what === 'free') continue;
      const d = dofOf(jn),
        o = offOf(jn),
        here = moveOf(d, start, o);
      if (what === 'drive') {
        const end = centreAt(jn, { ...A, ...B }),
          from = centreAt(jn, A),
          dir = [end[0] - from[0], end[1] - from[1]],
          len = Math.hypot(...dir);
        const u = len > 1e-9 ? [dir[0] / len, dir[1] / len] : [1, 0];
        // (to where the next state puts it, not on by the planned distance from where it is: a part that has flown off
        // the plan, a shuttle a trigger let go, is taken on to where it's wanted rather than rammed on past it)
        grips.push({
          jn,
          what,
          body: joints[jn].to,
          u,
          o,
          from: here[0] * u[0] + here[1] * u[1],
          to: end[0] * u[0] + end[1] * u[1],
        });
      } else
        for (const u of [
          [1, 0],
          [0, 1],
        ]) {
          // the hand holds it where it is, both ways
          const at = here[0] * u[0] + here[1] * u[1];
          grips.push({ jn, what, body: joints[jn].to, u, o, from: at, to: at });
        }
    }
    const curve = grips.filter((gr) => gr.what === 'drive').map((gr) => ({ joint: gr.jn, points: [] })),
      events = [];
    let eve = null;
    let last = q,
      lastSettled = true;
    const unsettled = [],
      handsAt = (t) =>
        grips.map((gr) => ({
          ...gr,
          target: gr.from + (gr.to - gr.from) * t,
          stiff: gr.what === 'let go' ? HAND * (1 - t) ** 3 : HAND,
        }));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps,
        now = handsAt(t);
      anchor(last);
      const t0 = Date.now();
      let r = equilibrium(sys, { start: last, extra: both(extra, handTerm(now)), iterations, held: still, work });
      // A step that doesn't settle: again from the last, the hand going there in smaller steps (as lamina's bentAt
      // does). If none settles, the first try is kept, and the step is listed as unsettled
      for (let parts = 2; !r.converged && parts <= 8; parts *= 2) {
        const before = s ? (s - 1) / steps : 0;
        let sub = null;
        for (let at = 1; at <= parts; at++) {
          anchor(sub ? sub.q : last);
          sub = equilibrium(sys, {
            start: sub ? sub.q : last,
            extra: both(extra, handTerm(handsAt(before + ((t - before) * at) / parts))),
            iterations,
            held: still,
            work,
          });
        }
        if (sub.converged) r = sub;
      }
      if (!r.converged) {
        unsettled.push(t);
        anchor(last); // (the friction's anchors as the kept try had them)
      }
      if (DEBUG)
        console.error(
          'step',
          seq[i],
          '>',
          seq[i + 1],
          s,
          'iterations',
          r.iterations,
          'converged',
          r.converged,
          Date.now() - t0,
          'ms',
        );
      // The hand's force on each driven joint, along its way
      for (const c of curve) {
        const gr = now.find((x) => x.jn === c.joint),
          w = moveOf(dofOf(c.joint), r.q, gr.o),
          at = w[0] * gr.u[0] + w[1] * gr.u[1];
        c.points.push([+(at - gr.from).toFixed(4), +(gr.stiff * (gr.target - at)).toFixed(4)]);
      }
      // A free body leaping: a release. The first one's eve is kept (where everything was the step before, and where the
      // hand was going), so a shot can start from it: the trigger pulled to where it lets go
      if (s)
        for (const b of Object.keys(sys.body)) {
          if (bodies[b].fixed || grips.some((gr) => gr.body === b && gr.what !== 'let go')) continue;
          const d = sys.body[b].dof,
            jump = Math.hypot(r.q[d] - last[d], r.q[d + 1] - last[d + 1]);
          if (jump > LEAP) {
            events.push({
              body: b,
              t,
              jump,
              hand: curve.map((c) => ({
                joint: c.joint,
                travel: c.points.at(-2)?.[0] ?? 0,
                force: Math.max(...c.points.slice(0, -1).map(([, F]) => Math.abs(F)), 0),
              })),
            }); // (the hand's travel and most force before it let go)
            eve ??= { q: Float64Array.from(last), grips: now.map((gr) => ({ ...gr })), settled: lastSettled };
          }
        }
      mark(r, r.converged);
      out.frames.push({
        from: seq[i],
        to: seq[i + 1],
        t,
        settled: r.converged,
        q: Array.from(r.q),
        shape: shapeOf(sys, r.q),
        ...measure(r.q, now),
      });
      last = r.q;
      lastSettled = r.converged;
    }
    q = last;
    for (const gr of grips)
      if (gr.what === 'drive' || gr.what === 'hold') hand.add(gr.jn);
      else hand.delete(gr.jn);
    if (DEBUG)
      console.error(
        'end',
        seq[i],
        '>',
        seq[i + 1],
        Object.fromEntries(
          Object.keys(sys.body)
            .filter((b) => !bodies[b].fixed)
            .map((b) => {
              const d = sys.body[b].dof;
              return [b, [q[d], q[d + 1], (q[d + 2] * 180) / Math.PI].map((x) => +x.toFixed(3))];
            }),
        ),
      );
    // Into a state a catch holds: the force the catch takes, the flexures' pull on what it holds (contact aside)
    const holding = caught.size
      ? (() => {
          const r = energyOf(sys, q, { hessian: false });
          return Object.fromEntries(
            [...caught].map((jn) => {
              const d = dofOf(jn);
              return [jn, Math.hypot(r.grad[d], r.grad[d + 1])];
            }),
          );
        })()
      : null;
    out.transitions.push({
      from: seq[i],
      to: seq[i + 1],
      plan,
      curve,
      events,
      end: Array.from(q),
      hand: [...hand],
      eve,
      holding,
      unsettled,
      settledEnd: lastSettled,
    }); // hand: what it holds at the end of the step; unsettled: where (t) a step didn't settle; settledEnd: the last did
  }
  out.sys = sys;
  out.centre = centre;
  out.beamOf = beamOf;
  // Firing: from where a state left it, let go of everything at once and step through time
  withLoose = true;
  fric.mu = 0;
  // A shot tripped: the step into the state it fires from let something go (a trigger pulled off its catch). It fires
  // from the step before, the hand going on to where it was going then (the finger on the trigger, a hair further)
  const tripped = m.fire && !m.fire.hold && out.transitions.find((tr) => tr.to === m.fire.from)?.eve;
  if (tripped) {
    const tr = out.transitions.find((x) => x.to === m.fire.from),
      ev = tr.events[0];
    out.trip = { from: tr.from, to: tr.to, body: ev.body, hand: ev.hand };
    out.fireSettled = tripped.settled; // (whether the step the shot starts from settled)
    out.fire = fire({
      sys,
      extra: both(extra, handTerm(tripped.grips)),
      touching: extra,
      measure: (q) => measure(q, tripped.grips),
      meter,
      centre,
      outline,
      loose,
      material,
      height,
      start: tripped.q,
      ...m.fire,
    });
  } else if (m.fire) {
    // The finger stays: each joint in hold is kept where the state, with hold's values, puts its body's centre
    const from = stateOf(m.fire.from),
      grips = Object.entries(m.fire.hold || {}).flatMap(([jn, val]) => {
        const c = centreAt(jn, { ...from, [jn]: val }, [0, 0]);
        return [
          [1, 0],
          [0, 1],
        ].map((u, k) => ({ body: joints[jn].to, u, target: c[k], stiff: HAND }));
      });
    // First, still held where the state left it (each body the hand had, kept where it is), the finger pulls; then
    // the hand lets go and the finger stays
    const into = out.transitions.find((tr) => tr.to === m.fire.from);
    let start = into?.end,
      settled = into?.settledEnd ?? true;
    if (start && grips.length) {
      const q0 = Float64Array.from(start),
        keep = into.hand
          .filter((jn) => !(jn in (m.fire.hold || {})))
          .flatMap((jn) => {
            const d = sys.body[joints[jn].to].dof;
            return [
              [1, 0],
              [0, 1],
            ].map((u, k) => ({ body: joints[jn].to, u, target: q0[d + k], stiff: HAND }));
          });
      for (let k = 1; k <= 8; k++) {
        // the finger pulls in steps, so contact follows it
        const part = grips.map((g) => {
          const d = sys.body[g.body].dof;
          return { ...g, target: q0[d + (g.u[0] ? 0 : 1)] + (g.target - q0[d + (g.u[0] ? 0 : 1)]) * (k / 8) };
        });
        const r = equilibrium(sys, {
          start,
          extra: both(extra, handTerm([...keep, ...part])),
          iterations,
          held: still,
          work,
        });
        start = r.q;
        if (k === 8) settled = r.converged;
      }
    }
    out.fireSettled = settled;
    out.fire = fire({
      sys,
      extra: grips.length ? both(extra, handTerm(grips)) : extra,
      contacts: extra, // (the contacts alone, for where the energy is as the disc leaves: not the finger's grip)
      measure: (q) => measure(q, grips),
      meter,
      centre,
      outline,
      loose,
      material,
      height,
      start,
      ...m.fire,
    });
  }
  return out;
}

/**
 * A flexure's outline, bent: each point of its outline at rest goes with the nearest point of its centreline (its
 * offset kept, turned with the beam there), or with the body it's on, past the beam's ends.
 * @param {number[][][]} shape the flexure's outline at rest @param {{ rest: number[][], now: number[][], turn: number[], from: number[] | null, to: number[] | null }[]} lines
 *   each beam of it: its centreline at rest and now, each node's turn, and its end bodies' transforms
 */
export function bend(shape, lines) {
  return shape.map((loop) =>
    loop.map((p) => {
      let best = null;
      for (const ln of lines) {
        for (let i = 0; i + 1 < ln.rest.length; i++) {
          const a = ln.rest[i],
            b = ln.rest[i + 1],
            ex = b[0] - a[0],
            ey = b[1] - a[1],
            l2 = ex * ex + ey * ey;
          const u = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2,
            uc = Math.max(0, Math.min(1, u)),
            fx = a[0] + uc * ex,
            fy = a[1] + uc * ey,
            d = Math.hypot(p[0] - fx, p[1] - fy);
          if (!best || d < best.d)
            best = {
              d,
              ln,
              i,
              u: uc,
              raw: u,
              normal: [p[0] - fx, p[1] - fy],
              first: i === 0,
              last: i + 2 === ln.rest.length,
            };
        }
      }
      const { ln, i, u, raw, normal } = best;
      // Past an end, onto that end's body: move with it
      if ((best.first && raw < 0 && ln.from) || (best.last && raw > 1 && ln.to)) {
        const T = raw < 0 ? ln.from : ln.to;
        return [T[0] * p[0] + T[1] * p[1] + T[2], T[3] * p[0] + T[4] * p[1] + T[5]];
      }
      // On the beam: the point of the centreline now, along the cubic through its two nodes with their turns (so it bends
      // smoothly between them), and the offset turned as the beam has turned there
      const a = ln.now[i],
        b = ln.now[i + 1],
        r0 = ln.rest[i],
        r1 = ln.rest[i + 1],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dir = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]);
      const ta = [Math.cos(dir + ln.turn[i]), Math.sin(dir + ln.turn[i])],
        tb = [Math.cos(dir + ln.turn[i + 1]), Math.sin(dir + ln.turn[i + 1])];
      const h00 = 2 * u ** 3 - 3 * u * u + 1,
        h10 = u ** 3 - 2 * u * u + u,
        h01 = -2 * u ** 3 + 3 * u * u,
        h11 = u ** 3 - u * u;
      const at = [
        h00 * a[0] + h10 * l * ta[0] + h01 * b[0] + h11 * l * tb[0],
        h00 * a[1] + h10 * l * ta[1] + h01 * b[1] + h11 * l * tb[1],
      ];
      const th = ln.turn[i] + (ln.turn[i + 1] - ln.turn[i]) * u,
        c = Math.cos(th),
        s = Math.sin(th),
        off = normal;
      return [at[0] + c * off[0] - s * off[1], at[1] + s * off[0] + c * off[1]];
    }),
  );
}

// ---------- firing ----------
// The blows on what's fixed (the frame) in the shot, each followed through every step of the physics, not only at the
// frames kept: what strikes it, where (the push's own centre), and for how long. A contact's points are put together
// where they lie within CLUSTER of each other and push the same way (within TURN), so a part squeezed between two faces
// of the frame, or into a pocket it fills, is a blow on each face, though they all but cancel on the part; each step's groups go on the blows of the step before that were
// within FOLLOW of them (a disc sliding along a wall is one blow), and a blow ends at the first step nothing touches
// there. Each blow's impulse (N s), how long it lasted (s) and its push's peak are kept, with the step of its peak (q).
// A contact that goes on at one place is cut into blows where its push changes in kind, so that a sharp blow is never
// averaged with a light touch before or after it: where the push, fallen to half its peak or less, stops falling (a
// pusher strikes its stop, then rests on it), and where it rises from a low to more than twice the peak before that
// low (a disc resting on a ledge, then struck into it); and, when it's over, where it rose to more than twice what it
// was and bore more than three times as hard after as before, a long while before (a part pressed ever harder on its
// stop, then struck into it: a rise with no low in it). A squeeze whose push stays above half its peak is one blow
// however long it lasts; a slide is cut each time it has gone SPAN from where it began, so that its push is loaded
// where it bears then, not at the middle of the whole slide (a disc running 20 mm down a barrel's wall), and a push
// that turns as it goes (round a curve) isn't netted into a smaller one between the two ends
const FOLLOW = 2, // mm
  SPAN = 3; // mm
// How one face of the frame is told from another, where a part bears on more than one: the points of one face lie
// within CLUSTER of each other and push the same way, within TURN. The frame check's finding tells the faces it names
// apart by the same two figures (checks.mjs, sharesOf), so they are exported: for the lamina's own stages, not part
// of the package's public names.
/** How near each other the points of one face lie, mm. @internal */
export const CLUSTER = 1;
/** How near the same way the points of one face push, radians: an eighth of a turn. @internal */
export const TURN = Math.PI / 4;
// One step's contact points put together where they lie within CLUSTER of each other and push the same way, by what is
// struck and what strikes it: each group's push on the fixed body (N), and its centre weighted by the push. `fixed`
// says which bodies are fixed; a point between two that both move, or both don't, is in no group. (Shared by the blows
// in the shot and by measure, which splits each step's contact on the frame into its faces the same way)
function groupsOf(points, fixed) {
  const groups = [];
  for (const p of points) {
    if (fixed(p.a) === fixed(p.b)) continue;
    const on = fixed(p.a) ? p.a : p.b,
      by = fixed(p.a) ? p.b : p.a,
      F = fixed(p.a) ? p.force : [-p.force[0], -p.force[1]],
      m = Math.hypot(...F);
    if (m < 1e-9) continue;
    // (and pushing the same way, within TURN of the group's push so far: a part squeezed into a pocket that it fills, or
    // into a notch, touches all along both walls and the bottom, one run of points, but bears on each wall on its own,
    // pushing them apart; summed, the two walls' pushes would all but cancel)
    const near = groups.filter(
      (gr) =>
        gr.on === on &&
        gr.by === by &&
        F[0] * gr.force[0] + F[1] * gr.force[1] >= Math.cos(TURN) * m * Math.hypot(...gr.force) &&
        gr.pts.some((x) => Math.hypot(x[0] - p.at[0], x[1] - p.at[1]) <= CLUSTER),
    );
    let gr = near[0];
    if (!gr) groups.push((gr = { on, by, pts: [], force: [0, 0], at: [0, 0], w: 0 }));
    for (const other of near.slice(1)) {
      // (a point that joins two groups makes them one)
      gr.pts.push(...other.pts);
      gr.force[0] += other.force[0];
      gr.force[1] += other.force[1];
      gr.at[0] += other.at[0];
      gr.at[1] += other.at[1];
      gr.w += other.w;
      groups.splice(groups.indexOf(other), 1);
    }
    gr.pts.push(p.at);
    gr.force[0] += F[0];
    gr.force[1] += F[1];
    gr.at[0] += p.at[0] * m;
    gr.at[1] += p.at[1] * m;
    gr.w += m;
  }
  return groups;
}

export function blowsOf(sys) {
  const fixed = (x) => !!sys.body[x]?.fixed,
    open = [],
    done = [];
  const part = (b) => ({
    on: b.on,
    by: b.by,
    start: b.start,
    end: b.end,
    impulse: [...b.impulse],
    at: [...b.at],
    w: b.w,
    steps: b.steps,
    peak: b.peak,
    t: b.t,
    q: b.q,
    rises: b.rises,
  });
  // A blow kept, once it's over: cut first where a sharp blow came after a long light touch that rose into it, too slowly
  // to be told by the push's lows (a part pressed ever harder on its stop, then struck into it). Each time the push rose
  // to more than twice what it had been, the blow so far was kept (b.rises); it is cut at the first of those where what
  // followed bore more than three times as hard, on average, as what came before, and what came before lasted more than
  // half as long (a blow's own rising edge is short beside it, so a lone blow is never cut); and again in what is left
  let step = 0; // (the physics' step, s: a blow's piece starts a step after the one before it ends)
  const fair = (b) => Math.hypot(...b.impulse) / b.steps;
  // A blow but for its first part, r (the blow as it was some steps before): its peak is after r, as it rose past it
  const less = (b, r) => ({
    ...b,
    start: r.end + step,
    impulse: [b.impulse[0] - r.impulse[0], b.impulse[1] - r.impulse[1]],
    at: [b.at[0] - r.at[0], b.at[1] - r.at[1]],
    w: b.w - r.w,
    steps: b.steps - r.steps,
  });
  const keep = (b) => {
    if (b.peak > 0.05) done.push({ ...b, rises: undefined });
  };
  const close = (b) => {
    let from = null;
    for (const r of b.rises || []) {
      const before = from ? less(r, from) : r,
        after = less(b, r);
      if (after.steps > 0 && before.steps > after.steps / 2 && fair(after) > 3 * fair(before)) {
        keep(before);
        from = r;
      }
    }
    keep(from ? less(b, from) : b);
  };
  // A new blow at the same place, from time t (the one before is closed)
  const restart = (b, t, at) => {
    close(part(b));
    Object.assign(b, {
      start: t,
      from: at,
      impulse: [0, 0],
      at: [0, 0],
      w: 0,
      steps: 0,
      peak: 0,
      fallen: false,
      low: null,
      rises: null,
    });
  };
  return {
    // One step's contact points (each { a, b, at, force }: the push on a's point, out of b), at time t, with the state q
    step(points, t, dt, q) {
      step = dt;
      const groups = groupsOf(points, fixed);
      const going = new Set();
      for (const gr of groups.sort((x, y) => Math.hypot(...y.force) - Math.hypot(...x.force))) {
        const at = [gr.at[0] / gr.w, gr.at[1] / gr.w],
          F = Math.hypot(...gr.force);
        let b = null;
        for (const x of open)
          if (!going.has(x) && x.on === gr.on && x.by === gr.by) {
            const d = Math.hypot(x.last[0] - at[0], x.last[1] - at[1]);
            if (d <= FOLLOW && (!b || d < b.d)) b = { x, d };
          }
        b = b?.x;
        if (!b)
          open.push(
            (b = {
              on: gr.on,
              by: gr.by,
              start: t,
              from: at,
              impulse: [0, 0],
              at: [0, 0],
              w: 0,
              steps: 0,
              peak: 0,
              low: null,
            }),
          );
        else if (Math.hypot(at[0] - b.from[0], at[1] - b.from[1]) > SPAN)
          restart(b, t, at); // (gone SPAN from where it began: what follows is loaded where it bears then)
        else if (b.fallen && F >= b.prev)
          restart(b, t, at); // (fallen to half its peak or less, and no longer falling: what follows is a blow of its own)
        else if (F > b.prev && b.low && F > 2 * b.low.peak) {
          // (risen from a low to more than twice what came before it: what came before is a blow of its own)
          const was = b.low;
          close(was);
          b.impulse = [b.impulse[0] - was.impulse[0], b.impulse[1] - was.impulse[1]];
          b.at = [b.at[0] - was.at[0], b.at[1] - was.at[1]];
          b.w -= was.w;
          b.steps -= was.steps;
          b.start = was.end + dt;
          b.from = at;
          b.low = null;
          b.rises = null;
          b.base = F;
        }
        // (risen to more than twice what it was: the blow so far is kept, to be cut at when it's over, if it was a touch)
        if (!b.steps) b.base = F;
        else if (F > 2 * b.base) {
          (b.rises ??= []).push({ ...part(b), rises: null });
          b.base = F;
        }
        going.add(b);
        b.impulse[0] += gr.force[0] * dt;
        b.impulse[1] += gr.force[1] * dt;
        b.at[0] += at[0] * F * dt;
        b.at[1] += at[1] * F * dt;
        b.w += F * dt;
        b.steps++;
        b.end = t;
        b.last = at;
        if (F > b.peak) {
          b.peak = F;
          b.t = t;
          b.q = Array.from(q);
          b.fallen = false;
        } else if (F <= b.peak / 2) b.fallen = true;
        if (b.steps > 1 && F <= b.prev) b.low = part(b); // (the blow so far, up to a step its push didn't rise at)
        b.prev = F;
      }
      for (let i = open.length - 1; i >= 0; i--)
        if (!going.has(open[i])) {
          close(part(open[i]));
          open.splice(i, 1);
        }
    },
    // The blows, those still on at the end too (marked open): each with its fair load, the push that, held for as long
    // as the blow lasted, passes the same impulse (its mean; a short blow's is about two thirds of its peak, a long
    // squeeze's is its steady push)
    end(dt) {
      for (const b of open) close({ ...part(b), open: true });
      const r = (x, d) => +x.toPrecision(d);
      return done
        .sort((x, y) => x.start - y.start)
        .map((b) => {
          const duration = b.steps * dt;
          return {
            on: b.on,
            by: b.by,
            at: [r(b.at[0] / b.w, 6), r(b.at[1] / b.w, 6)],
            force: b.impulse.map((x) => r(x / duration, 6)),
            impulse: b.impulse.map((x) => r(x, 6)),
            duration: r(duration, 6),
            peak: r(b.peak, 6),
            start: b.start,
            end: b.end + dt,
            t: b.t,
            q: b.q,
            ...(b.open ? { open: true } : {}),
          };
        });
    },
  };
}
// Polygon area and its second moment about the centroid, for a body's mass and turning inertia
function massOf(loops, h, rho) {
  let A = 0,
    cx = 0,
    cy = 0,
    Ixx = 0,
    Iyy = 0;
  for (const l of loops)
    for (let k = 0; k < l.length; k++) {
      const [x0, y0] = l[k],
        [x1, y1] = l[(k + 1) % l.length],
        c = x0 * y1 - x1 * y0;
      A += c / 2;
      cx += ((x0 + x1) * c) / 6;
      cy += ((y0 + y1) * c) / 6;
      Ixx += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12;
      Iyy += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12;
    }
  cx /= A;
  cy /= A;
  const J = Ixx + Iyy - A * (cx * cx + cy * cy); // polar, about the centroid
  return { mass: rho * h * Math.abs(A), inertia: rho * h * Math.abs(J) };
}
/**
 * Let go and step through time (explicit, a semi-implicit Euler step a few microseconds long): every body and beam
 * node with its mass (the material's density; a loose part's own mass), the springs' and contacts' forces, a little
 * damping. Units: mm, N, kg, s (so an acceleration is 1000 F / m in mm/s²). A frame is kept every 0.3 ms; a part
 * striking its stop can be on it for less than that, so for each moving body the step of each 0.3 ms where most acts
 * on it (all of it, springs and contacts) is kept as well, in peaks: what the body check loads it with in the shot.
 * Where the stored energy has gone when the disc leaves is in `exit` (J): the disc's along its way (`energy`, what its
 * speed says) and in its spin (`spin`), the other bodies' (`kinetic`), still in the springs (`spring`), held where
 * parts are pressed into what they hit (`contacts`: the contacts alone, never a finger's grip), the flexures' own nodes
 * still moving (`nodes`) and taken by the damping on the way (`damped`); what is left is lost in the steps and the
 * contacts (or, below nothing, made by them). `scaled` is the mass the stability scaling added, a share of the real
 * moving mass.
 * @returns {{ frames: { t: number, q: number[] }[], peaks: Record<string, { t: number, q: number[] }[]>, speeds: Record<string, number>, exit: { body: string, speed: number, energy: number, spin: number, t: number, kinetic: Record<string, number>, spring: number, contacts: number, nodes: number, damped: number } | null, stored: number, pressed: number, scaled: number }}
 */
function fire({
  sys,
  extra,
  touching,
  contacts,
  measure,
  outline,
  loose,
  material,
  height,
  start,
  duration = 0.02,
  dt,
  damping = 10,
  disc,
  every,
  seat,
  meter,
}) {
  if (!start) return null;
  const rho = (material.density ?? 1.25) * 1e-6,
    n = sys.dofs,
    mass = new Float64Array(n);
  // The time step: short enough that a sound wave doesn't cross the shortest element in one (a long flexure cut into
  // short elements is stiff along itself, and a longer step would need so much mass added to keep it stable that the
  // arms would weigh more than what they throw), no longer than 3 µs, no shorter than 0.1 µs
  if (dt == null) {
    const shortest = Math.min(Infinity, ...sys.elements.map((e) => e.L0)),
      wave = Math.sqrt((material.E * 1e6) / (rho * 1e9)) * 1000; // mm/s
    dt = Math.max(1e-7, Math.min(3e-6, (0.5 * shortest) / wave));
  }
  every ??= Math.max(1, Math.round(3e-4 / dt)); // a frame every 0.3 ms
  for (const [name, b] of Object.entries(sys.body)) {
    if (b.fixed) continue;
    const mi =
      loose[name]?.mass != null
        ? { mass: loose[name].mass / 1000, inertia: (loose[name].mass / 1000) * 10 }
        : massOf(outline[name], height, rho);
    mass[b.dof] += mi.mass;
    mass[b.dof + 1] += mi.mass;
    mass[b.dof + 2] += Math.max(mi.inertia, mi.mass * 1e-2);
  }
  for (const e of sys.elements) {
    // half an element's mass to each end, and a share of its turning inertia
    const me = rho * e.w * e.t * e.L0,
      Ie = (me * e.L0 * e.L0) / 12;
    for (const end of [e.a, e.b]) {
      if (end.dof != null) {
        mass[end.dof] += me / 2;
        mass[end.dof + 1] += me / 2;
        mass[end.dof + 2] += Ie / 2;
      } else if (!end.body.fixed) {
        mass[end.body.dof] += me / 2;
        mass[end.body.dof + 1] += me / 2;
        mass[end.body.dof + 2] += Ie / 2 + (me / 2) * (end.o[0] ** 2 + end.o[1] ** 2);
      }
    }
  }
  // Mass scaling, by Gershgorin: no mode is faster than a row of the stiffness (contacts included) over its mass allows,
  // so each unknown gets at least the mass that keeps ω dt under 1.6 with dt, twice over for contacts that start
  // mid-shot. It lands on the lightest flexure nodes; the bodies that matter are far heavier already
  let added = 0;
  const real =
    Object.values(sys.body)
      .filter((b) => !b.fixed)
      .reduce((a, b) => a + mass[b.dof], 0) + sys.nodes.reduce((a, nd) => a + mass[nd.dof], 0);
  // (each row's entries summed in the order of their columns, as when the stiffness was a dense array)
  const rows = Array.from({ length: n }, () => []),
    need = 2 * 1000 * (dt / 1.6) ** 2;
  energyOf(sys, Float64Array.from(start), { hessian: true, extra }).hessian.forEach((key, v) => {
    const i = Math.floor(key / n);
    rows[i].push([key - i * n, v]);
  });
  for (let i = 0; i < n; i++) {
    let row = 0;
    for (const [, v] of rows[i].sort((a, b) => a[0] - b[0])) row += Math.abs(v);
    const m0 = row * need;
    if (mass[i] < m0) {
      if (i % 3 !== 2) added += (m0 - mass[i]) / 2;
      mass[i] = m0;
    }
  }
  const q = Float64Array.from(start),
    v = new Float64Array(n),
    frames = [{ t: 0, q: Array.from(q), ...(measure ? measure(q) : {}) }],
    speeds = {};
  const stored = energyOf(sys, q, { hessian: false }).energy / 1000; // J
  // Anything pressed into anything at the start (a disc where the drawn pusher already is) would be let go too, and
  // throw it with energy the spring never stored
  // Seated: a loose part laid where it would rest, against what pushes it (a disc dropped into its slot slides back on
  // to the nose): moved along `seat` until it just touches, or out of what it's pressed into, before anything moves
  const contactOf = (x) =>
    (touching ?? extra) ? (touching ?? extra)(Float64Array.from(x), new Float64Array(n), null) : 0;
  if (seat)
    for (const name of Object.keys(loose || {})) {
      const b = sys.body[name];
      if (!b || b.fixed) continue;
      const l = Math.hypot(...seat) || 1,
        u = [seat[0] / l, seat[1] / l],
        step = 0.01,
        move = (k) => {
          q[b.dof] += u[0] * step * k;
          q[b.dof + 1] += u[1] * step * k;
        };
      const base = contactOf(q);
      if (base > 1e-9) {
        for (let i = 0; i < 400 && contactOf(q) > 1e-9; i++) move(-1);
      } // pressed in: back out
      else {
        let i = 0;
        for (; i < 2000 && contactOf(q) <= 1e-9; i++) move(1);
        if (i < 2000) move(-1);
        else move(-i);
      } // clear: on to it, a hair short (nothing in reach: where it was)
    }
  if (seat) frames[0] = { t: 0, q: Array.from(q), ...(measure ? measure(q) : {}) }; // (the first frame where it's seated)
  const pressed = (touching ?? extra) ? contactOf(q) / 1000 : 0; // J (the contacts only: not a finger's grip)
  let exit = null,
    touched = false,
    damped = 0; // J: what the damping has taken so far (the exit keeps what it was as the disc leaves)
  const free = new Uint8Array(n);
  for (const name of Object.keys(loose || {})) {
    const b = sys.body[name];
    if (b && !b.fixed) free[b.dof] = free[b.dof + 1] = free[b.dof + 2] = 1;
  }
  const steps = Math.round(duration / dt);
  // For each moving body (not a loose one: its strength isn't checked), the step of each frame's span where most acts
  // on it: kept in the span as it goes (where it is then), and measured at the span's end, so a blow shorter than a
  // frame is still seen, at one measure a span
  const peaks = {},
    span = {},
    moving = Object.entries(sys.body).filter(([name, b]) => !b.fixed && !loose?.[name]);
  const keepPeaks = () => {
    for (const [name, x] of Object.entries(span))
      (peaks[name] ??= []).push({ t: x.t, q: x.q, ...measure(Float64Array.from(x.q)) });
    for (const name of Object.keys(span)) delete span[name];
  };
  const blows = blowsOf(sys);
  const tStart = Date.now();
  if (DEBUG)
    console.error(
      'fire: steps',
      steps,
      'dt',
      dt,
      'stored',
      stored,
      'mass total',
      mass.reduce((a, x) => a + x, 0),
    );
  for (let k = 1; k <= steps; k++) {
    if (DEBUG && k % 10 === 0) {
      let at = 0;
      for (let i = 0; i < n; i++) if (Math.abs(v[i]) > Math.abs(v[at])) at = i; // (the fastest unknown, for debugging)
      const who =
        Object.values(sys.body).find((b) => b.dof >= 0 && at >= b.dof && at < b.dof + 3)?.name ||
        `node of ${sys.nodes.find((nd) => at >= nd.dof && at < nd.dof + 3)?.beam}`;
      console.error(
        'fire step',
        k,
        Date.now() - tStart,
        'ms',
        'max v',
        Math.abs(v[at]).toExponential(2),
        'at',
        who,
        'dof',
        at % 3,
        'mass',
        mass[at].toExponential(2),
      );
    }
    if (meter) meter.points = [];
    const r = energyOf(sys, q, { hessian: false, extra });
    if (meter) {
      blows.step(meter.points, (k - 1) * dt, dt, q);
      meter.points = null;
    }
    if (measure)
      for (const [name, b] of moving) {
        const F = Math.hypot(r.grad[b.dof], r.grad[b.dof + 1]);
        if (F > 0.05 && F > (span[name]?.F ?? 0)) span[name] = { F, t: (k - 1) * dt, q: Array.from(q) };
      }
    for (let i = 0; i < n; i++) {
      if (!mass[i]) continue;
      const pushed = v[i] + (dt * 1000 * -r.grad[i]) / mass[i];
      v[i] = pushed - (free[i] ? 0 : dt * damping * v[i]);
      damped += (0.5 * mass[i] * (pushed * pushed - v[i] * v[i])) / 1e6; // J: this step's (kept on after an exit, which a later touch can undo)
    } // (a loose part flies undamped)
    for (let i = 0; i < n; i++) q[i] += dt * v[i];
    for (const [name, b] of Object.entries(sys.body))
      if (!b.fixed) speeds[name] = Math.max(speeds[name] || 0, Math.hypot(v[b.dof], v[b.dof + 1]) / 1000); // m/s
    if (disc) {
      // the disc leaves once it's moving and nothing touches it: its speed then is the exit speed
      const d = sys.body[disc].dof,
        sp = Math.hypot(v[d], v[d + 1]) / 1000;
      if (sp > 0.05) touched = true;
      // (the last time it parts from everything: caught again, it hasn't left yet)
      if (touched && k % 10 === 0) {
        const g = new Float64Array(n);
        extra(q, g, null);
        const contact = Math.hypot(g[d], g[d + 1]) >= 1e-6;
        if (contact) exit = null;
        else if (!exit) {
          // (and where the rest of what was stored is when it goes: still in the springs, or moving other bodies)
          const kinetic = Object.fromEntries(
            Object.entries(sys.body)
              .filter(([nm, b]) => !b.fixed && nm !== disc)
              .map(([nm, b]) => [
                nm,
                (0.5 *
                  (mass[b.dof] * v[b.dof] ** 2 +
                    mass[b.dof + 1] * v[b.dof + 1] ** 2 +
                    mass[b.dof + 2] * v[b.dof + 2] ** 2)) /
                  1e6,
              ]),
          );
          exit = {
            body: disc,
            speed: sp,
            energy: 0.5 * mass[d] * sp * sp,
            // the disc's own spin as it leaves: its energy too, though not its speed (#862)
            spin: (0.5 * mass[d + 2] * v[d + 2] ** 2) / 1e6,
            t: k * dt,
            kinetic,
            spring: energyOf(sys, q, { hessian: false }).energy / 1000,
            // held where parts are pressed into what they hit, the contacts alone (the stops, the rails), as `pressed`
            contacts: (contacts ?? touching ?? extra)(Float64Array.from(q), new Float64Array(n), null) / 1000,
            // the flexures' own nodes still moving, and what the damping took on the way (J)
            nodes: sys.nodes.reduce(
              (a, nd) =>
                a +
                (0.5 *
                  (mass[nd.dof] * v[nd.dof] ** 2 +
                    mass[nd.dof + 1] * v[nd.dof + 1] ** 2 +
                    mass[nd.dof + 2] * v[nd.dof + 2] ** 2)) /
                  1e6,
              0,
            ),
            damped,
          };
        }
      }
    }
    if (k % every === 0) {
      frames.push({ t: k * dt, q: Array.from(q), ...(measure ? measure(q) : {}) });
      keepPeaks();
    }
    if (exit && k * dt > exit.t + 0.004) break; // (4 ms clear of everything: gone)
  }
  keepPeaks(); // (the last span, when the shot ends between frames)
  return {
    frames,
    peaks,
    blows: meter ? blows.end(dt) : [],
    speeds,
    exit,
    stored,
    pressed,
    scaled: real > 0 ? added / real : 0,
  };
}
