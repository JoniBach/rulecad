// The shared geometry and small solves (@rulecad/fea/geom, issue #468): one definition each of what the kit's
// libraries had written again in nearly every package (cross, dot, point in polygon, signed area, small dense solves),
// held here to known answers, a point on an edge and a polygon with holes among them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  add2,
  sub2,
  scale2,
  dot2,
  cross2,
  norm2,
  unit2,
  add3,
  sub3,
  scale3,
  dot3,
  cross3,
  norm3,
  unit3,
  bounds,
  signedArea,
  anticlockwise,
  pointInPolygon,
  pointWhere,
  rowCrossings,
  pointSegmentDistance,
  segmentDistance,
  solve,
  invert,
  cholesky,
  choleskySolve,
  choleskyInverse,
} from '@rulecad/fea/geom';
import { relClose } from '../../../test/assert.mjs';

// each entry within a share of its own, or of 1 where it is smaller (a sum that should give 0)
const near = (a, b, tol = 1e-12) => {
  assert.equal(a.length, b.length, `${Array.from(a)} is not ${b}`);
  Array.from(a).forEach((v, i) => relClose(v, b[i], tol, `entry ${i} of ${Array.from(a)}`, { atLeast: 1 }));
};

test('vectors in the plane and in space', () => {
  assert.deepEqual(add2([1, 2], [3, 5]), [4, 7]);
  assert.deepEqual(sub2([1, 2], [3, 5]), [-2, -3]);
  assert.deepEqual(scale2([1, -2], 3), [3, -6]);
  assert.equal(dot2([1, 2], [3, 5]), 13);
  assert.equal(cross2([1, 0], [0, 1]), 1, 'anticlockwise is positive');
  assert.equal(cross2([0, 1], [1, 0]), -1);
  assert.equal(norm2([3, 4]), 5);
  assert.deepEqual(unit2([3, 4]), [0.6, 0.8]);
  assert.deepEqual(unit2([0, 0]), [0, 0], 'no length: no direction, and no NaN');
  assert.deepEqual(add3([1, 2, 3], [4, 5, 6]), [5, 7, 9]);
  assert.deepEqual(sub3([1, 2, 3], [4, 5, 6]), [-3, -3, -3]);
  assert.deepEqual(scale3([1, 2, 3], 2), [2, 4, 6]);
  assert.equal(dot3([1, 2, 3], [4, 5, 6]), 32);
  assert.deepEqual(cross3([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.deepEqual(cross3([0, 1, 0], [0, 0, 1]), [1, 0, 0]);
  assert.deepEqual(cross3([2, 3, 4], [5, 6, 7]), [-3, 6, -3]);
  assert.equal(norm3([2, 3, 6]), 7);
  near(unit3([2, 3, 6]), [2 / 7, 3 / 7, 6 / 7]);
  assert.deepEqual(unit3([0, 0, 0]), [0, 0, 0]);
});

test('bounds of points in two and three dimensions', () => {
  assert.deepEqual(
    bounds([
      [1, 5],
      [-2, 3],
      [4, -1],
    ]),
    { lo: [-2, -1], hi: [4, 5] },
  );
  assert.deepEqual(
    bounds([
      [1, 5, 2],
      [-2, 3, 9],
    ]),
    { lo: [-2, 3, 2], hi: [1, 5, 9] },
  );
  assert.deepEqual(bounds([]), { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] });
  const p = [1, 2];
  bounds([p, [5, 6]]);
  assert.deepEqual(p, [1, 2], 'the points are left as they are');
});

const square = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

test('a signed area is positive anticlockwise, negative clockwise; anticlockwise turns a loop round', () => {
  const ccw = square(0, 0, 4, 3);
  assert.equal(signedArea(ccw), 12);
  assert.equal(signedArea([...ccw].reverse()), -12);
  // an L: 4 × 4 less a 2 × 2 corner
  const ell = [
    [0, 0],
    [4, 0],
    [4, 2],
    [2, 2],
    [2, 4],
    [0, 4],
  ];
  assert.equal(signedArea(ell), 12);
  assert.equal(signedArea([[0, 0]]), 0);
  assert.equal(anticlockwise(ccw), ccw, 'one that runs anticlockwise is returned as it is');
  const cw = [...ccw].reverse(),
    turned = anticlockwise(cw);
  assert.equal(signedArea(turned), 12);
  assert.deepEqual(cw, [...ccw].reverse(), 'the loop given is not changed');
});

test('a point inside a polygon, even-odd: a concave outline, and holes whichever way they run', () => {
  const ell = [
    [0, 0],
    [4, 0],
    [4, 2],
    [2, 2],
    [2, 4],
    [0, 4],
  ];
  assert.equal(pointInPolygon([1, 1], ell), true);
  assert.equal(pointInPolygon([1, 3], ell), true);
  assert.equal(pointInPolygon([3, 3], ell), false, 'in the notch');
  assert.equal(pointInPolygon([5, 1], ell), false);
  assert.equal(pointInPolygon([-1, 1], ell), false);
  // an outline with a hole: the hole run either way
  const outer = square(0, 0, 10, 10),
    hole = square(3, 3, 7, 7);
  for (const h of [hole, [...hole].reverse()]) {
    const plate = [outer, h];
    assert.equal(pointInPolygon([1, 1], plate), true);
    assert.equal(pointInPolygon([5, 5], plate), false, 'in the hole');
    assert.equal(pointInPolygon([8, 5], plate), true);
    assert.equal(pointInPolygon([11, 5], plate), false);
  }
  // a point level with a corner: the ray through it is counted once
  const diamond = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];
  assert.equal(pointInPolygon([0, 0], diamond), true);
  assert.equal(pointInPolygon([-3, 0], diamond), false);
  assert.equal(pointInPolygon([1.9, 0], diamond), true);
  assert.equal(pointInPolygon([0, 0], []), false, 'nothing has no inside');
  assert.equal(pointInPolygon([0, 0], [[]]), false);
});

test('pointWhere says when a point is on an edge, of the outline or of a hole', () => {
  const plate = [square(0, 0, 10, 10), square(3, 3, 7, 7)];
  for (const p of [
    [0, 5],
    [10, 5],
    [5, 0],
    [5, 10],
    [0, 0],
    [10, 10],
    [3, 5],
    [7, 5],
    [5, 3],
    [3, 3],
  ])
    assert.equal(pointWhere(p, plate), 0, `${p} is on an edge`);
  assert.equal(pointWhere([1, 1], plate), 1);
  assert.equal(pointWhere([5, 5], plate), -1);
  assert.equal(pointWhere([-1, 5], plate), -1);
  // a slanted edge, and a tolerance
  const tri = [
    [0, 0],
    [4, 0],
    [0, 4],
  ];
  assert.equal(pointWhere([2, 2], tri), 0);
  assert.equal(pointWhere([2.001, 2], tri), -1);
  assert.equal(pointWhere([2.001, 2], tri, 0.01), 0);
  assert.equal(pointWhere([1, 1], tri), 1);
});

test('rowCrossings: where a row enters and leaves a polygon, holes and corners on the row too', () => {
  const plate = [square(0, 0, 10, 10), square(3, 3, 7, 7)];
  assert.deepEqual(rowCrossings(plate, 5), [0, 3, 7, 10]);
  assert.deepEqual(rowCrossings(plate, 1), [0, 10]);
  assert.deepEqual(rowCrossings(plate, 12), []);
  // a row through a corner, which two edges share: crossed once from each side, so in and out pair up
  const diamond = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];
  assert.deepEqual(rowCrossings(diamond, 0), [-2, 2]);
  assert.deepEqual(rowCrossings(diamond, 1), [-1, 1]);
  // a row along a flat edge crosses only the edges that rise through it
  assert.deepEqual(rowCrossings(square(0, 0, 4, 4), 0), [0, 4]);
  assert.deepEqual(rowCrossings(square(0, 0, 4, 4), 4), []);
  // even-odd agrees with pointInPolygon along the row
  const ys = [0.5, 3.5, 5, 6.9],
    xs = Array.from({ length: 23 }, (_, i) => -0.75 + i * 0.5);
  for (const y of ys) {
    const c = rowCrossings(plate, y);
    for (const x of xs) {
      const crossed = c.filter((v) => v <= x).length;
      assert.equal(crossed % 2 === 1, pointInPolygon([x, y], plate), `${x}, ${y}`);
    }
  }
});

