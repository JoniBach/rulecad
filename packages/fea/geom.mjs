// The small geometry and the small solves the kit's libraries share, written once (issue #468): vectors in the plane
// and in space, a polygon's signed area, whether a point is inside a polygon (holes too) or on its edge, where a row
// crosses one, distances to segments, bounds, and small dense linear solves (Gaussian elimination, a Gauss-Jordan
// inverse, a Cholesky that tolerates a semi-definite matrix). Plain numbers and arrays, no dependencies: it runs in
// browsers and Node alike, and is published as @rulecad/fea/geom.
//
// Points are arrays: [x, y] in the plane, [x, y, z] in space. A polygon is a loop of points (closed: the last joins
// the first) or a list of loops, read even-odd: a loop inside another is a hole, as an outline and its holes are drawn.
// Matrices are row by row in one flat array (a Float64Array or a plain one): A[i * n + j] is row i, column j.

// ---------- vectors in the plane ----------
/** @typedef {number[]} Vec a point or a direction: [x, y] or [x, y, z] */

/** a + b in the plane. @param {Vec} a @param {Vec} b @returns {[number, number]} */
export const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
/** a − b in the plane. @param {Vec} a @param {Vec} b @returns {[number, number]} */
export const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** a times k in the plane. @param {Vec} a @param {number} k @returns {[number, number]} */
export const scale2 = (a, k) => [a[0] * k, a[1] * k];
/** a · b in the plane. @param {Vec} a @param {Vec} b @returns {number} */
export const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
/**
 * a × b in the plane: the z of the cross product, positive when b turns anticlockwise from a.
 * @param {Vec} a @param {Vec} b @returns {number}
 */
export const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
/** How long a is, in the plane. @param {Vec} a @returns {number} */
export const norm2 = (a) => Math.hypot(a[0], a[1]);
/** a at length 1, in the plane ([0, 0] for a of no length). @param {Vec} a @returns {[number, number]} */
export const unit2 = (a) => {
  const l = norm2(a);
  return l ? [a[0] / l, a[1] / l] : [0, 0];
};

// ---------- vectors in space ----------
/** a + b in space. @param {Vec} a @param {Vec} b @returns {[number, number, number]} */
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** a − b in space. @param {Vec} a @param {Vec} b @returns {[number, number, number]} */
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** a times k in space. @param {Vec} a @param {number} k @returns {[number, number, number]} */
export const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** a · b in space. @param {Vec} a @param {Vec} b @returns {number} */
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a × b in space. @param {Vec} a @param {Vec} b @returns {[number, number, number]} */
export const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** How long a is, in space. @param {Vec} a @returns {number} */
export const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
/** a at length 1, in space ([0, 0, 0] for a of no length). @param {Vec} a @returns {[number, number, number]} */
export const unit3 = (a) => {
  const l = norm3(a);
  return l ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};

/**
 * The box round some points, in as many dimensions as the first point has: { lo, hi } (each Infinity and −Infinity
 * when there are no points).
 * @param {Iterable<Vec>} points @returns {{ lo: number[], hi: number[] }}
 */
export function bounds(points) {
  let lo = null,
    hi = null;
  for (const p of points) {
    if (!lo) {
      lo = Array.from(p);
      hi = Array.from(p);
      continue;
    }
    for (let k = 0; k < lo.length; k++) {
      if (p[k] < lo[k]) lo[k] = p[k];
      if (p[k] > hi[k]) hi[k] = p[k];
    }
  }
  return lo ? { lo, hi } : { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] };
}

// ---------- polygons ----------
/** @typedef {Vec[]} Loop a closed outline: its last point joins its first */
/** @typedef {Loop | Loop[]} Polygon one loop, or several read even-odd (a loop inside another is a hole) */

// one loop or several, as a list of loops (a loop's first point is a pair of numbers; a list's is a loop)
const loopsOf = (/** @type {Polygon} */ shape) =>
  /** @type {Loop[]} */ (shape.length && typeof shape[0][0] === 'number' ? [shape] : shape);

/**
 * A loop's area, signed: positive when it runs anticlockwise (the shoelace formula). mm² for a loop in mm.
 * @param {Loop} loop @returns {number}
 */
