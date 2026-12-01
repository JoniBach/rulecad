// compare() and the files a design read besides its own (issue #416): a release records the text of the helpers its
// code imports and of the rule sets its fixings read, and a change to any of them is a change to the part, a patch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../versions.mjs';

const object = { variables: { w: { value: 10 } } },
  entries = [{ name: 'w', value: 10 }];
const snap = (reads) => ({ object, entries, js: 'export const main = () => null\n', ...(reads ? { reads } : {}) });
const texts = (r) => compare(snap(r.before), snap(r.after)).reasons.map((x) => `${x.kind} ${x.text}`);

test('a helper or rule set read besides the design changed, added, gone or no longer read is a patch, said by its path', () => {
  const was = { 'projects/home/objects/box.js': 'export const a = 1\n', 'rules/m3.json': '{"clearance": 3.4}' };
  assert.deepEqual(texts({ before: was, after: { ...was } }), [], 'the same text: no change');
  assert.deepEqual(
    texts({ before: was, after: { ...was, 'projects/home/objects/box.js': 'export const a = 1\n\n' } }),
    [],
    'only a trailing line: no change',
  );
  assert.deepEqual(texts({ before: was, after: { ...was, 'rules/m3.json': '{"clearance": 4.4}' } }), [
    'patch rules/m3.json changed',
  ]);
  assert.deepEqual(texts({ before: was, after: { ...was, 'rules/m4.json': '{}' } }), ['patch now reads rules/m4.json']);
  assert.deepEqual(texts({ before: { ...was, 'rules/m4.json': null }, after: { ...was, 'rules/m4.json': '{}' } }), [
    'patch now reads rules/m4.json',
  ]);
  assert.deepEqual(texts({ before: was, after: { ...was, 'rules/m3.json': null } }), ['patch rules/m3.json is gone']);
  assert.deepEqual(texts({ before: was, after: { 'rules/m3.json': was['rules/m3.json'] } }), [
    'patch no longer reads projects/home/objects/box.js',
  ]);
  assert.equal(compare(snap(was), snap({ ...was, 'rules/m3.json': '{}' })).kind, 'patch');
});

test('snapshots without the files they read (a caller that keeps none) compare as before', () => {
  assert.deepEqual(texts({ before: null, after: { 'rules/m3.json': '{}' } }), []);
  assert.deepEqual(texts({ before: { 'rules/m3.json': '{}' }, after: null }), []);
});
