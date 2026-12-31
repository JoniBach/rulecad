#!/usr/bin/env node
// Runs the repository's tests with node:test, all of them or a part. `npm test` runs this with no options: every test
// file, as before. CI (.github/workflows/test.yml) runs it in parts, so that no one job waits on the whole suite:
//   node scripts/test.mjs                  every test file: packages/*/test.mjs, packages/*/test/*.test.mjs, test/*.test.mjs
//   node scripts/test.mjs --shard 2/3      the second of three parts; the three parts together hold every file once
//   node scripts/test.mjs --quick          only the files that take under 18 seconds (the quick verdict on a pull request)
//   node scripts/test.mjs --quick --shard 1/2   the first of two parts of those quick files, shared out the same way: CI's
//                                          two quick jobs run a part each, and the two together hold every quick file once
//   node scripts/test.mjs --slow           only the files that hold the slowest tests, and those tests run too
//                                          (RULECAD_SLOW_TESTS=1): what the nightly run does
//   node scripts/test.mjs <file> ...       only the test files named: test.mjs, or a name ending .test.mjs or
//                                          .browser.mjs, read from where you run it or from the repository's root
//                                          (`npm test -- packages/gears/test.mjs`); a name not found is refused
// Anything else on the line goes to node --test, ahead of the files: `npm test -- --test-name-pattern="a yoke"`.
// (Before issue #492 a file's name went that way too, so node --test was given it and then every other file: naming
// one file ran the whole suite, over an hour of cad's tests.)
//
// node's own --test-shard splits the files by their place in the list, so two of the slowest could land in one part,
// and a part takes as long as the files in it. This script shares the files out by how long each took on CI instead
// (MINUTES below): the slowest first, each to the part with the least so far. A file not in the table counts as
// quick. The table only steers how the files are shared out and which are quick: a time that has gone stale makes the
// parts less even or the quick jobs longer, never leaves a file out. Refresh it from the times each run lists in its
// summary (scripts/test-times.mjs measures them) when one part runs much longer than the others, when a quick job
// warns of a quick file grown slow, or when any run warns of a file that took far longer than its time in the table.
// The slowest tests themselves are marked in their files with an option named SLOW, which skips them unless
// RULECAD_SLOW_TESTS is set (packages/cad/test/helpers.mjs); --slow finds the files that use it.
//
// Each test file has a time limit (fileLimit below): a file still running past it is stopped, with every process it
// started, and the run fails, naming the file. Before, a file that hung (one waiting for ever on a process it had
// started, issue #798) held its part until CI cancelled the whole job 50 minutes in, and the log said nothing of which
// file it was. node --test's own --test-timeout can't do this: it never stops a file whose process is blocked (in
// execFileSync, say), so this script watches each file's process itself (scripts/test-running.mjs notes each one).
//   node scripts/test.mjs --file-minutes 20     one limit for every file, in minutes (0: none), in place of the
//                                               table's; RULECAD_TEST_FILE_MINUTES says the same
//   node scripts/test.mjs --root <folder>       the test files of another folder (this script's own tests)
// A run stopped from outside (Ctrl+C, a closed terminal, a time limit's SIGTERM) ends its tests the same way, and takes
// its temporary folders away (issue #815).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startedDirectly } from './started.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Minutes each slower file took on a Linux runner, with the other files of its part beside it: the sum of its tests'
 * times, the median of three runs that passed (ubuntu, Node 24, the parts of runs 51534054668, 51578361327 and
 * 51641544612 on main, 2026-12-24; the tests marked SLOW left out). Every file of 0.3 minutes (18 seconds) or more is
 * here: the rest count as quick, and the two quick jobs run only those, so that they give a verdict in a few minutes. A
 * quick file that grows past half a minute is named in a warning on its quick job, a file here that takes far longer
 * than its time is named in a warning on any run (GROWN), and every run's summary lists the slower files' times:
 * CONTRIBUTING.md says how to refresh this table from them.
 */
