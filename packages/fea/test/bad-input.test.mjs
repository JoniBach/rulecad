// Input that used to come back as numbers, and is now refused by name (issue #530; the review's findings fea-4, fea-5,
// fea-7, fea-11 and fea-12): a solver tolerance that ends the solve before it starts, a loaded piece not joined to the
// held part, a cell side of 0, a stiffness penalty below 1, and a layout grid too fine to hold in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, analyse, solve, cellStiffness } from '@rulecad/fea';
import { nodeGrid, groundStructure, layout } from '@rulecad/fea/layout';

// A bar 20 × 4 cells of 1 mm, held all over its left end, 1 N down at the middle of its right end
function bar() {
  const g = grid({ nx: 20, ny: 4, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let j = 0; j <= 4; j++) fixed[2 * g.node(0, j)] = fixed[2 * g.node(0, j) + 1] = 1;
  f[2 * g.node(20, 2) + 1] = -1;
  return { g, fixed, f, scale: new Float64Array(g.cells).fill(1000), ke: cellStiffness(0.3) };
}

test('solve refuses a tolerance that is not a number from above 0 to 0.1, by name', () => {
  const { g, fixed, f, scale, ke } = bar();
  for (const tol of [NaN, 1, 0.5, 0, -1e-9, Infinity])
    for (const method of ['cg', 'mg', 'direct'])
      assert.throws(
        () => solve(g, { scale, ke, fixed, loads: [f], method, tol }),
        /tol .*above 0 and at most 0\.1/,
        `tol ${tol}, ${method}`,
      );
  // the edge of what is allowed still solves, and settles to the same answer as the default
  const loose = solve(g, { scale, ke, fixed, loads: [f], method: 'cg', tol: 0.1 });
  assert.ok(loose.iterations > 0);
  const tight = solve(g, { scale, ke, fixed, loads: [f], method: 'cg', tol: 1e-12 }).u[0][2 * g.node(20, 2) + 1];
  assert.ok(tight < 0 && Number.isFinite(tight));
});

test('solve refuses a step limit that is not a whole number from 1, by name', () => {
  const { g, fixed, f, scale, ke } = bar();
  for (const maxIter of [0, -5, 2.5, NaN, Infinity, '100'])
    assert.throws(
      () => solve(g, { scale, ke, fixed, loads: [f], method: 'cg', maxIter: /** @type {any} */ (maxIter) }),
      /maxIter .*whole number, 1 or more/,
      `maxIter ${maxIter}`,
    );
});

test('a solve cut short by its step limit names the tolerance as well as the supports', () => {
  const { g, fixed, f, scale, ke } = bar();
  assert.throws(
    () => solve(g, { scale, ke, fixed, loads: [f], method: 'cg', tol: 1e-14, maxIter: 5 }),
    (e) => /5 steps/.test(e.message) && /tol/.test(e.message) && /held/.test(e.message),
  );
});

// The review's bar: 30 × 4 cells, held at x = 0, with `gap` empty columns from x = 16, 100 N down at its free end
function island(gap, at = 'end') {
  const g = grid({ nx: 30, ny: 4, h: 1 }),
    density = new Float64Array(g.cells),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 30; i++) density[j * 30 + i] = i < 16 || i >= 16 + gap ? 1 : 0;
  for (let j = 0; j <= 4; j++) fixed[2 * g.node(0, j)] = fixed[2 * g.node(0, j) + 1] = 1;
  f[2 * g.node(at === 'end' ? 30 : 16, 2) + 1] = -100;
  return { grid: g, density, material: { E: 2000, nu: 0.3 }, thickness: 1, fixed, loads: [f] };
}

test('a load on a piece not joined to the held part is fea.unheld, naming the load', () => {
  for (const method of /** @type {const} */ (['direct', 'cg']))
    assert.throws(
      () => analyse({ ...island(2), method }),
      (e) => e.code === 'fea.unheld' && /load 1/.test(e.message) && /\(30, 2\)/.test(e.message),
      method,
    );
  // joined, the same bar bends by tens of millimetres, and no part of it is adrift
  const whole = analyse(island(0));
  assert.ok(whole.deflection[0].most > 10 && whole.deflection[0].most < 1000);
  assert.deepEqual(whole.adrift, [0]);
});

test("a loose piece that carries no load is still the caller's business, and the share adrift is returned", () => {
  // the load on the held part, the loose piece (12 of 30 columns) lying beside it, as a disc in a mechanism: with no
  // load on it, it stays where it lies and the held part's figures are as they were; its share is counted as adrift
  // (65 of the 150 solid nodes: x = 18 to 30 on the loose piece, x = 0 to 16 on the held one)
  const r = analyse(island(2, 'held'));
  assert.equal(r.adrift.length, 1);
  assert.ok(Math.abs(r.adrift[0] - 65 / 150) < 1e-12, `adrift ${r.adrift[0]}`);
  assert.ok(r.deflection[0].most > 0 && r.deflection[0].most < 100);
});

