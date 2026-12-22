// The guards of issue #453 hold: the weekly coverage run (.github/workflows/coverage.yml, scripts/coverage.mjs)
// measures every quick package against a branch floor, pcb's KiCad tests run in a job with KiCad installed
// (.github/workflows/kicad.yml), and the time budgets taken out of the tests are kept in scripts/bench.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FLOORS, options } from '../scripts/coverage.mjs';
import { testFiles } from '../scripts/test.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
// The packages coverage.mjs leaves out, and why: an hour and more under coverage, a page run in a browser, or no code
const LEFT_OUT = ['cad', 'create-rulecad', 'flexures', 'rules', 'viewer'];

test('the coverage workflow runs weekly and by hand, read-only, within a limit, and runs the coverage script', () => {
  const yml = read('.github/workflows/coverage.yml');
  assert.match(yml, /schedule:\n\s+- cron: '\d+ \d+ \* \* [0-6]'/, 'once a week, on one day');
  assert.match(yml, /^ {2}workflow_dispatch:/m, 'and by hand');
  assert.doesNotMatch(yml, /^ {2}(pull_request|push):/m, 'it stops no pull request');
  assert.match(yml, /^permissions:\n {2}contents: read$/m);
  assert.match(yml, /timeout-minutes: \d+/);
  assert.match(yml, /run: node scripts\/coverage\.mjs$/m);
});

test('every package with tests is measured against a floor, or left out by name', () => {
  const tested = [
    ...new Set(
      testFiles(ROOT)
        .filter((f) => f.startsWith('packages/'))
        .map((f) => f.split('/')[1]),
    ),
  ].sort();
  assert.deepEqual(
    [...Object.keys(FLOORS), ...LEFT_OUT].sort(),
    tested,
    'a package with tests is in FLOORS (scripts/coverage.mjs), or among the slow ones it leaves out',
  );
  for (const [name, floor] of Object.entries(FLOORS))
    assert.ok(Number.isInteger(floor) && floor >= 50 && floor < 100, `${name}'s floor is a whole per cent: ${floor}`);
});

test('the coverage script takes --only, and refuses a package it does not measure, by name', () => {
  assert.deepEqual(options([]), { only: null });
  assert.deepEqual(options(['--only', 'fit,versions']), { only: ['fit', 'versions'] });
  assert.deepEqual(options(['--only=fit']), { only: ['fit'] });
  assert.throws(() => options(['--only']), /--only takes a package name/);
  assert.throws(() => options(['--only', 'cad']), /not a package this script measures: cad/);
});

test("pcb's tests run with KiCad 10 installed, on pull requests that change pcb and weekly", () => {
  const yml = read('.github/workflows/kicad.yml');
  assert.match(yml, /pull_request:\n\s+paths:\n(\s+- .*\n)*\s+- packages\/pcb\/\*\*/);
  assert.match(yml, /schedule:\n\s+- cron: '\d+ \d+ \* \* [0-6]'/);
  assert.match(yml, /runs-on: ubuntu-24\.04/, "the release KiCad's archive is built for");
  assert.match(yml, /add-apt-repository --yes ppa:kicad\/kicad-10\.0-releases/);
  assert.match(yml, /apt-get install --yes --no-install-recommends kicad\n/);
  assert.match(yml, /10\.0\.\*\) ;;/, 'the version installed is checked');
  assert.match(yml, /kicadCli\(\)/, 'pcb finds it, so its KiCad tests do not skip');
  assert.match(yml, /run: node --test [^\n]*packages\/pcb\/test\.mjs packages\/pcb\/test\/\*\.test\.mjs/);
  assert.match(yml, /^permissions:\n {2}contents: read$/m);
  assert.match(yml, /timeout-minutes: \d+/);
});

test('the time budgets live in the benchmark script, which runs and says each one', () => {
  // (only that it runs and reports: whether a time is within its budget is for a quiet machine, not a test)
  const r = spawnSync(process.execPath, ['scripts/bench.mjs', '--only', 'refused'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
    killSignal: 'SIGKILL',
  });
  assert.ok(r.status === 0 || r.status === 1, r.stderr);
  assert.match(
    r.stdout,
    /^(within|OVER {2}) {2}model-link: a link of 400 copies .* refused: \d+ ms \(budget 2,000 ms\)$/m,
  );
  const none = spawnSync(process.execPath, ['scripts/bench.mjs', '--only', 'no such thing'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
    killSignal: 'SIGKILL',
  });
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no benchmark's name holds "no such thing"/);
});
