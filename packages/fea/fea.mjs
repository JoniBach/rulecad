// Finite elements on a grid of cells, each with its own stiffness: flat parts loaded in their own plane (2D, plane
// stress, square cells) and solid parts (3D, cubes). Plain numbers in typed arrays, no dependencies: it runs in
// browsers and Node alike. Units are millimetres and newtons, so stiffness (Young's modulus) is in MPa (N/mm²) and
// displacement in mm.
//
// The grid: nx × ny (× nz) cells of side h, cell (i, j, k) with i along x, j along y and k along z, its lowest corner
// at (i h, j h, k h). Nodes are the cells' corners, with an unknown for each direction they can move (2 in 2D, 3 in
// 3D): node n's x is dof d n, its y d n + 1 (and z d n + 2), d the dimension. Nodes are numbered with the grid's
// longest side changing slowest, which keeps the stiffness matrix's band narrow.
//
// Three ways to solve:
//   "direct"  banded Cholesky factorisation: exact; quick for 2D grids up to about 100,000 cells and small 3D ones
//   "cg"      conjugate gradients, never assembling the matrix, with a diagonal (Jacobi) preconditioner
//   "mg"      conjugate gradients with a multigrid preconditioner: for big grids, and 3D. Each coarser grid's cells are
//             built from the finer grid's exactly (Galerkin: R K P, cell by cell), so it stays accurate when cells'
//             stiffnesses differ a millionfold, as they do in topology optimisation (Amir, Aage, Lazarov 2014)
// The work the solvers repeat (a stiffness product, its diagonal, dot products) sits behind a backend, so a GPU can do
// it; plain JavaScript in 64-bit floats is the reference.

import { material as asMaterial } from './material.mjs';
import { solve as solveDense } from './geom.mjs';
import { refuse, said } from './refuse.mjs';
/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
export { material } from './material.mjs';
// How the kit's libraries refuse input, with a code, the field refused and the value it got (refuse.mjs)
export { refuse, said } from './refuse.mjs';

// A grid as grid() makes it, refused by name where it is not one (it was a TypeError from reading its dim)
function gridOf(what, g) {
  if (!g || typeof g !== 'object' || !(g.dim === 2 || g.dim === 3) || !Number.isInteger(g.cells))
    refuse('fea.grid', `${what} works on a grid, as grid({ nx, ny, nz, h }) makes one (got ${said(g)})`, {
      field: 'grid',
      got: g,
    });
  return g;
}
// A list of numbers of the length asked (a typed array or a plain one). what: the function, before the message (none
// for solve's own, whose words are kept); named: the list as the message names it (its field by default)
const listOf = (what, field, v, n, per, named = field) => {
  const has = v && typeof v.length === 'number';
  if (!has || (n !== undefined && v.length !== n))
    refuse(
      'fea.input',
      (what ? `${what}: ` : '') +
        (n === undefined || !has
          ? `${named} is a list of ${n === undefined ? 'numbers' : `${n} numbers, one for each of the ${per}`} ` +
            `(got ${said(v)})`
          : `${named} has ${v.length} values for ${n} ${per}`),
      { field, got: v },
    );
  return v;
};

/**
 * @typedef {{ nx: number, ny: number, nz?: number, h?: number }} GridSize cells along x, y (and z for 3D), and their
 *   side in mm (h: 1 mm unless given)
 */
/**
 * @typedef {GridSize & { h: number, dim: 2 | 3, cells: number, nodes: number, dofs: number, cellDofs: number,
 *   edof: Int32Array, node: (i: number, j: number, k?: number) => number }} Grid
 */
/**
 * @typedef {{ E: number, nu: number }} Material Young's modulus (MPa) and Poisson's ratio (or a rule set's { modulus,
 *   poisson }, as material() takes it)
 */

// A cell's corners, in order: counter-clockwise from the lowest (then the same again a layer up, in 3D)
const CORNERS = {
  2: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  3: [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ],
};

/**
 * A grid of square (2D) or cube (3D) cells, with each cell's unknowns: its corners in order, x, y (and z) for each.
 * The cells' side h is 1 mm unless you give it.
 * @param {GridSize} size
 * @returns {Grid}
 */
export function grid(size) {
  if (!size || typeof size !== 'object' || Array.isArray(size))
    refuse(
      'fea.grid',
      `a grid is { nx, ny, nz?, h }: its cells along each side, and their side in mm (got ${said(size)})`,
      {
        field: 'size',
        got: size,
      },
    );
  const { nx, ny, nz, h = 1 } = size,
    dim = nz ? 3 : 2,
    n = dim === 3 ? [nx, ny, nz] : [nx, ny];
  n.forEach((c, a) => {
    if (!(c >= 1 && Number.isInteger(c)))
      refuse(
        'fea.grid',
        `a grid needs whole numbers of cells: ${'xyz'[a]} has ${said(c)} (got ${n.map(said).join(' × ')})`,
        {
          field: `n${'xyz'[a]}`,
          got: c,
        },
      );
  });
  if (nz != null && nz !== 0 && !(nz >= 1 && Number.isInteger(nz)))
    refuse('fea.grid', `a grid needs whole numbers of cells: z has ${said(nz)}`, { field: 'nz', got: nz });
  // (a side of 0 or below would come out further in as a part "not held still", or a cell's stiffness below 0)
  if (typeof h !== 'number' || !(h > 0) || !Number.isFinite(h))
    refuse('fea.grid', `a grid's cell side h is in mm, a number above 0 (got ${said(h)})`, { field: 'h', got: h });
  // Strides: the longest side changes slowest (ties: x slowest, then y)
  const axes = n.map((c, a) => a).sort((a, b) => n[a] - n[b] || b - a),
    stride = new Array(dim);
  let s = 1;
  for (const a of axes) {
    stride[a] = s;
    s *= n[a] + 1;
  }
  const nodes = s;
  const node =
    dim === 3 ? (i, j, k) => i * stride[0] + j * stride[1] + k * stride[2] : (i, j) => i * stride[0] + j * stride[1];
  const corners = CORNERS[dim],
    cellDofs = corners.length * dim,
    cells = n.reduce((p, c) => p * c, 1);
  const edof = new Int32Array(cells * cellDofs);
  for (let e = 0; e < cells; e++) {
    const i = e % nx,
      j = Math.floor(e / nx) % ny,
      k = dim === 3 ? Math.floor(e / (nx * ny)) : 0;
    corners.forEach((c, q) => {
      const m = node(i + c[0], j + c[1], k + (c[2] || 0));
      for (let d = 0; d < dim; d++) edof[e * cellDofs + q * dim + d] = dim * m + d;
    });
  }
  return { nx, ny, ...(dim === 3 ? { nz } : {}), h, dim, cells, nodes, dofs: dim * nodes, cellDofs, edof, node };
}

// The strain-displacement matrix of a cell of side h at natural coordinates p (each -1 to 1), row by row: 3 × 8 in 2D
// (εx, εy, γxy), 6 × 24 in 3D (εx, εy, εz, γxy, γyz, γzx)
function strains(p, h, dim) {
  const corners = CORNERS[dim],
    m = corners.length * dim,
    rows = dim === 3 ? 6 : 3,
    B = new Float64Array(rows * m);
  corners.forEach((c, q) => {
    const sign = c.map((x) => 2 * x - 1);
    // dN/dx along each axis: the corner's sign along it, times (1 + sign p) along the others, over 2^dim, times 2 / h
    const g = sign.map(
      (sa, a) => ((sa * sign.reduce((f, sb, b) => (b === a ? f : f * (1 + sb * p[b])), 1)) / (1 << dim)) * (2 / h),
    );
    const col = q * dim;
    if (dim === 2) {
      B[col] = g[0];
      B[m + col + 1] = g[1];
      B[2 * m + col] = g[1];
      B[2 * m + col + 1] = g[0];
    } else {
      B[col] = g[0];
      B[m + col + 1] = g[1];
      B[2 * m + col + 2] = g[2];
      B[3 * m + col] = g[1];
      B[3 * m + col + 1] = g[0];
      B[4 * m + col + 1] = g[2];
      B[4 * m + col + 2] = g[1];
      B[5 * m + col] = g[2];
      B[5 * m + col + 2] = g[0];
    }
  });
  return B;
}
// Stress from strain for Young's modulus 1: plane stress in 2D, isotropic in 3D
function elasticity(nu, dim) {
  if (dim === 2) {
    const f = 1 / (1 - nu * nu);
    return [f, f * nu, 0, f * nu, f, 0, 0, 0, (f * (1 - nu)) / 2];
  }
  const f = 1 / ((1 + nu) * (1 - 2 * nu)),
    a = f * (1 - nu),
    b = f * nu,
    c = (f * (1 - 2 * nu)) / 2,
    D = new Array(36).fill(0);
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) D[r * 6 + q] = r === q ? a : b;
  for (let r = 3; r < 6; r++) D[r * 6 + r] = c;
  return D;
}

/**
 * A cell's stiffness matrix (8 × 8 in 2D, 24 × 24 in 3D, row by row) for Young's modulus 1 and a cell of side 1 (in
 * 2D, thickness 1). In 2D it's the same for any cell size; in 3D it scales with the side. Integrated at 2 × 2 (× 2)
 * Gauss points, as for any bilinear (trilinear) element.
 * @param {number} nu Poisson's ratio
 * @param {2 | 3} [dim]
 * @returns {Float64Array}
 */
export function cellStiffness(nu, dim = 2) {
  if (dim !== 2 && dim !== 3)
    refuse('fea.input', `cellStiffness: dim is 2 (a flat part) or 3 (a solid) (got ${said(dim)})`, {
      field: 'dim',
      got: dim,
    });
  if (typeof nu !== 'number' || !(nu > -1 && (dim === 2 ? nu <= 0.5 : nu < 0.5)))
    refuse(
      'fea.material',
      "cellStiffness: Poisson's ratio nu is a number between -1 and 0.5, about 0.35 for printed plastics (got " +
        `${said(nu)})`,
      { field: 'nu', got: nu },
    );
  const D = elasticity(nu, dim),
    m = CORNERS[dim].length * dim,
    rows = dim === 3 ? 6 : 3,
    K = new Float64Array(m * m);
  const g = 1 / Math.sqrt(3),
    weight = 1 / (1 << dim); // side 1: the Jacobian is (1/2)^dim
  const points =
    dim === 3
      ? [-g, g].flatMap((a) => [-g, g].flatMap((b) => [-g, g].map((c) => [a, b, c])))
      : [-g, g].flatMap((a) => [-g, g].map((b) => [a, b]));
  for (const p of points) {
    const B = strains(p, 1, dim),
      DB = new Float64Array(rows * m);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < m; c++) {
        let s = 0;
        for (let t = 0; t < rows; t++) s += D[r * rows + t] * B[t * m + c];
        DB[r * m + c] = s;
      }
    for (let a = 0; a < m; a++)
      for (let b = 0; b < m; b++) {
        let s = 0;
        for (let r = 0; r < rows; r++) s += B[r * m + a] * DB[r * m + b];
        K[a * m + b] += s * weight;
      }
  }
  return K;
}

/**
 * Each node's diagonal block of an assembled matrix, inverted, with fixed dofs left out (their rows and columns zero,
 * so they don't move); a node with nothing round it (no stiffness) doesn't move either. A block made singular by a
 * fixed dof (a roller, a symmetry edge) has its free dofs inverted one by one. What a Gauss-Seidel sweep through the
 * blocks multiplies by; a backend with a smoother of its own (the threads backend) uses it too.
 * @param {Grid} g @param {MatrixPattern} pat @param {Float64Array} values assemble()'s
 * @param {Uint8Array} fixed @param {Float64Array} [into] nodes × dim × dim, written over (else a new array)
 * @returns {Float64Array}
 */
