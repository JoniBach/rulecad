// The small helpers fixings, frames and motors share (issue #478): how a number and a value are said in a message, a
// finding and a rule in the kit's one shape, a step rounded up to, and the printer's and a material's rule sets from
// what a function was handed. Each package keeps the precision its messages always had: three decimals in fixings and
// motors, two in frames (mm2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
// (the modules fixings imports, issue #508: the same objects, which printerSet and materialOf hand back as they are)
import x1c from '@rulecad/rules/x1c.mjs';
import pla from '@rulecad/rules/pla.mjs';
import petg from '@rulecad/rules/petg.mjs';
import {
  OUT,
  n1,
  n2,
  r3,
  fixed,
  mm,
  mm2,
  isNum,
  shown,
  near,
  up,
  finding,
  ruleAt,
  fig,
  keep,
  printerSet,
  MATERIAL_SETS,
  classOfModulus,
  classOfStock,
  materialOf,
} from '@rulecad/fixings/internal';
import * as model from '../model.mjs';
import { OUT as drawOut } from '../draw.mjs';
import { materialOf as strengthMaterialOf, MATERIALS } from '../strength.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

test('the internal subpath is the module fixings itself reads its helpers from', () => {
  for (const k of ['r3', 'mm', 'isNum', 'shown', 'near', 'finding'])
    assert.equal(model[k], { r3, mm, isNum, shown, near, finding }[k], k);
  assert.equal(drawOut, OUT);
  assert.equal(OUT, 0.1);
  assert.equal(strengthMaterialOf, materialOf);
  assert.deepEqual(MATERIALS, Object.keys(MATERIAL_SETS));
});

test('numbers are rounded and said to the precision each package has always used', () => {
  assert.equal(n1(1.26), 1.3);
  assert.equal(n2(1.256), 1.26);
  assert.equal(r3(1.23456), 1.235);
  assert.equal(mm(1.23456), '1.235'); // fixings and motors: three decimals
  assert.equal(mm(1.5), '1.5'); // no trailing zeros
  assert.equal(mm(2), '2');
  assert.equal(mm('2.50'), '2.5'); // a number as text is read as the number
  assert.equal(fixed(1.23456, 1), '1.2');
  assert.equal(fixed(1234.5678, 0), '1235');
  assert.equal(fixed(1.23456, 4), '1.2346');
  // one argument only: handed to map, the index is not read as decimals
  assert.deepEqual([5.7, 3.25, 4.1234].map(mm), ['5.7', '3.25', '4.123']);
  assert.deepEqual([5.7, 3.256].map(mm2), ['5.7', '3.26']);
  assert.equal(mm2(1.23456), '1.23'); // frames: two
  assert.equal(mm2(0.005), '0.01');
});

test('isNum takes finite numbers only', () => {
  for (const x of [0, -1, 1.5, 1e300]) assert.equal(isNum(x), true, String(x));
  for (const x of [NaN, Infinity, -Infinity, '1', null, undefined, {}, [1]]) assert.equal(isNum(x), false, String(x));
});

test('shown says what came: nothing, NaN and Infinity as themselves, JSON cut at 80 characters', () => {
  assert.equal(shown(undefined), 'nothing');
  assert.equal(shown(null), 'null');
  assert.equal(shown(NaN), 'NaN');
  assert.equal(shown(Infinity), 'Infinity');
  assert.equal(shown(-Infinity), '-Infinity');
  // (what JSON can't hold: a refusal that shows it is still the refusal, not JSON's own error)
  assert.equal(shown(7n), '7');
  const loop = {};
  loop.self = loop;
  assert.equal(shown(loop), 'an object it cannot show');
  assert.equal(shown(3), '3');
  assert.equal(shown('pla'), '"pla"');
  assert.equal(shown({ a: 1 }), '{"a":1}');
  assert.equal(
    shown(() => 1),
    '() => 1',
  ); // JSON has nothing for a function: it is said as written
  const long = shown({ rules: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i])) });
  assert.equal(long.length, 80);
  assert.ok(long.endsWith('...'));
});

