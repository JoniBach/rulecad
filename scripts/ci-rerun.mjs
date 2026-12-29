#!/usr/bin/env node
// Runs a test run on main again when nothing but GitHub's want of a macOS machine kept it from passing
// (.github/workflows/ci-rerun.yml, issue #1008). GitHub cancels a macOS part it finds no machine for, and marks the
// whole run failed, though no test failed. publish.yml follows only a run that passed, so a release waited until
// someone chose "Re-run failed jobs": five times over for run 52241872173, on 28 December 2026.
//
//   node scripts/ci-rerun.mjs             one look at the last day's test runs on main (GITHUB_REPOSITORY, GH_TOKEN)
//   node scripts/ci-rerun.mjs --dry-run   the same look, saying what it would do and doing nothing
//
// Each look does two things, and keeps nothing between looks:
//   1. A run is run again (its failed jobs only) when every job of it that did not pass is a macOS part cancelled with
//      no machine and no step run, as scripts/ci-verdict.mjs reads one. One job that ran and failed, was stopped or was
//      skipped, and the run is left alone. So is a run that a person cancelled: GitHub's word for that run is
//      "cancelled", not "failure". A run is run again RERUNS times at most, those by hand counted.
//      Not every such run is worth the machines (issue #1110): on 28 December 2026 one look asked for 16 macOS jobs, for
//      nine old commits, and kept a pull request waiting 29 minutes for its one. So only these are run again:
//        - the newest commit of main that has a test run: once a newer one is tested, an old one's result says little
//        - a commit that set a package's version that is not on npm yet, however many commits have come since:
//          publish.yml follows only its pass
//        - a commit that can publish a version set before it (the package's files unchanged since), when no earlier run
//          still can: the release's own run failed for good, say. The oldest such commit, one for each version.
//      When it cannot be told what a commit would publish (npm does not answer, say), it counts as a release.
//   2. A run that passed on a later attempt has a publish run started for its commit when none came by itself.
//      GitHub's documentation says that what a workflow does with its own token starts no other workflow, bar a start
//      by hand (workflow_dispatch), and does not say whether the end of a re-run asked for with that token counts. So
//      nothing here rests on it: either publish.yml has started by itself, and nothing is done, or it is started here.
//      None is started for a commit with nothing left to publish: npm has every version it could publish. One is started
//      for a commit with a version lost on the way (an earlier commit set it, npm lacks it, and the package's files have
//      changed since): that run fails, and says which version and what to do.
//      One look starts one publish run at most, for the oldest commit owed one, and none while any publish run is under
//      way: publish.yml has one queue, in which GitHub keeps one run waiting and cancels it when another arrives, and
//      the one cancelled could be the release's. The next look starts the next.
// It looks when a test run of main or a publish run ends without passing, as a later commit may then have to publish
// what that one did not, and every half hour. It sees the runs of the last HOURS hours alone.
// Pull requests are left alone: their `tests` check passes without macOS.
import { execFileSync } from 'node:child_process';
import { noRunner } from './ci-verdict.mjs';
import { planAt, registry } from './publish-plan.mjs';
import { startedDirectly } from './started.mjs';

/**
 * How often one test run is run again. From 28 November to 28 December 2026, of the 39 runs on main whose first attempt
 * lacked only macOS machines, 26 were run again by hand until they passed: 14 passed on the first re-run, 5 on the
 * second, 1 on the third, 3 on the fourth and 3 on the fifth.
 */
export const RERUNS = 5;
/** Runs started longer ago than this are left alone. */
export const HOURS = 24;
/** How long a run has had to start publish.yml by itself (it took 1 to 3 seconds) before it is started here. */
export const PUBLISH_MINUTES = 5;