export function blockInverses(g, pat, values, fixed, into) {
  gridOf('blockInverses', g);
  if (!pat || typeof pat !== 'object')
    refuse('fea.input', `blockInverses: give the grid's pattern(g) (got ${said(pat)})`, { field: 'pat', got: pat });
  listOf('blockInverses', 'values', values);
  listOf('blockInverses', 'fixed', fixed, g.dofs, 'unknowns');
  const { dim } = g,
    bb = dim * dim,
    inv = into || new Float64Array(g.nodes * bb);
  if (into) inv.fill(0);
  const { rows, self } = pat,
    n = g.nodes;
  const D = new Float64Array(bb);
  for (let i = 0; i < n; i++) {
    const o = (rows[i] + self[i]) * bb,
      b = i * bb;
    for (let q = 0; q < bb; q++) D[q] = values[o + q];
    for (let q = 0; q < dim; q++)
      if (fixed[dim * i + q]) {
        for (let f = 0; f < dim; f++) {
          D[q * dim + f] = 0;
          D[f * dim + q] = 0;
        }
      }
    if (dim === 2) {
      const det = D[0] * D[3] - D[1] * D[2];
      if (!(Math.abs(det) > 0)) {
        // One dof fixed (a roller, a symmetry edge): the block is singular, so invert the free dof on its own,
        // as the 3D branch does. (Skipped, the node was never smoothed, and multigrid never converged)
        for (let q = 0; q < dim; q++)
          if (!fixed[dim * i + q] && D[q * dim + q] > 0) inv[b + q * dim + q] = 1 / D[q * dim + q];
        continue;
      }
      inv[b] = D[3] / det;
      inv[b + 1] = -D[1] / det;
      inv[b + 2] = -D[2] / det;
      inv[b + 3] = D[0] / det;
    } else {
      const c0 = D[4] * D[8] - D[5] * D[7],
        c1 = D[5] * D[6] - D[3] * D[8],
        c2 = D[3] * D[7] - D[4] * D[6],
        det = D[0] * c0 + D[1] * c1 + D[2] * c2;
      if (!(Math.abs(det) > 0)) {
        // Some dofs fixed: invert what's left, dof by dof where the block is diagonal there
        for (let q = 0; q < dim; q++)
          if (!fixed[dim * i + q] && D[q * dim + q] > 0) inv[b + q * dim + q] = 1 / D[q * dim + q];
        continue;
      }
      inv[b] = c0 / det;
      inv[b + 1] = (D[2] * D[7] - D[1] * D[8]) / det;
      inv[b + 2] = (D[1] * D[5] - D[2] * D[4]) / det;
      inv[b + 3] = c1 / det;
      inv[b + 4] = (D[0] * D[8] - D[2] * D[6]) / det;
      inv[b + 5] = (D[2] * D[3] - D[0] * D[5]) / det;
      inv[b + 6] = c2 / det;
      inv[b + 7] = (D[1] * D[6] - D[0] * D[7]) / det;
      inv[b + 8] = (D[0] * D[4] - D[1] * D[3]) / det;
    }
  }
  return inv;
}

/**
 * The plain JavaScript backend: the operations the iterative solvers repeat, on Float64Arrays. Another backend
 * (WebGPU, TensorFlow.js) provides the same and is tested against this one (backend-suite.mjs).
 * operator(g, ke): every cell's stiffness is ke (a cell matrix, shared) times scale[cell]; or with cellMatrices, each
 * cell has its own matrix (cells × m × m), as multigrid's coarser grids do. The matrix is assembled, in blocks (a
 * node's rows: a dim × dim block for each node it shares a cell with), once for each scale array it is given (so one
 * changed in place needs a new operator), or once from the cells' own matrices; each product is then a plain sweep.
 * An operator may also have smooth(scale, fixed, r, x): one symmetric sweep on K x = r, in place, fixed dofs left as
 * they are (here: symmetric Gauss-Seidel through the nodes' blocks). Multigrid smooths with it where it is there, and
 * with damped Jacobi sweeps (more iterations) where it isn't; it must be symmetric, as multigrid preconditions
 * conjugate gradients. backend-suite.mjs checks it.
 * @type {{ name: string, precision: number,
 *   operator: (g: Grid, ke: Float64Array | null, cellMatrices?: Float64Array) => {
 *     multiply: (scale: Float64Array | null, x: Float64Array, y: Float64Array) => void,
 *     diagonal: (scale: Float64Array | null, d: Float64Array) => void,
 *     smooth?: (scale: Float64Array | null, fixed: Uint8Array, r: Float64Array, x: Float64Array) => void },
 *   dot: (a: Float64Array, b: Float64Array) => number,
 *   axpy: (a: number, x: Float64Array, y: Float64Array) => void }}
 */
export const jsBackend = {
  name: 'js',
  precision: 64,
  operator(g, ke, cellMatrices) {
    const pat = pattern(g),
      { dim } = g,
      bb = dim * dim;
    let values = cellMatrices ? assemble(g, pat, cellMatrices, null, null) : null,
      assembledFor = cellMatrices ? undefined : {};
    const ready = (scale) => {
      if (!cellMatrices && assembledFor !== scale) {
        values = assemble(g, pat, null, ke, scale, values);
        assembledFor = scale;
      }
    };
    // Each node's diagonal block, inverted (blockInverses), kept until the values or the fixed dofs change. (By the
    // scale they were assembled for: values reassembled for another scale are the same array, so its identity said
    // nothing)
    let invFor = null,
      invScale = null,
      inv = null;
    function inverses(fixed) {
      if (inv && invFor === fixed && invScale === assembledFor) return inv;
      inv = blockInverses(g, pat, values, fixed);
      invFor = fixed;
      invScale = assembledFor;
      return inv;
    }
    return {
      multiply(scale, x, y) {
        ready(scale);
        const { rows, cols } = pat,
          n = g.nodes,
          v = values;
        if (dim === 3) {
          for (let i = 0; i < n; i++) {
            let y0 = 0,
              y1 = 0,
              y2 = 0;
            for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
              const j = cols[t] * 3,
                o = t * 9,
                x0 = x[j],
                x1 = x[j + 1],
                x2 = x[j + 2];
              y0 += v[o] * x0 + v[o + 1] * x1 + v[o + 2] * x2;
              y1 += v[o + 3] * x0 + v[o + 4] * x1 + v[o + 5] * x2;
              y2 += v[o + 6] * x0 + v[o + 7] * x1 + v[o + 8] * x2;
            }
            y[3 * i] = y0;
            y[3 * i + 1] = y1;
            y[3 * i + 2] = y2;
          }
        } else {
          for (let i = 0; i < n; i++) {
            let y0 = 0,
              y1 = 0;
            for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
              const j = cols[t] * 2,
                o = t * 4,
                x0 = x[j],
                x1 = x[j + 1];
              y0 += v[o] * x0 + v[o + 1] * x1;
              y1 += v[o + 2] * x0 + v[o + 3] * x1;
            }
            y[2 * i] = y0;
            y[2 * i + 1] = y1;
          }
        }
      },
      diagonal(scale, d) {
        ready(scale);
        const { rows, self } = pat;
        for (let i = 0; i < g.nodes; i++) {
          const o = (rows[i] + self[i]) * bb;
          for (let q = 0; q < dim; q++) d[dim * i + q] = values[o + q * dim + q];
        }
      },
      // One symmetric Gauss-Seidel sweep on K x = r, in place: forward through the nodes, then back, each node's dofs
      // solved together through its diagonal block's inverse, with its neighbours' latest values. Fixed dofs stay.
      // Symmetric, so a multigrid cycle smoothed with it can precondition conjugate gradients.
      smooth(scale, fixed, r, x) {
        ready(scale);
        const inv = inverses(fixed),
          { rows, cols } = pat,
          n = g.nodes,
          v = values;
        const node =
          dim === 3
            ? (i) => {
                let y0 = 0,
                  y1 = 0,
                  y2 = 0;
                for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
                  const j = cols[t] * 3,
                    o = t * 9,
                    x0 = x[j],
                    x1 = x[j + 1],
                    x2 = x[j + 2];
                  y0 += v[o] * x0 + v[o + 1] * x1 + v[o + 2] * x2;
                  y1 += v[o + 3] * x0 + v[o + 4] * x1 + v[o + 5] * x2;
                  y2 += v[o + 6] * x0 + v[o + 7] * x1 + v[o + 8] * x2;
                }
                const k = 3 * i,
                  b = 9 * i,
                  r0 = r[k] - y0,
                  r1 = r[k + 1] - y1,
                  r2 = r[k + 2] - y2;
                x[k] += inv[b] * r0 + inv[b + 1] * r1 + inv[b + 2] * r2;
                x[k + 1] += inv[b + 3] * r0 + inv[b + 4] * r1 + inv[b + 5] * r2;
                x[k + 2] += inv[b + 6] * r0 + inv[b + 7] * r1 + inv[b + 8] * r2;
              }
            : (i) => {
                let y0 = 0,
                  y1 = 0;
                for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
                  const j = cols[t] * 2,
                    o = t * 4,
                    x0 = x[j],
                    x1 = x[j + 1];
                  y0 += v[o] * x0 + v[o + 1] * x1;
                  y1 += v[o + 2] * x0 + v[o + 3] * x1;
                }
                const k = 2 * i,
                  b = 4 * i,
                  r0 = r[k] - y0,
                  r1 = r[k + 1] - y1;
                x[k] += inv[b] * r0 + inv[b + 1] * r1;
                x[k + 1] += inv[b + 2] * r0 + inv[b + 3] * r1;
              };
        for (let i = 0; i < n; i++) node(i);
        for (let i = n - 1; i >= 0; i--) node(i);
      },
    };
  },
  dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  },
  axpy(a, x, y) {
    for (let i = 0; i < y.length; i++) y[i] += a * x[i];
  },
};

// Memory worker threads can share, where there is such a thing (Node; browsers only when cross-origin isolated)
const Shared = typeof SharedArrayBuffer === 'function' ? SharedArrayBuffer : ArrayBuffer;
// A copy of a typed array on it
const shared = (a) => {
  const out = new a.constructor(new Shared(a.byteLength));
  out.set(a);
  return out;
};

/**
 * @typedef {object} MatrixPattern the shape of a grid's assembled stiffness matrix, in blocks of dim × dim (a node's
 *   rows hold a block for each node it shares a cell with)
 * @property {Int32Array} rows where each node's row starts in cols, and the end (nodes + 1 entries)
 * @property {Int32Array} cols the nodes in each row, in node order
 * @property {Int32Array} slot for each node and each neighbourhood offset, its place in the node's row (-1: off the
 *   grid)
 * @property {Int32Array} self each node's place in its own row (its diagonal block)
 * @property {Int32Array} pairOffset for a cell's corners p and q, the offset of q's node from p's
 * @property {number} O how many neighbourhood offsets a node has (9 in 2D, 27 in 3D)
 */
const patterns = new WeakMap();
/**
 * The assembled matrix's shape for a grid, worked out once per grid (and kept): for each node, the nodes it shares a
 * cell with (the 3 × 3 (× 3) round it, in node order: rows, cols), which of them is itself (self), and where each of
 * its neighbourhood's offsets sits in its row (slot), so a cell's entries find their blocks without searching. rows
 * and cols are in memory worker threads can share. For a backend of one's own; the threads backend uses it.
 * @param {Grid} g
 * @returns {MatrixPattern}
 */
