// The object schema takes a tweak range's ends as plain numbers only: an end written as an expression ("wall * 2")
// was let through, and @rulecad/variables then compared the value set with text, so every value passed (issue #756)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, schema } from '../lib/schema.mjs';

const object = (tweak) => ({ variables: { wall: { value: 2 }, h: { value: 10, tweak } } });

test('the object schema refuses a tweak range end that is not a plain number, by its path', () => {
  for (const [tweak, end] of [
    [{ min: 'wall * 2', max: 40 }, 'min'],
    [{ min: 4, max: 'wall * 20' }, 'max'],
    [{ min: '4', max: 40 }, 'min'],
  ]) {
    const problems = validate(object(tweak), schema('object'));
    assert.ok(
      problems.some((p) => p.path === `variables.h.tweak.${end}` && /should be number/.test(p.message)),
      `${JSON.stringify(tweak)}: ${JSON.stringify(problems)}`,
    );
  }
  assert.deepEqual(validate(object({ min: 4, max: 40, step: 0.5 }), schema('object')), []);
});
