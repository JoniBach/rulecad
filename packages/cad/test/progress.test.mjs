// The progress line (lib/progress.mjs, issue #517): a long check says what it is doing on a terminal without being
// asked, --progress shows it anywhere, and output to a pipe or with --json is left as it was. The shared helpers are
// in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, fastened } from './helpers.mjs';
import { progressShown, progressText, progressLine, AUTO_AFTER } from '../lib/progress.mjs';

test('the line shows unasked only for a check, on a terminal, after two seconds, and never with --json', () => {
  const late = AUTO_AFTER + 1;
  assert.equal(progressShown({ auto: true, tty: true, elapsed: late }), true);
  assert.equal(progressShown({ auto: true, tty: true, elapsed: AUTO_AFTER - 1 }), false, 'a quick check stays quiet');
  assert.equal(progressShown({ auto: true, tty: false, elapsed: late }), false, 'piped: unchanged');
  assert.equal(progressShown({ auto: true, tty: true, json: true, elapsed: late }), false, '--json: unchanged');
  assert.equal(progressShown({ auto: false, tty: true, elapsed: late }), false, 'a command that is not a check');
  // --progress: at once, anywhere, as it always was
  assert.equal(progressShown({ flag: true }), true);
  assert.equal(progressShown({ flag: true, json: true, tty: false }), true);
});

test('each stage of a check says what it is doing', () => {
  assert.equal(progressText({ stage: 'build', item: 'base', done: 3 }), 'building base (3)');
  assert.equal(progressText({ stage: 'sweep', joint: 'elbow', step: 4, steps: 24 }), 'sweeping elbow 4/24');
  assert.equal(progressText({ stage: 'overlaps', done: 2, of: 10 }), 'checking overlaps: part 2 of 10');
  assert.equal(progressText({ stage: 'fits', done: 5, of: 7 }), 'checking fits: 5 of 7');
  assert.equal(progressText({ stage: 'gait', done: 6 }), 'checking the gait for clashes: pose 6');
  assert.equal(
    progressText({ stage: 'check', what: 'the loads on the parts (finite elements)' }),
    'checking the loads on the parts (finite elements)',
  );
  assert.equal(progressText({ stage: 'fits', done: 1, of: 2, pose: 'folded' }), 'folded: checking fits: 1 of 2');
  assert.equal(progressText({ stage: 'step', text: 'building base' }), 'building base');
});

test('on a terminal the line is written over as it goes, a few times a second at most, and cleared at the end', () => {
  let clock = 0;
  const written = [],
    stream = { isTTY: true, write: (s) => written.push(s) },
    line = progressLine({ auto: true, stream, now: () => clock });
  line.show({ stage: 'build', item: 'a', done: 1 });
  assert.deepEqual(written, [], 'nothing in the first two seconds');
  clock = AUTO_AFTER + 10;
  line.show({ stage: 'build', item: 'b', done: 2 });
  clock += 10;
  line.show({ stage: 'build', item: 'c', done: 3 }); // (a tenth of a second has not passed: not written)
  line.show({ stage: 'overlaps', done: 1, of: 4 }); // (a new stage is written at once)
  clock += 200;
  line.show({ stage: 'overlaps', done: 2, of: 4 });
  line.end();
  assert.deepEqual(written, [
    '\r\x1b[Kbuilding b (2)',
    '\r\x1b[Kchecking overlaps: part 1 of 4',
    '\r\x1b[Kchecking overlaps: part 2 of 4',
    '\r\x1b[K',
  ]);
  // piped, or with --json: nothing at all, however long it runs
  for (const { tty, json } of [{ tty: false }, { tty: true, json: true }]) {
    const out = [],
      quiet = progressLine({ auto: true, json, stream: { isTTY: tty, write: (s) => out.push(s) }, now: () => clock });
    clock += AUTO_AFTER * 2;
    quiet.show({ stage: 'fits', done: 1, of: 1 });
    quiet.end();
    assert.deepEqual(out, [], JSON.stringify({ tty, json }));
  }
});

test('anything else written while the line is up starts on a clean line, and the next event writes it again', () => {
  let clock = 0;
  const written = [],
    stream = { isTTY: true, write: (s) => written.push(`err:${s}`) },
    stdout = { write: (s) => written.push(`out:${s}`) },
    line = progressLine({ auto: true, stream, others: [stdout], now: () => clock });
  clock = AUTO_AFTER + 1;
  line.show({ stage: 'build', item: 'a', done: 1 });
  stream.write('copied the x1c rule set into rules/x1c.json: yours to keep and edit\n'); // (a note, as console.error)
  stdout.write('a design said this\n'); // (once cleared, nothing more to clear)
  clock += 200;
  line.show({ stage: 'build', item: 'b', done: 2 });
  line.end();
  stream.write('after\n'); // (after the end, written as it is)
  assert.deepEqual(written, [
    'err:\r\x1b[Kbuilding a (1)',
    'err:\r\x1b[K',
    'err:copied the x1c rule set into rules/x1c.json: yours to keep and edit\n',
    'out:a design said this\n',
    'err:\r\x1b[Kbuilding b (2)',
    'err:\r\x1b[K',
    'err:after\n',
  ]);
});

test("cad check --progress says an assembly's overlaps and fits as it checks them; piped without it, nothing", () => {
  const { ws, cad, done } = workspace();
  try {
    fastened(ws).write();
    const first = cad.run('check', 'demo/joint', '--progress');
    assert.equal(first.status, 0, first.out);
    assert.match(first.stderr, /checking overlaps: part 1 of \d+/);
    assert.match(first.stderr, /checking fits: 1 of \d+/);
    // the first check in a workspace says that it is the slow one, and that later ones are kept
    assert.match(first.stderr, /The first check of an assembly builds every part/);
    const again = cad.run('check', 'demo/joint', '--progress');
    assert.doesNotMatch(again.stderr, /The first check of an assembly/, 'said only before the first');
    // piped, as tests and scripts read it: stderr as it was, with no line and no note
    const piped = cad.run('check', 'demo/joint');
    assert.equal(piped.status, 0, piped.out);
    assert.doesNotMatch(piped.stderr, /checking|building|The first check/);
  } finally {
    done();
  }
});
