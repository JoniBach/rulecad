// checkRuleSet holds every rule set to sense, not only threads and profiles: a bearing's bore inside its outside, a
// motor's holes inside its face, a density, a Poisson ratio and a layer height in their ranges and units, a unit the
// vocabulary knows, a source that says something and a checked date that is a real day already past (issue #387)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkRuleSet } from '@rulecad/variables';

const kit = new URL('../../rules/', import.meta.url),
  read = (name) => JSON.parse(fs.readFileSync(new URL(`${name}.json`, kit), 'utf8')),
  vocabulary = read('vocabulary'),
  codes = (set) => checkRuleSet(set, vocabulary).map((x) => `${x.code} ${x.rule ?? ''}`.trim());

// Each case: the kit's set, made wrong in one way, and the finding (code and rule) it must give
const hostile = [
  ['a NEMA 17 with its holes 310 mm apart', 'nema17', (s) => (s.rules.mount_hole_spacing.value = 310), 'rules.order'],
  [
    'a 608 bearing with its bore wider than its outside',
    'bearing-608',
    (s) => (s.rules.bore.value = 30),
    'rules.order',
  ],
  ['PLA at 1260 g/cm³ (kg/m³ written as g/cm³)', 'pla', (s) => (s.rules.density.value = 1260), 'rules.sense density'],
  ['PLA with its modulus in GPa', 'pla', (s) => (s.rules.modulus.unit = 'GPa'), 'rules.unit modulus'],
  ['6061 aluminium with a Poisson ratio of 0.9', 'al6061', (s) => (s.rules.poisson.value = 0.9), 'rules.sense poisson'],
  ['an X1C printing 4 mm layers', 'x1c', (s) => (s.rules.layer.value = 4), 'rules.sense layer'],
  ['checked on 2026-13-45', 'm3', (s) => (s.rules.clearance.checked = '2026-13-45'), 'rules.checked clearance'],
  ['checked on 2099-01-01', 'm3', (s) => (s.rules.clearance.checked = '2099-01-01'), 'rules.checked clearance'],
  ['a source of one space', 'm3', (s) => (s.rules.clearance.source = ' '), 'rules.source clearance'],
];

for (const [about, name, spoil, want] of hostile)
  test(`rules check fails ${about}`, () => {
    const set = read(name);
    assert.deepEqual(codes(set), [], `the kit's ${name} passes as it is`);
    spoil(set);
    const got = codes(set);
    assert.ok(
      got.some((c) => c === want || c.startsWith(`${want} `)),
      `${name}: wanted ${want}, got ${JSON.stringify(got)}`,
    );
  });

test("a bearing's and a motor's sense hold in every set, read by its part, not only in the kit's own tests", () => {
  const thrust = read('bearing-51104');
  thrust.rules.housing_washer_bore.value = 19;
  assert.ok(codes(thrust).includes('rules.order housing_washer_bore'), 'the housing washer clears the shaft');
  const flanged = read('bearing-f623');
  flanged.rules.flange_diameter.value = 9;
  assert.ok(codes(flanged).includes('rules.order flange_diameter'), 'the flange stands out');
  const driver = read('a4988');
  driver.rules.row_spacing.value = 127;
  assert.ok(codes(driver).includes('rules.order body_width'), "a driver's pin rows are inside its board");
  // a servo's holes are in its tabs, outside its body: only a square pattern sits inside the motor's face
  const servo = read('sg90');
  assert.deepEqual(codes(servo), []);
  servo.rules.mount_hole_spacing.value = 40;
  assert.ok(codes(servo).includes('rules.order mount_tab_length'), "a servo's holes are inside its tabs");
});

test('a set with no part is held to the units the vocabulary knows, and a missing kind or source still fails', () => {
  const pla = read('pla');
  pla.rules.density.unit = 'kg/m³';
  assert.ok(codes(pla).includes('rules.unit density'), 'kg/m³ is not a unit the kit reads');
  const x1c = read('x1c');
  delete x1c.rules.layer.kind;
  delete x1c.rules.layer.source;
  assert.deepEqual(codes(x1c), ['rules.kind layer', 'rules.source layer']);
});