export const MINUTES = {
  'packages/cad/test/sandbox-stages-forged.test.mjs': 10.5,
  'packages/cad/test/frame-sizing.test.mjs': 7.8,
  'packages/flexures/test/lamina-catapult.test.mjs': 5.5,
  'packages/flexures/test/lamina-catapult-broken.test.mjs': 4.1,
  'packages/cad/test/build.test.mjs': 3.7,
  'packages/cad/test/machine.test.mjs': 3.7,
  'packages/cad/test/frame.test.mjs': 3.6,
  'packages/cad/test/optimise.test.mjs': 3.1, // (an estimate, grown with issue #1082: seven more mechanism runs)
  'packages/cad/test/fasten.test.mjs': 2.8,
  'packages/flexures/test.mjs': 2.7,
  'packages/topopt/test/mechanism-same.test.mjs': 2.5, // (an estimate, new with issue #651: ten whole mechanism runs)
  'packages/cad/test/guides.test.mjs': 2.3,
  'packages/cad/test/frame-checks.test.mjs': 2.2,
  'packages/topopt/test/stress-surface.test.mjs': 2.2, // (an estimate, grown with issue #1082: 130 s here beside other work)
  'test/defects-slow.test.mjs': 2.1,
  'packages/cad/test/edit.test.mjs': 2,
  'packages/cad/test/fittings.test.mjs': 2,
  'packages/create-rulecad/test/sizes-stand.test.mjs': 2,
  'packages/create-rulecad/test/stranger.test.mjs': 1.8,
  'packages/flexures/test/lamina-frame-sag.test.mjs': 1.8,
  'packages/flexures/test/lamina-body-stress.test.mjs': 1.7,
  'packages/cad/test/frame-inside.test.mjs': 1.6, // (an estimate, new with issue #1172: 174 s here beside other work)
  'packages/cad/test/frame-inside-checks.test.mjs': 1.4, // (an estimate, new with issue #1181: 87 s here beside other work)
  'packages/cad/test/frame-size-write.test.mjs': 1.6,
  'packages/cad/test/output-writes-kit.test.mjs': 1.6,
  'packages/cad/test/frame-size-as-written.test.mjs': 2.1, // (225 s here on a busy machine, 64 s of it the panel of issue #1165)
  'packages/frames/test.mjs': 1.5,
  'packages/topopt/test.mjs': 1.4,
  'test/defects.test.mjs': 1.4,
  'packages/cad/test/gears.test.mjs': 1.3,
  'packages/cad/test/object-material.test.mjs': 1.3, // (an estimate, new with issue #995: 60 s here beside other work)
  'packages/cad/test/feet-sideways.test.mjs': 1.2,
  'packages/cad/test/edit-agrees-with-check.test.mjs': 1.1,
  'packages/cad/test/figure-ranges.test.mjs': 1.1,
  'packages/cad/test/frame-bays.test.mjs': 1.1,
  'packages/cad/test/measure.test.mjs': 1.1,
  'packages/cad/test/release-reads.test.mjs': 1.1,
  'packages/cad/test/json-everywhere.test.mjs': 1,
  'packages/frames/test/check.test.mjs': 1, // (60 s here beside other work, its brute force new with issue #1094)
  'packages/cad/test/motors.test.mjs': 1,
  'packages/cad/test/sandbox-assemblies.test.mjs': 1,
  'packages/cad/test/frame-generator-limits.test.mjs': 0.9,
  'packages/cad/test/printed-beams.test.mjs': 0.9,
  'packages/cad/test/rules.test.mjs': 0.9,
  'packages/cad/test/board-sandbox.test.mjs': 0.8,
  'packages/cad/test/braces-rack.test.mjs': 0.8,
  'packages/cad/test/machine-defects.test.mjs': 0.8,
  'packages/cad/test/printer-named.test.mjs': 0.8, // (an estimate, its gap checks new with issue #1095: 80 s here beside other work)
  'packages/cad/test/sandbox-limits.test.mjs': 0.8,
  'packages/pcb/test.mjs': 0.8,
  'packages/cad/test/holds.test.mjs': 0.7,
  'packages/cad/test/mechanisms.test.mjs': 0.7,
  'packages/cad/test/shipped-results.test.mjs': 0.7,
  'packages/cad/test/start.test.mjs': 0.7,
  'packages/cad/test/cache-trust.test.mjs': 0.6,
  'packages/cad/test/command-inputs.test.mjs': 0.6, // (an estimate, new with issue #542: 40 s here, beside other work)
  'packages/cad/test/fasten-thread-match.test.mjs': 0.6,
  'packages/cad/test/printed-creep-lasting.test.mjs': 0.6, // (38 s here beside other work, two tests more with issue #1094)
  'packages/cad/test/sandbox-imports.test.mjs': 0.6,
  'packages/cad/test/assembly.test.mjs': 0.5,
  'packages/cad/test/castor-bolts.test.mjs': 0.5, // (an estimate, new with issue #648: 36 s on a laptop)
  'packages/cad/test/design-place-spellings.test.mjs': 0.5, // (an estimate, new with issue #541: about 30 s on a laptop)
  'packages/cad/test/design-place.test.mjs': 0.5,
  'packages/cad/test/design-writes.test.mjs': 0.5,
  'packages/cad/test/frame-sag.test.mjs': 0.5,
  'packages/cad/test/frame-size-joins.test.mjs': 0.5,
  'packages/cad/test/measured.test.mjs': 0.5,
  'packages/cad/test/release-cases.test.mjs': 0.5,
  'packages/cad/test/release-faults.test.mjs': 0.5,
  'packages/create-rulecad/test/arm-sizes.test.mjs': 0.5,
  'packages/fixings/test/print-up-from-bed.test.mjs': 0.5,
  'packages/flexures/test/lamina-body-shot.test.mjs': 0.5,
  'packages/topopt/test/readme.test.mjs': 0.5,
  'test/docs-output-cut.test.mjs': 0.5, // (an estimate, new with issue #883: builds the docs site too)
  'packages/cad/test/edit-generated-names.test.mjs': 0.5, // (an estimate, its plates new with issue #1147: 49 s here beside other work, 37 before)
  'test/dimension-diff-cli.test.mjs': 0.45, // (0.3 on Linux, up to 1.2 on Windows, where starting git and node takes longer)
  'packages/cad/test/assembly-fits-defects.test.mjs': 0.4,
  'packages/cad/test/belt-tension-spans.test.mjs': 0.4,
  'packages/cad/test/cli-inputs.test.mjs': 0.4, // (an estimate, new with issue #541: 26 s on a laptop)
  'packages/cad/test/examples.test.mjs': 0.4,
  'packages/cad/test/exit-hang.test.mjs': 0.4,
  'packages/cad/test/fasten-pilot-size.test.mjs': 0.4,
  'packages/cad/test/flush-overlap.test.mjs': 0.4, // (an estimate, its seated hardware new with issue #1001: 20 s here beside other work)
  'packages/cad/test/frame-defects.test.mjs': 0.4,
  'packages/cad/test/gear-mesh-plane.test.mjs': 0.4,
  'packages/cad/test/jig-defects.test.mjs': 0.4,
  'packages/cad/test/join-drop.test.mjs': 0.4,
  'packages/cad/test/machine-accel.test.mjs': 0.4,
  'packages/cad/test/own-part-guide.test.mjs': 0.4,
  'packages/cad/test/plates-names.test.mjs': 3.1, // (an estimate, longer with issues #1106 and #1147: 401 s here, beside much other work, 42 of it the last's)
  'packages/cad/test/plates-nested.test.mjs': 4.2, // (an estimate, new with issue #1158: its first five tests took 174 s in CI, the two since about 75)
  'packages/cad/test/rules-draft-printer.test.mjs': 0.4,
  'packages/cad/test/sandbox-linked-design.test.mjs': 0.4,
  'packages/cad/test/sandbox-reply.test.mjs': 0.4,
  'packages/cad/test/sandbox.test.mjs': 0.4,
  'packages/cad/test/passed-on-codes.test.mjs': 0.4, // (longer with issue #1002: 30 s here, beside other work)
  'packages/cad/test/set-printer-text.test.mjs': 0.4,
  'packages/fixings/test.mjs': 0.4,
  'packages/flexures/test/lamina-frame-push-loads.test.mjs': 0.4,
  'packages/flexures/test/lamina-stages.test.mjs': 0.4,
  'packages/flexures/test/plane-memory.test.mjs': 0.4,
  'packages/gears/test.mjs': 0.4,
  'packages/cad/test/check-output.test.mjs': 0.3,
  'packages/cad/test/commands-lib.test.mjs': 0.3,
  'packages/cad/test/fasten-gaps.test.mjs': 0.3,
  'packages/cad/test/feet-frame-reaction.test.mjs': 0.3,
  'packages/cad/test/gear-mesh-addendum.test.mjs': 0.3, // (an estimate, new with issue #591: 16 s on a laptop)
  'packages/cad/test/links.test.mjs': 0.3,
  'packages/cad/test/names.test.mjs': 0.3,
  'packages/cad/test/check-project-file.test.mjs': 0.3, // (an estimate, new with issue #999: 22 s here, beside other work)
  'packages/cad/test/overlap-seams.test.mjs': 0.3,
  'packages/cad/test/panel-clip-nut.test.mjs': 0.3,
  'packages/cad/test/program-limits.test.mjs': 0.3, // (an estimate, new with issue #812: 20 s on a laptop)
  'packages/cad/test/rod-sag-screw-buckling.test.mjs': 0.3,
  'packages/cad/test/sandbox-prototype-reads.test.mjs': 0.3,
  'packages/flexures/test/lamina-frame-shot.test.mjs': 0.3,
  // These took less than 0.3 minutes in those runs (docs-site builds the site as it loads, which a sum of its tests'
  // times leaves out). They are kept out of the quick job, which had come near its limit, then ten minutes, on slow
  // runners (2026-12-23), and count here for the least a file in the table may.
  'packages/cad/test/blind-join-key.test.mjs': 0.3,
  'packages/cad/test/castor-feet.test.mjs': 0.3,
  'packages/cad/test/edit-defects.test.mjs': 0.3,
  'packages/cad/test/fit-ranges.test.mjs': 0.3,
  'packages/cad/test/frame-model.test.mjs': 0.3,
  'packages/cad/test/frame-tip.test.mjs': 0.3,
  'packages/cad/test/guide-own-sets.test.mjs': 0.3,
  'packages/cad/test/print-cache.test.mjs': 0.3,
  'packages/cad/test/print-pose-findings.test.mjs': 0.3,
  'packages/cad/test/showcase-cached.test.mjs': 0.3,
  'packages/cad/test/sourced-figures.test.mjs': 0.3,
  'packages/cad/test/workspace-defects.test.mjs': 0.3,
  'packages/cad/test/workspace-links.test.mjs': 0.3,
  'packages/cad/test/workspace-programs.test.mjs': 0.3,
  'packages/create-rulecad/test/gearbox-shared.test.mjs': 0.3,
  'packages/fea/test.mjs': 0.3,
  'packages/flexures/test/closed.test.mjs': 0.3,
  'packages/flexures/test/lamina-frame-contact.test.mjs': 0.3,
  'packages/flexures/test/lamina-thin-and-unsettled.test.mjs': 0.3,
  'packages/flexures/test/material-and-margin.test.mjs': 0.3,
  'packages/flexures/test/printer-and-pinned-sums.test.mjs': 0.3,
  'packages/flexures/test/readme.test.mjs': 0.3,
  'packages/frames/test/readme.test.mjs': 0.3,
  'test/codes.test.mjs': 0.3,
  'test/docs-site.test.mjs': 0.3,
  'test/exports-documented.test.mjs': 0.3,
};
const QUICK = 0.2; // the minutes a file not in the table counts for
const WARN = 0.5; // the minutes past which a quick file is named in a warning: add it to the table
// A file in the table is named in a warning, in any run, when it took more than this many times its minutes there. The
// table is Linux's times, and Windows, where starting a process takes longer, took half as long again in the three runs
// the table is from, and up to 2.9 times as long: so three times there, or over a dozen files that had not grown would
// be named in every run.
const GROWN = 2,
  GROWN_WINDOWS = 3;