export function pattern(g) {
  if (patterns.has(g)) return patterns.get(g);
  gridOf('pattern', g);
  const { dim, nodes } = g,
    nk = dim === 3 ? g.nz : 0,
    corners = CORNERS[dim];
  const id = (i, j, k) => (dim === 3 ? g.node(i, j, k) : g.node(i, j));
  const coords = new Int32Array(nodes * 3);
  for (let k = 0; k <= nk; k++)
    for (let j = 0; j <= g.ny; j++)
      for (let i = 0; i <= g.nx; i++) {
        const n = id(i, j, k);
        coords[3 * n] = i;
        coords[3 * n + 1] = j;
        coords[3 * n + 2] = k;
      }
  const offsets = [];
  for (let c = dim === 3 ? -1 : 0; c <= (dim === 3 ? 1 : 0); c++)
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) offsets.push([a, b, c]);
  const O = offsets.length,
    offsetIndex = (a, b, c) => (dim === 3 ? (c + 1) * 9 : 0) + (b + 1) * 3 + (a + 1);
  const slot = new Int32Array(nodes * O).fill(-1),
    rows = new Int32Array(nodes + 1),
    self = new Int32Array(nodes),
    cols = [];
  for (let n = 0; n < nodes; n++) {
    const [i, j, k] = [coords[3 * n], coords[3 * n + 1], coords[3 * n + 2]],
      near = [];
    offsets.forEach(([a, b, c], o) => {
      const I = i + a,
        J = j + b,
        K = k + c;
      if (I >= 0 && I <= g.nx && J >= 0 && J <= g.ny && K >= 0 && K <= nk) near.push([id(I, J, K), o]);
    });
    near.sort((p, q) => p[0] - q[0]);
    near.forEach(([nb, o], t) => {
      slot[n * O + o] = t;
      if (nb === n) self[n] = t;
      cols.push(nb);
    });
    rows[n + 1] = cols.length;
  }
  // For a cell's corner pair (p, q), the offset of q's node from p's
  const C = corners.length,
    pairOffset = new Int32Array(C * C);
  for (let p = 0; p < C; p++)
    for (let q = 0; q < C; q++)
      pairOffset[p * C + q] = offsetIndex(
        corners[q][0] - corners[p][0],
        corners[q][1] - corners[p][1],
        (corners[q][2] || 0) - (corners[p][2] || 0),
      );
  const out = { rows: shared(rows), cols: shared(Int32Array.from(cols)), slot, self, pairOffset, O };
  patterns.set(g, out);
  return out;
}

/**
 * The matrix's values, assembled from the cells in pattern()'s blocks (each block dim × dim, row by row): each cell
 * its own matrix (cellMatrices), or ke times its scale (1 with no scale; a cell of scale 0 is left out). For a backend
 * of one's own; the threads backend uses it.
 * @param {Grid} g @param {MatrixPattern} pat pattern(g)'s
 * @param {Float64Array | null} cellMatrices each cell's own matrix (cells × m × m, m the cell's dofs), or null
 * @param {Float64Array | null} ke one cell matrix (m × m) for every cell, where cellMatrices is null
 * @param {Float64Array | null} scale each cell's factor on ke, or null for 1 throughout
 * @param {Float64Array} [into] where to write (cleared first; cols.length × dim × dim), else a new array in shared
 *   memory
 * @returns {Float64Array}
 */
export function assemble(g, pat, cellMatrices, ke, scale, into) {
  gridOf('assemble', g);
  if (!pat || typeof pat !== 'object' || !pat.cols)
    refuse('fea.input', `assemble: give the grid's pattern(g) (got ${said(pat)})`, { field: 'pat', got: pat });
  if (!cellMatrices) listOf('assemble', 'ke', ke, g.cellDofs * g.cellDofs, 'entries of a cell matrix');
  const { rows, cols, slot, pairOffset, O } = pat,
    { dim, cells, cellDofs: m, edof } = g,
    C = CORNERS[dim].length,
    bb = dim * dim,
    mm = m * m;
  const values = into || new Float64Array(new Shared(cols.length * bb * 8));
  if (into) values.fill(0);
  const K = cellMatrices || ke;
  for (let e = 0; e < cells; e++) {
    const s = scale ? scale[e] : 1;
    if (s === 0) continue;
    const base = cellMatrices ? e * mm : 0,
      eo = e * m;
    for (let p = 0; p < C; p++) {
      const na = edof[eo + p * dim] / dim,
        row = rows[na],
        sb = na * O,
        pb = p * C;
      for (let q = 0; q < C; q++) {
        const t = (row + slot[sb + pairOffset[pb + q]]) * bb,
          kb = base + p * dim * m + q * dim;
        for (let d = 0; d < dim; d++) for (let f = 0; f < dim; f++) values[t + d * dim + f] += s * K[kb + d * m + f];
      }
    }
  }
  return values;
}

/**
 * Solve K u = f for each load. K is every cell's stiffness (cellStiffness) times scale[cell]; fixed dofs don't move.
 * @param {Grid} g
 * @param {{ scale: Float64Array, ke: Float64Array, fixed: Uint8Array, loads: Float64Array[], springs?: Float64Array,
 *   method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend, tol?: number, maxIter?: number,
 *   start?: Float64Array[] }} o
 *   springs: a stiffness added on each dof (N/mm), as a mechanism's input and output springs
 *   start: a first guess for the iterative solvers (the last solution, when solving again after a small change)
 * @returns {{ u: Float64Array[], iterations: number, again: (loads: Float64Array[]) => Float64Array[], levels?: number,
 *   warning?: string }} warning: a long, thin grid with so many cells that even its quickest solve is slow; again: more
 *   loads on the same matrix (an adjoint), reusing its factor or preconditioner; levels: multigrid's grids, the given
 *   one first. With "mg", a grid with an odd side is padded on its far sides with empty cells to one that halves,
 *   unless it is thin enough to solve directly as quickly (see padFor); the answer is for the grid given, the padding
 *   dropped.
 */
export function solve(g, o) {
  gridOf('solve', g);
  if (!o || typeof o !== 'object')
    refuse('fea.input', `solve: give what to solve, { scale, ke, fixed, loads } (got ${said(o)})`, {
      field: 'o',
      got: o,
    });
  const {
    scale,
    ke,
    fixed,
    loads,
    springs,
    method = 'direct',
    backend = jsBackend,
    tol = 1e-9,
    maxIter = 20000,
    start,
  } = o;
  // What's wrong with what was handed in is said here, by name: further in, it comes out as a part "not held still",
  // or as an answer that looks like one
  if (!['direct', 'cg', 'mg'].includes(method))
    refuse('fea.solver', `no solver ${said(method)}: direct, cg or mg`, { field: 'method', got: method });
  // (a tolerance that isn't a number, or 1, ends the iterative solve before its first step: every node at 0, a part
  // infinitely stiff; the direct solver doesn't use either, but a wrong value is said wherever it is given)
  if (typeof tol !== 'number' || !(tol > 0 && tol <= 0.1))
    refuse(
      'fea.solver',
      'tol is how closely the iterative solvers settle, as a share of the load: a number above 0 and at most 0.1, ' +
        `about 1e-9 (got ${said(tol)})`,
      { field: 'tol', got: tol },
    );
  if (!Number.isInteger(maxIter) || maxIter < 1)
    refuse(
      'fea.solver',
      `maxIter is the most steps the iterative solvers take: a whole number, 1 or more (got ${said(maxIter)})`,
      { field: 'maxIter', got: maxIter },
    );
  listOf('', 'scale', scale, g.cells, 'cells');
  listOf('', 'fixed', fixed, g.dofs, `unknowns (${g.dim} a node)`);
  if (!Array.isArray(loads))
    refuse('fea.input', `solve: loads is a list of loads, each a value for every unknown (got ${said(loads)})`, {
      field: 'loads',
      got: loads,
    });
  loads.forEach((l, c) => listOf('', `loads[${c}]`, l, g.dofs, `unknowns (${g.dim} a node)`, `load ${c + 1}`));
  if (springs) listOf('', 'springs', springs, g.dofs, 'unknowns');
  listOf('', 'ke', ke);
  for (let e = 0; e < scale.length; e++)
    if (!(scale[e] > 0) || !Number.isFinite(scale[e]))
      refuse(
        'fea.stiffness',
        `cell ${e}'s stiffness is ${said(scale[e])}: every cell needs a stiffness above 0 (a density, modulus or ` +
          'thickness is 0, negative or not a number)',
        { field: `scale[${e}]`, got: scale[e] },
      );
  for (let i = 0; i < ke.length; i++)
    if (!Number.isFinite(ke[i]))
      refuse('fea.stiffness', "the cell's stiffness matrix isn't numbers: Poisson's ratio must be between -1 and 0.5", {
        field: 'ke',
        got: ke[i],
      });
  loads.forEach((l, c) => {
    for (let i = 0; i < l.length; i++)
      if (!Number.isFinite(l[i]))
        refuse('fea.load', `load ${c + 1} has a force that isn't a number`, { field: `loads[${c}]`, got: l[i], at: i });
  });
  if (!fixed.some((f) => f))
    refuse('fea.supports', 'nothing is held: fix at least one support, or the part just moves', {
      field: 'fixed',
      got: 0,
    });
  if (method === 'mg') {
    const pad = padFor(g);
    if (pad) return solvePadded(g, pad, { scale, ke, fixed, loads, springs, backend, tol, maxIter, start });
  }
  return iterate(g, { scale, ke, fixed, loads, springs, method, backend, tol, maxIter, start });
}

// The solve itself, on what solve() has checked (or on a padded grid, whose empty cells have no stiffness at all)
function iterate(g, { scale, ke, fixed, loads, springs, method, backend, tol, maxIter, start }) {
  const held = (ls) =>
    ls.map((l) => {
      const c = Float64Array.from(l);
      for (let i = 0; i < c.length; i++) if (fixed[i]) c[i] = 0;
      return c;
    });
  if (method === 'direct') {
    const L = factor(g, { scale, ke, springs }, fixed),
      again = (ls) => held(ls).map((b) => L.solve(b));
    return { u: again(loads), iterations: 0, again };
  }
  const cells = backend.operator(g, ke); // one for the solver and its preconditioner: the matrix is assembled once
  // Springs on dofs (a mechanism's input and output): added to the product and the diagonal; the smoother, where the
  // backend has one, doesn't know them, so Jacobi then (the preconditioner needn't be exact)
  const op = springs
    ? {
        multiply(s, x, y) {
          cells.multiply(s, x, y);
          for (let i = 0; i < y.length; i++) if (springs[i]) y[i] += springs[i] * x[i];
        },
        diagonal(s, d) {
          cells.diagonal(s, d);
          for (let i = 0; i < d.length; i++) d[i] += springs[i];
        },
      }
    : cells;
  const precondition =
    method === 'mg' ? multigrid(g, { scale, ke, fixed, backend, op }) : jacobi(g, { scale, fixed, op });
  // Multigrid's coarsest grid is solved directly, and hierarchy() goes on halving while that is quicker. What is left
  // to solve slowly is a grid thin enough that a direct solve is its quickest way, and so long that it still takes
  // seconds. Said, with what to change
  const coarse = method === 'mg' ? hierarchy(g).grids.at(-1) : null,
    slow =
      coarse && directWork(coarse.dim === 3 ? [coarse.nx, coarse.ny, coarse.nz] : [coarse.nx, coarse.ny]) > SLOW_WORK;
  const warning = slow
    ? `multigrid stopped at ${[coarse.nx, coarse.ny, coarse.nz].filter(Boolean).join(' × ')} cells (${coarse.dofs} ` +
      'unknowns, solved directly): the quickest way for a part this long and thin, but slow at this many cells; ' +
      'larger cells are quicker'
    : null;
  const again = (ls) =>
    conjugateGradients(g, { scale, fixed, loads: held(ls), backend, tol, maxIter, precondition, op }).u;
  return {
    ...conjugateGradients(g, { scale, fixed, loads: held(loads), backend, tol, maxIter, start, precondition, op }),
    again,
    ...(method === 'mg' ? { levels: hierarchy(g).grids.length } : {}),
    ...(warning ? { warning } : {}),
  };
}

