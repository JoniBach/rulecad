// A point joined to the wall below it only by slivers is held, and is no tip in mid-air (issue #1135). Slivers face
// nowhere, so the look for tips leaves them out; but what they join still touches. One that truly hangs, its point split
// by a sliver in the same way, is still warned of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, meshPieces } from '@rulecad/printcheck';
import { assertClosed } from '../../../test/closed.mjs';

const printer = { bed: [200, 200, 200], overhang: 45, bridge: 5, layer: 0.2, line: 0.42, support_gap: 0.2 };
const island = (polys) => check(polys, printer, { slice: false }).find((f) => f.code === 'print.island');

// A 10 mm cube with a corbel on its front: a wedge that leans out of the wall and comes to a point, b, at z 5. The wall
// round it meets at m, `apart` below b, so b is joined to the wall by two slivers only
function corbel(apart) {
  const [a, b, c, d] = [[-5, 0, 0], [5, 0, 0], [5, 0, 10], [-5, 0, 10]], // prettier-ignore
    [e, f, g, h] = [[-5, 10, 0], [5, 10, 0], [5, 10, 10], [-5, 10, 10]], // prettier-ignore
    tip = [0, 0, 5],
    m = [0, 0, 5 - apart],
    [p, q, r] = [[-1, 0, 7], [1, 0, 7], [0, -1, 7]]; // prettier-ignore
  return [
    // the corbel: its two undersides, and its top
    [tip, r, p],
    [tip, q, r],
    [p, r, q], // prettier-ignore
    // the wall round it, from m, and the two slivers up to the point
    [m, a, b],
    [m, b, q],
    [b, c, q],
    [q, c, d],
    [q, d, p],
    [p, d, a],
    [m, p, a],
    [m, tip, p],
    [m, q, tip], // prettier-ignore
    // the rest of the cube
    [a, f, b],
    [a, e, f],
    [d, c, g],
    [d, g, h],
    [b, f, g],
    [b, g, c],
    [a, d, h],
    [a, h, e],
    [e, h, g],
    [e, g, f], // prettier-ignore
  ];
}

test('a point joined to the wall below it by slivers does not start in mid-air', () => {
  for (const apart of [0.002, 0.005, 0.009]) {
    const polys = corbel(apart);
    assertClosed(polys);
    assert.deepEqual(meshPieces(polys).tips, [], `${apart} mm apart`);
    assert.equal(island(polys).level, 'pass');
  }
});

test('a tip that hangs is warned of still, its point whole or split by slivers', () => {
  // A plate with a spike down from it
  const spike = (apart) => {
    const [a, b, c, d] = [[-5, -5, 8], [5, -5, 8], [5, 5, 8], [-5, 5, 8]], // prettier-ignore
      [e, f, g, h] = [a, b, c, d].map(([x, y]) => [x, y, 10]),
      [p, q, r] = [[-1, -1, 8], [1, -1, 8], [0, 1, 8]], // prettier-ignore
      tip = [0, 0, 5],
      // (a second point up the edge towards r, or none: the faces beside it at the point are slivers)
      m = [0, apart / 3, 5 + apart];
    return [
      [a, d, p],
      [p, d, r],
      [r, d, c],
      [r, c, q],
      [q, c, b],
      [q, b, a],
      [q, a, p], // prettier-ignore
      ...(apart
        ? [[tip, q, p], [tip, p, m], [m, p, r], [tip, m, q], [m, r, q]] // prettier-ignore
        : [[tip, q, p], [tip, p, r], [tip, r, q]]), // prettier-ignore
      [e, f, g],
      [e, g, h],
      [a, b, f],
      [a, f, e],
      [b, c, g],
      [b, g, f],
      [c, d, h],
      [c, h, g],
      [d, a, e],
      [d, e, h], // prettier-ignore
    ];
  };
  for (const apart of [0, 0.002, 0.005, 0.009]) {
    assertClosed(spike(apart));
    assert.equal(meshPieces(spike(apart)).tips.length, 1, `a spike, its point split ${apart} mm`);
  }
});
