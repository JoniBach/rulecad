// cad's shared small helpers (lib/helpers.mjs, issue #469): a length as a message says it, a part's name as every check
// reads it, and the sums on 3D vectors. Copies of these in single files had drifted apart (one read a name up to its
// first '.' only, mm said three decimals in some files and two in others); each is now written once, and the lint
// refuses a new copy (test/lint-config.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mm, mm2, fixed, isNamed, top, dot, sub, add, scale, cross, norm, unit } from '../lib/helpers.mjs';

test('mm says a length to three decimals and mm2 to two, without trailing zeros', () => {
  assert.equal(mm(1.23456), '1.235');
  assert.equal(mm2(1.23456), '1.23');
  assert.equal(mm(2), '2');
  assert.equal(mm2(2.5), '2.5');
  assert.equal(mm(-0.0001), '0');
  assert.equal(mm('3.14159'), '3.142', 'a number given as text is read as the number');
  assert.equal(fixed(2.46, 0), '2');
  assert.equal(fixed(1.23456, 4), '1.2346');
});

test('lengths.map(mm) reads every length: the index map hands over is not taken for the decimals', () => {
  assert.deepEqual([1.234, 5.678].map(mm), ['1.234', '5.678']);
  assert.deepEqual([1.234, 5.678].map(mm2), ['1.23', '5.68']);
  assert.deepEqual([1.23456, 5.67891, 9.87654].map(mm), ['1.235', '5.679', '9.877']);
});

test('top reads the item a name or an address is on, up to its first dot or @', () => {
  assert.equal(top('arm'), 'arm');
  assert.equal(top('arm.body'), 'arm');
  assert.equal(top('x1.top@80'), 'x1');
  assert.equal(top('x1@80'), 'x1');
  assert.equal(top('m1.shaft.tip'), 'm1');
  assert.equal(top('keyboard/keycap.cap'), 'keyboard/keycap', 'a slash is part of the name');
  assert.equal(top(7), '7');
});

test('isNamed answers to a part, its item, its leaf and a name under it, but not to a longer name', () => {
  const p = { name: 'arm.body', item: 'arm', leaf: 'body' };
  for (const n of ['arm.body', 'arm', 'body']) assert.equal(isNamed(p, n), true, n);
  assert.equal(isNamed({ name: 'arm.body.pin' }, 'arm.body'), true);
  assert.equal(isNamed({ name: 'armour.body' }, 'arm'), false);
  assert.equal(isNamed({ name: 'arm/body' }, 'arm'), false, 'a slash does not part a name');
  assert.equal(isNamed({ name: 'kit/arm.body' }, 'kit/arm'), true);
});

test('the vector sums', () => {
  const a = [1, 2, 3],
    b = [4, -5, 6];
  assert.equal(dot(a, b), 12);
  assert.deepEqual(sub(a, b), [-3, 7, -3]);
  assert.deepEqual(add(a, b), [5, -3, 9]);
  assert.deepEqual(add(a, b, 2), [9, -8, 15]);
  assert.deepEqual(add(a, b, -1), sub(a, b));
  assert.deepEqual(scale(a, 2), [2, 4, 6]);
  assert.deepEqual(cross([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.deepEqual(cross(a, b), [27, 6, -13]);
  assert.equal(dot(cross(a, b), a), 0);
  assert.equal(norm([3, 4, 12]), 13);
  assert.deepEqual(unit([0, 3, 4]), [0, 0.6, 0.8]);
  assert.deepEqual(unit([0, 0, -2]), [0, 0, -1]);
});