/**
 * @typedef {{ id: number, head_sha: string, head_branch: string | null, event: string, status: string | null,
 *   conclusion: string | null, run_attempt: number, created_at: string, run_started_at: string, updated_at: string,
 *   display_title: string, head_repository?: { full_name: string } | null }} Run  one run as GitHub's API lists it
 * @typedef {import('./ci-verdict.mjs').Job} Job
 * @typedef {{ act: boolean, why: string, gaveUp?: boolean }} Decision
 * @typedef {{ own: string[], carried: string[], stuck: string[] }} Due  a commit's versions that npm lacks, each as
 *   name@version. Its publish run would put two kinds on npm: own, those the commit set; carried, those an earlier
 *   commit set. For the third, stuck, it would fail and say what to do: an earlier commit set it, and the package has
 *   changed since or is new to npm
 */

/** A push to this repository's main: a fork's pull request may come from a branch called main too. */
export const onMain = (/** @type {Run} */ run, /** @type {string} */ repo) =>
  run.event === 'push' && run.head_branch === 'main' && run.head_repository?.full_name === repo;

/**
 * Whether to run a finished test run's failed jobs again.
 * @param {Run} run
 * @param {Job[]} jobs  every job of the run's latest attempt
 * @param {number} total  how many jobs GitHub says that attempt has: a list cut short is not judged
 * @returns {Decision}
 */
export function again(run, jobs, total) {
  const no = (/** @type {string} */ why) => ({ act: false, why });
  if (run.status !== 'completed') return no('not finished');
  if (run.conclusion !== 'failure') return no(`its result is ${run.conclusion}, not failure`);
  if (!jobs.length || jobs.length !== total) return no(`${jobs.length} of its ${total} jobs could be read`);
  const unpassed = jobs.filter((j) => j.conclusion !== 'success');
  if (!unpassed.length) return no('every job passed');
  const other = unpassed.filter((j) => !noRunner(j));
  if (other.length) return no(`not only for want of a macOS machine: ${other[0].name}: ${other[0].conclusion}`);
  const parts = `GitHub had no macOS machine for ${unpassed.map((j) => j.name).join(', ')}`;
  if (run.run_attempt > RERUNS)
    return { act: false, gaveUp: true, why: `${parts}, and it has been run again ${run.run_attempt - 1} times` };
  return { act: true, why: `${parts}; re-run ${run.run_attempt} of ${RERUNS}` };
}

/**
 * What a commit has yet to publish, by the plan its publish run would make (scripts/publish-plan.mjs). It needs the
 * history. npm is asked once about each version, however many commits have it, and no more once it has not answered.
 * @param {string} [root]  the repository
 * @param {typeof registry} [npm]
 * @returns {(sha: string) => Due}  throws when it cannot tell
 */
export function dueFrom(root = '.', npm = registry) {
  /** @type {Map<string, any>} */
  const answers = new Map();
  /** @type {unknown} */
  let silent = null;
  const once = (/** @type {string} */ key, /** @type {() => any} */ ask) => {
    if (silent) throw silent;
    if (!answers.has(key)) {
      try {
        answers.set(key, ask());
      } catch (e) {
        silent = e;
        throw e;
      }
    }
    return answers.get(key);
  };
  /** @type {typeof registry} */
  const asked = {
    onNpm: (name, version) => once(`${name}@${version}`, () => npm.onNpm(name, version)),
    exists: (name) => once(`${name} exists`, () => npm.exists(name)),
    latest: (name) => once(`${name} latest`, () => npm.latest(name)),
  };
  return (sha) => {
    const plan = planAt(root, asked, sha);
    // (npm says "not there" too when it cannot be reached at all)
    if (plan.packages.length && plan.new.length === plan.packages.length)
      throw new Error('npm knows none of the packages: it is not answering as it should');
    const set = (/** @type {{ name: string, version: string }} */ p) => plan.before.get(p.name) !== p.version;
    const names = (/** @type {{ name: string, version: string }[]} */ list) =>
      list.map((p) => `${p.name}@${p.version}`);
    // A version below npm's latest is in neither: it can never go out. One new to npm, or waiting for one that is, does
    // go out once someone has published the new one by hand, and the run that says so must pass first.
    return {
      own: names([...plan.publish, ...plan.new, ...plan.held].filter(set)),
      carried: names(plan.publish.filter((p) => !set(p))),
      stuck: names([...plan.earlier, ...plan.new.filter((p) => !set(p))]),
    };
  };
}

