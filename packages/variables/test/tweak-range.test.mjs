// A tweak range's ends are plain numbers. An end written as an expression ("wall * 2") used to be compared as text,
// and a number compared with text is never smaller or larger, so every value set passed and the part could be built at
// a size the designer ruled out. Such an end is now refused by name, whether or not anything is set (issue #756)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '@rulecad/variables';

const err = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  assert.fail('no error');
};

test('a tweak range whose end is an expression is refused by name, set or not', () => {
  const o = { variables: { wall: { value: 2 }, h: { value: 10, tweak: { min: 'wall * 2', max: 40 } } } };
  for (const set of [{ h: 1 }, { h: 99 }, { h: 10 }, {}]) {
    const e = err(() => resolve(o, { set }));
    assert.equal(e.code, 'var.tweak');
    assert.equal(e.path, 'variables.h.tweak.min');
    assert.match(e.message, /h's tweak range/);
    assert.match(e.message, /"wall \* 2"/);
    assert.match(e.message, /plain number/);
  }
  const top = err(() => resolve({ variables: { h: { value: 10, tweak: { min: 0, max: 'h + 1' } } } }));
  assert.equal(top.code, 'var.tweak');
  assert.equal(top.path, 'variables.h.tweak.max');
});

test('a tweak range end that is a number in quotes, missing, or not finite is refused too', () => {
  for (const tweak of [{ min: '6', max: 12 }, { max: 12 }, { min: 6, max: Infinity }, { min: NaN, max: 12 }]) {
    const e = err(() => resolve({ variables: { h: { value: 7, tweak } } }));
    assert.equal(e.code, 'var.tweak', JSON.stringify(tweak));
  }
});

test('with plain number ends, a value set outside the range is refused and one inside is kept', () => {
  const o = { variables: { wall: { value: 2 }, h: { value: 10, tweak: { min: 4, max: 40 } } } };
  assert.equal(resolve(o, { set: { h: 4 } }).values.h, 4);
  assert.equal(resolve(o, { set: { h: '40' } }).values.h, 40);
  for (const v of [3.9, 40.1, '41', 'tall', '']) {
    const e = err(() => resolve(o, { set: { h: v } }));
    assert.equal(e.code, 'set.range', String(v));
    assert.match(e.message, /from 4 to 40/);
  }
});
