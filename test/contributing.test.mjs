// CONTRIBUTING.md is the one page a newcomer reads before changing the code (issue #492). These tests keep it true:
// every command it names is a script of the root's package.json, every file of the repository it names is there, and
// it says how to run one test, how the code is written (the width, the short names, the one shape of a finding, the
// one way to refuse) and how big a pull request should be. They also hold the test script to what the page says of
// it: `npm test -- <file>` runs that file only (before #492 it ran every file, the named one first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { namedFiles, options } from '../scripts/test.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Windows checks files out with CRLF line ends: read them with plain ones.
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const contributing = read('CONTRIBUTING.md');

// The part of the page under a heading, to the next heading of its level or above
const section = (heading) => {
  const at = contributing.indexOf(`\n${heading}\n`);
  assert.ok(at >= 0, `CONTRIBUTING.md has a section "${heading}"`);
  const level = heading.match(/^#+/)[0].length,
    next = contributing.slice(at + heading.length + 2).search(new RegExp(`\\n#{1,${level}} `));
  return contributing.slice(at, next < 0 ? undefined : at + heading.length + 2 + next);
};

test('every npm script CONTRIBUTING.md names is one of the root package.json', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const named = new Set([...contributing.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]));
  assert.ok(named.size >= 4, `it names the scripts it relies on (${[...named].join(', ')})`);
  for (const name of ['format', 'format:check', 'lint', 'types', 'test:browser'])
    assert.ok(named.has(name), `CONTRIBUTING.md says to run npm run ${name}`);
  for (const name of named) assert.ok(scripts[name], `npm run ${name} is a script in package.json`);
  assert.ok(scripts.test, 'npm test is a script in package.json');
});