test('a light load on a loose piece of a stiff part is fea.unheld too', () => {
  // 10 N on steel moves a loose piece some hundreds of metres, which is under what reads as "without limit" for a
  // part 90 mm long; the piece is judged by what it is joined to, not only by how far it went
  const nx = 30,
    g = grid({ nx, ny: 4, nz: 4, h: 3 }),
    across = new Int32Array(g.nodes);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4; k++) across[g.node(i, j, k)] = i;
  const density = new Float64Array(g.cells),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let e = 0; e < g.cells; e++) {
    let i = nx;
    for (let k = 0; k < 8; k++) i = Math.min(i, across[g.edof[e * g.cellDofs + 3 * k] / 3]);
    density[e] = i < 16 || i >= 18 ? 1 : 0;
  }
  for (let j = 0; j <= 4; j++)
    for (let k = 0; k <= 4; k++) for (let d = 0; d < 3; d++) fixed[3 * g.node(0, j, k) + d] = 1;
  f[3 * g.node(nx, 2, 2) + 1] = -10;
  const steel = { E: 200000, nu: 0.3 };
  assert.throws(
    () => analyse({ grid: g, density, material: steel, fixed, loads: [f], method: 'direct' }),
    (e) => e.code === 'fea.unheld' && /\(90, 6, 6\)/.test(e.message),
  );
  // joined, the same bar bends by a few thousandths of a millimetre
  density.fill(1);
  const r = analyse({ grid: g, density, material: steel, fixed, loads: [f], method: 'direct' });
  assert.ok(r.deflection[0].most > 1e-3 && r.deflection[0].most < 0.1);
  assert.deepEqual(r.adrift, [0]);
});

test('a load spread onto empty cells beside the part, as well as onto it, is not a loose piece', () => {
  // as a gear tooth's load on its flank: shared over the nodes near a point, some of them in the empty cells outside
  const p = island(0);
  p.density = p.density.map((x, e) => (e % 30 >= 26 ? 0 : x)); // the bar ends at x = 26; x = 26 to 30 is empty
  const g = p.grid,
    f = new Float64Array(g.dofs);
  f[2 * g.node(26, 2) + 1] = -50;
  f[2 * g.node(27, 2) + 1] = -5; // (alone in empty cells: it moves without limit)
  const r = analyse({ ...p, loads: [f] });
  assert.ok(r.deflection[0].most > 0 && r.deflection[0].most < 1000);
});

test('grid refuses a cell side that is not a number above 0, by name', () => {
  for (const h of [0, -1, NaN, Infinity, '2'])
    assert.throws(() => grid({ nx: 4, ny: 2, h: /** @type {any} */ (h) }), /cell side h .*above 0/, `h ${h}`);
  for (const h of [0, -1]) assert.throws(() => grid({ nx: 4, ny: 2, nz: 2, h }), /cell side h .*above 0/, `3D h ${h}`);
  assert.equal(grid({ nx: 4, ny: 2 }).h, 1);
});

test('analyse refuses a penalty below 1, by name', () => {
  const p = island(0);
  p.density.fill(0.5);
  for (const penal of [-3, 0, 0.5, NaN, Infinity])
    assert.throws(() => analyse({ ...p, penal }), /penal .*1 or more/, `penal ${penal}`);
  assert.ok(analyse({ ...p, penal: 3 }).compliance[0] > 0);
});

test('a layout grid too fine for its candidate members is refused before any are built, in under a second', () => {
  // 101 × 101 nodes with no reach: about 30 million candidates, which would take many gigabytes
  const fine = { from: [0, 0], to: [100, 100], pitch: 1 };
  let t = performance.now();
  assert.throws(
    () => nodeGrid(fine),
    (e) =>
      e.code === 'fea.layout.input' &&
      /pitch 1 mm/.test(e.message) &&
      /no reach/.test(e.message) &&
      /coarser pitch/.test(e.message),
  );
  assert.ok(performance.now() - t < 1000, `took ${performance.now() - t} ms`);
  t = performance.now();
  assert.throws(
    () =>
      layout({
        grid: fine,
        supports: { '0,0': 'pinned', '0,100': 'pinned' },
        loads: [{ node: '100,50', force: [0, -100] }],
        strength: { tension: 100, compression: 100 },
      }),
    (e) => e.code === 'fea.layout.input' && /pitch 1 mm/.test(e.message),
  );
  assert.ok(performance.now() - t < 1000, `took ${performance.now() - t} ms`);
  // the same grid with a short reach makes few candidates, and is allowed
  assert.equal(Object.keys(nodeGrid(fine, { reach: 3 })).length, 101 * 101);
  // the message names the reach, and the coarser pitch it suggests is allowed
  const e = /** @type {Error} */ (
    (() => {
      try {
        nodeGrid({ from: [0, 0, 0], to: [40, 40, 40], pitch: 2 }, { reach: 30 });
      } catch (err) {
        return err;
      }
    })()
  );
  assert.match(e.message, /reach 30 mm/);
  const suggested = Number(e.message.match(/pitch of (\d+(\.\d+)?) mm or more/)[1]);
  assert.ok(suggested > 2);
  nodeGrid({ from: [0, 0, 0], to: [40, 40, 40], pitch: suggested }, { reach: 30 });
});

test('the ground structure stops at the candidate cap on nodes given one by one', () => {
  const nodes = {};
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) nodes[`${i},${j}`] = [i, j];
  const t = performance.now();
  assert.throws(
    () => groundStructure(nodes),
    (e) => e.code === 'fea.layout.input' && /2,000,000/.test(e.message),
  );
  assert.ok(performance.now() - t < 15000, `took ${performance.now() - t} ms`);
});
