// A board's mounting hole for a thread @rulecad/fixings cannot read (issue #482): refused under mountHole's name in the
// words it always had, and now with fixings' code, field and value, so a program can tell it without the words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountHole } from '../parts.mjs';

test("a thread fixings has no rule set for is refused under mountHole's name with fixings' code", () => {
  assert.throws(
    () => mountHole('M7', 0, 0),
    (e) => {
      assert.deepEqual([e.code, e.field, e.got], ['fixings.name', 'name', 'M7']);
      assert.match(e.message, /^mountHole: no thread "M7"/);
      return true;
    },
  );
});
