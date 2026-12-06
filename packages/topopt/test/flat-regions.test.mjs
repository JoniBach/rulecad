// Loads, supports and outputs of every region shape in a flat (2D) optimisation (issue #649): a polygon load is placed
// at its middle, a shape that cannot meet a flat grid is refused by name, and the rule for growing a region by part of
// a cell is topopt's own export, growRegion, which cad's flat analysis shares.
import test from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise, resultant, growRegion } from '@rulecad/topopt';

const flat = {
  space: { at: [10, 5], size: [20, 10] },
  supports: [{ at: [0.5, 5], size: [1, 10] }],
  material: { E: 1, nu: 0.3 },
  thickness: 1,
  cell: 1,
  volume: 0.5,
};
const square = (x, y, s) => [
  [x - s / 2, y - s / 2],
  [x + s / 2, y - s / 2],
  [x + s / 2, y + s / 2],
  [x - s / 2, y + s / 2],
];

test('a flat problem with a polygon load optimises, the load on the nodes inside the polygon', () => {
  const spec = discretise({ ...flat, loads: [{ points: square(19, 5, 2), force: [0, -1] }], steps: 5 });
  const f = spec.loads[0].force;
  assert.ok(Math.abs(f.reduce((a, b) => a + b, 0) + 1) < 1e-9, 'the load adds up to 1 N down');
  assert.equal(spec.loads[0].size, 1);
  const r = optimise(spec);
  assert.equal(r.density.length, 20 * 10);
  assert.ok(Number.isFinite(r.compliance), 'the optimisation finishes with a compliance');
});

test("a polygon load's resultant acts at the polygon's middle", () => {
  // Two equal and opposite pushes 10 mm apart along x make a twist of 10 N·mm: the polygon's middle is at x = 10
  const twist = resultant([
    { at: [0, 0], force: [0, 1] },
    { points: square(10, 0, 4), force: [0, -1] },
  ]);
  assert.equal(twist.size, 0);
  assert.ok(Math.abs(twist.moment - 10) < 1e-9, `moment ${twist.moment}`);
  // a flat mesh (another design's part, its section halfway up) too: its box's middle
  const plate = {
    triangles: [
      [
        [6, -2, 0],
        [14, -2, 0],
        [14, 2, 3],
      ],
    ],
    flat: true,
  };
  const t = resultant([
    { at: [0, 0], force: [0, 1] },
    { ...plate, force: [0, -1] },
  ]);
  assert.ok(Math.abs(t.moment - 10) < 1e-9, `moment ${t.moment}`);
});

test('in a solid problem, a load drawn flat (a polygon, or a box with x and y) is a prism: its twist is a number', () => {
  // A push up at x = 0 and a polygon (or box) pushing down at x = 10: a twist of 10 N·mm, once NaN, as the prism has no z
  const up = { at: [0, 0, 5], force: [0, 0, 1] };
  for (const down of [
    { points: square(10, 0, 2), force: [0, 0, -1] },
    { at: [10, 0], size: [2, 2], force: [0, 0, -1] },
  ]) {
    const t = resultant([up, down]);
    assert.equal(t.size, 0);
    assert.ok(Math.abs(t.moment - 10) < 1e-9, `moment ${t.moment}`);
  }
  // a prism pushing back along x against a point's push along the same line gives no twist (it adds no lever along z)
  const t = resultant([
    { at: [0, 0, 5], force: [1, 0, 0] },
    { at: [0, 0], size: [2, 2], force: [-1, 0, 0] },
  ]);
  assert.equal(t.moment, 0);
});

test('a support, load or output that cannot meet a flat grid is refused by name', () => {
  const load = [{ at: [19.5, 5], size: [1, 2], force: [0, -1] }];
  // a cylinder lying along x or y meets no point of a flat plate
  for (const axis of ['x', 'y'])
    assert.throws(
      () => discretise({ ...flat, supports: [{ at: [0, 5, 0], r: 1, length: 10, axis }], loads: load }),
      new RegExp(`^Error: a support at 0, 5, 0 is a cylinder along ${axis}, which a flat \\(2D\\) problem cannot meet`),
    );
  assert.throws(
    () => discretise({ ...flat, loads: [{ at: [19.5, 5], r: 1, length: 4, axis: 'y', force: [0, -1], case: 'side' }] }),
    /^Error: the load "side" at 19\.5, 5 is a cylinder along y, which a flat \(2D\) problem cannot meet/,
  );
  // a box with three sizes, and a solid mesh not read as its section
  assert.throws(
    () => discretise({ ...flat, supports: [{ at: [0.5, 5, 0], size: [1, 10, 4] }], loads: load }),
    /^Error: a support at 0\.5, 5, 0 is a box with 3 sizes, which a flat \(2D\) problem cannot meet: give it x and y/,
  );
  const solid = {
    triangles: [
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 1],
      ],
    ],
  };
  assert.throws(
    () => discretise({ ...flat, supports: [solid], loads: load }),
    /^Error: a support is a solid \(3D\) mesh, which a flat \(2D\) problem cannot meet/,
  );
  assert.throws(
    () =>
      discretise({
        ...flat,
        loads: load,
        output: { at: [10, 9.5, 0], r: 1, length: 2, axis: 'x', direction: [0, 1] },
      }),
    /^Error: the output at 10, 9\.5, 0 is a cylinder along x/,
  );
  // a cylinder along z is a circle on the plate, and still works
  const ok = discretise({ ...flat, supports: [{ at: [1, 5], r: 1, length: 4 }], loads: load });
  assert.ok(ok.fixed.some((v) => v));
});

test('a point with only x and y in a solid (3D) problem is refused by name', () => {
  assert.throws(
    () =>
      discretise({
        space: { at: [0, 0, 0], size: [4, 4, 4] },
        supports: [{ at: [0, 0], r: 1 }],
        loads: [{ at: [0, 0, 0], force: [0, 0, 1] }],
        material: { E: 1, nu: 0.3 },
        cell: 1,
        volume: 0.5,
      }),
    /^Error: a support at 0, 0 is a point with 2 coordinates, which a solid \(3D\) problem cannot meet: give it x, y and z/,
  );
});

test('growRegion grows a box, a ball and a cylinder all round, and leaves a polygon or mesh as drawn', () => {
  assert.deepEqual(growRegion({ at: [0, 0], size: [2, 4] }, 0.5), { at: [0, 0], size: [3, 5] });
  assert.deepEqual(growRegion({ at: [0, 0] }, 0.5), { at: [0, 0], r: 0.5 });
  assert.deepEqual(growRegion({ at: [0, 0, 0], r: 1, length: 4, axis: 'x' }, 0.5), {
    at: [0, 0, 0],
    r: 1.5,
    length: 5,
    axis: 'x',
  });
  const polygon = { points: square(0, 0, 2) };
  assert.equal(growRegion(polygon, 0.5), polygon);
});
