// Mechanisms as beams that bend as far as they bend: each flexure a chain of short beam elements along its centreline,
// each rigid part a body, solved for equilibrium by Newton's method on the total energy. Large deflections, buckling,
// snap-through and any number of bodies and flexures. The elements are co-rotational Euler-Bernoulli beams (Crisfield,
// Non-linear Finite Element Analysis of Solids and Structures, 1991): each one's rigid turn taken out, what's left
// small. A part held where a step puts it reports the force it takes to hold it there, so a step's path is a force
// curve. Units: mm, N, MPa, radians.
//
// The unknowns: for each moving body its shift and turn (x, y, φ) about its reference point; for each node inside a
// flexure its shift and turn (u, v, θ). The ground doesn't move. A beam's end on a body moves with the body.
import { solve } from '@rulecad/fea/geom';
import { refuse, said } from '@rulecad/fea';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// One element's energy and its gradient, from its ends' places and turns: axial stretch and bending, the chord's own
// turn taken out
function element(e, xa, ya, ta, xb, yb, tb) {
  const dx = xb - xa,
    dy = yb - ya,
    L = Math.hypot(dx, dy),
    c = dx / L,
    s = dy / L,
    beta = wrap(Math.atan2(dy, dx) - e.a0);
  const p1 = wrap(ta - beta),
    p2 = wrap(tb - beta),
    k = (2 * e.EI) / e.L0,
    N = (e.EA * (L - e.L0)) / e.L0;
  const m1 = k * (2 * p1 + p2),
    m2 = k * (2 * p2 + p1),
    m = -(m1 + m2); // dU/dφ1, dU/dφ2, and dU/dα through both
  const energy = (e.EA * (L - e.L0) ** 2) / (2 * e.L0) + k * (p1 * p1 + p1 * p2 + p2 * p2);
  const grad = [-N * c + (m * s) / L, -N * s - (m * c) / L, m1, N * c - (m * s) / L, N * s + (m * c) / L, m2];
  return {
    energy,
    grad,
    strain:
      Math.max(Math.abs(N) / e.EA, 0) +
      (e.t / 2) * Math.max(Math.abs((2 * (2 * p1 + p2)) / e.L0), Math.abs((2 * (2 * p2 + p1)) / e.L0)),
  };
}

// The element's gradient alone, into out: the same sums as element's, without its energy and strain (the stiffness
// takes twelve of these an element)
function gradOf(e, xa, ya, ta, xb, yb, tb, out) {
  const dx = xb - xa,
    dy = yb - ya,
    L = Math.hypot(dx, dy),
    c = dx / L,
    s = dy / L,
    beta = wrap(Math.atan2(dy, dx) - e.a0);
  const p1 = wrap(ta - beta),
    p2 = wrap(tb - beta),
    k = (2 * e.EI) / e.L0,
    N = (e.EA * (L - e.L0)) / e.L0;
  const m1 = k * (2 * p1 + p2),
    m2 = k * (2 * p2 + p1),
    m = -(m1 + m2);
  out[0] = -N * c + (m * s) / L;
  out[1] = -N * s - (m * c) / L;
  out[2] = m1;
  out[3] = N * c - (m * s) / L;
  out[4] = N * s + (m * c) / L;
  out[5] = m2;
}
// Room the stiffness's assembly reuses from one element to the next
const FD_AT = new Float64Array(6),
  FD_UP = new Float64Array(6),
  FD_DOWN = new Float64Array(6),
  FD_K = new Float64Array(36),
  FD_DOFS = new Int32Array(6),
  FD_ROWS = new Float64Array(24),
  FD_KC = new Float64Array(36);

/**
 * A system as beamSystem() makes it, refused by name where it is not one (it was a TypeError from reading its dofs).
 * @param {string} what the function asked, for the message @param {any} sys
 * @returns {ReturnType<typeof beamSystem>}
 */
export function systemOf(what, sys) {
  if (!sys || typeof sys !== 'object' || !Number.isInteger(sys.dofs) || !Array.isArray(sys.elements))
    refuse('flexure.input', `${what}: give the system beamSystem({ bodies, beams }) makes (got ${said(sys)})`, {
      field: 'sys',
      got: sys,
    });
  return sys;
}
// A system and a state of it: one number for each of its unknowns
function stateOf(what, sys, q) {
  systemOf(what, sys);
  if (!q || typeof q.length !== 'number' || q.length < sys.dofs)
    refuse(
      'flexure.input',
      `${what}: q is the system's state, a number for each of its ${sys.dofs} unknowns (got ${said(q)})`,
      { field: 'q', got: q },
    );
}

