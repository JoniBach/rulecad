// How scripts/test.mjs keeps the quick job quick: the files that take 18 seconds or more are in its table of times
// (MINUTES) and run only in the parts; each run measures every file's time (scripts/test-times.mjs), warns on the quick
// job of a quick file grown past half a minute, and in any run of a file that took far longer than its time in the
// table, and lists the slower files' times in its summary. And --slow finds every
// file with a test marked SLOW, whatever its name is written as.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { testFiles, quick, slow, shard, timesReport, MINUTES } from '../scripts/test.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** A scratch folder with test files in it, removed after `fn`. @param {Record<string, string>} files @param {(dir: string) => void} fn */
function scratch(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-test-times-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), text);
    }
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// (the option's name put together, so that this file is not one of them)
const S = ['SL', 'OW'].join('');

test('--slow finds a file whose SLOW test is named by a variable, or given SLOW inside its options', () => {
  scratch(
    {
      'test/named.test.mjs': `import { ${S} } from './helpers.mjs';\nconst name = 'built';\ntest(name, ${S}, () => {});\n`,
      'test/template.test.mjs': `test(\`a \${1} b\`, ${S}, () => {});\n`,
      'test/spread.test.mjs': `test('a long one', { ...${S}, timeout: 5000 }, () => {});\n`,
      'test/spread-last.test.mjs': `test('a long one', { timeout: 5000, ...${S} }, () => {});\n`,
      'test/split.test.mjs': `test(\n  'a long one',\n  ${S},\n  () => {},\n);\n`,
      'test/plain.test.mjs': `// ${S} tests are elsewhere\nconst ${S}EST = 1;\ntest('quick', () => {});\n`,
    },
    (dir) => {
      const files = testFiles(dir);
      assert.equal(files.length, 6);
      assert.deepEqual(slow(files, dir), [
        'test/named.test.mjs',
        'test/split.test.mjs',
        'test/spread-last.test.mjs',
        'test/spread.test.mjs',
        'test/template.test.mjs',
      ]);
    },
  );
});

test('the quick files are those under 18 seconds: every file the table times is out of the quick job', () => {
  const files = testFiles();
  const q = quick(files);
  for (const f of Object.keys(MINUTES)) {
    assert.ok(!q.includes(f), f);
    assert.ok(MINUTES[f] >= 0.3, `${f}: the table holds files of 0.3 minutes or more`);
  }
  // the files that ran for over a minute on the quick job before the table was refreshed (December 2026)
  for (const f of [
    'packages/cad/test/frame-size-write.test.mjs',
    'packages/flexures/test/lamina-body-stress.test.mjs',
    'packages/cad/test/output-writes-kit.test.mjs',
    'packages/cad/test/braces-rack.test.mjs',
  ])
    assert.ok(!q.includes(f), `${f} is not quick`);
  assert.ok(q.includes('test/test-times.test.mjs'));
  // the parts still hold every file once
  assert.deepEqual([1, 2, 3].flatMap((i) => shard(files, i, 3)).sort(), files);
});

test('a run warns of a quick file grown past half a minute, on the quick job only, and lists the slower files', () => {
  const minutes = { 'a.test.mjs': 2 };
  const seconds = { 'a.test.mjs': 150, 'b.test.mjs': 45, 'c.test.mjs': 25, 'd.test.mjs': 3 };
  const quickRun = timesReport(seconds, { quick: true }, minutes);
  assert.equal(quickRun.warnings.length, 1);
  assert.match(quickRun.warnings[0], /^b\.test\.mjs took 0\.8 minutes.*add it to MINUTES in scripts\/test\.mjs/);
  assert.deepEqual(timesReport(seconds, { quick: false }, minutes).warnings, [], 'the parts do not warn');
  const lines = quickRun.summary.split('\n');
  assert.deepEqual(lines.slice(2), [
    '| a.test.mjs | 2.5 | 2 |',
    '| b.test.mjs | 0.8 | none: counted as quick |',
    '| c.test.mjs | 0.4 | none: counted as quick |',
  ]);
  assert.deepEqual(timesReport({ 'd.test.mjs': 3 }, { quick: true }, minutes), { warnings: [], summary: '' });
});

test('any run warns of a file in the table that took more than twice its time there, three times on Windows', () => {
  const minutes = { 'grown.test.mjs': 6.3, 'steady.test.mjs': 2 };
  // (sandbox-stages-forged was listed at 6.3 minutes while it took 16, and no run said so: issue #814)
  const seconds = { 'grown.test.mjs': 16 * 60, 'steady.test.mjs': 3.9 * 60, 'unlisted.test.mjs': 45 };
  for (const o of [{}, { quick: false }, { platform: 'linux' }, { platform: 'darwin' }]) {
    const { warnings } = timesReport(seconds, { platform: 'linux', ...o }, minutes);
    assert.equal(warnings.length, 1, warnings.join('\n'));
    assert.match(
      warnings[0],
      /^grown\.test\.mjs took 16\.0 minutes, more than twice the 6\.3 it has in MINUTES in scripts\/test\.mjs/,
    );
  }
  const windows = { platform: 'win32' };
  assert.deepEqual(timesReport(seconds, windows, minutes).warnings, [], '2.5 times is what Windows may take');
  assert.match(
    timesReport({ 'grown.test.mjs': 19 * 60 }, windows, minutes).warnings.join('\n'),
    /^grown\.test\.mjs took 19\.0 minutes, more than 3 times the 6\.3/,
  );
  // the nightly run of the slowest tests runs tests that a file's minutes leave out
  assert.deepEqual(timesReport(seconds, { slow: true, platform: 'linux' }, minutes).warnings, []);
});

test("the times reporter sums each file's top-level tests", () => {
  scratch(
    {
      'one.test.mjs':
        "import { test } from 'node:test';\nconst wait = (ms) => new Promise((r) => setTimeout(r, ms));\ntest('a', () => wait(300));\ntest('b', async (t) => { await t.test('inner', () => wait(600)); });\n",
      'two.test.mjs': "import { test } from 'node:test';\ntest('c', () => {});\n",
    },
    (dir) => {
      const out = path.join(dir, 'times.json');
      const r = spawnSync(
        process.execPath,
        [
          '--test',
          `--test-reporter=${pathToFileURL(path.join(ROOT, 'scripts', 'test-times.mjs')).href}`,
          `--test-reporter-destination=${out}`,
          'one.test.mjs',
          'two.test.mjs',
        ],
        // (without the test runner's own context, which would send the results to this run instead)
        {
          cwd: dir,
          encoding: 'utf8',
          env: { ...process.env, NODE_TEST_CONTEXT: undefined },
          timeout: 120_000,
          killSignal: 'SIGKILL',
        },
      );
      assert.equal(r.status, 0, r.stderr);
      const seconds = JSON.parse(fs.readFileSync(out, 'utf8'));
      const one = seconds[path.join(fs.realpathSync(dir), 'one.test.mjs')] ?? seconds[path.join(dir, 'one.test.mjs')];
      const two = seconds[path.join(fs.realpathSync(dir), 'two.test.mjs')] ?? seconds[path.join(dir, 'two.test.mjs')];
      assert.ok(
        one >= 0.85 && one < 1.4,
        `one.test.mjs: ${one} s, the sum of a (0.3 s) and b (0.6 s), b's inner test not counted again`,
      );
      assert.ok(two >= 0 && two < 1, `two.test.mjs: ${two} s`);
    },
  );
});
