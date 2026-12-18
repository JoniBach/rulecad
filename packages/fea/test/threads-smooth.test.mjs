// The threads backend's smoother, its choice by size and its workers' faults (issue #519; the review's findings
// performance-9, fea-3 and fea-10). The backend had no smoothing sweep, so multigrid with it fell back to damped
// Jacobi sweeps: 12 iterations against plain JavaScript's 8 on a 20 × 10 × 10 cantilever, and slower than no threads
// on mid-size grids. A worker that stopped left the solve waiting for ever.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { grid, cellStiffness, solve, jsBackend } from '@rulecad/fea';
import { threadsBackend, backendFor } from '@rulecad/fea/threads';
import { checkBackend } from '../backend-suite.mjs';

const threaded = Number(process.versions.node.split('.')[0]) >= 22; // (before 22, threadsBackend is plain JavaScript)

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

test('the threads backend has a smoother, and passes the backend checks with it', () => {
  assert.equal(typeof threadsBackend.operator(grid({ nx: 4, ny: 4, h: 1 }), cellStiffness(0.3)).smooth, 'function');
  assert.deepEqual(checkBackend(threadsBackend), []);
});

for (const size of [
  { nx: 20, ny: 10, nz: 10 },
  { nx: 40, ny: 20, nz: 20 },
  { nx: 128, ny: 64 },
]) {
  test(`multigrid with threads takes no more than one iteration over plain JavaScript, ${Object.values(size).join(' × ')}`, () => {
    const { g, ke, scale, fixed, f } = cantilever(size);
    const js = solve(g, { scale, ke, fixed, loads: [f], method: 'mg' }),
      th = solve(g, { scale, ke, fixed, loads: [f], method: 'mg', backend: threadsBackend });
    assert.ok(th.iterations <= js.iterations + 1, `${th.iterations} iterations against ${js.iterations}`);
    let most = 0,
      diff = 0;
    for (let i = 0; i < g.dofs; i++) {
      most = Math.max(most, Math.abs(js.u[0][i]));
      diff = Math.max(diff, Math.abs(js.u[0][i] - th.u[0][i]));
    }
    assert.ok(diff / most < 1e-7, `the answers differ by ${(diff / most).toExponential(2)} of the largest movement`);
  });
}

test('backendFor: plain JavaScript for small grids, threads from 8,000 cells in 3D and 50,000 in 2D, whatever the machine', () => {
  assert.equal(backendFor({ nx: 20, ny: 10, nz: 10 }), jsBackend);
  assert.equal(backendFor({ nx: 16, ny: 16, nz: 40 }), threadsBackend);
  assert.equal(backendFor(grid({ nx: 40, ny: 20, nz: 20, h: 1 })), threadsBackend);
  assert.equal(backendFor(grid({ nx: 200, ny: 200, h: 1 })), jsBackend);
  assert.equal(backendFor({ nx: 256, ny: 256 }), threadsBackend);
});

// A solve in a process of its own, with a worker made to fail; then a second solve, on a new pool
const child = (fault) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
const { grid, cellStiffness, solve } = await import('@rulecad/fea');
const { threadsBackend } = await import('@rulecad/fea/threads');
const g = grid({ nx: 32, ny: 16, nz: 16, h: 1 }), fixed = new Uint8Array(g.dofs), f = new Float64Array(g.dofs);
for (let j = 0; j <= 16; j++) for (let k = 0; k <= 16; k++) for (let d = 0; d < 3; d++) fixed[3 * g.node(0, j, k) + d] = 1;
f[3 * g.node(32, 8, 8) + 1] = -1;
const run = () => solve(g, { scale: new Float64Array(g.cells).fill(1), ke: cellStiffness(0.3, 3), fixed, loads: [f], method: 'mg', backend: threadsBackend });
const out = {};
const t = performance.now();
try { run(); out.first = 'no error'; } catch (e) { out.first = { code: e.code, message: e.message }; }
out.seconds = (performance.now() - t) / 1000;
try { out.second = run().iterations; } catch (e) { out.second = e.message; }
console.log(JSON.stringify(out));
process.exit(0);
`,
      ],
      {
        env: { ...process.env, FEA_THREADS: '3', FEA_THREADS_FAULT: fault },
        encoding: 'utf8',
        cwd: new URL('.', import.meta.url),
        timeout: 60_000,
      },
    ),
  );

for (const [fault, said, within] of [
  ['exit', /worker thread 1 of 3 stopped \(exit code 3\), so the solve stopped/, 5],
  ['throw', /worker thread 1 of 3 failed: a fault made for a test/, 5],
  ['silent', /worker thread 1 of 3 stopped answering for 10 s/, 20],
])
  test(
    `a worker that ${fault === 'silent' ? 'goes silent' : `${fault}s`} stops the solve with fea.thread, and the next solve works`,
    { skip: !threaded && 'threads need Node 22' },
    () => {
      const out = child(fault);
      assert.equal(out.first.code, 'fea.thread', JSON.stringify(out.first));
      assert.match(out.first.message, said);
      assert.ok(out.seconds < within, `${out.seconds} s`);
      assert.equal(typeof out.second, 'number', `the second solve: ${out.second}`);
    },
  );
