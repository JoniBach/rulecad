// Every printed plastic carries its strength across the layers (strength_z) as well as along them. A part pulled across
// its layers, and a printed bolt standing on its head, break at the weaker figure; a set without it would leave
// `cad analyse` and @rulecad/fixings reading the stronger one (issue #386: PLA did, 39 MPa where its sheet then gave 35).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));
const sets = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json', 'packs.json'].includes(f))
  .map((f) => JSON.parse(fs.readFileSync(dir + f, 'utf8')));

// A printed plastic: a material with a strength that is printed in layers, which its stiffness across them
// (modulus_z) or its description ("printed, for analysis") says
const printed = sets.filter(
  (s) => s.rules?.strength && (s.rules.modulus_z || /\bprinted, for analysis\b/.test(s._doc ?? '')),
);

test('the printed plastics are all found, the default plastic among them', () => {
  const names = printed.map((s) => s.name).sort();
  for (const name of ['abs', 'asa', 'asa-polylite', 'pa_cf', 'petg', 'petg-polylite', 'pla', 'pla-prusament', 'tpu'])
    assert.ok(names.includes(name), `${name} is a printed plastic`);
});

test('every printed plastic gives its strength across the layers, with a range, weaker than along them', () => {
  for (const { name, rules: r } of printed) {
    assert.ok(r.strength_z, `${name} has strength_z, its strength across the layers`);
    assert.equal(r.strength_z.unit, 'MPa', `${name}.strength_z is in MPa`);
    assert.ok(
      r.strength_z.low < r.strength_z.value && r.strength_z.high > r.strength_z.value,
      `${name}.strength_z has a range round its value`,
    );
    assert.ok(r.strength_z.value < r.strength.value, `${name} is weaker across its layers than along them`);
  }
});

test("PLA from its maker's sheet, one edition: 35 ± 4 MPa along the layers, 31 ± 3 across them, 2580 and 2060 MPa stiff", () => {
  const { _doc, rules: r } = sets.find((s) => s.name === 'pla');
  const range = (k) => [r[k].low, r[k].value, r[k].high];
  // edition V3.0, page 2, read 2026-12-28: tensile strength 35 ± 4 (X-Y) and 31 ± 3 MPa (Z), Young's modulus
  // 2580 ± 220 and 2060 ± 170 MPa, density 1.24 g/cm³, heat deflection 57 °C at 0.45 MPa
  assert.deepEqual(range('strength'), [35 - 4, 35, 35 + 4]);
  assert.deepEqual(range('strength_z'), [31 - 3, 31, 31 + 3]);
  assert.deepEqual(range('modulus'), [2580 - 220, 2580, 2580 + 220]);
  assert.deepEqual(range('modulus_z'), [2060 - 170, 2060, 2060 + 170]);
  assert.deepEqual([r.density.value, r.softening.value], [1.24, 57]);
  // every figure the sheet gives names the same edition, page and address: two editions' ranges are never pooled
  const cited = (k) => r[k].source.replace(/ \([^)]*\)/, '');
  for (const k of ['strength', 'strength_z', 'modulus', 'modulus_z', 'density', 'softening']) {
    assert.equal(r[k].kind, 'spec', k);
    assert.match(
      cited(k),
      /^Bambu Lab PLA Basic technical data sheet V3\.0, page 2, https:\/\/store\.bblcdn\.com\//,
      k,
    );
    assert.equal(cited(k), cited('strength'), `${k} is from the same sheet as the strength`);
  }
  // the filament's own diameter, which a pin cut from it has, is on page 1 of the same edition
  const { filament_diameter } = sets.find((s) => s.name === 'pins').rules;
  assert.equal(filament_diameter.value, 1.75);
  assert.equal(filament_diameter.source.replace(/ \([^)]*\)/, ''), cited('strength').replace('page 2', 'page 1'));
  // and the set says what the sheet's specimens were, since a part straight off the printer is not
  assert.match(_doc, /annealed and dried at 55 °C for 8 hours before testing/);
});
