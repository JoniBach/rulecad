#!/usr/bin/env node
// The verdict of the `tests` check (.github/workflows/test.yml) and of the nightly slow tests' summary
// (slow-tests.yml): did every part of the tests pass? GitHub is sometimes short of macOS runners, and a job that finds
// none in a while (15 minutes at least, and at times hours) is cancelled by GitHub itself ("The job was not acquired by
// Runner of type hosted even after multiple attempts"). No test ran there, so none failed: such a macOS part does not
// fail the check, and the check says plainly that macOS did not run, in its log and in the run's summary. On main such
// a run is run again for the newest commit and for a release (scripts/ci-rerun.mjs). Anything else that is not a pass
// fails the check: a part that ran and failed, a part cancelled after it had started (its time limit, say), and any
// part on Linux or Windows that did not run.
//
//   gh api --paginate repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs \
//     --jq '.jobs[]' | node scripts/ci-verdict.mjs --prefix 'test (' --need quick=success --macos cancelled
//
//   --prefix TEXT       the parts are the jobs whose names start with TEXT
//   --count TEXT=N      there must be N jobs whose names start with TEXT, and each must have passed: the two quick
//                       jobs (--count 'quick (=2'), so that a half which failed, was stopped or is not in the run
//                       fails the check; may be given more than once
//   --need NAME=RESULT  another job's result (needs.<job>.result), which must be success; may be given more than once
//   --macos RESULT      the macOS job's own needs result, where macOS is a job of its own: success, or abandoned or
//                       cancelled when GitHub had no runner for a part (GitHub gave abandoned in runs 46432751419 and
//                       46467731298); anything else fails the check. Each part's own record then decides.
// It prints its reasons, adds the macOS line to $GITHUB_STEP_SUMMARY when there is one, and exits 1 on a fail.
import fs from 'node:fs';
import { startedDirectly } from './started.mjs';

/**
 * @typedef {{ name: string, conclusion: string | null, labels?: string[], runner_id?: number | null,
 *   runner_name?: string | null, steps?: unknown[] }} Job  one job as GitHub's API lists it
 */

/**
 * The needs result GitHub may give the macOS job when it had no runner for a part: "abandoned" is what it gave in runs
 * 46432751419 and 46467731298 (2026-11-30); "cancelled" is allowed too. Either passes only when every macOS part's own
 * record shows it passed or never had a runner.
 */
const MAC_RESULTS = new Set(['success', 'abandoned', 'cancelled']);

/** Whether a job ran, or was to run, on macOS. */
export const isMac = (/** @type {Job} */ job) =>
  (job.labels || []).some((l) => /^macos/i.test(l)) || /\bmacos/i.test(job.name);

/** A macOS job that GitHub cancelled before any runner took it: no runner, no step started. */
export function noRunner(/** @type {Job} */ job) {
  return (
    isMac(job) && job.conclusion === 'cancelled' && !job.runner_id && !job.runner_name && !(job.steps || []).length
  );
}

/**
 * Whether the tests passed, from the jobs of the run.
 * @param {Job[]} jobs  every job of the run (the latest attempt: a re-run's list holds the jobs it kept too)
 * @param {{ prefix: string, needs?: Record<string, string>, macos?: string, counts?: Record<string, number> }} o
 *   prefix: the parts' names start with it; needs: other jobs' results, each of which must be success; macos: the
 *   macOS job's own result, where it is a job of its own (success, or abandoned or cancelled when a part had no runner);
 *   counts: for each start of a name, how many jobs must have it, every one of them passed
 * @returns {{ ok: boolean, lines: string[], notice: string | null }}  lines: the reasons, one per line; notice: what
 *   to tell a reader when macOS did not run, else null
 */