export function signedArea(loop) {
  let a = 0;
  for (let i = 0, n = loop.length; i < n; i++) {
    const [x0, y0] = loop[i],
      [x1, y1] = loop[(i + 1) % n];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/**
 * The loop running anticlockwise: itself if it does, else a reversed copy.
 * @template {Vec} P @param {P[]} loop @returns {P[]}
 */
export const anticlockwise = (loop) => (signedArea(loop) > 0 ? loop : [...loop].reverse());

/**
 * Whether a point is inside a polygon, even-odd: a ray along +x from it crosses the polygon's edges an odd number of
 * times. A loop inside another is a hole (a point in it is outside), whichever way each runs. A point on an edge may
 * read either way (pointWhere says when it is on one).
 * @param {Vec} p @param {Polygon} shape @returns {boolean}
 */
export function pointInPolygon(p, shape) {
  const x = p[0],
    y = p[1];
  let inside = false;
  for (const loop of loopsOf(shape))
    for (let n = loop.length, i = 0, j = n - 1; i < n; j = i++) {
      const ax = loop[j][0],
        ay = loop[j][1],
        bx = loop[i][0],
        by = loop[i][1];
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    }
  return inside;
}

/**
 * Where a point is to a polygon: 1 inside, 0 on an edge (nearer to one than `tolerance`), −1 outside.
 * @param {Vec} p @param {Polygon} shape @param {number} [tolerance] mm (default 1e-9)
 * @returns {1 | 0 | -1}
 */
export function pointWhere(p, shape, tolerance = 1e-9) {
  for (const loop of loopsOf(shape))
    for (let n = loop.length, i = 0, j = n - 1; i < n; j = i++)
      if (pointSegmentDistance(p, loop[j], loop[i]) < tolerance) return 0;
  return pointInPolygon(p, shape) ? 1 : -1;
}

/**
 * Where the row at height y crosses a polygon's edges, x by x from the least: between the first and the second, the
 * third and the fourth and so on, the row is inside it (even-odd), as a raster is filled row by row. An edge counts
 * from its lower end up to, not at, its upper end, so a corner on the row is crossed once and a flat edge not at all.
 * @param {Polygon} shape @param {number} y @returns {number[]}
 */
export function rowCrossings(shape, y) {
  const xs = [];
  for (const loop of loopsOf(shape))
    for (let n = loop.length, i = 0; i < n; i++) {
      const [ax, ay] = loop[i],
        [bx, by] = loop[(i + 1) % n];
      if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
  return xs.sort((p, q) => p - q);
}

/**
 * The least distance from a point to the segment from a to b, in the plane (to a, when a and b are one point).
 * @param {Vec} p @param {Vec} a @param {Vec} b @returns {number}
 */
export function pointSegmentDistance(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = dx * dx + dy * dy,
    t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/**
 * The least distance between the segments a–b and c–d in the plane: 0 where they cross.
 * @param {Vec} a @param {Vec} b @param {Vec} c @param {Vec} d @returns {number}
 */
export function segmentDistance(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(
    pointSegmentDistance(a, c, d),
    pointSegmentDistance(b, c, d),
    pointSegmentDistance(c, a, b),
    pointSegmentDistance(d, a, b),
  );
}

// ---------- small dense solves ----------
/** @typedef {ArrayLike<number> & { [i: number]: number }} Numbers a matrix or vector, row by row */

/**
 * A X = B for a square A (n × n) and B (n × m, row by row; a vector when m is 1), by Gaussian elimination with
 * partial pivoting (each column's largest entry at or below the diagonal is its pivot). Null when a pivot is under
 * 1e-300 (A is singular) or not a number. `band`: A's entries further than this from the diagonal are all 0 (a chain
 * of beam elements couples each node only to its neighbours), so the work is n·band² rather than n³; pivoting keeps
 * the band below the diagonal and at most doubles it above, so the answer is the same as with no band given.
 * A is copied first unless `overwrite` (then it is left holding the factors); B is never changed.
 * @param {Numbers} A @param {Numbers} B @param {number} n
 * @param {{ m?: number, band?: number, overwrite?: boolean }} [o] m: B's columns (1); band: A's half-bandwidth (n − 1)
 * @returns {Float64Array | null} X, n × m row by row
 */
export function solve(A, B, n, { m = 1, band = n - 1, overwrite = false } = {}) {
  const a = overwrite ? A : Float64Array.from(A),
    x = Float64Array.from(B),
    bw = Math.max(0, Math.min(n - 1, band));
  for (let k = 0; k < n; k++) {
    const below = Math.min(n, k + bw + 1),
      right = Math.min(n, k + 2 * bw + 1);
    let piv = k,
      best = Math.abs(a[k * n + k]);
    for (let i = k + 1; i < below; i++) {
      const v = Math.abs(a[i * n + k]);
      if (v > best) {
        best = v;
        piv = i;
      }
    }
    if (!(best >= 1e-300)) return null;
    if (piv !== k) {
      for (let j = k; j < right; j++) {
        const t = a[k * n + j];
        a[k * n + j] = a[piv * n + j];
        a[piv * n + j] = t;
      }
      for (let c = 0; c < m; c++) {
        const t = x[k * m + c];
        x[k * m + c] = x[piv * m + c];
        x[piv * m + c] = t;
      }
    }
    const d = a[k * n + k];
    for (let i = k + 1; i < below; i++) {
      const f = a[i * n + k] / d;
      if (!f) continue;
      a[i * n + k] = f;
      for (let j = k + 1; j < right; j++) a[i * n + j] -= f * a[k * n + j];
      for (let c = 0; c < m; c++) x[i * m + c] -= f * x[k * m + c];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    const right = Math.min(n, i + 2 * bw + 1);
    for (let c = 0; c < m; c++) {
      let s = x[i * m + c];
      for (let j = i + 1; j < right; j++) s -= a[i * n + j] * x[j * m + c];
      x[i * m + c] = s / a[i * n + i];
    }
  }
  return x;
}

/**
 * The inverse of a small square matrix (n × n, row by row), by Gauss-Jordan elimination with partial pivoting; null
 * when a pivot is under 1e-12 of the largest diagonal entry (the matrix is singular, or nearly).
 * @param {Numbers} A @param {number} n @returns {Float64Array | null}
 */
export function invert(A, n) {
  const a = Float64Array.from(A),
    inv = new Float64Array(n * n);
  let big = 0;
  for (let i = 0; i < n; i++) {
    inv[i * n + i] = 1;
    big = Math.max(big, Math.abs(a[i * n + i]));
  }
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]) > Math.abs(a[p * n + c])) p = r;
    if (!(Math.abs(a[p * n + c]) > 1e-12 * big)) return null;
    if (p !== c)
      for (let j = 0; j < n; j++) {
        let t = a[c * n + j];
        a[c * n + j] = a[p * n + j];
        a[p * n + j] = t;
        t = inv[c * n + j];
        inv[c * n + j] = inv[p * n + j];
        inv[p * n + j] = t;
      }
    const d = a[c * n + c];
    for (let j = 0; j < n; j++) {
      a[c * n + j] /= d;
      inv[c * n + j] /= d;
    }
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = a[r * n + c];
        if (f)
          for (let j = 0; j < n; j++) {
            a[r * n + j] -= f * a[c * n + j];
            inv[r * n + j] -= f * inv[c * n + j];
          }
      }
  }
  return inv;
}

