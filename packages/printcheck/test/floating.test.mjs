// A part with nothing on the bed cannot print, and fails as that (issue #433, review finding journey-libraries-15).
// The review found a cube 10 mm above the bed gave three warnings and no failure, so a program that stopped on fail
// alone shipped it. It now fails as print.off-bed, its words giving the gap in mm, sliced or not, whatever else is
// said of it; a part on the bed, and one a hair above it, do not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';

const printer = {
  bed: 256,
  overhang: 45,
  layer: 0.2,
  support_gap: 0.2,
  bridge: 5,
  line: 0.42,
  print_gap: 0.3,
  foot: 0.15,
};
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const faults = (found) => found.filter((x) => x.level === 'fail' || x.level === 'warn');

for (const slice of [true, false])
  test(`a 10 mm cube 10 mm above the bed fails as print.off-bed, saying the gap (${slice ? 'sliced' : 'unsliced'})`, () => {
    const found = check(box([0, 0, 10], [10, 10, 20]), printer, { slice }),
      off = found.find((x) => x.code === 'print.off-bed');
    assert.equal(off?.level, 'fail', said(found));
    assert.match(off.text, /z = 10 mm/, 'the text names the gap in mm');
    assert.ok(
      found.some((x) => x.level === 'fail'),
      'a program that stops on fail stops on it',
    );
  });

test('the same cube on the bed gives no fault at all', () => {
  const found = check(box([0, 0, 0], [10, 10, 10]), printer);
  assert.deepEqual(faults(found), [], said(found));
});

test('a part lifted less than a hair off the bed is on it', () => {
  const found = check(box([0, 0, 1e-6], [10, 10, 10]), printer);
  assert.ok(!found.some((x) => x.code === 'print.off-bed'), said(found));
});