/**
 * The time limit of a test file, in minutes: LIMIT_TIMES its minutes in MINUTES, and never under LEAST. In the three
 * runs the table is from, on every platform, no file took more than 2.9 times its minutes there but one of 0.45
 * minutes, and none came to more than 0.4 of its limit: the slowest was sandbox-stages-forged.test.mjs, 16.6 minutes
 * on Windows, 10.5 in the table, stopped at 52. The slowest file not in the table took half a minute. A file that hangs
 * early in its part (packages/cad/test/board-sandbox.test.mjs hung 75 to 95 seconds into its part five times in
 * December 2026) is stopped ten minutes in, where the job's own limit stopped it at 50. (Its cause, found with the
 * limits' help: on Node 24 a process that ends by process.exit can wait for ever on V8's helper threads,
 * nodejs/node#64274; cad and its sandbox no longer end that way, packages/cad/test/exit-hang.test.mjs.)
 *
 * The nightly run of the slowest tests (--slow) gives every file SLOW_LIMIT. Three limits hold there, one inside the
 * other: 150 minutes for one process a test starts (PROCESS_LIMIT, packages/cad/test/helpers.mjs), 160 for a file (here)
 * and 180 for the job (.github/workflows/slow-tests.yml). They are set by macOS, whose times spread the most: from 6 to
 * 18 December 2026 the slowest test, the bench quadruped's (bench-leg-crawl and bench-leg-quadruped, a file each), took
 * 13.8 to 80.7 minutes there, 13.8 and 78.8 on one commit (runs 49117759281 and 49130806610), and the whole job 39 to
 * 144. So 160 leaves twice the slowest time seen (79 minutes of room), 150 leaves 69, and the job's 180 leaves 36 past
 * the longest job. From 19 to 25 December the quadruped's took 4.8 to 7.6 minutes on macOS, the slowest file (the
 * examples sweep) 28 to 32 and the job 43 to 53. Don't lower a limit on a few quick nights: a slow macOS runner took
 * nearly six times as long as a quick one. And the macOS job runs every night, not only on some: it is the backstop
 * for the macOS jobs of the test workflow that found no runner (a pull request's quick files, the three parts on main),
 * and at under an hour it has room to.
 */