/**
 * A system of rigid bodies and flexures, at rest.
 * @param {{ bodies: Record<string, { at: number[], fixed?: boolean, mass?: number, inertia?: number }>,
 *   beams: { name: string, path: number[][], thickness: number | number[], width: number, E: number, density?: number, from?: string, to?: string }[],
 *   pins?: { name: string, at: number[], from: string, to: string, k?: number, E?: number, width?: number }[],
 *   segments?: number }} spec bodies: each with its reference point (`at`); `fixed` for the ground. beams: a flexure's
 *   centreline as points from one end to the other (a beam, or a serpentine's folds), its thickness (one, or one per
 *   span between points), width and modulus, and its density for a moving system; `from` and `to` the bodies its ends
 *   are fixed to (none: that end free). pins: a point (`at`) on body `from` kept on the same point of body `to`, free to
 *   turn, as stiff as `k` (N/mm), or as its modulus `E` times the pin's `width` (its height) where no k is given.
 *   Each span is cut into elements no longer than its thickness times `segments` allows (default: 16 a beam)
 */
export function beamSystem(spec) {
  if (!spec || typeof spec !== 'object')
    refuse('flexure.input', `beamSystem: a system is { bodies, beams } (got ${said(spec)})`, {
      field: 'spec',
      got: spec,
    });
  const { bodies, beams, pins = [], segments = 16 } = spec;
  if (!bodies || typeof bodies !== 'object' || Array.isArray(bodies))
    refuse('flexure.input', `beamSystem: bodies is { name: { at: [x, y], fixed? } } (got ${said(bodies)})`, {
      field: 'bodies',
      got: bodies,
    });
  if (!Array.isArray(beams))
    refuse('flexure.input', `beamSystem: beams is a list of { name, path, thickness, width, E } (got ${said(beams)})`, {
      field: 'beams',
      got: beams,
    });
  const body = {},
    nodes = [],
    elements = [];
  let dofs = 0;
  for (const [name, b] of Object.entries(bodies))
    body[name] = {
      name,
      at: b.at,
      fixed: !!b.fixed,
      dof: b.fixed ? -1 : (dofs += 3) - 3,
      mass: b.mass ?? 0,
      inertia: b.inertia ?? 0,
    };
  for (const bm of beams) {
    // its modulus: one left out gave every element no stiffness, and the solve gave up with no word why
    if (!(typeof bm.E === 'number' && Number.isFinite(bm.E) && bm.E > 0))
      refuse(
        'flexure.material',
        `beam ${bm.name}: E is its material's modulus, a number above 0 in MPa (got ${bm.E === undefined ? 'nothing' : String(bm.E)})`,
        { field: `beams.${bm.name}.E`, got: bm.E },
      );
    // The path, cut into elements: at least `segments` along the whole, each span in proportion to its length
    const spans = bm.path.length - 1,
      lengths = bm.path.slice(1).map((p, i) => Math.hypot(p[0] - bm.path[i][0], p[1] - bm.path[i][1])),
      total = lengths.reduce((a, b) => a + b, 0);
    const pts = [bm.path[0]],
      tks = [];
    for (let i = 0; i < spans; i++) {
      const n = Math.max(1, Math.round((segments * lengths[i]) / total)),
        a = bm.path[i],
        b = bm.path[i + 1],
        t = Array.isArray(bm.thickness) ? bm.thickness[i] : bm.thickness;
      for (let k = 1; k <= n; k++) {
        pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
        tks.push(t);
      }
    }
    const end = (which, p) => {
      const name = which === 0 ? bm.from : bm.to;
      if (!name) return null;
      const b = body[name];
      if (!b)
        refuse('flexure.input', `beam ${bm.name}: no body "${name}"`, {
          field: `beams.${bm.name}.${which === 0 ? 'from' : 'to'}`,
          got: name,
        });
      return { body: b, o: [p[0] - b.at[0], p[1] - b.at[1]] };
    };
    const ids = pts.map((p, i) => {
      const fix = i === 0 ? end(0, p) : i === pts.length - 1 ? end(1, p) : null;
      if (fix) return { at: p, ...fix };
      const n = { at: p, dof: (dofs += 3) - 3, beam: bm.name };
      nodes.push(n);
      return n;
    });
    for (let i = 0; i + 1 < ids.length; i++) {
      const a = ids[i],
        b = ids[i + 1],
        L0 = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]),
        t = tks[i],
        I = (bm.width * t ** 3) / 12;
      elements.push({
        beam: bm.name,
        a,
        b,
        L0,
        a0: Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]),
        EA: bm.E * bm.width * t,
        EI: bm.E * I,
        t,
        w: bm.width,
        rho: bm.density ?? 0,
      });
    }
  }
  // Pins: a point on one body kept on the same point of another, stiff as the pin bears (E × its height), free to turn
  const ties = pins.map((p) => {
    const at = (name) => {
      const b = body[name];
      if (!b) refuse('flexure.input', `pin ${p.name}: no body "${name}"`, { field: `pins.${p.name}`, got: name });
      return { body: b, o: [p.at[0] - b.at[0], p.at[1] - b.at[1]] };
    };
    return { name: p.name, a: at(p.from), b: at(p.to), k: p.k ?? p.E * p.width };
  });
  return { body, nodes, elements, ties, dofs };
}

