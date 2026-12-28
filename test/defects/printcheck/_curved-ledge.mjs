// Shared by the cut-wall cases (#1011): a block whose upper half hangs out past the lower one, the edge of the wall
// under it drawn in as many pieces as asked.
//
// Seen from above, the wall's top edge runs from x = 0 to `long` along y = wall(x), and the upper half's front along
// y = front(x); between the two, at z 10 and facing down, is the ledge: held along the wall, free along the front.
// The two lines meet at both ends (a ledge that tapers away) or stand apart there (a square end). Behind, both halves
// end at y = -10. The mesh is closed: neighbouring faces share their corners.

/** @typedef {[number, number, number]} P */

/** `n` + 1 even steps from 0 to `long`. @param {number} long @param {number} n */
const steps = (long, n) => Array.from({ length: n + 1 }, (_, i) => (long * i) / n);

/**
 * The stretch between two lines that both run from x = 0 to the same x, as triangles: always on from whichever line's
 * next corner comes first.
 * @param {P[]} p @param {P[]} q
 * @returns {P[][]}
 */
function between(p, q) {
  const out = [];
  for (let i = 0, j = 0; i + 1 < p.length || j + 1 < q.length;) {
    const alongP = j + 1 >= q.length || (i + 1 < p.length && p[i + 1][0] <= q[j + 1][0]);
    out.push(alongP ? [p[i], p[i + 1], q[j]] : [q[j], p[i], q[j + 1]]);
    if (alongP) i++;
    else j++;
  }
  // (no area where the two lines meet)
  return out.filter(
    (t) => t[0] !== t[1] && t.every((a, k) => t.every((b, l) => k === l || a.some((x, m) => x !== b[m]))),
  );
}

/**
 * The block, as triangles.
 * @param {{ long: number, pieces: number, front: (x: number) => number, wall?: (x: number) => number, frontPieces?: number }} o
 *   long: how long the wall is; pieces: how many its top edge is drawn in; front, wall: where each line runs, y at x;
 *   frontPieces: how many pieces the front is drawn in (24)
 * @returns {P[][]}
 */
export function curvedLedge({ long, pieces, front, wall = () => 0, frontPieces = 24 }) {
  /** @type {P[][]} */
  const tris = [];
  // faces turned so that they face `out`
  const add = (/** @type {P[][]} */ list, /** @type {number[]} */ out) => {
    for (const t of list) {
      const [u, v] = [1, 2].map((i) => t[i].map((x, k) => x - t[0][k])),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      tris.push(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [t[0], t[2], t[1]] : t);
    }
  };
  const line = (/** @type {number[]} */ xs, /** @type {(x: number) => number} */ y, /** @type {number} */ z) =>
    xs.map((x) => /** @type {P} */ ([x, y(x), z]));
  const walls = steps(long, pieces),
    fronts = steps(long, frontPieces),
    ends = [0, long],
    back = () => -10;
  add(between(line(ends, back, 0), line(walls, wall, 0)), [0, 0, -1]); // the bed
  add(between(line(ends, back, 14), line(fronts, front, 14)), [0, 0, 1]); // the top
  add(between(line(walls, wall, 0), line(walls, wall, 10)), [0, 1, 0]); // the wall under the ledge
  add(between(line(walls, wall, 10), line(fronts, front, 10)), [0, 0, -1]); // the ledge
  add(between(line(fronts, front, 10), line(fronts, front, 14)), [0, 1, 0]); // the front over it
  add(between(line(ends, back, 0), line(ends, back, 14)), [0, -1, 0]); // the back
  // the two ends: down the back, along the bed, up the wall, out under the ledge and up the front
  for (const x of ends) {
    const w = wall(x),
      f = front(x),
      up = /** @type {P[]} */ ([[x, -10, 0], [x, w, 0], [x, w, 10], ...(f === w ? [] : [[x, f, 10]]), [x, f, 14]]);
    add(
      up.slice(0, -1).map((a, i) => [/** @type {P} */ ([x, -10, 14]), a, up[i + 1]]),
      [x ? 1 : -1, 0, 0],
    );
  }
  return tris;
}