test('near counts the edits between two names', () => {
  assert.equal(near('pla', 'pla'), 0);
  assert.equal(near('pla', 'plb'), 1);
  assert.equal(near('petg', 'pet'), 1);
  assert.equal(near('', 'abc'), 3);
  assert.equal(near('kitten', 'sitting'), 3);
});

test('up rounds up to whole steps, and a whole number of steps stays as it is', () => {
  assert.equal(up(1.01, 0.2), 1.2000000000000002); // (the step's own rounding; callers round to a thousandth)
  assert.equal(r3(up(1.01, 0.2)), 1.2);
  assert.equal(up(3, 1), 3);
  assert.equal(up(0.6000000000000001, 0.2), 0.6000000000000001); // within a billionth of a step: not raised
  assert.equal(up(0.2, 0.2), 0.2);
});

test('a finding and a rule are in the kit’s one shape', () => {
  assert.deepEqual(finding('warn', 'it is thin', 'part.wall'), {
    level: 'warn',
    text: 'it is thin',
    code: 'part.wall',
  });
  assert.deepEqual(finding('pass', 't', 'c', { at: [1, 2] }), { level: 'pass', text: 't', code: 'c', at: [1, 2] });
  const rule = ruleAt('2026-12-18');
  assert.deepEqual(rule(2, 'mm', 'A wall', 'estimate', 'a source'), {
    value: 2,
    unit: 'mm',
    rule: 'A wall',
    kind: 'estimate',
    source: 'a source',
    checked: '2026-12-18',
  });
  // no unit, no unit key
  assert.deepEqual(Object.keys(rule(0.4, null, 'A share', 'default', 's')), [
    'value',
    'rule',
    'kind',
    'source',
    'checked',
  ]);
  assert.deepEqual(Object.keys(rule(0.4, '', 'A share', 'default', 's')), [
    'value',
    'rule',
    'kind',
    'source',
    'checked',
  ]);
});

test('fig reads a rule set’s figure, and keep keeps the printer out of a model’s JSON', () => {
  assert.equal(fig(pla, 'strength'), pla.rules.strength.value);
  assert.equal(fig(pla, 'no_such_figure'), undefined);
  const m = { name: 'part' },
    pr = printerSet('test', null);
  keep(m, { pr, fit: 0.2 });
  assert.equal(m.pr, pr);
  assert.equal(m.fit, 0.2);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), { name: 'part', fit: 0.2 });
});

test('printerSet: the X1C where nothing is given, a rule set as it is, plain numbers made a set of given figures', () => {
  assert.equal(printerSet('t', null), x1c);
  assert.equal(printerSet('t', undefined), x1c);
  const own = { name: 'mine', rules: { fit: { value: 0.3 } } };
  assert.equal(printerSet('t', own), own);
  assert.deepEqual(printerSet('t', { fit: 0.25, layer: 0.16, note: 'x' }), {
    name: 'the printer',
    rules: {
      fit: { value: 0.25, kind: 'given', source: 'given as a number' },
      layer: { value: 0.16, kind: 'given', source: 'given as a number' },
    },
  });
  for (const bad of ['x1c', 3, [0.2]])
    assert.throws(() => printerSet('bracket', bad), /^Error: bracket: printer is a rule set \(\{ name, rules \}\)/);
});

test('a material’s class is told by its modulus', () => {
  assert.equal(classOfModulus(3500), 'plastic');
  assert.equal(classOfModulus(69000), 'aluminium');
  assert.equal(classOfModulus(200000), 'steel');
  // a frame's stock: aluminium where no modulus is given
  assert.equal(classOfStock(null), 'aluminium');
  assert.equal(classOfStock({}), 'aluminium');
  assert.equal(classOfStock({ modulus: 2300 }), 'plastic');
  assert.equal(classOfStock({ modulus: 210000 }), 'steel');
});

