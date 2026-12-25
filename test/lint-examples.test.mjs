// The lint reads the example designs and scripts (examples/) for two rules only: a name declared and never used, and
// an empty block (issue #658). The formatter leaves the examples in the designs' own style, and the lint once left
// them out with it, so thirteen unused names sat in designs that makers copy. Here: the two rules hold in an example,
// the other rules and the layout are not asked of one, what cad makes in an example's workspace is left out, and the
// examples as they are in the repository pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { EXAMPLES } from '../eslint.config.mjs';
import { FOLDERS, EXAMPLE_FOLDERS } from '../scripts/lint.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const eslint = new ESLint({ cwd: root });
const rules = async (code, file) =>
  (await eslint.lintText(code, { filePath: path.join(root, file) }))[0].messages.map((m) => m.ruleId);
const DESIGN = 'examples/bench/projects/new/objects/part.js';

test('an example design fails on a name never used and on an empty block', async () => {
  // a figure worked out and never used, as the thin module's `hole` was: the step that used it may be lost
  const unused = 'export function main (v) {\n  const hole = v.width / 2\n  return v.ops.union(v.a, v.b)\n}\n';
  assert.deepEqual(await rules(unused, DESIGN), ['no-unused-vars']);
  const unusedImport = "import jscad from '@jscad/modeling'\nexport function main (v) {\n  return v.a\n}\n";
  assert.deepEqual(await rules(unusedImport, DESIGN), ['no-unused-vars']);
  const empty = 'export function main (v) {\n  try { v.check() } catch {}\n  return v.a\n}\n';
  assert.deepEqual(await rules(empty, DESIGN), ['no-empty']);
  // a script beside the designs is read the same way
  assert.deepEqual(await rules('const spare = 1;\n', 'examples/thin-picro/scripts/new.mjs'), ['no-unused-vars']);
});

test("an example keeps the designs' own style, and is not held to the lint's other rules", async () => {
  // no semicolons, a space before a function's brackets: the layout is the design's own
  const plain = 'export function main (v) {\n  const w = v.width\n  return v.ops.union(v.a, w)\n}\n';
  assert.deepEqual(await rules(plain, DESIGN), []);
  // a key left out by a rest counts as used, as in the packages
  const rest = 'export function main (v) {\n  const { drop, ...kept } = v\n  return kept\n}\n';
  assert.deepEqual(await rules(rest, DESIGN), []);
  // a name that hides an outer one, and a function of more than 30 paths, fail in a package and pass in an example
  const shadow = 'const x = 1\nexport const main = (x) => x\nexport { x }\n';
  const branchy = `export function main (a) {\n${Array.from({ length: 30 }, (_, i) => `  if (a === ${i}) return ${i}\n`).join('')}  return a\n}\n`;
  for (const [code, rule] of [
    [shadow, 'no-shadow'],
    [branchy, 'complexity'],
  ]) {
    assert.deepEqual(await rules(code, 'packages/shapes/new.mjs'), [rule]);
    assert.deepEqual(await rules(code, DESIGN), [], `${rule} is not asked of an example`);
  }
  const seen = await eslint.calculateConfigForFile(path.join(root, DESIGN));
  assert.deepEqual(Object.keys(seen.rules).sort(), ['no-empty', 'no-unused-vars']);
});

test("an example's files are read, and what cad makes in its workspace is left out", async () => {
  for (const file of [DESIGN, 'examples/bicycle-frame/bicycle.mjs', 'examples/thin-picro/scripts/module-pins.mjs'])
    assert.equal(await eslint.isPathIgnored(path.join(root, file)), false, `${file} is linted`);
  for (const file of [
    'examples/bench/.cache/a.mjs',
    'examples/bench/.preview/arm/a.js',
    'examples/bench/exports/arm/a.mjs',
    'examples/thin-picro/.versions/thin-picro/module@0.7.3/module.js',
    'examples/bench/node_modules/@rulecad/cad/bin/cad.mjs',
  ])
    assert.equal(await eslint.isPathIgnored(path.join(root, file)), true, `${file} is left out`);
  // the designs copied into people's workspaces stay out, as before
  assert.equal(await eslint.isPathIgnored(path.join(root, 'packages/cad/templates/a.mjs')), true);
});

test('npm run lint reads the examples, apart from the folders the formatter lays out', () => {
  assert.deepEqual(EXAMPLE_FOLDERS, ['examples']);
  assert.ok(!FOLDERS.includes('examples'), 'the formatter does not lay the examples out');
  assert.ok(
    EXAMPLES.every((pattern) => pattern.startsWith('examples/')),
    EXAMPLES.join(', '),
  );
});

test('every example design and script in the repository passes the two rules', async () => {
  const results = await eslint.lintFiles(EXAMPLE_FOLDERS);
  assert.ok(results.length > 100, `${results.length} example files read`);
  const found = results.flatMap((r) =>
    r.messages.map((m) => `${path.relative(root, r.filePath)}:${m.line} ${m.ruleId}: ${m.message}`),
  );
  assert.deepEqual(found, [], 'remove each unused name, or put back the step that used it');
});
