#!/usr/bin/env node
// Says in an issue that main's own tests fail, and closes it when they pass again (.github/workflows/ci-red.yml, issue
// #1125). A pull request runs only the quick files on Windows and macOS, so a fault that shows there alone, in a slower
// file, is met first by main's run after the merge. Nothing told anyone: the fault of pull request #1103 failed five
// runs of main on 28 December 2026, merged at 14:41 and mended at 23:21.
//
//   node scripts/ci-red.mjs             one look at main's latest test runs (GITHUB_REPOSITORY, GH_TOKEN)
//   node scripts/ci-red.mjs --dry-run   the same look, saying what it would write and writing nothing
//
// A look starts when any test run of main ends, a second attempt's end too, and reads the state of main from GitHub's
// own lists. So nothing is kept between looks: one that fails (a request GitHub refused, say) is made good by the next,
// but only when another test run ends.
//   - A job truly failed when it ran and failed, or was stopped once started (its time limit, say). A macOS part GitHub
//     had no machine for did not fail: scripts/ci-rerun.mjs runs it again. Nor did a job a person cancelled.
//   - macOS is judged apart from the rest, as its parts often do not run. Each of the two is as the newest run says that
//     tells: a run whose macOS parts got no machine says nothing of macOS, and the run before it is asked.
//   - The jobs of a run still under way count too: one that has failed is told then, if another run ends first. The
//     issue names the jobs that had failed by that time, and more may fail after.
//   - Main fails when either does. Then one issue is opened, unless the last one is still open: nothing is added to it,
//     however many runs fail. It is closed when both are known to pass, never while either is not known.
//   - The dimensions job is left out: test.yml lets it fail without failing the run.
// Who wrote an issue tells ours from others: the workflow's own account, and a mark in the text.
// (The other choice in #1125 was to run the longer files of the packages a pull request touches on Windows, before the
// merge. By the last twenty merged by 29 December 2026 that adds about 48 minutes or more there to 16 of them, as cad's
// files alone take that. The quick files take 13.)
import { execFileSync } from 'node:child_process';
import { isMac, noRunner } from './ci-verdict.mjs';
import { onMain } from './ci-rerun.mjs';
import { startedDirectly } from './started.mjs';

/** How many of main's latest runs are read, at most, to learn how macOS and the rest stand. */
const RUNS = 30;
/** The job whose failure does not fail a run (continue-on-error in test.yml): it is left out. */
export const NOT_JUDGED = 'dimensions';
/** The account GitHub gives what a workflow writes. */
const AUTHOR = 'github-actions[bot]';
/** What marks the issue as this script's (GitHub does not show it). */
const MARK = '<!-- rulecad: main fails -->';
const SIGNED = '_Written by a workflow, `.github/workflows/ci-red.yml`, and not by a person._';

/**
 * @typedef {import('./ci-rerun.mjs').Run & { html_url: string }} Run
 * @typedef {import('./ci-verdict.mjs').Job & { id: number, html_url: string,
 *   steps?: { name: string, conclusion: string | null }[] }} Job
 * @typedef {'pass' | 'fail' | null} State  null: this run does not tell
 * @typedef {{ number: number, body: string | null, user: { login: string } | null, pull_request?: object }} Issue
 */

/**
 * What one attempt of a run says of main, from its jobs.
 * @param {Job[]} jobs  every job of the attempt
 * @returns {{ others: State, mac: State, failed: Job[] }}  mac: the macOS parts; others: every other job; failed: the
 *   jobs that truly failed
 */
export function judge(jobs) {
  const judged = jobs.filter((j) => j.name !== NOT_JUDGED);
  // When a person cancels a run its `tests` job never runs. When a job reaches its time limit GitHub calls the job
  // cancelled, and the run too (run 51370343386), but `tests` runs, and fails.
  const nobodyStopped = judged.some((j) => j.name === 'tests' && ['success', 'failure'].includes(String(j.conclusion)));
  const failing = judged.filter(
    (j) =>
      ['failure', 'timed_out'].includes(String(j.conclusion)) ||
      (j.conclusion === 'cancelled' && nobodyStopped && !noRunner(j)),
  );
  // `tests` fails whenever a part does: it is named only when nothing else failed
  const parts = failing.filter((j) => j.name !== 'tests');
  const failed = parts.length ? parts : failing;
  const echo = failing.length > failed.length;
  /** @returns {State} */
  const state = (/** @type {Job[]} */ group, /** @type {string[]} */ passes) => {
    if (group.some((j) => failed.includes(j))) return 'fail';
    return group.length && group.every((j) => passes.includes(String(j.conclusion))) ? 'pass' : null;
  };
  return {
    // (a job left out of a push by its own `if` is skipped, and holds nothing up)
    others: state(
      judged.filter((j) => !isMac(j) && !(echo && j.name === 'tests')),
      ['success', 'skipped'],
    ),
    mac: state(judged.filter(isMac), ['success']),
    failed,
  };
}