// An end's place, turn, and how they change with the unknowns: [dof index, ∂x, ∂y, ∂θ] rows, and the curvature term
function endOf(end, q) {
  if (end.dof != null)
    return {
      x: end.at[0] + q[end.dof],
      y: end.at[1] + q[end.dof + 1],
      t: q[end.dof + 2],
      rows: [
        [end.dof, 1, 0, 0],
        [end.dof + 1, 0, 1, 0],
        [end.dof + 2, 0, 0, 1],
      ],
    };
  const b = end.body;
  if (b.fixed) return { x: b.at[0] + end.o[0], y: b.at[1] + end.o[1], t: 0, rows: [] };
  const phi = q[b.dof + 2],
    c = Math.cos(phi),
    s = Math.sin(phi),
    rx = c * end.o[0] - s * end.o[1],
    ry = s * end.o[0] + c * end.o[1];
  return {
    x: b.at[0] + q[b.dof] + rx,
    y: b.at[1] + q[b.dof + 1] + ry,
    t: phi,
    rows: [
      [b.dof, 1, 0, 0],
      [b.dof + 1, 0, 1, 0],
      [b.dof + 2, -ry, rx, 1],
    ],
    phi: b.dof + 2,
    rx,
    ry,
  };
}

// The stiffness (the energy's Hessian) as its entries that aren't zero, keyed i × n + j. Each unknown couples to a
// handful of others (its own node's, the next node's along the beam, a body's), so a dense n × n array was almost all
// zeros, and at 939 unknowns it was 7 MB made afresh at every call. add(i, j, v) adds to an entry, get(i, j) reads
// one, entries is the Map itself and dense() makes the full array where one is wanted. Code written for the dense
// array still works: the stiffness answers to H[i * n + j] as well (read, or += to add), so a contact term passed to
// equilibrium as `extra` that writes into H that way needs no change.
function stiffness(n, guess = 64) {
  // A hash table of the entries, open addressing in typed arrays (a Map of them made most of a step's garbage)
  let size = 64;
  while (size < 2 * guess) size *= 2;
  let keys = new Float64Array(size).fill(-1),
    vals = new Float64Array(size),
    shift = 32 - Math.log2(size),
    count = 0;
  const slot = (key) => {
    let s = Math.imul(key | 0, -1640531535) >>> shift;
    while (keys[s] !== key && keys[s] !== -1) s = (s + 1) & (size - 1);
    return s;
  };
  const grow = () => {
    const ok = keys,
      ov = vals;
    size *= 2;
    shift--;
    keys = new Float64Array(size).fill(-1);
    vals = new Float64Array(size);
    for (let s = 0; s < ok.length; s++)
      if (ok[s] !== -1) {
        const t = slot(ok[s]);
        keys[t] = ok[s];
        vals[t] = ov[s];
      }
  };
  const at = (key) => {
    let s = slot(key);
    if (keys[s] === -1) {
      if (2 * (count + 1) > size) {
        grow();
        s = slot(key);
      }
      keys[s] = key;
      count++;
    }
    return s;
  };
  const S = {
    n,
    length: n * n,
    add: (i, j, v) => {
      vals[at(i * n + j)] += v;
    },
    get: (i, j) => {
      const s = slot(i * n + j);
      return keys[s] === -1 ? 0 : vals[s];
    },
    /** each entry held, as (i × n + j, value) */
    forEach: (fn) => {
      for (let s = 0; s < size; s++) if (keys[s] !== -1) fn(keys[s], vals[s]);
    },
    dense: () => {
      const A = new Float64Array(n * n);
      for (let s = 0; s < size; s++) if (keys[s] !== -1) A[keys[s]] = vals[s];
      return A;
    },
  };
  // A property named by digits is an entry's index (the names above all start with a letter)
  const index = (k) => {
    if (typeof k !== 'string') return -1;
    const c = k.charCodeAt(0);
    if (c < 48 || c > 57) return -1;
    const i = Number(k);
    return Number.isInteger(i) && i < n * n ? i : -1;
  };
  const indexed = new Proxy(S, {
    get(t, k) {
      const i = index(k);
      if (i < 0) return t[k];
      const s = slot(i);
      return keys[s] === -1 ? 0 : vals[s];
    },
    set(t, k, v) {
      const i = index(k);
      if (i >= 0) vals[at(i)] = v;
      else t[k] = v;
      return true;
    },
  });
  return { S, indexed };
}

