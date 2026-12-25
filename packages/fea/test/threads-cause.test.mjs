// A stopped worker's reason is there whenever the main thread reads it (found in the hardening work, issue #336).
// A worker of the threads backend that stops says why in memory it shares with the main thread, which puts it in its
// fea.thread refusal: "worker thread 1 of 3 stopped (exit code 3), so the solve stopped". The worker marked itself
// stopped first and wrote its reason after, so a main thread that looked between the two read nothing and refused
// with a bare "worker thread 1 of 3 stopped" (seen once on CI, on a busy macOS runner: the gap is microseconds wide).
//
// Here the worker is made to take its time between the two (the fault exit-slowly: 0.3 s, against the 0.05 s at which
// the main thread looks), each solve in a process of its own. With one worker the main thread looks on its own clock;
// with three, the two that finish wake it as well.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const skip = Number(process.versions.node.split('.')[0]) < 22 && 'threads need Node 22';

// What a solve on 32 × 16 × 16 cells says, when the first worker of so many stops in this way at its first job
const refusal = (threads, fault) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
import { grid, cellStiffness, solve } from '@rulecad/fea';
import { threadsBackend } from '@rulecad/fea/threads';
const g = grid({ nx: 32, ny: 16, nz: 16, h: 1 }), fixed = new Uint8Array(g.dofs), f = new Float64Array(g.dofs);
for (let j = 0; j <= 16; j++) for (let k = 0; k <= 16; k++) for (let d = 0; d < 3; d++) fixed[3 * g.node(0, j, k) + d] = 1;
f[3 * g.node(32, 8, 8) + 1] = -1;
const out = {};
try {
  solve(g, { scale: new Float64Array(g.cells).fill(1), ke: cellStiffness(0.3, 3), fixed, loads: [f], method: 'mg', backend: threadsBackend });
  out.message = 'no error';
} catch (e) {
  out.code = e.code;
  out.message = e.message;
}
console.log(JSON.stringify(out));
process.exit(0);
`,
      ],
      {
        env: { ...process.env, FEA_THREADS: String(threads), FEA_THREADS_FAULT: fault },
        encoding: 'utf8',
        cwd: new URL('.', import.meta.url),
        timeout: 60_000,
        killSignal: 'SIGKILL',
      },
    ),
  );

for (const threads of [1, 3])
  test(`a worker that takes its time stopping is reported with its reason, FEA_THREADS=${threads}`, { skip }, () => {
    const out = refusal(threads, 'exit-slowly');
    assert.equal(out.code, 'fea.thread', JSON.stringify(out));
    assert.match(
      out.message,
      new RegExp(`worker thread 1 of ${threads} stopped \\(exit code 3\\), so the solve stopped`),
    );
  });
