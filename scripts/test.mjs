#!/usr/bin/env node
// Runs the repository's tests with node:test, all of them or a part. `npm test` runs this with no options: every test
// file, as before. CI (.github/workflows/test.yml) runs it in parts, so that no one job waits on the whole suite:
//   node scripts/test.mjs                  every test file: packages/*/test.mjs, packages/*/test/*.test.mjs, test/*.test.mjs
//   node scripts/test.mjs --shard 2/3      the second of three parts; the three parts together hold every file once
//   node scripts/test.mjs --quick          only the files that take under 18 seconds (the quick verdict on a pull request)
//   node scripts/test.mjs --slow           only the files that hold the slowest tests, and those tests run too
//                                          (RULECAD_SLOW_TESTS=1): what the nightly run does
// Anything else on the line goes to node --test, ahead of the files: `npm test -- --test-name-pattern="a yoke"`.
//
// node's own --test-shard splits the files by their place in the list, so two of the slowest could land in one part,
// and a part takes as long as the files in it. This script shares the files out by how long each took on CI instead
// (MINUTES below): the slowest first, each to the part with the least so far. A file not in the table counts as
// quick. The table only steers how the files are shared out and which are quick: a time that has gone stale makes the
// parts less even or the quick job longer, never leaves a file out. Refresh it from the times each run lists in its
// summary (scripts/test-times.mjs measures them) when one part runs much longer than the others, or when the quick job
// warns of a quick file grown slow.
// The slowest tests themselves are marked in their files with an option named SLOW, which skips them unless
// RULECAD_SLOW_TESTS is set (packages/cad/test/helpers.mjs); --slow finds the files that use it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Minutes each slower file took on a Linux runner, with the other files of its part beside it: the sum of its tests'
 * times, the median of three runs (ubuntu, Node 24, the parts of runs 47682138464, 47686139189 and 47694050643 on
 * main, 2026-12-06; the tests marked SLOW left out). The catapult's two files are the times of their tests when they
 * were one file, and cad's *-defects files, new in the last of those runs, take their other two times from the pull
 * request runs 47684397841 and 47695327032. Every file of 0.3 minutes (18 seconds) or more is here: the rest count
 * as quick, and the quick job runs only those, so that it gives its verdict in a few minutes. A quick file that grows
 * past half a minute is named in a warning on the quick job, and every run's summary lists the slower files' times:
 * CONTRIBUTING.md says how to refresh this table from them.
 */
