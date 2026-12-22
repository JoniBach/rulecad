// The strength of a lamina's rigid bodies, for lamina.mjs (see bodyStage below). The physics moves each body that is
// not a flexure as one rigid piece, so nothing in it says whether a catch's hook lip, a trigger or a handle bends or
// snaps under what pushes on it. Here each body is laid on a grid of squares as an elastic plate as tall as the
// print, held where its flexures and pins meet it, and loaded by what touches it and by the hand at the moment of each
// step the most pushes on it: its peak strain against the material's limit, and how far it bends against how far the
// spring that drives it moves. For a design that fires, the shot is read as well, where a fired part strikes its
// stops: at the moments each thing strikes the body hardest, with the body's own mass pushing back as it is stopped.
import { FE_MOST, empty, union, intersect, subtract, grow, box } from './plane.mjs';
import { coverage } from './bent.mjs';
import { stage } from './cache.mjs';
import { grid as feaGrid, analyse as feaAnalyse } from '@rulecad/fea';

// No more cells than this in a body's grid (a body is small beside the frame, and there is one solve a body and a
// step), and none finer than BODY_CELL mm
const BODY_MOST = FE_MOST / 4,
  BODY_CELL = 0.05;
// What a load is spread over, round where it bears (mm): a point of contact is a line through the print's height,
// and a finger's push is wider still. Laid on one cell, the cell's own stress would be the load's, not the part's
const CONTACT_SPREAD = 0.5,
  HAND_SPREAD = 2;
// A body that bends more than this share of its spring's travel, and more than BODY_FLEX mm, is a spring itself
const FLEX_SHARE = 0.25,
  BODY_FLEX = 0.05;
// In the shot, a blow is far harder than any push at a step (a disc struck off a pusher's nose, 200 N for a millisecond),
// and it lands on the few cells round one point of contact, where a real blow spreads over the faces that meet: the
// strain read just under it is the plate's squeeze there, a dent at most, not the body bending. It is not read within
// this far of where a blow lands (mm, past what the load is shared over); a lip or an arm it bends is read at its root
const BEARING = 1;
// A member too thin for its body's grid is read again over a window this far round it at most (mm), with the loads
// that bear within it
const ZOOM_REACH = 15;

// A point and a force in the world at a step, back on the body as it is drawn (at rest): the body's pose undone
const toRest = (sim, b, q) => {
  const d = sim.sys.body[b].dof,
    c = sim.centre[b],
    cs = Math.cos(-q[d + 2]),
    sn = Math.sin(-q[d + 2]);
  const turn = ([x, y]) => [cs * x - sn * y, sn * x + cs * y];
  return {
    point: ([x, y]) => {
      const [u, v] = turn([x - c[0] - q[d], y - c[1] - q[d + 1]]);
      return [u + c[0], v + c[1]];
    },
    force: turn,
  };
};
// Where a point drawn on body n is at q (the ground stays put)
const placed = (sim, n, q, [x, y]) => {
  if (!sim.sys.body[n] || sim.sys.body[n].fixed) return [x, y];
  const d = sim.sys.body[n].dof,
    c = sim.centre[n],
    cs = Math.cos(q[d + 2]),
    sn = Math.sin(q[d + 2]);
  return [c[0] + q[d] + cs * (x - c[0]) - sn * (y - c[1]), c[1] + q[d + 1] + sn * (x - c[0]) + cs * (y - c[1])];
};

// What pushes on body b at a step, on the body as drawn: each contact (a pair is reported on its first part, so the
// second's share is the same force turned round) and the hand's push or pull where it takes the body. In the shot,
// the contacts alone: the finger left on a trigger is checked in the steps up to it, and as the shot starts it pulls
// on where the catch was, not on a body that has let go
function loadsOn(sim, b, step, shot = false) {
  const back = toRest(sim, b, step.q),
    out = [];
  for (const x of step.forces || []) {
    let F = null;
    if (x.kind === 'contact' && x.on === b) F = x.force;
    else if (x.kind === 'contact' && x.by === b) F = [-x.force[0], -x.force[1]];
    else if (x.kind === 'hand' && x.on === b && !shot) F = x.force;
    if (!F || Math.hypot(...F) < 1e-6) continue;
    out.push({
      kind: x.kind,
      by: x.kind === 'hand' ? 'hand' : x.on === b ? x.by : x.on,
      at: back.point(x.at).map((v) => +v.toFixed(3)),
      force: back.force(F).map((v) => +v.toFixed(4)),
    });
  }
  return out;
}
const sizeOf = (loads) => loads.reduce((a, L) => a + Math.hypot(...L.force), 0);

