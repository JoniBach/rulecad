// surface() pins the crossings it makes on the grid's faces onto them, and a strip of the surface along a face's edge
// could end up on that edge's line: triangles with three distinct corners in a row and no area (78 of 17,056 faces on
// the README's 3D example), which reduce() did not take out and slicers warn about. They are flipped away, no corner
// moving (issue #538, Hardening 9.16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surface } from '@rulecad/topopt';

const area2 = (V, f) => {
  const [a, b, c] = f.map((i) => V[i]),
    u = [0, 1, 2].map((q) => b[q] - a[q]),
    w = [0, 1, 2].map((q) => c[q] - a[q]);
  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
};

test('surface: grey densities reaching every face of the grid draw no face without area, closed and joined once', () => {
  let seed = 7919;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 3; n++) {
    const size = { nx: 9, ny: 8, nz: 7, h: 2 },
      density = Float64Array.from({ length: 9 * 8 * 7 }, random);
    for (const options of [{}, { overhang: { up: '+z', angle: 45 } }]) {
      const s = surface(size, density, [0, 0, 0], options);
      const flat = s.faces.filter((f) => area2(s.vertices, f) < 1e-9).length;
      assert.equal(flat, 0, `${flat} of ${s.faces.length} faces have no area`);
      const edges = new Map();
      for (const f of s.faces)
        for (let i = 0; i < 3; i++) {
          const k = `${f[i]}>${f[(i + 1) % 3]}`;
          edges.set(k, (edges.get(k) || 0) + 1);
        }
      for (const [k, count] of edges) {
        assert.equal(count, 1, `edge ${k} is used by ${count} faces the same way`);
        const [a, b] = k.split('>');
        assert.ok(edges.has(`${b}>${a}`), `edge ${k} is open`);
      }
    }
  }
});
