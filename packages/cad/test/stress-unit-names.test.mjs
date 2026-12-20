// cad check's list of units knows kPa and Pa as well as MPa and GPa (issue #861): the unit check holds each as a stress
// of its own size, so a design variable in one is no slip for MPa to be read as a plain number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unitFindings } from '../lib/schema.mjs';

const found = (unit) => unitFindings({ variables: { p: { value: 350, unit } } }, 'd.json');

test('a variable in kPa, Pa, MPa or GPa is in a unit cad knows; a slip is still warned of', () => {
  for (const unit of ['kPa', 'Pa', 'MPa', 'GPa']) assert.deepEqual(found(unit), [], unit);
  assert.match(found('MPA')[0].text, /did you mean "MPa"/);
});
