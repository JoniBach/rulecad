// An obstacle's own clear (its clearance, overriding the default) is kept however large it is (issue #412): the search
// for what is near a straight run used to reach only about 1 mm past the default clearance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smooth } from '@rulecad/smooth';

const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.15, layer: 'top' });
const route = [w(0, 0), w(2, 1), w(4, 0)];

test('an obstacle with clear 2.5 mm, 2.1 mm from the straight run, keeps the bend', () => {
  const far = { layer: 'top', net: 'B', clear: 2.5, shape: { circle: { x: 2, y: -2.2, r: 0.1 } } };
  assert.equal(smooth([{ route, net: 'A' }], [far])[0].length, 3);
});

test('the same obstacle with a small clear is out of the way', () => {
  const far = { layer: 'top', net: 'B', clear: 0.2, shape: { circle: { x: 2, y: -2.2, r: 0.1 } } };
  assert.equal(smooth([{ route, net: 'A' }], [far])[0].length, 2);
});