const LIMIT_TIMES = 5,
  LEAST = 10,
  SLOW_LIMIT = 160;

/**
 * How long a test file may run before it is stopped, in minutes: one limit for every file where `flat` is given (0 for
 * none: Infinity), SLOW_LIMIT in a run of the slowest tests, else LIMIT_TIMES its minutes in the table, at least LEAST.
 * @param {string} file from the repository's root, forward slashes
 * @param {{ flat?: number | null, slow?: boolean }} [o] @param {Record<string, number>} [minutes]
 * @returns {number}
 */
export function fileLimit(file, { flat = null, slow = false } = {}, minutes = MINUTES) {
  if (flat != null) return flat > 0 ? flat : Infinity;
  if (slow) return SLOW_LIMIT;
  return Math.max(LEAST, LIMIT_TIMES * (minutes[file] ?? QUICK));
}

/**
 * Every process under `pid` (its children, theirs, and so on), from a list of [pid, parent] pairs.
 * @param {number} pid @param {[number, number][]} table @returns {number[]}
 */
export function descendants(pid, table) {
  const out = [],
    seen = new Set([pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [p, parent] of table)
      if (seen.has(parent) && !seen.has(p)) {
        seen.add(p);
        out.push(p);
        grew = true;
      }
  }
  return out;
}

