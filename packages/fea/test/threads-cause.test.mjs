// A stopped worker's reason is there whenever the main thread reads it (found in the hardening work, issue #336).
// A worker of the threads backend that stops says why in memory it shares with the main thread, which puts it in its
// fea.thread refusal: "worker thread 1 of 3 stopped (exit code 3), so the solve stopped". The worker marked itself
// stopped first and wrote its reason after, so a main thread that looked between the two read nothing and refused
// with a bare "worker thread 1 of 3 stopped" (seen once on CI, on a busy macOS runner: the gap is microseconds wide).
//
// Here the worker is made to take its time between the two (the fault exit-slowly: 0.3 s, against the 0.05 s at which
// the main thread looks), each solve in a process of its own. With one worker the main thread looks on its own clock;
// with three, the two that finish wake it as well.
//
// Beside it, of the same lines: a reason too long for the 512 bytes a worker has for it is cut between characters;
// and a worker that cannot write its reason at all is still marked stopped, and reported at once with no reason.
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

// A script's JSON, in a process of its own, with one worker thread and a 16 × 16 × 16 grid g (over the 4,096 nodes a
// grid is handed to the workers from); said(job) is the script's end: what the job's refusal says
const child = (script, env = {}) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
import threads from 'node:worker_threads';
import { syncBuiltinESMExports } from 'node:module';
import { grid, cellStiffness } from '@rulecad/fea';
import { threadsBackend } from '@rulecad/fea/threads';
const g = grid({ nx: 16, ny: 16, nz: 16, h: 1 }), ke = cellStiffness(0.3, 3), scale = new Float64Array(g.cells).fill(1);
const zeros = () => new Float64Array(g.dofs);
const said = (job) => {
  const out = {};
  try {
    job();
    out.message = 'no error';
  } catch (e) {
    out.code = e.code;
    out.message = e.message;
  }
  console.log(JSON.stringify(out));
  process.exit(0);
};
${script}
`,
      ],
      {
        env: { ...process.env, FEA_THREADS: '1', FEA_THREADS_FAULT: '', ...env },
        encoding: 'utf8',
        cwd: new URL('.', import.meta.url),
        timeout: 60_000,
        killSignal: 'SIGKILL',
      },
    ),
  );

// A reason too long for its 512 bytes is cut between characters, never inside one (it was cut at the byte, and the
// piece of a character left at the end read back as U+FFFD, the mark for bytes that are no text). No worker gives so
// long a reason of itself, so one is made to: the sweep's arrays are changed on their way to the worker (no rows, and
// a long text in place of each node's number), which then fails reading rows[that text], and its error's message, the
// reason, holds the text.
const failing = (text) =>
  child(`
const text = ${JSON.stringify(text)}, post = threads.Worker.prototype.postMessage;
threads.Worker.prototype.postMessage = function (m, ...rest) {
  return post.call(this, m?.order ? { ...m, rows: undefined, order: Array(m.order.length).fill(text) } : m, ...rest);
};
said(() => threadsBackend.operator(g, ke).smooth(scale, new Uint8Array(g.dofs), zeros(), zeros()));
`);
// The reason in a refusal: what is between the worker's name and what became of the solve
const reason = (out) => {
  assert.equal(out.code, 'fea.thread', JSON.stringify(out));
  const [, why] = /^worker thread 1 of 1 (.*), so the solve stopped\. /su.exec(out.message) ?? [];
  assert.ok(why, out.message);
  return why;
};
const bytes = (text) => Buffer.byteLength(text);

test('a reason too long for its 512 bytes is cut between characters', { skip }, () => {
  // "€" is three bytes, so of three texts that begin one byte apart, one fills the 512 bytes and the cut falls inside
  // a character of the other two, one byte in and two bytes in: those end a byte or two short, on a whole "€"
  const lengths = ['', 'x', 'xx'].map((lead) => {
    const why = reason(failing(lead + '€'.repeat(300)));
    assert.match(why, new RegExp(`^failed: [ -~]*'${lead}€+$`), 'the reason ends on a whole character');
    return bytes(why);
  });
  assert.deepEqual(lengths.sort(), [510, 511, 512]);
});

test('a reason of exactly 512 bytes is given whole, and one of 513 loses only its last character', { skip }, () => {
  // What the error says around the text, measured on a short one: "failed: Cannot read ... (reading 'x')"
  const around = bytes(reason(failing('x'))) - 1,
    room = 512 - around,
    fits = 'x'.repeat(room % 3) + '€'.repeat(Math.floor(room / 3));
  assert.equal(bytes(fits), room);
  const whole = reason(failing(fits));
  assert.equal(bytes(whole), 512);
  assert.ok(whole.endsWith(`'${fits}')`), whole);
  const over = reason(failing(`x${fits}`));
  assert.equal(bytes(over), 512);
  assert.ok(over.endsWith(`'x${fits}'`), over);
});

// A worker that stops and cannot write its reason is still marked stopped, and reported at once, with no reason: the
// mark does not wait on the text. With the reason written first and nothing more, a worker that failed writing it was
// never marked, and the solve waited ten seconds for it ("stopped answering for 10 s"). Here the worker is started
// with eight bytes for its reason in place of 512, so writing it fails, and it exits at its first job (the fault exit).
test('a worker that cannot write its reason is still reported at once, with no reason', { skip }, () => {
  const out = child(
    `
threads.Worker = class extends threads.Worker {
  constructor(file, options) {
    const cause = new Uint8Array(new SharedArrayBuffer(8));
    super(file, { ...options, workerData: { ...options.workerData, cause } });
  }
};
syncBuiltinESMExports(); // (so that the backend, which imports Worker by name, starts this one)
said(() => threadsBackend.operator(g, ke).multiply(scale, zeros(), zeros()));
`,
    { FEA_THREADS_FAULT: 'exit' },
  );
  assert.equal(out.code, 'fea.thread', JSON.stringify(out));
  assert.match(out.message, /^worker thread 1 of 1 stopped, so the solve stopped\. /);
});
