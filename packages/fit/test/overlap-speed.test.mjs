// fit's overlap test, for nested parts and long flat panels: fast, and with the same answers it always gave. A pin in a
// hollow housing used to test every corner of the pin against the housing, cutting the housing into triangles again for
// each corner (52 s for about 6,700 + 13,400 triangles); a 2 m panel was filed in fixed 2 mm cubes, about a million of
// them (4 s). And a corner lying on the other solid's surface was counted as inside it, so a lid exactly the size of
// its cavity was called an overlap with no volume shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closestAt, overlapAt } from '@rulecad/fit';
import { box } from '../../../test/box.mjs';

// A closed block of n x n squares top and bottom and n squares along each wall (about 4n² triangles), counter-clockwise
// seen from outside, its low corner at `at`
function block(n, [sx, sy, sz], at = [0, 0, 0]) {
  const out = [],
    p = (x, y, z) => [at[0] + (x * sx) / n, at[1] + (y * sy) / n, at[2] + z * sz];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      out.push([p(i, j, 1), p(i + 1, j, 1), p(i + 1, j + 1, 1)], [p(i, j, 1), p(i + 1, j + 1, 1), p(i, j + 1, 1)]);
      out.push([p(i, j, 0), p(i + 1, j + 1, 0), p(i + 1, j, 0)], [p(i, j, 0), p(i, j + 1, 0), p(i + 1, j + 1, 0)]);
    }
  for (let k = 0; k < n; k++) {
    out.push([p(k, 0, 0), p(k + 1, 0, 0), p(k + 1, 0, 1)], [p(k, 0, 0), p(k + 1, 0, 1), p(k, 0, 1)]);
    out.push([p(k + 1, n, 0), p(k, n, 0), p(k, n, 1)], [p(k + 1, n, 0), p(k, n, 1), p(k + 1, n, 1)]);
    out.push([p(0, k + 1, 0), p(0, k, 0), p(0, k, 1)], [p(0, k + 1, 0), p(0, k, 1), p(0, k + 1, 1)]);
    out.push([p(n, k, 0), p(n, k + 1, 0), p(n, k + 1, 1)], [p(n, k, 0), p(n, k + 1, 1), p(n, k, 1)]);
  }
  return out;
}
const inward = (s) => s.map((t) => [t[0], t[2], t[1]]); // a cavity's walls face into it
// A 100 x 100 x 30 mm housing with an 80 x 80 x 20 mm hollow, 10 mm walls, 5 mm floor and roof
const housing = (n) => [...block(n, [100, 100, 30]), ...inward(block(n, [80, 80, 20], [10, 10, 5]))];
const timed = (f) => {
  const t = performance.now(),
    r = f();
  return { r, ms: performance.now() - t };
};

test('a pin in a hollow housing, about 6,700 + 13,400 triangles, is checked in under 2 s and does not overlap', () => {
  const H = housing(40),
    pin = block(40, [60, 60, 10], [20, 20, 10]);
  assert.ok(pin.length > 6000 && H.length > 13000, `${pin.length} + ${H.length} triangles`);
  const { r, ms } = timed(() => closestAt(pin, H));
  assert.equal(r.gap, Infinity, 'the pin is 5 mm from every wall, beyond the 2 mm reach');
  assert.equal(r.overlap, undefined);
  assert.ok(ms < 2000, `took ${ms.toFixed(0)} ms`);
  const back = timed(() => overlapAt(H, pin));
  assert.equal(back.r, null, 'the housing does not run into the pin either');
  assert.ok(back.ms < 2000, `took ${back.ms.toFixed(0)} ms the other way round`);
});

test('a small box through a 2 m panel of twelve triangles is found in under 2 s, and one 0.5 mm above it is clear', () => {
  const panel = box([0, 0, 0], [2000, 2000, 3]);
  const through = timed(() => closestAt(panel, box([1000, 1000, -1], [1010, 1010, 10])));
  assert.equal(through.r.overlap, true);
  assert.equal(through.r.gap, 0);
  assert.ok(through.ms < 2000, `took ${through.ms.toFixed(0)} ms`);
  const above = timed(() => closestAt(panel, box([1000, 1000, 3.5], [1010, 1010, 10])));
  assert.ok(Math.abs(above.r.gap - 0.5) < 1e-9, `gap ${above.r.gap}`);
  assert.equal(above.r.overlap, undefined);
  assert.ok(above.ms < 2000, `took ${above.ms.toFixed(0)} ms`);
  assert.ok(overlapAt(box([1000, 1000, -1], [1010, 1010, 10]), panel), 'the other way round');
});