/**
 * The Cholesky factor L of a symmetric matrix (L Lᵀ = S), from S's lower triangle, in place: S is left holding L in
 * its lower triangle. A pivot that is nothing beside its own row's diagonal (a row no column reaches, or one that
 * depends on the rows before it, so all but rounding cancelled) is made huge, so that direction is solved as 0 (as
 * Zhang's LIPSOL does), and a semi-definite matrix is solved as well as it can be. The test is against the row's own
 * diagonal, not the matrix's largest: where the diagonal spans many orders, a small but sound pivot is kept.
 * @param {Numbers} S n × n, row by row @param {number} n @returns {Numbers} S, holding L
 */
export function cholesky(S, n) {
  for (let j = 0; j < n; j++) {
    const rj = j * n;
    let d = S[rj + j];
    const own = d;
    for (let k = 0; k < j; k++) d -= S[rj + k] * S[rj + k];
    if (!(d > 1e-30 + 1e-13 * own)) {
      S[rj + j] = 1e64;
      for (let i = j + 1; i < n; i++) S[i * n + j] = 0;
      continue;
    }
    const p = Math.sqrt(d);
    S[rj + j] = p;
    for (let i = j + 1; i < n; i++) {
      const ri = i * n;
      let s = S[ri + j];
      for (let k = 0; k < j; k++) s -= S[ri + k] * S[rj + k];
      S[ri + j] = s / p;
    }
  }
  return S;
}

/**
 * L Lᵀ x = b, for L as cholesky leaves it (its lower triangle).
 * @param {Numbers} L @param {Numbers} b @param {number} n @returns {Float64Array} x
 */
export function choleskySolve(L, b, n) {
  const y = Float64Array.from(b);
  for (let i = 0; i < n; i++) {
    let s = y[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
    y[i] = s / L[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k];
    y[i] = s / L[i * n + i];
  }
  return y;
}

/**
 * The inverse of a small symmetric positive definite matrix (n × n, row by row), column by column from its Cholesky
 * factor (cholesky's rule for a pivot that is nothing: that direction's row and column come out 0).
 * @param {Numbers} S @param {number} n @returns {Float64Array}
 */
export function choleskyInverse(S, n) {
  const L = cholesky(Float64Array.from(S), n),
    out = new Float64Array(n * n);
  for (let c = 0; c < n; c++) {
    const e = new Float64Array(n);
    e[c] = 1;
    const v = choleskySolve(L, e, n);
    for (let r = 0; r < n; r++) out[r * n + c] = v[r];
  }
  return out;
}
