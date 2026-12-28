// The verdict of the `tests` check (scripts/ci-verdict.mjs): a macOS part GitHub found no runner for does not fail it,
// and says so; a part that ran and failed, on any platform, does. The jobs below have the shape GitHub's API gives
// them: those that never ran are copied from run 46467731298 (2026-11-30), whose macOS parts 2 and 3 were cancelled
// with no runner after about 25 minutes in the queue.
// Then what is run again on main when that is all a run lacks (scripts/ci-rerun.mjs, issue #1008), held to the attempts
// of run 52241872173, a release's, which was run again by hand five times on 28 December 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict, readJobs } from '../scripts/ci-verdict.mjs';
import { again, publishOwed, look, RERUNS, HOURS } from '../scripts/ci-rerun.mjs';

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

// ---------- a run on main that lacks only macOS machines is run again (scripts/ci-rerun.mjs) ----------

const SHA = 'c441f2ee0b69fbed5ab269013c10cff004ab4359';
const REPO = 'JoniBach/rulecad';
/** The six attempts of run 52241872173 as GitHub's API gives them: when each began and ended, and the parts it lacked. */
const ATTEMPTS = [
  ['2026-12-28T06:44:26Z', '2026-12-28T07:17:39Z', [1, 3]],
  ['2026-12-28T07:18:04Z', '2026-12-28T07:40:23Z', [1, 3]],
  ['2026-12-28T07:42:31Z', '2026-12-28T08:08:08Z', [3]],
  ['2026-12-28T08:08:49Z', '2026-12-28T08:24:07Z', [3]],
  ['2026-12-28T08:25:01Z', '2026-12-28T08:40:23Z', [3]],
  ['2026-12-28T08:41:15Z', '2026-12-28T09:02:52Z', []],
];
const release = (attempt, more = {}) => {
  const [run_started_at, updated_at, lacked] = ATTEMPTS[Math.min(attempt, ATTEMPTS.length) - 1];
  return {
    id: 52241872173,
    head_sha: SHA,
    head_branch: 'main',
    event: 'push',
    status: 'completed',
    conclusion: lacked.length ? 'failure' : 'success',
    run_attempt: attempt,
    created_at: ATTEMPTS[0][0],
    run_started_at,
    updated_at,
    display_title: 'Release: @rulecad/model-link 0.9.0',
    head_repository: { full_name: REPO },
    ...more,
  };
};
const rest = () => [...others(), { ...ran('ubuntu', 1), name: 'tests' }, { ...ran('ubuntu', 1), name: 'browser' }];
const jobsOf = (attempt) => [
  ...rest(),
  ...[1, 2, 3].map((p) => (ATTEMPTS[attempt - 1][2].includes(p) ? noRunner('macos', p) : ran('macos', p))),
];

test('a run that lacks only macOS machines is run again, five times at most, and then given up with a word', () => {
  for (const attempt of [1, 2, 3, 4, 5]) {
    const jobs = jobsOf(attempt);
    const d = again(release(attempt), jobs, jobs.length);
    assert.equal(d.act, true, `attempt ${attempt}: ${d.why}`);
    assert.ok(d.why.endsWith(`re-run ${attempt} of 5`), d.why);
  }
  assert.equal(RERUNS, 5, 'the release of 28 December passed on the fifth; CONTRIBUTING.md and the workflow say five');
  const jobs = jobsOf(5);
  for (const attempt of [6, 7, 50]) {
    const d = again(release(5, { run_attempt: attempt }), jobs, jobs.length);
    assert.equal(d.act, false, `attempt ${attempt}`);
    assert.equal(d.gaveUp, true, `attempt ${attempt}`);
  }
});