/**
 * The first failing test in a job's log, from the list node --test ends with. A test marked todo is in that list too,
 * and fails nothing: the reason after its time (" # ...") tells it.
 * @param {string} log
 * @returns {{ at: string, name: string } | null}  at: its file and line
 */
export function firstFailing(log) {
  let at = '';
  for (const raw of log.split('\n')) {
    const line = raw.replace(/^\S+Z /, '').trimEnd();
    const place = /^test at (.+?):(\d+):\d+$/.exec(line);
    if (place) at = `${place[1].replace(/\\/g, '/')}:${place[2]}`;
    const test = at && /^✖ (.+) \([\d.]+ms\)$/.exec(line);
    if (test) return { at, name: test[1] };
  }
  return null;
}

/**
 * The first failing test of the first of these jobs whose log names one.
 * @param {Job[]} jobs
 * @param {(id: number) => string} readLog
 * @param {(line: string) => void} say  told of a log that could not be read, which hides no issue
 */
function firstIn(jobs, readLog, say) {
  for (const job of jobs) {
    try {
      const found = firstFailing(readLog(job.id));
      if (found) return { ...found, job: job.name };
    } catch (e) {
      const why = String(/** @type {any} */ (e).stderr || /** @type {Error} */ (e).message).trim();
      say(`::warning::the log of ${job.name} could not be read: ${why}`);
    }
  }
  return null;
}

/** Text from a log, a job or a commit, on one line and with nothing that ends a code span or block. */
const plain = (/** @type {string} */ text) =>
  text
    .replace(/`/g, "'")
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
    .slice(0, 300);

/**
 * The issue for a run that failed. What comes from logs and titles is put in code, where GitHub reads no @name, no
 * #number and no markup.
 * @param {string} repo
 * @param {Run} run
 * @param {Job[]} failed
 * @param {{ at: string, name: string, job: string } | null} first  the first failing test
 */
function issueFor(repo, run, failed, first) {
  const jobs = failed.map((j) => {
    const step = (j.steps || []).find((s) => ['failure', 'cancelled', 'timed_out'].includes(String(s.conclusion)));
    const how = j.conclusion === 'cancelled' ? 'stopped before it ended (its time limit, say)' : 'failed';
    return `- [\`${plain(j.name)}\`](${j.html_url}): ${how}${step ? `, at the step \`${plain(step.name)}\`` : ''}`;
  });
  const more = failed.length > 1 ? ` and ${failed.length - 1} more` : '';
  return {
    title: `main's tests fail: ${plain(failed[0].name)}${more}`,
    body: [
      MARK,
      `Tests failed in the [test run](${run.html_url}) of this commit on \`main\`:`,
      '',
      `[\`${run.head_sha}\`](https://github.com/${repo}/commit/${run.head_sha}) \`${plain(run.display_title)}\``,
      '',
      'The jobs that had failed when this was written:',
      '',
      ...jobs,
      '',
      ...(first
        ? [`The first failing test, in \`${plain(first.job)}\`:`, '', '```', plain(first.at), plain(first.name), '```']
        : ['The first failing test could not be read from the logs: open the jobs above.']),
      '',
      'Nothing is published from a commit whose tests failed. Put the fault right in a pull request, labelled ' +
        '`every platform` if it shows only on Windows or macOS. If the test failed by chance, choose "Re-run failed ' +
        'jobs" on the run once it has ended. Later runs that fail add nothing here, and this issue is closed when `main` passes again.',
      '',
      SIGNED,
    ].join('\n'),
  };
}

/**
 * The comment on the issue closed when main passes again.
 * @param {string} repo
 * @param {{ run: Run, mac: State }} green  the newest run in which every job but macOS's passed, and macOS in it
 * @param {Run} macPassed  the newest run in which macOS passed
 */
function closingFor(repo, green, macPassed) {
  const linkTo = (/** @type {Run} */ r) =>
    `[test run](${r.html_url}) of [\`${r.head_sha}\`](https://github.com/${repo}/commit/${r.head_sha})`;
  // (GitHub shows such a run as failed or not finished: say why it counts)
  const elsewhere =
    green.mac === 'pass' || macPassed === green.run
      ? ''
      : ` Linux and Windows passed there. macOS last passed in the ${linkTo(macPassed)}.`;
  return [`\`main\` passes again: the ${linkTo(green.run)}.${elsewhere}`, '', SIGNED].join('\n');
}

