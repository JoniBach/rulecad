// The time limit on each process cad's tests start (helpers.mjs, issue #798): a process that never ends is stopped,
// and the test fails saying which step it was and what the process had printed, rather than holding its test file
// until CI cancels the job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { runNode, runCad, PROCESS_LIMIT } from './helpers.mjs';

test('runNode stops a process past its limit and fails naming the step, with all it printed', () => {
  const started = Date.now();
  assert.throws(
    () =>
      runNode(
        'a step that waits for ever',
        ['-e', 'console.log("started"); console.error("still here"); setTimeout(() => {}, 3600e3)'],
        { timeout: 1500 },
      ),
    (e) => {
      assert.match(e.message, /^a step that waits for ever: node -e /);
      assert.match(e.message, /ran for more than 1\.5 s, so it was stopped: it may hang/);
      assert.match(e.message, /--- what it printed on stdout ---\nstarted\n/);
      assert.match(e.message, /--- on stderr ---\nstill here\n/);
      return true;
    },
  );
  assert.ok(Date.now() - started < 30_000, 'stopped at its limit');
  assert.throws(() => runNode('a step that fails', ['-e', 'process.exit(3)']), /a step that fails: .*\n[^]*exited 3/);
  assert.equal(runNode('a step that works', ['-e', 'console.log("done")']), 'done\n');
});

test('a run of cad with no limit of its own has the shared one, eight minutes', () => {
  assert.equal(
    PROCESS_LIMIT,
    (Number(process.env.RULECAD_TEST_PROCESS_MINUTES) || (process.env.RULECAD_SLOW_TESTS ? 150 : 8)) * 60_000,
  );
  const r = runCad(os.tmpdir(), ['--version']);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.timeout, PROCESS_LIMIT);
  assert.equal(r.timedOut, false);
  assert.equal(runCad(os.tmpdir(), ['--version'], { timeout: 60_000 }).timeout, 60_000, 'a test may give its own');
});
