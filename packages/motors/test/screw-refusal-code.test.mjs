// A mount's screw that @rulecad/fixings refuses (issue #482): the refusal is passed on under the mount's name with the
// words it always had, and with fixings' code, field and value, so a program can tell it without reading the words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountModel, motorModel } from '../motors.mjs';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

test("a screw fixings cannot read is refused under the mount's name with fixings' code", () => {
  const motor = motorModel('nema17');
  assert.throws(
    () => mountModel(motor, { plate: 4, screw: 'M3 frobnicate' }),
    (e) =>
      e.code === 'fixings.name' &&
      /^mount: "M3 frobnicate": nothing is called "frobnicate"\. A head form is one of /.test(e.message),
  );
  assert.throws(
    () => mountModel(motor, { plate: 4, screw: 'Q9' }),
    (e) =>
      e.code === 'fixings.name' && e.field === 'name' && /^mount: fixing name: "Q9" does not start/.test(e.message),
  );
});