// Multigrid on a grid with an odd side: the side can't be halved, so the hierarchy stopped there and its coarsest grid,
// solved directly, was nearly all the work (41 × 21 × 21 cells took 164 s and 850 MB, 40 × 20 × 20 one second). Such a
// grid is padded on its far sides with empty cells (no stiffness, no loads, every node they alone touch held), so each
// side is a multiple of 2, 4 or 8, whichever is estimated quickest (padFor): more padding is more cells to iterate
// on, less leaves a larger coarsest grid to solve directly. A thin grid (a bar or plate a few cells through) has a
// narrow band, so its direct solve is cheap, and padding it, three cells through to eight, would only slow it: it is
// left as it is. The cells of the grid given are the same cells, so the answer is the same to the solver's tolerance;
// it is handed back on the grid given. A grid whose sides are all even is left as it is; where
// a coarser grid under it has an odd side, hierarchy() halves that. The padded grid, and where each node lands on it,
// are kept for the grid.
//
// The estimates are in units of about one multiply-add (some 8e8 a second here): the banded direct solve of a grid
// costs its unknowns × its band², and a multigrid solve about MG_WORK a fine unknown (calibrated on cantilevers).
const MG_WORK = 2e4,
  SLOW_WORK = 2e9; // a coarsest grid whose direct solve is estimated above this (2 to 3 s) is said to be slow

// The banded direct solve's work on a grid of these sides (factor(): its band is the widest span of a cell's unknowns,
// the shorter sides' nodes, as the longest side's index changes slowest)
function directWork(sides) {
  const dim = sides.length,
    [a, b] = [...sides].sort((x, y) => x - y),
    unknowns = dim * sides.reduce((t, s) => t * (s + 1), 1),
    band = dim * (dim === 3 ? (a + 1) * (b + 1) + a + 2 : a + 2);
  return unknowns * band * band;
}

// The sides of the coarsest grid that halving even sides alone reaches from these: what padFor weighs its choices by.
// (hierarchy() goes on past an odd side where that is quicker, so a choice's real coarsest grid is this one or smaller)
function coarsestSides(sides) {
  for (let s = sides; ; s = s.map((x) => x / 2))
    if (sides.length * s.reduce((t, x) => t * (x + 1), 1) <= COARSEST || s.some((x) => x % 2)) return s;
}

const pads = new WeakMap();
function padFor(g) {
  if (pads.has(g)) return pads.get(g);
  const sides = g.dim === 3 ? [g.nx, g.ny, g.nz] : [g.nx, g.ny];
  let out = null;
  if (g.dofs > COARSEST && sides.some((s) => s % 2)) {
    // each choice of multiple, 1 (no padding) to 8: the work to iterate on the padded grid and to solve its coarsest
    const work = (q) => {
      const padded = sides.map((s) => Math.ceil(s / q) * q);
      return MG_WORK * g.dim * padded.reduce((t, s) => t * (s + 1), 1) + directWork(coarsestSides(padded));
    };
    const q = [2, 4, 8].reduce((best, c) => (work(c) < work(best) ? c : best), 1);
    if (q === 1) {
      pads.set(g, null);
      return null;
    }
    const [nx, ny, nz] = sides.map((s) => Math.ceil(s / q) * q),
      G = grid({ nx, ny, ...(g.dim === 3 ? { nz } : {}), h: g.h }),
      nk = g.dim === 3 ? g.nz : 0,
      node = new Int32Array(g.nodes),
      cell = new Int32Array(g.cells);
    for (let k = 0; k <= nk; k++)
      for (let j = 0; j <= g.ny; j++)
        for (let i = 0; i <= g.nx; i++)
          node[g.dim === 3 ? g.node(i, j, k) : g.node(i, j)] = g.dim === 3 ? G.node(i, j, k) : G.node(i, j);
    for (let e = 0; e < g.cells; e++) {
      const i = e % g.nx,
        j = Math.floor(e / g.nx) % g.ny,
        k = Math.floor(e / (g.nx * g.ny));
      cell[e] = (k * G.ny + j) * G.nx + i;
    }
    out = { G, node, cell };
  }
  pads.set(g, out);
  return out;
}

function solvePadded(g, { G, node, cell }, { scale, fixed, loads, springs, start, ...o }) {
  const dim = g.dim,
    into = (x) => {
      const y = new Float64Array(G.dofs);
      for (let n = 0; n < g.nodes; n++) for (let d = 0; d < dim; d++) y[dim * node[n] + d] = x[dim * n + d];
      return y;
    },
    back = (y) => {
      const x = new Float64Array(g.dofs);
      for (let n = 0; n < g.nodes; n++) for (let d = 0; d < dim; d++) x[dim * n + d] = y[dim * node[n] + d];
      return x;
    };
  const Scale = new Float64Array(G.cells), // the padding: 0, no stiffness
    // a node only the padding touches is held: otherwise free, with nothing to stiffen it
    Fixed = new Uint8Array(G.dofs).fill(1);
  for (let e = 0; e < g.cells; e++) Scale[cell[e]] = scale[e];
  for (let n = 0; n < g.nodes; n++) for (let d = 0; d < dim; d++) Fixed[dim * node[n] + d] = fixed[dim * n + d];
  const r = iterate(G, {
    ...o,
    method: 'mg',
    scale: Scale,
    fixed: Fixed,
    loads: loads.map(into),
    springs: springs && into(springs),
    start: start && start.map((x) => x && into(x)),
  });
  return { ...r, u: r.u.map(back), again: (ls) => r.again(ls.map(into)).map(back) };
}

// The banded Cholesky factor of K (cells' matrices: ke × scale, or each its own), fixed dofs as identity rows. Lenient
// (a preconditioner's coarsest grid, where a coarse unknown over next to nothing can come out singular to rounding), a
// pivot that isn't positive is dropped: an identity row with no couplings, so the unknown stays put.
function factor(g, { scale, ke, cellMatrices, springs }, fixed, { lenient = false } = {}) {
  const { edof, dofs, cells, cellDofs: m } = g,
    mm = m * m;
  let b = 0;
  for (let e = 0; e < cells; e++) {
    let lo = Infinity,
      hi = -Infinity;
    for (let a = 0; a < m; a++) {
      lo = Math.min(lo, edof[e * m + a]);
      hi = Math.max(hi, edof[e * m + a]);
    }
    b = Math.max(b, hi - lo);
  }
  const w = b + 1,
    L = new Float64Array(dofs * w); // L[i][j] (j ≤ i, i - j ≤ b) at i * w + b - i + j: a row's band in order
  for (let e = 0; e < cells; e++) {
    const s = scale ? scale[e] : 1,
      K = cellMatrices || ke,
      base = cellMatrices ? e * mm : 0;
    for (let p = 0; p < m; p++) {
      const i = edof[e * m + p];
      if (fixed[i]) continue;
      for (let q = 0; q < m; q++) {
        const j = edof[e * m + q];
        if (j > i || fixed[j]) continue;
        L[i * w + b - i + j] += s * K[base + p * m + q];
      }
    }
  }
  if (springs) for (let i = 0; i < dofs; i++) if (!fixed[i]) L[i * w + b] += springs[i];
  for (let i = 0; i < dofs; i++) if (fixed[i] || L[i * w + b] === 0) L[i * w + b] = 1; // fixed, or touching no cell
  const dropped = lenient ? new Uint8Array(dofs) : null;
  for (let i = 0; i < dofs; i++) {
    const from = Math.max(0, i - b),
      ri = i * w + b - i; // L[i][k] is at ri + k
    for (let j = from; j <= i; j++) {
      if (dropped && dropped[j]) {
        L[ri + j] = 0;
        continue;
      }
      const rj = j * w + b - j;
      let s = L[ri + j],
        s1 = 0,
        s2 = 0,
        s3 = 0,
        k = from;
      for (; k + 3 < j; k += 4) {
        s -= L[ri + k] * L[rj + k];
        s1 += L[ri + k + 1] * L[rj + k + 1];
        s2 += L[ri + k + 2] * L[rj + k + 2];
        s3 += L[ri + k + 3] * L[rj + k + 3];
      } // four running sums: a little faster
      for (; k < j; k++) s -= L[ri + k] * L[rj + k];
      s -= s1 + s2 + s3;
      if (j === i) {
        if (!(s > 0)) {
          if (!dropped)
            refuse('fea.unheld', 'the part is not held still: add supports, or join loose pieces to it', {
              field: 'fixed',
              got: undefined,
            });
          dropped[i] = 1;
          s = 1;
          for (let k = from; k < i; k++) L[ri + k] = 0;
        }
        L[i * w + b] = Math.sqrt(s);
      } else L[ri + j] = s / L[j * w + b];
    }
  }
  return {
    solve(f) {
      const x = Float64Array.from(f);
      for (let i = 0; i < dofs; i++) {
        let s = x[i];
        for (let k = Math.max(0, i - b); k < i; k++) s -= L[i * w + b - i + k] * x[k];
        x[i] = s / L[i * w + b];
      }
      for (let i = dofs - 1; i >= 0; i--) {
        let s = x[i];
        for (let k = i + 1; k <= Math.min(dofs - 1, i + b); k++) s -= L[k * w + b - k + i] * x[k];
        x[i] = s / L[i * w + b];
      }
      if (dropped) for (let i = 0; i < dofs; i++) if (dropped[i]) x[i] = 0;
      return x;
    },
  };
}

// The diagonal preconditioner: each residual over its diagonal
function jacobi(g, { scale, fixed, op }) {
  const d = new Float64Array(g.dofs);
  op.diagonal(scale, d);
  for (let i = 0; i < d.length; i++) d[i] = fixed[i] || !(d[i] > 0) ? 1 : 1 / d[i];
  return (r, z) => {
    for (let i = 0; i < r.length; i++) z[i] = d[i] * r[i];
  };
}

// Conjugate gradients, matrix-free: fixed dofs stay at 0 (their rows act as the identity)
function conjugateGradients(g, { scale, fixed, loads, backend, tol, maxIter, start, precondition, op }) {
  const n = g.dofs;
  const apply = (x, y) => {
    op.multiply(scale, x, y);
    for (let i = 0; i < n; i++) if (fixed[i]) y[i] = x[i];
  };
  let total = 0;
  const u = loads.map((f, c) => {
    const x = start?.[c] ? Float64Array.from(start[c]) : new Float64Array(n);
    for (let i = 0; i < n; i++) if (fixed[i]) x[i] = 0;
    const r = new Float64Array(n),
      z = new Float64Array(n),
      p = new Float64Array(n),
      q = new Float64Array(n);
    apply(x, q);
    for (let i = 0; i < n; i++) r[i] = f[i] - q[i];
    const limit = tol * Math.sqrt(backend.dot(f, f));
    precondition(r, z);
    p.set(z);
    let rz = backend.dot(r, z),
      it = 0;
    while (Math.sqrt(backend.dot(r, r)) > limit && it < maxIter) {
      apply(p, q);
      const pq = backend.dot(p, q),
        a = rz / pq;
      if (!(pq > 0) || !Number.isFinite(a))
        refuse(
          'fea.unheld',
          'the part is not held still (it can slide or turn under this load): add supports, or join loose pieces to it',
          { field: 'fixed', got: undefined },
        ); // (a direction with no stiffness: the search would go on for ever, or stop on nonsense)
      backend.axpy(a, p, x);
      backend.axpy(-a, q, r);
      precondition(r, z);
      const next = backend.dot(r, z);
      for (let i = 0; i < n; i++) p[i] = z[i] + (next / rz) * p[i];
      rz = next;
      it++;
    }
    if (it >= maxIter)
      refuse(
        'fea.solver',
        `the solver didn't settle in ${maxIter} steps: the part may be barely held, or a piece of it loose; or the ` +
          `tolerance asked for (tol ${tol}) is closer than it can reach in that many (give a larger tol, or a ` +
          'larger maxIter)',
        { field: 'maxIter', got: maxIter, tol },
      );
    total += it;
    return x;
  });
  return { u, iterations: total };
}