/**
 * Whether a run that lacks only macOS machines is worth asking for them again (the rule is at the top of this file).
 * @param {boolean} newest  whether no newer commit of main has a test run
 * @param {() => Due | null} due  what its commit has yet to publish; null when that cannot be told
 * @param {(version: string) => boolean} inHand  whether an earlier commit's run may still publish a version
 * @returns {Decision}
 */
export function worthMachines(newest, due, inHand) {
  if (newest) return { act: true, why: "main's newest commit" };
  const d = due();
  if (!d) return { act: true, why: 'what it has yet to publish cannot be told' };
  if (d.own.length) return { act: true, why: `it set ${d.own.join(', ')}, not on npm yet` };
  const left = d.carried.filter((v) => !inHand(v));
  if (left.length) return { act: true, why: `no earlier run can still publish ${left.join(', ')}, and this one can` };
  return { act: false, why: 'left alone: main has a newer commit, and no release waits for this one' };
}

/** The publish run that followed a test run's latest attempt, if one is listed. */
const followedBy = (/** @type {Run} */ run, /** @type {Run[]} */ published) =>
  // (a skipped publish run is the one that followed an earlier attempt, which had not passed)
  published.find(
    (p) =>
      p.display_title.includes(run.head_sha) &&
      p.conclusion !== 'skipped' &&
      Date.parse(p.created_at) >= Date.parse(run.run_started_at),
  );

/** Whether a finished run ended so lately that the publish run it starts by itself may not be listed yet. */
const justEnded = (/** @type {Run} */ run, /** @type {number} */ now) =>
  now - Date.parse(run.updated_at) < PUBLISH_MINUTES * 60_000;

/**
 * Whether to start publish.yml for a test run that passed on a later attempt.
 * @param {Run} run
 * @param {Run[]} published  the publish workflow's runs (each names the commit it is for in its title, its run-name)
 * @param {number} now  in milliseconds
 * @returns {Decision}
 */
export function publishOwed(run, published, now) {
  const no = (/** @type {string} */ why) => ({ act: false, why });
  if (run.status !== 'completed' || run.conclusion !== 'success') return no('it has not passed');
  if (run.run_attempt < 2) return no('it passed at the first attempt, which publish.yml follows');
  const came = followedBy(run, published);
  if (came) return no(`publish run ${came.id} followed it`);
  if (justEnded(run, now)) return no('it has only just passed');
  return { act: true, why: `it passed on attempt ${run.run_attempt}, and no publish run followed` };
}

/**
 * One look at main's test runs of the last day.
 * @param {{ repo: string, now?: number, dryRun?: boolean, gh: (args: string[]) => string,
 *   due: (sha: string) => Due, say?: (line: string) => void }} o
 *   gh: runs `gh` with these arguments and gives back what it printed; due: what a commit has yet to publish (dueFrom)
 * @returns {boolean}  whether every request to GitHub was answered
 */
