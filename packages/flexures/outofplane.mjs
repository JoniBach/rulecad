// Out of the plane: how a lamina's moving parts lift and tip when pushed across the print (a finger pulling a ring a
// little off the plane), which the in-plane solver can't see. Each flexure element is a grillage beam: bending out of
// the plane about its own breadth, stiff, since it's as tall as the print (E t h³ / 12); twisting about its length,
// soft, since a thin strip twists easily (G h t³ / 3 (1 - 0.63 t / h)). The bodies are rigid, each with a lift and two
// tips; the frame holds still, and anything trapping a body across the plane (a guide, a bridge) is a stiff spring.
// Linear, at rest: a measure of how laminar a mechanism stays, not a large-deflection solve.
import { solve } from '@rulecad/fea/geom'; // (Gaussian elimination with partial pivoting: small systems)

const ROUNDS = 100; // the most times a push's contacts are gone round; a few is usual

/**
 * How a beam system's bodies move out of the plane under loads across it.
 * @param {ReturnType<import('./beams.mjs').beamSystem>} sys at rest
 * @param {{ nu?: number, loads: { body: string, at: number[], force: number }[], springs?: { body: string, at: number[], k: number, gap?: number, to?: string }[] }} o
 *   loads: a force across the plane (N, +z) at a point of a body; springs: a body held across the plane at a point
 *   (N/mm), a guide or a bridge, which with a `gap` only holds once the body has moved that far either way (its play); with `to`, held to that body, not the frame
 * @returns {{ lift: (body: string, p: number[]) => number, bodies: Record<string, number[]>, nodes: Record<number, number>, touching: number[], most: (beam?: string) => number }}
 *   lift: how far a point of a body moves across the plane (mm); bodies: each body's [lift, tip about x, tip about y] at
 *   its reference point; nodes: each flexure node's lift (mm), by the node's first unknown in the plane (`dof`);
 *   touching: for each spring, the way it bears (1 up, -1 down, 0 within its play; one with no play always 1); most:
 *   the most any node of a beam lifts (mm), or of every beam with none named. Internal: the lamina's across check
 *   (checks.mjs) uses it, and it is not exported from `@rulecad/flexures`
 * @internal
 */
export function outOfPlane(sys, { nu = 0.38, loads = [], springs = [] }) {
  return acrossThePlane(sys, { nu })({ loads, springs });
}

/**
 * The same for many pushes of one system: made once, then called with each push's loads and springs. Those act on the
 * bodies alone, never on a node inside a flexure, so the nodes are solved for once, each by how the bodies move (T), and
 * what is left (R) is the bodies' own stiffness, three unknowns each. It is the same solve, with nothing left out: a
 * push then costs a few bodies' worth, not every node's, however many times its contacts are gone round.
 * @param {ReturnType<import('./beams.mjs').beamSystem>} sys at rest
 * @param {{ nu?: number }} [o]
 * @returns {(push: { loads?: { body: string, at: number[], force: number }[], springs?: { body: string, at: number[], k: number, gap?: number, to?: string }[] }) => ReturnType<typeof outOfPlane>}
 * @internal
 */
