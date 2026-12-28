// A snap pin is checked on the arm it really has (issue #709). Its two halves bend as springy arms from where they are
// joined, the end of the slot, to the barb's widest point, where the hole's edge pushes them in. The default pin used
// to be checked on an arm as long as its slot, three times its diameter, while the drawn slot ran right through the
// foot, so that the halves were joined only by the foot's rim and the arm the check used was longer than the pin.
// Now the slot ends a millimetre above the foot, as the kit's printed pins have it, the arm is taken from there to the
// barb, and a split pin is held to the strain the kit's printed pins have been seen to take.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { pinModel, snapPin, snapPinModel } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
import { relClose } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const { cuboid } = jscad.primitives;
const { intersect } = jscad.booleans;
const { measureVolume } = jscad.measurements;
const strainOf = (p) => p.findings.find((f) => f.code === 'pin.strain');

// Whether the drawn pin has plastic on its axis at height z: a speck 0.1 mm across there, kept where it meets the pin
const solidAt = (pin, z) => measureVolume(intersect(pin, cuboid({ center: [0, 0, z], size: [0.1, 0.1, 0.1] }))) > 1e-4;
// Where the drawn slot ends: the highest point on the axis, in steps of a twentieth of a millimetre, below which the
// pin is solid all the way down to the bed (null where the axis is cut through at the bed)
const rootOf = (pin) => {
  let z = 0.05;
  if (!solidAt(pin, z)) return null;
  while (solidAt(pin, z + 0.05)) z += 0.05;
  return z;
};

test("the default snap pin's halves are joined by a solid root above its foot, not by the foot's rim alone", () => {
  // 'snap pin 4x6': foot 0 to 2 mm, shaft to the barb at 8 mm, tip at 10.8 mm
  const p = snapPin({ diameter: 4, length: 6 });
  assert.ok(solidAt(p, 1), 'the foot is solid across, on the axis');
  const root = rootOf(p);
  assert.ok(root != null && root >= 2, `the slot ends above the foot (the axis is solid up to ${root} mm)`);
  relClose(root, 3, 0.03, 'a millimetre above the foot');
});

test('the arm a snap pin is checked on is no longer than the part of its halves that bends in the drawn pin', () => {
  // The model's arm, read back from the strain it gives (3 t y / 2 L², so L = √(3 t y / 2 e)), against the drawn
  // pin's halves from the end of the slot to the barb's widest point (2 + length + the barb's back, for a 45° back)
  for (const [name, d, L, lip] of [
    ['snap pin 4x6', 4, 6, 0.4],
    ['snap pin 3x5 barb 0.3', 3, 5, 0.3],
    ['snap pin 4x12', 4, 12, 0.4],
  ]) {
    const m = pinModel(name),
      t = (d - 1) / 2,
      arm = Math.sqrt((3 * t * lip) / (2 * m.snap.strain)),
      drawn = 2 + L + lip - rootOf(snapPin({ diameter: d, length: L, lip }));
    assert.ok(arm <= drawn + 0.06, `${name}: checked on ${arm.toFixed(2)} mm, its halves bend over ${drawn} mm`);
    relClose(m.snap.arm, drawn, 0.02, `${name}: the arm it reports`);
  }
});

test("the default snap pin's strain by hand, and the pin the holds coupon prints is the same pin", () => {
  // 'snap pin 4x6': the slot ends 1 mm above the 2 mm foot, at 3 mm; the barb's widest point is at 2 + 6 + 0.4 =
  // 8.4 mm, so each half bends over 5.4 mm. 3 × 1.5 × 0.4 / (2 × 5.4²) = 3.09%
  const m = pinModel('snap pin 4x6');
  relClose(m.snap.arm, 5.4, 1e-6, 'the arm');
  relClose(m.snap.strain, 0.0309, 0.005, 'the strain');
  assert.equal(strainOf(m).level, 'pass', strainOf(m).text);
  assert.match(
    strainOf(m).text,
    /an arm 5\.4 mm from where the halves are joined, 1 mm above the foot, to the barb's widest point/,
  );
  // the holds coupon's middle 4 mm pin: shaft 6, barb 0.4, its slot ending 1 mm above the foot (MEASURE.md row 40)
  const coupon = 6 - 1 + 0.4 + (2 + 0.4); // shaft - 1 + lip + rise, as holds-coupon.js draws it
  relClose(snapPinModel({ diameter: 4, slot: coupon }, { E: 2680 }).arm, m.snap.arm, 1e-9, 'the coupon pin');
});