test('a run is not run again where anything ran and failed, was stopped or was skipped, or a person cancelled it', () => {
  const whole = release(1);
  const lost = [ran('macos', 1), ran('macos', 2), noRunner('macos', 3)];
  assert.equal(again(whole, [...rest(), ...lost], rest().length + 3).act, true, 'as it stands it would be');
  for (const [what, jobs] of [
    ['a macOS part that failed', [...rest(), ran('macos', 1, 'failure'), noRunner('macos', 2), noRunner('macos', 3)]],
    ['a macOS part stopped part way', [...rest(), ran('macos', 1, 'cancelled'), noRunner('macos', 3)]],
    ['a macOS part out of time', [...rest(), ran('macos', 1, 'timed_out'), noRunner('macos', 3)]],
    ['a Linux part that failed', [...rest(), ran('ubuntu', 2, 'failure'), ...lost]],
    ['a job outside the parts that failed', [...rest(), { ...ran('ubuntu', 1, 'failure'), name: 'firmware' }, ...lost]],
    ['a Windows part with no machine', [...rest(), noRunner('windows', 1), ...lost]],
    ['a skipped macOS part', [...rest(), { ...noRunner('macos', 1), conclusion: 'skipped' }, noRunner('macos', 3)]],
    ['a job with no result yet', [...rest(), { ...ran('ubuntu', 1), conclusion: null }, ...lost]],
    ['a macOS part a runner took', [...rest(), { ...noRunner('macos', 1), runner_id: 7 }, noRunner('macos', 3)]],
    ['every job passed', rest()],
    ['no jobs', []],
  ])
    assert.equal(again(whole, jobs, jobs.length).act, false, what);
  const jobs = [...rest(), ...lost];
  assert.equal(again(whole, jobs, jobs.length + 1).act, false, 'a list cut short could hide a failure');
  // A run someone cancelled while its macOS parts waited has the same jobs: GitHub's word for the run tells it apart
  assert.equal(again({ ...whole, conclusion: 'cancelled' }, jobs, jobs.length).act, false, 'cancelled by a person');
  assert.equal(again({ ...whole, status: 'in_progress', conclusion: null }, jobs, jobs.length).act, false, 'running');
});

const publishRun = (created_at, more = {}) => ({
  ...release(1, { id: 9, event: 'workflow_run', conclusion: 'success', display_title: `publish ${SHA}` }),
  created_at,
  ...more,
});

test('publishing is started for a later attempt that passed only when no publish run came by itself', () => {
  const passed = release(6),
    after = Date.parse('2026-12-28T09:13:00Z');
  assert.equal(publishOwed(passed, [], after).act, true);
  // the runs that followed the attempts before it: skipped, one of them written down a moment late
  const skipped = ATTEMPTS.slice(0, 5).map(([, end]) => publishRun(end, { conclusion: 'skipped' }));
  const late = publishRun('2026-12-28T08:41:20Z', { conclusion: 'skipped' });
  assert.equal(publishOwed(passed, [...skipped, late], after).act, true, 'a skipped run published nothing');
  assert.equal(
    publishOwed(passed, [publishRun('2026-12-28T06:00:00Z')], after).act,
    true,
    'one from before does not count',
  );
  const other = publishRun('2026-12-28T09:02:54Z', { display_title: `publish ${'a'.repeat(40)}` });
  assert.equal(publishOwed(passed, [other], after).act, true, "another commit's run does not count");
  for (const conclusion of ['success', 'failure', 'cancelled', null])
    assert.equal(
      publishOwed(passed, [publishRun('2026-12-28T09:02:54Z', { conclusion })], after).act,
      false,
      `one that came (${conclusion}) is left to itself, so this never starts a second`,
    );
  assert.equal(
    publishOwed(passed, [], Date.parse('2026-12-28T09:03:30Z')).act,
    false,
    'its own may still be on its way',
  );
  assert.equal(publishOwed(release(5), [], after).act, false, 'it has not passed');
  assert.equal(publishOwed(release(6, { run_attempt: 1 }), [], after).act, false, 'a first attempt starts its own');
});

/** GitHub stood in for: it answers the lists asked of it and keeps what it was asked to do. */
function github({ tests = [], publish = [], jobs = {}, refuse = () => false }) {
  const asked = [],
    did = [];
  const gh = (args) => {
    const url = args.find((a) => a.startsWith('repos/'));
    if (args.includes('POST')) {
      if (refuse(url)) throw Object.assign(new Error('gh failed'), { stderr: 'This workflow is already running' });
      did.push([url.replace(`repos/${REPO}/actions/`, ''), ...args.slice(args.indexOf(url) + 1)].join(' '));
      return '';
    }
    asked.push(url);
    const of = url.match(/runs\/(\d+)\/attempts\/(\d+)\/jobs/);
    if (of) {
      const all = jobs[of[1]];
      // (two pages, as --paginate prints them)
      return [all.slice(0, 5), all.slice(5)]
        .map((page) => JSON.stringify({ total_count: all.length, jobs: page }))
        .join('\n');
    }
    return (/publish\.yml/.test(url) ? publish : tests).map((r) => JSON.stringify(r)).join('\n');
  };
  return { gh, asked, did };
}

