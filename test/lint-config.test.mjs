// The lint (eslint.config.mjs, scripts/lint.mjs): the config loads with its rules, the list of old faults it lets pass
// (eslint-suppressions.json) names only files that exist and are linted, and new code is held to the rules: an unused
// name, a function over complexity 30, a line in @rulecad/fixings over the formatter's width, a refusal thrown without a
// code in any of the libraries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import * as prettier from 'prettier';
import config, { prettierIgnores } from '../eslint.config.mjs';
import { FOLDERS, hint } from '../scripts/lint.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const eslint = new ESLint({ cwd: root });
const lint = async (code, file) => (await eslint.lintText(code, { filePath: path.join(root, file) }))[0].messages;
// a function with `branches` ifs: its complexity is one more than that
const branchy = (branches) =>
  `export function f(a) {\n${Array.from({ length: branches }, (_, i) => `  if (a === ${i}) return ${i};\n`).join('')}  return -1;\n}\n`;

test('the config loads, with the five rules as errors and complexity capped at 30', async () => {
  assert.ok(Array.isArray(config));
  const seen = await eslint.calculateConfigForFile(path.join(root, 'packages/cad/lib/new-module.mjs'));
  for (const rule of ['no-unused-vars', 'no-empty', 'no-dupe-keys', 'no-shadow', 'complexity'])
    assert.equal(seen.rules[rule]?.[0], 2, `${rule} is an error`);
  assert.equal(seen.rules.complexity[1], 30);
});

test('the list of old faults names only files that exist and are linted, each with a rule the config has', async () => {
  const listed = JSON.parse(fs.readFileSync(path.join(root, 'eslint-suppressions.json'), 'utf8'));
  assert.ok(Object.keys(listed).length > 0);
  for (const [file, rules] of Object.entries(listed)) {
    assert.ok(
      fs.existsSync(path.join(root, file)),
      `eslint-suppressions.json lists ${file}, which is gone: run \`npm run lint -- --prune-suppressions\` (a file moved: rename its entry)`,
    );
    assert.ok(FOLDERS.includes(file.split('/')[0]), `${file} is in a folder the lint reads`);
    assert.equal(await eslint.isPathIgnored(path.join(root, file)), false, `${file} is linted`);
    const seen = await eslint.calculateConfigForFile(path.join(root, file));
    for (const [rule, { count }] of Object.entries(rules)) {
      assert.ok(seen.rules[rule], `${file}: ${rule} is one of the config's rules`);
      assert.ok(Number.isInteger(count) && count > 0, `${file}: ${rule} has a count`);
    }
  }
});

test('the lint leaves out what the formatter leaves out', async () => {
  const ignores = prettierIgnores();
  assert.ok(ignores.includes('**/examples/**') && ignores.includes('**/node_modules/**'), ignores.join(', '));
  // (the examples, which the formatter leaves out, are read for two rules: test/lint-examples.test.mjs)
  for (const file of [
    'packages/create-rulecad/template/projects/a.mjs',
    'packages/cad/templates/a.mjs',
    'packages/viewer/site/three.min.js',
  ])
    assert.equal(await eslint.isPathIgnored(path.join(root, file)), true, `${file} is left out`);
  assert.equal(await eslint.isPathIgnored(path.join(root, 'packages/fixings/bolts.mjs')), false);
  // and over every file in the repository: the lint reads exactly the files the formatter lays out
  const files = execFileSync('git', ['ls-files', ...FOLDERS], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.(mjs|js)$/.test(f));
  assert.ok(files.length > 100, `${files.length} files`);
  const differ = [];
  for (const file of files) {
    const formatted = !(
      await prettier.getFileInfo(path.join(root, file), {
        ignorePath: ['.gitignore', '.prettierignore'].map((f) => path.join(root, f)),
      })
    ).ignored;
    if (formatted !== !(await eslint.isPathIgnored(path.join(root, file)))) differ.push(file);
  }
  assert.deepEqual(differ, [], 'each of these is read by only one of the formatter and the lint');
});

test("a .prettierignore line that brings a file back (!) is read as ESLint's unignore", () => {
  assert.deepEqual(prettierIgnores('a/\n!a/keep.mjs\n/b/\n# note\nc.js\n'), [
    '**/a/**',
    '!a/keep.mjs',
    'b/**',
    '**/c.js',
  ]);
});

