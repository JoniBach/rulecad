// Shared by the thin-ledge cases (#856): a stepped block whose upper part hangs out past the lower one in a thin
// ledge, the underside of the ledge cut into one big triangle or many smaller ones.
//
// The lower block is 10 mm along x, 5 mm deep (y -5 to 0) and 4 mm tall. The upper block, z 4 to 8, stands on it and
// reaches past its y = 0 face in a low triangle: from A (0, 0) to the apex C to B (10, 0). That triangle, at z 4 and
// facing down, is the ledge: held along y = 0 by the wall below, free along its two slanting edges, and as wide as
// the circle that fits in it (just under the apex's height when the triangle is long and low: 0.4987 mm for the
// default apex, 4.3 along and 0.5 out). It is the stepped planets' ledge in miniature: a band about half a millimetre
// wide whose widest point lies inside a long, thin triangle, which a few points spread over each triangle miss.

/** @typedef {[number, number, number]} P */

/** The default ledge's corners, seen from above: A, B (its held edge) and the apex C. */
export const LEDGE = { A: [0, 0], B: [10, 0], C: [4.3, 0.5] };

/**
 * The width of the widest circle that fits in a triangle: twice its area over half its perimeter.
 * @param {number[][]} t three corners, [x, y]
 */
export function circleIn([a, b, c]) {
  const side = (/** @type {number[]} */ p, /** @type {number[]} */ q) => Math.hypot(q[0] - p[0], q[1] - p[1]),
    area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
  return (4 * area) / (side(a, b) + side(b, c) + side(c, a));
}

/**
 * The ledge cut into triangles, seen from above ([x, y] corners), five ways: `whole` (one triangle), `quarters`
 * (each triangle split in four at the middles of its sides, `times` over), `fan` (from a low point M, past the apex,
 * to `pieces` points along each slanting edge: the held edge stays one edge, as `ledgeBlock` needs), `strip` (thin
 * triangles between the slanting edges and a low arch under them, and a fan from A under the arch) and `skewed` (the
 * triangle split from each corner to a point on the side across from it, twice over).
 * @param {'whole' | 'quarters' | 'fan' | 'strip' | 'skewed'} how
 * @param {{ apex?: number[], pieces?: number, times?: number }} [o]
 * @returns {number[][][]}
 */
export function ledgeCut(how, { apex = LEDGE.C, pieces = 8, times = 2 } = {}) {
  const { A, B } = LEDGE,
    C = apex,
    n = pieces;
  const along = (/** @type {number[]} */ p, /** @type {number[]} */ q) =>
    Array.from({ length: n + 1 }, (_, i) => [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);
  const high = [...along(A, C), ...along(C, B).slice(1)];
  const at = (/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {number} */ t) => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
  ];
  /** @type {number[][][]} */
  let cut = [[A, B, C]];
  if (how === 'quarters')
    for (let k = 0; k < times; k++)
      cut = cut.flatMap(([a, b, c]) => {
        const ab = at(a, b, 0.5),
          bc = at(b, c, 0.5),
          ca = at(c, a, 0.5);
        return [
          [a, ab, ca],
          [ab, b, bc],
          [ca, bc, c],
          [ab, bc, ca],
        ];
      });
  else if (how === 'fan') {
    // (M lies a fifth of the way out, past the apex towards B: no point of the cut sits on the widest circle's middle)
    const M = [C[0] + 1.2, C[1] / 5];
    cut = [[A, B, M]];
    for (let i = 0; i + 1 < high.length; i++) cut.push([M, high[i + 1], high[i]]);
  } else if (how === 'strip') {
    const low = high.map(([x]) => [x, (0.1 * 4 * x * (10 - x)) / 100]);
    cut = [];
    for (let i = 1; i + 1 < low.length; i++) cut.push([A, low[i], low[i + 1]]);
    for (let i = 0; i + 1 < low.length; i++) {
      if (i > 0) cut.push([low[i], low[i + 1], high[i]]);
      if (i + 2 < low.length) cut.push([low[i + 1], high[i + 1], high[i]]);
    }
  } else if (how === 'skewed')
    for (let k = 0; k < times; k++)
      cut = cut.flatMap(([a, b, c]) => {
        const d = at(b, c, 0.37);
        return [
          [a, b, d],
          [a, d, c],
        ];
      });
  return cut;
}

