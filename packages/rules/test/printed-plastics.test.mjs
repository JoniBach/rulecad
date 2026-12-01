// Every printed plastic carries its strength across the layers (strength_z) as well as along them. A part pulled across
// its layers, and a printed bolt standing on its head, break at the weaker figure; a set without it would leave
// `cad analyse` and @rulecad/fixings reading the stronger one (issue #386: PLA did, 39 MPa where its sheet gives 35).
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

test("PLA from its maker's sheet: 39 ± 2 MPa along the layers, 35 ± 3 across them, 1.24 g/cm³", () => {
  const r = sets.find((s) => s.name === 'pla').rules;
  assert.deepEqual([r.strength.low, r.strength.value, r.strength.high, r.strength.kind], [37, 39, 41, 'spec']);
  assert.deepEqual([r.strength_z.low, r.strength_z.value, r.strength_z.high, r.strength_z.kind], [32, 35, 38, 'spec']);
  assert.match(r.strength_z.source, /Bambu Lab PLA Basic technical data sheet V2\.0.*https:\/\//);
  assert.equal(r.density.value, 1.24);
});
