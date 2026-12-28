// The time limit on each test file (scripts/test.mjs, issue #798): a file that hangs, blocked in execFileSync on a
// process that never ends, is stopped at its limit with every process under it, and the run fails in seconds, naming
// the file; the other files still give their verdicts. It runs on every platform CI uses, so Windows, where ending a
// process does not end the ones it started, is shown here rather than assumed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fileLimit, descendants, options, watchFiles, MINUTES } from '../scripts/test.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
  }
};

test('a test file that hangs in execFileSync is stopped at its limit, with every process it started, and the run fails naming it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-file-limit-')),
    pids = path.join(dir, 'pids.txt');
  fs.mkdirSync(path.join(dir, 'test'));
  // (the sleeper starts a sleeper of its own that shares its output, as a design's process or a guard might: on
  // Windows ending the first leaves the second, which would hold the run's output open)
  const sleeper = `
    const { spawn } = require('node:child_process');
    const fs = require('node:fs');
    const inner = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 3600e3)'], { stdio: 'inherit' });
    fs.appendFileSync(${JSON.stringify(pids)}, process.pid + '\\n' + inner.pid + '\\n');
    setTimeout(() => {}, 3600e3);
  `;
  fs.writeFileSync(
    path.join(dir, 'test/hang.test.mjs'),
    `import { test } from 'node:test';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
test('a step before the hang', () => {});
test('waits for ever on a process', () => {
  fs.appendFileSync(${JSON.stringify(pids)}, process.pid + '\\n');
  console.log('about to wait on the sleeper');
  execFileSync(process.execPath, ['-e', ${JSON.stringify(sleeper)}], { stdio: 'inherit' });
});
`,
  );
  fs.writeFileSync(
    path.join(dir, 'test/fine.test.mjs'),
    "import { test } from 'node:test';\ntest('a file beside it that passes', () => {});\n",
  );
  const started = Date.now();
  try {
    const r = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts/test.mjs'), '--root', dir, '--file-minutes', '0.05'],
      // (without the test runner's own context, which would send the results to this run instead; and a limit of
      // its own, so that a limit that failed shows here as a failure, not as this test hanging)
      {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, NODE_TEST_CONTEXT: undefined, RULECAD_TEST_FILE_MINUTES: undefined },
        timeout: 120_000,
        killSignal: 'SIGKILL',
      },
    );
    const out = `${r.stdout}\n${r.stderr}`,
      took = (Date.now() - started) / 1000;
    assert.notEqual(r.signal, 'SIGKILL', `the run itself hung, and was stopped after 120 s:\n${out}`);
    assert.equal(r.status, 1, out);
    assert.ok(took < 60, `it failed in ${took} s, a limit of 3 s`);
    // golden message: test.mjs time limit
    assert.match(
      out,
      /test\/hang\.test\.mjs ran for more than 3 seconds, the most one test file may run \(scripts\/test\.mjs\), so it was stopped/,
    );
    assert.match(out, /Stopped at the time limit for one test file, so this run fails: test\/hang\.test\.mjs\./);
    assert.match(out, /✔ a file beside it that passes/, 'the other file gave its verdict');
    // (a file blocked in execFileSync can't send the results of the tests it finished: the note says where it waited)
    assert.match(
      out,
      /It had been waiting [\d.]+ seconds on a process it started \(execFileSync: \S*node\S* -e .*setTimeout.*\), from /,
    );
    assert.match(out, /on a process it started \(execFileSync: .*\), from .*hang\.test\.mjs:8:3/);
    assert.doesNotMatch(out, /fine\.test\.mjs ran for more than/);
    // every process the stopped file started is gone (looked at for a few seconds: ending takes a moment)
    const listed = fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number);
    assert.equal(listed.length, 3, 'the file, the sleeper and the sleeper it started');
    for (let i = 0; i < 50 && listed.some(alive); i++) await new Promise((done) => setTimeout(done, 100));
    assert.deepEqual(listed.filter(alive), [], 'no process the stopped file started is left running');
  } finally {
    if (fs.existsSync(pids))
      for (const pid of fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number))
        try {
          process.kill(pid, 'SIGKILL');
        } catch {
          // (gone, as it should be)
        }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("each file's limit is five times its minutes in the table, at least ten minutes, 160 in the nightly run, or one limit given for all", () => {
  assert.equal(fileLimit('packages/cad/test/board-sandbox.test.mjs'), 10, 'a file of 1.1 minutes: the least');
  assert.equal(fileLimit('a/quick.test.mjs'), 10, 'a file not in the table');
  assert.equal(
    fileLimit('packages/cad/test/sandbox-stages-forged.test.mjs'),
    5 * MINUTES['packages/cad/test/sandbox-stages-forged.test.mjs'],
  );
  assert.equal(fileLimit('packages/cad/test/frame-sizing.test.mjs', { flat: 20 }), 20, 'one limit given for all');
  assert.equal(fileLimit('packages/cad/test/frame-sizing.test.mjs', { flat: 0 }), Infinity, '0: no limit');
  assert.equal(fileLimit('packages/cad/test/examples.test.mjs', { slow: true }), 160, 'the nightly run of the slowest');
  assert.equal(fileLimit('packages/cad/test/examples.test.mjs', { flat: 30, slow: true }), 30);
  // (every file the table times may take more than twice the most it took on CI, 2.5 times its time in the table)
  for (const [f, m] of Object.entries(MINUTES)) assert.ok(fileLimit(f) >= 2 * 2.5 * m, f);
});

