// The schema validator (lib/schema.mjs) against every JSON Schema keyword the shipped schemas use (issue #523): a case
// per keyword it once skipped, so out-of-range numbers and misspelt keys passed, and a walk of every schema that fails
// on a keyword the validator does not implement, so a schema edit cannot bring in one that is silently skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validate, schema, KEYWORDS } from '../lib/schema.mjs';

const SCHEMAS = new URL('../schemas/', import.meta.url);
const paths = (found) => found.map((x) => `${x.path}: ${x.message}`);

test('oneOf: a value that fits none of its alternatives is refused, with the nearest one said', () => {
  const s = { oneOf: [{ type: 'string' }, { type: 'object', additionalProperties: false, properties: { kind: {} } }] };
  assert.deepEqual(validate('box', s), []);
  assert.deepEqual(validate({ kind: 'box' }, s), []);
  assert.deepEqual(paths(validate(5, s)), ['(top): should be string or object, not integer']);
  // (a misspelt key: the object alternative is the one meant, so its problem is said, not "should be string")
  assert.deepEqual(paths(validate({ kidn: 'box' }, s)), ['kidn: not allowed here (did you mean "kind"?)']);
});

test('minimum and maximum: a number outside them is refused, saying the limit and the value', () => {
  const s = { type: 'integer', minimum: 1, maximum: 8 };
  assert.deepEqual(validate(1, s), []);
  assert.deepEqual(validate(8, s), []);
  assert.deepEqual(paths(validate(0, s)), ['(top): should be at least 1 (got 0)']);
  assert.deepEqual(paths(validate(99, s)), ['(top): should be at most 8 (got 99)']);
  assert.deepEqual(
    validate('n * 2', { minimum: 1 }),
    [],
    'an expression is not a number: its value is checked where it is worked out',
  );
});

test('a keyword beside a $ref applies too: a repeat of no copies is refused, an expression left to its build', () => {
  const s = { $defs: { expr: { type: ['number', 'string'] } }, $ref: '#/$defs/expr', minimum: 1 };
  assert.deepEqual(validate(2, s), []);
  assert.deepEqual(validate('rows * 2', s), []);
  assert.deepEqual(paths(validate(0, s)), ['(top): should be at least 1 (got 0)']);
  assert.deepEqual(paths(validate(true, s)), ['(top): should be number or string, not boolean']);
});

test('exclusiveMinimum: the limit itself is refused', () => {
  const s = { type: 'number', exclusiveMinimum: 0 };
  assert.deepEqual(validate(0.1, s), []);
  assert.deepEqual(paths(validate(0, s)), ['(top): should be more than 0 (got 0)']);
});

test('minProperties: an object with too few keys is refused', () => {
  const s = { type: 'object', minProperties: 1 };
  assert.deepEqual(validate({ a: 1 }, s), []);
  assert.deepEqual(paths(validate({}, s)), ['(top): needs at least 1 entry']);
});

test('minLength: a string too short is refused', () => {
  const s = { type: 'string', minLength: 1 };
  assert.deepEqual(validate('a', s), []);
  assert.deepEqual(paths(validate('', s)), ['(top): should not be empty']);
});

test('const: any other value is refused', () => {
  const s = { const: 2 };
  assert.deepEqual(validate(2, s), []);
  assert.deepEqual(paths(validate(3, s)), ['(top): should be 2 (got 3)']);
});

test('uniqueItems: a list with an entry twice is refused, naming it', () => {
  const s = { type: 'array', uniqueItems: true };
  assert.deepEqual(validate(['x', 'y'], s), []);
  assert.deepEqual(paths(validate(['x', 'y', 'x'], s)), ['(top): has "x" twice (entries 0 and 2)']);
});

test('the shipped schemas: the cases the review found are refused', () => {
  const assembly = (more) => ({ title: 'A', kind: 'fit', ...more });
  const frame = (f) => assembly({ frame: { kind: 'box', inside: [100, 100, 100], profile: '2020', ...f } });
  const refused = (value, kind, path) =>
    assert.ok(
      validate(value, schema(kind)).some((x) => x.path === path),
      `${kind} ${JSON.stringify(value)}: expected a problem at ${path}, got ${JSON.stringify(validate(value, schema(kind)))}`,
    );
  refused(frame({ join: 5 }), 'assembly', 'frame.join');
  refused(frame({ shelves: -3 }), 'assembly', 'frame.shelves');
  refused(frame({ printed: 7 }), 'assembly', 'frame.printed');
  refused(frame({ supports: {} }), 'assembly', 'frame.supports');
  refused(frame({ printed: { material: 'pla', infill: 7 } }), 'assembly', 'frame.printed.infill');
  const problem = (more) => ({
    title: 'P',
    material: 'pla',
    space: { at: [0, 0], size: [10, 10] },
    supports: [],
    loads: [],
    ...more,
  });
  refused(problem({ space: 42 }), 'problem', 'space');
  refused(problem({ space: { at: [0, 0], sise: [10, 10] } }), 'problem', 'space.sise');
  refused({ title: 'O', version: '1.2.3abc', variables: {} }, 'object', 'version');
});

// Words that say what a schema means and nothing about a value: an editor reads them, the validator need not
const NOTES = new Set(['$schema', '$id', 'title', 'description', 'defaultSnippets', 'default', 'examples', '$comment']);
// Inside these a key is a name (a property, a definition), not a keyword
const NAMED = new Set(['properties', '$defs', 'patternProperties']);

function keywordsOf(s, out = new Map(), at = '') {
  if (!s || typeof s !== 'object') return out;
  if (Array.isArray(s)) {
    s.forEach((x, i) => keywordsOf(x, out, `${at}[${i}]`));
    return out;
  }
  for (const [k, v] of Object.entries(s)) {
    if (!out.has(k)) out.set(k, `${at}/${k}`);
    if (NOTES.has(k) || k === 'enum' || k === 'const' || k === 'required') continue; // (values, not schemas)
    if (NAMED.has(k)) for (const [n, x] of Object.entries(v)) keywordsOf(x, out, `${at}/${k}/${n}`);
    else if (v && typeof v === 'object') keywordsOf(v, out, `${at}/${k}`);
  }
  return out;
}

test('every keyword in every shipped schema is one the validator implements', () => {
  const files = fs.readdirSync(SCHEMAS).filter((f) => f.endsWith('.schema.json'));
  assert.ok(files.length >= 7, `the schemas: ${files.join(', ')}`);
  const unknown = [];
  for (const f of files)
    for (const [k, where] of keywordsOf(JSON.parse(fs.readFileSync(new URL(f, SCHEMAS), 'utf8'))))
      if (!NOTES.has(k) && !KEYWORDS.includes(k)) unknown.push(`${f}: ${k} (first at ${where})`);
  assert.deepEqual(unknown, [], 'keywords the validator would skip');
});

test('the walk itself finds a keyword the validator does not implement', () => {
  const found = [...keywordsOf({ properties: { a: { type: 'number', multipleOf: 2 } } }).keys()];
  assert.ok(found.includes('multipleOf') && !KEYWORDS.includes('multipleOf'));
});
