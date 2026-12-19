// stress() reads each cell's von Mises stress through vonMises(), the one formula (issue #477; the review's finding
// fea-9). It once wrote the 2D and 3D formulas out again, without vonMises()'s clamp at 0: where round-off took the
// sum under the square root below zero, stress() gave NaN where vonMises() gives 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, stress, vonMises, centreStress } from '@rulecad/fea';

// a cell's stress at its centre, from centreStress(): the matrix times the cell's movements times its modulus
const centre = (g, u, E, nu, e) => {
  const S = centreStress(g.h, nu, g.dim),
    m = g.cellDofs,
    rows = g.dim === 3 ? 6 : 3;
  return Array.from({ length: rows }, (_, p) => {
    let t = 0;
    for (let a = 0; a < m; a++) t += S[p * m + a] * u[g.edof[e * m + a]];
    return E[e] * t;
  });
};

for (const dim of [2, 3])
  test(`stress() and vonMises() give the same value in every cell of an ordinary ${dim}D grid`, () => {
    const g = grid(dim === 3 ? { nx: 2, ny: 2, nz: 2, h: 1.5 } : { nx: 3, ny: 2, h: 1.5 }),
      nu = 0.3;
    // movements of no particular pattern, and a modulus that differs cell to cell
    const u = Float64Array.from({ length: g.dofs }, (_, i) => Math.sin(i * 1.7) * 0.01),
      E = Float64Array.from({ length: g.cells }, (_, e) => 1000 + 100 * e);
    const got = stress(g, u, E, nu);
    for (let e = 0; e < g.cells; e++) {
      const want = vonMises(centre(g, u, E, nu, e), dim);
      assert.ok(want > 0 && Math.abs(got[e] - want) <= 1e-12 * want, `cell ${e}: ${got[e]} against ${want}`);
    }
  });

test('stress() reads a plain stretch as the hand sum says, and 0 where nothing moves', () => {
  // A grid stretched along x by a strain of 0.001, free to narrow. 2D is plane stress: σx = E ε / (1 − ν²),
  // σy = ν σx, so von Mises √(σx² − σx σy + σy²) = σx √(1 − ν + ν²). 3D with no narrowing (y and z held by the
  // movements given): σx = (λ + 2μ) ε, σy = σz = λ ε, so von Mises = |σx − σy| = 2 μ ε
  const eps = 1e-3,
    nu = 0.3,
    E = 1000;
  const g = grid({ nx: 2, ny: 2, h: 2 }),
    u = new Float64Array(g.dofs);
  for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) u[g.node(i, j) * 2] = eps * i * 2;
  const sx = (E * eps) / (1 - nu * nu);
  for (const v of stress(g, u, new Float64Array(g.cells).fill(E), nu))
    assert.ok(Math.abs(v / (sx * Math.sqrt(1 - nu + nu * nu)) - 1) < 1e-12, `${v} MPa`);
  const g3 = grid({ nx: 1, ny: 1, nz: 1, h: 2 }),
    u3 = new Float64Array(g3.dofs);
  for (let k = 0; k <= 1; k++)
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) u3[g3.node(i, j, k) * 3] = eps * i * 2;
  const [v3] = stress(g3, u3, new Float64Array(1).fill(E), nu);
  assert.ok(Math.abs(v3 / ((2 * E * eps) / (2 * (1 + nu))) - 1) < 1e-12, `${v3} MPa`);
  // nothing moves: 0 in every cell, never NaN
  assert.deepEqual([...stress(g, new Float64Array(g.dofs), new Float64Array(g.cells).fill(E), nu)], [0, 0, 0, 0]);
});

test('vonMises() gives 0, not NaN, where round-off takes the sum under the root below 0', () => {
  // equal stresses each way carry no von Mises stress; a hair of round-off is the most that remains
  for (const [s, dim] of [
    [[1e8, 1e8, 1e8, 0, 0, 0], 3],
    [[0.1 + 0.2, 0.3, 0.30000000000000004, 0, 0, 0], 3],
    [[0, 0, 0], 2],
  ]) {
    const v = vonMises(s, /** @type {2 | 3} */ (dim));
    assert.ok(Number.isFinite(v) && v >= 0 && v < 1e-6, `${s}: ${v}`);
  }
});