test("a split pin is held to the strain the kit's printed pins took, and the fit test's pins pass on it", () => {
  // The launcher's fit test plate (examples/bench/projects/launcher/objects/fittest): 4 mm pins, shaft 7.2 mm, slot
  // 9.2 mm from the tip, printed in PLA and clicked through their sockets. Pin A: 0.4 mm barb, 45° back; pin B:
  // 0.6 mm, 45°; pin C: 0.6 mm, 75° back.
  const fit = (barb, back) => pinModel(`snap pin 4x7.2 barb ${barb}`, { slot: 9.2, back });
  const [a, b, c] = [fit(0.4, 45), fit(0.6, 45), fit(0.6, 75)];
  // each arm is the slot less the barb's lead (2 + barb at 45°): 9.2 - 2.4 = 6.8 mm for A, 9.2 - 2.6 = 6.6 mm for B
  // and C; 3 × 1.5 × 0.4 / (2 × 6.8²) = 1.95%, 3 × 1.5 × 0.6 / (2 × 6.6²) = 3.10%
  relClose(a.snap.arm, 6.8, 1e-6, 'pin A arm');
  relClose(c.snap.arm, 6.6, 1e-6, 'pin C arm');
  relClose(a.snap.strain, 0.0195, 0.01, 'pin A');
  relClose(b.snap.strain, 0.031, 0.01, 'pin B');
  relClose(c.snap.strain, 0.031, 0.01, 'pin C');
  for (const [p, name] of [
    [a, 'A'],
    [b, 'B'],
    [c, 'C'],
  ])
    assert.equal(strainOf(p).level, 'pass', `pin ${name}: ${strainOf(p).text}`);
  // PLA's split pin limit: 2.2 × 39 / 2680 = 3.2%, past the 1.02% an annular snap may take
  relClose(strainOf(a).values.permissible, (2.2 * 39) / 2680, 0.005, 'the limit');
  assert.match(strainOf(a).text, /fixings\.snap_pin_brief/);
  // and a pin bent past it fails: the holds coupon's 0.5 mm barb on the default pin, 3 × 1.5 × 0.5 / (2 × 5.5²) = 3.72%
  assert.equal(strainOf(pinModel('snap pin 4x6 barb 0.5')).level, 'fail');
});

test('a slot that runs into the foot is refused by name: the halves would be joined only by its rim', () => {
  // 'snap pin 4x6' is 10.8 mm tall over a 2 mm foot: a 12 mm slot (the old default, 3 × 4) runs 1.2 mm under the bed
  assert.throws(
    () => snapPin({ diameter: 4, length: 6, slot: 12 }),
    /snapPin: the slot is 12 mm long, and the pin is 10\.8 mm tall with a 2 mm foot: it runs into the foot/,
  );
  assert.throws(() => pinModel('snap pin 4x6', { slot: 12 }), /pinModel: the slot is 12 mm long/);
  assert.throws(
    () => snapPinModel({ diameter: 4, length: 6, slot: 12 }, { E: 2680 }),
    /snapPinModel: the slot is 12 mm long/,
  );
  // a slot that ends at the foot's top is joined by the whole foot: drawn, its halves bend over the whole shaft
  const flush = snapPinModel({ diameter: 4, length: 6, slot: 8.8 }, { E: 2680 });
  relClose(flush.arm, 6.4, 1e-6, 'the arm on a slot down to the foot');
  // and one that stops in the barb leaves nothing to bend
  assert.throws(() => snapPinModel({ diameter: 4, slot: 2 }, { E: 2680 }), /snapPinModel: the slot is 2 mm long/);
  // snapPinModel needs the shaft's length to place the default slot
  assert.throws(() => snapPinModel({ diameter: 4 }, { E: 2680 }), /snapPinModel: give the shaft's length/);
});

test("a pin whose given slot ends at the foot's top is checked, not refused, whether it passes or fails", () => {
  // 'snap pin 4x6 barb 0.6' is 11.2 mm tall: a 9.2 mm slot ends at the foot's top, and the halves bend over 6.6 mm,
  // 3 × 1.5 × 0.6 / (2 × 6.6²) = 3.10%, within PLA's 3.2%
  const flush = pinModel('snap pin 4x6 barb 0.6', { slot: 9.2 });
  assert.equal(strainOf(flush).level, 'pass', strainOf(flush).text);
  assert.match(strainOf(flush).text, /at the foot's top/);
  // 'snap pin 4x6 barb 0.8' on a 9.6 mm slot, also down to the foot's top: 6.8 mm arms bend 3.89% and fail. A smaller
  // barb makes a shorter pin, which the same slot would run into the foot of, so the barb it names comes with the slot
  // that then reaches the foot's top: barb 0.62 on 9.24 mm, 3 × 1.5 × 0.62 / (2 × 6.62²) = 3.18%
  const over = strainOf(pinModel('snap pin 4x6 barb 0.8', { slot: 9.6 }));
  assert.equal(over.level, 'fail', over.text);
  assert.equal(over.values.barb, 0.62);
  assert.match(over.text, /'snap pin 4x6 barb 0\.62', with the slot down to the foot's top, slot: 9\.24/);
  const named = strainOf(pinModel('snap pin 4x6 barb 0.62', { slot: 9.24 }));
  assert.equal(named.level, 'pass', named.text);
});

test("a snap pin's push and pull rest on the pin's own plastic, not the part's (issue #995)", () => {
  const forces = (o) => {
      const { insertion, removal } = pinModel('snap pin 4x6 barb 0.5', o).snap;
      return [insertion, removal];
    },
    [push, pull] = forces({ material: 'PETG', pinMaterial: 'PLA' });
  assert.deepEqual([push, pull], forces({ material: 'PLA' }), 'a PLA pin is as stiff in a PETG part as in a PLA one');
  relClose(push / forces({ material: 'PETG' })[0], 2680 / 1810, 0.005, 'and stiffer than a PETG pin, as PLA is');
});
