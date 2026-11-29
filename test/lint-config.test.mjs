// The lint (eslint.config.mjs, scripts/lint.mjs): the config loads with its rules, the list of old faults it lets pass
// (eslint-suppressions.json) names only files that exist and are linted, and new code is held to the rules: an unused
// name, a function over complexity 30, a line in @rulecad/fixings over the formatter's width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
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
    assert.ok(fs.existsSync(path.join(root, file)), `${file} exists`);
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
  for (const file of [
    'examples/bench/projects/new.mjs',
    'packages/create-rulecad/template/projects/a.mjs',
    'packages/cad/templates/a.mjs',
    'packages/viewer/site/three.min.js',
  ])
    assert.equal(await eslint.isPathIgnored(path.join(root, file)), true, `${file} is left out`);
  assert.equal(await eslint.isPathIgnored(path.join(root, 'packages/fixings/bolts.mjs')), false);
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
  assert.match(hint('There are suppressions left that do not occur anymore.'), /npm run lint -- --prune-suppressions/);
});