/**
 * The system's energy at the unknowns q, its gradient and its stiffness (the Hessian), and the most strain in each
 * beam. The stiffness keeps only its entries that aren't zero: `hessian.get(i, j)` reads one, `hessian.add(i, j, v)`
 * adds to one, `hessian.forEach((i * n + j, value) => …)` visits each one held, `hessian.dense()` gives the whole
 * n × n array, and `hessian[i * n + j]` still reads (and `+=` still adds to) an entry as it did when the stiffness was
 * that array. `extra` is handed the same stiffness.
 * @param {ReturnType<typeof beamSystem>} sys @param {Float64Array} q @param {{ hessian?: boolean, extra?: (q: Float64Array, g: Float64Array, H: any) => number }} [o]
 */
export function energyOf(sys, q, { hessian = true, extra } = {}) {
  stateOf('energyOf', sys, q);
  const n = sys.dofs,
    g = new Float64Array(n),
    { S: H, indexed } = hessian
      ? stiffness(n, 36 * sys.elements.length + 36 * (sys.ties?.length ?? 0) + n)
      : { S: null, indexed: null },
    strain = {},
    energies = {};
  let U = 0;
  for (const e of sys.elements) {
    const A = endOf(e.a, q),
      B = endOf(e.b, q),
      r = element(e, A.x, A.y, A.t, B.x, B.y, B.t);
    U += r.energy;
    energies[e.beam] = (energies[e.beam] || 0) + r.energy;
    strain[e.beam] = Math.max(strain[e.beam] || 0, r.strain);
    const ends = [A, B];
    // The gradient through each end's rows
    ends.forEach((E, k) => {
      for (const [d, dx, dy, dt] of E.rows)
        g[d] += r.grad[3 * k] * dx + r.grad[3 * k + 1] * dy + r.grad[3 * k + 2] * dt;
    });
    if (!H) continue;
    // The element's own Hessian, by differences of its gradient (exact enough: the gradient is exact)
    const v = FD_AT,
      h = 1e-7 * Math.max(1, e.L0),
      K = FD_K;
    v[0] = A.x;
    v[1] = A.y;
    v[2] = A.t;
    v[3] = B.x;
    v[4] = B.y;
    v[5] = B.t;
    for (let i = 0; i < 6; i++) {
      const at = v[i];
      v[i] = at + h;
      gradOf(e, v[0], v[1], v[2], v[3], v[4], v[5], FD_UP);
      v[i] = at - h;
      gradOf(e, v[0], v[1], v[2], v[3], v[4], v[5], FD_DOWN);
      v[i] = at;
      for (let j = 0; j < 6; j++) K[i * 6 + j] = (FD_UP[j] - FD_DOWN[j]) / (2 * h);
    }
    // Into the system's: each end's rows (a dof and how the end's x, y and turn move with it), Cᵢᵀ K Cⱼ for each
    // pair. A row touches only its own end's three places, so only those terms are summed (the rest were zeros)
    const dofs = FD_DOFS,
      C = FD_ROWS, // [end's first place (0 or 3), ∂x, ∂y, ∂θ]
      KC = FD_KC;
    let rows = 0;
    for (let k = 0; k < 2; k++)
      for (const [d, dx, dy, dt] of ends[k].rows) {
        dofs[rows] = d;
        C[rows * 4] = 3 * k;
        C[rows * 4 + 1] = dx;
        C[rows * 4 + 2] = dy;
        C[rows * 4 + 3] = dt;
        rows++;
      }
    for (let j = 0; j < rows; j++) {
      const o = C[j * 4];
      for (let a = 0; a < 6; a++)
        KC[j * 6 + a] = K[a * 6 + o] * C[j * 4 + 1] + K[a * 6 + o + 1] * C[j * 4 + 2] + K[a * 6 + o + 2] * C[j * 4 + 3];
    }
    for (let i = 0; i < rows; i++) {
      const o = C[i * 4];
      for (let j = 0; j < rows; j++)
        H.add(
          dofs[i],
          dofs[j],
          C[i * 4 + 1] * KC[j * 6 + o] + C[i * 4 + 2] * KC[j * 6 + o + 1] + C[i * 4 + 3] * KC[j * 6 + o + 2],
        );
    }
    // A body's turn bends its arm: the place's second derivative in φ is minus the arm
    ends.forEach((E, k) => {
      if (E.phi != null) H.add(E.phi, E.phi, -r.grad[3 * k] * E.rx - r.grad[3 * k + 1] * E.ry);
    });
  }
  // Each pin: ½ k |a − b|², its stiffness J^T k J, and the turn's own term (a point's second derivative in φ is minus its arm)
  for (const t of sys.ties || []) {
    const A = endOf(t.a, q),
      B = endOf(t.b, q),
      dx = A.x - B.x,
      dy = A.y - B.y;
    U += 0.5 * t.k * (dx * dx + dy * dy);
    const rows = [...A.rows.map((r) => [r[0], r[1], r[2]]), ...B.rows.map((r) => [r[0], -r[1], -r[2]])];
    for (const [d, ax, ay] of rows) g[d] += t.k * (dx * ax + dy * ay);
    if (!H) continue;
    for (const [d1, ax1, ay1] of rows) for (const [d2, ax2, ay2] of rows) H.add(d1, d2, t.k * (ax1 * ax2 + ay1 * ay2));
    if (A.phi != null) H.add(A.phi, A.phi, t.k * (dx * -A.rx + dy * -A.ry));
    if (B.phi != null) H.add(B.phi, B.phi, -(t.k * (dx * -B.rx + dy * -B.ry)));
  }
  if (extra) U += extra(q, g, indexed);
  return { energy: U, grad: g, hessian: indexed, strain, energies }; // energies: each beam's own (N·mm, mJ)
}