// Every running process as [pid, parent] pairs, from ps (macOS and Linux)
function processTable() {
  const r = spawnSync('ps', ['-A', '-o', 'pid=', '-o', 'ppid='], { encoding: 'utf8', timeout: 30_000 });
  return (r.stdout || '')
    .split('\n')
    .map((l) => l.trim().split(/\s+/).map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isInteger));
}

/**
 * Stop a process and every process under it, outright. Ending a process doesn't end the ones it started (on Windows
 * never; elsewhere not those it started itself), and one left running can hold the output of the test run open, so
 * node --test would wait for it all the same. On Windows taskkill /T ends the whole tree; elsewhere each process is
 * found by its parent (ps), first held still (SIGSTOP), so that none starts another while they are gathered, then
 * stopped (SIGKILL: a process blocked in execFileSync can't answer anything gentler).
 * @param {number} pid
 */
export function killTree(pid) {
  if (process.platform === 'win32') {
    const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
    spawnSync(taskkill, ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 60_000 });
    return;
  }
  const signal = (p, s) => {
    try {
      process.kill(p, s);
    } catch {
      // (it has ended already)
    }
  };
  const all = new Set([pid]);
  for (let i = 0; i < 3; i++) {
    const found = descendants(pid, processTable()).filter((p) => !all.has(p));
    for (const p of [pid, ...found]) signal(p, 'SIGSTOP');
    for (const p of found) all.add(p);
    if (!found.length && i) break;
  }
  for (const p of all) signal(p, 'SIGKILL');
}

/** Whether a process is still running. @param {number} pid */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
  }
}

/**
 * Watch the test files' processes as scripts/test-running.mjs notes them in `dir`, and stop each that runs past its
 * limit (killTree), calling over() with it first. Gives back a function that stops watching.
 * @param {string} dir @param {(file: string) => number} limitOf minutes, from a file's absolute path
 * @param {(o: { file: string, minutes: number, waiting?: { call: string, command: string, since: number, from: string[] } }) => void} over
 *   given the file, its limit, and what it was waiting on, where it was blocked in a process it had started
 * @param {number} [every] how often to look, in milliseconds
 * @returns {() => void}
 */
export function watchFiles(dir, limitOf, over, every = 5000) {
  const look = () => {
    let names = [];
    try {
      names = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
    } catch {
      return;
    }
    for (const n of names) {
      let note;
      try {
        note = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
      } catch {
        continue; // (being written, or just taken away as its file ended)
      }
      const minutes = limitOf(note.file);
      if (!(Date.now() - note.start > minutes * 60_000)) continue;
      fs.rmSync(path.join(dir, n), { force: true });
      // (a file's process stopped from outside, the system's out-of-memory killer say, can't take its note away: it is
      // not named as one that ran too long, and its number, which may be another process's by now, is left alone)
      if (!alive(note.pid)) continue;
      over({ file: note.file, minutes, waiting: note.waiting });
      killTree(note.pid);
    }
  };
  const timer = setInterval(look, every);
  return () => clearInterval(timer);
}

/** A number of minutes as it is said: "10 minutes", "3 seconds". @param {number} m */
const said = (m) => (m >= 1 ? `${+m.toFixed(1)} minutes` : `${+(m * 60).toFixed(1)} seconds`);

/** Every test file, as paths from the repository's root with forward slashes, sorted. @param {string} [root] @returns {string[]} */
export function testFiles(root = ROOT) {
  const out = [];
  const list = (dir, keep) => {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) return [];
    return fs
      .readdirSync(abs, { withFileTypes: true })
      .filter(keep)
      .map((d) => `${dir}/${d.name}`);
  };
  for (const pkg of list('packages', (d) => d.isDirectory())) {
    if (fs.existsSync(path.join(root, pkg, 'test.mjs'))) out.push(`${pkg}/test.mjs`);
    out.push(...list(`${pkg}/test`, (d) => d.isFile() && d.name.endsWith('.test.mjs')));
  }
  out.push(...list('test', (d) => d.isFile() && d.name.endsWith('.test.mjs')));
  return out.sort();
}

/**
 * The files of part `index` (1 to `total`): the slowest first, each to the part with the fewest minutes so far (the
 * first such part on a tie), so every file is in exactly one part and the parts take about as long as each other.
 * @param {string[]} files @param {number} index @param {number} total @param {Record<string, number>} [minutes]
 * @returns {string[]}
 */
export function shard(files, index, total, minutes = MINUTES) {
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(index) || index < 1 || index > total)
    throw new Error(`--shard is a part and how many parts, as 2/3 (got ${index}/${total})`);
  const cost = (f) => minutes[f] ?? QUICK;
  const order = [...files].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : a > b ? 1 : 0));
  const load = new Array(total).fill(0),
    parts = Array.from({ length: total }, () => /** @type {string[]} */ ([]));
  for (const f of order) {
    const i = load.indexOf(Math.min(...load));
    parts[i].push(f);
    load[i] += cost(f);
  }
  return parts[index - 1].sort();
}

/** The quick files, under 18 seconds: those not in MINUTES. @param {string[]} files @param {Record<string, number>} [minutes] */
export const quick = (files, minutes = MINUTES) => files.filter((f) => !(f in minutes));

