// Multigrid on a grid with an odd side (issue #518; the review's finding performance-6). Multigrid halves the grid at
// each level and stopped at the first odd side: a 41 × 21 × 21 cantilever then fell to a direct solve of 61,000
// unknowns, 164 s and 850 MB against one second at 40 × 20 × 20. solve() now pads such a grid with empty cells, held,
// to sides that halve, and hands the answer back on the grid given; a thin grid, whose direct solve is quick, is left
// as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, cellStiffness, solve, analyse } from '@rulecad/fea';

// A cantilever: the x = 0 face held, 1 N down (along -y) on each node of the x = nx face
function cantilever(size) {
  const g = grid({ ...size, h: 1 }),
    ke = cellStiffness(0.3, g.dim),
    scale = new Float64Array(g.cells).fill(2000),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let j = 0; j <= g.ny; j++)
    for (let k = 0; k <= (g.nz || 0); k++) {
      const at = (i) => (g.dim === 3 ? g.node(i, j, k) : g.node(i, j));
      for (let d = 0; d < g.dim; d++) fixed[g.dim * at(0) + d] = 1;
      f[g.dim * at(g.nx) + 1] -= 1;
    }
  return { g, ke, scale, fixed, f };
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

for (const size of [
  { nx: 17, ny: 9, nz: 9 },
  { nx: 101, ny: 101 },
]) {
  const name = [size.nx, size.ny, size.nz].filter(Boolean).join(' × ');
  test(`a ${name} cantilever: multigrid builds coarser grids and matches the direct solve`, () => {
    const { g, ke, scale, fixed, f } = cantilever(size);
    const direct = solve(g, { scale, ke, fixed, loads: [f], method: 'direct' }),
      mg = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', tol: 1e-10 });
    assert.ok(mg.levels > 1, `multigrid has ${mg.levels} level(s): it stopped at the odd side`);
    assert.equal(mg.warning, undefined);
    assert.equal(mg.u[0].length, g.dofs, 'the answer is on the grid given, the padding dropped');
    assert.ok(apart(mg.u[0], direct.u[0]) < 1e-6, `multigrid is ${apart(mg.u[0], direct.u[0])} from the direct solve`);
    // more loads on the same matrix (an adjoint) come back on the grid given too
    const twice = Float64Array.from(f, (x) => 2 * x),
      [again] = mg.again([twice]);
    assert.equal(again.length, g.dofs);
    assert.ok(
      apart(
        again,
        Float64Array.from(direct.u[0], (x) => 2 * x),
      ) < 1e-6,
    );
  });
}

test('springs and a first guess are carried onto the padded grid and back', () => {
  const { g, ke, scale, fixed, f } = cantilever({ nx: 17, ny: 9, nz: 9 }),
    springs = new Float64Array(g.dofs);
  springs[3 * g.node(17, 9, 9) + 1] = 50; // a spring on the far corner, along y
  const direct = solve(g, { scale, ke, fixed, loads: [f], springs, method: 'direct' }),
    mg = solve(g, { scale, ke, fixed, loads: [f], springs, method: 'mg', tol: 1e-10 });
  assert.ok(apart(mg.u[0], direct.u[0]) < 1e-6);
  const restart = solve(g, { scale, ke, fixed, loads: [f], springs, method: 'mg', start: direct.u });
  assert.equal(restart.iterations, 0, 'started from the answer, there is nothing left to do');
});

test('a grid with every side even is not padded: it keeps the hierarchy, and so the answer, it always had', () => {
  // (the hierarchy halves 16 × 8 × 8 twice, down to 4 × 2 × 2: three levels, as before padding came in)
  const { g, ke, scale, fixed, f } = cantilever({ nx: 16, ny: 8, nz: 8 }),
    mg = solve(g, { scale, ke, fixed, loads: [f], method: 'mg' });
  assert.equal(mg.levels, 3);
  assert.equal(mg.u[0].length, g.dofs);
});

test("analyse on an odd grid: stress, compliance and deflection are the grid's own, and agree with the direct solve", () => {
  const { g, fixed, f } = cantilever({ nx: 17, ny: 9, nz: 9 }),
    density = new Float64Array(g.cells).fill(1);
  for (let e = 0; e < g.cells; e += 7) density[e] = 0; // some empty cells inside, as a real part has
  const o = { grid: g, density, material: { E: 2000, nu: 0.3 }, fixed, loads: [f] },
    mg = analyse({ ...o, method: 'mg' }),
    direct = analyse({ ...o, method: 'direct' });
  assert.equal(mg.stress[0].length, g.cells);
  assert.equal(mg.surface[0].length, g.cells);
  assert.ok(Math.abs(mg.compliance[0] / direct.compliance[0] - 1) < 1e-6);
  assert.ok(Math.abs(mg.deflection[0].most / direct.deflection[0].most - 1) < 1e-6);
  assert.ok(apart(mg.surface[0], direct.surface[0]) < 1e-5);
});

test('a thin bar with odd sides (400 × 3 × 3) is not padded: solved directly, quickly, as it always was', () => {
  // padding it to 8 cells through would put seven empty cells around each solid one, and took 14 times as long
  const { g, ke, scale, fixed, f } = cantilever({ nx: 400, ny: 3, nz: 3 }),
    t0 = performance.now(),
    mg = solve(g, { scale, ke, fixed, loads: [f], method: 'mg' }),
    seconds = (performance.now() - t0) / 1000,
    direct = solve(g, { scale, ke, fixed, loads: [f], method: 'direct' });
  assert.equal(mg.levels, 1, 'one grid: the given one, solved directly');
  assert.equal(mg.warning, undefined, 'quick: nothing said');
  assert.ok(seconds < 2, `took ${seconds.toFixed(1)} s`);
  assert.ok(apart(mg.u[0], direct.u[0]) < 1e-6);
});

test('a 41 × 21 × 21 cantilever solves by multigrid in seconds, as 40 × 20 × 20 does (it took minutes)', () => {
  const { g, ke, scale, fixed, f } = cantilever({ nx: 41, ny: 21, nz: 21 }),
    t0 = performance.now(),
    mg = solve(g, { scale, ke, fixed, loads: [f], method: 'mg' }),
    seconds = (performance.now() - t0) / 1000;
  assert.ok(mg.levels > 1, `multigrid has ${mg.levels} level(s)`);
  assert.equal(mg.warning, undefined);
  assert.ok(seconds < 10, `took ${seconds.toFixed(1)} s`);
  // the tip's drop agrees with conjugate gradients on the grid as given
  const cg = solve(g, { scale, ke, fixed, loads: [f], method: 'cg' });
  assert.ok(apart(mg.u[0], cg.u[0]) < 1e-5);
});