export function look({ repo, now = Date.now(), dryRun = false, gh, due, say = console.log }) {
  let ok = true;
  const api = `repos/${repo}/actions`;
  const lines = (/** @type {string} */ path, /** @type {string} */ jq) =>
    gh(['api', '--paginate', `${api}/${path}`, '--jq', jq])
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l));
  const since = `${new Date(now - HOURS * 3_600_000).toISOString().slice(0, 19)}Z`;
  /** @returns {Run[]} */
  const runs = (/** @type {string} */ workflow, /** @type {string} */ query) =>
    lines(`workflows/${workflow}/runs?${query}created=%3E%3D${since}&per_page=100`, '.workflow_runs[]');
  const act = (/** @type {string} */ what, /** @type {string[]} */ args) => {
    say(dryRun ? `  would ${what}` : `  ${what}`);
    if (!dryRun) gh(['api', '--method', 'POST', ...args]);
  };
  // Oldest first, as main took them: a release is published before the commits merged after it
  const tests = runs('test.yml', 'event=push&branch=main&')
    .filter((r) => onMain(r, repo))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
  const newest = tests.at(-1);
  const published = runs('publish.yml', '');
  let publishing = published.some((p) => p.status !== 'completed');
  /** @type {Map<string, Due | null>} */
  const known = new Map();
  /** What a run's commit has yet to publish, asked only when it matters; null when it cannot be told. */
  const dueOf = (/** @type {Run} */ run) => {
    if (!known.has(run.head_sha)) {
      known.set(run.head_sha, null);
      try {
        known.set(run.head_sha, due(run.head_sha));
      } catch (e) {
        const why = String(/** @type {any} */ (e).stderr || /** @type {Error} */ (e).message).trim();
        say(`::warning::what ${run.head_sha.slice(0, 8)} has yet to publish cannot be told: ${why}`);
      }
    }
    return known.get(run.head_sha) ?? null;
  };
  /** @type {Run[]} the runs gone through that may still publish: under way, run again now, or passed and being published */
  const live = [];
  const inHand = (/** @type {string} */ version) =>
    live.some((r) => {
      const d = dueOf(r);
      return d !== null && [...d.own, ...d.carried].includes(version);
    });
  say(`${tests.length} test runs on main since ${since}`);
  for (const run of tests) {
    const name = `test run ${run.id} (${run.head_sha.slice(0, 8)}, attempt ${run.run_attempt})`;
    try {
      if (run.status === 'completed' && run.conclusion === 'failure') {
        const pages = lines(`runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`, '{total_count, jobs}');
        const d = again(
          run,
          pages.flatMap((p) => p.jobs),
          pages[0]?.total_count ?? 0,
        );
        const worth = d.act || d.gaveUp ? worthMachines(run === newest, () => dueOf(run), inHand) : d;
        say(`${name}: ${d.why}${worth === d ? '' : `; ${worth.why}`}`);
        if (d.act && worth.act) {
          act('run its failed jobs again', [`${api}/runs/${run.id}/rerun-failed-jobs`]);
          live.push(run);
        } else if (d.gaveUp && worth.act)
          say(
            `::warning title=macOS not tested::${name}: ${d.why}. It is not run again by itself: choose "Re-run failed jobs" on it when GitHub has machines.`,
          );
      } else if (run.status !== 'completed') live.push(run);
      else if (run.conclusion === 'success') {
        const d = publishOwed(run, published, now);
        const onItsWay = !followedBy(run, published) && justEnded(run, now);
        const under = published.some((p) => p.status !== 'completed' && p.display_title.includes(run.head_sha));
        if (d.act || onItsWay || under) live.push(run);
        if (run.run_attempt > 1) say(`${name}: ${d.why}`);
        if (!d.act) continue;
        const left = dueOf(run);
        if (left && ![...left.own, ...left.carried, ...left.stuck].length)
          say('  nothing to publish: npm has every version it could publish');
        else if (publishing) say('  another publish run comes first: a later look starts this one');
        else {
          publishing = true; // (before asking: a request that seems to fail may still have started one)
          act('start the publish workflow for its commit', [
            `${api}/workflows/publish.yml/dispatches`,
            '-f',
            'ref=main',
            '-f',
            `inputs[sha]=${run.head_sha}`,
          ]);
        }
      }
    } catch (e) {
      // (the other runs are still looked at)
      ok = false;
      const why = String(/** @type {any} */ (e).stderr || /** @type {Error} */ (e).message).trim();
      say(`::error::${name}: ${why}`);
      // Someone chose "Re-run" a moment earlier: it may still publish. Refused for another reason, it may not
      if (/already running/i.test(why)) live.push(run);
    }
  }
  return ok;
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
  process.exit(look({ repo, gh, due: dueFrom(), dryRun: args.includes('--dry-run') }) ? 0 : 1);
}
