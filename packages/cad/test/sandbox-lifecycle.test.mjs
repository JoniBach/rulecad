// cad's tests of how a design's sandboxed process starts and stops (lib/sandbox.mjs runSandboxed, lib/sandbox-guard.mjs)
// and of the lowest Node the command runs on (lib/node-version.mjs): a command killed from outside leaves no design
// running, a sandbox that dies before it reads its work is a design.sandbox refusal rather than Node's stack trace, and
// on too old a Node the command says so in one line. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { workspace, object, CAD, BIN, PROCESS_LIMIT } from './helpers.mjs';
import { canSandbox } from '../lib/sandbox.mjs';
import { nodeTooOld, nodeFloor } from '../lib/node-version.mjs';

const skip = canSandbox() ? false : "this Node has no permission model, so designs don't run sandboxed";

// The sandboxed processes running a design of the workspace `tag` names (its folder's name, in the paths the sandbox
// may read, which are on its command line), by process id
function sandboxesOf(tag) {
  const lines =
    process.platform === 'win32'
      ? execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }',
          ],
          { encoding: 'utf8', maxBuffer: 1 << 26, timeout: PROCESS_LIMIT, killSignal: 'SIGKILL' },
        )
      : execFileSync('ps', ['-A', '-ww', '-o', 'pid=,args='], {
          encoding: 'utf8',
          maxBuffer: 1 << 26,
          timeout: PROCESS_LIMIT,
          killSignal: 'SIGKILL',
        });
  return lines
    .split(/\r?\n/)
    .filter((l) => l.includes(tag) && l.includes('sandbox-run.mjs'))
    .map((l) => Number(l.trim().split(/\s+/)[0]))
    .filter((pid) => pid && pid !== process.pid);
}

// Wait, up to ms, for what `until` gives to be true; gives the last thing it gave
async function waitFor(until, ms) {
  const end = Date.now() + ms;
  for (;;) {
    const got = until();
    if (got || Date.now() > end) return got;
    await sleep(250);
  }
}

test(
  'sandbox lifecycle: a design that loops for ever stops when the command running it is killed',
  { skip },
  async () => {
    const { ws, cad, done } = workspace();
    const tag = path.basename(ws);
    let running = [];
    object(ws, 'p/loop', { variables: {} }, 'export function main () { for (;;) {} }\n');
    const command = cad.with({ env: { CAD_DESIGN_TIMEOUT: '600' } }).start('check', 'p/loop', '--json');
    try {
      running = await waitFor(() => {
        const pids = sandboxesOf(tag);
        return pids.length ? pids : null;
      }, 60_000);
      assert.ok(running?.length, 'the design never started in its sandbox');
      assert.equal(command.exitCode, null, 'the command was still running');
      // killed from outside, as a closed terminal or a stopped CI job kills it: nothing of it can run on the way out
      command.kill('SIGKILL');
      const left = await waitFor(() => (sandboxesOf(tag).length ? null : []), 10_000);
      assert.deepEqual(
        left,
        [],
        `the design's sandbox (process ${running.join(', ')}) was still running 10 s after the command was killed`,
      );
    } finally {
      command.kill('SIGKILL');
      for (const pid of [...running, ...sandboxesOf(tag)]) {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {
          // (it has ended)
        }
      }
      done();
    }
  },
);

test('sandbox lifecycle: a sandbox that ends before it reads its work is a design.sandbox refusal', { skip }, () => {
  const { ws, done } = workspace();
  try {
    object(ws, 'p/box', { variables: {} }, 'export function main () { return [] }\n');
    // a runner that ends at once, as the sandbox does on a Node it can't start on: the request (made long here, so it
    // can't all wait in the pipe) is still being written when it ends
    const stub = path.join(ws, 'projects', 'p', 'stub.mjs');
    fs.writeFileSync(stub, "process.stderr.write('the sandbox could not start\\n');\nprocess.exit(3);\n");
    const runner = fs.realpathSync(stub); // (where it really is: the sandbox may read the project by its real path)
    const js = path.join(ws, 'projects', 'p', 'objects', 'box.js');
    const code = `import { runSandboxed } from ${JSON.stringify(new URL('./lib/sandbox.mjs', CAD).href)};
try {
  await runSandboxed({ d: { js: ${JSON.stringify(js)} }, values: { pad: 'x'.repeat(1 << 22) }, meta: {}, runner: ${JSON.stringify(runner)} });
  console.log(JSON.stringify({ resolved: true }));
} catch (e) {
  console.log(JSON.stringify({ code: e.code, message: e.message }));
}`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd: ws,
      encoding: 'utf8',
      env: { ...process.env, CAD_TRUST: undefined, CAD_TRUSTED: path.join(ws, '.trusted.json') },
      timeout: 60_000,
    });
    assert.equal(r.status, 0, `the command stopped on an error it didn't catch:\n${r.stdout}${r.stderr}`);
    const said = JSON.parse(r.stdout.trim().split('\n').pop());
    assert.equal(said.code, 'design.sandbox', r.stdout);
    assert.match(said.message, /sandbox stopped \(exit code 3\)/);
    assert.match(said.message, /the sandbox could not start/, 'what it printed');
    assert.doesNotMatch(r.stderr, /EPIPE|\n\s+at /, 'no stack trace');
  } finally {
    done();
  }
});

test('node version: below the floor in package.json, cad says so in one plain line and exits 1', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', CAD), 'utf8'));
  assert.equal(pkg.engines.node, '>=22.13', 'the floor this test was written for');
  assert.deepEqual(nodeFloor(), [22, 13, 0]);
  assert.equal(nodeTooOld('22.13.0'), null);
  assert.equal(nodeTooOld('22.20.1'), null);
  assert.equal(nodeTooOld('24.0.0'), null);
  assert.equal(nodeTooOld('v25.1.0'), null);
  assert.equal(nodeTooOld(process.versions.node), null, 'the Node running these tests');
  for (const old of ['22.12.0', '22.0.0', '20.18.1', '18.20.4'])
    assert.match(
      nodeTooOld(old),
      new RegExp(`^cad needs Node 22\\.13 or later; this is Node ${old.replaceAll('.', '\\.')}\\.`),
    );
  // the check itself, fed an older version: one line on stderr, nothing on stdout, exit status 1
  const r = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { checkNode } from ${JSON.stringify(new URL('./lib/node-version.mjs', CAD).href)}; checkNode('22.12.0'); console.log('went on')`,
    ],
    { encoding: 'utf8', timeout: 30_000 },
  );
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, `${nodeTooOld('22.12.0')}\n`);
  assert.equal(r.stderr.split('\n').length, 2, 'one line');
  // and the command checks first, before anything that needs a newer Node loads: the first import of its script
  const command = fs.readFileSync(BIN, 'utf8').replaceAll('\r\n', '\n'); // (a Windows checkout ends its lines in CR LF)
  assert.equal(/^import\s[^\n]*$/m.exec(command)?.[0], "import '../lib/node-version.mjs';");
});