// The band of a dense n × n matrix: the furthest any entry that isn't zero lies from the diagonal
function bandOf(A, n) {
  let bw = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) if (A[i * n + j] !== 0 && Math.abs(i - j) > bw) bw = Math.abs(i - j);
  return bw;
}

// Solve A x = b, A dense n × n (overwritten), by Gaussian elimination with partial pivoting kept to the matrix's band
// (@rulecad/fea/geom's solve): a chain of beam elements couples each node only to its neighbours, so its stiffness is
// banded and the work is n·bw² rather than n³. Null where A is singular
const luSolve = (A, b, n, bw = bandOf(A, n)) => solve(A, b, n, { band: bw, overwrite: true });

// A banded matrix of p rows kept as its band alone: row i holds columns i − bw to i + 2bw (the extra bw above is
// the room partial pivoting needs), at i × (3bw + 1) + (j − i + bw). bandLU factors it in place, as luSolve does a
// dense one, keeping each row swap (piv) and multiplier so that bandSolve can then solve for any number of right-hand
// sides. null: a pivot of nothing (the matrix is singular, or as near as makes no odds)
function bandLU(AB, p, bw) {
  const W = 3 * bw + 1,
    at = (i, j) => i * W + j - i + bw,
    piv = new Int32Array(p);
  for (let k = 0; k < p; k++) {
    const below = Math.min(p, k + bw + 1),
      right = Math.min(p, k + 2 * bw + 1);
    let m = k,
      best = Math.abs(AB[at(k, k)]);
    for (let i = k + 1; i < below; i++) {
      const v = Math.abs(AB[at(i, k)]);
      if (v > best) {
        best = v;
        m = i;
      }
    }
    if (best < 1e-300) return null;
    piv[k] = m;
    if (m !== k)
      for (let j = k; j < right; j++) {
        const t = AB[at(k, j)];
        AB[at(k, j)] = AB[at(m, j)];
        AB[at(m, j)] = t;
      }
    const d = AB[at(k, k)];
    for (let i = k + 1; i < below; i++) {
      const f = AB[at(i, k)] / d;
      if (!f) continue;
      AB[at(i, k)] = f;
      for (let j = k + 1; j < right; j++) AB[at(i, j)] -= f * AB[at(k, j)];
    }
  }
  return piv;
}
function bandSolve(AB, piv, p, bw, x) {
  const W = 3 * bw + 1,
    at = (i, j) => i * W + j - i + bw;
  for (let k = 0; k < p; k++) {
    const m = piv[k];
    if (m !== k) {
      const t = x[k];
      x[k] = x[m];
      x[m] = t;
    }
    const below = Math.min(p, k + bw + 1);
    for (let i = k + 1; i < below; i++) x[i] -= AB[at(i, k)] * x[k];
  }
  for (let i = p - 1; i >= 0; i--) {
    let s = x[i];
    const right = Math.min(p, i + 2 * bw + 1);
    for (let j = i + 1; j < right; j++) s -= AB[at(i, j)] * x[j];
    x[i] = s / AB[at(i, i)];
  }
  return x;
}

// How far apart in the numbering one node's unknowns (x, y, turn) and the next node's along the same beam can be
const NODE_BAND = 5;