test('new code fails on an unused name, an empty block, a key given twice and a shadowed name', async () => {
  const rules = (messages) => messages.map((m) => m.ruleId);
  assert.deepEqual(rules(await lint('export const a = 1;\nconst unused = 2;\n', 'packages/shapes/new.mjs')), [
    'no-unused-vars',
  ]);
  assert.deepEqual(rules(await lint('export function f(g) {\n  try {\n    g();\n  } catch {}\n}\n', 'test/new.mjs')), [
    'no-empty',
  ]);
  assert.deepEqual(rules(await lint('export const o = { depth: 1, depth: 2 };\n', 'scripts/new.mjs')), [
    'no-dupe-keys',
  ]);
  assert.deepEqual(rules(await lint('const x = 1;\nexport const f = (x) => x;\nexport { x };\n', 'docs/new.mjs')), [
    'no-shadow',
  ]);
  // a catch that says why it is empty, and a key left out by a rest, pass
  const fine = 'export function f(g, o) {\n  try {\n    g();\n  } catch {\n    // nothing to undo\n  }\n';
  assert.deepEqual(await lint(`${fine}  const { drop, ...rest } = o;\n  return rest;\n}\n`, 'test/new.mjs'), []);
});

test('a new function over complexity 30 fails, and one at 30 passes', async () => {
  assert.deepEqual(await lint(branchy(29), 'packages/cad/lib/new.mjs'), []);
  const over = await lint(branchy(30), 'packages/cad/lib/new.mjs');
  assert.deepEqual(
    over.map((m) => m.ruleId),
    ['complexity'],
  );
  assert.match(over[0].message, /complexity of 31\. Maximum allowed is 30/);
});

test("a line in @rulecad/fixings over the formatter's 120 columns fails; a test's title may run on", async () => {
  const line = (n) => `// ${'x'.repeat(n - 3)}\nexport const a = 1;\n`;
  assert.deepEqual(await lint(line(120), 'packages/fixings/new.mjs'), []);
  assert.deepEqual(
    (await lint(line(121), 'packages/fixings/new.mjs')).map((m) => m.ruleId),
    ['max-len'],
  );
  assert.deepEqual(
    await lint(line(121), 'packages/shapes/new.mjs'),
    [],
    'other packages are held only by the formatter',
  );
  const title = `import { test } from 'node:test';\ntest('${'a'.repeat(130)}', () => {});\n`;
  assert.deepEqual(await lint(title, 'packages/fixings/test/new.test.mjs'), []);
});

test("the lint's failure says to run the formatter first, and how to take a fixed old fault off the list", () => {
  assert.match(hint('1 problem'), /Run `npm run format` first.*then `npm run lint` again/);
  assert.doesNotMatch(hint('1 problem'), /prune/);
  const fixed = hint('There are suppressions left that do not occur anymore.');
  assert.match(fixed, /npm run lint -- --prune-suppressions/);
  assert.doesNotMatch(fixed, /npm run format/, 'only the list to prune, when nothing else is wrong');
  assert.match(
    hint('✖ 2 problems (2 errors, 0 warnings)\nThere are suppressions left that do not occur anymore.'),
    /format[\s\S]*prune/,
  );
});

test("a copy of cad's shared helpers in cad's lib fails; helpers.mjs itself, a plain value and other packages pass", async () => {
  const rules = async (code, file = 'packages/cad/lib/new.mjs') => (await lint(code, file)).map((m) => m.ruleId);
  const copies = [
    'export const mm = (x) => String(+Number(x).toFixed(2));\n',
    'export function mm2(x) {\n  return x;\n}\n',
    "export const top = (n) => String(n).split('.')[0];\n",
    'export const isNamed = (p, n) => p.name === n;\n',
    'export const f = (a) => {\n  const dot = (u, v) => u[0] * v[0];\n  return dot(a, a);\n};\n',
    'const sub = (a, b) => [a[0] - b[0]];\nexport { sub };\n',
    'export const cross = (a, b) => a + b,\n  unit = (v) => v;\n',
    'export function norm(a) {\n  return Math.hypot(...a);\n}\n',
  ];
  for (const code of copies) assert.ok((await rules(code)).includes('no-restricted-syntax'), `a copy fails:\n${code}`);
  const [message] = await lint(copies[0], 'packages/cad/lib/new.mjs');
  assert.match(message.message, /lib\/helpers\.mjs/);
  // the one place they are written, a name for something else, and the rest of the repository
  assert.deepEqual(await rules(copies[0], 'packages/cad/lib/helpers.mjs'), []);
  assert.deepEqual(
    await rules(
      "import path from 'node:path';\nexport const f = (d) => {\n  const top = path.resolve(d);\n  return top;\n};\n",
    ),
    [],
  );
  assert.deepEqual(
    await rules('export const f = (xs) => {\n  const add = (x) => xs.push(x);\n  add(1);\n};\n'),
    [],
    'inside a function, add, scale and cross may name other things',
  );
  assert.deepEqual(await rules(copies[0], 'packages/frames/new.mjs'), []);
});

