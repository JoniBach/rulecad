// Snap pins are held to a strain limit and heads bear on their real ring (issue #392, review findings fixings-4 and
// fixings-5). A snap pin's halves bend as its barb closes them: past the strain a plastic may take in one brief snap,
// the same limit an annular snap is held to, the pin breaks as it goes in. And a screw's head bears on the flat face
// under it (its bearing diameter, dw), not on its whole outline: a hexagon head's corners and a cap head's rim are
// chamfered or rounded off underneath.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinModel, seating } from '../fixings.mjs';

const near = (got, want, share, label) =>
  assert.ok(Math.abs(got - want) <= Math.abs(want) * share, `${label}: ${got}, where the hand sum is ${want}`);
const ring = (D, d) => (Math.PI / 4) * (D * D - d * d);
// PLA may strain 0.7 of its yield strain in one brief snap, the yield strain taken as strength over modulus
const PLA = (0.7 * 39) / 2680;
const strainOf = (p) => p.findings.find((f) => f.code === 'pin.strain');

test('a snap pin bent past what PLA may take fails, naming the longest barb and the shortest slot that pass', () => {
  // By hand: each half is a cantilever 3 mm long (the slot) and (4 - 1) / 2 = 1.5 mm thick; the 0.8 mm barb bends its
  // root 3 × 1.5 × 0.8 / (2 × 3²) = 20%. PLA may take 0.7 × 39 / 2680 = 1.02%. The longest barb that passes on a 3 mm
  // slot is 2 × 3² × 0.0102 / (3 × 1.5) = 0.04 mm; the shortest slot for a 0.8 mm barb, √(3 × 1.5 × 0.8 / (2 ×
  // 0.0102)) = 13.3 mm.
  const p = pinModel('snap pin 4x6 barb 0.8', { slot: 3 }),
    f = strainOf(p);
  assert.ok(f, 'a pin.strain finding');
  assert.equal(f.level, 'fail');
  near(f.values.strain, 0.2, 0.001, 'the strain');
  near(f.values.permissible, PLA, 0.01, 'the permissible strain');
  const barb = (2 * 9 * PLA) / (3 * 1.5),
    slot = Math.sqrt((3 * 1.5 * 0.8) / (2 * PLA));
  assert.ok(f.values.barb <= barb + 1e-9 && f.values.barb > barb - 0.011, `the longest barb: ${f.values.barb}`);
  assert.ok(f.values.slot >= slot - 1e-9 && f.values.slot < slot + 0.11, `the shortest slot: ${f.values.slot}`);
  assert.match(f.text, /0\.04 mm/, 'names the longest barb');
  assert.match(f.text, /13\.3 mm/, 'names the shortest slot');
  // the second pin the review found: 3x4 barb 1 on a 2 mm slot, 37.5%, failed too, whatever its load passes on
  const q = pinModel('snap pin 3x4 barb 1', { slot: 2, load: 5, pull: 2 });
  assert.equal(strainOf(q).level, 'fail');
  near(strainOf(q).values.strain, 0.375, 0.001, 'the 3x4 strain');
});

test("the kit's default snap pins pass their strain", () => {
  for (const name of ['snap pin 4x6', 'snap pin 3x4', 'snap pin 2.5x4']) {
    const f = strainOf(pinModel(name));
    assert.ok(f, `${name}: a pin.strain finding`);
    assert.equal(f.level, 'pass', `${name}: ${f.text}`);
    assert.ok(f.values.strain < f.values.permissible);
  }
  // 'snap pin 4x6': 3 × 1.5 × 0.4 / (2 × 12²) = 0.63%
  near(strainOf(pinModel('snap pin 4x6')).values.strain, 0.00625, 0.01, 'the default strain');
});

test("a snap pin's strain is held to the pin's own plastic", () => {
  // PETG may strain 0.7 × 34 / 1810 = 1.31%: a 4x6 pin with a 0.4 mm barb on a 9 mm slot bends 3 × 1.5 × 0.4 / (2 ×
  // 81) = 1.11%, over PLA's 1.02% and within PETG's
  assert.equal(strainOf(pinModel('snap pin 4x6', { slot: 9 })).level, 'fail');
  assert.equal(strainOf(pinModel('snap pin 4x6', { slot: 9, pinMaterial: 'petg' })).level, 'pass');
});

test('an M3 hexagon head at 500 N on PLA bears on its 4.57 mm face and fails, by a hand sum', () => {
  // ISO 4017's dw, min, 4.57 mm, round the 3.4 mm clearance hole drawn 3.5 mm: A = π/4 (4.57² - 3.5²) = 6.78 mm²,
  // so 500 N is 73.7 MPa where PLA bears 39. Read across its 5.5 mm flats it was 14.14 mm² and 35.4 MPa: a pass.
  const s = seating('M3', { head: 'hex', material: 'pla', force: 500 });
  near(s.area, ring(4.57, 3.5), 0.005, 'the hexagon seat');
  assert.equal(s.area, 6.78);
  assert.equal(s.pressure, 73.7);
  assert.equal(s.within, false);
  assert.equal(s.bearing, 4.57);
  assert.notEqual(s.findings[0].level, 'pass');
  assert.ok(
    s.rests.some((r) => r.name === 'm3.hex_head_face' && r.value === 4.57),
    'cites the face',
  );
});

test("an M3 cap head bears on ISO 4762's dw, 5.07 mm, not its 5.5 mm rim", () => {
  const s = seating('M3', { head: 'cap', material: 'pla', force: 300 });
  near(s.area, ring(5.07, 3.5), 0.005, 'the cap seat');
  assert.equal(s.bearing, 5.07);
  near(seating('M3', { head: 'button', material: 'pla', force: 300 }).area, ring(5, 3.5), 0.005, 'the button seat');
});

test('a head whose rule set has no bearing face keeps its outline, with a warning naming the missing figure', () => {
  // The inch sets give no dw: a 1/4-20 hexagon head is read across its 7/16 in flats, and the finding says so
  const s = seating('1/4-20 UNC', { head: 'hex', material: 'pla', force: 100 });
  near(s.bearing, 11.1125, 0.001, 'the flats');
  const w = s.findings.find((f) => f.code === 'seating.face');
  assert.ok(w, 'a seating.face finding');
  assert.equal(w.level, 'warn');
  assert.match(w.text, /hex_head_face/);
});

test('a countersunk head stays on its cone, and says the bearing face does not apply to it', () => {
  const s = seating('M3', { head: 'countersunk', material: 'pla', force: 300 });
  near(s.area, ring(6.72, 3.5), 0.005, 'the cone, seen from above');
  assert.equal(
    s.findings.find((f) => f.code === 'seating.face'),
    undefined,
  );
  assert.match(s.findings[0].text, /cone/);
});