test('materialOf, as fixings reads it: every kit material, a modulus needed, figures above 0', () => {
  const p = materialOf('t', ' PLA ');
  assert.equal(p.name, 'pla');
  assert.equal(p.cls, 'plastic');
  assert.equal(p.strength.value, pla.rules.strength.value);
  assert.equal(p.strength.name, 'pla.strength');
  assert.equal(p.set, pla);
  assert.equal(materialOf('t', 'al6061').cls, 'aluminium');
  assert.equal(materialOf('t', 'ss304').cls, 'steel');
  // the workspace's own set of that name, before the kit's
  const mine = materialOf('t', 'pla', { pla: { rules: { strength: { value: 20 }, modulus: { value: 2000 } } } });
  assert.equal(mine.strength.value, 20);
  assert.equal(
    materialOf('t', 'myplastic', [{ name: 'myplastic', rules: { strength: { value: 30 }, modulus: { value: 2500 } } }])
      .name,
    'myplastic',
  );
  assert.throws(() => materialOf('t', null), /^Error: t: give a material, .*pla, petg, abs/);
  assert.throws(
    () => materialOf('t', 'wood'),
    /^Error: t: no material "wood"\. There are: pla, .*rules: \{ strength, modulus \}/,
  );
  // a name an object has of its own kind is no material: refused by name, not a crash
  for (const name of ['constructor', '__proto__', 'hasOwnProperty'])
    assert.throws(() => materialOf('t', name), new RegExp(`^Error: t: no material "${name}"\\. There are: pla`));
  assert.throws(() => materialOf('t', 'constructor', {}), /no material "constructor"/);
  assert.throws(() => materialOf('t', 7), /^Error: t: material is a material's name .* not 7$/);
  assert.throws(() => materialOf('t', { name: 'x', rules: {} }), /x has no strength in its rule set/);
  assert.throws(
    () => materialOf('t', { name: 'x', rules: { strength: { value: 10 } } }),
    /x has no modulus in its rule set, which tells a plastic from a metal/,
  );
  assert.throws(
    () => materialOf('t', { name: 'x', rules: { strength: { value: 0 } } }),
    /x\.strength is a number above 0 \(got 0\)/,
  );
  assert.throws(() => materialOf('t', { name: 'x', rules: { strength: { value: NaN } } }), /\(got NaN\)/);
});

test('materialOf, as frames reads it: pla or petg, a modulus as asked, a density', () => {
  const frames = { kit: { pla, petg }, needs: ['density'] };
  assert.equal(materialOf('bracket', 'PETG', null, frames).set, petg);
  assert.throws(
    () => materialOf('bracket', 'abs', null, frames),
    /no material "abs"\. There are: pla, petg\. .*rules: \{ strength, modulus, density \} \}\), or the workspace's/,
  );
  // frames takes no workspace sets, so its message does not suggest them
  assert.throws(
    () => materialOf('bracket', 'abs', null, { ...frames, workspace: false }),
    /^Error: bracket: no material "abs"\. There are: pla, petg\. .*rules: \{ strength, modulus, density \} \}\)$/,
  );
  // a carrier needs no modulus: a set without one is taken, with no class
  const carrier = { name: 'c', rules: { strength: { value: 40 }, density: { value: 1.2 } } };
  const m = materialOf('carrier', carrier, null, { ...frames, modulus: false });
  assert.equal(m.set, carrier);
  assert.equal(m.cls, null);
  assert.throws(() => materialOf('bracket', carrier, null, frames), /c has no modulus/);
  assert.throws(
    () => materialOf('carrier', { name: 'c', rules: { strength: { value: 40 } } }, null, { ...frames, modulus: false }),
    /^Error: carrier: c has no density in its rule set$/,
  );
});