// The libraries whose refusals the lint holds, each with the helper its message names (issues #481, #1002)
const HELPERS = {
  fea: /refuse\(code, text, \{ field, got \}\) from '@rulecad\/fea'/,
  flexures: /from '@rulecad\/fea'/,
  topopt: /from '@rulecad\/fea'/,
  frames: /from '@rulecad\/fea'/,
  gears: /from '@rulecad\/fea'/,
  smooth: /from '@rulecad\/fea'/,
  pcb: /from '@rulecad\/fea'/,
  fixings: /in util\.mjs/,
  motors: /from '@rulecad\/fixings\/internal'/,
  shapes: /from '@rulecad\/variables'/,
  variables: /in variables\.mjs/,
  fit: /in fit\.mjs/,
  versions: /in versions\.mjs/,
  'keyboard-layout': /in keyboard-layout\.mjs/,
  'model-link': /in refuse\.mjs/,
  robots: /refusal\(code, text\) in kinematics\.mjs/,
  printcheck: /\{ code, field, got \}/,
};

test('a plain throw new Error in any library fails, and the message names its helper; refuse and the tests pass', async () => {
  const rules = async (code, file) => (await lint(code, file)).map((m) => m.ruleId);
  const plain = [
    "export function f(a) {\n  if (!(a > 0)) throw new Error('a is above 0');\n  return a;\n}\n",
    'export const f = (a) => {\n  throw Error(`no ${a}`);\n};\n',
    "export function f(a) {\n  if (typeof a !== 'number') throw new TypeError('a is a number');\n}\n",
    "export function f(a) {\n  if (a < 0) throw new RangeError('a is 0 or more');\n}\n",
  ];
  for (const [name, helper] of Object.entries(HELPERS)) {
    const file = `packages/${name}/new.mjs`;
    for (const code of plain) assert.deepEqual(await rules(code, file), ['no-restricted-syntax'], `${file}:\n${code}`);
    const [message] = await lint(plain[0], file);
    assert.match(message.message, helper, `${file}: the message names the helper`);
  }
  const coded =
    "import { refuse } from '@rulecad/fea';\nexport function f(a) {\n" +
    "  if (!(a > 0)) refuse('flexure.size', 'a is above 0', { field: 'a', got: a });\n  return a;\n}\n";
  assert.deepEqual(await rules(coded, 'packages/flexures/new.mjs'), []);
  // a rethrow of an error already made, the helper itself, the packages' tests, and the rest of the repository pass
  assert.deepEqual(
    await rules(
      'export function f(g) {\n  try {\n    g();\n  } catch (e) {\n    throw e;\n  }\n}\n',
      'packages/fea/new.mjs',
    ),
    [],
  );
  for (const file of [
    'packages/fea/refuse.mjs',
    'packages/fea/test.mjs',
    'packages/flexures/test/new.test.mjs',
    'packages/topopt/test/new.test.mjs',
    'packages/gears/test.mjs',
    'packages/shapes/test/new.test.mjs',
    'packages/fea/frame-cases.mjs',
    'packages/fea/backend-suite.mjs',
    'packages/cad/lib/new.mjs',
    'packages/create-rulecad/new.mjs',
  ])
    assert.deepEqual(await rules(plain[0], file), [], file);
});

test('every library is under the rule against a plain throw, but cad, the viewer, the rule sets and create-rulecad', async () => {
  // (cad throws its own CadError; the viewer is a page; the rule sets are data; create-rulecad is a command)
  const others = ['cad', 'create-rulecad', 'rules', 'viewer'],
    packages = fs
      .readdirSync(path.join(root, 'packages'))
      .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')));
  assert.deepEqual(packages.filter((d) => !others.includes(d)).sort(), Object.keys(HELPERS).sort());
});