/**
 * One Newton step's solve, (H + shift I) x = b over the free unknowns, with the work kept to the matrix's band.
 * The unknowns keep their numbers; the solve orders them its own way. Each beam's nodes are numbered in turn along
 * it, so among the nodes the stiffness is banded, 5 wide; a moving body couples to the ends of every beam fixed to
 * it, wherever they fall in the numbering, which made the band nearly the whole matrix when the bodies were solved
 * among the nodes. So the bodies' unknowns are set apart, a border, with any node's unknown that a contact couples
 * to another far along (a beam touching itself or another beam): the nodes left are solved by the banded LU, and
 * the border by a small dense system of what is left of it once they are (its Schur complement). The answer is
 * checked against the matrix; if the nodes alone can't be factored, the border is more than half the unknowns, or
 * the check fails, the whole matrix is solved as it always was.
 * A step tried again with more damping has the same matrix but for the shift, so what is read of it (by
 * stepMatrix: its entries, and where each unknown goes) is worked out once for all its tries.
 * @returns {{ x: Float64Array | null, band: number, border: number }} band: the band of the banded part (of the whole
 *   matrix, when it was solved whole); border: how many unknowns were solved apart from the band
 */
function stepSolve({ E, pos, p, k }, b, shift) {
  const m = pos.length;
  const whole = () => {
    const A = new Float64Array(m * m);
    for (let e = 0; e < E.count; e++) A[E.ri[e] * m + E.ci[e]] = E.vs[e];
    for (let i = 0; i < m; i++) A[i * m + i] += shift;
    const bw = bandOf(A, m);
    return { x: luSolve(A, b, m, bw), band: bw, border: 0 };
  };
  if (2 * k > m) return whole();
  const s = borderedSolve(E, pos, p, k, b, shift);
  return s && settles(E, b, s.x, shift) ? { x: s.x, band: s.bw, border: k } : whole();
}

// What stepSolve reads of a step's stiffness: its entries among the free unknowns, and the order it solves them in
function stepMatrix(H, n, free, isNode) {
  const E = entriesAmong(H, n, free);
  return { E, ...placesOf(free, isNode, E) };
}

// The stiffness's entries among the free unknowns (ri, ci: their places among them; vs: the values; count of them)
function entriesAmong(H, n, free) {
  const at = new Int32Array(n).fill(-1);
  free.forEach((d, i) => (at[d] = i));
  let ri = new Int32Array(256),
    ci = new Int32Array(256),
    vs = new Float64Array(256),
    count = 0;
  const more = (a) => {
    const c = new a.constructor(2 * a.length);
    c.set(a);
    return c;
  };
  H.forEach((key, v) => {
    if (v === 0) return;
    const r = Math.floor(key / n),
      i = at[r],
      j = at[key - r * n];
    if (i < 0 || j < 0) return;
    if (count === vs.length) {
      ri = more(ri);
      ci = more(ci);
      vs = more(vs);
    }
    ri[count] = i;
    ci[count] = j;
    vs[count++] = v;
  });
  return { ri, ci, vs, count };
}

// Where each free unknown goes: the nodes' in order, as a band (pos ≥ 0, its place there; p of them), but for any
// coupled to another further off than the next node along a beam, the later of the two of which goes to the border
// with the bodies' (pos = −1 − its place on the border; k of them). Taking unknowns out of the order only brings the
// rest closer together, so what is left is banded
function placesOf(free, isNode, { ri, ci, count }) {
  const m = free.length,
    apart = new Uint8Array(m);
  for (let i = 0; i < m; i++) if (!isNode[free[i]]) apart[i] = 1;
  for (let e = 0; e < count; e++) {
    const i = ri[e],
      j = ci[e];
    if (!apart[i] && !apart[j] && Math.abs(i - j) > NODE_BAND) apart[Math.max(i, j)] = 2;
  }
  const pos = new Int32Array(m);
  let p = 0,
    k = 0;
  for (let i = 0; i < m; i++) pos[i] = apart[i] ? -1 - k++ : p++;
  return { pos, p, k };
}

