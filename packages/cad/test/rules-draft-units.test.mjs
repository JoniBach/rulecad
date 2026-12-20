// cad rules draft --from reads every unit a plastic's data sheet gives (issue #528): MPa, GPa, °C, g/cm³, mm/s, kJ/m²
// and %, a figure with a spread (2680 ± 130 MPa) as its value and range, and never a unit followed by a slash as the
// bare unit ("300 mm/s" is no length, "1.24 g/cm³" no mass). The lines are as pdfText reads them from Bambu Lab's
// PLA Basic technical data sheet V2.0, but for the GPa line, which that sheet has none of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const SHEET = [
  '300 mm/s and has excellent toughness and Z',
  '1.75 mm',
  '< 300 mm/',
  '40 mm/s',
  '1.24 g/cm³',
  '2.16 kg',
  '42.4 ± 3.5',
  'g/10 min',
  '160 °C',
  'ISO 75 1.8 MPa',
  '54 °',
  '2680 ± 130 MPa',
  '39 ± 2 MPa',
  '12.2 ± 0.4%',
  '55% RH',
  '26.6 ± 2.8 kJ/m²',
  'Tensile modulus 2.68 GPa',
];
// A PDF with those lines as its text, as a sheet's own PDF draws it (one Tj each); latin1 holds ±, °, ² and ³
const pdf = (lines) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj<<>>stream\n${lines.map((l) => `BT (${l}) Tj ET`).join('\n')}\nendstream\nendobj\n`,
    'latin1',
  );

test("cad rules draft --from reads a plastic's sheet in its own units, and no unit followed by a slash as the bare unit", () => {
  const { ws, cad, done } = workspace();
  try {
    fs.writeFileSync(path.join(ws, 'pla.pdf'), pdf(SHEET));
    assert.match(cad('rules', 'draft', 'pla-draft', '--from', 'pla.pdf'), /14 figures/);
    const rules = Object.values(JSON.parse(fs.readFileSync(path.join(ws, 'rules', 'pla-draft.json'), 'utf8')).rules);
    assert.deepEqual(
      rules.map((r) => [r.value, r.unit]),
      [
        [300, 'mm/s'],
        [1.75, 'mm'],
        [40, 'mm/s'],
        [1.24, 'g/cm³'],
        [2.16, 'kg'],
        [160, '°C'],
        [1.8, 'MPa'],
        [54, '°'],
        [2680, 'MPa'],
        [39, 'MPa'],
        [12.2, '%'],
        [55, '%'],
        [26.6, 'kJ/m²'],
        [2680, 'MPa'], // (the sheet's 2.68 GPa, written in MPa as the kit's sets write a modulus: issue #861)
      ],
    );
    assert.ok(
      rules.every((r) => r.kind === 'estimate'),
      'every figure an estimate still',
    );
    // a spread is the figure's range, low and high, as the kit's plastics give theirs
    const modulus = rules.find((r) => r.value === 2680);
    assert.deepEqual([modulus.low, modulus.high], [2550, 2810]);
    assert.match(modulus.rule, /2680 ± 130 MPa/);
    const strain = rules.find((r) => r.value === 12.2);
    assert.deepEqual([strain.low, strain.high], [11.8, 12.6], 'a spread in tenths, with no float dust');
    assert.equal(rules.find((r) => r.value === 1.75).low, undefined, 'a figure with no spread has no range');
    // a unit followed by a slash is never the bare unit: no 300 mm, no 1.24 g, no g from "g/10 min"
    assert.ok(!rules.some((r) => r.unit === 'mm' && r.value === 300));
    assert.ok(!rules.some((r) => r.unit === 'g'));
  } finally {
    done();
  }
});

test('cad rules draft --from: the units it read before read as before', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.writeFileSync(
      path.join(ws, 'motor.pdf'),
      pdf(['Shaft 5 mm, torque 0.59 N m, 12 V, 1.5 A, 2.8 mH', '1000 rpm, 50 Hz, 280 g, 1.8°, holding 4.2 kg cm']),
    );
    cad('rules', 'draft', 'motor-draft', '--from', 'motor.pdf');
    const rules = Object.values(JSON.parse(fs.readFileSync(path.join(ws, 'rules', 'motor-draft.json'), 'utf8')).rules);
    assert.deepEqual(
      rules.map((r) => [r.value, r.unit]),
      [
        [5, 'mm'],
        [0.59, 'N m'],
        [12, 'V'],
        [1.5, 'A'],
        [2.8, 'mH'],
        [1000, 'rpm'],
        [50, 'Hz'],
        [280, 'g'],
        [1.8, '°'],
        [4.2, 'kg cm'],
      ],
    );
  } finally {
    done();
  }
});

test('a spread spelled +/- or +- is a range too, and a spread or a figure with a comma in it is never a figure of its own', async () => {
  const { figuresIn } = await import('../lib/sheet.mjs');
  const read = (line) => figuresIn([line]).map((f) => [f.value, f.unit, f.low, f.high]);
  assert.deepEqual(read('2680 +/- 130 MPa'), [[2680, 'MPa', 2550, 2810]]);
  assert.deepEqual(read('2680 +-130 MPa'), [[2680, 'MPa', 2550, 2810]]);
  // a comma is a thousands mark on one sheet and a decimal point on another: no figure, never the part after it
  assert.deepEqual(read('2,680 MPa'), []);
  assert.deepEqual(read('1,24 g/cm³'), []);
  assert.deepEqual(read('2,680 ± 130 MPa'), [], 'not 130 MPa');
  assert.deepEqual(read('2,680 +/-130 MPa'), [], 'not 130 MPa, nor -130 MPa');
  // what follows a slash is no figure either ("3.5 GPa/1.2 GPa" is no 1.2 GPa alone)
  assert.deepEqual(read('3.5 GPa/1.2 GPa'), []);
  // a list's comma and space still part figures, and a sign stays a sign
  assert.deepEqual(read('1.5 A, 2.8 mH'), [
    [1.5, 'A', undefined, undefined],
    [2.8, 'mH', undefined, undefined],
  ]);
  assert.deepEqual(read('-20 °C'), [[-20, '°C', undefined, undefined]]);
});
