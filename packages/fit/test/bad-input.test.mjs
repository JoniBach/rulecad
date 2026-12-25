// A mesh with no faces is refused: the gap to it came back as Infinity (null once written as JSON), as if the two were
// far apart, so a check of an empty mesh passed (issue #547, the review's finding journey-libraries-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closest, closestAt, inside } from '@rulecad/fit';
import { codes } from '@rulecad/fit/codes';

/** @type {import('@rulecad/fit').Face[]} */
const face = [
  [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ],
];
const refused = (field, words) => (e) => {
  assert.equal(e.code, 'fit.input', e.stack);
  assert.equal(e.field, field);
  assert.match(e.message, words);
  return true;
};

test('closest and closestAt refuse a mesh with no faces, by name', () => {
  for (const f of [closest, closestAt]) {
    assert.throws(() => f([], face), refused('a', /a has no faces/));
    assert.throws(() => f(face, []), refused('b', /b has no faces/));
  }
});

test("fit's other refusals carry the same code, with the field refused", () => {
  assert.ok(codes['fit.input']);
  assert.throws(() => closest(/** @type {any} */ (null), face), refused('a', /not null/));
  assert.throws(() => closest(face, face, 0), refused('reach', /above 0 mm/));
  assert.throws(() => inside(face, /** @type {any} */ ([0, 0])), refused('p', /\[x, y, z\]/));
});