export const MINUTES = {
  'packages/cad/test/frame-sizing.test.mjs': 11,
  'packages/flexures/test/lamina-catapult-broken.test.mjs': 10.8,
  'packages/flexures/test/lamina-catapult.test.mjs': 9,
  'packages/cad/test/sandbox-stages-forged.test.mjs': 6.3,
  'packages/cad/test/machine.test.mjs': 5,
  'packages/cad/test/build.test.mjs': 4,
  'packages/cad/test/frame.test.mjs': 3.8,
  'packages/cad/test/fasten.test.mjs': 3.3,
  'packages/cad/test/guides.test.mjs': 2.9,
  'packages/flexures/test.mjs': 2.9,
  'packages/cad/test/optimise.test.mjs': 2.7,
  'packages/cad/test/frame-checks.test.mjs': 2.6,
  'test/defects-slow.test.mjs': 2.6,
  'packages/create-rulecad/test/sizes-stand.test.mjs': 2.4,
  'packages/cad/test/fittings.test.mjs': 2.4,
  'packages/flexures/test/lamina-body-stress.test.mjs': 2.3,
  'packages/topopt/test.mjs': 2.2,
  'packages/cad/test/output-writes-kit.test.mjs': 2,
  'packages/cad/test/gears.test.mjs': 2,
  'packages/cad/test/edit.test.mjs': 2,
  'packages/frames/test.mjs': 2,
  'packages/cad/test/frame-size-write.test.mjs': 1.7,
  'packages/cad/test/printed-beams.test.mjs': 1.6,
  'packages/cad/test/machine-defects.test.mjs': 1.3,
  'packages/cad/test/frame-bays.test.mjs': 1.2,
  'packages/cad/test/guide-own-sets.test.mjs': 1.2, // (an estimate, new with issue #753: two half-minute checks)
  'packages/cad/test/measure.test.mjs': 1.2,
  'packages/cad/test/rules.test.mjs': 1.2,
  'packages/create-rulecad/test/arm-sizes.test.mjs': 1.2, // (an estimate, new with issue #429: 66 s here, nine part checks)
  'packages/cad/test/board-sandbox.test.mjs': 1.1,
  'packages/cad/test/feet-sideways.test.mjs': 1,
  'packages/cad/test/release-reads.test.mjs': 1,
  'packages/cad/test/frame-generator-limits.test.mjs': 1,
  'packages/cad/test/sandbox-assemblies.test.mjs': 0.9,
  'packages/cad/test/frame-size-joins.test.mjs': 0.8,
  'packages/cad/test/braces-rack.test.mjs': 0.8,
  'packages/cad/test/mechanisms.test.mjs': 0.8,
  'packages/cad/test/sandbox-limits.test.mjs': 0.8,
  'packages/flexures/test/lamina-body-shot.test.mjs': 0.7,
  'packages/pcb/test.mjs': 0.7,
  'packages/cad/test/motors.test.mjs': 0.7,
  'packages/cad/test/frame-sag.test.mjs': 0.7,
  'packages/fixings/test/print-up-from-bed.test.mjs': 0.7,
  'packages/cad/test/holds.test.mjs': 0.7,
  'packages/cad/test/start.test.mjs': 0.7,
  'packages/cad/test/release-faults.test.mjs': 0.7,
  'packages/gears/test.mjs': 0.6,
  'packages/fixings/test.mjs': 0.6,
  'packages/cad/test/jig-defects.test.mjs': 0.6,
  'packages/cad/test/sandbox-linked-design.test.mjs': 0.6,
  'packages/cad/test/frame-defects.test.mjs': 0.5,
  'packages/cad/test/cache-trust.test.mjs': 0.5,
  'packages/cad/test/belt-tension-spans.test.mjs': 0.5,
  'packages/cad/test/release-cases.test.mjs': 0.5,
  'packages/flexures/test/lamina-frame-contact.test.mjs': 0.5,
  'packages/cad/test/measured.test.mjs': 0.5,
  'packages/cad/test/set-printer-text.test.mjs': 0.4,
  'packages/cad/test/fasten-gaps.test.mjs': 0.4,
  'packages/cad/test/design-writes.test.mjs': 0.4,
  'packages/cad/test/workspace-links.test.mjs': 0.4,
  'packages/cad/test/links.test.mjs': 0.4,
  'packages/fea/test.mjs': 0.4,
  'packages/cad/test/castor-feet.test.mjs': 0.4,
  'packages/cad/test/feet-frame-reaction.test.mjs': 0.4,
  'packages/cad/test/join-drop.test.mjs': 0.4,
  'packages/cad/test/gear-mesh-plane.test.mjs': 0.4,
  'packages/cad/test/assembly.test.mjs': 0.4,
  'packages/cad/test/print-pose-findings.test.mjs': 0.4,
  'packages/cad/test/rod-sag-screw-buckling.test.mjs': 0.4,
  'packages/flexures/test/lamina-thin-and-unsettled.test.mjs': 0.4,
  'packages/flexures/test/material-and-margin.test.mjs': 0.4,
  'packages/cad/test/assembly-fits-defects.test.mjs': 0.4,
  'packages/cad/test/overlap-seams.test.mjs': 0.4,
  'packages/cad/test/sandbox-reply.test.mjs': 0.3,
  'packages/cad/test/sandbox.test.mjs': 0.3,
  'packages/cad/test/blind-join-key.test.mjs': 0.3,
  'packages/cad/test/examples.test.mjs': 0.3,
  'packages/cad/test/workspace-defects.test.mjs': 0.3,
  'packages/cad/test/fasten-pilot-size.test.mjs': 0.3,
  'packages/cad/test/edit-defects.test.mjs': 0.3,
  'packages/cad/test/frame-tip.test.mjs': 0.3,
  'packages/flexures/test/printer-and-pinned-sums.test.mjs': 0.3,
  'packages/flexures/test/lamina-frame-shot.test.mjs': 0.3,
  'packages/flexures/test/closed.test.mjs': 0.3,
  'packages/cad/test/workspace-programs.test.mjs': 0.3,
  'packages/cad/test/print-cache.test.mjs': 0.3,
  'test/defects.test.mjs': 0.3,
  'packages/cad/test/names.test.mjs': 0.3,
  'packages/cad/test/sandbox-imports.test.mjs': 0.3,
};
const QUICK = 0.2; // the minutes a file not in the table counts for
const WARN = 0.5; // the minutes past which a quick file is named in a warning: add it to the table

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
 * quick file (not in MINUTES) that took more than half a minute, when the run was the quick one; and `summary`, a
 * table of every file that took 0.3 minutes or more, beside its time in MINUTES, slowest first, for refreshing it.
 * @param {Record<string, number>} seconds file (from the repository's root, forward slashes) to seconds
 * @param {{ quick?: boolean }} [o] @param {Record<string, number>} [minutes]
 * @returns {{ warnings: string[], summary: string }}
 */
export function timesReport(seconds, o = {}, minutes = MINUTES) {
  const rows = Object.entries(seconds)
    .map(([f, s]) => /** @type {[string, number]} */ ([f, s / 60]))
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const warnings = o.quick
    ? rows
        .filter(([f, m]) => !(f in minutes) && m > WARN)
        .map(
          ([f, m]) =>
            `${f} took ${m.toFixed(1)} minutes, and the quick job runs only files that take under 0.3: add it to MINUTES in scripts/test.mjs, so that it runs in the parts alone`,
        )
    : [];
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

/** What a command line asks for: `{ shard: [i, n] | null, quick, slow, rest }`. @param {string[]} argv */
export function options(argv) {
  const o = {
    shard: /** @type {[number, number] | null} */ (null),
    quick: false,
    slow: false,
    rest: /** @type {string[]} */ ([]),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--quick') o.quick = true;
    else if (a === '--slow') o.slow = true;
    else if (a === '--shard' || a.startsWith('--shard=')) {
      const v = a === '--shard' ? argv[++i] : a.slice('--shard='.length),
        m = /^(\d+)\/(\d+)$/.exec(v || '');
      if (!m)
        throw new Error(
          `--shard is a part and how many parts, as 2/3 (got ${v === undefined ? 'nothing' : JSON.stringify(v)})`,
        );
      o.shard = [Number(m[1]), Number(m[2])];
    } else o.rest.push(a);
  }
  if ([o.quick, o.slow, !!o.shard].filter(Boolean).length > 1)
    throw new Error('--shard, --quick and --slow each choose the files: give one of them');
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let o;
  try {
    o = options(process.argv.slice(2));
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(2);
  }
  const all = testFiles();
  const files = o.shard ? shard(all, ...o.shard) : o.quick ? quick(all) : o.slow ? slow(all) : all;
  // (node --test given no files looks for tests everywhere, node_modules' own among them)
  if (!files.length) {
    console.log('no test files in this part');
    process.exit(0);
  }
  // (cad's cache key, packages/cad/lib/cache-file.mjs: the tests' own, in the system's temporary folder, never the
  // user's in ~/.config/rulecad)
  const env = {
    ...process.env,
    CAD_CACHE_KEY: process.env.CAD_CACHE_KEY || path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key'),
    ...(o.slow ? { RULECAD_SLOW_TESTS: '1' } : {}),
  };
  console.log(
    `${files.length} of ${all.length} test files${o.shard ? `, part ${o.shard[0]} of ${o.shard[1]}` : o.quick ? ', the quick ones' : o.slow ? ', those with the slowest tests' : ''}`,
  );
  // (beside the usual report, scripts/test-times.mjs writes each file's time to a file of its own, unless the line
  // names a reporter itself)
  const timed = !o.rest.some((a) => a.startsWith('--test-reporter'));
  const timesFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-test-times-')), 'times.json');
  const reporters = timed
    ? [
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        `--test-reporter=${pathToFileURL(path.join(ROOT, 'scripts', 'test-times.mjs')).href}`,
        `--test-reporter-destination=${timesFile}`,
      ]
    : [];
  const r = spawnSync(process.execPath, ['--test', ...reporters, ...o.rest, ...files], {
    cwd: ROOT,
    stdio: 'inherit',
    env,
  });
  if (timed && fs.existsSync(timesFile)) {
    const seconds = Object.fromEntries(
      Object.entries(JSON.parse(fs.readFileSync(timesFile, 'utf8') || '{}')).map(([f, s]) => [
        path.relative(ROOT, f).split(path.sep).join('/'),
        s,
      ]),
    );
    const { warnings, summary } = timesReport(seconds, o);
    for (const w of warnings)
      console.log(process.env.GITHUB_ACTIONS ? `::warning title=A quick test file has grown slow::${w}` : w);
    if (summary && process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `### The slower test files\n\nEach file's tests' minutes in this run, beside the table in scripts/test.mjs that shares the files out.\n\n${summary}\n\n`,
      );
  }
  fs.rmSync(path.dirname(timesFile), { recursive: true, force: true });
  process.exit(r.status ?? 1);
}
