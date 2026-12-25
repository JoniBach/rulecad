// Two ways round what #808 put right, found in review. A snap hook or a ratchet given a friction that is no friction at
// all (not a number, below 0, a number in quotes) gave NaN or too small a force without a word, as NaN is not above
// 0.6 and so never warned. And constantForce, the coupler's shape, took a crank longer than its leaf, which the model
// and the crank's own shape refuse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '@rulecad/flexures';

const hook = { length: 15, thickness: 1.26, width: 8, undercut: 1.5 },
  wheel = { teeth: 24, radius: 12, height: 1.2 },
  pawl = { length: 20, thickness: 0.84, width: 8 };
const models = {
  snapHookModel: (mat) => f.snapHookModel(hook, mat),
  ratchetModel: (mat) => f.ratchetModel(wheel, pawl, mat),
};

for (const [name, model] of Object.entries(models))
  test(`${name} refuses a friction that is not a number of 0 or more, by name`, () => {
    for (const friction of [NaN, Infinity, -0.3, '0.3'])
      assert.throws(
        () => model({ E: 2680, friction }),
        (e) => e.code === 'flexure.material' && e.field === 'material.friction' && Object.is(e.got, friction),
        `friction ${friction}`,
      );
    // none at all is a friction, and one left out (or null, as the slip clutch reads it) is the default 0.3
    assert.deepEqual(model({ E: 2680, friction: 0 }).findings, []);
    const { insertion, click } = model({ E: 2680 }),
      asNull = model({ E: 2680, friction: null });
    assert.deepEqual([asNull.insertion, asNull.click], [insertion, click]);
  });

test("the constant-force coupler's shape refuses a crank longer than its leaf, as its model does", () => {
  const p = { leaf: 40, thickness: 1.26, width: 8 };
  assert.throws(
    () => f.constantForce({ ...p, crank: 41 }),
    (e) => e.code === 'flexure.geometry' && e.field === 'crank' && e.got === 41,
  );
  f.constantForce({ ...p, crank: 40 });
  f.constantForce(p);
});