// ---------- multigrid ----------
// Coarser grids halve each side while the grid has more than COARSEST unknowns. An odd side is halved rounding up, the
// last coarse cell then half empty, where that is quicker than solving the odd grid directly (halvesOn). A coarse
// cell's matrix is its 2^d children's, carried up by the trilinear (bilinear) interpolation from its corners to theirs
// (Pᵀ K P), with fixed dofs left out, so the coarse problem is the fine one seen at half the resolution. The cycle is a
// V: two damped Jacobi sweeps down, the coarsest grid solved exactly (banded Cholesky), two sweeps on the way up.
// It's symmetric, so conjugate gradients can use it as a preconditioner.
const SWEEPS = 2,
  DAMPING = 0.5,
  COARSEST = 600;

// The coarser grids under a grid, and the maps between each pair, worked out once per grid (they don't change as the
// cells' stiffnesses do)
const hierarchies = new WeakMap();
// Whether a grid with an odd side is halved again: where another grid's work, and the direct solve of the one below, is
// estimated under the direct solve of this one. Before, the coarser grids ended at the first odd side, so 50 × 26 × 26
// cells ended at 25 × 13 × 13, whose direct solve was nearly all of its 9 s
const halved = (sides) => sides.map((s) => Math.ceil(s / 2));
function halvesOn(sides) {
  const unknowns = sides.length * sides.reduce((t, s) => t * (s + 1), 1);
  return MG_WORK * unknowns + directWork(halved(sides)) < directWork(sides);
}
function hierarchy(g) {
  if (hierarchies.has(g)) return hierarchies.get(g);
  const grids = [g];
  for (;;) {
    const fg = grids.at(-1),
      sides = fg.dim === 3 ? [fg.nx, fg.ny, fg.nz] : [fg.nx, fg.ny];
    if (fg.dofs <= COARSEST || (sides.some((s) => s % 2) && !halvesOn(sides))) break;
    const [nx, ny, nz] = halved(sides);
    grids.push(grid({ nx, ny, ...(fg.dim === 3 ? { nz } : {}), h: fg.h * 2 }));
  }
  const maps = grids.slice(1).map((cg, l) => transfer(grids[l], cg));
  const out = { grids, maps };
  hierarchies.set(g, out);
  return out;
}

function multigrid(g, { scale, ke, fixed, backend, op }) {
  const { grids, maps } = hierarchy(g);
  const levels = [{ g, op, scale, fixed: Uint8Array.from(fixed), mats: null }];
  for (let l = 1; l < grids.length; l++) {
    const f = levels.at(-1),
      fg = f.g,
      cg = grids[l];
    const mats = coarsen(fg, cg, f.mats || ke, f.mats ? null : f.scale, f.fixed);
    const cfixed = new Uint8Array(cg.dofs),
      diag = new Float64Array(cg.dofs),
      m = cg.cellDofs;
    for (let e = 0; e < cg.cells; e++)
      for (let a = 0; a < m; a++) diag[cg.edof[e * m + a]] += mats[e * m * m + a * (m + 1)];
    for (let i = 0; i < cg.dofs; i++) if (!(diag[i] > 0)) cfixed[i] = 1; // nothing below moves it: held
    levels.push({ g: cg, op: backend.operator(cg, null, mats), scale: null, fixed: cfixed, mats });
  }
  for (const l of levels) {
    // each level's diagonal, for its Jacobi sweeps
    l.inv = new Float64Array(l.g.dofs);
    l.op.diagonal(l.scale, l.inv);
    for (let i = 0; i < l.inv.length; i++) l.inv[i] = l.fixed[i] || !(l.inv[i] > 0) ? 0 : DAMPING / l.inv[i];
  }
  const last = levels.at(-1),
    coarse = factor(last.g, { scale: last.scale, ke, cellMatrices: last.mats }, last.fixed, {
      lenient: levels.length > 1,
    });
  const apply = (l, x, y) => {
    l.op.multiply(l.scale, x, y);
    for (let i = 0; i < y.length; i++) if (l.fixed[i]) y[i] = 0;
  };

  const cycle = (k, r) => {
    const l = levels[k];
    if (k === levels.length - 1) {
      const x = coarse.solve(r);
      for (let i = 0; i < x.length; i++) if (l.fixed[i]) x[i] = 0;
      return x;
    }
    const n = l.g.dofs,
      x = new Float64Array(n),
      Ax = new Float64Array(n),
      res = new Float64Array(n);
    // Smoothed by a symmetric Gauss-Seidel sweep where the backend has one (once each way is about as much work as
    // two Jacobi sweeps, and smooths better), else by damped Jacobi
    const sweep = () => {
      if (l.op.smooth) l.op.smooth(l.scale, l.fixed, r, x);
      else {
        apply(l, x, Ax);
        for (let i = 0; i < n; i++) x[i] += l.inv[i] * (r[i] - Ax[i]);
      }
    };
    const sweeps = l.op.smooth ? 1 : SWEEPS;
    for (let s = 0; s < sweeps; s++) sweep();
    apply(l, x, Ax);
    for (let i = 0; i < n; i++) res[i] = l.fixed[i] ? 0 : r[i] - Ax[i];
    const e = maps[k].prolong(cycle(k + 1, maps[k].restrict(res)));
    for (let i = 0; i < n; i++) x[i] += l.fixed[i] ? 0 : e[i];
    for (let s = 0; s < sweeps; s++) sweep();
    return x;
  };
  return (r, z) => {
    const x = cycle(0, r);
    for (let i = 0; i < z.length; i++) z[i] = fixed[i] ? r[i] : x[i];
  };
}

// The interpolation weights from a coarse cell's corners to one child's corners: for child offset o (each 0 or 1),
// a (cellDofs × cellDofs) matrix P_o with child dof = Σ P_o[child][coarse] × coarse dof, kept as its nonzero entries
function childInterpolation(dim) {
  const corners = CORNERS[dim],
    m = corners.length * dim,
    out = [];
  for (const o of corners) {
    const P = new Float64Array(m * m);
    corners.forEach((c, q) => {
      // the child's corner q, at (o + c) / 2 in the coarse cell
      const at = c.map((x, a) => (o[a] + x) / 2);
      corners.forEach((C, Q) => {
        const wgt = at.reduce((p, x, a) => p * (C[a] ? x : 1 - x), 1);
        if (wgt) for (let d = 0; d < dim; d++) P[(q * dim + d) * m + Q * dim + d] = wgt;
      });
    });
    // As its nonzero entries: rows, columns, weights
    const rows = [],
      cols = [],
      wts = [];
    for (let r = 0; r < m; r++)
      for (let c = 0; c < m; c++)
        if (P[r * m + c]) {
          rows.push(r);
          cols.push(c);
          wts.push(P[r * m + c]);
        }
    out.push([Int32Array.from(rows), Int32Array.from(cols), Float64Array.from(wts)]);
  }
  return out;
}

// Each coarse cell's matrix: Σ over its children of P_oᵀ (child's matrix, fixed rows and columns left out) P_o, using
// only P_o's nonzero weights (about one in seven)
const interpolations = { 2: null, 3: null };
// On the fine level every cell's matrix is the one cell matrix scaled, so each child position's carried-up matrix
// (P_oᵀ ke P_o) is the same for every coarse cell: worked out once per cell matrix, and scaled. Only a child with a
// fixed dof (few: on the supports) is carried up the long way, with those left out.
const carried = new WeakMap();
function carriedUp(ke, dim) {
  if (carried.has(ke)) return carried.get(ke);
  const m = CORNERS[dim].length * dim,
    mm = m * m,
    P = interpolations[dim] || (interpolations[dim] = childInterpolation(dim)),
    KP = new Float64Array(mm);
  const out = P.map(([rows, cols, wts]) => {
    const o = new Float64Array(mm);
    KP.fill(0);
    for (let t = 0; t < wts.length; t++) {
      const b = rows[t],
        c = cols[t],
        w = wts[t];
      for (let a = 0; a < m; a++) KP[a * m + c] += ke[a * m + b] * w;
    }
    for (let t = 0; t < wts.length; t++) {
      const a = rows[t],
        r = cols[t],
        w = wts[t];
      for (let c = 0; c < m; c++) o[r * m + c] += w * KP[a * m + c];
    }
    return o;
  });
  carried.set(ke, out);
  return out;
}
function coarsen(fg, cg, K, scale, fixed) {
  const dim = fg.dim,
    m = fg.cellDofs,
    mm = m * m,
    corners = CORNERS[dim];
  const P = interpolations[dim] || (interpolations[dim] = childInterpolation(dim)),
    ready = scale ? carriedUp(K, dim) : null;
  const out = new Float64Array(cg.cells * mm),
    KP = new Float64Array(mm),
    held = new Uint8Array(m);
  const shared = scale ? K : null; // fine level: one matrix scaled per cell; coarser: each cell its own
  // a child's cell number from its first
  const offset = corners.map((o) => ((o[2] || 0) * fg.ny + o[1]) * fg.nx + o[0]);
  for (let E = 0; E < cg.cells; E++) {
    const I = E % cg.nx,
      J = Math.floor(E / cg.nx) % cg.ny,
      Kz = dim === 3 ? Math.floor(E / (cg.nx * cg.ny)) : 0;
    const first = (2 * Kz * fg.ny + 2 * J) * fg.nx + 2 * I,
      o0 = E * mm;
    for (let oi = 0; oi < corners.length; oi++) {
      // (past an odd side's end there is no child: that half of the coarse cell is empty)
      const [a0, b0, c0 = 0] = corners[oi];
      if (2 * I + a0 >= fg.nx || 2 * J + b0 >= fg.ny || (dim === 3 && 2 * Kz + c0 >= fg.nz)) continue;
      const e = first + offset[oi],
        s = scale ? scale[e] : 1,
        base = shared ? 0 : e * mm,
        src = shared || K;
      if (s === 0) continue;
      let any = 0;
      for (let a = 0; a < m; a++) {
        held[a] = fixed[fg.edof[e * m + a]];
        any |= held[a];
      }
      if (ready && !any) {
        const R = ready[oi];
        for (let t = 0; t < mm; t++) out[o0 + t] += s * R[t];
        continue;
      }
      const [rows, cols, wts] = P[oi];
      KP.fill(0);
      for (let t = 0; t < wts.length; t++) {
        // KP = child × P_o
        const b = rows[t];
        if (held[b]) continue;
        const c = cols[t],
          w = s * wts[t];
        for (let a = 0; a < m; a++) if (!held[a]) KP[a * m + c] += src[base + a * m + b] * w;
      }
      for (let t = 0; t < wts.length; t++) {
        // out += P_oᵀ × KP
        const a = rows[t],
          r = cols[t],
          w = wts[t],
          ro = o0 + r * m,
          ka = a * m;
        for (let c = 0; c < m; c++) out[ro + c] += w * KP[ka + c];
      }
    }
  }
  return out;
}

