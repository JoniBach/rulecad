// cad's tests that a command leaves no process of its own behind (lib/sandbox.mjs endSandbox, issue #687): the
// design's sandboxed process, the guard that would end it if the command were killed, and each look at its memory
// have all ended by the time the command returns, and none of those helpers sat in the workspace. Windows will not
// move or remove a folder a live process sits in, so a guard that outlived its command by a moment made the removal of
// a workspace fail there at random. Each test here removes its workspace the moment the command has returned, with no
// second try. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { workspace, object, remove, CAD, BOX, PROCESS_LIMIT } from './helpers.mjs';
import { canSandbox } from '../lib/sandbox.mjs';

const skip = canSandbox() ? false : "this Node has no permission model, so designs don't run sandboxed";

// Loaded into the command before it starts (node --import): it notes every process the command starts and, as the
// command exits, writes to the file CAD_TEST_STARTED names each one's program, arguments, working folder and process
// id, and whether the command itself had seen it end by then
const NOTE = `import { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
const started = [];
const spawn = ChildProcess.prototype.spawn;
ChildProcess.prototype.spawn = function (options) {
  const r = spawn.call(this, options);
  started.push({ child: this, file: options.file, args: options.args, cwd: options.cwd ?? null });
  return r;
};
process.on('exit', () => {
  fs.writeFileSync(
    process.env.CAD_TEST_STARTED,
    JSON.stringify({
      pid: process.pid,
      started: started
        .filter(({ child }) => child.pid != null)
        .map(({ child, ...s }) => ({ ...s, pid: child.pid, ended: child.exitCode != null || child.signalCode != null })),
    }),
  );
});
`;

// What a process the command started is: the design's own sandboxed process, the guard, or a helper by its program's
// name (ps, tasklist, footprint: the looks at the design's memory)
const kind = (s) =>
  s.args.some((a) => /sandbox-run\.mjs$/.test(a))
    ? 'design'
    : s.args.some((a) => /sandbox-guard\.mjs$/.test(a))
      ? 'guard'
      : path.basename(s.file);
// What its command line holds, to know it by in the list of processes
const mark = (s) => ({ design: 'sandbox-run.mjs', guard: 'sandbox-guard.mjs' })[kind(s)] ?? kind(s);
const told = (list) => list.map((s) => `${kind(s)} (process ${s.pid}, in ${s.cwd ?? 'the workspace'})`).join(', ');

// Whether a process of this id is running now
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM'; // (there is one, though not this user's)
  }
}

// The processes running now, by process id: each one's parent's process id and its command line
function running() {
  const text =
    process.platform === 'win32'
      ? execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CommandLine)" }',
          ],
          { encoding: 'utf8', maxBuffer: 1 << 26, timeout: PROCESS_LIMIT, killSignal: 'SIGKILL' },
        )
      : execFileSync('ps', ['-A', '-ww', '-o', 'pid=,ppid=,args='], {
          encoding: 'utf8',
          maxBuffer: 1 << 26,
          timeout: PROCESS_LIMIT,
          killSignal: 'SIGKILL',
        });
  return new Map(
    text
      .split(/\r?\n/)
      .map((l) => /^\s*(\d+)\s+(\d+)\s*(.*)$/.exec(l))
      .filter(Boolean)
      .map((m) => [Number(m[1]), { parent: Number(m[2]), line: m[3] }]),
  );
}

