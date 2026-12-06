// The overhang filter's smooth minimum adds a little (half the square root of its smoothing, 0.005) and its smooth
// maximum over the cells below can pass 1, so a fully held solid cell was printed a little denser than solid (1.004),
// and result.unsupported, a share from 0 to 1, came out below 0. Printed densities are held to at most 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overhangFilter, discretise, optimise } from '@rulecad/topopt';

test('the overhang filter never prints a cell denser than solid, in 2D or 3D, with or without bridges', () => {
  for (const [size, up] of [
    [{ nx: 5, ny: 6 }, '+y'],
    [{ nx: 4, ny: 5, nz: 6 }, '+z'],
    [{ nx: 4, ny: 5, nz: 6 }, '-x'],
  ])
    for (const reach of [0, 2]) {
      const cells = size.nx * size.ny * (size.nz || 1),
        out = overhangFilter(size, up, reach).apply(new Float64Array(cells).fill(1), new Float64Array(cells));
      const most = Math.max(...out);
      assert.ok(most <= 1, `${JSON.stringify(size)} built ${up}, reach ${reach}: printed up to ${most}`);
      assert.ok(
        out.every((v) => v > 0.99),
        'a solid block is printed solid',
      );
    }
});

test('the overhang filter: held to solid, its gradient still matches finite differences', () => {
  const size = { nx: 4, ny: 3, nz: 4 },
    n = 48,
    f = overhangFilter(size, '+z');
  // Near solid throughout, where the cap holds: the cells clamped have no slope, the rest theirs
  // (mostly solid, which the cap holds, with some cells at 0.7, which it does not)
  const y = Float64Array.from({ length: n }, (_, e) => (e % 4 === 1 ? 0.7 : 1)),
    w = Float64Array.from({ length: n }, (_, e) => Math.cos(e));
  const value = (z) => f.apply(z, new Float64Array(n)).reduce((s, v, e) => s + w[e] * v, 0);
  const printed = f.apply(y, new Float64Array(n));
  assert.ok(printed.filter((v) => v === 1).length >= 5, 'some cells are held to solid (else this checks nothing new)');
  value(y);
  const grad = f.adjoint(w, new Float64Array(n));
  for (let e = 0; e < n; e++) {
    const up = Float64Array.from(y),
      down = Float64Array.from(y);
    up[e] += 1e-7;
    down[e] -= 1e-7;
    const fd = (value(up) - value(down)) / 2e-7;
    assert.ok(Math.abs(fd - grad[e]) < 1e-4 * Math.max(1, Math.abs(fd)), `cell ${e}: ${grad[e]} against ${fd}`);
  }
});

test('result.unsupported stays a share from 0 to 1 when the kept regions are fully held up', () => {
  // A kept block standing on the bed under a load: everything holds it up
  const r = optimise(
    discretise({
      space: { at: [10, 10], size: [20, 20] },
      supports: [{ at: [10, 0.5], size: [20, 1] }],
      loads: [{ at: [10, 18], r: 1.5, force: [5, 0] }],
      keep: [{ at: [10, 5], size: [8, 10] }],
      material: { E: 2680, nu: 0.36 },
      thickness: 2,
      cell: 1,
      volume: 0.4,
      filter: 2,
      overhang: '+y',
      steps: 20,
    }),
  );
  assert.ok(r.unsupported >= 0 && r.unsupported <= 1, `unsupported ${r.unsupported}`);
  assert.ok(Math.max(...r.density) <= 1, `densest cell ${Math.max(...r.density)}`);
});
