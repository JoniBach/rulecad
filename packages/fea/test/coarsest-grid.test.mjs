// Multigrid on a grid whose sides are even but halve only once or twice (issue #880, Hardening 10.117). The coarser
// grids ended at the first odd side: 50 × 26 × 26 cells ended at 25 × 13 × 13, whose direct solve was nearly all of
// its 9 s. A coarse grid with an odd side is now halved rounding up, its last cells half empty, where that is quicker
// than solving it directly. Held to the grids it reaches, not to a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, cellStiffness, solve } from '@rulecad/fea';

// A cantilever: the x = 0 face held, 1 N down (along -y) on each node of the x = nx face; every fifth cell or so a
// thousandth as stiff, when uneven
function cantilever(size, uneven = false) {
  const g = grid({ ...size, h: 1 }),
    ke = cellStiffness(0.3, g.dim),
    scale = new Float64Array(g.cells).fill(2000),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  if (uneven)
    for (let e = 0, seed = 1; e < g.cells; e++) if ((seed = (seed * 16807) % 2147483647) % 5 === 0) scale[e] = 2;
  for (let j = 0; j <= g.ny; j++)
    for (let k = 0; k <= (g.nz || 0); k++) {
      const at = (i) => (g.dim === 3 ? g.node(i, j, k) : g.node(i, j));
      for (let d = 0; d < g.dim; d++) fixed[g.dim * at(0) + d] = 1;
      f[g.dim * at(g.nx) + 1] -= 1;
    }
  return { g, scale, ke, fixed, loads: [f] };
}

// The largest difference between two answers, as a share of the largest movement
function apart(a, b) {
  let most = 0,
    diff = 0;
  for (let i = 0; i < a.length; i++) {
    most = Math.max(most, Math.abs(b[i]));
    diff = Math.max(diff, Math.abs(a[i] - b[i]));
  }
  return diff / most;
}

for (const [size, levels, uneven] of [
  [{ nx: 50, ny: 26, nz: 26 }, 4, false], // 25 × 13 × 13, 13 × 7 × 7, 7 × 4 × 4
  [{ nx: 26, ny: 14, nz: 10 }, 3, true], // 13 × 7 × 5, 7 × 4 × 3
  [{ nx: 202, ny: 202 }, 3, false], // 101 × 101, 51 × 51
])
  test(`a ${Object.values(size).join(' × ')} cantilever halves past its first odd side, to the same answer`, () => {
    const { g, ...o } = cantilever(size, uneven),
      mg = solve(g, { ...o, method: 'mg', tol: 1e-10 }),
      cg = solve(g, { ...o, method: 'cg', tol: 1e-10 });
    assert.equal(mg.levels, levels);
    assert.equal(mg.warning, undefined);
    assert.ok(mg.iterations <= 20, `${mg.iterations} iterations`);
    assert.ok(apart(mg.u[0], cg.u[0]) < 1e-6, `${apart(mg.u[0], cg.u[0])} from conjugate gradients alone`);
  });

test('a part so long and thin that a direct solve is its quickest way, but a slow one, still says so', () => {
  const { g, ...o } = cantilever({ nx: 1900, ny: 15, nz: 1 }),
    r = solve(g, { ...o, method: 'mg' });
  assert.equal(r.levels, 1);
  assert.match(r.warning, /multigrid stopped at 1900 × 15 × 1 cells .*larger cells are quicker/);
});
