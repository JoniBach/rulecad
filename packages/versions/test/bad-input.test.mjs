// compare() names what a snapshot lacks, where it ended in "Cannot read properties of undefined (reading 'variables')"
// (issue #547, the review's finding journey-libraries-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '@rulecad/versions';

const whole = { object: {}, entries: [], js: '' };
const any = (x) => /** @type {any} */ (x);

test('a snapshot that lacks something is refused, saying which snapshot and what', () => {
  assert.throws(() => compare(any({}), any({})), /before is a snapshot .* needs object/);
  assert.throws(() => compare(whole, any(undefined)), /after is a snapshot .* needs a snapshot/);
  assert.throws(() => compare(any({ ...whole, entries: undefined }), whole), /before .* needs entries/);
  assert.throws(() => compare(whole, any({ ...whole, js: null })), /after .* needs js/);
  assert.deepEqual(compare(whole, whole), { kind: null, reasons: [] });
});
