// The threads backend's pool of workers (issue #880, Hardening 10.117): the calling thread takes a share of each job,
// where it only waited; the operators the workers keep are let go of by which was used longest ago, not by which came
// first; and V8's gc, which the workers use, no longer reaches other threads that start while the pool does. Each in a
// process of its own, with what is sent to the workers looked at on its way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const skip = Number(process.versions.node.split('.')[0]) < 22 && 'threads need Node 22';

// A script's JSON, run with the backend, 16 × 16 × 16 cells (over the 4,096 nodes a grid is handed over from) and the
// operators handed to the workers, as sent
const child = (script, env = {}) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
import { Worker } from 'node:worker_threads';
import { grid, cellStiffness, jsBackend } from '@rulecad/fea';
import { threadsBackend } from '@rulecad/fea/threads';
const sent = [], post = Worker.prototype.postMessage;
Worker.prototype.postMessage = function (m, ...rest) { if (m?.xs) sent.push(m); return post.call(this, m, ...rest); };
const g = grid({ nx: 16, ny: 16, nz: 16, h: 1 }), ke = cellStiffness(0.3, 3), scale = new Float64Array(g.cells).fill(1);
const x = Float64Array.from({ length: g.dofs }, (_, i) => Math.sin(i));
const out = {};
${script}
console.log(JSON.stringify(out));
process.exit(0);
`,
      ],
      {
        env: { ...process.env, FEA_THREADS: '1', ...env },
        encoding: 'utf8',
        cwd: new URL('.', import.meta.url),
        timeout: 60_000,
        killSignal: 'SIGKILL',
      },
    ),
  );

test('the calling thread does a share of each job itself', { skip }, () => {
  // One worker, which stops at its first job: what is in the product then is the calling thread's own work
  const out = child(
    `
const want = new Float64Array(g.dofs), y = new Float64Array(g.dofs);
jsBackend.operator(g, ke).multiply(scale, x, want);
try { threadsBackend.operator(g, ke).multiply(scale, x, y); } catch (e) { out.code = e.code; }
const got = sent[0].ys, half = 3 * Math.floor(g.nodes / 2);
out.first = got.subarray(0, half).some((v) => v !== 0);
out.second = got.subarray(half).every((v, i) => v === want[half + i]);
`,
    { FEA_THREADS_FAULT: 'exit' },
  );
  assert.equal(out.code, 'fea.thread');
  assert.equal(out.first, false, "the worker's half was not done");
  assert.equal(out.second, true, "the calling thread's half was, and rightly");
});

test('the workers let go of the operator used longest ago', { skip }, () => {
  const out = child(`
const y = new Float64Array(g.dofs), ops = Array.from({ length: 5 }, () => threadsBackend.operator(g, ke));
const use = (i) => ops[i].multiply(scale, x, y);
for (const i of [0, 1, 2, 3, 0, 4]) use(i); // four kept; the first is used again before the fifth comes
out.five = sent.length;
use(0); // still held
out.first = sent.length;
use(1); // the one used longest ago: let go of, so handed over again, and right
out.second = sent.length;
const want = new Float64Array(g.dofs);
jsBackend.operator(g, ke).multiply(scale, x, want);
out.right = y.every((v, i) => v === want[i]);
`);
  assert.deepEqual(out, { five: 5, first: 5, second: 6, right: true });
});

test("V8's gc does not reach another thread that starts while the pool does", { skip }, () => {
  const out = child(
    `
// (started as the pool hands over its first operator, while its workers start)
const others = [], sending = Worker.prototype.postMessage;
Worker.prototype.postMessage = function (...m) {
  while (others.length < 6) others.push(new Worker('require("node:worker_threads").parentPort.postMessage(typeof gc)', { eval: true, execArgv: [] }));
  return sending.apply(this, m);
};
threadsBackend.operator(g, ke).multiply(scale, x, new Float64Array(g.dofs));
const said = Promise.all(others.map((w) => new Promise((done) => w.on('message', done))));
out.others = await said;
const { runInNewContext } = await import('node:vm');
out.after = runInNewContext('typeof gc');
`,
    { FEA_THREADS: '3' },
  );
  assert.deepEqual(out.others, Array(6).fill('undefined'));
  assert.equal(out.after, 'undefined', 'the flag is put back');
});
