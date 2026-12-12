// lint(): a `* 100` inside a message's ${…} that a % follows is a conversion to a percentage, not a measurement
// (issue #435: launcher/magazine failed its check on `${(strain * 100).toFixed(1)}%` in its error messages)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lint } from '@rulecad/variables';

const texts = (source) => lint(source).map((r) => `${r.line}: ${r.text}`);

test("the magazine's percent in an error message passes", () => {
  const line =
    'if (model.strain(most) > material.strainLimit) throw new Error(`the spring sees ${(model.strain(most) * 100).toFixed(1)}% strain when full: longer leaves or more turns`)';
  assert.deepEqual(texts(line), []);
  assert.deepEqual(texts('const s = `${Math.round(100 * share)}% of the load`;'), [], '100 on either side of the *');
  assert.deepEqual(texts('const s = `${share * 100}%`;'), [], 'with nothing after the %');
  assert.deepEqual(texts('const s = `a ${a * 100}% and b ${(b * 100).toFixed(2)}%`;'), [], 'two in one message');
});

test('a 100 that is not a percentage in a message is still listed', () => {
  assert.deepEqual(texts('const w = v.width * 100;'), ['1: 100'], 'outside a message');
  assert.deepEqual(texts('const s = `${v.width * 100} mm`;'), ['1: 100'], 'no % after the ${…}');
  assert.deepEqual(texts('const s = `${v.width + 100}%`;'), ['1: 100'], 'added, not multiplied');
  assert.deepEqual(texts('const s = `${share * 1000}%`;'), ['1: 1000'], 'only 100 converts to a percentage');
  assert.deepEqual(texts('const s = `${share * 100 + 5}%`;'), ['1: 5'], 'the other numbers in it are still read');
  assert.deepEqual(texts('const s = `${f(share * 100)} %`;'), ['1: 100'], 'the % must come straight after the }');
  assert.deepEqual(
    texts('const s = `${`${x * 100}` + y}%`;'),
    ['1: 100'],
    'a template inside the ${…} is its own message, with no % after its own }',
  );
});
