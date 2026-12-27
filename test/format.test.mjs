// The code's layout is the formatter's (Prettier, at the width and quotes .prettierrc.json gives): `npm run format`
// writes it, `npm run format:check` fails on any line it would write differently, and CI runs the check. These tests
// hold the pieces together: the check covers what the run formats, CI runs it, it fails an unformatted line, and the
// designs copied into people's workspaces stay as they are written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts;
const options = async (file) => ({ ...(await prettier.resolveConfig(path.join(ROOT, file))), filepath: file });
const ignored = async (file) =>
  (await prettier.getFileInfo(path.join(ROOT, file), { ignorePath: path.join(ROOT, '.prettierignore') })).ignored;

test('the check covers the same files the formatting run writes, and nothing else', () => {
  // (twice: on a long chain of calls Prettier's first layout is not its last, and the check wants the last)
  const run = scripts.format?.match(/^prettier --write (.+) && prettier --write \1 --log-level warn$/)?.[1];
  assert.ok(run, 'npm run format runs prettier --write twice over the same files');
  assert.equal(scripts['format:check'], `prettier --check ${run}`);
  assert.equal(
    run,
    '"{packages,test,scripts,docs}/**/*.{mjs,js}"',
    'JavaScript under packages, test, scripts and docs',
  );
});

test('CI runs the check, in the first of the two quick jobs', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8').replace(/\r\n/g, '\n');
  const quick = yml.slice(yml.indexOf('\n  quick:'), yml.indexOf('\n  test:'));
  // (once for the run: the quick job is two, a half of the quick files each, and half 1 is one of them)
  assert.match(quick, /^ {6}- if: matrix\.half == 1\n {8}run: npm run format:check$/m);
  assert.match(quick, /^ {8}half: \[1, 2\]$/m);
});

test('a line the formatter would write differently fails the check', async () => {
  const file = 'packages/variables/variables.mjs';
  assert.equal(await ignored(file), false);
  const o = await options(file);
  assert.equal(o.printWidth, 120);
  assert.equal(o.singleQuote, true, "test/zero-deps.test.mjs reads imports written with ' quotes");
  const long = `export const sum = (a, b) => a + b + ${Array.from({ length: 30 }, (_, i) => `a * ${i}`).join(' + ')};\n`;
  assert.equal(await prettier.check(long, o), false, 'a line past 120 characters');
  assert.equal(await prettier.check('export const quote = "a";\n', o), false, 'double quotes');
  assert.equal(await prettier.check(await prettier.format(long, o), o), true, 'what the formatter wrote passes');
});

test("templates copied into people's workspaces, the examples, and made files, are left alone", async () => {
  for (const f of [
    'packages/create-rulecad/template/projects/home/objects/box.js',
    'packages/create-rulecad/machines/arm/projects/arm/send.mjs',
    'packages/cad/templates/object.js',
    'packages/viewer/site/three.min.js',
    'examples/bench/projects/arm/objects/jaws.js',
  ])
    assert.equal(await ignored(f), true, f);
});