// Between a fine grid and the next coarser: prolong (coarse to fine: each fine node takes the interpolation of the
// coarse nodes round it, 1, 2, 4 or 8 of them) and restrict, its transpose. Each fine node's coarse nodes and weights
// are listed once, as flat arrays.
function transfer(fg, cg) {
  const dim = fg.dim,
    nk = dim === 3 ? fg.nz : 0,
    start = new Int32Array(fg.nodes + 1),
    from = [],
    weight = [];
  const order = new Int32Array(fg.nodes);
  let n = 0;
  for (let k = 0; k <= nk; k++)
    for (let j = 0; j <= fg.ny; j++)
      for (let i = 0; i <= fg.nx; i++) {
        const node = dim === 3 ? fg.node(i, j, k) : fg.node(i, j);
        let picks = [[i >> 1, j >> 1, k >> 1]];
        [i, j, k].slice(0, dim).forEach((c, a) => {
          if (c & 1) picks = picks.flatMap((p) => [p, p.map((v, b) => (b === a ? v + 1 : v))]);
        });
        for (const c of picks) {
          from.push(dim === 3 ? cg.node(c[0], c[1], c[2]) : cg.node(c[0], c[1]));
          weight.push(1 / picks.length);
        }
        order[n] = node;
        start[++n] = from.length;
      }
  const F = Int32Array.from(from),
    W = Float64Array.from(weight);
  return {
    prolong(xc) {
      const xf = new Float64Array(fg.dofs);
      for (let q = 0; q < fg.nodes; q++) {
        const o = dim * order[q];
        for (let t = start[q]; t < start[q + 1]; t++) {
          const c = dim * F[t],
            w = W[t];
          for (let d = 0; d < dim; d++) xf[o + d] += w * xc[c + d];
        }
      }
      return xf;
    },
    restrict(rf) {
      const rc = new Float64Array(cg.dofs);
      for (let q = 0; q < fg.nodes; q++) {
        const o = dim * order[q];
        for (let t = start[q]; t < start[q + 1]; t++) {
          const c = dim * F[t],
            w = W[t];
          for (let d = 0; d < dim; d++) rc[c + d] += w * rf[o + d];
        }
      }
      return rc;
    },
  };
}

/**
 * Stress at a cell's centre from its corners' movements, for Young's modulus 1: a matrix (rows × cell dofs, row by row;
 * rows: σx, σy, τxy in 2D; σx, σy, σz, τxy, τyz, τzx in 3D). Times a cell's movements and its modulus, it's the stress.
 * @param {number} h cell size (mm) @param {number} nu @param {2 | 3} dim
 * @returns {Float64Array}
 */
export function centreStress(h, nu, dim) {
  if (dim !== 2 && dim !== 3)
    refuse('fea.input', `centreStress: dim is 2 (a flat part) or 3 (a solid) (got ${said(dim)})`, {
      field: 'dim',
      got: dim,
    });
  if (typeof h !== 'number' || !(h > 0) || !Number.isFinite(h))
    refuse('fea.grid', `centreStress: the cell side h is in mm, a number above 0 (got ${said(h)})`, {
      field: 'h',
      got: h,
    });
  const m = CORNERS[dim].length * dim,
    rows = dim === 3 ? 6 : 3,
    B = strains(new Array(dim).fill(0), h, dim),
    D = elasticity(nu, dim),
    S = new Float64Array(rows * m);
  for (let p = 0; p < rows; p++)
    for (let a = 0; a < m; a++) {
      let t = 0;
      for (let q = 0; q < rows; q++) t += D[p * rows + q] * B[q * m + a];
      S[p * m + a] = t;
    }
  return S;
}

/**
 * Von Mises stress from a stress (as centreStress's rows); with grad, also its gradient with respect to the stress.
 * @param {ArrayLike<number>} s @param {2 | 3} dim @param {Float64Array} [grad]
 * @returns {number}
 */
export function vonMises(s, dim, grad) {
  if (!s || typeof s.length !== 'number' || (dim !== 2 && dim !== 3))
    refuse(
      'fea.input',
      `vonMises: give a stress, as centreStress's rows, and dim 2 or 3 (got ${said(s)} and ${said(dim)})`,
      { field: s && typeof s.length === 'number' ? 'dim' : 's', got: s && typeof s.length === 'number' ? dim : s },
    );
  const v =
    dim === 2
      ? Math.sqrt(Math.max(0, s[0] * s[0] - s[0] * s[1] + s[1] * s[1] + 3 * s[2] * s[2]))
      : Math.sqrt(
          Math.max(
            0,
            ((s[0] - s[1]) ** 2 + (s[1] - s[2]) ** 2 + (s[2] - s[0]) ** 2) / 2 +
              3 * (s[3] ** 2 + s[4] ** 2 + s[5] ** 2),
          ),
        );
  if (grad) {
    const k = v > 0 ? 1 / (2 * v) : 0;
    if (dim === 2) {
      grad[0] = k * (2 * s[0] - s[1]);
      grad[1] = k * (2 * s[1] - s[0]);
      grad[2] = k * 6 * s[2];
    } else {
      grad[0] = k * (2 * s[0] - s[1] - s[2]);
      grad[1] = k * (2 * s[1] - s[0] - s[2]);
      grad[2] = k * (2 * s[2] - s[0] - s[1]);
      grad[3] = k * 6 * s[3];
      grad[4] = k * 6 * s[4];
      grad[5] = k * 6 * s[5];
    }
  }
  return v;
}

/**
 * Each cell's von Mises stress (MPa) at its centre, from a solution u.
 * @param {Grid} g @param {Float64Array} u @param {Float64Array} modulus each cell's Young's modulus (MPa)
 * @param {number} nu
 * @returns {Float64Array}
 */
export function stress(g, u, modulus, nu) {
  gridOf('stress', g);
  listOf('stress', 'u', u, g.dofs, 'unknowns');
  listOf('stress', 'modulus', modulus, g.cells, 'cells');
  const dim = g.dim,
    m = g.cellDofs,
    rows = dim === 3 ? 6 : 3,
    B = strains(new Array(dim).fill(0), g.h, dim),
    D = elasticity(nu, dim),
    out = new Float64Array(g.cells);
  const strain = new Float64Array(rows);
  for (let e = 0; e < g.cells; e++) {
    strain.fill(0);
    for (let p = 0; p < rows; p++) for (let a = 0; a < m; a++) strain[p] += B[p * m + a] * u[g.edof[e * m + a]];
    const s = new Array(rows).fill(0).map((_, p) => {
      let t = 0;
      for (let q = 0; q < rows; q++) t += D[p * rows + q] * strain[q];
      return modulus[e] * t;
    });
    out[e] = vonMises(s, dim);
  }
  return out;
}

