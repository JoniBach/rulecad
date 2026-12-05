// A layer drawn the same as the one below is not measured again (#514). A plain cube is the same all the way up, so
// it is measured once, whatever its height: a 200 mm cube at 0.2 mm layers, whose pixel rows fell on the same grid
// as its layers, was measured at about every third layer and took six times as long as a 199 mm one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { islands } from '../printcheck.mjs';

const cube = (s) => {
  const v = (x, y, z) => [x * s, y * s, z * s],
    quad = (a, b, c, d) => [
      [a, b, c],
      [a, c, d],
    ];
  return [
    ...quad(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)),
    ...quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)),
    ...quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)),
    ...quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)),
    ...quad(v(1, 1, 0), v(0, 1, 0), v(0, 1, 1), v(1, 1, 1)),
    ...quad(v(0, 1, 0), v(0, 0, 0), v(0, 0, 1), v(0, 1, 1)),
  ];
};
const timed = (s) => {
  const t = performance.now(),
    r = islands(cube(s), { layer: 0.2, overhang: 45 });
  return { ...r, ms: performance.now() - t };
};

test('a 200 mm cube measures about as many layers as a 199 mm one, in about the same time', () => {
  const a = timed(199),
    b = timed(200);
  assert.equal(a.layers, 995);
  assert.equal(b.layers, 1000);
  assert.ok(a.measured <= 3, `the 199 mm cube measured ${a.measured} layers, not one or two`);
  assert.ok(b.measured <= a.measured + 2, `the 200 mm cube measured ${b.measured} layers against ${a.measured}`);
  assert.deepEqual([b.islands.length, b.overhang], [0, 0]);
  // loose: the same work, so well under three times as long (it was six to nine times as long)
  assert.ok(b.ms < 3 * a.ms + 1000, `200 mm took ${Math.round(b.ms)} ms against ${Math.round(a.ms)} ms`);
});

test('a cube whose rows fall on its layers draws every layer alike, with no row left out', () => {
  // 20 mm at a 0.2 mm pixel (line 0.8 mm): rows and layers on one grid, as on the 200 mm cube, but quick
  const r = islands(cube(20), { layer: 0.2, overhang: 45, line: 0.8 });
  assert.equal(r.layers, 100);
  assert.equal(r.measured, 1);
});