test('a corner lying on the other solid surface is a touch: a lid exactly the size of its cavity does not overlap', () => {
  const H = housing(1),
    lid = box([10, 10, 5], [90, 90, 25]);
  assert.equal(overlapAt(lid, H), null, 'the lid fills the hollow exactly: no volume shared');
  assert.equal(overlapAt(H, lid), null, 'the other way round');
  const r = closestAt(lid, H);
  assert.equal(r.gap, 0);
  assert.equal(r.overlap, undefined);
  // the same, made of many triangles, and turned: rounding leaves the corners a hair off the walls
  const turn = (s) => {
    const c = Math.cos(0.7),
      s0 = Math.sin(0.7);
    return s.map((t) => t.map(([x, y, z]) => [x * c - y * s0, x * s0 + y * c, z]));
  };
  assert.equal(overlapAt(turn(block(8, [80, 80, 20], [10, 10, 5])), turn(housing(8))), null, 'turned, in fine pieces');
  assert.equal(overlapAt(turn(housing(8)), turn(block(8, [80, 80, 20], [10, 10, 5]))), null, 'turned, other way');
});

test('a pin resting on the housing floor, and one in the corner of the hollow, touch it but do not overlap', () => {
  const H = housing(8);
  for (const [why, pin] of [
    ['on the floor', block(6, [60, 60, 10], [20, 20, 5])],
    ['in a corner of the hollow, against two walls and the floor', block(4, [20, 20, 10], [10, 10, 5])],
    ['against the roof', block(4, [20, 20, 10], [40, 40, 15])],
  ]) {
    assert.equal(overlapAt(pin, H), null, why);
    assert.equal(overlapAt(H, pin), null, `${why}, the other way round`);
    const r = closestAt(pin, H);
    assert.equal(r.gap, 0, why);
    assert.equal(r.overlap, undefined, why);
  }
});

test('answers kept: touching, wholly inside (corners on the surface too), a crossing edge, sunk a little, and apart', () => {
  const H = housing(8);
  // a pin wholly inside the housing wall: no surfaces cross, one solid holds the other
  const buried = block(3, [4, 4, 4], [2, 2, 10]);
  assert.ok(overlapAt(buried, H), 'a small block buried in the wall');
  assert.ok(overlapAt(H, buried), 'buried, the other way round');
  assert.equal(closestAt(buried, H).overlap, true);
  // a block wholly inside a plain box, both ways round
  const cube = box([0, 0, 0], [10, 10, 10]);
  assert.ok(overlapAt(box([2, 2, 2], [8, 8, 8]), cube), 'a cube inside a cube');
  assert.ok(overlapAt(cube, box([2, 2, 2], [8, 8, 8])), 'a cube holding a cube');
  // solids wholly inside another with every corner on its surface still overlap: a corner on a surface says nothing,
  // and the points just inside their faces are inside the other (an octahedron with its corners at a cube's face
  // middles, a square prism turned 45 degrees with its edges on the cube's walls)
  const big = box([-10, -10, -10], [10, 10, 10]);
  const octahedron = [];
  for (const sx of [1, -1])
    for (const sy of [1, -1])
      for (const sz of [1, -1]) {
        const a = [10 * sx, 0, 0],
          b = [0, 10 * sy, 0],
          c = [0, 0, 10 * sz];
        octahedron.push(sx * sy * sz > 0 ? [a, b, c] : [a, c, b]);
      }
  const r = 10 / Math.SQRT2,
    prism = box([-r, -r, -5], [r, r, 5]).map((t) =>
      t.map(([x, y, z]) => [(x - y) / Math.SQRT2, (x + y) / Math.SQRT2, z]),
    );
  for (const [why, inner] of [
    ['an octahedron in a cube', octahedron],
    ['a turned prism in a cube', prism],
  ]) {
    assert.ok(overlapAt(inner, big), why);
    assert.ok(overlapAt(big, inner), `${why}, the other way round`);
    assert.equal(closestAt(inner, big).overlap, true, why);
  }
  // a pin through the housing wall: its edges cross the wall's faces
  const through = block(4, [30, 10, 10], [80, 40, 10]);
  assert.ok(overlapAt(through, H), 'a pin through the wall');
  assert.equal(closestAt(through, H).overlap, true);
  // a pin sunk 0.5 mm into the floor of the hollow
  assert.ok(overlapAt(block(4, [20, 20, 10], [40, 40, 4.5]), H), 'sunk 0.5 mm into the floor');
  // touching outside: one box on the housing's roof
  const on = box([20, 20, 30], [40, 40, 40]);
  assert.equal(overlapAt(on, H), null, 'a box on the roof');
  assert.equal(closestAt(on, H).gap, 0);
  // apart: a pin 1 mm above the hollow floor, and a box beside the housing
  assert.equal(overlapAt(block(4, [20, 20, 10], [40, 40, 6]), H), null, '1 mm above the floor');
  assert.ok(Math.abs(closestAt(block(4, [20, 20, 10], [40, 40, 6]), H).gap - 1) < 1e-9, 'a 1 mm gap');
  assert.equal(overlapAt(box([101, 0, 0], [110, 10, 10]), H), null, 'beside the housing');
  assert.ok(Math.abs(closestAt(box([101, 0, 0], [110, 10, 10]), H).gap - 1) < 1e-9, 'a 1 mm gap beside it');
});