test('distances from a point to a segment, and between segments', () => {
  assert.equal(pointSegmentDistance([0, 3], [-5, 0], [5, 0]), 3, 'square to the middle');
  assert.equal(pointSegmentDistance([8, 4], [-5, 0], [5, 0]), 5, 'past an end: to the end');
  assert.equal(pointSegmentDistance([3, 4], [0, 0], [0, 0]), 5, 'a segment of no length is its point');
  assert.equal(pointSegmentDistance([2, 0], [0, 0], [4, 0]), 0, 'on it');
  assert.equal(segmentDistance([0, 0], [4, 4], [0, 4], [4, 0]), 0, 'crossed');
  assert.equal(segmentDistance([0, 0], [4, 0], [0, 2], [4, 2]), 2, 'side by side');
  assert.equal(segmentDistance([0, 0], [4, 0], [7, 4], [7, 9]), 5, 'end to end');
  assert.equal(segmentDistance([0, 0], [4, 0], [2, 0], [2, 3]), 0, 'one ends on the other');
});

test('solve: Gaussian elimination against known answers, several right-hand sides, a band, a singular matrix', () => {
  // 2x + y − z = 8, −3x − y + 2z = −11, −2x + y + 2z = −3: x = 2, y = 3, z = −1
  const A = [2, 1, -1, -3, -1, 2, -2, 1, 2];
  near(solve(A, [8, -11, -3], 3), [2, 3, -1]);
  assert.deepEqual(A, [2, 1, -1, -3, -1, 2, -2, 1, 2], 'A is not changed unless asked');
  // a zero on the diagonal needs a pivot
  near(solve([0, 1, 1, 0], [3, 5], 2), [5, 3]);
  // two right-hand sides at once, row by row: [8, 1; −11, 0; −3, 0]
  const X = solve(A, [8, 1, -11, 0, -3, 0], 3, { m: 2 }),
    one = solve(A, [1, 0, 0], 3);
  near([X[0], X[2], X[4]], [2, 3, -1]);
  near([X[1], X[3], X[5]], Array.from(one));
  // a band: a chain's tridiagonal matrix gives the same answer, bit for bit, as with no band given
  const n = 9,
    T = new Float64Array(n * n),
    b = Float64Array.from({ length: n }, (_, i) => Math.sin(i + 1));
  for (let i = 0; i < n; i++) {
    T[i * n + i] = 2 + i / 10;
    if (i) T[i * n + i - 1] = -1 - i / 7;
    if (i < n - 1) T[i * n + i + 1] = -1 + i / 11;
  }
  assert.deepEqual(solve(T, b, n, { band: 1 }), solve(T, b, n));
  // the answer solves the system
  const x = solve(T, b, n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += T[i * n + j] * x[j];
    assert.ok(Math.abs(s - b[i]) < 1e-12);
  }
  // overwrite leaves A holding the factors and gives the same answer
  const T2 = Float64Array.from(T);
  assert.deepEqual(solve(T2, b, n, { overwrite: true }), x);
  assert.notDeepEqual(T2, T);
  assert.equal(solve([1, 2, 2, 4], [1, 2], 2), null, 'a singular matrix has no answer');
  assert.equal(solve([NaN, 0, 0, 1], [1, 2], 2), null, 'nor one that is not a number');
});