// The physics' steps for each transition: a run of the same number each, or those named for it. Then the shot, for a
// design that fires (fire, the spec's: the state it fires from), as one more transition: where a fired part strikes
// its stops and the forces are largest. Its steps are its frames, a step of time apart, and body b's moment of most
// force between each two of them (a blow on it can be shorter than the time between frames)
function stepsOf(sim, fire, b) {
  const per =
    sim.transitions.length && sim.frames.length % sim.transitions.length === 0
      ? sim.frames.length / sim.transitions.length
      : 0;
  const planned = sim.transitions.map((tr, ti) => ({
    tr,
    steps: per
      ? sim.frames.slice(ti * per, (ti + 1) * per)
      : sim.frames.filter((x) => x.from === tr.from && x.to === tr.to),
  }));
  if (!sim.fire?.frames?.length || !fire) return planned;
  const seen = new Set(sim.fire.frames.map((x) => x.t)),
    shot = [...sim.fire.frames, ...(sim.fire.peaks?.[b] || []).filter((x) => !seen.has(x.t))].sort((x, y) => x.t - y.t);
  return [...planned, { tr: { from: fire.from, to: `${fire.from}, fired`, shot: true }, steps: shot }];
}

// The flexures that keep a body from turning as it moves (two or more blades side by side): a blow's turn on a body
// they hold is taken by them, as it is by nothing else that holds a body (a pin, a single blade, a seat)
const GUIDES = new Set(['parallelGuide', 'compoundGuide', 'foldedGuide']);

// Where body b is held: where each flexure on it meets it, and round each pin it turns on. And the flexures that
// drive it (those it is on the tip of), with the point where each meets it, to say how far the spring moves; and
// whether it is guided, held by a guide (GUIDES) and on no pin
function holdsOf(b, { parts, joints, pinsOf }) {
  const holds = [],
    springs = [];
  let guide = false,
    pinned = false;
  for (const [n, j] of Object.entries(joints)) {
    if (j.from !== b && j.to !== b) continue;
    const p = parts[n];
    if (p?.kind !== 'flexure') continue;
    const join = intersect(grow(p.shape, 0.2), parts[b].shape);
    if (empty(join)) continue;
    holds.push(join);
    if (GUIDES.has(j.kind)) guide = true;
    if (j.to === b) {
      const { lo, hi } = box(join);
      springs.push({ joint: n, from: j.from, at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] });
    }
  }
  for (const P of pinsOf) {
    if (P.from !== b && P.to !== b) continue;
    const R = P.r + P.c + P.lip + 0.5,
      ring = [
        Array.from({ length: 48 }, (_, i) => [
          P.at[0] + R * Math.cos((i * Math.PI) / 24),
          P.at[1] + R * Math.sin((i * Math.PI) / 24),
        ]),
      ];
    const at = intersect(ring, parts[b].shape);
    if (!empty(at)) {
      holds.push(at);
      pinned = true;
    }
    if (P.to === b) springs.push({ joint: P.joint, from: P.from, at: P.at });
  }
  return { held: union(holds), springs, guided: guide && !pinned };
}

// The cells of a body's grid joined in the plane to where it is held: the solid cells reached from the held ones, and
// the part-filled cells at their edge. A piece of the body standing apart in the plane (a pin joined to it only by a
// strap over it) is left out, with what pushes on it: the plate would carry it off on nothing
function tiedCells(fill, hold, nx, ny) {
  const tied = new Uint8Array(nx * ny),
    queue = [],
    next = (e) => {
      const i = e % nx,
        j = (e - i) / nx;
      return [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ]
        .filter(([a, b]) => a >= 0 && b >= 0 && a < nx && b < ny)
        .map(([a, b]) => b * nx + a);
    };
  for (let e = 0; e < nx * ny; e++)
    if (fill[e] >= 0.5 && hold[e] > 0.5) {
      tied[e] = 1;
      queue.push(e);
    }
  while (queue.length)
    for (const k of next(queue.pop()))
      if (!tied[k] && fill[k] >= 0.5) {
        tied[k] = 1;
        queue.push(k);
      }
  for (let e = 0; e < nx * ny; e++) if (!tied[e] && fill[e] > 0 && next(e).some((k) => tied[k] === 1)) tied[e] = 2;
  return tied;
}