/**
 * The stepped block as triangles, its ledge cut `whole` or as a `fan` of `pieces` along each slanting edge (the cuts
 * that leave the held edge one edge, as the top of the wall under it is: #856 found that a ledge over a wall whose top
 * is cut in many pieces reads as a bridge, a fault of its own). The faces over the slanting edges share the cut's
 * points there, so the mesh stays closed.
 * @param {{ apex?: number[], fine?: boolean, pieces?: number }} [o]
 * @returns {P[][]}
 */
export function ledgeBlock({ apex = LEDGE.C, fine = false, pieces = 8 } = {}) {
  /** @type {P[][]} */
  const tris = [];
  // a face, turned so that it faces `out`
  const add = (/** @type {P[]} */ t, /** @type {number[]} */ out) => {
    const u = [0, 1, 2].map((k) => t[1][k] - t[0][k]),
      v = [0, 1, 2].map((k) => t[2][k] - t[0][k]),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    tris.push(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [t[0], t[2], t[1]] : t);
  };
  // a flat polygon as a fan from its first point (convex, or seen whole from that point)
  const fan = (/** @type {P[]} */ p, /** @type {number[]} */ out) => {
    for (let i = 1; i + 1 < p.length; i++) add([p[0], p[i], p[i + 1]], out);
  };
  const { A, B } = LEDGE,
    C = apex,
    n = fine ? pieces : 1;
  // n + 1 points from p to q, at height z
  const along = (/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {number} */ z) =>
    Array.from(
      { length: n + 1 },
      (_, i) => /** @type {P} */ ([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n, z]),
    );
  // the ledge, at z 4, facing down
  for (const t of ledgeCut(fine ? 'fan' : 'whole', { apex, pieces }))
    add(/** @type {P[]} */ (t.map(([x, y]) => [x, y, 4])), [0, 0, -1]);
  // the bed and the top
  fan(
    [
      [0, -5, 0],
      [10, -5, 0],
      [10, 0, 0],
      [0, 0, 0],
    ],
    [0, 0, -1],
  );
  fan(
    [
      [0, -5, 8],
      [10, -5, 8],
      [10, 0, 8],
      [C[0], C[1], 8],
      [0, 0, 8],
    ],
    [0, 0, 1],
  );
  // the back and the two ends, bed to top (each end with a corner at z 4, where the ledge starts)
  fan(
    [
      [0, -5, 0],
      [10, -5, 0],
      [10, -5, 8],
      [0, -5, 8],
    ],
    [0, -1, 0],
  );
  fan(
    [
      [0, -5, 8],
      [0, -5, 0],
      [0, 0, 0],
      [0, 0, 4],
      [0, 0, 8],
    ],
    [-1, 0, 0],
  );
  fan(
    [
      [10, -5, 8],
      [10, -5, 0],
      [10, 0, 0],
      [10, 0, 4],
      [10, 0, 8],
    ],
    [1, 0, 0],
  );
  // the lower block's front, under the ledge's held edge
  fan(
    [
      [0, 0, 0],
      [10, 0, 0],
      [10, 0, 4],
      [0, 0, 4],
    ],
    [0, 1, 0],
  );
  // the upper block's two slanting faces, over the ledge's free edges (each facing out, square to its edge)
  fan([[0, 0, 8], ...along(A, C, 4), [C[0], C[1], 8]], [-(C[1] - A[1]), C[0] - A[0], 0]);
  fan([[C[0], C[1], 8], ...along(C, B, 4), [10, 0, 8]], [C[1] - B[1], B[0] - C[0], 0]);
  return tris;
}