/**
 * The files that hold a test marked SLOW: SLOW given as a test's option in any form, `test('...', SLOW, ...)`,
 * `test(name, SLOW, ...)`, `test(name, { ...SLOW, timeout }, ...)` or `{ timeout, ...SLOW }`, whatever the name is written as.
 * @param {string[]} files @param {string} [root]
 */
export const slow = (files, root = ROOT) =>
  files.filter((f) => /(?:[,({]|\.\.\.)\s*SLOW\s*[,)}]/.test(fs.readFileSync(path.join(root, f), 'utf8')));

/**
 * What a run's times say, from the seconds each file's tests took (scripts/test-times.mjs): `warnings`, one for each
 * quick file (not in MINUTES) that took more than half a minute, when the run was the quick one, on Linux (the table's
 * minutes are Linux's: a file put in it for being slow on macOS or Windows alone would no longer run there on a pull
 * request, issue #655), and one for each file in MINUTES that took more than GROWN times its minutes there
 * (GROWN_WINDOWS on Windows), on every platform, in any run but one of the slowest tests (`slow`), which run beside a
 * file's others and are not in its minutes (this one names only files the table already holds, so it moves none out
 * of the quick files); and `summary`, a table of every file that took 0.3 minutes or more, beside its time in MINUTES,
 * slowest first, for refreshing it.
 * @param {Record<string, number>} seconds file (from the repository's root, forward slashes) to seconds
 * @param {{ quick?: boolean, slow?: boolean, platform?: string }} [o] platform: process.platform's name for where it
 *   ran (Linux when not given)
 * @param {Record<string, number>} [minutes]
 * @returns {{ warnings: string[], summary: string }}
 */
export function timesReport(seconds, o = {}, minutes = MINUTES) {
  const rows = Object.entries(seconds)
    .map(([f, s]) => /** @type {[string, number]} */ ([f, s / 60]))
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const platform = o.platform ?? 'linux';
  const most = platform === 'win32' ? GROWN_WINDOWS : GROWN;
  const warnings = [];
  for (const [f, m] of rows) {
    if (!(f in minutes)) {
      if (o.quick && platform === 'linux' && m > WARN)
        warnings.push(
          `${f} took ${m.toFixed(1)} minutes, and the quick jobs run only files that take under 0.3: add it to MINUTES in scripts/test.mjs, so that it runs in the parts alone`,
        );
    } else if (!o.slow && m > most * minutes[f])
      warnings.push(
        `${f} took ${m.toFixed(1)} minutes, more than ${most === 2 ? 'twice' : `${most} times`} the ${minutes[f]} it has in MINUTES in scripts/test.mjs: when run after run says so, find what made it slow, or give it its new time there, so that the parts stay even and its time limit fits`,
      );
  }
  const slower = rows.filter(([, m]) => m >= 0.3);
  const summary = slower.length
    ? [
        '| test file | minutes in this run | minutes in MINUTES |',
        '|---|---|---|',
        ...slower.map(
          ([f, m]) => `| ${f} | ${m.toFixed(1)} | ${f in minutes ? minutes[f] : 'none: counted as quick'} |`,
        ),
      ].join('\n')
    : '';
  return { warnings, summary };
}

// A word on the command line that names a test file: test.mjs, or a name ending .test.mjs or .browser.mjs
const TEST_FILE = /(^|[\\/])test\.mjs$|\.(test|browser)\.mjs$/;

/**
 * The test files named on the command line, as the run names them: from `root`, with forward slashes. Each is read
 * from `cwd` first, then from `root`; a name that is neither is refused, rather than run as nothing.
 * @param {string[]} names @param {string} [root] @param {string} [cwd]
 * @returns {string[]}
 */