// Each load shared over the solid cells round where it bears (the nearest solid cell, if none is that near), into the
// plate's forces f; one on a piece standing apart is left out. In the shot, the cells round where a blow lands are
// marked, so their strain is not read (see BEARING): the marks are returned
function spreadLoads(loads, { g, fill, solid, mid, corners, side, f }, shot) {
  const bears = new Uint8Array(g.cells);
  for (const L of loads) {
    const r = Math.max(L.kind === 'hand' ? HAND_SPREAD : CONTACT_SPREAD, side * 1.5);
    let near = [],
      best = null;
    for (let e = 0; e < g.cells; e++) {
      if (fill[e] < 0.5) continue;
      const d = Math.hypot(mid(e)[0] - L.at[0], mid(e)[1] - L.at[1]);
      if (d <= r && solid(e)) near.push(e);
      if (shot && L.kind === 'contact' && d <= r + BEARING) bears[e] = 1;
      if (!best || d < best.d) best = { e, d };
    }
    if (!near.length && best && solid(best.e)) near = [best.e];
    for (const e of near)
      for (const n of corners(e)) {
        f[2 * n] += L.force[0] / near.length / 4;
        f[2 * n + 1] += L.force[1] / near.length / 4;
      }
  }
  return bears;
}

// In the shot, the body's own mass pushes back as it is stopped or sped up, into the plate's forces f: a blow lasts
// far too short a time for a flexure to take it up, so the body's weight in motion bears it. How fast the body speeds
// up and turns is what the blows (what is on f so far) give the plate's own mass, so the plate is balanced and its
// holds only steady it; each cell's mass pushes back as the body there speeds up, along and round its centre of mass.
// A guided body (see GUIDES) is kept from turning by its guide, so the blows' turn is left to where it is held
function addInertia({ g, fill, solid, mid, corners, side, f }, { x0, y0, nx, ny }, guided) {
  const w = (e) => (solid(e) ? Math.min(1, fill[e]) : 0); // (a cell's share of the mass: its area, the rest cancels)
  let m = 0,
    cx = 0,
    cy = 0,
    I = 0;
  for (let e = 0; e < g.cells; e++) {
    m += w(e);
    cx += w(e) * mid(e)[0];
    cy += w(e) * mid(e)[1];
  }
  if (m <= 0) return;
  cx /= m;
  cy /= m;
  for (let e = 0; e < g.cells; e++) I += w(e) * ((mid(e)[0] - cx) ** 2 + (mid(e)[1] - cy) ** 2 + (side * side) / 6);
  // What the blows add up to, and their turn about the centre of mass
  let Fx = 0,
    Fy = 0,
    M = 0;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const n = g.node(i, j),
        x = x0 + i * side,
        y = y0 + j * side;
      Fx += f[2 * n];
      Fy += f[2 * n + 1];
      M += (x - cx) * f[2 * n + 1] - (y - cy) * f[2 * n];
    }
  const ax = Fx / m,
    ay = Fy / m,
    turn = guided ? 0 : M / I;
  for (let e = 0; e < g.cells; e++) {
    if (!w(e)) continue;
    const [x, y] = mid(e),
      fx = -w(e) * (ax - turn * (y - cy)),
      fy = -w(e) * (ay + turn * (x - cx));
    for (const n of corners(e)) {
      f[2 * n] += fx / 4;
      f[2 * n + 1] += fy / 4;
    }
  }
}