test("a look at main's runs acts on those that need it and no others, and one refusal does not stop it", () => {
  const now = Date.parse('2026-12-28T09:13:00Z');
  const failed = [...rest(), ran('macos', 1, 'failure'), noRunner('macos', 3)];
  const world = {
    tests: [
      release(1, { id: 1 }),
      release(1, { id: 2 }), // something failed in it
      release(6, { id: 3 }), // passed on a later attempt
      release(1, { id: 4, conclusion: 'success' }),
      release(1, { id: 5, status: 'in_progress', conclusion: null }),
      release(5, { id: 6, run_attempt: 6 }), // given up
      release(1, { id: 7, event: 'pull_request' }), // a fork's branch called main
      release(1, { id: 8, head_repository: { full_name: 'someone/rulecad' } }),
      release(1, { id: 9 }),
    ],
    jobs: { 1: jobsOf(1), 2: failed, 6: jobsOf(5), 9: jobsOf(3) },
  };
  const said = [];
  const say = (line) => said.push(line);
  const hub = github(world);
  assert.equal(look({ repo: REPO, now, gh: hub.gh, say }), true, said.join('\n'));
  assert.deepEqual(hub.did, [
    'runs/1/rerun-failed-jobs',
    `workflows/publish.yml/dispatches -f ref=main -f inputs[sha]=${SHA}`,
    'runs/9/rerun-failed-jobs',
  ]);
  const listed = hub.asked.find((u) => /test\.yml/.test(u));
  assert.match(
    listed,
    /\?event=push&branch=main&created=%3E%3D2026-12-27T09:13:00Z&/,
    `pushes to main, ${HOURS} hours`,
  );
  assert.equal(said.filter((l) => l.startsWith('::warning')).length, 1, 'giving up is said once a look');
  assert.ok(said.some((l) => l.startsWith('::warning title=macOS not tested::test run 6 ')));

  const dry = github(world);
  look({ repo: REPO, now, gh: dry.gh, say, dryRun: true });
  assert.deepEqual(dry.did, [], '--dry-run asks GitHub for nothing but lists');

  // someone chose "Re-run failed jobs" on run 1 a moment earlier
  const busy = github({ ...world, refuse: (url) => /runs\/1\//.test(url) });
  assert.equal(look({ repo: REPO, now, gh: busy.gh, say }), false, 'the look fails, so that it shows');
  assert.equal(busy.did.length, 2, 'and the others are still run again');
  assert.ok(said.includes('::error::test run 1 (c441f2ee, attempt 1): This workflow is already running'));
});

test('a look starts one publish run at most, the oldest commit first, and none while another is under way', () => {
  // publish.yml has one queue, in which GitHub keeps one run waiting and cancels it when another arrives: three started
  // at once would lose the second, which could be the release's
  const now = Date.parse('2026-12-28T09:13:00Z');
  const passed = (letter, created_at) => release(6, { id: letter, head_sha: letter.repeat(40), created_at });
  // newest first, as GitHub lists them
  const tests = [
    passed('c', '2026-12-28T06:46:00Z'),
    passed('b', '2026-12-28T06:45:00Z'),
    passed('a', '2026-12-28T06:44:00Z'),
  ];
  const start = (letter) => `workflows/publish.yml/dispatches -f ref=main -f inputs[sha]=${letter.repeat(40)}`;
  const publish = [];
  const next = () => {
    const hub = github({ tests, publish });
    assert.equal(look({ repo: REPO, now, gh: hub.gh, say: () => {} }), true);
    return hub.did;
  };
  for (const letter of ['a', 'b', 'c']) {
    assert.deepEqual(next(), [start(letter)], `one look, one publish run: ${letter}`);
    const its = publishRun('2026-12-28T09:12:00Z', { display_title: `publish ${letter.repeat(40)}` });
    for (const status of ['queued', 'in_progress', 'waiting', 'pending']) {
      publish[0] = { ...its, status, conclusion: null };
      assert.deepEqual(next(), [], `none while the one for ${letter} is ${status}`);
    }
    // it has ended: keep it, behind the place the next one takes
    publish.splice(0, 1, its, its);
  }
  assert.deepEqual(next(), [], 'every commit has had its own');
});
