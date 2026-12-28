// One material classifier (issue #486). The class a thread engagement rule is read by (plastic, aluminium, steel) was
// worked out in two ways: engagement() by the material set's modulus, while hole() for a tapped hole and a printed
// thread guessed from the name (/steel|stainless|iron/, /^alu/) and called anything else plastic. The guess missed
// every metal set of the kit's own: al6061, al7075, ss304 and s275 were all read as plastic there, so a tapped hole in
// them was asked for 2.5 diameters of thread where engagement() asked 2 (aluminium) or 1 (steel). Now materialClass,
// in util.mjs, is the one way, and every route reads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
// (by the module, not by name: a test of what the fault did still runs where these are missing)
import * as internal from '@rulecad/fixings/internal';
import { holeModel, engagement, fixingModel } from '../fixings.mjs';
import { ENGAGEMENT } from '../model.mjs';
import { threadedHoleModel } from '../threads.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

// What each of the kit's material sets is, by what it is made of: its class, said here once by hand
const MADE_OF = {
  pla: 'plastic',
  petg: 'plastic',
  abs: 'plastic',
  asa: 'plastic',
  pa_cf: 'plastic',
  al6061: 'aluminium',
  al7075: 'aluminium',
  s275: 'steel',
  ss304: 'steel',
};
const down = { into: '-z', axis: 'z', across: false };
const { MATERIAL_SETS, MATERIAL_CLASSES, MATERIAL_NAMES, classOfModulus } = internal;
const materialClass = (...a) => internal.materialClass(...a);

test("every kit material's class by its name agrees with its modulus, and with what it is made of", () => {
  assert.deepEqual(Object.keys(MADE_OF).sort(), Object.keys(MATERIAL_SETS).sort(), 'a class for every kit set');
  for (const [name, set] of Object.entries(MATERIAL_SETS)) {
    const byModulus = classOfModulus(set.rules.modulus.value);
    assert.equal(byModulus, MADE_OF[name], `${name} by its modulus`);
    assert.equal(materialClass('t', name).cls, MADE_OF[name], `${name} by its name`);
    assert.equal(materialClass('t', name.toUpperCase()).cls, MADE_OF[name], `${name} in capitals`);
    assert.equal(materialClass('t', set).cls, MADE_OF[name], `${name}'s rule set`);
  }
});

test('a class given by name is that class, and every other name is a class or a kit set', () => {
  for (const c of MATERIAL_CLASSES) assert.deepEqual(materialClass('t', c), { cls: c, name: null });
  assert.deepEqual([...MATERIAL_CLASSES].sort(), Object.keys(ENGAGEMENT).sort(), 'an engagement rule for each class');
  for (const [k, v] of Object.entries(MATERIAL_NAMES)) {
    assert.ok(MATERIAL_CLASSES.includes(v) || Object.hasOwn(MATERIAL_SETS, v), `${k} is read as ${v}`);
    assert.match(k, /^[a-z0-9]+$/, `${k} is written as it is looked up`);
  }
  assert.equal(materialClass('t', '6061-T6').cls, 'aluminium');
  assert.equal(materialClass('t', '6061-T6').name, 'al6061');
  assert.equal(materialClass('t', 'Aluminum').cls, 'aluminium');
  assert.equal(materialClass('t', 'stainless steel').cls, 'steel');
});

