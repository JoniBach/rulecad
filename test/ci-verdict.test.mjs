// The verdict of the `tests` check (scripts/ci-verdict.mjs): a macOS part GitHub found no runner for does not fail it,
// and says so; a part that ran and failed, on any platform, does. The jobs below have the shape GitHub's API gives
// them: those that never ran are copied from run 46467731298 (2026-11-30), whose macOS parts 2 and 3 were cancelled
// with no runner after about 25 minutes in the queue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict, readJobs } from '../scripts/ci-verdict.mjs';

const ran = (os, part, conclusion = 'success') => ({
  name: `test (${os}-latest, 24, part ${part} of 3)`,
  status: 'completed',
  conclusion,
  labels: [`${os}-latest`],
  runner_id: 1000014828,
  runner_name: 'GitHub Actions 1000014828',
  steps: [{ name: 'Set up job', conclusion: 'success' }],
});
const noRunner = (os, part) => ({
  name: `test (${os}-latest, 24, part ${part} of 3)`,
  status: 'completed',
  conclusion: 'cancelled',
  labels: [`${os}-latest`],
  runner_id: 0,
  runner_name: '',
  steps: [],
});
const others = () => [1, 2, 3].flatMap((p) => [ran('ubuntu', p), ran('windows', p)]);
const needs = { quick: 'success', 'the Linux and Windows parts': 'success' };
const run = (jobs, { macOS, ...more } = {}) =>
  verdict(jobs, { prefix: 'test (', needs: { ...needs, ...more }, macos: macOS });

test('every part passed: the check passes and says nothing of macOS', () => {
  const v = run([...others(), ...[1, 2, 3].map((p) => ran('macos', p))]);
  assert.equal(v.ok, true, v.lines.join('\n'));
  assert.equal(v.notice, null);
});

test('no macOS runner for any part: the check passes and says macOS did not run', () => {
  const v = run([...others(), ...[1, 2, 3].map((p) => noRunner('macos', p))], { macOS: 'abandoned' });
  assert.equal(v.ok, true, v.lines.join('\n'));
  assert.equal(v.notice, 'macOS did not run: GitHub had no runner; Linux and Windows passed');
});

test('no macOS runner for some parts: the check passes and names the parts that did not run', () => {
  const v = run([...others(), ran('macos', 1), noRunner('macos', 2), noRunner('macos', 3)], { macOS: 'abandoned' });
  assert.equal(v.ok, true, v.lines.join('\n'));
  assert.equal(
    v.notice,
    'macOS ran in part only: GitHub had no runner for test (macos-latest, 24, part 2 of 3), test (macos-latest, 24, part 3 of 3); Linux and Windows passed',
  );
});

test('the macOS job result GitHub gives a part with no runner (abandoned, as in run 46467731298) passes; others fail', () => {
  const lost = [...others(), ran('macos', 1), noRunner('macos', 2), noRunner('macos', 3)];
  for (const r of ['abandoned', 'cancelled']) assert.equal(run(lost, { macOS: r }).ok, true, r);
  for (const r of ['failure', 'skipped', '']) assert.equal(run(lost, { macOS: r }).ok, false, r || 'empty');
  // macOS judged but no macOS part listed (renamed, say): fail rather than pass on nothing
  assert.equal(run(others(), { macOS: 'success' }).ok, false);
});

test('a macOS part that ran and failed fails the check, even beside parts that had no runner', () => {
  const v = run([...others(), ran('macos', 1, 'failure'), noRunner('macos', 2), noRunner('macos', 3)], {
    macOS: 'failure',
  });
  assert.equal(v.ok, false);
  assert.ok(
    v.lines.some((l) => /part 1 of 3\): failure/.test(l)),
    v.lines.join('\n'),
  );
  // The API's word decides, not only the needs result: a failed part fails the check whatever needs says
  assert.equal(run([...others(), ran('macos', 1, 'failure'), ran('macos', 2), ran('macos', 3)]).ok, false);
});

