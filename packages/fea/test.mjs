import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, analyse, solve, cellStiffness, stress, jsBackend } from '@rulecad/fea';
import { checkBackend } from './backend-suite.mjs';
import './frame-cases.mjs'; // the frame solver's tests (@rulecad/fea/frame)
import './layout-cases.mjs'; // the layout optimiser's tests (@rulecad/fea/layout)

// Beam theory with shear (Timoshenko's): a cantilever's tip moves F L³ / 3 E I by bending and F L / κ G A by shear,
// κ = 5/6 for a rectangle. (Against bending alone, F L³ / 3 E I, the grid's cells being a little too stiff and the
// shear it leaves out cancel, so a test of that passes even when the cells go wrong.)
const timoshenko = ({ F, L, E, nu, A, I }) =>
  (F * L ** 3) / (3 * E * I) + (F * L) / ((5 / 6) * (E / (2 * (1 + nu))) * A);

// A cantilever L long and H deep, held along its left edge, loaded F down along its right edge
function cantilever({ L = 100, H = 10, h = 1, F = 10, E = 2000, t = 5 } = {}) {
  const nx = L / h,
    ny = H / h,
    g = grid({ nx, ny, h }),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let j = 0; j <= ny; j++) {
    fixed[2 * g.node(0, j)] = 1;
    fixed[2 * g.node(0, j) + 1] = 1;
    f[2 * g.node(nx, j) + 1] = -F / (ny + 1);
  }
  return { g, fixed, f, beam: timoshenko({ F, L, E, nu: 0.3, A: t * H, I: (t * H ** 3) / 12 }), E, t };
}

test('a cantilever bends as beam theory with shear says, within 1%, and never softer', () => {
  for (const [h, within] of [
    [1, 0.01],
    [0.5, 0.005],
  ]) {
    // 10 and 20 cells through the depth
    const { g, fixed, f, beam, E, t } = cantilever({ h });
    const r = analyse({
      grid: g,
      density: new Float64Array(g.nx * g.ny).fill(1),
      material: { E, nu: 0.3 },
      thickness: t,
      fixed,
      loads: [f],
    });
    const tip = -r.u[0][2 * g.node(g.nx, g.ny / 2) + 1];
    assert.ok(tip < beam && tip / beam > 1 - within, `tip ${tip} against ${beam} at cells of ${h} mm`);
    assert.ok(Math.abs(r.compliance[0] / (10 * tip) - 1) < 0.01, 'compliance is the load times its movement');
  }
});

test('conjugate gradients agree with the direct solver', () => {
  const { g, fixed, f } = cantilever({ L: 40, H: 8 });
  const scale = new Float64Array(g.nx * g.ny).fill(1e4),
    ke = cellStiffness(0.3);
  const a = solve(g, { scale, ke, fixed, loads: [f] }).u[0],
    b = solve(g, { scale, ke, fixed, loads: [f], method: 'cg', tol: 1e-12 }).u[0];
  assert.ok(Math.max(...a.map((v, i) => Math.abs(v - b[i]))) < 1e-9 * Math.max(...a.map(Math.abs)));
});

test('the JavaScript backend passes the backend suite', () => {
  assert.deepEqual(checkBackend(jsBackend), []);
});