// One body's plate under one step's loads: its peak strain (surface von Mises over the modulus, held cells aside),
// where, and how far it bends (the most any node of the plate tied to where it is held moves)
function analyseBody({ shape, held, loads, material, height, shot, guided }) {
  const { lo, hi } = box(shape),
    side = Math.max(BODY_CELL, Math.sqrt(((hi[0] - lo[0]) * (hi[1] - lo[1])) / BODY_MOST));
  const nx = Math.ceil((hi[0] - lo[0]) / side) + 2,
    ny = Math.ceil((hi[1] - lo[1]) / side) + 2,
    x0 = lo[0] - side,
    y0 = lo[1] - side;
  const g = feaGrid({ nx, ny, h: side }),
    fill = coverage(shape, g, x0, y0),
    hold = coverage(held, g, x0, y0),
    fixed = new Uint8Array(g.dofs),
    corners = (e) => {
      const i = e % nx,
        j = (e - i) / nx;
      return [g.node(i, j), g.node(i + 1, j), g.node(i + 1, j + 1), g.node(i, j + 1)];
    };
  for (let e = 0; e < g.cells; e++)
    if (fill[e] >= 0.5 && hold[e] > 0.5) for (const n of corners(e)) fixed[2 * n] = fixed[2 * n + 1] = 1;
  if (!fixed.some(Boolean)) return { unheld: true };
  const tied = tiedCells(fill, hold, nx, ny),
    solid = (e) => tied[e] === 1;
  const f = new Float64Array(g.dofs),
    mid = (e) => [x0 + ((e % nx) + 0.5) * side, y0 + (Math.floor(e / nx) + 0.5) * side],
    cells = { g, fill, solid, mid, corners, side, f },
    bears = spreadLoads(loads, cells, !!shot);
  if (shot) addInertia(cells, { x0, y0, nx, ny }, guided);
  let r;
  try {
    r = feaAnalyse({
      grid: g,
      density: Float64Array.from(fill, (x, e) => (tied[e] ? Math.min(1, x) : 0)),
      material: { E: material.E, nu: 0.38 },
      thickness: height,
      fixed,
      loads: [f],
    });
  } catch (e) {
    if (e.code !== 'fea.unheld') throw e;
    return { unheld: true };
  }
  let peak = 0,
    at = null,
    flex = 0;
  const [u] = r.u;
  for (let e = 0; e < g.cells; e++) {
    if (!solid(e)) continue;
    for (const n of corners(e)) flex = Math.max(flex, Math.hypot(u[2 * n], u[2 * n + 1]));
    if (hold[e] > 0.5 || bears[e]) continue;
    const s = r.surface[0][e] / material.E;
    if (s > peak) {
      peak = s;
      at = mid(e);
    }
  }
  // (where the finite elements say a member is too thin for the grid to read its stress closely, and how thick it is)
  const thin = r.findings[0];
  return {
    strain: peak,
    at: at && at.map((v) => +v.toFixed(2)),
    flex,
    cell: side,
    coarse: !!thin,
    ...(thin ? { thin: { at: [x0 + thin.at[0], y0 + thin.at[1]], through: thin.values.cells * side } } : {}),
  };
}

// A body's grid is sized by the whole body, so on a large body a thin lip is a cell or two through and its strain reads
// low. Where the finite elements say so, the strain there is read again on a grid fine for the window round the thin
// member and the loads that bear near it: the body cut to the window, held where it is cut as well as where it was
// held. The larger reading counts. Null when there is nothing near to read
function zoomed({ shape, held, loads, material, height, shot, guided }, r) {
  const c = r.thin.at,
    near = loads.filter((L) => Math.hypot(L.at[0] - c[0], L.at[1] - c[1]) <= ZOOM_REACH);
  if (!near.length) return null;
  const margin = Math.max(2, 4 * r.thin.through),
    pts = [c, ...near.map((L) => L.at)],
    lo = [0, 1].map((k) => Math.min(...pts.map((p) => p[k])) - margin),
    hi = [0, 1].map((k) => Math.max(...pts.map((p) => p[k])) + margin);
  const rect = (a, b) => [
    [
      [a[0], a[1]],
      [b[0], a[1]],
      [b[0], b[1]],
      [a[0], b[1]],
    ],
  ];
  const win = rect(lo, hi),
    cut = intersect(shape, win);
  if (empty(cut)) return null;
  // (the band along the window's edge held: a few of the window's own cells, so the cut is held across it)
  const side = Math.max(BODY_CELL, Math.sqrt(((hi[0] - lo[0]) * (hi[1] - lo[1])) / BODY_MOST)),
    band = 3 * side,
    inner = rect(
      lo.map((v) => v + band),
      hi.map((v) => v - band),
    );
  const z = analyseBody({
    shape: cut,
    held: union([intersect(held, win), subtract(cut, inner)]),
    loads: near,
    material,
    height,
    shot,
    guided,
  });
  return z.unheld ? null : z;
}

// How far the spring that drives body b moves at q: its tip, where it meets the body, against where it is on the body
// it grows from (the most of its springs)
const travelOf = (sim, b, springs, q) =>
  Math.max(
    0,
    ...springs.map((s) => {
      const a = placed(sim, b, q, s.at),
        o = placed(sim, s.from, q, s.at);
      return Math.hypot(a[0] - o[0], a[1] - o[1]);
    }),
  );

