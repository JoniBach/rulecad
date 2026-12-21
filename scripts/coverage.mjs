#!/usr/bin/env node
// How much of each quick package's code its own tests run: line, branch and function coverage, measured by node's own
// test runner (issue #453). The weekly coverage workflow (.github/workflows/coverage.yml) runs it, so that coverage
// falling is seen: it prints a table, adds it to the run's summary on GitHub, and fails when a package's branch
// coverage falls under its floor below. Branch coverage is the one held: a line can run without every way through it
// running (an if whose else never happens), so line figures read higher than what is tested.
//   node scripts/coverage.mjs                 every package below, one after another (about an hour and ten minutes
//                                             on a laptop in December 2026, a third of it topopt's solver)
//   node scripts/coverage.mjs --only fit      the named packages only (a comma between several)
// Each package's own source is measured, run by its own tests (packages/<name>/test.mjs and test/*.test.mjs); its
// tests, other packages and pcb's vendored Gerber writer are left out. Not measured: the slow packages (cad, flexures,
// create-rulecad: an hour and more under coverage), the viewer (its page runs in a browser) and rules (rule data, no
// code). A test marked todo that fails is not counted as failed, as in the test runs.
//
// The floors are each package's branch coverage when they were set (December 2026, Node 24, on a Mac), less a point
// and rounded down, so that a test taken away or a new branch left untested shows while noise does not. pcb's was
// measured with KiCad hidden, as on the runner, where its tests of KiCad skip. When tests are added and a package's
// figure rises well clear of its floor, raise the floor with it; never lower one to let a change through without
// saying why in its pull request.
import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { testFiles } from './test.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Each measured package's floor: the lowest branch coverage, in per cent, the weekly run lets pass. */
export const FLOORS = {
  fea: 93, // 94.7
  fit: 93, // 94.8
  fixings: 85, // 86.4
  frames: 85, // 86.8
  gears: 88, // 89.6
  'keyboard-layout': 86, // 87.5
  'model-link': 90, // 91.0
  motors: 93, // 94.8
  pcb: 89, // 90.1, KiCad hidden
  printcheck: 94, // 95.6
  robots: 88, // 89.3
  shapes: 92, // 93.5
  smooth: 86, // 87.0
  topopt: 95, // 96.0
  variables: 93, // 94.9
  versions: 85, // 86.7
};

/**
 * The options: --only <names> (a comma between several) picks packages from FLOORS.
 * @param {string[]} argv @returns {{ only: string[] | null }}
 */
export function options(argv) {
  const i = argv.findIndex((a) => a === '--only' || a.startsWith('--only='));
  if (i < 0) return { only: null };
  const value = argv[i].includes('=') ? argv[i].slice(7) : argv[i + 1];
  if (!value) throw new Error('--only takes a package name, or several with commas: --only fit,versions');
  const only = value.split(',').map((s) => s.trim());
  const unknown = only.filter((n) => !Object.hasOwn(FLOORS, n));
  if (unknown.length)
    throw new Error(
      `not a package this script measures: ${unknown.join(', ')} (it measures ${Object.keys(FLOORS).join(', ')})`,
    );
  return { only };
}

/**
 * A package's coverage, measured by running its own tests: { line, branch, functions } in per cent, the tests that
 * failed, and the files measured.
 * @param {string} name a package folder's name
 * @returns {Promise<{ line: number, branch: number, functions: number, failed: string[], files: number }>}
 */
export async function measure(name) {
  const files = testFiles(ROOT)
    .filter((f) => f.startsWith(`packages/${name}/`))
    .map((f) => path.join(ROOT, f));
  if (!files.length) throw new Error(`packages/${name} has no tests to measure it by`);
  const own = `packages/${name}`;
  let totals = null,
    measured = 0;
  const failed = [];
  const stream = run({
    files,
    concurrency: 2,
    coverage: true,
    cwd: ROOT,
    coverageIncludeGlobs: [`${own}/**/*.mjs`, `${own}/**/*.js`],
    coverageExcludeGlobs: [`${own}/test.mjs`, `${own}/test/**`, `${own}/vendor/**`, '**/node_modules/**'],
  });
  for await (const event of stream) {
    if (event.type === 'test:fail' && event.data.todo === undefined && event.data.details?.type !== 'suite')
      failed.push(`${event.data.name} (${path.relative(ROOT, event.data.file ?? '')})`);
    if (event.type === 'test:coverage') {
      totals = event.data.summary.totals;
      measured = event.data.summary.files.length;
    }
  }
  if (!totals || !measured) throw new Error(`node's test runner measured none of packages/${name}'s own files`);
  return {
    line: totals.coveredLinePercent,
    branch: totals.coveredBranchPercent,
    functions: totals.coveredFunctionPercent,
    failed,
    files: measured,
  };
}

const pct = (x) => x.toFixed(1);

async function main(argv) {
  const { only } = options(argv);
  const names = only ?? Object.keys(FLOORS);
  const rows = [],
    faults = [];
  for (const name of names) {
    const r = await measure(name),
      floor = FLOORS[name];
    const under = r.branch < floor;
    rows.push(
      `| ${name} | ${pct(r.line)} | ${pct(r.branch)} | ${floor} | ${pct(r.functions)} | ${r.files} | ${under ? 'under its floor' : r.failed.length ? `${r.failed.length} tests failed` : 'ok'} |`,
    );
    console.log(
      `${name}: lines ${pct(r.line)}%, branches ${pct(r.branch)}% (floor ${floor}%), functions ${pct(r.functions)}%, ${r.files} files`,
    );
    if (under)
      faults.push(
        `${name}'s branch coverage is ${pct(r.branch)}%, under its floor of ${floor}%: a test was taken away, or new code came without tests of each way through it. Add those tests (or, if the fall is meant, lower the floor in scripts/coverage.mjs and say why in the pull request)`,
      );
    for (const t of r.failed) faults.push(`${name}: a test failed under coverage: ${t}`);
  }
  const table = [
    '### Test coverage of the quick packages',
    '',
    "Per cent of each package's own code its own tests run (node --test --experimental-test-coverage). Branch coverage is held to the floor.",
    '',
    '| package | lines | branches | floor | functions | files | |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...rows,
    '',
  ].join('\n');
  console.log(`\n${table}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  if (faults.length) {
    for (const f of faults) console.error(f);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 2;
  });
