// A unit is written one way in the kit's sets (issue #550). Eight plastics gave their softening point in "°C" where the
// motors and drivers wrote "degC", four printers and the OEM keycaps an angle in "°" where every thread wrote "deg",
// and 23 materials gave Poisson's ratio no unit key where the wheels gave it an empty one: code comparing units as
// text missed them. The vocabulary's "units" lists the units a set may use, and its "spellings" the data sheet's ways
// of writing two of them (°C, °), which a set of your own may keep (cad rules draft writes a figure as its sheet
// spells it) and the kit's sets do not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { checkRuleSet } from '@rulecad/variables';

const dir = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => JSON.parse(fs.readFileSync(dir + file, 'utf8'));
const vocabulary = read('vocabulary.json');
const sets = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
  .map((f) => ({ file: f, set: read(f) }));

// Every rule of a set, a variant's own rules too, each with where it is
function rulesOf({ file, set }) {
  const own = Object.entries(set.rules ?? {}).map(([name, r]) => ({ at: `${file}: ${name}`, name, r }));
  const variants = Object.entries(set.variants ?? {}).flatMap(([v, variant]) =>
    Object.entries(variant.rules ?? {}).map(([name, r]) => ({ at: `${file}: variants.${v}.${name}`, name, r })),
  );
  return [...own, ...variants];
}
const all = sets.flatMap(rulesOf);

test("every unit in the kit's sets is one the vocabulary lists", () => {
  assert.ok(all.length > 3000, 'the rules were read');
  const out = all.filter(({ r }) => r.unit != null && !vocabulary.units.includes(r.unit));
  assert.deepEqual(
    out.map(({ at, r }) => `${at} is in ${JSON.stringify(r.unit)}`),
    [],
  );
});

test("no kit set writes a unit the data sheet's way where the vocabulary has its own spelling", () => {
  const { spellings, units } = vocabulary;
  assert.deepEqual(Object.keys(spellings).sort(), ['°', '°C'], "the sheet's spellings the vocabulary knows");
  for (const [sheet, own] of Object.entries(spellings)) {
    assert.ok(units.includes(own), `${sheet} stands for ${own}, which is one of the units`);
    assert.ok(units.includes(sheet), `${sheet} is still taken in a set of your own`);
    assert.ok(!(own in spellings), `${own} is the one spelling, not another way of writing a third`);
  }
  const out = all.filter(({ r }) => r.unit in spellings);
  assert.deepEqual(
    out.map(({ at, r }) => `${at} is in ${JSON.stringify(r.unit)}: write ${JSON.stringify(spellings[r.unit])}`),
    [],
  );
});

test("every Poisson's ratio carries the same unit key, empty", () => {
  const ratios = all.filter(({ name }) => name === 'poisson' || name.endsWith('_poisson'));
  assert.ok(ratios.length >= 25, 'the materials and the wheels');
  assert.deepEqual(
    ratios.filter(({ r }) => r.unit !== '').map(({ at, r }) => `${at} has unit ${JSON.stringify(r.unit)}, not ""`),
    [],
  );
});

test('a set of your own may keep the units its data sheet gives', () => {
  // what cad rules draft reads off a plastic's sheet: a temperature, an angle, a share, a speed, an impact strength
  const rule = (value, unit) => ({
    value,
    unit,
    rule: 'A figure of the sheet',
    kind: 'spec',
    source: 'The sheet',
    checked: '2026-12-01',
  });
  const mine = {
    name: 'my-plastic',
    rules: {
      softening: rule(57, '°C'),
      lean: rule(45, '°'),
      elongation: rule(12.2, '%'),
      speed: rule(300, 'mm/s'),
      impact: rule(26.6, 'kJ/m²'),
    },
  };
  assert.deepEqual(checkRuleSet(mine, vocabulary), []);
  // and a unit nobody lists is still refused, by its code
  const odd = { name: 'odd', rules: { softening: rule(57, 'Celsius') } };
  assert.deepEqual(
    checkRuleSet(odd, vocabulary).map((f) => [f.code, f.rule]),
    [['rules.unit', 'softening']],
  );
});
