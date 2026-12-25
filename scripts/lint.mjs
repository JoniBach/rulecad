#!/usr/bin/env node
// Checks the code against the lint rules in eslint.config.mjs (`npm run lint`; CI runs it after the format check). It
// lints the files the formatter lays out, and holds only new code to the rules: what broke them before they came in
// is listed in eslint-suppressions.json. It reads the examples too (examples/), which the formatter leaves alone, for
// an unused name and an empty block only. Anything on the line goes to ESLint: `npm run lint -- --prune-suppressions`
// takes fixed faults off that list.
//   node scripts/lint.mjs
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from './started.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const eslint = path.join(path.dirname(createRequire(import.meta.url).resolve('eslint/package.json')), 'bin/eslint.js');

/** The folders linted for every rule: the ones `npm run format` lays out. */
export const FOLDERS = ['packages', 'test', 'scripts', 'docs'];

/** The folders linted for an unused name and an empty block only, and not laid out: the example designs. */
export const EXAMPLE_FOLDERS = ['examples'];

/**
 * What to do when the lint fails, in plain words, for the end of its output.
 * @param {string} output what ESLint printed
 * @returns {string}
 */
export function hint(output) {
  const unpruned = /suppressions left that do not occur anymore/.test(output);
  const lines = [];
  if (!unpruned || /\d+ problems? \(/.test(output))
    lines.push(
      'The lint found something to put right (above: each file, line and rule).',
      'Run `npm run format` first, as it puts right the layout, then `npm run lint` again.',
      'Unused names: remove them. An empty block: say in a comment inside it why there is nothing to do.',
      'A name that is not defined: import it, or put right its spelling. If it is one that Node or the browser gives',
      '(as `process` or `document` are), add it to the list of those in eslint.config.mjs, where that code runs.',
      'A function over complexity 30: split it into smaller functions, each with a name that says what it does.',
    );
  if (unpruned)
    lines.push(
      'You fixed a fault that was on the list of old ones: run `npm run lint -- --prune-suppressions` to take it off',
      'the list (eslint-suppressions.json), and commit the list.',
    );
  return lines.join('\n');
}

if (startedDirectly(import.meta.url)) {
  const run = spawnSync(process.execPath, [eslint, ...FOLDERS, ...EXAMPLE_FOLDERS, ...process.argv.slice(2)], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  process.stdout.write(run.stdout ?? '');
  process.stderr.write(run.stderr ?? '');
  if (run.error) throw run.error;
  if (run.status !== 0) console.error(`\n${hint(`${run.stdout}\n${run.stderr}`)}`);
  process.exit(run.status ?? 1);
}
