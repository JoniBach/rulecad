// A snap pin's friction (issue #1003): the force to pull it out of its hole is worked out from it, so one that is not a
// number of 0 or more is refused by name, one past what printed plastic reaches on itself is warned of, and a barb that
// only friction would hold passes no pull. The same as a snap hook's in @rulecad/flexures (issue #808).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinModel, snapPinModel } from '../fixings.mjs';
import { load } from '@rulecad/fixings';
import { FRICTION_MOST } from '../../flexures/core.mjs';
import { firstByCode, relClose } from '../../../test/assert.mjs';
await load();

const PIN = 'snap pin 4x8',
  SIZES = { diameter: 4, length: 8 },
  refused = (friction) => (e) =>
    e.code === 'fixings.input' && e.field === 'friction' && Object.is(e.got, friction) && /0 or more/.test(e.message);

test("a snap pin's friction that is not a number of 0 or more is refused, by the function asked", () => {
  for (const friction of [NaN, -1, '0.5', Infinity]) {
    assert.throws(() => snapPinModel(SIZES, { E: 2700, friction }), refused(friction), `snapPinModel: ${friction}`);
    assert.throws(() => pinModel(PIN, { friction, pull: 100 }), refused(friction), `pinModel: ${friction}`);
  }
  assert.throws(() => pinModel(PIN, { friction: NaN }), /^Error: pinModel: /);
});

test('a friction of null is one not given, 0.3, and a friction of 0 is 0', () => {
  const given = snapPinModel(SIZES, { E: 2700 });
  assert.equal(snapPinModel(SIZES, { E: 2700, friction: null }).insertion, given.insertion);
  // P (μ + tan 45°) / (1 - μ tan 45°): 1.3 / 0.7 of the force to close the halves at 0.3, that force itself at 0
  relClose(given.insertion / given.force, 1.3 / 0.7, 1e-9);
  assert.equal(pinModel(PIN, { friction: null }).snap.insertion, pinModel(PIN).snap.insertion);
  const slick = snapPinModel(SIZES, { E: 2700, friction: 0 });
  relClose(slick.removal, slick.force, 1e-9);
});

test('a friction past the 0.6 printed plastic reaches on itself is warned of, and one of 0.6 is not', () => {
  const said = (friction) => firstByCode(pinModel(PIN, { friction }).findings, 'pin.friction');
  assert.equal(said(0.6), undefined);
  assert.equal(said(undefined), undefined);
  const found = said(0.9);
  assert.equal(found.level, 'warn');
  assert.deepEqual(found.values, { friction: 0.9, most: 0.6 });
  assert.match(found.text, /past the 0\.6 printed plastic reaches on itself/);
  assert.equal(found.values.most, FRICTION_MOST, "a snap hook's limit is the same");
});

test('no pull passes on a barb that friction alone holds, and the pin is not said to have a square back', () => {
  const strength = (o) => firstByCode(pinModel(PIN, o).findings, 'pin.strength'),
    snap = (o) => firstByCode(pinModel(PIN, o).findings, 'pin.snap');
  // at 0.3 it holds 26.5 N, too little for 100 N; at 1.2 the sum has no answer, and the pull is not judged
  assert.equal(strength({ pull: 100 }).level, 'fail');
  for (const o of [
    { friction: 1.2 },
    { friction: 1 },
    { back: 80 }, // (0.3 × tan 80° is 1.7: locked at the friction taken where none is given)
  ]) {
    for (const pull of [1, 100]) {
      const found = strength({ ...o, pull });
      assert.equal(found.level, 'warn', found.text);
      assert.match(found.text, /not judged/);
    }
    assert.equal(pinModel(PIN, o).pull, null);
    assert.doesNotMatch(snap(o).text, /square back/);
    assert.match(snap(o).text, /friction locks its barb/);
  }
  // a load across that the pin does not take still fails beside it
  assert.equal(strength({ friction: 1.2, pull: 1, load: 1e4 }).level, 'fail');
  // and a barb with a square back holds as it did, up to the pin's own strength
  assert.match(snap({ back: 90 }).text, /it holds for good \(a square back\)/);
  assert.equal(strength({ back: 90, pull: 50 }).level, 'pass');
  assert.ok(pinModel(PIN, { back: 90 }).pull > 100);
  // a lead that friction locks is said too: no push clicks the pin in
  assert.match(snap({ friction: 1.2 }).text, /friction locks its lead/);
  assert.doesNotMatch(snap({ friction: 1.2 }).text, /Infinity/);
});
