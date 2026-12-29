// The verdict of the `tests` check (scripts/ci-verdict.mjs): a macOS part GitHub found no runner for does not fail it,
// and says so; a part that ran and failed, on any platform, does. The jobs below have the shape GitHub's API gives
// them: those that never ran are copied from run 46467731298 (2026-11-30), whose macOS parts 2 and 3 were cancelled
// with no runner after about 25 minutes in the queue.
// Then what is run again on main when that is all a run lacks (scripts/ci-rerun.mjs, issue #1008), held to the attempts
// of run 52241872173, a release's, which was run again by hand five times on 28 December 2026. And which of those runs
// are worth the machines (issue #1110), held to what the look of run 52308469872 was given (test/ci-rerun-look.json).
// Then when an issue says that main's tests fail (scripts/ci-red.mjs, issue #1125), held to the lists of the five runs
// in which the fault of pull request #1103 failed on Windows alone, and of others (test/ci-red-runs.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verdict, readJobs } from '../scripts/ci-verdict.mjs';
import { again, dueFrom, publishOwed, look, RERUNS, HOURS } from '../scripts/ci-rerun.mjs';
import { judge, firstFailing, tell, NOT_JUDGED } from '../scripts/ci-red.mjs';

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

/** What a commit has yet to publish when npm has all of it. */
const NONE = { own: [], carried: [], stuck: [] };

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
  const due = () => ({ ...NONE, own: ['@rulecad/model-link@0.9.0'] }); // every run is the release's, not out yet
  const hub = github(world);
  assert.equal(look({ repo: REPO, now, gh: hub.gh, due, say }), true, said.join('\n'));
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
  look({ repo: REPO, now, gh: dry.gh, due, say, dryRun: true });
  assert.deepEqual(dry.did, [], '--dry-run asks GitHub for nothing but lists');

  // someone chose "Re-run failed jobs" on run 1 a moment earlier
  const busy = github({ ...world, refuse: (url) => /runs\/1\//.test(url) });
  assert.equal(look({ repo: REPO, now, gh: busy.gh, due, say }), false, 'the look fails, so that it shows');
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
    const due = (sha) => ({ ...NONE, own: [`@rulecad/${sha[0]}@1.0.0`] });
    assert.equal(look({ repo: REPO, now, gh: hub.gh, due, say: () => {} }), true);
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

// ---------- which of main's runs are worth the machines (issue #1110) ----------

const LOOK = JSON.parse(fs.readFileSync(new URL('./ci-rerun-look.json', import.meta.url), 'utf8'));
const NEWEST = 52305486710,
  BEFORE_IT = 52299349355,
  RELEASE_16 = 52208704990,
  RELEASE_17 = 52241872173;

/** That look again, on what GitHub gave it with some runs changed, and with these versions missing from npm. */
function lookAgain({ missing = [], change = {}, drop = [], jobs = {} } = {}) {
  const tests = LOOK.tests
    .filter((r) => !drop.includes(r.id))
    .map((r) => ({ ...r, head_repository: { full_name: REPO }, ...change[r.id] }));
  const hub = github({ tests, publish: LOOK.publish, jobs: { ...LOOK.jobs, ...jobs } });
  const due = (sha) => ({ ...NONE, own: (LOOK.sets[sha] || []).filter((v) => missing.includes(v)) });
  const said = [];
  const ok = look({ repo: REPO, now: Date.parse(LOOK.now), gh: hub.gh, due, say: (line) => said.push(line) });
  assert.equal(ok, true, said.join('\n'));
  return { did: hub.did, said };
}
const rerunOf = (id) => `runs/${id}/rerun-failed-jobs`;

test('on the list of 28 December that asked for nine old runs, none but the newest commit is run again', () => {
  const lacking = LOOK.tests.filter((r) => LOOK.jobs[r.id]);
  assert.equal(lacking.length, 9);
  for (const r of lacking) {
    const d = again(r, LOOK.jobs[r.id], LOOK.jobs[r.id].length);
    assert.equal(d.act, true, `run ${r.id} lacks only macOS machines, so what holds it back is its age: ${d.why}`);
  }
  // As it was: the newest commit's run was still under way, and every version was on npm
  const then = lookAgain();
  assert.deepEqual(then.did, []);
  assert.equal(then.said.filter((l) => l.includes('left alone: main has a newer commit')).length, 9);
  // The same list before the newest commit was merged: the one before it was the newest, and lacked two parts
  assert.deepEqual(lookAgain({ drop: [NEWEST] }).did, [rerunOf(BEFORE_IT)]);
  // And with the newest one's run ended as the others had
  const ended = { status: 'completed', conclusion: 'failure' };
  const jobs = { [NEWEST]: LOOK.jobs[BEFORE_IT] };
  assert.deepEqual(lookAgain({ change: { [NEWEST]: ended }, jobs }).did, [rerunOf(NEWEST)]);
  // An old commit that has used its tries is no news: no warning for it at every look
  const spent = lookAgain({ change: { [BEFORE_IT]: { run_attempt: RERUNS + 1 } } });
  assert.deepEqual(
    spent.said.filter((l) => l.startsWith('::')),
    [],
  );
});

test('a release not on npm yet is run again at every try it has, though newer commits are tested', () => {
  const its = LOOK.sets[LOOK.tests.find((r) => r.id === RELEASE_17).head_sha];
  assert.ok(its.includes('@rulecad/model-link@0.9.0'));
  // (one version left is enough: the publish run may have stopped part way)
  for (const missing of [its, ['@rulecad/model-link@0.9.0']]) {
    for (const attempt of [1, 2, 3, 4, 5]) {
      const change = { [RELEASE_17]: release(attempt) };
      const { did } = lookAgain({ missing, change, jobs: { [RELEASE_17]: jobsOf(attempt) } });
      assert.deepEqual(did, [rerunOf(RELEASE_17)], `attempt ${attempt}`);
    }
    const change = { [RELEASE_17]: release(5, { run_attempt: 6 }) };
    const spent = lookAgain({ missing, change, jobs: { [RELEASE_17]: jobsOf(5) } });
    assert.deepEqual(spent.did, []);
    assert.ok(
      spent.said.some((l) => l.startsWith(`::warning title=macOS not tested::test run ${RELEASE_17} `)),
      'its tries used, it is given up with a word',
    );
  }
});

test('no publish run is started for a commit whose versions are all on npm, and none is kept waiting by one', () => {
  const start = (id) =>
    `workflows/publish.yml/dispatches -f ref=main -f inputs[sha]=${LOOK.tests.find((r) => r.id === id).head_sha}`;
  // Both releases had passed on a later attempt, and the look could see no publish run that named them
  const none = lookAgain();
  assert.deepEqual(none.did, [], 'run 52308749572 was started so, and had nothing to do');
  assert.equal(none.said.filter((l) => /nothing to publish: npm has every version/.test(l)).length, 2);
  assert.deepEqual(lookAgain({ missing: ['@rulecad/model-link@0.9.0'] }).did, [start(RELEASE_17)]);
  assert.deepEqual(lookAgain({ missing: ['@rulecad/cad@0.22.0', '@rulecad/cad@0.23.0'] }).did, [start(RELEASE_16)]);
});

test('a version lost on the way gets its publish run, which fails and says so, but no macOS machines', () => {
  // An earlier commit set it, npm lacks it, and the package has changed since: publish.yml fails and names it
  const now = Date.parse('2026-12-28T09:13:00Z');
  const due = () => ({ ...NONE, stuck: ['@rulecad/gears@0.3.5'] });
  const said = [];
  const did = (first) => {
    const tests = [release(1, { id: 1, ...first }), release(1, { id: 2, status: 'in_progress', conclusion: null })];
    const hub = github({ tests, jobs: { 1: jobsOf(1) } });
    assert.equal(look({ repo: REPO, now, gh: hub.gh, due, say: (line) => said.push(line) }), true);
    return hub.did;
  };
  assert.deepEqual(did(release(6)), [`workflows/publish.yml/dispatches -f ref=main -f inputs[sha]=${SHA}`]);
  assert.ok(!said.some((l) => l.includes('npm has every version')), said.join('\n'));
  assert.deepEqual(did({}), [], 'no pass of this commit can put that version on npm');
});

test('when it cannot be told what a commit has yet to publish, it is treated as a release', () => {
  const now = Date.parse('2026-12-28T09:13:00Z');
  const tests = [
    release(1, { id: 1, head_sha: 'a'.repeat(40) }),
    release(6, { id: 2, head_sha: 'b'.repeat(40) }),
    release(1, { id: 3, conclusion: 'success', head_sha: 'c'.repeat(40) }),
  ];
  const hub = github({ tests, jobs: { 1: jobsOf(1) } });
  const said = [];
  const due = () => {
    throw new Error('npm did not answer within 60 s');
  };
  assert.equal(look({ repo: REPO, now, gh: hub.gh, due, say: (line) => said.push(line) }), true);
  assert.deepEqual(hub.did, [
    rerunOf(1),
    `workflows/publish.yml/dispatches -f ref=main -f inputs[sha]=${'b'.repeat(40)}`,
  ]);
  assert.ok(said.some((l) => l.startsWith('::warning::what aaaaaaaa has yet to publish') && l.includes('60 s')));
});

test('a release whose own run can never pass is left to the oldest later commit that can publish it, one at a time', () => {
  const now = Date.parse('2026-12-28T09:13:00Z');
  const V = '@rulecad/gears@0.3.5';
  const IDS = 'rxbcn';
  const at = (letter, minute, more = {}) =>
    release(1, {
      id: IDS.indexOf(letter) + 1,
      head_sha: letter.repeat(40),
      created_at: `2026-12-28T06:${minute}:00Z`,
      ...more,
    });
  const due = (sha) => ({ r: { ...NONE, own: [V] }, x: { ...NONE, stuck: [V] } })[sha[0]] || { ...NONE, carried: [V] };
  const lost = jobsOf(1);
  const broken = [...rest(), ran('macos', 1, 'failure')];
  const passed = { conclusion: 'success' };
  const going = { status: 'in_progress', conclusion: null };
  const publishOf = (sha, more) =>
    publishRun('2026-12-28T09:02:54Z', { display_title: `publish ${sha.repeat(40)}`, ...more });
  // r (run 1) the release; x changed the package since; b (run 3) and c (run 4) did not; n the newest, under way
  const did = (r, { jobs = lost, publish = [], b = {}, x = {}, refuse = undefined, ok = true } = {}) => {
    const tests = [at('n', 50, going), at('c', 48), at('b', 47, b), at('x', 46, x), at('r', 45, r)];
    const hub = github({ tests, publish, jobs: { 1: jobs, 2: lost, 3: lost, 4: lost }, refuse });
    assert.equal(look({ repo: REPO, now, gh: hub.gh, due, say: () => {} }), ok);
    return hub.did;
  };
  assert.deepEqual(did({}), [rerunOf(1)], 'the release lacks machines: it alone');
  assert.deepEqual(did(going), [], 'its run is under way');
  assert.deepEqual(did(passed, { publish: [publishOf('r', going)] }), [], 'it is being published');
  // It passed two minutes ago, and its publish run is not listed yet: it is on its way, whichever attempt passed
  const justNow = { ...passed, updated_at: '2026-12-28T09:11:00Z' };
  for (const run_attempt of [1, 2])
    assert.deepEqual(did({ ...justNow, run_attempt }), [], `it has only just passed, on attempt ${run_attempt}`);
  const stopped = publishRun('2026-12-28T09:12:00Z', {
    display_title: `publish ${'r'.repeat(40)}`,
    conclusion: 'failure',
  });
  assert.deepEqual(did(justNow, { publish: [stopped] }), [rerunOf(3)], 'its publish run came, and failed at once');
  // Someone chose "Re-run failed jobs" on it a moment earlier: it is under way. Refused for another reason, it is not
  const refused = (stderr) => (url) => {
    if (/runs\/1\//.test(url)) throw Object.assign(new Error('gh failed'), { stderr });
    return false;
  };
  const already = refused('gh: This workflow is already running (HTTP 403)');
  assert.deepEqual(did({}, { refuse: already, ok: false }), []);
  assert.deepEqual(did({}, { refuse: refused('gh: Server Error (HTTP 502)'), ok: false }), [rerunOf(3)]);
  assert.deepEqual(did({}, { jobs: broken }), [rerunOf(3)], 'something failed in it');
  assert.deepEqual(did({}, { jobs: broken, x: going }), [rerunOf(3)], 'nor can x publish it, though under way');
  assert.deepEqual(did({ run_attempt: 6 }), [rerunOf(3)], 'its tries are used');
  assert.deepEqual(did({ conclusion: 'cancelled' }), [rerunOf(3)], 'a person cancelled it');
  for (const conclusion of ['failure', 'cancelled'])
    assert.deepEqual(did(passed, { publish: [publishOf('r', { conclusion })] }), [rerunOf(3)], 'publishing stopped');
  // and when that one can no longer publish it either, the next
  assert.deepEqual(did({}, { jobs: broken, b: going }), []);
  assert.deepEqual(did({}, { jobs: broken, b: { run_attempt: 6 } }), [rerunOf(4)]);
});

test('what a commit has yet to publish is read from its own files and its parent, whatever is checked out', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'ci-rerun-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...a) =>
    execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const pkg = (name, version, more = {}) =>
    write(`packages/${name}/package.json`, JSON.stringify({ name: `@rulecad/${name}`, version, ...more }));
  const commit = (message) => {
    git('add', '.');
    git('commit', '-q', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  pkg('gears', '1.0.0');
  pkg('rules', '1.0.0');
  pkg('inside', '1.0.0', { private: true });
  commit('before');
  pkg('gears', '1.1.0');
  pkg('rules', '1.1.0');
  pkg('inside', '1.1.0', { private: true });
  const released = commit('Release: @rulecad/gears 1.1.0, @rulecad/rules 1.1.0');
  write('notes.md', 'one');
  const after = commit('nothing in a package');
  write('packages/gears/core.mjs', 'export const mended = true;');
  const mended = commit('a fix to gears');
  pkg('fresh', '0.1.0');
  const added = commit('a new package');
  write('notes.md', 'two');
  const later = commit('nothing in a package again');

  const asked = [];
  const npm = (has) => {
    const list = new Set(has);
    return {
      onNpm: (name, version) => {
        asked.push(`${name}@${version}`);
        return list.has(`${name}@${version}`);
      },
      exists: (name) => [...list].some((v) => v.startsWith(`${name}@`)),
      latest: (name) =>
        [...list]
          .filter((v) => v.startsWith(`${name}@`))
          .at(-1)
          ?.split('@')
          .at(-1) ?? null,
    };
  };
  const old = ['@rulecad/gears@1.0.0', '@rulecad/rules@1.0.0'];
  const gears = '@rulecad/gears@1.1.0',
    rules = '@rulecad/rules@1.1.0';
  const due = dueFrom(dir, npm(old));
  assert.deepEqual(due(released), { ...NONE, own: [gears, rules] });
  assert.deepEqual(due(after), { ...NONE, carried: [gears, rules] });
  assert.deepEqual(
    due(mended),
    { own: [], carried: [rules], stuck: [gears] },
    'gears would go out with files its release did not have',
  );
  assert.deepEqual(due(added), { own: ['@rulecad/fresh@0.1.0'], carried: [rules], stuck: [gears] });
  const fresh = '@rulecad/fresh@0.1.0';
  assert.deepEqual(
    due(later),
    { own: [], carried: [rules], stuck: [gears, fresh] },
    'new to npm, set by the one before',
  );
  assert.equal(new Set(asked).size, asked.length, `npm is asked once about each version: ${asked.join(', ')}`);

  assert.deepEqual(dueFrom(dir, npm([...old, gears]))(released), { ...NONE, own: [rules] }, 'published in part');
  const all = dueFrom(dir, npm([...old, gears, rules]));
  for (const sha of [released, after, mended]) assert.deepEqual(all(sha), NONE, 'all on npm');
  // overtaken by a later release: it can never go out
  assert.deepEqual(dueFrom(dir, npm([...old, gears, '@rulecad/rules@1.2.0']))(released), NONE);

  // It never guesses: an npm that knows nothing, one that hangs (asked once, not for every commit), a commit not here
  assert.throws(() => dueFrom(dir, npm([]))(released), /npm knows none of the packages/);
  let questions = 0;
  const hangs = () => {
    questions++;
    throw new Error('npm did not answer within 60 s');
  };
  const hung = dueFrom(dir, { onNpm: hangs, exists: hangs, latest: hangs });
  for (const sha of [released, after]) assert.throws(() => hung(sha), /did not answer/);
  assert.equal(questions, 1);
  assert.throws(() => due('f'.repeat(40)));
});

// ---------- an issue says when main's own tests fail (scripts/ci-red.mjs, issue #1125) ----------

const RED = JSON.parse(fs.readFileSync(new URL('./ci-red-runs.json', import.meta.url), 'utf8'));
const BROKE = 52317675236, // the run of pull request #1103's merge, its fault on Windows alone
  MENDED = 52407525206, // the run of the merge that mended it
  DROPPED = 52272860845, // a run that lacked only macOS machines
  LIMIT = 51370343386, // a quick job stopped at its time limit, and a Windows part that failed
  BOTH = 51077511963, // failed on Linux and Windows
  STOPPED = 51826414576; // a person cancelled it
const names = (jobs) => jobs.map((j) => j.name);
const windows = (part) => `test (windows-latest, 24, part ${part} of 3)`;

test("main's run is judged from its jobs: what truly failed, and never a macOS part that got no machine", () => {
  const of = (id) => judge(RED.jobs[`${id}/1`]);
  const broke = of(BROKE);
  assert.deepEqual([broke.others, broke.mac, names(broke.failed)], ['fail', null, [windows(2)]]);
  const dropped = of(DROPPED);
  assert.deepEqual([dropped.others, dropped.mac, dropped.failed], ['pass', null, []], 'no test failed');
  // GitHub calls this run cancelled, as it does one a person stopped: here the tests job ran, so nobody did
  const limit = of(LIMIT);
  assert.deepEqual([limit.others, limit.mac, names(limit.failed)], ['fail', null, ['quick', windows(2)]]);
  const both = of(BOTH);
  assert.equal(both.others, 'fail');
  assert.deepEqual(names(both.failed), [
    'test (ubuntu-latest, 24, part 1 of 3)',
    'test (ubuntu-latest, 22.13.0, part 1 of 3)',
    windows(1),
  ]);
  const stopped = of(STOPPED);
  assert.deepEqual([stopped.others, stopped.mac, stopped.failed], [null, null, []], 'a person cancelled it: no word');

  const macs = (...jobs) => judge([...rest(), ...jobs]);
  assert.deepEqual(macs(ran('macos', 1), ran('macos', 2)), { others: 'pass', mac: 'pass', failed: [] });
  const mac = macs(ran('macos', 1, 'failure'), noRunner('macos', 2));
  assert.deepEqual(
    [mac.others, mac.mac, names(mac.failed)],
    ['pass', 'fail', ['test (macos-latest, 24, part 1 of 3)']],
  );
  // the tests job says only that another failed; alone, the fault is its own
  const tests = { ...ran('ubuntu', 1, 'failure'), name: 'tests' };
  const beside = judge([...others(), ran('macos', 1, 'failure'), tests]);
  assert.deepEqual([beside.others, beside.mac, beside.failed.length], ['pass', 'fail', 1]);
  assert.deepEqual(names(judge([...others(), ran('macos', 1), tests]).failed), ['tests']);
  assert.equal(judge([...others(), { ...ran('ubuntu', 1), conclusion: null }]).others, null, 'not finished');
  // a job that ran out of time failed; one its own `if` left out holds nothing up
  assert.deepEqual(names(macs({ ...ran('windows', 1, 'timed_out') }).failed), [windows(1)]);
  assert.equal(macs({ ...ran('ubuntu', 1, 'skipped'), name: 'sizes' }).others, 'pass');
  // test.yml lets dimensions fail without failing the run, so it says nothing here, whatever became of it
  for (const conclusion of ['failure', 'cancelled', null]) {
    const beside = [...RED.jobs[`${DROPPED}/1`].filter((j) => j.name !== NOT_JUDGED)];
    assert.ok(beside.length < RED.jobs[`${DROPPED}/1`].length);
    const said = judge([...beside, { ...ran('ubuntu', 1, conclusion), name: NOT_JUDGED }]);
    assert.deepEqual([said.others, said.mac, said.failed], ['pass', null, []], `dimensions: ${conclusion}`);
  }
  assert.deepEqual(judge([]), { others: null, mac: null, failed: [] });
});

test("the first failing test is read from a job's log, past a test marked todo, whose failure fails nothing", () => {
  const jobs = Object.fromEntries(
    Object.values(RED.jobs)
      .flat()
      .map((j) => [j.id, j.name]),
  );
  const first = Object.fromEntries(Object.entries(RED.logs).map(([id, log]) => [jobs[id], firstFailing(log)]));
  assert.deepEqual(first, {
    [windows(2)]: {
      at: 'packages/cad/test/check-project-file.test.mjs:29',
      name: 'cad check fails a misspelt key of project.json for an object and an assembly, naming the file, the key and the one meant',
    },
    'test (ubuntu-latest, 22.13.0, part 1 of 3)': {
      at: 'test/codes.test.mjs:14',
      name: 'every package that gives codes registers each, with a meaning and a fix, and the documents are current',
    },
    [windows(1)]: {
      at: 'test/codes.test.mjs:14',
      name: 'every package that gives codes registers each, with a meaning and a fix, and the documents are current',
    },
  });
  assert.equal(firstFailing('2026-12-23T15:44:52.9024124Z ##[error]The operation was canceled.'), null);
});

/** GitHub as it stood at some moments: the runs and attempts ended by then, and the issues opened so far. */
function standing({ runs = RED.runs, jobs = RED.jobs, logs = RED.logs, issues = [] } = {}) {
  const did = [];
  const world = { ended: runs.map((r) => [r.id, r.run_attempt]), issues, did, asked: [] };
  world.gh = (args) => {
    const url = args.find((a) => a.startsWith('repos/')).replace(`repos/${REPO}/`, '');
    const field = (name) => args[args.findIndex((a) => a.startsWith(`${name}=`))]?.slice(name.length + 1);
    if (args.includes('--method')) {
      did.push(`${args[args.indexOf('--method') + 1]} ${url}`);
      if (url === 'issues')
        issues.push({
          number: 2000 + issues.length,
          state: 'open',
          user: { login: 'github-actions[bot]' },
          title: field('title'),
          body: field('body'),
        });
      const its = issues.find((i) => url === `issues/${i.number}`);
      if (its) its.state = field('state');
      const comment = issues.find((i) => url === `issues/${i.number}/comments`);
      if (comment) comment.last = field('body');
      return '';
    }
    world.asked.push(url);
    const every = args.includes('--paginate');
    const log = /^actions\/jobs\/(\d+)\/logs$/.exec(url);
    if (log) {
      if (!logs[log[1]]) throw Object.assign(new Error('gh failed'), { stderr: 'gh: HTTP 404' });
      return logs[log[1]];
    }
    const of = /^actions\/runs\/(\d+)\/attempts\/(\d+)\/jobs/.exec(url);
    if (of) {
      const all = jobs[`${of[1]}/${of[2]}`];
      return [all.slice(0, 9), all.slice(9)]
        .slice(0, every ? 2 : 1)
        .map((p) => JSON.stringify({ total_count: all.length, jobs: p }))
        .join('\n');
    }
    const size = Number(/per_page=(\d+)/.exec(url)[1]);
    if (url.startsWith('issues?'))
      return issues
        .filter((i) => i.state === 'open')
        .slice(0, every ? undefined : size)
        .map((i) => JSON.stringify(i))
        .join('\n');
    const seen = runs.flatMap((r) => {
      const attempts = world.ended.filter(([id]) => id === r.id).map(([, a]) => a);
      if (!attempts.length) return [];
      const last = Math.max(...attempts);
      return [{ ...r, run_attempt: last, conclusion: last === r.run_attempt ? r.conclusion : 'failure' }];
    });
    return seen
      .reverse()
      .slice(0, size)
      .map((r) => JSON.stringify(r))
      .join('\n');
  };
  world.look = (more = {}) => {
    did.length = 0;
    tell({ repo: REPO, gh: world.gh, say: () => {}, ...more });
    return [...did];
  };
  return world;
}

test('the five runs of 28 December open one issue at the first, add nothing to it, and close it at the mend', () => {
  const at = standing();
  at.ended = [];
  const steps = RED.ends.map(([id, attempt]) => {
    at.ended.push([id, attempt]);
    return [id, attempt, at.look().join(', ')];
  });
  assert.deepEqual(steps, [
    [52305486710, 1, ''], // it lacked a macOS machine
    [52305486710, 2, ''], // it passed
    [BROKE, 1, 'POST issues'],
    [52326904989, 1, ''],
    [52365886830, 1, ''], // (the fault had moved to another part of the tests)
    [52377039655, 1, ''],
    [52388375421, 1, ''],
    [MENDED, 1, 'PATCH issues/2000, POST issues/2000/comments'], // (it lacked a macOS machine: that alone holds nothing up)
    [MENDED, 2, ''],
  ]);
  assert.equal(at.issues.length, 1);
  const [{ title, body, state, last }] = at.issues;
  assert.equal(state, 'closed');
  assert.equal(title, `main's tests fail: ${windows(2)}`);
  for (const part of [
    '6ab9c718fed8bf88ecba86d8c9fdad920c59d4fd', // the commit
    `actions/runs/${BROKE}`,
    windows(2),
    'Run npm test -- --shard 2/3', // the step
    'packages/cad/test/check-project-file.test.mjs:29',
    'cad check fails a misspelt key of project.json',
  ])
    assert.ok(body.includes(part), `the issue names ${part}:\n${body}`);
  assert.doesNotMatch(body, /macos-latest/, 'and no part that only lacked a machine');
  for (const text of [body, last])
    assert.match(text.split('\n').at(-1), /workflow.*ci-red\.yml/, 'its last line says who wrote it');
  // It says so of macOS, which the run that closed it had no machine for, and where macOS did pass
  assert.match(last, new RegExp(`actions/runs/${MENDED}\\).*macOS last passed in .*actions/runs/52305486710\\)`));
  // closed by a run in which macOS passed too, it has nothing to add
  const whole = standing({ issues: [{ ...at.issues[0], state: 'open' }] });
  assert.equal(whole.look().length, 2);
  assert.match(whole.issues[0].last, new RegExp(`actions/runs/${MENDED}`));
  assert.doesNotMatch(whole.issues[0].last, /macOS/);
});

test('a run that lacked only macOS machines, or that a person cancelled, opens no issue', () => {
  for (const id of [DROPPED, STOPPED]) {
    const its = { ...RED.others.find((r) => r.id === id), run_attempt: 1 };
    assert.deepEqual(standing({ runs: [RED.runs[0], its] }).look(), [], its.conclusion);
  }
  const limit = standing({ runs: [RED.others.find((r) => r.id === LIMIT)] });
  assert.deepEqual(
    limit.look(),
    ['POST issues'],
    'one stopped at its time limit does, though GitHub calls it cancelled',
  );
  assert.match(limit.issues[0].body, /could not be read/, 'and with no log to read it still says which jobs');
});

test("an issue stays open until the platform that failed passes: a newer run without macOS machines doesn't show it", () => {
  const runOf = (id, conclusion) => release(1, { id, conclusion, created_at: `2026-12-28T0${id}:00:00Z` });
  const macFailed = [...rest(), ran('macos', 1, 'failure'), ran('macos', 2)],
    macDropped = [...rest(), noRunner('macos', 1), ran('macos', 2)];
  const jobs = { '1/1': macFailed, '2/1': macDropped, '2/2': [...rest(), ran('macos', 1), ran('macos', 2)] };
  const runs = [runOf(1, 'failure')];
  const at = standing({ runs, jobs });
  assert.deepEqual(at.look(), ['POST issues']);
  runs.push(runOf(2, 'failure'));
  at.ended.push([2, 1]);
  assert.deepEqual(at.look(), [], 'macOS was not tested since');
  // with no issue there, one is opened for macOS alone: what else failed in commit 1 has passed in commit 2
  const later = standing({ runs, jobs: { ...jobs, '1/1': [...macFailed, { ...ran('windows', 1, 'failure') }] } });
  later.ended = [...at.ended];
  assert.deepEqual(later.look(), ['POST issues']);
  assert.match(later.issues[0].body, /macos-latest/);
  assert.doesNotMatch(later.issues[0].body, /windows-latest/);
  // its missing part is under way again: the attempt before it still says nothing of macOS, and commit 1 does
  jobs['2/2'].at(-2).conclusion = null;
  runs[1].run_attempt = 2;
  at.ended.push([2, 2]);
  runs[1].conclusion = null;
  assert.deepEqual(at.look(), []);
  runs[1].conclusion = 'success';
  assert.equal(at.look().length, 2, 'macOS passed: closed');
});

test('an issue about macOS stays open when none of the runs read tells of macOS, however many there are', () => {
  const macFailed = [...rest(), ran('macos', 1, 'failure'), ran('macos', 2)];
  const runs = Array.from({ length: 31 }, (_, i) =>
    release(1, { id: i + 1, conclusion: 'failure', created_at: new Date(Date.UTC(2026, 11, 25, i)).toISOString() }),
  );
  const jobs = Object.fromEntries(runs.map((r) => [`${r.id}/1`, r.id === 1 ? macFailed : RED.jobs[`${DROPPED}/1`]]));
  const at = standing({ runs, jobs });
  at.ended = [[1, 1]];
  assert.deepEqual(at.look(), ['POST issues']);
  at.ended = runs.map((r) => [r.id, 1]);
  assert.deepEqual(at.look(), [], 'the run that failed is no longer among those read, and macOS has not passed');
  // nor does a list in which every run was cancelled say anything
  const its = { ...RED.others.find((r) => r.id === STOPPED), run_attempt: 1 };
  assert.deepEqual(standing({ runs: [its], issues: at.issues }).look(), []);
  // nor one in which macOS passed and the rest has not ended
  const half = [...others().map((j) => ({ ...j, conclusion: null })), ran('macos', 1)];
  assert.deepEqual(standing({ runs: [runs[0]], jobs: { '1/1': half }, issues: at.issues }).look(), []);
  assert.equal(at.issues[0].state, 'open');
});

test('a job that failed is told while its run is still under way, when another run of main ends', () => {
  // As at 15:08:52 on 28 December: an older run's second attempt ended, and part 2 on Windows had failed at 15:00:10
  const full = RED.jobs[`${BROKE}/1`];
  const under = full
    .filter((j) => j.name !== 'tests')
    .map((j) => (/macos|windows.*part 1/.test(j.name) ? { ...j, conclusion: null, steps: [] } : j));
  const runs = [RED.runs[0], { ...RED.runs[1], status: 'in_progress', conclusion: null }];
  const jobs = { ...RED.jobs, [`${BROKE}/1`]: under };
  const at = standing({ runs, jobs });
  assert.deepEqual(at.look(), ['POST issues']);
  assert.equal(at.issues[0].title, `main's tests fail: ${windows(2)}`);
  assert.match(at.issues[0].body, /check-project-file\.test\.mjs:29/);
  assert.match(at.issues[0].body, /The jobs that had failed when this was written:/, 'more may fail yet');
  jobs[`${BROKE}/1`] = full;
  Object.assign(runs[1], { status: 'completed', conclusion: 'failure' });
  assert.deepEqual(at.look(), [], 'and its own end adds nothing');
});

test('where two runs failed in different ways, the issue names the newest', () => {
  const runs = [1, 2].map((id) =>
    release(1, { id, conclusion: 'failure', html_url: `runs/${id}`, created_at: `2026-12-28T0${id}:00:00Z` }),
  );
  const jobs = {
    '1/1': [...rest(), ran('windows', 1, 'failure'), ran('macos', 1)],
    '2/1': [...others().map((j) => ({ ...j, conclusion: null })), ran('macos', 1, 'failure')],
  };
  const at = standing({ runs, jobs });
  assert.deepEqual(at.look(), ['POST issues']);
  assert.match(at.issues[0].body, /\[test run\]\(runs\/2\)/);
  assert.match(at.issues[0].title, /macos-latest/);
});

test('a second attempt that is still running does not close the issue its first one opened', () => {
  const jobs = {
    ...RED.jobs,
    [`${BROKE}/2`]: RED.jobs[`${BROKE}/1`].map((j) => ({
      ...j,
      conclusion: j.conclusion === 'success' ? 'success' : null,
    })),
  };
  const runs = RED.runs.slice(0, 2).map((r) => ({ ...r }));
  const at = standing({ runs, jobs });
  assert.deepEqual(at.look(), ['POST issues']);
  Object.assign(runs[1], { run_attempt: 2, status: 'in_progress', conclusion: null });
  at.ended.push([BROKE, 2]);
  assert.deepEqual(at.look(), [], "the commit before it passed, which says nothing of this one's fault");
});

test("only main's own runs count, only the workflow's own issue is closed, and names cannot call anyone", () => {
  const [passed, broke] = RED.runs;
  for (const more of [{ event: 'pull_request' }, { head_repository: { full_name: 'someone/rulecad' } }])
    assert.deepEqual(standing({ runs: [passed, { ...broke, ...more }] }).look(), [], JSON.stringify(more));
  const real = standing({ runs: [passed, broke] });
  real.look();
  const { body } = real.issues[0];
  // the same words from anyone else, and an issue of the bot's own about something else
  const lookalikes = [
    { number: 1, state: 'open', user: { login: 'someone' }, body },
    { number: 2, state: 'open', user: { login: 'github-actions[bot]' }, body: 'another matter' },
    { number: 3, state: 'open', user: { login: 'github-actions[bot]' }, body, pull_request: {} },
  ];
  assert.deepEqual(standing({ runs: [passed], issues: structuredClone(lookalikes) }).look(), []);
  assert.deepEqual(standing({ runs: [passed, broke], issues: structuredClone(lookalikes) }).look(), ['POST issues']);
  // its own is found behind a hundred others that are open
  const many = [...Array.from({ length: 100 }, (_, i) => ({ ...lookalikes[1], number: 100 + i })), real.issues[0]];
  assert.deepEqual(standing({ runs: [passed, broke], issues: structuredClone(many) }).look(), []);
  assert.deepEqual(standing({ runs: [passed, broke] }).look({ dryRun: true }), [], '--dry-run writes nothing');

  // a test's name or a commit's title may hold a name GitHub would notify, a number it would link, or markup
  const id = RED.jobs[`${BROKE}/1`].find((j) => j.conclusion === 'failure').id;
  const log = RED.logs[id].replace(/✖ cad check fails/, '✖ ```` @someone @rulecad/cad <!-- fails #12');
  const sly = standing({ runs: [passed, { ...broke, display_title: 'Bump `@types/node` (#7)' }], logs: { [id]: log } });
  sly.look();
  const outside = sly.issues[0].body.replace(/^```\n[^`]*\n```$/m, '').replace(/`[^`\n]*`/g, '');
  assert.doesNotMatch(outside, /@|#\d/, 'all of it is inside code, where GitHub reads none of it');
  assert.match(sly.issues[0].body, /@someone/);

  const cut = standing({ runs: [broke], jobs: { [`${BROKE}/1`]: [] } });
  cut.gh = (
    (gh) => (args) =>
      gh(args).replace('"total_count":0', '"total_count":23')
  )(cut.gh);
  assert.throws(() => cut.look(), /0 of its 23 jobs/, 'a list cut short is not judged');
  assert.deepEqual(cut.did, []);
});