export function verdict(jobs, { prefix, needs = {}, macos, counts = {} }) {
  const lines = [];
  let ok = true;
  for (const [name, result] of Object.entries(needs)) {
    lines.push(`${name}: ${result}`);
    if (result !== 'success') ok = false;
  }
  // (a job counted is on Linux: none is excused for want of a runner, as a macOS part is)
  for (const [start, count] of Object.entries(counts)) {
    const found = jobs.filter((j) => j.name.startsWith(start));
    for (const j of found) {
      lines.push(`${j.name}: ${j.conclusion}`);
      if (j.conclusion !== 'success') ok = false;
    }
    if (found.length !== count) {
      lines.push(`jobs whose names start with "${start}": ${found.length} in this run, and there must be ${count}`);
      ok = false;
    }
  }
  if (macos !== undefined) {
    lines.push(`macOS: ${macos}`);
    if (!MAC_RESULTS.has(macos)) ok = false;
  }
  const parts = jobs.filter((j) => j.name.startsWith(prefix));
  if (!parts.length) {
    lines.push(`no job's name starts with "${prefix}": no parts to judge`);
    ok = false;
  }
  const missing = [];
  for (const j of parts) {
    if (noRunner(j)) {
      missing.push(j.name);
      lines.push(`${j.name}: not run, GitHub had no runner`);
    } else {
      lines.push(`${j.name}: ${j.conclusion}`);
      if (j.conclusion !== 'success') ok = false;
    }
  }
  const macParts = parts.filter(isMac);
  if (macos !== undefined && parts.length && !macParts.length) {
    lines.push(`no macOS part found among the jobs whose names start with "${prefix}": macOS was not judged`);
    ok = false;
  }
  let notice = null;
  if (ok && missing.length)
    notice =
      missing.length === macParts.length
        ? 'macOS did not run: GitHub had no runner; Linux and Windows passed'
        : `macOS ran in part only: GitHub had no runner for ${missing.join(', ')}; Linux and Windows passed`;
  return { ok, lines, notice };
}

/**
 * The jobs from what gh printed: one JSON object a line (`--jq '.jobs[]'`), or the API's whole answer.
 * @param {string} text
 * @returns {Job[]}
 */
export function readJobs(text) {
  const t = text.trim();
  if (t.startsWith('{') && t.includes('"jobs"')) {
    try {
      return JSON.parse(t).jobs;
    } catch {
      // not one object: one a line, below
    }
  }
  return t
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

/** @param {string[]} argv */
function options(argv) {
  const o = {
    prefix: '',
    needs: /** @type {Record<string, string>} */ ({}),
    macos: /** @type {string|undefined} */ (undefined),
    counts: /** @type {Record<string, number>} */ ({}),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i],
      v = argv[++i];
    if (v === undefined) throw new Error(`${a} needs a value`);
    if (a === '--prefix') o.prefix = v;
    else if (a === '--macos') o.macos = v;
    else if (a === '--need') {
      const at = v.lastIndexOf('=');
      if (at < 1) throw new Error(`--need is a job and its result, as quick=success (got "${v}")`);
      o.needs[v.slice(0, at)] = v.slice(at + 1);
    } else if (a === '--count') {
      const m = /^(.+)=([1-9]\d*)$/s.exec(v);
      if (!m)
        throw new Error(
          `--count is the start of the jobs' names and how many there must be, as "quick (=2" (got "${v}")`,
        );
      o.counts[m[1]] = Number(m[2]);
    } else throw new Error(`unknown option ${a}: give --prefix, --count, --need or --macos`);
  }
  if (!o.prefix) throw new Error("give --prefix, the start of the parts' names");
  return o;
}

if (startedDirectly(import.meta.url)) {
  const o = options(process.argv.slice(2));
  const v = verdict(readJobs(fs.readFileSync(0, 'utf8')), o);
  for (const l of v.lines) console.log(l);
  if (v.notice) {
    console.log(`::notice title=macOS did not run::${v.notice}`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${v.notice}.**\n`);
  }
  console.log(v.ok ? 'the tests passed' : 'the tests did not pass: see the lines above');
  process.exit(v.ok ? 0 : 1);
}