// A workspace with one design; `go` runs the command on it (or a script of one's own that builds it), with the note
// above loaded, and checks what the run said. Then, the moment it has returned: the workspace is removed, at the first
// try; the command started the design's process and a guard, and had seen every process it started end; each helper
// sat outside the workspace; and none of their process ids is still running.
function leavesNothing(js, go) {
  const away = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-ended-')); // (the note and what it writes, not in the workspace)
  const { ws, cad } = workspace();
  try {
    const real = fs.realpathSync(ws),
      log = path.join(away, 'started.json'),
      note = path.join(away, 'note.mjs');
    fs.writeFileSync(note, NOTE);
    const mm = (value) => ({ value, unit: 'mm', rule: 'A test box' });
    object(ws, 'p/it', { variables: { w: mm(10), d: mm(10), h: mm(10) } }, js);
    const node = ['--import', pathToFileURL(note).href],
      env = {
        CAD_TEST_STARTED: log,
        CAD_TRUST: undefined, // (sandboxed, whatever the environment the tests run in says)
        CAD_DESIGN_TIMEOUT: undefined,
        CAD_DESIGN_MEMORY: undefined,
      };
    go({ ws, cad: cad.with({ node, env, timeout: 120_000 }), node, env });

    // first what can only be seen at once: which process ids are still there, and whether the folder goes
    const said = JSON.parse(fs.readFileSync(log, 'utf8'));
    const still = said.started.filter((s) => alive(s.pid));
    let refused = null;
    try {
      remove(ws, { wait: 0 });
    } catch (e) {
      refused = e;
    }

    const kinds = said.started.map(kind);
    assert.ok(kinds.includes('design'), `the design ran in a sandboxed process (started: ${kinds.join(', ')})`);
    assert.equal(kinds.filter((k) => k === 'guard').length, 1, `one guard was started (started: ${kinds.join(', ')})`);
    const unseen = said.started.filter((s) => !s.ended);
    assert.deepEqual(unseen, [], `the command returned before it had seen these end: ${told(unseen)}`);
    // a helper never sits in the workspace, so one that did outlive its command (a command killed from outside) holds
    // nothing of it; the design's own process runs there, and is always waited for
    const inside = said.started.filter((s) => {
      if (kind(s) === 'design') return false;
      if (s.cwd == null) return true; // (the command's own working folder: the workspace)
      const rel = path.relative(real, fs.existsSync(s.cwd) ? fs.realpathSync(s.cwd) : path.resolve(s.cwd));
      return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
    });
    assert.deepEqual(inside, [], `these were started with the workspace as their working folder: ${told(inside)}`);
    assert.equal(
      refused,
      null,
      `the workspace could not be removed as soon as the command had returned: ${refused?.message} (started: ${told(said.started)})`,
    );
    // a process id is given to a new process once its own has gone, on Windows within moments: one that is in use
    // counts only where the process of that id is the one that was started (the same program, and on Windows, where a
    // process keeps the id of the one that started it, the same parent)
    const now = still.length ? running() : new Map();
    const left = still.filter((s) => {
      const p = now.get(s.pid);
      return p && p.line.includes(mark(s)) && (process.platform !== 'win32' || p.parent === said.pid);
    });
    assert.deepEqual(left, [], `still running after the command had returned: ${told(left)}`);
    return said.started;
  } finally {
    for (const dir of [ws, away]) remove(dir);
  }
}

test(
  'sandbox ended: a check that passes leaves no process behind, and its workspace can be removed at once',
  { skip },
  () => {
    leavesNothing(BOX, ({ cad }) => {
      const r = cad.run('check', 'p/it');
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /fits the bed/);
    });
  },
);

test('sandbox ended: so does a check of a design the sandbox refuses, which exits on its error', { skip }, () => {
  leavesNothing(`import fs from 'node:fs'\n${BOX}`, ({ cad }) => {
    const r = cad.run('check', 'p/it');
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /designs can't import "node:fs"/);
  });
});

test(
  'sandbox ended: so does a check of a design stopped at its time limit, its memory being looked at',
  { skip },
  () => {
    const started = leavesNothing('export function main () { for (;;) {} }\n', ({ cad }) => {
      const r = cad.with({ env: { CAD_DESIGN_TIMEOUT: '2' } }).run('check', 'p/it', '--json');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.json?.error?.code, 'design.time', r.out);
    });
    // on Linux the memory is read from /proc; elsewhere a program is run for each look, and each is a process to end
    if (process.platform !== 'linux') {
      const looks = started.filter((s) => !['design', 'guard'].includes(kind(s)));
      assert.ok(
        looks.length > 0,
        `a look at the design's memory was started (started: ${started.map(kind).join(', ')})`,
      );
    }
  },
);

test(
  'sandbox ended: so does a script of your own that builds a design with the library and ends by itself',
  { skip },
  () => {
    leavesNothing(BOX, ({ ws, node, env }) => {
      const code = `const { build, locate } = await import(${JSON.stringify(new URL('./lib/design.mjs', CAD).href)});
const built = await build(locate('p/it'));
console.log(JSON.stringify({ built: built != null }));`;
      const r = spawnSync(process.execPath, [...node, '--input-type=module', '-e', code], {
        cwd: ws,
        encoding: 'utf8',
        env: { ...process.env, ...env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json') },
        timeout: 120_000,
      });
      assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
      assert.deepEqual(JSON.parse(r.stdout.trim().split('\n').pop()), { built: true });
    });
  },
);
