// Three models took values that make no sense and answered with numbers (#808, left over from #531). A snap hook or
// a ratchet given a friction above the 0.6 printed plastic reaches on itself said nothing, where the slip clutch
// already warned; a curved leaf could be asked to bow further off its chord than any arc on it does; and a
// constant-force mechanism could be given a crank longer than its leaf. Each gave figures all the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '@rulecad/flexures';
import { firstByCode } from '../../../test/assert.mjs';

const pla = { E: 2680, strainLimit: 0.02 };

// Refused through refuse(): its code and the field it names
function refused(run, code, field) {
  let err = null;
  try {
    run();
  } catch (e) {
    err = e;
  }
  assert.ok(err, 'taken without a word');
  assert.equal(err.code, code, err.message);
  assert.equal(err.field, field, err.message);
  return err;
}

const hook = { length: 15, thickness: 1.26, width: 8, undercut: 1.5 },
  wheel = { teeth: 24, radius: 12, height: 1.2 },
  pawl = { length: 20, thickness: 0.84, width: 8 };

test('a snap hook given a friction of 0.8 warns that printed plastic reaches 0.6', () => {
  const m = f.snapHookModel(hook, { ...pla, friction: 0.8 }),
    w = firstByCode(m, 'flexure.friction');
  assert.equal(w?.level, 'warn', JSON.stringify(m.findings));
  assert.deepEqual(w.values, { friction: 0.8, most: 0.6 });
  assert.match(w.text, /friction μ 0\.8 is past the 0\.6 printed plastic reaches on itself/);
  // (the figures are still given, worked out at the friction asked for)
  assert.ok(m.insertion > m.force, `${m.insertion} N to push in`);
  // at 0.6 or under, and at the default, nothing is said
  for (const mat of [pla, { ...pla, friction: 0.6 }, { ...pla, friction: 0.2 }])
    assert.deepEqual(f.snapHookModel(hook, mat).findings, [], `friction ${mat.friction}`);
});

test('a ratchet given a friction of 0.8 warns the same way', () => {
  const m = f.ratchetModel(wheel, pawl, { ...pla, friction: 0.8 }),
    w = firstByCode(m, 'flexure.friction');
  assert.equal(w?.level, 'warn', JSON.stringify(m.findings));
  assert.deepEqual(w.values, { friction: 0.8, most: 0.6 });
  assert.match(w.text, /friction μ 0\.8 is past the 0\.6 printed plastic reaches on itself/);
  assert.ok(m.click > m.lift * Math.tan(m.ramp), `${m.click} N to click`);
  for (const mat of [pla, { ...pla, friction: 0.6 }])
    assert.deepEqual(f.ratchetModel(wheel, pawl, mat).findings, [], `friction ${mat.friction}`);
});

test("the hook's and the ratchet's warning is the slip clutch's, in the same words", () => {
  const clutch = f.slipClutchModel({ radius: 15, thickness: 1.2, width: 6, depth: 1 }, { ...pla, friction: 0.8 }),
    said = firstByCode(clutch, 'clutch.friction');
  assert.equal(said?.level, 'warn');
  const opening = (text) => text.slice(0, text.indexOf(':')),
    closing = (text) => text.slice(text.indexOf('Measure'));
  for (const m of [
    f.snapHookModel(hook, { ...pla, friction: 0.8 }),
    f.ratchetModel(wheel, pawl, { ...pla, friction: 0.8 }),
  ]) {
    const w = firstByCode(m, 'flexure.friction');
    assert.equal(opening(w.text), opening(said.text));
    assert.equal(closing(w.text), closing(said.text));
  }
});

test('a curved leaf that bows further off its chord than a half circle is refused by name', () => {
  // length is the chord, root to tip: an arc on a 40 mm chord bows 20 mm at most, as a half circle
  const p = { length: 40, thickness: 0.84, width: 8 };
  for (const make of [(q) => f.curvedLeafModel(q, pla), (q) => f.curvedLeaf(q)]) {
    const e = refused(() => make({ ...p, rise: 25 }), 'flexure.geometry', 'rise');
    assert.equal(e.got, 25);
    assert.match(e.message, /at most half the length/);
    refused(() => make({ ...p, rise: 60 }), 'flexure.geometry', 'rise'); // (a rise past the length itself)
    make({ ...p, rise: 20 }); // the half circle is still an arc
    make({ ...p, rise: 6 });
  }
});

test('a constant-force mechanism with a crank longer than its leaf is refused by name', () => {
  const p = { leaf: 40, thickness: 1.26, width: 8 };
  for (const make of [(q) => f.constantForceModel(q, pla), (q) => f.constantForceCrank(q)]) {
    const e = refused(() => make({ ...p, crank: 41 }), 'flexure.geometry', 'crank');
    assert.equal(e.got, 41);
    assert.match(e.message, /at most the leaf's/);
    make({ ...p, crank: 40 }); // as long as the leaf is the most
    make(p); // the default, half the leaf
  }
  assert.ok(f.constantForceModel(p, pla).flat.force > 0);
});