// The bordered solve: the band by bandLU, then the border's own system, A22 − A21 A11⁻¹ A12 with its right side
// b2 − A21 A11⁻¹ b1, dense (k by k), and the band's unknowns put right for the border's. null where a factor fails
function borderedSolve({ ri, ci, vs, count }, pos, p, k, b, shift) {
  const m = pos.length;
  let bw = 0;
  for (let e = 0; e < count; e++) {
    const a = pos[ri[e]],
      c = pos[ci[e]];
    if (a >= 0 && c >= 0 && Math.abs(a - c) > bw) bw = Math.abs(a - c);
  }
  const W = 3 * bw + 1,
    AB = new Float64Array(p * W),
    A12 = new Float64Array(k * p), // the border's columns among the nodes' rows, a column at a time
    A21 = [], // the nodes' columns in the border's rows: [row on the border, place in the band, value]
    A22 = new Float64Array(k * k),
    x1 = new Float64Array(p),
    b2 = new Float64Array(k);
  for (let e = 0; e < count; e++) {
    const a = pos[ri[e]],
      c = pos[ci[e]],
      v = vs[e];
    if (a >= 0 && c >= 0) AB[a * W + c - a + bw] = v;
    else if (a >= 0) A12[(-1 - c) * p + a] = v;
    else if (c >= 0) A21.push(-1 - a, c, v);
    else A22[(-1 - a) * k - 1 - c] = v;
  }
  for (let i = 0; i < m; i++) {
    const a = pos[i];
    if (a >= 0) {
      AB[a * W + bw] += shift;
      x1[a] = b[i];
    } else {
      A22[(-1 - a) * k - 1 - a] += shift;
      b2[-1 - a] = b[i];
    }
  }
  const piv = bandLU(AB, p, bw);
  if (!piv) return null;
  bandSolve(AB, piv, p, bw, x1);
  for (let c = 0; c < k; c++) bandSolve(AB, piv, p, bw, A12.subarray(c * p, (c + 1) * p));
  for (let e = 0; e < A21.length; e += 3) {
    const r = A21[e],
      a = A21[e + 1],
      v = A21[e + 2];
    for (let c = 0; c < k; c++) A22[r * k + c] -= v * A12[c * p + a];
    b2[r] -= v * x1[a];
  }
  const y = k ? luSolve(A22, b2, k) : b2;
  if (!y) return null;
  for (let c = 0; c < k; c++) {
    const yc = y[c];
    if (yc) for (let a = 0; a < p; a++) x1[a] -= A12[c * p + a] * yc;
  }
  const x = new Float64Array(m);
  for (let i = 0; i < m; i++) x[i] = pos[i] >= 0 ? x1[pos[i]] : y[-1 - pos[i]];
  return { x, bw };
}

// The check on an answer: what it leaves over, (H + shift I) x − b, small beside the sizes at work
function settles({ ri, ci, vs, count }, b, x, shift) {
  const m = x.length,
    left = Float64Array.from(b),
    rowSize = new Float64Array(m).fill(Math.abs(shift));
  for (let i = 0; i < m; i++) left[i] -= shift * x[i];
  for (let e = 0; e < count; e++) {
    left[ri[e]] -= vs[e] * x[ci[e]];
    rowSize[ri[e]] += Math.abs(vs[e]);
  }
  let worst = 0,
    size = 0,
    big = 0,
    row = 0;
  for (let i = 0; i < m; i++) {
    worst = Math.max(worst, Math.abs(left[i]));
    size = Math.max(size, Math.abs(b[i]));
    big = Math.max(big, Math.abs(x[i]));
    row = Math.max(row, rowSize[i]);
  }
  return worst <= 1e-9 * (size + row * big);
}

const BALANCE = 1e-4; // the share of the forces at work that may be left unbalanced

/**
 * Equilibrium: the unknowns that leave no net force, with some held where they're put (`held`: dof index to value) and
 * forces on others (`loads`: dof index to force). Newton's method, with a line search on the energy and a little
 * damping where the stiffness isn't positive (a buckled or snapping state), from `start`.
 * @param {ReturnType<typeof beamSystem>} sys
 * @param {{ held?: Map<number, number>, loads?: Map<number, number>, start?: Float64Array, tol?: number, iterations?: number, extra?: Function, work?: () => number }} o
 *   work: the sum of the squares of the forces `extra` put in where it was last asked (N²), counted among the forces at
 *   work when judging whether what's left unbalanced is small
 * @returns {{ q: Float64Array, energy: number, reaction: Map<number, number>, strain: Record<string, number>, converged: boolean, iterations: number, band: number, border: number }}
 *   reaction: the force (or moment) it takes to hold each held dof where it is. band and border: how the steps were
 *   solved, the widest band of the banded part and the most unknowns solved apart from it (the bodies', and any a
 *   contact couples far along), the most over all the steps; with no step taken, both 0
 */
