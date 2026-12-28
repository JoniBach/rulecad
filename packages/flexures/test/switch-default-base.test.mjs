// The buckled switch built with its defaults, as the README shows it, warned that its frame gives way (#863): the
// default bar under the strip was 10 mm, which gave 0.120 mm of the 0.4 mm squeeze, over the quarter the check allows,
// though the documentation called it stiff enough. A newcomer's first switch warned. The default is now 12 mm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import * as f from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };
import { byCode, absClose } from '../../../test/assert.mjs';

// the kit's PLA, as the README builds it
const pla = f.flexureMaterial({
  modulus: plaRules.rules.modulus.value,
  strength: plaRules.rules.strength.value,
  density: plaRules.rules.density.value,
  name: 'PLA',
});
// the README's switch: no base given
const p = { length: 50, thickness: 0.84, width: 6, squeeze: 0.4 };
const deep = (shape) => {
  const [lo, hi] = jscad.measurements.measureBoundingBox(shape);
  return hi[1] - lo[1];
};

test('the buckled switch with its defaults gives no switch.frame warning', () => {
  const s = f.buckledSwitchModel(p, pla);
  assert.deepEqual(byCode(s, 'switch.frame'), [], 'the frame holds the strip');
  assert.ok(s.give > 0 && s.give <= 0.25 * p.squeeze, `the frame gives ${s.give} mm of the ${p.squeeze} mm squeeze`);
  assert.ok(s.bistable, 'and it still switches');
});

test('the default is a 12 mm bar: the same switch as one given base 12, in its sums and as drawn', () => {
  const s = f.buckledSwitchModel(p, pla),
    twelve = f.buckledSwitchModel({ ...p, base: 12 }, pla);
  assert.equal(s.give, twelve.give);
  assert.equal(s.snap.force, twelve.snap.force);
  const frame = (q) => f.buckledSwitch(q, { part: 'frame' });
  absClose(deep(frame(p)), deep(frame({ ...p, base: 12 })), 1e-9, "the frame's depth");
  absClose(deep(frame(p)) - deep(frame({ ...p, base: 10 })), 2, 1e-3, 'two more than a 10 mm bar');
});

test('a 10 mm bar under that strip still warns: the check is as it was', () => {
  const s = f.buckledSwitchModel({ ...p, base: 10 }, pla),
    [w] = byCode(s, 'switch.frame');
  assert.equal(w?.level, 'warn');
  assert.ok(w.values.give > 0.25 * p.squeeze, `${w.values.give} mm`);
});

test('the balanced strip cell, drawn on the same frame, takes the same default', () => {
  const petg = f.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }),
    cell = { length: 90, thickness: 0.84, width: 6, squeeze: 0.28 };
  const frame = (q) => f.balancedStrip(q, petg, { part: 'frame' });
  absClose(deep(frame(cell)), deep(frame({ ...cell, base: 12 })), 1e-9, "the cell's frame");
});