// For each body: each transition's step where the most pushes on it (in the shot, more moments: see shotMoments), its
// plate loaded then, and the worst of them
function bodyResults({ bodies, sim, fire, parts, joints, pinsOf, material, height }) {
  const out = {};
  for (const b of bodies) {
    const { held, springs, guided } = holdsOf(b, { parts, joints, pinsOf });
    if (empty(held)) {
      out[b] = { unheld: true };
      continue;
    }
    let worst = null,
      most = 0;
    each: for (const { tr, steps } of stepsOf(sim, fire, b)) {
      const loaded = steps.map((step) => ({ step, loads: loadsOn(sim, b, step, tr.shot) })),
        peak = loaded.reduce((a, x) => (sizeOf(x.loads) > sizeOf(a.loads) + 1e-9 ? x : a), { step: null, loads: [] });
      for (const at of tr.shot ? shotMoments(loaded, peak) : [peak]) {
        if (!at.step || sizeOf(at.loads) < 1e-3) continue;
        most = Math.max(most, sizeOf(at.loads));
        const plate = {
          shape: parts[b].shape,
          held,
          loads: at.loads,
          material,
          height,
          shot: !!tr.shot,
          guided,
        };
        let r = analyseBody(plate);
        if (r.unheld) {
          out[b] = { unheld: true };
          break each;
        }
        if (r.thin) {
          const z = zoomed(plate, r);
          if (z && z.strain > r.strain) r = { ...r, strain: z.strain, at: z.at, cell: z.cell, coarse: z.coarse };
        }
        delete r.thin;
        // (in the shot, how far it bends under a blow is not set against its spring's travel: that is for a body that
        // gives like a spring as it is worked, and as the shot passes rest the spring has nearly nothing to move)
        const travel = tr.shot ? 0 : travelOf(sim, b, springs, at.step.q);
        const when = { from: tr.from, to: tr.to, t: at.step.t, ...(tr.shot ? { shot: true } : {}) };
        const it = { ...r, ...when, travel, loads: shares(at.loads) };
        if (!worst || badness(it, material) > badness(worst, material)) worst = it;
      }
    }
    out[b] = out[b] || (worst ? worst : { most });
  }
  return out;
}
// The moments of the shot body b is read at: where the most pushes on it, where each thing that pushes on it pushes
// hardest (the disc on its nose, a stop on its lip: each bends it somewhere else), and the shot's end
function shotMoments(loaded, peak) {
  const from = (x, by) => sizeOf(x.loads.filter((L) => `${L.kind}|${L.by}` === by)),
    sources = new Set(loaded.flatMap((x) => x.loads.map((L) => `${L.kind}|${L.by}`))),
    out = [peak];
  for (const by of sources) out.push(loaded.reduce((a, x) => (from(x, by) > from(a, by) + 1e-9 ? x : a)));
  if (loaded.length) out.push(loaded.at(-1));
  return [...new Set(out)];
}
// How near a result is to failing or warning: its strain over the limit, or its bending over the share of its
// spring's travel that warns (when it bends enough to count), whichever is the more
const badness = (r, material) =>
  Math.max(r.strain / material.strainLimit, r.travel > 1e-3 && r.flex > BODY_FLEX ? r.flex / r.travel / FLEX_SHARE : 0);
// Each source's share of what pushes on a body, for the finding (N), hardest first
const shares = (loads) => {
  const by = {};
  for (const L of loads) {
    const s = (by[`${L.kind}|${L.by}`] ??= { kind: L.kind, by: L.by, force: [0, 0] });
    s.force[0] += L.force[0];
    s.force[1] += L.force[1];
  }
  return Object.values(by)
    .map((s) => ({ kind: s.kind, by: s.by, force: +Math.hypot(...s.force).toFixed(3) }))
    .filter((s) => s.force > 1e-3)
    .sort((a, b) => b.force - a.force);
};

/**
 * The lamina.body findings, for lamina(): each rigid body's strength and stiffness under what pushes on it. A stage
 * kept between builds, by the bodies' outlines, where they are held and what loads them.
 * @param {{ f: any, parts: any, joints: any, pinsOf: any, sim: any, fire?: any, material: any, height: number, what: string }} o
 *   lamina's own: { f, parts, joints, pinsOf, sim, material, height, what }, and fire, the spec's own (the state it
 *   fires from), for a design that fires: the shot is checked as well
 */