export function acrossThePlane(sys, { nu = 0.38 } = {}) {
  // The unknowns: [w, rx, ry] for each moving body, then each node inside a flexure
  const index = new Map();
  let n = 0;
  for (const b of Object.values(sys.body))
    if (!b.fixed) {
      index.set(b, n);
      n += 3;
    }
  const m = n; // (the bodies' unknowns come first)
  for (const nd of sys.nodes) {
    index.set(nd, n);
    n += 3;
  }
  const K = new Float64Array(n * n);
  // An end's rows: its [w, θ along the element, θ across it] in terms of the unknowns, as [dof, coefficient] lists
  const rowsOf = (end, a) => {
    const c = Math.cos(a),
      s = Math.sin(a);
    if (end.dof != null) {
      const i = index.get(end);
      return [
        [[i, 1]],
        [
          [i + 1, c],
          [i + 2, s],
        ],
        [
          [i + 1, s],
          [i + 2, -c],
        ],
      ];
    }
    if (end.body.fixed) return [[], [], []];
    const i = index.get(end.body),
      [ox, oy] = end.o; // a point on a body: w = w_B + rx oy - ry ox; it tips with the body
    return [
      [
        [i, 1],
        [i + 1, oy],
        [i + 2, -ox],
      ],
      [
        [i + 1, c],
        [i + 2, s],
      ],
      [
        [i + 1, s],
        [i + 2, -c],
      ],
    ];
  };
  for (const e of sys.elements) {
    const E = e.EI / ((e.w * e.t ** 3) / 12),
      G = E / (2 * (1 + nu)),
      h = e.w,
      t = e.t,
      L = e.L0;
    const EI = (E * t * h ** 3) / 12,
      GJ = ((G * h * t ** 3) / 3) * Math.max(0.1, 1 - (0.63 * t) / h);
    const kb = [
      [12, 6 * L, -12, 6 * L],
      [6 * L, 4 * L * L, -6 * L, 2 * L * L],
      [-12, -6 * L, 12, -6 * L],
      [6 * L, 2 * L * L, -6 * L, 4 * L * L],
    ].map((r) => r.map((x) => (x * EI) / L ** 3));
    const A = rowsOf(e.a, e.a0),
      B = rowsOf(e.b, e.a0);
    const bend = [A[0], A[2], B[0], B[2]],
      twist = [A[1], B[1]],
      kt = [
        [GJ / L, -GJ / L],
        [-GJ / L, GJ / L],
      ];
    const add = (rows, k) =>
      rows.forEach((ri, p) =>
        rows.forEach((rj, q) => {
          for (const [i, ci] of ri) for (const [j, cj] of rj) K[i * n + j] += ci * k[p][q] * cj;
        }),
      );
    add(bend, kb);
    add(twist, kt);
  }
  const bodyRows = (name, [x, y]) => {
    const b = sys.body[name];
    if (!b || b.fixed) return null;
    const i = index.get(b),
      ox = x - b.at[0],
      oy = y - b.at[1];
    return [
      [i, 1],
      [i + 1, oy],
      [i + 2, -ox],
    ];
  };
  // A body joined to nothing that holds it across the plane would float: a whisper of stiffness keeps the solve well posed
  const diag = Math.max(1e-12, ...Array.from({ length: n }, (_, i) => Math.abs(K[i * n + i])));
  for (let i = 0; i < n; i++) K[i * n + i] += diag * 1e-12;
  // The nodes, by how the bodies move: nothing pushes on a node, so Knn xn = -Knb xb, and xn = T xb. A flexure's nodes
  // are numbered along it, so Knn is a narrow band. The bodies' own stiffness is then R = Kbb + Kbn T
  const q = n - m,
    Knn = new Float64Array(q * q),
    Knb = new Float64Array(q * m);
  let band = 0;
  for (let i = 0; i < q; i++) {
    for (let j = 0; j < m; j++) Knb[i * m + j] = -K[(m + i) * n + j];
    for (let j = 0; j < q; j++) {
      const k = K[(m + i) * n + m + j];
      if (!k) continue;
      Knn[i * q + j] = k;
      band = Math.max(band, Math.abs(i - j));
    }
  }
  const T = solve(Knn, Knb, q, { m, band, overwrite: true }),
    R = new Float64Array(m * m);
  if (T)
    for (let i = 0; i < m; i++)
      for (let j = 0; j < m; j++) {
        let k = K[i * n + j];
        for (let l = 0; l < q; l++) k += K[i * n + m + l] * T[l * m + j];
        R[i * m + j] = k;
      }
  return ({ loads = [], springs = [] }) => {
    const f = new Float64Array(m);
    for (const L of loads) {
      const r = bodyRows(L.body, L.at);
      if (r) for (const [i, c] of r) f[i] += L.force * c;
    }
    // What holds a body across the plane (a guide, a bridge) has play: it only pushes back once the body has moved across
    // its `gap`, and only the way it was pushed (a spring with a gap, one-sided: a contact). Solved for which are touching,
    // again until that settles. Where each spring bears at the answer just as it was taken to, it is the answer: the one
    // place where the energy is least. A whole step to the next guess can pass that place, and then come back for ever,
    // the holds let go in turn (a body on a leaf, between two of them, read 24 mm where it moves under 1). So a step that
    // would pass the least on its way is stopped there: the energy then falls at each step, and it settles.
    // (a spring may hold a body to another, not the frame: a pin's cap and floor hold what turns on it to what it's on)
    // Each spring as a row over the bodies' unknowns: how far it is pushed for each (a sheet of them, spring by spring)
    const N = springs.length,
      rows = new Float64Array(N * m),
      play = springs.map((s) => (s.gap > 0 ? s.gap : 0)),
      tied = springs.map((s, k) => {
        const a = bodyRows(s.body, s.at),
          b = s.to ? bodyRows(s.to, s.at) : null;
        for (const [i, c] of a ?? []) rows[k * m + i] += c;
        for (const [i, c] of b ?? []) rows[k * m + i] -= c;
        return !!(a || b);
      });
    const lift = (x, k) => {
      let w = 0;
      for (let i = 0; i < m; i++) w += rows[k * m + i] * x[i];
      return w;
    };
    // which way each spring bears where the bodies are at x: 1 up, -1 down, 0 within its play (one with none: always)
    const sidesAt = (x) =>
      springs.map((_, k) => {
        if (!tied[k]) return 0;
        const w = lift(x, k);
        return !play[k] ? 1 : Math.abs(w) > play[k] ? Math.sign(w) : 0;
      });
    let xb = new Float64Array(m),
      touching = sidesAt(xb);
    for (let round = 0; T && round < ROUNDS; round++) {
      const A = Float64Array.from(R),
        b = Float64Array.from(f);
      for (let k = 0; k < N; k++) {
        if (!touching[k]) continue;
        for (let i = 0; i < m; i++) {
          const c = springs[k].k * rows[k * m + i];
          if (!c) continue;
          for (let j = 0; j < m; j++) A[i * m + j] += c * rows[k * m + j];
          b[i] += c * touching[k] * play[k];
        }
      }
      const next = solve(A, b, m, { overwrite: true });
      if (!next) {
        xb = new Float64Array(m);
        break;
      }
      const sides = sidesAt(next),
        d = next.map((x, i) => x - xb[i]);
      // (settled; or a spring at the very edge of its play, taken either way by a last bit of rounding: one answer)
      if (sides.every((x, k) => x === touching[k]) || d.every((x, i) => Math.abs(x) <= 1e-13 * Math.abs(next[i]))) {
        xb = next;
        break;
      }
      // How fast the energy climbs a share t of the way there (below 0, it falls): straight in t but for the springs met
      // or let go on the way, and never slower as t grows, so where it is 0 is found by halving
      let still = 0,
        steeper = 0;
      for (let i = 0; i < m; i++) {
        still -= f[i] * d[i];
        for (let j = 0; j < m; j++) {
          still += d[i] * R[i * m + j] * xb[j];
          steeper += d[i] * R[i * m + j] * d[j];
        }
      }
      const from = springs.map((_, k) => lift(xb, k)),
        by = springs.map((_, k) => lift(d, k));
      const slope = (t) => {
        let climbs = still + t * steeper;
        for (let k = 0; k < N; k++) {
          const w = from[k] + t * by[k],
            past = Math.abs(w) - play[k];
          if (past > 0) climbs += springs[k].k * past * Math.sign(w) * by[k];
        }
        return climbs;
      };
      let t = 1;
      if (slope(1) > 0) {
        let lo = 0;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + t) / 2;
          if (slope(mid) > 0) t = mid;
          else lo = mid;
        }
      }
      xb = t === 1 ? next : xb.map((x, i) => x + t * d[i]);
      touching = sidesAt(xb);
    }
    const x = new Float64Array(n);
    x.set(xb);
    if (T) for (let i = 0; i < q; i++) for (let j = 0; j < m; j++) x[m + i] += T[i * m + j] * xb[j];
    const bodies = Object.fromEntries(
      Object.values(sys.body)
        .filter((b) => !b.fixed)
        .map((b) => {
          const i = index.get(b);
          return [b.name, [x[i], x[i + 1], x[i + 2]]];
        }),
    );
    const nodes = Object.fromEntries(sys.nodes.map((nd) => [nd.dof, x[index.get(nd)]]));
    const most = (beam) =>
      Math.max(0, ...sys.nodes.filter((nd) => !beam || nd.beam === beam).map((nd) => Math.abs(x[index.get(nd)])));
    return {
      bodies,
      nodes,
      touching,
      most,
      lift: (name, [px, py]) => {
        const b = sys.body[name];
        if (!b || b.fixed) return 0;
        const i = index.get(b);
        return x[i] + (py - b.at[1]) * x[i + 1] - (px - b.at[0]) * x[i + 2];
      },
    };
  };
}