test("a variant is held to a rule's shape: its kind, its source and the day it was checked", () => {
  const nema = read('nema17'),
    [first] = Object.keys(nema.variants);
  assert.deepEqual(codes(nema), []);
  delete nema.variants[first].checked;
  assert.ok(
    checkRuleSet(nema, vocabulary).some((x) => x.code === 'rules.checked' && x.text.includes(first)),
    'a variant with no checked date',
  );
  nema.variants[first].checked = '2026-02-30';
  assert.ok(
    checkRuleSet(nema, vocabulary).some((x) => x.code === 'rules.checked'),
    'the 30th of February',
  );
  nema.variants[first].checked = '2026-01-01';
  nema.variants[first].source = '  ';
  assert.ok(
    checkRuleSet(nema, vocabulary).some((x) => x.code === 'rules.source'),
    'a blank source',
  );
});

test('a checked date may be today, wherever in the world it was written', () => {
  const m3 = read('m3'),
    tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  m3.rules.clearance.checked = new Date().toISOString().slice(0, 10);
  assert.deepEqual(codes(m3), []);
  m3.rules.clearance.checked = tomorrow; // (east of Greenwich, today is already tomorrow by the clock's date)
  assert.deepEqual(codes(m3), []);
  m3.rules.clearance.checked = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  assert.deepEqual(codes(m3), ['rules.checked clearance']);
});

test('every set in the kit passes the sense checks it is now held to', () => {
  const skip = new Set(['package.json', 'vocabulary.json', 'packs.json']);
  for (const f of fs.readdirSync(kit).filter((x) => x.endsWith('.json') && !skip.has(x))) {
    const set = read(f.slice(0, -5));
    if (set.rules) assert.deepEqual(codes(set), [], f);
  }
});

// Issue #1191: a user wrote count, ratio and rad, was shown a list of about forty units, and never learnt of the empty
// one. So the finding says what to write for the unit that was written
test('a unit the vocabulary lacks is refused with what to write in its place, not with every unit there is', () => {
  const said = (unit, value = 5) => {
    const rules = { a: { value, unit, rule: 'A figure of it', kind: 'spec', source: 'Me', checked: '2026-12-01' } };
    const found = checkRuleSet({ name: 'deck', rules }, vocabulary);
    assert.deepEqual(
      found.map((f) => [f.level, f.code, f.rule]),
      [['fail', 'rules.unit', 'a']],
      unit,
    );
    return found[0].text;
  };
  for (const plain of ['count', 'ratio', 'pcs', 'Factor']) assert.match(said(plain), /: give "unit": "", as a count/);
  assert.match(said('rad', 0.7854), /: give the angle in "deg" \(0\.7854 rad is 45 deg\)$/);
  assert.match(said('radians', 'lean * 2'), /: give its value in "deg"$/, 'no sum made of an expression');
  // the same unit, spelt as people spell it
  for (const [unit, as] of [
    ['mm2', 'mm²'],
    ['MM', 'mm'],
    ['Nm', 'N m'],
    ['N/mm²', 'MPa'],
    ['degrees', 'deg'],
    ['g/cm^3', 'g/cm³'],
  ])
    assert.ok(said(unit).endsWith(`: it is written "${as}"`), said(unit));
  // the same sort of unit, of another size
  for (const [unit, as] of [
    ['cm', 'mm'],
    ['inch', 'mm'],
    ['GPa', 'MPa'],
    ['ms', 's'],
    ['kg/m³', 'g/cm³'],
  ])
    assert.ok(said(unit).endsWith(`: give its value in "${as}"`), said(unit));
  // a slip of a letter or two, and a unit nothing is near: never the whole list, and always the count and the angle
  assert.match(said('tooth'), /: the nearest is "teeth" \(a count or a ratio has the unit "", an angle has "deg"\)$/);
  const far = said('lumens');
  assert.match(far, /: the usual ones are "mm", "deg", .* \(a count or a ratio has the unit "", an angle has "deg"\)$/);
  assert.ok(far.length < 200, `${far.length} characters`);
  // and what it says to write is taken
  for (const unit of ['', 'deg', 'mm', 'teeth'])
    assert.deepEqual(
      checkRuleSet(
        { rules: { a: { value: 5, unit, rule: 'A figure of it', kind: 'spec', source: 'Me', checked: '2026-12-01' } } },
        vocabulary,
      ),
      [],
      unit,
    );
  // a vocabulary with no empty unit is not said to have one
  const few = { ...vocabulary, units: ['mm'] };
  const rules = {
    a: { value: 5, unit: 'count', rule: 'A figure of it', kind: 'spec', source: 'Me', checked: '2026-12-01' },
  };
  assert.doesNotMatch(checkRuleSet({ rules }, few)[0].text, /""|deg/);
});