test('the kit metals and 6061-T6 take their own engagement in hole(), a printed thread and engagement()', () => {
  const want = { al6061: 'aluminium', ss304: 'steel', '6061-T6': 'aluminium', al7075: 'aluminium', s275: 'steel' };
  for (const [material, cls] of Object.entries(want)) {
    const k = ENGAGEMENT[cls].value;
    // a tapped hole: M5, 5 mm across
    assert.equal(holeModel('M5', { kind: 'tap', material }).depth, k * 5, `a tapped M5 in ${material}`);
    assert.ok(
      holeModel('M5', { kind: 'tap', material }).rests.some((r) => r.name === `engagement.${cls}`),
      `a tapped M5 in ${material} rests on engagement.${cls}`,
    );
    // a printed thread (an M8, whose pitch the printer draws), through hole() and threadedHoleModel itself
    assert.equal(holeModel('M8', { kind: 'thread', material }).depth, k * 8, `a threaded M8 in ${material}`);
    assert.equal(
      threadedHoleModel('hole', fixingModel('M8'), { material }, down).depth,
      k * 8,
      `threadedHoleModel in ${material}`,
    );
    const e = engagement('M5', { depth: 6, material });
    assert.equal(e.class, cls, `engagement() in ${material}`);
    assert.equal(e.need, k * 5);
  }
  // a plastic, and no material at all, as before
  assert.equal(holeModel('M5', { kind: 'tap', material: 'PETG' }).depth, 12.5);
  assert.equal(holeModel('M5', { kind: 'tap' }).depth, 12.5);
  assert.equal(holeModel('M8', { kind: 'thread' }).depth, 20);
});

test('a material no one knows is refused by name in every route, never read as a plastic', () => {
  for (const run of [
    () => holeModel('M5', { kind: 'tap', material: 'brass' }),
    () => holeModel('M8', { kind: 'thread', material: 'brass' }),
    () => engagement('M5', { depth: 6, material: 'brass' }),
  ])
    assert.throws(run, (e) => /no material "brass"/.test(e.message) && /give its class/.test(e.message));
  // a pilot is formed in plastic whatever the material names (its name finds the printer's measured figure only)
  assert.equal(holeModel('M3', { kind: 'pilot', material: 'PLA+' }).kind, 'pilot');
  assert.throws(() => materialClass('t', null), /give a material/);
  assert.throws(() => materialClass('t', 42), /material is a material's name/);
});

test("a workspace's own set is read before another name for a material", () => {
  const sets = { stainless: { rules: { strength: { value: 40 }, modulus: { value: 2500 } } } };
  assert.equal(materialClass('t', 'stainless', sets).cls, 'plastic');
  assert.equal(materialClass('t', 'stainless').cls, 'steel');
  assert.equal(engagement('M5', { depth: 6, material: 'stainless', sets }).class, 'plastic');
});

test("a part's material as a person writes it is read one way: the whole name, then a word of it (issue #995)", () => {
  const { readMaterial } = internal,
    read = (said, sets) => {
      const got = readMaterial(said, sets);
      return got && [got.name, got.cls];
    };
  assert.deepEqual(read('PLA'), ['pla', 'plastic']);
  assert.deepEqual(read('PLA Tough'), ['pla', 'plastic']);
  assert.deepEqual(
    read('aluminium 6061'),
    ['al6061', 'aluminium'],
    "a word that names a set is taken before a class's",
  );
  assert.deepEqual(read('aluminium'), ['aluminium', 'aluminium'], 'a class alone names no set');
  assert.equal(read('aluminium on steel'), null, 'two classes are not guessed between');
  for (const nothing of ['unobtainium', '', ' ', null, undefined]) assert.equal(read(nothing), null);
  const sets = { resin: { rules: { strength: { value: 40 }, modulus: { value: 2500 } } } };
  assert.deepEqual(read('Resin, grey', sets), ['resin', 'plastic'], "a workspace's own set");
  // a hyphen or a space for the underscore of a set's name, and what is left unread is told
  for (const said of ['PA-CF', 'pa cf', 'PA_CF', 'PA-CF black'])
    assert.deepEqual(read(said), ['pa_cf', 'plastic'], said);
  const partly = (said) => readMaterial(said).partly;
  for (const said of ['PETG', 'PA-CF', '6061-T6', 'aluminium 6061', 'aluminium-6061', 'stainless steel 304'])
    assert.equal(partly(said), false, said);
  for (const said of ['PETG-CF', 'PLA+', 'PLA Tough', 'PLA and PETG', 'PLA PETG'])
    assert.equal(partly(said), true, said);
});