export function namedFiles(names, root = ROOT, cwd = process.cwd()) {
  return names.map((n) => {
    const abs = [path.resolve(cwd, n), path.resolve(root, n)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
    const where = path.resolve(cwd) === path.resolve(root) ? root : `${cwd} or from ${root}`;
    if (!abs)
      throw new Error(
        `There is no test file ${JSON.stringify(n)}, looked for from ${where}: give its path from the repository's root, as packages/gears/test.mjs`,
      );
    const rel = path.relative(root, abs);
    return rel.startsWith('..') || path.isAbsolute(rel) ? abs : rel.split(path.sep).join('/');
  });
}

/**
 * What a command line asks for: `{ shard: [i, n] | null, quick, slow, fileMinutes, root, files, rest }`. fileMinutes
 * is one time limit for every file (--file-minutes, else RULECAD_TEST_FILE_MINUTES; null: each file's own,
 * fileLimit), root the folder whose test files run (--root; null: this repository), files the test files named (test.mjs
 * or a name ending .test.mjs: only those run), rest what goes to node --test.
 * @param {string[]} argv @param {Record<string, string | undefined>} [env]
 */
export function options(argv, env = process.env) {
  const o = {
    shard: /** @type {[number, number] | null} */ (null),
    quick: false,
    slow: false,
    fileMinutes: /** @type {number | null} */ (null),
    root: /** @type {string | null} */ (null),
    files: /** @type {string[]} */ ([]),
    rest: /** @type {string[]} */ ([]),
  };
  const value = (a, i, name) => (a === name ? argv[i + 1] : a.slice(name.length + 1));
  const minutes = (v, from) => {
    const n = Number(v);
    if (v == null || v === '' || !Number.isFinite(n) || n < 0)
      throw new Error(
        `${from} is how many minutes one test file may run, as 20 (0 for no limit) (got ${v == null ? 'nothing' : JSON.stringify(v)})`,
      );
    return n;
  };
  if (env.RULECAD_TEST_FILE_MINUTES != null && env.RULECAD_TEST_FILE_MINUTES !== '')
    o.fileMinutes = minutes(env.RULECAD_TEST_FILE_MINUTES, 'RULECAD_TEST_FILE_MINUTES');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--quick') o.quick = true;
    else if (a === '--slow') o.slow = true;
    else if (a === '--shard' || a.startsWith('--shard=')) {
      const v = value(a, i, '--shard'),
        m = /^(\d+)\/(\d+)$/.exec(v || '');
      if (a === '--shard') i++;
      if (!m)
        throw new Error(
          `--shard is a part and how many parts, as 2/3 (got ${v === undefined ? 'nothing' : JSON.stringify(v)})`,
        );
      o.shard = [Number(m[1]), Number(m[2])];
    } else if (a === '--file-minutes' || a.startsWith('--file-minutes=')) {
      o.fileMinutes = minutes(value(a, i, '--file-minutes'), '--file-minutes');
      if (a === '--file-minutes') i++;
    } else if (a === '--root' || a.startsWith('--root=')) {
      const v = value(a, i, '--root');
      if (a === '--root') i++;
      if (!v) throw new Error('--root is the folder whose test files run (got nothing)');
      o.root = path.resolve(v);
    } else if (!a.startsWith('-') && TEST_FILE.test(a)) o.files.push(a);
    else o.rest.push(a);
  }
  // (--quick with --shard is a part of the quick files: the two quick jobs of CI)
  if (o.slow && (o.quick || o.shard))
    throw new Error(
      '--slow chooses the files, and so do --quick and --shard: give one of them (or --quick with --shard, for a part of the quick files)',
    );
  if (o.files.length && (o.quick || o.slow || o.shard))
    throw new Error(
      `${o.files.join(', ')}: name the test files, or choose them with --shard, --quick or --slow, not both (to run the ` +
        'slowest tests in a file named, set RULECAD_SLOW_TESTS=1)',
    );
  return o;
}

/**
 * The files a command line chooses, from every test file: those it names; or a part of them all (--shard) or, with
 * --quick, of the quick ones; or the quick ones; or those with the slowest tests; or, with none of these, all.
 * @param {string[]} all every test file (testFiles) @param {ReturnType<typeof options>} o @param {string} [root]
 * @returns {string[]}
 */
export function chosen(all, o, root = ROOT) {
  if (o.files.length) return namedFiles(o.files, root);
  if (o.shard) return shard(o.quick ? quick(all) : all, ...o.shard);
  if (o.quick) return quick(all);
  return o.slow ? slow(all, root) : all;
}

