// The guard CI runs after each part of the tests (scripts/stray-files.mjs, issue #872): a test that leaves a file in
// examples/ or packages/, or changes one, fails the part and the file is named; what .gitignore keeps out, and
// anything outside those two folders, is not counted. The cause it is for: a cad test that read examples/bench in
// place left the kit's rule sets in examples/bench/rules, and the fixings inventory then failed by chance (#839).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { strayFiles, report } from '../scripts/stray-files.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'stray-files.mjs');
const workflow = (name) =>
  fs.readFileSync(path.join(ROOT, '.github', 'workflows', name), 'utf8').replace(/\r\n/g, '\n');

// A small checkout laid out as the repository is: a bench with its rules, a package, a test folder, a .gitignore
function checkout() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-stray-'));
  const put = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  };
  put('.gitignore', '.cache/\n');
  put('examples/bench/.gitignore', 'exports/\n');
  put('examples/bench/rules/arm.json', '{}\n');
  put('packages/cad/index.mjs', 'export const x = 1;\n');
  put('test/readme.md', 'tests\n');
  const git = (...a) =>
    execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'add', '-A');
  git(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '-m',
    'base',
  );
  return { root, put, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}
// (run as CI runs it, but without GitHub's marks: GITHUB_ACTIONS unset)
const guard = (root) => {
  const env = { ...process.env };
  delete env.GITHUB_ACTIONS;
  return spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8', env });
};

test('a test that writes a rule set into examples/bench/rules fails the guard, which names the file', () => {
  const { root, put, done } = checkout();
  try {
    // a test as #839's was: it ran in the bench itself, and cad copied a kit rule set into the workspace's rules/
    put(
      'test/writes.test.mjs',
      `import { test } from 'node:test';
import fs from 'node:fs';
test('reads the bench in place', () => fs.writeFileSync(new URL('../examples/bench/rules/m4.json', import.meta.url), '{}'));
`,
    );
    // (without this runner's NODE_TEST_CONTEXT, which would make the inner node --test report to it and run nothing)
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const ran = spawnSync(process.execPath, ['--test', 'test/writes.test.mjs'], { cwd: root, encoding: 'utf8', env });
    assert.match(ran.stdout, /pass 1/, `the test ran: ${ran.stdout}`);
    assert.equal(ran.status, 0, `the test itself passes: ${ran.stdout}${ran.stderr}`);
    const r = guard(root);
    assert.equal(r.status, 1, 'the guard fails the part');
    assert.match(r.stderr, /The tests left a file in the kit's own folders \(examples\/ and packages\/\):/);
    assert.match(r.stderr, /^ {2}new: examples\/bench\/rules\/m4\.json$/m);
    assert.match(r.stderr, /scratch copy of the workspace/, 'it says what to do');
    assert.doesNotMatch(r.stdout, /::error/, 'the GitHub marks only on GitHub');
  } finally {
    done();
  }
});

test('a clean checkout, an ignored file and a file outside examples/ and packages/ pass the guard', () => {
  const { root, put, done } = checkout();
  try {
    assert.deepEqual(strayFiles(root), []);
    let r = guard(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /No test left a file in examples\/ or packages\/\./);
    put('examples/bench/exports/arm/arm.stl', 'solid\n'); // the bench's own .gitignore
    put('packages/cad/.cache/build.json', '{}\n'); // the repository's
    put('test/left.txt', 'not the kit\n');
    put('scratch/notes.txt', 'not the kit\n');
    assert.deepEqual(strayFiles(root), []);
    r = guard(root);
    assert.equal(r.status, 0, r.stderr);
  } finally {
    done();
  }
});

test('a file changed or deleted by a test is listed too, each file by itself, in a folder git has never seen', () => {
  const { root, put, done } = checkout();
  try {
    put('packages/cad/index.mjs', 'export const x = 2;\n');
    fs.rmSync(path.join(root, 'examples/bench/rules/arm.json'));
    put('examples/new/rules/a b.json', '{}\n');
    put('examples/new/rules/c.json', '{}\n');
    assert.deepEqual(strayFiles(root), [
      { status: ' D', file: 'examples/bench/rules/arm.json' },
      { status: ' M', file: 'packages/cad/index.mjs' },
      { status: '??', file: 'examples/new/rules/a b.json' },
      { status: '??', file: 'examples/new/rules/c.json' },
    ]);
    const text = report(strayFiles(root));
    assert.match(text, /left 4 files/);
    assert.match(text, /^ {2}deleted: examples\/bench\/rules\/arm\.json$/m);
    assert.match(text, /^ {2}new: examples\/new\/rules\/a b\.json$/m, 'a name with a space, unquoted');
    assert.match(text, /^ {2}changed: packages\/cad\/index\.mjs$/m);
    const r = guard(root);
    assert.equal(r.status, 1);
  } finally {
    done();
  }
});

test('the guard runs after every part of the tests in CI, the slow and browser tests included, when the tests failed too', () => {
  // Each job that runs the tests: the step that runs them, then the guard, which runs unless the run was cancelled
  const jobs = {
    'test.yml': [
      '--quick --shard ${{ matrix.half }}/2 --file-minutes 5',
      '--shard ${{ matrix.shard }}/3',
      '${{ matrix.part.files }}',
      '${{ matrix.part.files }}',
    ],
    'slow-tests.yml': ['--slow'],
  };
  for (const [name, parts] of Object.entries(jobs)) {
    const text = workflow(name);
    const runs = [
      ...text.matchAll(
        /^ {6}- run: npm test -- (.+)\n((?: {6}#.*\n)*)( {6}- name: .*\n {8}if: (.*)\n {8}run: (.*)\n)?/gm,
      ),
    ];
    assert.deepEqual(
      runs.map((m) => m[1]),
      parts,
      `${name}: the parts of the tests`,
    );
    for (const m of runs) {
      assert.ok(m[3], `${name}: npm test -- ${m[1]} is followed by the guard`);
      assert.equal(m[5], 'node scripts/stray-files.mjs', `${name}: the guard after npm test -- ${m[1]}`);
      assert.equal(m[4], '${{ !cancelled() }}', `${name}: the guard runs when the tests failed too`);
    }
  }
  // and the browser tests (npm run test:browser), the other part that runs test files: the guard follows their step
  const browser = workflow('test.yml').match(
    /^ {6}- run: (?:.* && )?npm run test:browser\n(?: {8}.*\n)*((?: {6}#.*\n)*)( {6}- name: .*\n {8}if: (.*)\n {8}run: (.*)\n)?/m,
  );
  assert.ok(browser, 'test.yml runs the browser tests');
  assert.ok(browser[2], 'npm run test:browser is followed by the guard');
  assert.equal(browser[4], 'node scripts/stray-files.mjs', 'the guard after the browser tests');
  assert.equal(browser[3], '${{ !cancelled() }}', 'the guard runs when the browser tests failed too');
});
