// GPa, kPa and Pa are stresses of other sizes than MPa (issue #861). The unit check knew MPa only, and a unit it does
// not know matches anything, so a stiffness of 2.1 GPa in a rule set could be used where MPa was meant, a thousand
// times off. Each is now a unit of its own: mixing it with MPa is refused by name, and never scaled without a word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unitsOf, resolve } from '@rulecad/variables';

const UNITS = { s: 'MPa', g: 'GPa', k: 'kPa', p: 'Pa', f: 'N', a: 'mm²', am: 'm²', g2: 'GPa', ps: 'psi', ks: 'ksi' };
const of = (n) => UNITS[n];

test('a sum of MPa with GPa, kPa or Pa is refused, naming both units', () => {
  assert.deepEqual(unitsOf('s + g', of).problems, ['adds GPa to MPa']);
  assert.deepEqual(unitsOf('g - s', of).problems, ['takes MPa from GPa']);
  assert.deepEqual(unitsOf('s + k', of).problems, ['adds kPa to MPa']);
  assert.deepEqual(unitsOf('s + p', of).problems, ['adds Pa to MPa']);
  assert.deepEqual(unitsOf('g + k', of).problems, ['adds kPa to GPa']);
  assert.deepEqual(unitsOf('s + ps', of).problems, ['adds psi to MPa'], "an American sheet's psi");
  assert.deepEqual(unitsOf('s + ks', of).problems, ['adds ksi to MPa']);
  assert.deepEqual(unitsOf('max(s, g)', of).problems, ['adds GPa to MPa']);
  // a number in the sum doesn't make one the other: no silent scaling
  assert.deepEqual(unitsOf('g * 1000 + s', of).problems, ['adds MPa to GPa']);
  assert.deepEqual(unitsOf('s + f / a', of).problems, [], 'MPa is still a newton per square millimetre');
});

test('each is still a stress with itself: like with like, a ratio, and Pa a newton per square metre', () => {
  assert.deepEqual(unitsOf('g + g2', of).problems, []);
  assert.equal(unitsOf('g + g2', of).unit, 'GPa');
  assert.equal(unitsOf('g / g2', of).unit, 'a plain number', 'a ratio of two moduli has no unit');
  assert.deepEqual(unitsOf('p + f / am', of).problems, [], 'a pascal is a newton per square metre');
  assert.equal(unitsOf('f / am', of).unit, 'Pa');
  assert.deepEqual(unitsOf('s + f / am', of).problems, ['adds Pa to MPa']);
});

test('a rule in GPa used where a design says MPa is refused, naming both units', () => {
  const sets = {
    steel: {
      name: 'steel',
      rules: { modulus: { value: 2.1, unit: 'GPa' }, strength: { value: 250, unit: 'MPa' } },
    },
  };
  const { units } = resolve(
    {
      uses: ['steel'],
      variables: {
        E: { value: 'steel.modulus', unit: 'MPa' },
        margin: { value: 'steel.modulus - steel.strength', unit: 'MPa' },
      },
    },
    { sets },
  );
  const said = units.map((u) => `${u.name}: ${u.message}`);
  assert.ok(
    said.some((m) => /^E: .*comes to GPa, but its unit says MPa/.test(m)),
    said.join('\n'),
  );
  assert.ok(
    said.some((m) => /^margin: .*takes MPa from GPa/.test(m)),
    said.join('\n'),
  );
  // in MPa, as the kit's sets write a modulus, nothing is said
  sets.steel.rules.modulus = { value: 210000, unit: 'MPa' };
  const again = resolve({ uses: ['steel'], variables: { E: { value: 'steel.modulus', unit: 'MPa' } } }, { sets });
  assert.deepEqual(again.units, []);
});