test('a macOS part cancelled after it started (stopped at its time limit, say) fails the check', () => {
  const v = run([...others(), { ...ran('macos', 1), conclusion: 'cancelled' }, ran('macos', 2), ran('macos', 3)], {
    macOS: 'cancelled',
  });
  assert.equal(v.ok, false, 'it had a runner, so it ran and did not finish');
});

test('Linux or Windows with no runner, a failed part there, or a failed quick job fails the check', () => {
  const mac = [1, 2, 3].map((p) => ran('macos', p));
  assert.equal(run([...others().slice(1), noRunner('ubuntu', 1), ...mac]).ok, false, 'only macOS is excused');
  assert.equal(run([...others().slice(1), ran('ubuntu', 1, 'failure'), ...mac]).ok, false);
  assert.equal(run([...others(), ...mac], { quick: 'failure' }).ok, false);
  assert.equal(run([...others(), ...mac], { 'the Linux and Windows parts': 'cancelled' }).ok, false);
  assert.equal(run([...others(), ...mac], { macOS: 'skipped' }).ok, false, 'macOS skipped means it was never tried');
});

test('the two quick jobs are counted: one that failed, was stopped, was skipped or is not in the run fails the check', () => {
  // The quick files run in two jobs side by side (issue #655), named as .github/workflows/test.yml names them
  const half = (i, conclusion = 'success') => ({ ...ran('ubuntu', 1, conclusion), name: `quick (half ${i} of 2)` });
  const rest = [...others(), ...[1, 2, 3].map((p) => ran('macos', p))];
  const counted = (jobs, counts = { 'quick (': 2 }) => verdict(jobs, { prefix: 'test (', needs, counts });
  const both = counted([half(1), half(2), ...rest]);
  assert.equal(both.ok, true, both.lines.join('\n'));
  assert.ok(both.lines.includes('quick (half 1 of 2): success') && both.lines.includes('quick (half 2 of 2): success'));
  // (needs says "success" throughout: each half's own record decides here)
  for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out', null]) {
    const v = counted([half(1), half(2, conclusion), ...rest]);
    assert.equal(v.ok, false, `half 2 ${conclusion}`);
    assert.ok(v.lines.includes(`quick (half 2 of 2): ${conclusion}`), v.lines.join('\n'));
  }
  for (const i of [1, 2]) {
    const v = counted([half(i), ...rest]);
    assert.equal(v.ok, false, `only half ${i} in the run`);
    assert.ok(
      v.lines.includes('jobs whose names start with "quick (": 1 in this run, and there must be 2'),
      v.lines.join('\n'),
    );
  }
  assert.equal(counted(rest).ok, false, 'neither half in the run');
  assert.equal(counted([half(1), half(2), half(3), ...rest]).ok, false, 'a third the check was not told of');
  // not on macOS, so never excused for want of a runner
  assert.equal(counted([half(1), { ...noRunner('ubuntu', 1), name: 'quick (half 2 of 2)' }, ...rest]).ok, false);
  // nothing counted, nothing asked: as before
  assert.equal(counted(rest, {}).ok, true);
  assert.equal(verdict(rest, { prefix: 'test (', needs }).ok, true);
});

test('no parts found fails the check rather than passing on nothing', () => {
  assert.equal(run([]).ok, false);
  assert.equal(run([{ ...ran('ubuntu', 1), name: 'browser' }]).ok, false);
});

test('the jobs are read from the lines gh api --paginate --jq ".jobs[]" prints', () => {
  const text = [ran('ubuntu', 1), noRunner('macos', 2)].map((j) => JSON.stringify(j)).join('\n') + '\n';
  assert.deepEqual(readJobs(text), [ran('ubuntu', 1), noRunner('macos', 2)]);
  assert.deepEqual(readJobs(JSON.stringify({ jobs: [ran('ubuntu', 1)] })), [ran('ubuntu', 1)]);
});
