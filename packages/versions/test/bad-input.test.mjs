// compare() names what a snapshot lacks, where it ended in "Cannot read properties of undefined (reading 'variables')"
// (issue #547, the review's finding journey-libraries-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bump, compare, satisfies } from '@rulecad/versions';
import { codes } from '@rulecad/versions/codes';

const whole = { object: {}, entries: [], js: '' };
const any = (x) => /** @type {any} */ (x);

test('a snapshot that lacks something is refused, saying which snapshot and what', () => {
  assert.throws(() => compare(any({}), any({})), /before is a snapshot .* needs object/);
  assert.throws(() => compare(whole, any(undefined)), /after is a snapshot .* needs a snapshot/);
  assert.throws(() => compare(any({ ...whole, entries: undefined }), whole), /before .* needs entries/);
  assert.throws(() => compare(whole, any({ ...whole, js: null })), /after .* needs js/);
  assert.deepEqual(compare(whole, whole), { kind: null, reasons: [] });
});

test('each refusal carries a code the package lists, the field refused and what it got', () => {
  const refused = (field, got) => (e) => {
    assert.ok(codes[e.code], `${e.code} is listed`);
    assert.deepEqual([e.field, e.got], [field, got]);
    return true;
  };
  assert.throws(() => compare(any({ ...whole, js: 3 }), whole), refused('before.js', 3));
  assert.throws(() => compare(whole, any(null)), refused('after', null));
  assert.throws(() => bump('1.2', 'major'), refused('version', '1.2'));
  assert.throws(() => bump('1.2.0', any('big')), refused('kind', 'big'));
  assert.throws(() => satisfies('1.2.0', '>1'), refused('range', '>1'));
});