test('invert: a known inverse, and none for a singular matrix', () => {
  // [4 7; 2 6]⁻¹ = [0.6 −0.7; −0.2 0.4]
  near(invert([4, 7, 2, 6], 2), [0.6, -0.7, -0.2, 0.4]);
  const A = [2, 1, -1, -3, -1, 2, -2, 1, 2],
    inv = invert(A, 3);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += A[i * 3 + k] * inv[k * 3 + j];
      assert.ok(Math.abs(s - (i === j ? 1 : 0)) < 1e-12);
    }
  near(invert([0, 1, 1, 0], 2), [0, 1, 1, 0], 1e-15);
  assert.equal(invert([1, 2, 2, 4], 2), null);
  assert.equal(invert([1, 2, 2, 4 + 1e-14], 2), null, 'nearly singular');
});

test('cholesky: an SPD solve and inverse, and a semi-definite matrix solved as 0 along what it lacks', () => {
  // [4 2; 2 3]: L = [2 0; 1 √2]
  const S = Float64Array.from([4, 2, 2, 3]),
    L = cholesky(S, 2);
  assert.equal(L, S, 'in place');
  near([L[0], L[2], L[3]], [2, 1, Math.SQRT2]);
  near(choleskySolve(L, [2, 1], 2), [0.5, 0]);
  near(choleskySolve(L, [10, 8], 2), [1.75, 1.5]);
  near(choleskyInverse([4, 2, 2, 3], 2), [3 / 8, -1 / 4, -1 / 4, 1 / 2]);
  // [1 1; 1 1] is singular: its second row depends on its first, so that direction is solved as 0
  const x = choleskySolve(cholesky(Float64Array.from([1, 1, 1, 1]), 2), [2, 2], 2);
  near(x, [2, 0], 1e-15);
  // a row nothing reaches
  const y = choleskySolve(cholesky(Float64Array.from([2, 0, 0, 0]), 2), [4, 0], 2);
  near(y, [2, 0]);
});
