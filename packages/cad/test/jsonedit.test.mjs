// lib/jsonedit.mjs, the edits cad set, add and remove make in a file's text: a key the file writes with an escape, and
// a key it writes twice (issue #541). The place a member starts was looked for as the text cad itself would write for
// its key, so a key spelt another way ("b\u0041" for "bA") was not found, and removing the key before it took it too;
// and an edit of a key written twice changed the first of them, where JSON.parse reads the last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAt, setAt, appendAt, removeAt } from '../lib/jsonedit.mjs';

test('removing a key keeps the key after it, however the file spells that key', () => {
  // (it gave "{ }": the key "bA" went with "a")
  assert.equal(removeAt('{ "a": 1, "b\\u0041": 2 }', ['a']), '{ "b\\u0041": 2 }');
  const lines = '{\n  "a": 1,\n  "b\\u0041": { "x": "\\"a\\": 1" },\n  "\\u0063": 3\n}\n';
  assert.deepEqual(JSON.parse(lines), { a: 1, bA: { x: '"a": 1' }, c: 3 });
  assert.equal(removeAt(lines, ['a']), '{\n  "b\\u0041": { "x": "\\"a\\": 1" },\n  "\\u0063": 3\n}\n');
  assert.equal(removeAt(lines, ['bA']), '{\n  "a": 1,\n  "\\u0063": 3\n}\n');
  assert.equal(removeAt(lines, ['c']), '{\n  "a": 1,\n  "b\\u0041": { "x": "\\"a\\": 1" }\n}\n');
  // a key whose value is its own name: the member starts at its key, not at the value (it gave '{ "b" }')
  assert.equal(removeAt('{ "a": 1, "b": "b" }', ['a']), '{ "b": "b" }');
  // the other edits find an escaped key by its name too, and leave its spelling as it is
  assert.equal(getAt(lines, ['bA', 'x']), '"a": 1');
  assert.equal(setAt(lines, ['c'], 4), lines.replace('"\\u0063": 3', '"\\u0063": 4'));
});

test('an edit of a key the file writes twice is refused by name, and an edit of any other key is made', () => {
  const twice = '{ "a": 1, "list": [1], "a": 2, "b": { "x": 1 }, "b": { "x": 2 } }';
  assert.equal(JSON.parse(twice).a, 2, 'JSON.parse reads the last of them');
  for (const edit of [
    () => setAt(twice, ['a'], 3), // (it changed the first, so the file read as before)
    () => getAt(twice, ['a']),
    () => removeAt(twice, ['a']),
    () => setAt(twice, ['b', 'x'], 3),
    () => setAt(twice, ['b', 'y'], 3), // (a key added to an object written twice)
  ])
    assert.throws(edit, (e) => e.code === 'edit.twice' && /is written twice in the file/.test(e.message));
  // a key written once, inside an object written twice: it may be in the one that is not read (setting b.x left the
  // file reading as before, { b: { y: 2 } })
  const inside = '{ "b": { "x": 1, "z": 1 }, "b": { "y": 2 } }';
  for (const edit of [
    () => setAt(inside, ['b', 'x'], 3),
    () => getAt(inside, ['b', 'x']),
    () => removeAt(inside, ['b', 'x']),
  ])
    assert.throws(edit, (e) => e.code === 'edit.twice' && /^b is written twice in the file/.test(e.message));
  assert.throws(() => setAt('{ "a": 1, "a": 2, "a": 3 }', ['a'], 4), /a is written 3 times in the file/);
  assert.equal(appendAt(twice, ['list'], 2), twice.replace('[1]', '[1, 2]'));
  assert.equal(setAt('{ "a": 1, "a": 2, "c": 3 }', ['c'], 4), '{ "a": 1, "a": 2, "c": 4 }');
});