// The stress field a cell carries, as few terms as it has ways to deform (5 in 2D, 18 in 3D): each term a stress
// component times a product of the natural coordinates (Pian and Sumihara 1984 in 2D, Pian and Tong 1986 in 3D).
// Each term: [component, power of ξ, power of η, power of ζ].
const STRESS_TERMS = {
  2: [
    [0, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [0, 0, 1],
    [1, 1, 0],
  ].map(([c, a, b]) => [c, a, b, 0]),
  3: [
    [0, 0, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
    [0, 0, 1, 1],
    [1, 0, 0, 0],
    [1, 0, 0, 1],
    [1, 1, 0, 0],
    [1, 1, 0, 1],
    [2, 0, 0, 0],
    [2, 1, 0, 0],
    [2, 0, 1, 0],
    [2, 1, 1, 0],
    [3, 0, 0, 0],
    [3, 0, 0, 1],
    [4, 0, 0, 0],
    [4, 1, 0, 0],
    [5, 0, 0, 0],
    [5, 0, 1, 0],
  ],
};
const termsAt = (p, dim) =>
  STRESS_TERMS[dim].map(([c, ...pow]) => [c, pow.slice(0, dim).reduce((f, k, a) => f * (k ? p[a] : 1), 1)]);

// For each corner of a cell of side 1 and modulus 1, the matrix (rows × cell dofs) from its movements to the stress at
// that corner, read from the forces the cell puts on its corners (K u) rather than from its strains: the stress field
// (in STRESS_TERMS) whose work over the cell's strains gives exactly those forces. The cells' forces balance the load,
// so across a section this field carries the whole bending moment, even where square cells bend too stiffly and their
// strains read low; but it puts too much of the moment at each cell's edges, so alone it reads high (by about 9% at 4
// cells through, 4% at 10). See surfaceStress.
const balanced = new Map();
function balancedCorners(nu, dim) {
  const key = `${dim} ${nu}`;
  if (balanced.has(key)) return balanced.get(key);
  const m = CORNERS[dim].length * dim,
    n = STRESS_TERMS[dim].length,
    ke = cellStiffness(nu, dim),
    gp = 1 / Math.sqrt(3),
    w = 1 / (1 << dim);
  const points =
    dim === 3
      ? [-gp, gp].flatMap((a) => [-gp, gp].flatMap((b) => [-gp, gp].map((c) => [a, b, c])))
      : [-gp, gp].flatMap((a) => [-gp, gp].map((b) => [a, b]));
  const G = new Float64Array(n * m); // ∫ Pᵀ B over the cell: term t's work over dof a's strain
  for (const p of points) {
    const B = strains(p, 1, dim);
    termsAt(p, dim).forEach(([c, v], t) => {
      for (let a = 0; a < m; a++) G[t * m + a] += w * v * B[c * m + a];
    });
  }
  // R = (G Gᵀ)⁻¹ G ke: the terms whose forces Gᵀ β are the cell's K u (exactly: K u has no rigid part, and G's rows
  // span the rest)
  const A = new Float64Array(n * n),
    GK = new Float64Array(n * m);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      let t = 0;
      for (let a = 0; a < m; a++) t += G[i * m + a] * G[j * m + a];
      A[i * n + j] = t;
    }
  for (let i = 0; i < n; i++)
    for (let b = 0; b < m; b++) {
      let t = 0;
      for (let a = 0; a < m; a++) t += G[i * m + a] * ke[a * m + b];
      GK[i * m + b] = t;
    }
  const R = solveDense(A, GK, n, { m }); // (A is symmetric positive definite: never singular)
  const out = CORNERS[dim].map((c) => {
    const S = new Float64Array((dim === 3 ? 6 : 3) * m);
    termsAt(
      c.map((x) => 2 * x - 1),
      dim,
    ).forEach(([comp, v], t) => {
      for (let a = 0; a < m; a++) S[comp * m + a] += v * R[t * m + a];
    });
    return S;
  });
  balanced.set(key, out);
  return out;
}

// How much of the force-balanced reading (balancedCorners) goes into the surface stress; the rest is the strain
// reading. Square cells bend too stiffly (3% at 4 cells through in 2D, 4% in 3D), so the strains read low (4% and 6%
// at 4 cells), and the force-balanced field reads high by about twice that: a third of one and two thirds of the other
// cancel the two errors. Measured on cantilevers and a beam under pure moment, 2D and 3D, Poisson's ratio 0 to 0.45, 4
// to 20 cells through: within 2% of beam theory at mid-span and a beam's depth from the support (test/surface-
// stress.test.mjs; right at a clamped edge the stress is concentrated, and reads higher as cells shrink). Both
// readings are exact for a cell in uniform stress, so the blend is too.
const BALANCED_SHARE = 1 / 3;

/**
 * The stress at the part's surface, where bending puts its peak. `stress` reads each cell at its centre, half a cell
 * inside the surface: in a member n cells through it reads the bending stress low by about one cell's share (27% at 4
 * cells, 10% at 10). This reads each cell's stress at its corners instead, averages each stress component over the
 * solid cells (density 0.5 or more) round each node, and gives von Mises there (patch recovery). Averaging over the
 * cells round a node cancels the false shear a square cell shows at its corners when it bends. At a corner the stress
 * is two thirds the cell's strains read there, and one third the stress field that reproduces the forces on its corners
 * (BALANCED_SHARE): the strains alone read low where the cells bend too stiffly. A 4-cell-deep cantilever's surface
 * stress is within 2% of M c / I, in 2D and 3D, away from the clamped end. At a sharp inside corner, or a curved edge
 * stepped into cells, the peak keeps rising as the cells shrink: the stress there is concentrated beyond what any grid
 * settles on. A node with no solid cell round it is averaged over the cells it has.
 * @param {Grid} g @param {Float64Array} u @param {Float64Array} modulus each cell's Young's modulus (MPa)
 * @param {number} nu
 * @param {ArrayLike<number>} [density] each cell's density, 0 to 1 (all solid if left out)
 * @returns {{ nodes: Float64Array, cells: Float64Array }} nodes: von Mises (MPa) at each node; cells: for a solid cell,
 *   the largest of its corners' (its surface stress), and for a cell under 0.5, its centre stress (as `stress`)
 */
export function surfaceStress(g, u, modulus, nu, density) {
  gridOf('surfaceStress', g);
  listOf('surfaceStress', 'u', u, g.dofs, 'unknowns');
  listOf('surfaceStress', 'modulus', modulus, g.cells, 'cells');
  if (density != null) listOf('surfaceStress', 'density', density, g.cells, 'cells');
  return recover(g, u, modulus, nu, density, null);
}
// surfaceStress, given the centre stress where it is already worked out (analyse)
function recover(g, u, modulus, nu, density, centres) {
  const dim = g.dim,
    m = g.cellDofs,
    rows = dim === 3 ? 6 : 3,
    corners = CORNERS[dim],
    C = corners.length,
    D = elasticity(nu, dim);
  // Each corner's matrix from the cell's movements to its stress there (modulus 1): D B at the corner, blended with the
  // force-balanced field there (which scales as 1 / h, as B does)
  const W = BALANCED_SHARE,
    bal = balancedCorners(nu, dim);
  const S = corners.map((c, q) => {
    const B = strains(
        c.map((x) => 2 * x - 1),
        g.h,
        dim,
      ),
      out = new Float64Array(rows * m);
    for (let p = 0; p < rows; p++)
      for (let a = 0; a < m; a++) {
        let t = 0;
        for (let r = 0; r < rows; r++) t += D[p * rows + r] * B[r * m + a];
        out[p * m + a] = (1 - W) * t + (W * bal[q][p * m + a]) / g.h;
      }
    return out;
  });
  const solid = (e) => !density || density[e] >= 0.5;
  const sumSolid = new Float64Array(g.nodes * rows),
    nSolid = new Uint8Array(g.nodes),
    sumAll = new Float64Array(g.nodes * rows),
    nAll = new Uint8Array(g.nodes);
  const ue = new Float64Array(m);
  for (let e = 0; e < g.cells; e++) {
    const eo = e * m,
      inside = solid(e);
    for (let a = 0; a < m; a++) ue[a] = u[g.edof[eo + a]];
    for (let q = 0; q < C; q++) {
      const n = g.edof[eo + q * dim] / dim,
        Sq = S[q];
      for (let p = 0; p < rows; p++) {
        let t = 0;
        for (let a = 0, o = p * m; a < m; a++) t += Sq[o + a] * ue[a];
        t *= modulus[e];
        sumAll[n * rows + p] += t;
        if (inside) sumSolid[n * rows + p] += t;
      }
      nAll[n]++;
      if (inside) nSolid[n]++;
    }
  }
  const nodes = new Float64Array(g.nodes),
    s = new Float64Array(rows);
  for (let n = 0; n < g.nodes; n++) {
    const [sum, k] = nSolid[n] ? [sumSolid, nSolid[n]] : [sumAll, nAll[n]];
    if (!k) continue;
    for (let p = 0; p < rows; p++) s[p] = sum[n * rows + p] / k;
    nodes[n] = vonMises(s, dim);
  }
  const centre = density ? centres || stress(g, u, modulus, nu) : null,
    cells = new Float64Array(g.cells);
  for (let e = 0; e < g.cells; e++) {
    if (!solid(e)) {
      cells[e] = centre[e];
      continue;
    }
    let most = 0;
    for (let q = 0; q < C; q++) most = Math.max(most, nodes[g.edof[e * m + q * dim] / dim]);
    cells[e] = most;
  }
  return { nodes, cells };
}

// Members under this many cells through, at the peak stress, are said: the grid reads stress there roughly
const STRESS_CELLS = 8;

// Where a load's peak surface stress is in a member under STRESS_CELLS cells through, a finding saying so. The member's
// thickness is counted in solid cells, from the peak cell to the first cell under 0.5 or the grid's edge each way,
// along the axes the stress changes fastest across the peak cell (through the depth, for a beam that bends): the
// shortest.
function coarsePeak(g, density, surface, centre, load, loads) {
  const dim = g.dim,
    m = g.cellDofs,
    corners = CORNERS[dim],
    nz = dim === 3 ? g.nz : 1;
  let peak = -1;
  for (let e = 0; e < g.cells; e++)
    if (density[e] >= 0.5 && (peak < 0 || surface.cells[e] > surface.cells[peak])) peak = e;
  if (peak < 0 || !(surface.cells[peak] > 0)) return null;
  const at = [peak % g.nx, Math.floor(peak / g.nx) % g.ny, dim === 3 ? Math.floor(peak / (g.nx * g.ny)) : 0],
    sides = [g.nx, g.ny, nz];
  const change = [...Array(dim)].map((_, a) => {
    // the corners' stress on the cell's far face less its near face, along each axis
    let d = 0;
    corners.forEach((c, q) => {
      d += (c[a] ? 1 : -1) * surface.nodes[g.edof[peak * m + q * dim] / dim];
    });
    return Math.abs(d);
  });
  const steepest = Math.max(...change),
    cell = (p) => (p[2] * g.ny + p[1]) * g.nx + p[0];
  const run = (axis) => {
    let n = 1;
    for (const step of [-1, 1])
      for (let p = at.slice(); ;) {
        p[axis] += step;
        if (p[axis] < 0 || p[axis] >= sides[axis] || !(density[cell(p)] >= 0.5)) break;
        n++;
      }
    return n;
  };
  // At a clamped end the stress also changes fast along the member (the held face reads low), so the steepest axis
  // alone can be the length: count each axis the stress changes across by at least half as much, and take the shortest
  let through = Infinity;
  for (let a = 0; a < dim; a++) if (change[a] >= steepest / 2) through = Math.min(through, run(a));
  if (through >= STRESS_CELLS) return null;
  const lo = at.slice(0, dim).map((i) => i * g.h),
    hi = lo.map((x) => x + g.h),
    r = (x) => Math.round(x * 1000) / 1000;
  const most = surface.cells[peak],
    low = Math.max(0, Math.round((1 - centre[peak] / most) * 100));
  return {
    level: 'warn',
    code: 'fea.coarse-stress',
    text:
      `the highest stress${loads > 1 ? ` under load ${load + 1}` : ''}, ${r(most)} MPa at the part's surface, ` +
      `is in a member only ${through} cell${through === 1 ? '' : 's'} through, under the ${STRESS_CELLS} it takes ` +
      `to read stress closely: there the centre stress reads ${low}% lower, and even the surface stress can be ` +
      `some percent out. Check it on cells half the size, or with a member ${STRESS_CELLS} cells through`,
    values: { surface: r(most), centre: r(centre[peak]), cells: through, need: STRESS_CELLS, load },
    at: lo.map((x) => r(x + g.h / 2)),
    box: { lo: lo.map(r), hi: hi.map(r) },
  };
}

// analyse's material, thickness, densities and penalty, each refused by name: a slip in one would give cells no
// stiffness, or NaN, deep in the solve
function checkAnalysis(g, material, thickness, density, penal) {
  if (!(material?.E > 0))
    refuse('fea.material', `the material needs a modulus E above 0, in MPa (got ${said(material?.E)})`, {
      field: 'material.E',
      got: material?.E,
    });
  if (!(material.nu > -1 && material.nu < 0.5))
    refuse(
      'fea.material',
      `the material needs a Poisson's ratio nu between -1 and 0.5 (got ${said(material.nu)}): about 0.35 for ` +
        'printed plastics',
      { field: 'material.nu', got: material.nu },
    );
  if (g.dim === 2 && !(thickness > 0))
    refuse('fea.input', `a flat part needs a thickness above 0 mm (got ${said(thickness)})`, {
      field: 'thickness',
      got: thickness,
    });
  listOf('', 'density', density, g.cells, 'cells');
  for (let e = 0; e < density.length; e++)
    if (!(density[e] >= 0 && density[e] <= 1))
      refuse('fea.density', `cell ${e}'s density is ${said(density[e])}: each is a share from 0 (empty) to 1 (solid)`, {
        field: `density[${e}]`,
        got: density[e],
      });
  // (below 1, a cell part full would be stiffer than its share: at -3 a half-full cell is 8 times a solid one)
  if (typeof penal !== 'number' || !(penal >= 1) || !Number.isFinite(penal))
    refuse(
      'fea.input',
      "penal is the power a cell's density is raised to for its stiffness: a number, 1 or more (got " +
        `${said(penal)}); 1 for a part, 3 in topology optimisation`,
      { field: 'penal', got: penal },
    );
}

/**
 * Analyse a part: each cell's density (0 empty to 1 solid; Young's modulus scales with density^penal, never below
 * E × 1e-9 so empty cells don't leave the matrix singular), supports and loads. In 2D the part is a plate of the given
 * thickness, 1 mm unless you give it; in 3D thickness is not used.
 * @param {{ grid: Grid, density: Float64Array, material: Material, thickness?: number, fixed: Uint8Array, loads:
 *   Float64Array[], penal?: number, method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend }} o
 * @returns {{ u: Float64Array[], thin: { share: number, cells: number }, adrift: number[], compliance: number[],
 *   stress: Float64Array[], surface: Float64Array[], findings: import('./finding-type.mjs').Finding[], deflection:
 *   { most: number, at: number[] }[], warning?: string }} warning: the solver's (solve()), handed on: a long, thin
 *   grid with so many cells that its solve is slow. compliance: f · u per load (N·mm): the work the load does; lower is
 *   stiffer. stress: each cell's von Mises stress (MPa) at its centre, which reads bending stress low by about one
 *   cell's share of the member's depth (27% at 4 cells through, 10% at 10). surface: each solid cell's von Mises stress
 *   at its surface, the largest of its corners' (surfaceStress): within 2% of beam theory at 4 cells through; use it
 *   for strength. findings: a warning (fea.coarse-stress) for each load whose peak surface stress is in a member under
 *   8 cells through. deflection: the largest movement of any node in solid material, and where. thin: how much of the
 *   part is in members under 4 cells thick (thinShare), where a cell's stiffness is a rough figure. adrift: per load,
 *   the share of the solid nodes on pieces not joined to anything held, or that moved without limit (a loose piece
 *   lying beside the part; 0 when it is all one). Throws, with code fea.unheld, when over half the part moved without
 *   limit or when a load acts on a loose piece; penal must be 1 or more.
 */
export function analyse(o) {
  if (!o || typeof o !== 'object')
    refuse('fea.input', `analyse: give what to analyse, { grid, density, material, fixed, loads } (got ${said(o)})`, {
      field: 'o',
      got: o,
    });
  const g = gridOf('analyse', o.grid),
    { density, fixed, loads, thickness = 1, penal = 1, method = g.dim === 3 ? 'mg' : 'direct', backend } = o;
  // (a rule set's { modulus, poisson }, or the rule set itself, read as { E, nu })
  const material = asMaterial(o.material);
  checkAnalysis(g, material, thickness, density, penal);
  const { E, nu } = material,
    Emin = E * 1e-9,
    ke = cellStiffness(nu, g.dim);
  const modulus = Float64Array.from(density, (x) => Emin + Math.pow(x, penal) * (E - Emin));
  const scale = modulus.map((mod) => mod * (g.dim === 3 ? g.h : thickness));
  const { u, warning } = solve(g, { scale, ke, fixed, loads, method, backend });
  const solidNode = new Uint8Array(g.nodes),
    corners = CORNERS[g.dim].length;
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) for (let k = 0; k < corners; k++) solidNode[g.edof[e * g.cellDofs + g.dim * k] / g.dim] = 1;
  // A part that can still slide or turn is solved all the same, by a hair's stiffness of rounding: it then "moves"
  // many times its own size. No real part does, so that is said, not handed back as a deflection. (Most of the
  // part, that is: a loose piece beside a held part, such as a disc lying in a mechanism, is the caller's business, and
  // its share is handed back as `adrift`. A loose piece that carries a load is not: its movement is nonsense, so that
  // is said too, naming the load.)
  const span = Math.max(g.nx, g.ny, g.nz || 1) * g.h,
    position = positions(g),
    loose = (x, n) => {
      for (let d = 0; d < g.dim; d++) if (!(Math.abs(x[g.dim * n + d]) < 1e4 * span)) return true;
      return false;
    };
  // Which nodes are on a piece joined to a held node, through cells stiffer than a millionth of solid. How far a loose
  // piece moves goes with its load and the material: a light load on a stiff one (10 N on steel) moved it hundreds of
  // metres, under the size `loose` reads as without limit, so a load is judged by what its piece is joined to as well.
  const piece = Int32Array.from({ length: g.nodes }, (_, n) => n),
    root = (n) => {
      while (piece[n] !== n) n = piece[n] = piece[piece[n]];
      return n;
    };
  for (let e = 0; e < g.cells; e++)
    if (modulus[e] >= 1e-6 * E) {
      const a = root(g.edof[e * g.cellDofs] / g.dim);
      for (let k = 1; k < corners; k++) {
        const b = root(g.edof[e * g.cellDofs + g.dim * k] / g.dim);
        if (b !== a) piece[b] = a;
      }
    }
  const heldPiece = new Uint8Array(g.nodes);
  for (let i = 0; i < g.dofs; i++) if (fixed[i]) heldPiece[root(Math.floor(i / g.dim))] = 1;
  const unjoined = (n) => !heldPiece[root(n)];
  const adrift = u.map((x, c) => {
    let solid = 0,
      drifting = 0,
      apart = 0;
    for (let n = 0; n < g.nodes; n++)
      if (solidNode[n]) {
        solid++;
        if (loose(x, n)) drifting++;
        else if (unjoined(n)) apart++;
      }
    if (drifting > solid / 2)
      refuse(
        'fea.unheld',
        'the part is not held still (it can slide or turn under this load): fix more of it, in each direction it ' +
          'could move',
        { field: 'fixed', got: undefined, load: c },
      );
    // (a node of the solid part only: a load spread over the nodes near a point can take in some in the empty cells
    // beside the part, which then move without limit and carry nothing, as a gear tooth's load on its flank does)
    const f = loads[c];
    for (let n = 0; n < g.nodes; n++) {
      if (!solidNode[n]) continue;
      let loaded = false;
      for (let d = 0; d < g.dim; d++) if (f[g.dim * n + d] && !fixed[g.dim * n + d]) loaded = true;
      if (loaded && (loose(x, n) || unjoined(n))) {
        const at = position[n].map((v) => Math.round(v * 1000) / 1000);
        refuse(
          'fea.unheld',
          `load ${c + 1} acts at (${at.join(', ')}) mm on a piece that is not joined to anything held, so nothing ` +
            'stops it moving: join that piece to the part, or hold it too',
          { field: `loads[${c}]`, got: undefined, load: c, at },
        );
      }
    }
    return solid ? (drifting + apart) / solid : 0;
  });
  const centre = u.map((x) => stress(g, x, modulus, nu)),
    surface = u.map((x, c) => recover(g, x, modulus, nu, density, centre[c]));
  return {
    u,
    thin: thinShare(g, density),
    adrift,
    compliance: u.map((x, c) => jsBackend.dot(loads[c], x)),
    stress: centre,
    surface: surface.map((s) => s.cells),
    findings: surface.map((s, c) => coarsePeak(g, density, s, centre[c], c, loads.length)).filter(Boolean),
    deflection: u.map((x) => {
      let most = 0,
        at = position[0];
      for (let n = 0; n < g.nodes; n++)
        if (solidNode[n]) {
          let s = 0;
          for (let d = 0; d < g.dim; d++) s += x[g.dim * n + d] ** 2;
          if (Math.sqrt(s) > most) {
            most = Math.sqrt(s);
            at = position[n];
          }
        }
      return { most, at };
    }),
    ...(warning ? { warning } : {}),
  };
}