test('--file-minutes and RULECAD_TEST_FILE_MINUTES give one limit, and --root another folder of tests', () => {
  assert.equal(options([], {}).fileMinutes, null);
  assert.equal(options(['--file-minutes', '20'], {}).fileMinutes, 20);
  assert.equal(options(['--file-minutes=0.5'], {}).fileMinutes, 0.5);
  assert.equal(options([], { RULECAD_TEST_FILE_MINUTES: '15' }).fileMinutes, 15);
  assert.equal(options(['--file-minutes', '0'], { RULECAD_TEST_FILE_MINUTES: '15' }).fileMinutes, 0, 'the flag wins');
  assert.throws(
    () => options(['--file-minutes', 'soon'], {}),
    /--file-minutes is how many minutes one test file may run, as 20 \(0 for no limit\) \(got "soon"\)/,
  );
  assert.throws(() => options(['--file-minutes'], {}), /got nothing/);
  assert.throws(
    () => options([], { RULECAD_TEST_FILE_MINUTES: '-1' }),
    /RULECAD_TEST_FILE_MINUTES is how many minutes/,
  );
  assert.equal(options(['--root', 'x'], {}).root, path.resolve('x'));
  assert.deepEqual(options(['--shard', '1/3', '--file-minutes', '9', '--test-name-pattern=a'], {}).rest, [
    '--test-name-pattern=a',
  ]);
});

test('the processes under one are found through their parents, however deep', () => {
  const table = /** @type {[number, number][]} */ ([
    [10, 1],
    [11, 10],
    [12, 11],
    [13, 10],
    [20, 1],
    [21, 20],
  ]);
  assert.deepEqual(descendants(10, table).sort(), [11, 12, 13]);
  assert.deepEqual(descendants(12, table), []);
});

test('a file whose process was stopped from outside, its note left behind, is not named as too slow nor its number stopped', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-file-limit-')),
    gone = spawnSync(process.execPath, ['-e', '']).pid;
  try {
    fs.writeFileSync(path.join(dir, `${gone}.json`), JSON.stringify({ file: 'gone.test.mjs', pid: gone, start: 0 }));
    const named = [];
    const unwatch = watchFiles(
      dir,
      () => 0.001,
      (o) => named.push(o.file),
      20,
    );
    await new Promise((done) => setTimeout(done, 300));
    unwatch();
    assert.deepEqual(named, []);
    assert.deepEqual(fs.readdirSync(dir), [], 'its note is taken away');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