export async function bodyStage({ f, parts, joints, pinsOf, sim, fire, material, height, what }) {
  const bodies = Object.keys(parts).filter((n) => parts[n].kind === 'body');
  if (!bodies.length) return;
  if (!sim) {
    for (const b of bodies)
      f(
        'info',
        `${what(b)}: the physics didn't run, so nothing worked out what pushes on it, and its strength isn't checked`,
        'lamina.body',
        { body: b },
      );
    return;
  }
  // (the loads are worked out here, cheaply, so the stage is kept by them: a change that moves no force on a body
  // costs nothing)
  // (and by when each step is, and how far each body's springs move then, which the findings say; and by the limit,
  // which picks each body's worst transition)
  const key = {
    check:
      'body plates, held at flexures and pins, worst step each transition and the shot, a guided body turned by its guide',
    E: material.E,
    strainLimit: material.strainLimit,
    height,
    bodies: Object.fromEntries(
      bodies.map((b) => {
        const { held, springs, guided } = holdsOf(b, { parts, joints, pinsOf });
        return [
          b,
          {
            shape: parts[b].shape,
            held,
            guided,
            steps: stepsOf(sim, fire, b).map(({ tr, steps }) => ({
              from: tr.from,
              to: tr.to,
              shot: !!tr.shot,
              at: steps.map((s) => ({
                t: s.t,
                loads: loadsOn(sim, b, s, tr.shot),
                travel: +travelOf(sim, b, springs, s.q).toFixed(4),
              })),
            })),
          },
        ];
      }),
    ),
  };
  const results = await stage('body', key, () =>
    bodyResults({ bodies, sim, fire, parts, joints, pinsOf, material, height }),
  );
  for (const b of bodies) say(f, what, b, results[b], material);
}

// One body's finding
function say(f, what, b, r, material) {
  const limit = material.strainLimit,
    pct = (x) => `${(x * 100).toFixed(2)}%`;
  if (!r || r.unheld) {
    f(
      'info',
      `${what(b)}: no flexure or pin holds it where the grid can see, so its strength isn't checked`,
      'lamina.body',
      { body: b },
    );
    return;
  }
  if (r.strain === undefined) {
    f(
      'pass',
      `${what(b)}: nothing pushes on it but its flexures${r.most ? ` (at most ${r.most.toFixed(2)} N)` : ''}, so it bends nowhere that matters`,
      'lamina.body',
      { body: b, strain: 0, flex: 0 },
    );
    return;
  }
  // (in the shot, a step's t is the time since it let go, in seconds; otherwise how far along its transition)
  const moment = r.shot
      ? `in the shot from ${r.from}, ${(r.t * 1000).toFixed(1)} ms after it lets go`
      : r.t >= 1 - 1e-9
        ? `at ${r.to}`
        : `going from ${r.from} to ${r.to}, ${Math.round(r.t * 100)}% of the way`,
    by = r.loads
      .slice(0, 3)
      .map((s) => `${s.kind === 'hand' ? 'the hand' : what(s.by)} pushing ${s.force.toFixed(2)} N`)
      .join(', '),
    share = r.travel > 1e-3 ? r.flex / r.travel : null,
    over = r.strain > limit,
    soft = share !== null && share > FLEX_SHARE && r.flex > BODY_FLEX;
  const level = over ? 'fail' : soft ? 'warn' : 'pass';
  const flexText =
    share !== null
      ? `it bends ${r.flex.toFixed(3)} mm, ${Math.round(share * 100)}% as much as the spring that drives it moves (${r.travel.toFixed(2)} mm)`
      : `it bends ${r.flex.toFixed(3)} mm`;
  f(
    level,
    `${what(b)}: ${moment}, with ${by}, it sees ${pct(r.strain)} strain at its worst${r.at ? `, near (${r.at.join(', ')})` : ''}, ${over ? 'over' : 'within'} the limit of ${pct(limit)}; ${flexText}${over ? ': it bends past where it yields, and can snap there. Thicken it there, or round the corner it bends at' : soft ? ': it gives like a spring of its own. Stiffen it' : ''}${r.coarse ? ` (the grid, ${r.cell.toFixed(2)} mm squares, is coarse there: the strain may read low)` : ''}`,
    'lamina.body',
    {
      body: b,
      strain: r.strain,
      limit,
      flex: r.flex,
      travel: r.travel,
      at: r.at,
      from: r.from,
      to: r.to,
      t: r.t,
      ...(r.shot ? { shot: true } : {}),
      loads: r.loads,
    },
  );
}
