// Snap pins are held to a strain limit and heads bear on their real ring (issue #392, review findings fixings-4 and
// fixings-5). A snap pin's halves bend as its barb closes them: past the strain the kit's printed pins have taken
// (fixings.snap_pin_brief, issue #709), the pin breaks as it goes in. And a screw's head bears on the flat face
// under it (its bearing diameter, dw), not on its whole outline: a hexagon head's corners and a cap head's rim are
// chamfered or rounded off underneath.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pinModel, seating } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
import { relClose } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const ring = (D, d) => (Math.PI / 4) * (D * D - d * d);
// A split pin in PLA may strain 3.2% in one brief snap (fixings.snap_pin_pla, set from the launcher's fit test pins)
const PLA = 0.032;
const PLA_SET = JSON.parse(fs.readFileSync(new URL('../../rules/pla.json', import.meta.url), 'utf8'));
const strainOf = (p) => p.findings.find((f) => f.code === 'pin.strain');

test('a snap pin bent past what PLA may take fails, naming the longest barb and the shortest slot that pass', () => {
  // By hand: 'snap pin 4x10 barb 0.8' on a 5.8 mm slot. The barb's lead rises 2 + 0.8 = 2.8 mm (45°), so each half is
  // an arm 5.8 - 2.8 = 3 mm long from the slot's end to the barb's widest point, and (4 - 1) / 2 = 1.5 mm thick; the
  // 0.8 mm barb bends its root 3 × 1.5 × 0.8 / (2 × 3²) = 20%. PLA may take 3.2%. The shortest slot
  // for a 0.8 mm barb: an arm of √(3 × 1.5 × 0.8 / (2 × 0.032)) = 7.5 mm, plus the 2.8 mm lead, 10.3 mm. A smaller
  // barb shortens the arm too (the slot is given, so its end rises with the tip): y on an arm of 3.8 - y passes up to
  // 0.18 mm, 3 × 1.5 × 0.18 / (2 × 3.62²) = 3.09%.
  const p = pinModel('snap pin 4x10 barb 0.8', { slot: 5.8 }),
    f = strainOf(p);
  assert.ok(f, 'a pin.strain finding');
  assert.equal(f.level, 'fail');
  relClose(f.values.arm, 3, 1e-6, 'the arm');
  relClose(f.values.strain, 0.2, 0.001, 'the strain');
  relClose(f.values.permissible, PLA, 0.005, 'the permissible strain');
  const slot = Math.sqrt((3 * 1.5 * 0.8) / (2 * PLA)) + 2.8;
  assert.equal(f.values.barb, 0.18, 'the longest barb');
  assert.ok((3 * 1.5 * 0.18) / (2 * 3.62 ** 2) <= PLA && (3 * 1.5 * 0.19) / (2 * 3.61 ** 2) > PLA, 'by hand');
  assert.ok(f.values.slot >= slot - 1e-9 && f.values.slot < slot + 0.11, `the shortest slot: ${f.values.slot}`);
  assert.match(f.text, /'snap pin 4x10 barb 0\.18'/, 'names the longest barb');
  assert.match(f.text, /slot: 10\.3\b/, 'names the shortest slot');
  // where no slot is long enough on the shaft, it says so: 'snap pin 4x6 barb 0.8' bends 5.35% even on its longest
  // arm, down to the foot's top
  const short = strainOf(pinModel('snap pin 4x6 barb 0.8'));
  assert.equal(short.level, 'fail');
  assert.equal(short.values.slot, null);
  assert.match(short.text, /No slot keeps the 0\.8 mm barb on this shaft: one down to the foot's top \(slot: 9\.6\)/);
  // the second pin the review found: 3x4 barb 1, on a slot whose halves are 1 mm long, fails too, whatever its load
  // passes on
  const q = pinModel('snap pin 3x4 barb 1', { slot: 3.5, load: 5, pull: 2 });
  assert.equal(strainOf(q).level, 'fail');
  relClose(strainOf(q).values.strain, 1.5, 0.001, 'the 3x4 strain');
});

test("the kit's snap pins pass their strain, and the short pins with the default barb do not", () => {
  for (const name of ['snap pin 4x6', 'snap pin 4x12', 'snap pin 3x6', 'snap pin 2.5x4 barb 0.3']) {
    const f = strainOf(pinModel(name));
    assert.ok(f, `${name}: a pin.strain finding`);
    assert.equal(f.level, 'pass', `${name}: ${f.text}`);
    assert.ok(f.values.strain < f.values.permissible);
  }
  // 'snap pin 4x6': each half from 1 mm above the 2 mm foot to the barb's widest point, 2 + 6 + 0.4 = 8.4 mm, is
  // 5.4 mm: 3 × 1.5 × 0.4 / (2 × 5.4²) = 3.09%
  relClose(strainOf(pinModel('snap pin 4x6')).values.strain, 0.0309, 0.01, 'the default strain');
  // 'snap pin 3x4': an arm of 4 + 0.4 - 1 = 3.4 mm, 3 × 1 × 0.4 / (2 × 3.4²) = 5.19%: a 0.22 mm barb passes
  const f = strainOf(pinModel('snap pin 3x4'));
  assert.equal(f.level, 'fail');
  relClose(f.values.strain, 0.0519, 0.01, 'the 3x4 strain');
  assert.match(f.text, /'snap pin 3x4 barb 0\.22'/);
});

test("a snap pin's strain is held to the pin's own plastic", () => {
  // PETG may strain 2.2 × 34 / 1810 = 4.13%: a 4x6 pin with a 0.4 mm barb on a 7.4 mm slot, an arm of 7.4 - 2.4 =
  // 5 mm, bends 3 × 1.5 × 0.4 / (2 × 5²) = 3.6%, over PLA's 3.2% and within PETG's
  assert.equal(strainOf(pinModel('snap pin 4x6', { slot: 7.4 })).level, 'fail');
  const petg = strainOf(pinModel('snap pin 4x6', { slot: 7.4, pinMaterial: 'petg' }));
  assert.equal(petg.level, 'pass');
  relClose(petg.values.permissible, (2.2 * 34) / 1810, 0.005, "PETG's limit");
  assert.match(petg.text, /fixings\.snap_pin_brief, 2\.2 times its yield strain/);
});

test("what a PLA snap pin may strain is what was tried, whatever edition of PLA's sheet the set was read from", () => {
  // (a workspace keeps its own copy of the set: the old edition's 39 MPa over 2680 and the new one's 35 over 2580)
  const pla = (strength, modulus) => ({
    name: 'pla',
    rules: { ...PLA_SET.rules, strength: { value: strength }, modulus: { value: modulus } },
  });
  for (const [s, e] of [
    [39, 2680],
    [35, 2580],
    [50, 2000],
  ]) {
    // prettier-ignore
    const f = strainOf(pinModel('snap pin 4x6', { pinMaterial: pla(s, e) }));
    assert.equal(f.values.permissible, 0.032, `${s} over ${e}`);
    assert.match(f.text, /fixings\.snap_pin_pla/);
  }
});

test('a PLA measured to be weaker than the pins that were tried is held to its own strain, and a stronger one gains nothing', () => {
  const pla = (strength, kind) => ({
    name: 'pla',
    rules: { ...PLA_SET.rules, strength: { value: strength, kind }, modulus: { value: 2580 } },
  });
  const f = (strength, kind) => strainOf(pinModel('snap pin 4x6', { pinMaterial: pla(strength, kind) }));
  // 25 MPa over 2580: 2.2 × 25 / 2580 = 2.13%, under the 3.09% the default pin bends
  const weak = f(25, 'measured');
  relClose(weak.values.permissible, (2.2 * 25) / 2580, 0.005, 'a weak print');
  assert.equal(weak.level, 'fail');
  assert.match(weak.text, /fixings\.snap_pin_brief, 2\.2 times its yield strain/);
  // 45 MPa would give 3.84%: no pin was tried past 3.1%, so the limit stays
  assert.equal(f(45, 'measured').values.permissible, 0.032);
  // and a figure off a sheet, or a guess, moves nothing
  for (const kind of ['spec', 'estimate']) assert.equal(f(25, kind).values.permissible, 0.032, kind);
});

test('an M3 hexagon head at 500 N on PLA bears on its 4.57 mm face and fails, by a hand sum', () => {
  // ISO 4017's dw, min, 4.57 mm, round the 3.4 mm clearance hole drawn 3.5 mm: A = π/4 (4.57² - 3.5²) = 6.78 mm²,
  // so 500 N is 73.7 MPa where PLA bears 31. Read across its 5.5 mm flats it was 14.14 mm² and 35.4 MPa, which
  // passed when PLA was read at 39.
  const s = seating('M3', { head: 'hex', material: 'pla', force: 500 });
  relClose(s.area, ring(4.57, 3.5), 0.005, 'the hexagon seat');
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
  relClose(s.area, ring(5.07, 3.5), 0.005, 'the cap seat');
  assert.equal(s.bearing, 5.07);
  relClose(seating('M3', { head: 'button', material: 'pla', force: 300 }).area, ring(5, 3.5), 0.005, 'the button seat');
});

test('a head whose rule set has no bearing face keeps its outline, with a warning naming the missing figure', () => {
  // The inch sets give no dw: a 1/4-20 hexagon head is read across its 7/16 in flats, and the finding says so
  const s = seating('1/4-20 UNC', { head: 'hex', material: 'pla', force: 100 });
  relClose(s.bearing, 11.1125, 0.001, 'the flats');
  const w = s.findings.find((f) => f.code === 'seating.face');
  assert.ok(w, 'a seating.face finding');
  assert.equal(w.level, 'warn');
  assert.match(w.text, /hex_head_face/);
});

test('a countersunk head stays on its cone, and says the bearing face does not apply to it', () => {
  const s = seating('M3', { head: 'countersunk', material: 'pla', force: 300 });
  relClose(s.area, ring(6.72, 3.5), 0.005, 'the cone, seen from above');
  assert.equal(
    s.findings.find((f) => f.code === 'seating.face'),
    undefined,
  );
  assert.match(s.findings[0].text, /cone/);
});
