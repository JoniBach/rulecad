// Issue #490: inside took the point first (inside(point, faces)) where every other package's inside takes the shape
// first (pcb's, smooth's, topopt's). It now takes inside(faces, point), and still reads the old order for one release:
// a point is a list of numbers, and a solid's faces never are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inside } from '@rulecad/fit';
import { box } from '../../../test/box.mjs';

test('inside takes the shape first, as every package does', () => {
  const b = box([-5, -5, 0], [5, 5, 10]);
  assert.equal(inside(b, [0, 0, 5]), true);
  assert.equal(inside(b, [20, 0, 5]), false);
  assert.equal(inside(b, [4.99, 4.99, 0.01]), true, 'near a corner');
});

test('the old order, the point first, gives the same answer for one release', () => {
  const b = box([-5, -5, 0], [5, 5, 10]);
  for (const p of [
    [0, 0, 5],
    [20, 0, 5],
    [0, 0, -1],
  ])
    assert.equal(inside(p, b), inside(b, p), `at ${p}`);
});

test('a point that is not three numbers is refused in either order', () => {
  const b = box([0, 0, 0], [1, 1, 1]);
  assert.throws(() => inside(b, [0, 0]), /the point is \[x, y, z\] in numbers \(got \[0,0\]\)/);
  assert.throws(() => inside([0, 0], b), /the point is \[x, y, z\] in numbers \(got \[0,0\]\)/);
});