if (startedDirectly(import.meta.url)) {
  let o;
  try {
    o = options(process.argv.slice(2));
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(2);
  }
  const root = o.root ?? ROOT;
  const all = testFiles(root);
  let files;
  try {
    files = chosen(all, o, root);
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(2);
  }
  // (node --test given no files looks for tests everywhere, node_modules' own among them)
  if (!files.length) {
    console.log('no test files in this part');
    process.exit(0);
  }
  // The run's temporary folders, removed when it ends, however it does. (Tried again for a moment: a process just
  // ended may have been writing in one.)
  const folders = /** @type {string[]} */ ([]);
  const folder = (name) => {
    folders.push(fs.mkdtempSync(path.join(os.tmpdir(), name)));
    return folders[folders.length - 1];
  };
  const tidy = () => {
    for (const d of folders) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  // Stopped from outside: node --test, every test file's process and every process under them are ended, or they would
  // go on with nothing watching their time limits, and the folders are removed. Listened for before the first folder is
  // made; the runner is set by the time a signal can be answered. The exit is a stopped command's, 128 and the signal's
  // number. On Windows only Ctrl+C (SIGINT) and a closed console window (SIGHUP) reach a process: it has no SIGTERM,
  // and a kill from another process there ends this one outright, so nothing can be tidied then.
  let runner = /** @type {import('node:child_process').ChildProcess | null} */ (null);
  for (const signal of /** @type {NodeJS.Signals[]} */ (['SIGTERM', 'SIGINT', 'SIGHUP']))
    process.on(signal, () => {
      if (runner?.pid) killTree(runner.pid);
      try {
        tidy();
      } finally {
        console.error(`\nStopped from outside (${signal}): the tests that were running were ended, so this run fails.`);
        process.exit(128 + os.constants.signals[signal]);
      }
    });
  // Where each file's process notes itself as running (scripts/test-running.mjs), for the time limit
  const running = folder('rulecad-test-running-');
  // (cad's cache key, packages/cad/lib/cache-file.mjs: the tests' own, in the system's temporary folder, never the
  // user's in ~/.config/rulecad)
  const env = {
    ...process.env,
    CAD_CACHE_KEY: process.env.CAD_CACHE_KEY || path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key'),
    RULECAD_TEST_RUNNING: running,
    ...(o.slow ? { RULECAD_SLOW_TESTS: '1' } : {}),
  };
  const which = o.files.length
    ? ', those named'
    : `${o.quick ? ', the quick ones' : o.slow ? ', those with the slowest tests' : ''}${o.shard ? `, part ${o.shard[0]} of ${o.shard[1]}` : ''}`;
  console.log(`${files.length} of ${all.length} test files${which}`);
  // (beside the usual report, scripts/test-times.mjs writes each file's time to a file of its own, unless the line
  // names a reporter itself)
  const timed = !o.rest.some((a) => a.startsWith('--test-reporter'));
  const timesFile = path.join(folder('rulecad-test-times-'), 'times.json');
  const reporters = timed
    ? [
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        `--test-reporter=${pathToFileURL(path.join(ROOT, 'scripts', 'test-times.mjs')).href}`,
        `--test-reporter-destination=${timesFile}`,
      ]
    : [];
  // A file's path as the tests name it, from the repository's root (or --root) with forward slashes (node --test
  // gives each file's process its path from where it runs, which may be the real path of a linked folder)
  const realRoot = fs.realpathSync(root);
  const named = (abs) => {
    const rel = [root, realRoot].map((r) => path.relative(r, abs)).find((r) => !r.startsWith('..')) ?? abs;
    return rel.split(path.sep).join('/');
  };
  const limits = { flat: o.fileMinutes, slow: o.slow },
    limitOf = (abs) => fileLimit(named(abs), limits);
  const stopped = /** @type {string[]} */ ([]);
  const least = Math.min(...files.map((f) => fileLimit(f, limits)));
  const unwatch = Number.isFinite(least)
    ? watchFiles(
        running,
        limitOf,
        ({ file, minutes, waiting }) => {
          const f = named(file),
            line = `${f} ran for more than ${said(minutes)}, the most one test file may run (scripts/test.mjs), so it was stopped, with every process it had started: it may hang. ${
              waiting
                ? `It had been waiting ${said((Date.now() - waiting.since) / 60_000)} on a process it started (${waiting.call}: ${waiting.command}), from ${waiting.from.join(' ')}.`
                : 'It was not waiting on a process it had started: the test it was in is the one node --test lists for it as not finished.'
            } What it printed is above.`;
          stopped.push(f);
          // (on stdout, where GitHub reads its workflow commands: the annotation is shown on the run's page)
          if (process.env.GITHUB_ACTIONS)
            console.log(`::error title=A test file was stopped at its time limit::${line}`);
          console.error(`\n${line}\n`);
        },
        Math.max(100, Math.min(5000, (least * 60_000) / 4)),
      )
    : () => {};
  runner = spawn(
    process.execPath,
    [
      '--import',
      pathToFileURL(path.join(ROOT, 'scripts', 'test-running.mjs')).href,
      '--test',
      ...reporters,
      ...o.rest,
      ...files,
    ],
    { cwd: root, stdio: 'inherit', env },
  );
  const started = runner;
  const status = await new Promise((resolve) => {
    started.on('error', (e) => {
      console.error(`node --test could not start: ${e.message}`);
      resolve(1);
    });
    started.on('exit', (code) => resolve(code ?? 1));
  });
  unwatch();
  if (timed && fs.existsSync(timesFile)) {
    const seconds = Object.fromEntries(
      Object.entries(JSON.parse(fs.readFileSync(timesFile, 'utf8') || '{}')).map(([f, s]) => [named(f), s]),
    );
    const { warnings, summary } = timesReport(seconds, {
      quick: o.quick,
      slow: o.slow || !!process.env.RULECAD_SLOW_TESTS,
      platform: process.platform,
    });
    for (const w of warnings)
      console.log(process.env.GITHUB_ACTIONS ? `::warning title=A test file has grown slow::${w}` : w);
    if (summary && process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `### The slower test files\n\nEach file's tests' minutes in this run, beside the table in scripts/test.mjs that shares the files out.\n\n${summary}\n\n`,
      );
  }
  tidy();
  // (said again at the end, where it is read first: the run's own report may have buried it)
  if (stopped.length) {
    const line = `Stopped at the time limit for one test file, so this run fails: ${stopped.join(', ')}. See issue #798 and "How CI runs the tests" in CONTRIBUTING.md.`;
    console.error(`\n${line}`);
    if (process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Stopped at the time limit\n\n${line}\n\n`);
  }
  process.exit(stopped.length ? 1 : status);
}
