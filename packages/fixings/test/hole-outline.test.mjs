// The outline a part has round an axis, read from its faces (check.mjs, profile)
import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from '../check.mjs';

// A 20 mm square block, 5 mm thick, with a hole of this outline through it: its walls and its two faces' edges are all
// that a slice across it cuts
const block = (hole) => {
  const wall = (ring) =>
    ring.flatMap(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length];
      return [
        [
          [ax, ay, 0],
          [bx, by, 0],
          [bx, by, 5],
        ],
        [
          [ax, ay, 0],
          [bx, by, 5],
          [ax, ay, 5],
        ],
      ];
    });
  const square = [
    [-10, -10],
    [10, -10],
    [10, 10],
    [-10, 10],
  ];
  return [...wall(square), ...wall([...hole].reverse())];
};
// A round of radius 1.75 with a 45° roof to a point along -x, the point drawn as these corners
const TIP = 1.75 * Math.SQRT2;
const teardrop = (tip) => [
  ...Array.from({ length: 25 }, (_, i) => {
    const a = (-135 + (270 * i) / 24) * (Math.PI / 180);
    return [1.75 * Math.cos(a), 1.75 * Math.sin(a)];
  }),
  ...tip,
];

test("a teardrop hole whose roof's point is three corners under 0.001 mm apart is a hole, as one drawn to a single point is", () => {
  const h = 0.000476,
    read = (tip) => profile(block(teardrop(tip)), [0, 0, 0], [0, 0, 1], 8).segs;
  const one = read([[-TIP, 0]]);
  assert.equal(one.length, 1);
  assert.equal(one[0].hole, true);
  // (manifold-3d 4 leaves a cut's point so: two of the three corners in one cell of the 0.001 mm grid, one in the next)
  const cut = read([
    [-TIP + h, h],
    [-TIP, 0],
    [-TIP + h, -h],
  ]);
  assert.equal(cut.length, 1);
  assert.equal(cut[0].hole, true);
  assert.equal(cut[0].a.loop.shape, one[0].a.loop.shape);
  for (const k of ['d', 'flats', 'offset'])
    assert.ok(Math.abs(cut[0].a.loop[k] - one[0].a.loop[k]) < 1e-3, `${k}: ${cut[0].a.loop[k]}, ${one[0].a.loop[k]}`);
});