/**
 * One look at how main stands: opens the issue, closes it, or leaves things as they are.
 * @param {{ repo: string, gh: (args: string[]) => string, dryRun?: boolean, say?: (line: string) => void }} o
 *   gh: runs `gh` with these arguments and gives back what it printed
 */
export function tell({ repo, gh, dryRun = false, say = console.log }) {
  const lines = (/** @type {string} */ path, /** @type {string} */ jq, /** @type {string[]} */ more = []) =>
    gh(['api', ...more, `repos/${repo}/${path}`, '--jq', jq])
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l));
  const write = (/** @type {string} */ method, /** @type {string} */ path, /** @type {Record<string, string>} */ o) => {
    say(`${dryRun ? 'would send' : 'sends'} ${method} ${path}${o.title ? `: ${o.title}` : ''}`);
    if (dryRun && o.body) say(o.body);
    const fields = Object.entries(o).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
    if (!dryRun) gh(['api', '--method', method, `repos/${repo}/${path}`, ...fields]);
  };
  /** @returns {ReturnType<typeof judge>} */
  const judged = (/** @type {Run} */ run, /** @type {number} */ attempt) => {
    const pages = lines(`actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=100`, '{total_count, jobs}', [
      '--paginate',
    ]);
    const jobs = pages.flatMap((p) => p.jobs),
      total = pages[0]?.total_count ?? 0;
    if (jobs.length !== total) throw new Error(`run ${run.id}: ${jobs.length} of its ${total} jobs could be read`);
    return judge(jobs);
  };

  /** @type {Run[]} newest first */
  const runs = lines(`actions/workflows/test.yml/runs?event=push&branch=main&per_page=${RUNS}`, '.workflow_runs[]')
    .filter((r) => onMain(r, repo))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  /** @type {{ others: State, mac: State }} */
  const now = { others: null, mac: null };
  /** @type {{ run: Run, failed: Job[] } | null} the newest failure that still stands */
  let red = null;
  /** @type {{ run: Run, mac: State } | null} the newest run in which every job but macOS's passed, and macOS in it */
  let green = null;
  /** @type {Run | null} the newest run in which macOS passed */
  let macPassed = null;
  for (const run of runs) {
    // (an attempt under way, or stopped, may not tell: the one before it is asked then, before any older commit)
    for (let attempt = run.run_attempt; attempt > 0 && !(now.others && now.mac); attempt--) {
      const passed = attempt === run.run_attempt && run.conclusion === 'success';
      /** @type {ReturnType<typeof judge>} */
      const said = passed ? { others: 'pass', mac: 'pass', failed: [] } : judged(run, attempt);
      say(
        `test run ${run.id} (${run.head_sha.slice(0, 8)}, attempt ${attempt}): macOS ${said.mac ?? 'does not tell'}, the rest ${said.others ?? 'does not tell'}`,
      );
      // (a job that failed here counts for nothing where a newer run has passed since)
      const failed = said.failed.filter((j) => !(isMac(j) ? now.mac : now.others));
      if (failed.length && !red) red = { run, failed };
      if (!now.others && said.others === 'pass') green = { run, mac: said.mac };
      if (!now.mac && said.mac === 'pass') macPassed = run;
      now.others ??= said.others;
      now.mac ??= said.mac;
    }
    if (now.others && now.mac) break;
  }
  /** @type {Issue[]} */
  const listed = lines(`issues?state=open&creator=${encodeURIComponent(AUTHOR)}&per_page=100`, '.[]', ['--paginate']);
  const open = listed.filter((i) => i.user?.login === AUTHOR && !i.pull_request && i.body?.includes(MARK));
  if (red) {
    if (open.length) return say(`main fails, and issue ${open[0].number} says so already`);
    const first = firstIn(red.failed, (id) => gh(['api', `repos/${repo}/actions/jobs/${id}/logs`]), say);
    return write('POST', 'issues', issueFor(repo, red.run, red.failed, first));
  }
  if (!green || !macPassed)
    return say('the runs read do not say how both macOS and the rest stand: nothing is opened or closed');
  say('main does not fail');
  for (const { number } of open) {
    // Closed first: were the comment refused after it, nothing is said twice
    write('PATCH', `issues/${number}`, { state: 'closed', state_reason: 'completed' });
    write('POST', `issues/${number}/comments`, { body: closingFor(repo, green, macPassed) });
  }
}

if (startedDirectly(import.meta.url)) {
  const args = process.argv.slice(2);
  const unknown = args.find((a) => a !== '--dry-run');
  if (unknown) throw new Error(`unknown option ${unknown}: give --dry-run or nothing`);
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY is not set: give the repository, as owner/name');
  const gh = (/** @type {string[]} */ a) =>
    execFileSync('gh', a, {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  tell({ repo, gh, dryRun: args.includes('--dry-run') });
}
