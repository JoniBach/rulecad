// The lint fails on a name used that nothing defines (no-undef, issue #875). A removed import left seven names
// undefined in flexures' compose.mjs (#845), and a missing import passed the lint and the types in #850: only the
// tests caught them, and code no test reaches would have shipped broken. Here new code with such a name fails; code
// Node runs may use Node's names and not a browser's, and the pages and workers a browser runs the other way round;
// and the rule has no list of old faults to hide a new one in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { BROWSER_FILES } from '../eslint.config.mjs';
import { hint } from '../scripts/lint.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const eslint = new ESLint({ cwd: root });
/** What the lint says of `code` were it the file `file`: each fault as "rule: message". */
const lint = async (code, file) =>
  (await eslint.lintText(code, { filePath: path.join(root, file) }))[0].messages.map(
    (m) => `${m.ruleId}: ${m.message}`,
  );
const undefinedName = (name) => `no-undef: '${name}' is not defined.`;

// A file Node runs, and one of each kind a browser runs
const NODE = ['packages/gears/new.mjs', 'packages/cad/lib/new.mjs', 'scripts/new.mjs', 'test/new.test.mjs'];
const BROWSER = [
  'packages/viewer/site/new.mjs',
  'docs/src/demos/new.mjs',
  'packages/fit/worker.mjs',
  'packages/topopt/worker-body.mjs',
  'packages/fea/worker-protocol.mjs',
  'scripts/worker-protocol.mjs',
];

test('the rule is an error for every file the lint reads', async () => {
  for (const file of [...NODE, ...BROWSER, 'docs/build.mjs', 'packages/viewer/site/boot.js']) {
    const seen = await eslint.calculateConfigForFile(path.join(root, file));
    assert.equal(seen.rules['no-undef']?.[0], 2, `${file}: no-undef is an error`);
  }
});

test('a name used that nothing defines fails, as a removed import leaves it', async () => {
  // the import of `bridge` taken out, its use left in
  const removed = "import { beam } from './beam.mjs';\nexport const span = (w) => bridge(beam(w));\n";
  for (const file of [...NODE, ...BROWSER])
    assert.deepEqual(await lint(removed, file), [undefinedName('bridge')], file);
  // with the import back, it passes
  const whole = "import { beam, bridge } from './beam.mjs';\nexport const span = (w) => bridge(beam(w));\n";
  assert.deepEqual(await lint(whole, NODE[0]), []);
  // a name misspelt, and one set without being declared
  assert.deepEqual(await lint('export const area = (w, height) => (height > 0 ? w * hieght : 0);\n', NODE[0]), [
    undefinedName('hieght'),
  ]);
  assert.deepEqual(await lint('export function f() {\n  total = 1;\n}\n', NODE[0]), [undefinedName('total')]);
});

test("the language's own names, and those Node and browsers both give, pass everywhere", async () => {
  const code =
    'export const m = new Map([[1, Promise.resolve(globalThis)]]);\n' +
    "export const u = new URL('https://example.com');\n" +
    'export const t = setTimeout(() => console.log(structuredClone(m)), 1);\n' +
    'export const b = new TextEncoder().encode(atob(btoa(String(performance.now()))));\n';
  for (const file of [...NODE, ...BROWSER]) assert.deepEqual(await lint(code, file), [], file);
});

test("code Node runs may use Node's names, and not a browser's", async () => {
  const node = 'export const here = process.cwd();\nexport const bytes = Buffer.from(here);\n';
  const page = "export const box = document.getElementById('box');\nexport const wide = window.innerWidth;\n";
  for (const file of NODE) {
    assert.deepEqual(await lint(node, file), [], file);
    assert.deepEqual(await lint(page, file), [undefinedName('document'), undefinedName('window')], file);
  }
});

test("the pages and workers a browser runs may use the browser's names, and not Node's", async () => {
  const node = 'export const here = process.cwd();\nexport const bytes = Buffer.from(here);\n';
  const page = "export const box = document.getElementById('box');\nexport const wide = window.innerWidth;\n";
  const worker = 'onmessage = (e) => postMessage(e.data);\n';
  for (const file of BROWSER) {
    assert.deepEqual(await lint(page, file), [], file);
    assert.deepEqual(await lint(worker, file), [], file);
    assert.deepEqual(await lint(node, file), [undefinedName('process'), undefinedName('Buffer')], file);
  }
  // a name every page has that is more often a slip is not on the list: it fails there too
  assert.deepEqual(await lint('export const label = name + status;\n', BROWSER[0]), [
    undefinedName('name'),
    undefinedName('status'),
  ]);
});

test('code may still ask whether a name is there, and a file may name one it sets itself', async () => {
  const asks = "export const inNode = typeof process !== 'undefined';\n";
  assert.deepEqual(await lint(asks, 'packages/viewer/site/new.mjs'), []);
  const sets =
    '/* global document -- the stand-in this file sets */\n' +
    'globalThis.document = { title: 1 };\nexport const title = document.title;\n';
  assert.deepEqual(await lint(sets, 'test/new.test.mjs'), []);
});

/**
 * How many files or folders a pattern of BROWSER_FILES names: `*` is any one name, and a last `**` a folder with
 * something in it. (Read here by hand: node's own glob is not settled in the oldest Node the kit runs on.)
 * @param {string} dir @param {string[]} parts the pattern, split at its slashes @returns {number}
 */
function named(dir, [part, ...rest]) {
  if (part === undefined) return 1;
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return 0;
  if (part === '**') return fs.readdirSync(dir).length ? 1 : 0;
  const names = part === '*' ? fs.readdirSync(dir) : [part].filter((name) => fs.existsSync(path.join(dir, name)));
  return names.reduce((sum, name) => sum + named(path.join(dir, name), rest), 0);
}

test('every pattern of the files a browser runs names files that are there', () => {
  for (const pattern of BROWSER_FILES)
    assert.ok(
      named(root, pattern.split('/')) > 0,
      `${pattern} names files (a folder moved or renamed: put the pattern right)`,
    );
  assert.equal(named(root, ['packages', '*', 'no-such-worker.mjs']), 0, 'a pattern that names nothing is found');
  assert.equal(named(root, ['docs', 'no-such-folder', '**']), 0);
});

test('no undefined name is on the list of old faults, where a new one could hide', () => {
  const listed = JSON.parse(fs.readFileSync(path.join(root, 'eslint-suppressions.json'), 'utf8'));
  const back = Object.entries(listed)
    .filter(([, rules]) => 'no-undef' in rules)
    .map(([file]) => file);
  assert.deepEqual(back, [], 'put these right in the code rather than list them: the lint says where each is');
});

test("the lint's failure says what to do about a name that is not defined", () => {
  assert.match(hint('1 problem'), /A name that is not defined: import it/);
  assert.match(hint('1 problem'), /add it to the list of those in eslint\.config\.mjs/);
});
