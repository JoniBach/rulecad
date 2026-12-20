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

// Two ways the clean-up once opened a closed surface (review of #538): a pocket made of slivers alone, pressed flat onto
// a grid edge and touching the rest at a corner, was folded down to one triangle with open edges; and where the surface
// touches itself along an edge (two faces taking it the same way round), flips met the wrong face across. The pocket
// goes whole. And the surface no longer touches itself along an edge (issue #860, Hardening 10.97): where crossings
// pressed onto a grid face fall in one place and the weld joins two pieces of the surface along an edge, the two are
// parted again, so every edge is taken once each way, as a slicer reads a closed solid, and the slivers beside such an
// edge are cleaned like any other. Checked on all-or-nothing grids, where solid cells meet at an edge on the grid's
// faces, and on grey ones
const closed = (s, what) => {
  const edges = new Map();
  for (const f of s.faces)
    for (let i = 0; i < 3; i++) {
      const k = `${f[i]}>${f[(i + 1) % 3]}`;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  for (const [k, count] of edges) {
    assert.equal(count, 1, `edge ${k} is taken by ${count} faces the same way (${what})`);
    const [a, b] = k.split('>');
    assert.ok(edges.has(`${b}>${a}`), `edge ${k} is open (${what})`);
  }
};

test('surface: the clean-up never opens a surface, and leaves no sliver, even where the surface touched itself', () => {
  const cases = [];
  {
    // the pocket: grey densities on a 12 × 9 × 8 grid, the third of a seeded run
    let seed = 12345;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let s = 0; s < 3; s++) {
      const size = { nx: 10 + s, ny: 9, nz: 8, h: 1.5 };
      cases.push([size, Float64Array.from({ length: size.nx * size.ny * size.nz }, random)]);
    }
  }
  for (const s of [2, 3, 6]) {
    // solid or empty cells, and grey ones, on grids that touched themselves along edges
    let seed = s * 7907;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      size = { nx: 5 + (s % 7), ny: 5 + (s % 5), nz: 4 + (s % 6), h: [1, 1.5, 2, 0.8][s % 4] };
    cases.push([
      size,
      Float64Array.from({ length: size.nx * size.ny * size.nz }, () => (s % 3 ? random() : random() > 0.5 ? 1 : 0)),
    ]);
  }
  for (const [size, density] of cases) {
    const s = surface(size, density, [0, 0, 0]),
      what = `${size.nx} × ${size.ny} × ${size.nz}`;
    closed(s, what);
    const flat = s.faces.filter((f) => area2(s.vertices, f) < 1e-9 * size.h * size.h);
    assert.equal(flat.length, 0, `${flat.length} faces have no area (${what})`);
  }
});

// Twenty seeded grids each way, solid-or-empty and grey: before, 15 of the all-or-nothing ones and 1 of the grey ones
// drew edges taken twice the same way round (up to 14 a grid), with slivers left beside them
test('surface: every edge is taken once each way on seeded solid-or-empty and grey grids', () => {
  for (let s = 0; s < 20; s++) {
    let seed = s * 7907 + 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      size = { nx: 5 + (s % 7), ny: 5 + (s % 5), nz: 4 + (s % 6), h: [1, 1.5, 2, 0.8][s % 4] },
      n = size.nx * size.ny * size.nz,
      solid = Float64Array.from({ length: n }, () => (random() > 0.5 ? 1 : 0)),
      grey = Float64Array.from({ length: n }, random);
    for (const [kind, density] of [
      ['solid or empty', solid],
      ['grey', grey],
    ]) {
      const m = surface(size, density, [0, 0, 0]),
        what = `${kind}, seed ${s}`;
      closed(m, what);
      const flat = m.faces.filter((f) => area2(m.vertices, f) < 1e-9 * size.h * size.h);
      assert.equal(flat.length, 0, `${flat.length} faces have no area (${what})`);
    }
  }
});