test("every file of the repository CONTRIBUTING.md names is there, written from the repository's root", () => {
  // (a path with a placeholder, packages/<name>/..., or a pattern, test/dimension-diff*.test.mjs, is left out)
  const PATH =
    /(?<![\w/.<*-])((?:packages|test|scripts|docs|examples|\.github)\/[\w./-]*[\w-]\.(?:mjs|js|json|md|sh|yml|ino))(?![\w/<*])/g;
  const named = new Set([...contributing.matchAll(PATH)].map((m) => m[1]));
  assert.ok(named.size >= 40, `it names files (${named.size})`);
  const missing = [...named].filter((f) => !fs.existsSync(path.join(ROOT, f)));
  assert.deepEqual(missing, [], 'files CONTRIBUTING.md names that the repository does not have');
  // the commands it gives to run a test or a script run what they name
  for (const m of contributing.matchAll(
    /`(?:[A-Z_]+=\S+ )?node (?:--test )?(?:--[\w-]+(?:="[^"]*"|=\S+)? )*(\w[\w./-]*\.(?:mjs|js|sh))/g,
  ))
    assert.ok(fs.existsSync(path.join(ROOT, m[1])), `${m[0]}: ${m[1]} is there`);
});

test('CONTRIBUTING.md says how to run one test file, one test by name, and the browser tests', () => {
  const one = section('### Running one test');
  assert.match(one, /`node --test packages\/[\w/.-]+\.mjs`/, 'one file with node --test');
  assert.match(one, /`npm test -- packages\/[\w/.-]+\.mjs`/, 'one file through the test script');
  assert.match(one, /--test-name-pattern="[^"]+" packages\//, 'one test by its name');
  assert.match(one, /RULECAD_SLOW_TESTS=1 node --test/, 'a test marked SLOW');
  for (const f of fs.readdirSync(path.join(ROOT, 'test')).filter((n) => n.endsWith('.browser.mjs')))
    assert.ok(one.includes(`test/${f}`), `it names the browser test test/${f}`);
});

test('CONTRIBUTING.md says how the code is written: width, format, lint, names, the finding and the refusal', () => {
  const how = section('### How the code is written');
  assert.match(how, /120 columns/);
  assert.match(how, /`npm run format`/);
  assert.match(how, /`npm run lint`/);
  assert.match(how, /One statement to a line/);
  for (const name of ['d', 'b', 's', 'f', 'p', 'e'])
    assert.match(how, new RegExp(`^ {2}- \`${name}\`: |; \`${name}\`: `, 'm'), `it says what ${name} stands for`);
  // the one shape of a finding, and the module that defines it
  assert.match(how, /\{ level, text, code, values\?, refs\?, \.\.\. \}/);
  assert.match(how, /`scripts\/finding-type\.mjs`/);
  assert.match(
    read('scripts/finding-type.mjs'),
    /@typedef \{\{\s+\*\s+level: Level,\s+\*\s+text: string,\s+\*\s+code\?/,
  );
  // the one refusal helper, and the module that defines it
  assert.match(how, /`refuse\(code, text, \{ field, got \}\)`, written once in\s+`packages\/fea\/refuse\.mjs`/);
  assert.match(read('packages/fea/refuse.mjs'), /export function refuse\(code, text, \{ field, got, \.\.\.more \}\)/);
  // and where the codes are listed
  assert.match(how, /`codes\.mjs`/);
  assert.match(how, /`docs\/guides\/finding-codes\.md`/);
});

test('CONTRIBUTING.md says how big a pull request should be, and the template asks for the rest', () => {
  const prs = section('### Pull requests');
  assert.match(prs, /One concern to a pull request/);
  assert.match(prs, /review in one sitting/);
  const template = read('.github/pull_request_template.md');
  assert.match(template, /change note/i, 'the change note');
  assert.match(template, /fails without the fix/i, 'the test that fails without the fix');
  assert.match(template, /`npm run format`/, 'the format');
  assert.match(template, /`npm run lint`/, 'the lint');
  assert.match(template, /review in one sitting/, 'the size');
});

// Pull request #970 did part of an issue and said so with one of GitHub's closing words: the merge closed it (#1060)
test('the template and CONTRIBUTING.md say how to link an issue that is finished, and one that is done in part', () => {
  const words = (/** @type {string} */ text) => text.replace(/\s+/g, ' ');
  const pages = {
    'the template': words(read('.github/pull_request_template.md')),
    'CONTRIBUTING.md': words(section('### Pull requests')),
  };
  for (const [name, text] of Object.entries(pages)) {
    assert.match(text, /`Fixes #123`/, `${name}: an issue it finishes`);
    assert.match(text, /`Part of #123`/, `${name}: an issue it does part of`);
    assert.match(
      text,
      /Never put close, fix or resolve just before an issue's number/,
      `${name}: and the slip to avoid`,
    );
    assert.match(text, /commit message/, `${name}: in a commit message too`);
  }
  assert.match(pages['CONTRIBUTING.md'], /says on the issue what is left/);
});

// Ten issues of one review asked for a patch note where the policy makes the change a minor, and the template gave
// only the short form of the rule (issue #1023)
test("the template and CONTRIBUTING.md give the stability policy's rule for a change note's bump, and say it decides", () => {
  const words = (/** @type {string} */ text) => text.replace(/\s+/g, ' ');
  const pages = {
    'STABILITY.md': words(read('STABILITY.md')),
    'the template': words(read('.github/pull_request_template.md')),
    'CONTRIBUTING.md': words(section('## Releasing')),
  };
  for (const [name, text] of Object.entries(pages)) {
    assert.match(text, /newly fails a design that passed/, `${name}: a design that newly fails is a minor`);
    assert.match(text, /refuses input that was taken/, `${name}: so is input newly refused`);
    assert.match(text, /even when it is the fix for a fault/, `${name}: and a fix is no exception`);
  }
  for (const name of ['the template', 'CONTRIBUTING.md'])
    assert.match(
      pages[name],
      /issue[^.]*\bbump\b[^.]*STABILITY\.md[^.]* decides/,
      `${name}: the policy outranks an issue`,
    );
});

test('the test script takes the names of test files, and passes the rest to node --test', () => {
  assert.deepEqual(options(['packages/gears/test.mjs', '--test-name-pattern=a yoke'], {}).files, [
    'packages/gears/test.mjs',
  ]);
  assert.deepEqual(options(['packages/gears/test.mjs', '--test-name-pattern=a yoke'], {}).rest, [
    '--test-name-pattern=a yoke',
  ]);
  assert.deepEqual(options(['test/a.test.mjs', 'test\\b.test.mjs', 'test/viewer.browser.mjs'], {}).files, [
    'test/a.test.mjs',
    'test\\b.test.mjs',
    'test/viewer.browser.mjs',
  ]);
  // (a pattern's own words, given apart from it, are not a file)
  assert.deepEqual(options(['--test-name-pattern', 'a yoke'], {}).rest, ['--test-name-pattern', 'a yoke']);
  assert.throws(() => options(['test/a.test.mjs', '--quick'], {}), /name the test files, or choose them with --shard/);
  assert.throws(() => options(['test/a.test.mjs', '--shard', '1/3'], {}), /not both/);
  assert.deepEqual(namedFiles(['packages/gears/test.mjs'], ROOT, os.tmpdir()), ['packages/gears/test.mjs']);
  assert.deepEqual(namedFiles([path.join(ROOT, 'test/contributing.test.mjs')], ROOT, ROOT), [
    'test/contributing.test.mjs',
  ]);
  assert.throws(
    () => namedFiles(['test/no-such.test.mjs'], ROOT, ROOT),
    /There is no test file "test\/no-such\.test\.mjs"/,
  );
});

test('npm test -- <file> runs that file only', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-one-file-'));
  try {
    fs.mkdirSync(path.join(dir, 'test'));
    for (const name of ['one', 'two'])
      fs.writeFileSync(
        path.join(dir, `test/${name}.test.mjs`),
        `import { test } from 'node:test';\ntest('the test in ${name}', () => {});\n`,
      );
    const run = (...args) =>
      spawnSync(process.execPath, [path.join(ROOT, 'scripts/test.mjs'), '--root', dir, ...args], {
        cwd: dir,
        encoding: 'utf8',
        // (without the test runner's own context, which would send the results to this run instead)
        env: { ...process.env, NODE_TEST_CONTEXT: undefined, RULECAD_TEST_FILE_MINUTES: undefined },
        timeout: 120_000,
        killSignal: 'SIGKILL',
      });
    const r = run('test/one.test.mjs');
    const out = `${r.stdout}\n${r.stderr}`;
    assert.equal(r.status, 0, out);
    assert.match(out, /1 of 2 test files, those named/);
    assert.match(out, /the test in one/);
    assert.doesNotMatch(out, /the test in two/, 'the file not named did not run');
    const missing = run('test/three.test.mjs');
    assert.equal(missing.status, 2, `${missing.stdout}\n${missing.stderr}`);
    assert.match(missing.stderr, /There is no test file "test\/three\.test\.mjs"/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
