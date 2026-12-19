// A process that never ends after its work is done (issue #798). On Node 24, process.exit can wait for ever on V8's
// helper threads, when one is compiling as the process exits (nodejs/node#64274): a `cad check` refused a second
// after it started, having loaded Manifold's WASM, and a sandboxed board design that threw at once, just after the
// sandbox had loaded its WASM, each held a test until it was stopped eight minutes on. The sandbox's process and its
// guard now stop themselves outright once their work is sent, and a cad command that fails ends as one that succeeds
// does, when Node has nothing left to do, with process.exit only for work still in hand five seconds on.
// The hang itself comes once in hundreds of runs, on a busy machine, so these tests stand in for it a process whose
// Node ending never ends for certain: a thread of its own blocked reading a pipe that is held open, which Node waits
// for as it exits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { workspace, runCad, remove, object, CAD } from './helpers.mjs';
import { canSandbox } from '../lib/sandbox.mjs';

// A Node script run with its input a pipe held open: { code, signal, ms, said } once it ends, or { stuck: true } if it
// is still running after `most` ms (it is then stopped)
function runHeld(file, most = 20_000) {
  return new Promise((resolve) => {
    const started = Date.now(),
      c = spawn(process.execPath, [file], { stdio: ['pipe', 'ignore', 'pipe'] });
    let said = '';
    c.stderr.on('data', (b) => (said += b));
    const timer = setTimeout(() => {
      c.kill('SIGKILL');
      resolve({ stuck: true, said });
    }, most);
    c.on('exit', (code, signal) => {
      clearTimeout(timer);
      c.stdin.destroy();
      resolve({ code, signal, ms: Date.now() - started, said });
    });
  });
}
// (the thread: it reads the process's input, which the test holds open, so it never returns, and Node waits for it)
const STUCK_THREAD = `const { Worker } = await import('node:worker_threads');
new Worker("require('node:fs').readSync(0, Buffer.alloc(1))", { eval: true }).unref();
await new Promise((r) => setTimeout(r, 300));
`;

test("the sandbox's process.exit stops the process outright, so Node's own ending can't hold it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-exit-'));
  try {
    const held = path.join(dir, 'held.mjs');
    // first, that the stand-in holds a process that ends by Node's own process.exit (else this test shows nothing)
    fs.writeFileSync(held, `${STUCK_THREAD}process.stderr.write('ending\\n');\nprocess.exit(0);\n`);
    const plain = await runHeld(held, 8000);
    assert.ok(plain.stuck, `the stand-in for the hang did not hold the process: ${JSON.stringify(plain)}`);
    // then the sandbox's own: its runner, and a design, end by process.exit, kept by shutProcess
    fs.writeFileSync(
      held,
      `${STUCK_THREAD}(await import(${JSON.stringify(new URL('./lib/sandbox-lock.mjs', CAD).href)})).shutProcess();\nprocess.stderr.write('ending\\n');\nprocess.exit(0);\n`,
    );
    const r = await runHeld(held);
    assert.ok(!r.stuck, `the process did not end: ${r.said}`);
    assert.match(r.said, /ending/);
    assert.ok(r.ms < 15_000, `it took ${r.ms} ms`);
  } finally {
    remove(dir);
  }
});

test('a cad command that fails ends by itself, not by process.exit, and still exits 1 with its message', () => {
  const { ws, done } = workspace({}),
    hooks = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-exit-hook-'));
  try {
    // (a hook that says when process.exit is called, and, asked, keeps the command busy as work still in hand would)
    const hook = path.join(hooks, 'hook.mjs');
    fs.writeFileSync(
      hook,
      `const exit = process.exit;
process.exit = function (code) { process.stderr.write('[process.exit called]\\n'); return exit.call(this, code); };
if (process.env.BUSY) setInterval(() => {}, 1000);
`,
    );
    const r = runCad(ws, ['check', 'nope/nope'], { node: ['--import', pathToFileURL(hook).href] });
    assert.equal(r.status, 1, r.out);
    assert.match(r.stderr, /nope/, 'its message');
    assert.doesNotMatch(r.stderr, /process\.exit called/, 'it ended when it had nothing left to do');
    // work still in hand is let go a few seconds on, the exit still 1
    const t = Date.now(),
      busy = runCad(ws, ['check', 'nope/nope'], {
        env: { BUSY: '1' },
        node: ['--import', pathToFileURL(hook).href],
        timeout: 60_000,
      });
    assert.equal(busy.status, 1, busy.out);
    assert.match(busy.stderr, /process\.exit called/);
    assert.ok(Date.now() - t < 40_000, `it was let go in ${Date.now() - t} ms`);
  } finally {
    done();
    remove(hooks);
  }
});

// An error a design throws where main doesn't return it, from a timer or a promise nobody waited for, ended its
// sandboxed process by Node's own ending for an uncaught error, which can wait for ever as process.exit's can: the
// command then waited the design's whole time limit, an hour (found by the attack round of issue #798). The runner
// now replies with it as the design's error and ends by the stop shutProcess keeps. (Node's own ending says "exit
// code 1", and no line.)
test(
  "an error a design throws outside main is replied as its error, not left to Node's own ending",
  {
    skip: canSandbox() ? false : "this Node has no permission model, so designs don't run sandboxed",
  },
  () => {
    const { ws, done } = workspace();
    try {
      const mm = (value) => ({ value, unit: 'mm', rule: 'A test box' }),
        vars = { variables: { w: mm(10), d: mm(10), h: mm(10) } };
      object(
        ws,
        'p/late',
        vars,
        `export async function main () {\n  setTimeout(() => { throw new Error('thrown from a timer') }, 0)\n  await new Promise((r) => setTimeout(r, 50))\n}\n`,
      );
      object(
        ws,
        'p/stray',
        vars,
        `export async function main () {\n  Promise.reject(new Error('a promise nobody waited for'))\n  await new Promise((r) => setTimeout(r, 50))\n}\n`,
      );
      object(
        ws,
        'p/odd',
        vars,
        `export async function main () {\n  setTimeout(() => { throw new Proxy({}, { get () { throw new Error('no') } }) }, 0)\n  await new Promise((r) => setTimeout(r, 50))\n}\n`,
      );
      const env = { CAD_TRUST: undefined };
      for (const [ref, said] of [
        ['p/late', /thrown from a timer \(projects[\\/]p[\\/]objects[\\/]late\.js:2\)/],
        ['p/stray', /a promise nobody waited for \(projects[\\/]p[\\/]objects[\\/]stray\.js:2\)/],
        ['p/odd', /the design failed with something that is not an error/],
      ]) {
        const r = runCad(ws, ['check', ref], { env });
        assert.equal(r.status, 1, r.out);
        assert.match(r.stderr, said);
        assert.doesNotMatch(r.stderr, /sandbox stopped/, 'the runner replied, rather than leave the end to Node');
        const j = runCad(ws, ['check', ref, '--json'], { env });
        assert.equal(j.status, 1, j.out);
        assert.equal(JSON.parse(j.stdout).error.code, 'design.run', 'refused as the design failing');
      }
    } finally {
      done();
    }
  },
);
