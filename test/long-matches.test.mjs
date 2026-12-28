// Tests assert a finding's code and values, and match only the key phrase of its words (issue #462): a test that
// pins a whole sentence breaks when the message is reworded, far from the change, and makes good messages costly to
// improve. This guard fails on an assert.match (or doesNotMatch) whose pattern is a written-out regular expression
// longer than LONGEST characters, anywhere in the tests, unless it is a command's one golden message: the line before
// the assert says `// golden message: <command>`, and no other assert in that package names the same command. A
// golden message keeps the full wording of a command's main message under review, so rewording it breaks that one
// test and no other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// The longest pattern an assert may write out, in characters between its slashes
const LONGEST = 120;
const GOLDEN = /\/\/\s*golden message:\s*(\S.*?)\s*$/;
// Folders that hold no tests of ours: what npm installed, and designs and data the tests read
const SKIP = new Set(['node_modules', 'fixtures', 'templates', 'template', 'machines', 'defects', '.cache']);

/** Every test module under a folder: test.mjs, *.test.mjs, and any .mjs in a test/ folder. */
function testFiles(dir, inTest = false, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) testFiles(full, inTest || e.name === 'test', out);
    else if (/\.mjs$/.test(e.name) && (inTest || e.name === 'test.mjs' || e.name.endsWith('.test.mjs'))) out.push(full);
  }
  return out;
}

// Where a `/` starts a regular expression rather than a division: after one of these, or at the start
const BEFORE_REGEX = /[(,=:[!&|?{};+\-*%<>~^]$|^$|\b(?:return|typeof|case|in|of)$/;

/**
 * Reads JavaScript from `i` to the end of the expression that starts there (at the comma or closing bracket that
 * ends it, at depth 0): strings, template literals, comments and regular expressions are stepped over whole.
 * Gives the index it stopped at.
 */
function skipExpression(src, i) {
  let depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"') i = skipString(src, i, c);
    else if (c === '`') i = skipTemplate(src, i);
    else if (c === '/' && src[i + 1] === '/') i = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i);
    else if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i + 2) + 2;
    else if (c === '/' && BEFORE_REGEX.test(src.slice(Math.max(0, i - 8), i).trimEnd())) i = skipRegex(src, i).end;
    else if ('([{'.includes(c)) {
      depth++;
      i++;
    } else if (')]}'.includes(c)) {
      if (depth === 0) return i;
      depth--;
      i++;
    } else if (c === ',' && depth === 0) return i;
    else i++;
  }
  return i;
}

function skipString(src, i, quote) {
  for (i++; i < src.length && src[i] !== quote; i++) if (src[i] === '\\') i++;
  return i + 1;
}

function skipTemplate(src, i) {
  for (i++; i < src.length && src[i] !== '`'; i++) {
    if (src[i] === '\\') i++;
    else if (src[i] === '$' && src[i + 1] === '{') i = skipExpression(src, i + 2);
  }
  return i + 1;
}

/** A regular expression literal from its opening slash: its body (between the slashes) and where it ends. */
function skipRegex(src, i) {
  let inClass = false,
    j = i + 1;
  for (; j < src.length && src[j] !== '\n'; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === '[') inClass = true;
    else if (src[j] === ']') inClass = false;
    else if (src[j] === '/' && !inClass) break;
  }
  const body = src.slice(i + 1, j);
  for (j++; /[a-z]/.test(src[j] ?? ''); j++);
  return { body, end: j };
}

/**
 * The asserts in a module that match against a written-out pattern: `{ line, length, golden }` for each, golden
 * being the command named on the line before it (`// golden message: <command>`), if any.
 */
function patternsIn(src) {
  const found = [];
  for (const m of src.matchAll(/\bassert\.(?:match|doesNotMatch)\(/g)) {
    const start = m.index + m[0].length;
    const comma = skipExpression(src, start);
    if (src[comma] !== ',') continue;
    let k = comma + 1;
    while (/\s/.test(src[k])) k++;
    if (src[k] !== '/') continue;
    const { body } = skipRegex(src, k);
    const lines = src.slice(0, m.index).split('\n');
    const line = lines.length;
    const before = lines
      .slice(0, -1)
      .reverse()
      .find((l) => l.trim());
    const golden = before?.match(GOLDEN)?.[1];
    found.push({ line, length: body.length, golden });
  }
  return found;
}

test("the scanner reads an assert's pattern whole, whatever comes before it, and the golden mark above it", () => {
  const long = 'a'.repeat(LONGEST + 1);
  const src = [
    "assert.match(f(a, [b, c], { d: 'e, f' }), /short/);",
    `assert.match(out.replace(/,/g, ''), /${long}/);`,
    'assert.match(`x ${y(1, 2)}`, /[/]\\/two/);',
    '// golden message: check',
    `assert.doesNotMatch(\n  text,\n  /${long}/,\n);`,
    "assert.match(text, new RegExp('not a literal'));",
  ].join('\n');
  assert.deepEqual(patternsIn(src), [
    { line: 1, length: 5, golden: undefined },
    { line: 2, length: LONGEST + 1, golden: undefined },
    { line: 3, length: 8, golden: undefined },
    { line: 5, length: LONGEST + 1, golden: 'check' },
  ]);
});

test(`no test matches a written-out pattern of more than ${LONGEST} characters, outside one golden message per command`, () => {
  const files = [...testFiles(path.join(ROOT, 'test')), ...testFiles(path.join(ROOT, 'packages'))];
  assert.ok(files.length > 300, `the tests are found (${files.length} files)`);
  const long = [],
    goldens = new Map();
  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const pkg = rel.startsWith('packages/') ? rel.split('/').slice(0, 2).join('/') : 'test';
    for (const x of patternsIn(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'))) {
      if (x.golden) {
        const key = `${pkg} ${x.golden}`;
        goldens.set(key, [...(goldens.get(key) ?? []), `${rel}:${x.line}`]);
      } else if (x.length > LONGEST) long.push(`${rel}:${x.line} (${x.length} characters)`);
    }
  }
  assert.deepEqual(
    long,
    [],
    `these asserts match a sentence written out whole, so rewording the message breaks them. Assert the finding's code ` +
      `and values, and match only the key phrase of its words; or, for the one test that reviews a command's main ` +
      `message, write "// golden message: <command>" on the line before the assert (CONTRIBUTING.md, Tests)`,
  );
  const twice = [...goldens].filter(([, at]) => at.length > 1).map(([key, at]) => `${key}: ${at.join(', ')}`);
  assert.deepEqual(twice, [], 'each command has one golden message in its package, not more');
});