test('a bar pulled along its length has the same stress everywhere: the load over its section', () => {
  const nx = 20,
    ny = 4,
    g = grid({ nx, ny, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  for (let j = 0; j <= ny; j++) {
    fixed[2 * g.node(0, j)] = 1;
    f[2 * g.node(nx, j)] = ((j === 0 || j === ny ? 0.5 : 1) * 100) / ny;
  }
  fixed[2 * g.node(0, 0) + 1] = 1;
  const u = solve(g, { scale: new Float64Array(nx * ny).fill(3000 * 2), ke: cellStiffness(0.3), fixed, loads: [f] })
    .u[0];
  const s = stress(g, u, new Float64Array(nx * ny).fill(3000), 0.3);
  for (const v of s) assert.ok(Math.abs(v - 100 / (ny * 2)) < 0.01 * (100 / (ny * 2)), `stress ${v}`);
});

test('a part held by nothing says so', () => {
  const g = grid({ nx: 4, ny: 2 });
  assert.throws(
    () =>
      solve(g, {
        scale: new Float64Array(8).fill(1),
        ke: cellStiffness(0.3),
        fixed: new Uint8Array(g.dofs),
        loads: [new Float64Array(g.dofs)],
      }),
    /nothing is held/,
  );
});

// A 3D cantilever L long, H deep and W wide, held at x = 0, loaded F down (−z) at the far end
function cantilever3({ L = 40, H = 8, W = 4, F = 10, E = 2000 } = {}) {
  const g = grid({ nx: L, ny: W, nz: H, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs),
    n = (W + 1) * (H + 1);
  for (let k = 0; k <= H; k++)
    for (let j = 0; j <= W; j++) {
      for (let d = 0; d < 3; d++) fixed[3 * g.node(0, j, k) + d] = 1;
      f[3 * g.node(L, j, k) + 2] = -F / n;
    }
  return { g, fixed, f, beam: timoshenko({ F, L, E, nu: 0.3, A: W * H, I: (W * H ** 3) / 12 }), E };
}

test('3D: a cantilever of cubes bends as beam theory with shear says, within 3%, and never softer', () => {
  const { g, fixed, f, beam, E } = cantilever3(); // 8 cubes through the depth: 2% too stiff
  const r = analyse({
    grid: g,
    density: new Float64Array(g.cells).fill(1),
    material: { E, nu: 0.3 },
    fixed,
    loads: [f],
  });
  const tip = -r.u[0][3 * g.node(g.nx, g.ny / 2, g.nz / 2) + 2];
  assert.ok(tip < beam && tip / beam > 0.97, `tip ${tip} against ${beam}`);
});

// Densities like a topology optimisation's: mostly solid or nearly empty (a millionfold apart), in a pattern
const contrast = (cells, seed = 1) =>
  Float64Array.from({ length: cells }, (_, e) => ((e * 7919 + seed * 104729) % 97 < 55 ? 1 : 1e-6));

test('multigrid agrees with the direct solver, in 2D and 3D, with stiffnesses a millionfold apart', () => {
  const g2 = grid({ nx: 64, ny: 32, h: 1 }),
    f2 = new Float64Array(g2.dofs),
    x2 = new Uint8Array(g2.dofs);
  for (let j = 0; j <= 32; j++) {
    x2[2 * g2.node(0, j)] = 1;
    x2[2 * g2.node(0, j) + 1] = 1;
  }
  f2[2 * g2.node(64, 16) + 1] = -1;
  const { g: g3, fixed: x3, f: f3 } = cantilever3({ L: 32, H: 8, W: 8 });
  for (const [g, fixed, f] of [
    [g2, x2, f2],
    [g3, x3, f3],
  ]) {
    const ke = cellStiffness(0.3, g.dim),
      scale = contrast(g.cells).map((d) => d * 1000);
    for (let e = 0; e < g.cells; e += 5) scale[e] = 1000; // and a solid path, so the load is carried
    const a = solve(g, { scale, ke, fixed, loads: [f] }),
      b = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', tol: 1e-10 });
    const ca = jsBackend.dot(f, a.u[0]),
      cb = jsBackend.dot(f, b.u[0]);
    assert.ok(Math.abs(cb / ca - 1) < 1e-6, `${g.dim}D: compliance ${cb} against ${ca}`);
    assert.ok(b.iterations < 200, `${g.dim}D: ${b.iterations} iterations`);
  }
});

test('2D multigrid converges with nodes held in one direction only (the half beam: a symmetry edge of rollers, one corner pinned)', () => {
  // Half a simply supported beam, cut at its middle: the cut edge may move along y but not x (symmetry), the far
  // bottom corner is held in y, and the load is on the cut edge's top. The 2D smoother used to skip a node with one
  // dof fixed, so its free dof was never smoothed and the solve never converged
  const g = grid({ nx: 48, ny: 12, h: 1 }),
    f = new Float64Array(g.dofs),
    fixed = new Uint8Array(g.dofs);
  for (let j = 0; j <= 12; j++) fixed[2 * g.node(0, j)] = 1; // x held along the cut, y free: rollers
  fixed[2 * g.node(48, 0) + 1] = 1; // the support at the far end
  f[2 * g.node(0, 12) + 1] = -1;
  const ke = cellStiffness(0.3, 2),
    scale = new Float64Array(g.cells).fill(1000);
  const a = solve(g, { scale, ke, fixed, loads: [f] }),
    b = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', tol: 1e-10 });
  const ca = jsBackend.dot(f, a.u[0]),
    cb = jsBackend.dot(f, b.u[0]);
  assert.ok(
    Math.abs(cb / ca - 1) < 1e-6,
    `compliance ${cb} against the direct solver's ${ca} after ${b.iterations} iterations`,
  );
  assert.ok(b.iterations < 200, `${b.iterations} iterations`);
});

test('the threads backend: the product shared over worker threads matches plain JavaScript, in 2D and 3D, with multigrid', async () => {
  const { threadsBackend } = await import('./threads.mjs');
  assert.deepEqual(checkBackend(threadsBackend), []);
  const g = grid({ nx: 10, ny: 8, nz: 12, h: 1 }),
    ke = cellStiffness(0.3, 3),
    n = g.dofs;
  const scale = Float64Array.from({ length: g.cells }, (_, e) => (e % 5 === 0 ? 1e-9 : 1 + (e % 3) / 2));
  const fixed = new Uint8Array(n);
  for (let j = 0; j <= g.ny; j++)
    for (let i = 0; i <= g.nx; i++) for (let d = 0; d < 3; d++) fixed[3 * g.node(i, j, 0) + d] = 1;
  const f = new Float64Array(n);
  f[3 * g.node(5, 4, g.nz) + 2] = -1;
  const a = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', tol: 1e-9 }).u[0],
    b = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', backend: threadsBackend, tol: 1e-9 }).u[0];
  const worst = Math.max(...a.map((v, i) => Math.abs(v - b[i]))) / Math.max(...a.map(Math.abs));
  assert.ok(worst < 1e-7, `multigrid solves differ by ${worst.toExponential(2)}`);
});

test('what is wrong with the input is said by name; a part that can still turn is not held still, whichever solver', () => {
  const g = grid({ nx: 20, ny: 4, h: 1 }),
    material = { E: 2680, nu: 0.35 };
  const problem = () => {
    const fixed = new Uint8Array(g.dofs),
      f = new Float64Array(g.dofs);
    for (let j = 0; j <= 4; j++) {
      fixed[2 * g.node(0, j)] = 1;
      fixed[2 * g.node(0, j) + 1] = 1;
    }
    f[2 * g.node(20, 2) + 1] = -1;
    return { grid: g, density: new Float64Array(g.cells).fill(1), material, thickness: 2, fixed, loads: [f] };
  };
  assert.ok(analyse(problem()).deflection[0].most > 0);
  for (const method of ['direct', 'cg', 'mg']) {
    // one corner pinned: it can spin about it
    const p = problem();
    p.fixed.fill(0);
    p.fixed[2 * g.node(0, 0)] = 1;
    p.fixed[2 * g.node(0, 0) + 1] = 1;
    assert.throws(() => analyse({ ...p, method }), /not held still/, method);
  }
  const bad = (change, said) => {
    const p = problem();
    change(p);
    assert.throws(() => analyse(p), said);
  };
  bad((p) => {
    p.density[3] = NaN;
    p.method = 'cg';
  }, /cell 3's density is NaN/); // (conjugate gradients took NaN for settled, and returned zeros)
  bad((p) => {
    p.loads = [new Float64Array(10)];
  }, /load 1 has 10 values for 210 unknowns/);
  bad((p) => {
    p.method = 'cholesky';
  }, /no solver "cholesky"/);
  bad((p) => {
    p.material = { E: 2680 };
  }, /Poisson's ratio/);
  bad((p) => {
    p.material = { E: 0, nu: 0.35 };
  }, /modulus E above 0/);
  bad((p) => {
    p.thickness = 0;
  }, /thickness above 0/);
});

test('thinShare: the share of a part in members too thin for the grid, from an opening of two cells', async () => {
  const { thinShare } = await import('@rulecad/fea');
  const g = grid({ nx: 40, ny: 20, h: 1 }),
    d = new Float64Array(g.cells);
  for (let j = 0; j < 20; j++) for (let i = 0; i < 40; i++) d[j * 40 + i] = j < 2 || j >= 18 || i < 6 ? 1 : 0; // two flanges 2 cells thick on a web 6 cells wide
  const t = thinShare(g, d);
  assert.ok(
    t.cells === 4 && t.share > 0.45 && t.share < 0.55,
    `the flanges, about half the part: ${JSON.stringify(t)}`,
  );
  assert.equal(thinShare(g, new Float64Array(g.cells).fill(1)).share, 0, 'a slab loses nothing');
  const g3 = grid({ nx: 10, ny: 10, nz: 10, h: 1 }),
    d3 = new Float64Array(g3.cells);
  for (let k = 0; k < 10; k++)
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) d3[(k * 10 + j) * 10 + i] = k < 2 ? 1 : 0; // a 2-cell plate
  assert.ok(thinShare(g3, d3).share > 0.99, 'in 3D too: a plate two cells thick is all thin');
});

test('the threads backend is plain JavaScript on Node 20 and older, and says so', async () => {
  const { threadsBackend } = await import('./threads.mjs');
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 22) assert.match(threadsBackend.name, /^js \(threads need Node 22/);
  else assert.match(threadsBackend.name, /^threads \(\d+\)$/);
});

test("multigrid says when it can't halve a grid far; a kept again() still works after many other solves; FEA_THREADS is a whole number", async () => {
  const { threadsBackend } = await import('@rulecad/fea/threads');
  const run = (nx, ny, nz) => {
    const g = grid({ nx, ny, nz, h: 1 }),
      f = new Float64Array(g.dofs),
      fixed = new Uint8Array(g.dofs);
    for (let k = 0; k <= nz; k++)
      for (let j = 0; j <= ny; j++) for (let d = 0; d < 3; d++) fixed[3 * g.node(0, j, k) + d] = 1;
    f[3 * g.node(nx, ny >> 1, nz >> 1) + 2] = -1;
    return {
      g,
      f,
      fixed,
      r: solve(g, {
        scale: new Float64Array(g.cells).fill(1000),
        ke: cellStiffness(0.3, 3),
        fixed,
        loads: [f],
        method: 'mg',
        backend: threadsBackend,
        tol: 1e-6,
      }),
    };
  };
  assert.equal(run(16, 8, 8).r.warning, undefined, 'halves down to its coarsest: nothing said');
  // an odd side is padded (issue #518), so 33 × 17 × 17 halves down too; a grid whose sides halve only once still
  // stops early, and says so where the grid it stops at is costly to solve directly (13 × 13 × 13: seconds)
  assert.equal(run(33, 17, 17).r.warning, undefined, 'padded: nothing said');
  assert.match(run(26, 26, 26).r.warning, /multigrid stopped at 13 × 13 × 13 cells .* multiple of 8/);
  // a thin grid stopped as early is quick to solve directly (its band is narrow): nothing said
  assert.equal(run(398, 10, 6).r.warning, undefined, '199 × 5 × 3 is quick: nothing said');
  // a solve's again(), kept while ten more solves come and go (the workers keep the last few operators)
  const first = run(16, 8, 8),
    u0 = first.r.u[0];
  for (let i = 0; i < 10; i++) run(16, 8, 8);
  const u1 = first.r.again([first.f])[0];
  assert.ok(
    Math.abs(u1[3 * first.g.node(16, 4, 4) + 2] / u0[3 * first.g.node(16, 4, 4) + 2] - 1) < 1e-4,
    'the same answer again',
  );
  const { execFileSync } = await import('node:child_process');
  const out = (() => {
    try {
      return execFileSync(process.execPath, ['--input-type=module', '-e', "await import('@rulecad/fea/threads')"], {
        env: { ...process.env, FEA_THREADS: '2.5' },
        encoding: 'utf8',
        stdio: 'pipe',
        cwd: new URL('.', import.meta.url),
      });
    } catch (e) {
      return e.stderr;
    }
  })();
  assert.match(out, /FEA_THREADS is "2\.5": give a whole number of threads from 1 to 8/);
});
