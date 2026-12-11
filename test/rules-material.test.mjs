// A material from @rulecad/rules goes straight into flexures' leafModel and gears' toothStress (issue #493). The rule
// sets spell Young's modulus and Poisson's ratio modulus and poisson; the models read E and nu, and refused a rules
// material ("leafModel: the material needs a modulus E above 0 MPa (got undefined)"). Each now reads it through
// @rulecad/fea's material(), as given: the rule set's values, or the rule set itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leafModel, flexureMaterial } from '@rulecad/flexures';
import { toothStress } from '@rulecad/gears';
import plaSet from '@rulecad/rules/pla.json' with { type: 'json' };

const values = Object.fromEntries(
  Object.entries(plaSet.rules)
    .filter(([, v]) => typeof v.value === 'number')
    .map(([k, v]) => [k, v.value]),
);

test('a rules material passes straight into leafModel, as its values or as the rule set', () => {
  const spring = { length: 40, thickness: 1.26, width: 8 },
    byE = leafModel(spring, { E: 2680 });
  for (const m of [values, plaSet, { modulus: 2680 }]) {
    const r = leafModel(spring, m);
    assert.equal(r.stiffness, byE.stiffness);
    assert.equal(r.stress(5), byE.stress(5));
  }
  // (E w t³ / 4L³ = 2680 × 8 × 1.26³ / (4 × 40³) = 0.1675 N/mm, as the README says)
  assert.ok(Math.abs(byE.stiffness - 0.1675) < 1e-3, `${byE.stiffness}`);
  // flexureMaterial takes the rule set itself too, and a model that judges strain then has its limit
  assert.deepEqual(flexureMaterial(plaSet), flexureMaterial({ ...values, name: 'pla' }), 'the set brings its name');
  // a material that gives the modulus twice, and differently, is refused by name
  assert.throws(
    () => leafModel(spring, { E: 2680, modulus: 2.68 }),
    (e) => e.code === 'flexure.material' && /E and modulus are the same figure/.test(e.message),
  );
});

test('a rules material passes straight into toothStress, as its values or as the rule set', () => {
  const p = { module: 1, teeth: 18 },
    o = { width: 6, torque: 400, cells: 16 },
    byE = toothStress(p, { ...o, material: { E: 2680, nu: 0.36, strength: 39, name: 'pla' } });
  for (const material of [values, plaSet]) {
    const r = toothStress(p, { ...o, material });
    assert.equal(r.peak, byE.peak);
    assert.equal(r.findings[0].level, byE.findings[0].level, 'judged against its own strength, 39 MPa');
  }
});