export function equilibrium(
  sys,
  { held = new Map(), loads = new Map(), start, tol = 1e-7, iterations = 60, extra, work } = {},
) {
  systemOf('equilibrium', sys);
  const n = sys.dofs,
    q = start ? Float64Array.from(start) : new Float64Array(n);
  for (const [d, v] of held) q[d] = v;
  const free = [...Array(n).keys()].filter((d) => !held.has(d)),
    m = free.length,
    isNode = new Uint8Array(n);
  for (const nd of sys.nodes) isNode[nd.dof] = isNode[nd.dof + 1] = isNode[nd.dof + 2] = 1;
  const total = (x, hess) => {
    const r = energyOf(sys, x, { hessian: hess, extra });
    let U = r.energy;
    for (const [d, f] of loads) {
      U -= f * x[d];
      r.grad[d] -= f;
    }
    return { ...r, energy: U };
  };
  let r = total(q, true),
    it = 0,
    lambda = 0,
    converged = false,
    band = 0,
    border = 0;
  const scale = Math.max(1e-9, ...sys.elements.map((e) => e.EI / e.L0 ** 2)); // a force a typical element makes
  for (; it < iterations; it++) {
    const gf = free.map((d) => r.grad[d]),
      norm = Math.sqrt(gf.reduce((a, x) => a + x * x, 0));
    // Settled: what's left unbalanced is small beside a typical element's force, and beside the forces at work here
    // (the loads, what it takes to hold the held, and what `work` says the extra term brings in: a contact's push, a
    // hand's pull). The second matters on a fine mesh, whose short elements make the first so large that a small load
    // would pass as balanced before anything had moved; and where a contact carries the load, whose distance grid
    // leaves a millionth of a newton or so that no step takes away.
    let atWork = 0;
    for (const f of loads.values()) atWork += f * f;
    for (const d of held.keys()) atWork += r.grad[d] * r.grad[d];
    if (work) atWork += work();
    if (norm < Math.min(tol * scale * Math.sqrt(m + 1), Math.max(BALANCE * Math.sqrt(atWork), 1e-9 * scale))) {
      converged = true;
      break;
    }
    let step = null;
    const H = r.hessian,
      diag = Math.max(1e-12, ...free.map((d) => Math.abs(H.get(d, d)))),
      matrix = stepMatrix(H, n, free, isNode);
    for (let tries = 0; tries < 8 && !step; tries++) {
      const s = stepSolve(
          matrix,
          gf.map((x) => -x),
          lambda ? lambda * diag : 0,
        ),
        dx = s.x;
      band = Math.max(band, s.band);
      border = Math.max(border, s.border);
      if (dx && free.reduce((a, d, i) => a + gf[i] * dx[i], 0) < 0)
        step = dx; // a descent direction
      else lambda = lambda ? lambda * 10 : 1e-6;
    }
    if (!step) break;
    // Line search: the whole step, or less, so the energy falls
    let a = 1,
      next = null;
    for (let k = 0; k < 30; k++) {
      const x = Float64Array.from(q);
      free.forEach((d, i) => {
        x[d] += a * step[i];
      });
      const t = total(x, false);
      if (t.energy <= r.energy + 1e-4 * a * free.reduce((s, d, i) => s + gf[i] * step[i], 0) || k === 29) {
        next = x;
        break;
      }
      a /= 2;
    }
    q.set(next);
    r = total(q, true);
    lambda = a === 1 ? lambda / 10 : lambda;
    if (lambda < 1e-12) lambda = 0;
  }
  const reaction = new Map([...held.keys()].map((d) => [d, r.grad[d] + (loads.get(d) || 0)]));
  return { q, energy: r.energy, reaction, strain: r.strain, converged, iterations: it, band, border };
}

/**
 * Where everything is for unknowns q: each body's place (x, y, φ), each beam's centreline and each of its nodes' turns.
 * @param {ReturnType<typeof beamSystem>} sys @param {Float64Array} q
 */
export function shapeOf(sys, q) {
  stateOf('shapeOf', sys, q);
  const bodies = Object.fromEntries(
    Object.values(sys.body).map((b) => [b.name, b.fixed ? [0, 0, 0] : [q[b.dof], q[b.dof + 1], q[b.dof + 2]]]),
  );
  const lines = {},
    turns = {};
  for (const e of sys.elements) {
    const A = endOf(e.a, q),
      B = endOf(e.b, q),
      l = (lines[e.beam] ??= [[A.x, A.y]]),
      t = (turns[e.beam] ??= [A.t]);
    l.push([B.x, B.y]);
    t.push(B.t);
  }
  return { bodies, lines, turns };
}

/**
 * What the flexures put on the fixed bodies (the frame) at unknowns q: each element end on a fixed body, where it is,
 * the force on the body there (N) and the moment (N·mm, anticlockwise). Their opposite is what the frame must give,
 * so a frame modelled as elastic can be loaded with them.
 * @param {ReturnType<typeof beamSystem>} sys @param {Float64Array} q
 * @returns {{ body: string, at: number[], force: number[], moment: number }[]}
 */
export function fixedLoads(sys, q) {
  stateOf('fixedLoads', sys, q);
  const out = [];
  for (const e of sys.elements) {
    const A = endOf(e.a, q),
      B = endOf(e.b, q),
      r = element(e, A.x, A.y, A.t, B.x, B.y, B.t);
    [
      [e.a, A, 0],
      [e.b, B, 1],
    ].forEach(([end, P, k]) => {
      if (end.body?.fixed)
        out.push({
          beam: e.beam,
          body: end.body.name,
          at: [P.x, P.y],
          force: [-r.grad[3 * k], -r.grad[3 * k + 1]],
          moment: -r.grad[3 * k + 2],
        });
    });
  }
  return out;
}