/**
 * How much of the part lies in members too thin for the grid to carry truthfully: the share of its solid cells (density
 * 0.5 or more) that an opening of `k` cells takes away (eroded k times, then grown back: a member under 2k cells thick
 * vanishes, a corner loses a little). A cell's stiffness across a member two or three cells thick is a rough
 * figure (the READMEs' tables); four cells and up it settles. { share, cells: 2k }.
 * @param {Grid} g @param {ArrayLike<number>} density @param {number} [k] erosions, 2 (members under 4 cells)
 * @returns {{ share: number, cells: number }}
 */
export function thinShare(g, density, k = 2) {
  gridOf('thinShare', g);
  listOf('thinShare', 'density', density, g.cells, 'cells');
  const nx = g.nx,
    ny = g.ny,
    nz = g.dim === 3 ? g.nz : 1,
    N = nx * ny * nz,
    at = (i, j, l) => (l * ny + j) * nx + i;
  let mask = new Uint8Array(N);
  for (let e = 0; e < N; e++) mask[e] = density[e] >= 0.5 ? 1 : 0;
  const solid = mask.reduce((a, b) => a + b, 0);
  if (!solid) return { share: 0, cells: 2 * k };
  const pass = (m, keep) => {
    // keep: every face-neighbour solid (erode) or any (dilate); outside the grid counts as the cell itself
    const out = new Uint8Array(N);
    for (let l = 0; l < nz; l++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const e = at(i, j, l),
            n = [
              i > 0 ? m[at(i - 1, j, l)] : m[e],
              i + 1 < nx ? m[at(i + 1, j, l)] : m[e],
              j > 0 ? m[at(i, j - 1, l)] : m[e],
              j + 1 < ny ? m[at(i, j + 1, l)] : m[e],
              ...(nz > 1 ? [l > 0 ? m[at(i, j, l - 1)] : m[e], l + 1 < nz ? m[at(i, j, l + 1)] : m[e]] : []),
            ];
          out[e] = keep === 'all' ? (m[e] && n.every((x) => x) ? 1 : 0) : m[e] || n.some((x) => x) ? 1 : 0;
        }
    return out;
  };
  let m = mask;
  for (let i = 0; i < k; i++) m = pass(m, 'all');
  for (let i = 0; i < k; i++) m = pass(m, 'any');
  let lost = 0;
  for (let e = 0; e < N; e++) if (mask[e] && !m[e]) lost++;
  return { share: lost / solid, cells: 2 * k };
}

// How far from a support or load a peak stress is taken as beside it, in mm, and never under two cells: the cantilever
// in cad's test/analysis-peaks.test.mjs, held at three points, reads within 3% of beam theory from there on every cell
// size from 0.5 to 2 mm, while the cells touching the hold read 1.5 to 2 times it, and more the smaller they are
const BESIDE = 3;

/**
 * Which cells lie beside a node held by a support (1) or carrying a load (2): the cells touching such a node, and the
 * rings of cells round them out to `within` mm (each ring the cells sharing a face, edge or corner with the last; never
 * fewer than one ring); a cell beside both counts as beside the support. Stress there rises without limit as the cells
 * shrink where a support or load acts on a few points (in theory it is endless at a point), so a peak there means
 * little on its own: cad's analysis and topopt's stress limits give the peak away from these cells beside it.
 * @param {Grid} g @param {ArrayLike<number>} fixed each dof, held (non-zero) or free
 * @param {ArrayLike<number>} force each dof's load (non-zero where the load acts)
 * @param {number} [within] how far from a held or loaded node a cell counts as beside it, mm (BESIDE, 3)
 * @returns {Uint8Array} each cell: 0 beside neither, 1 beside a support, 2 beside a load
 */
export function besideHolds(g, fixed, force, within = BESIDE) {
  gridOf('besideHolds', g);
  listOf('besideHolds', 'fixed', fixed, g.dofs, 'unknowns');
  const m = g.cellDofs,
    nz = g.dim === 3 ? g.nz : 1;
  let mark = new Uint8Array(g.cells);
  for (let e = 0; e < g.cells; e++)
    for (let q = 0; q < m; q++) {
      const d = g.edof[e * m + q];
      if (fixed[d]) {
        mark[e] = 1;
        break;
      }
      if (force[d]) mark[e] = 2;
    }
  // a cell's centre in ring r is about r + 0.5 cells from the node it is beside
  const rings = Math.max(1, Math.ceil(within / g.h - 0.5));
  for (let r = 0; r < rings; r++) {
    const last = mark;
    mark = last.slice();
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < g.ny; j++)
        for (let i = 0; i < g.nx; i++) {
          const e = (k * g.ny + j) * g.nx + i;
          if (last[e] === 1) continue;
          for (let dk = nz > 1 ? -1 : 0; dk <= (nz > 1 ? 1 : 0) && mark[e] !== 1; dk++)
            for (let dj = -1; dj <= 1 && mark[e] !== 1; dj++)
              for (let di = -1; di <= 1; di++) {
                const ii = i + di,
                  jj = j + dj,
                  kk = k + dk;
                if (ii < 0 || jj < 0 || kk < 0 || ii >= g.nx || jj >= g.ny || kk >= nz) continue;
                const o = last[(kk * g.ny + jj) * g.nx + ii];
                if (o === 1) {
                  mark[e] = 1;
                  break;
                }
                if (o === 2) mark[e] = 2;
              }
        }
  }
  return mark;
}

/**
 * Each node's position in mm, [x, y] (or [x, y, z]), by node number.
 * @param {Grid} g
 * @returns {number[][]}
 */
export function positions(g) {
  gridOf('positions', g);
  const out = new Array(g.nodes),
    nk = g.dim === 3 ? g.nz : 0;
  for (let k = 0; k <= nk; k++)
    for (let j = 0; j <= g.ny; j++)
      for (let i = 0; i <= g.nx; i++) {
        if (g.dim === 3) out[g.node(i, j, k)] = [i * g.h, j * g.h, k * g.h];
        else out[g.node(i, j)] = [i * g.h, j * g.h];
      }
  return out;
}
