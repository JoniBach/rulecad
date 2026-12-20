// cad rules draft --from writes a figure the way the kit's rule sets want it (issue #861): a modulus in GPa or a
// pressure in kPa as MPa, a resistance in Ω as ohm, and a range a sheet gives as '190-230 °C' as low 190 and high 230,
// never its upper end alone. The draft's rule still quotes the sheet's line as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';
import { figuresIn } from '../lib/sheet.mjs';

const read = (line) => figuresIn([line]).map((f) => [f.value, f.unit, f.low, f.high]);

test('GPa and kPa are written as MPa, and Ω as ohm, to the figure’s own places', () => {
  assert.deepEqual(read('Tensile modulus 2.1 GPa'), [[2100, 'MPa', undefined, undefined]]);
  assert.deepEqual(read('2.68 GPa'), [[2680, 'MPa', undefined, undefined]]);
  assert.deepEqual(read('0.0023 GPa'), [[2.3, 'MPa', undefined, undefined]], 'no float dust');
  assert.deepEqual(read('350 kPa'), [[0.35, 'MPa', undefined, undefined]]);
  assert.deepEqual(read('2.68 ± 0.13 GPa'), [[2680, 'MPa', 2550, 2810]], 'its spread too');
  assert.deepEqual(read('Phase resistance 1.2 Ω'), [[1.2, 'ohm', undefined, undefined]]);
  assert.deepEqual(read('1.2 ohm'), [[1.2, 'ohm', undefined, undefined]]);
  assert.deepEqual(read('39 MPa'), [[39, 'MPa', undefined, undefined]], 'MPa as it was');
  // the figure as the sheet wrote it is kept beside it, for the draft's rule to say
  assert.equal(figuresIn(['2.1 GPa'])[0].read, '2.1 GPa');
  assert.equal(figuresIn(['39 MPa'])[0].read, undefined);
});

test('a range keeps both ends, low and high, with the middle as its value', () => {
  assert.deepEqual(read('Nozzle temperature 190-230 °C'), [[210, '°C', 190, 230]]);
  assert.deepEqual(read('190 - 230 °C'), [[210, '°C', 190, 230]]);
  assert.deepEqual(read('190–230 °C'), [[210, '°C', 190, 230]], 'an en dash');
  assert.deepEqual(read('190 to 230 °C'), [[210, '°C', 190, 230]]);
  assert.deepEqual(read('-40 to 85 °C'), [[22.5, '°C', -40, 85]], 'a range below nought');
  assert.deepEqual(read('-40-85 °C'), [[22.5, '°C', -40, 85]]);
  assert.deepEqual(read('1.5-2.5 GPa'), [[2000, 'MPa', 1500, 2500]], 'a range converted');
  assert.deepEqual(read('0.1-0.3 mm'), [[0.2, 'mm', 0.1, 0.3]], 'no float dust');
  // one figure, a spread and a slash read as before
  assert.deepEqual(read('-20 °C'), [[-20, '°C', undefined, undefined]]);
  assert.deepEqual(read('3.5 GPa/1.2 GPa'), []);
  assert.deepEqual(read('2,680 MPa'), []);
});

// A PDF with those lines as its text, as a sheet's own PDF draws it (one Tj each); latin1 holds ° and ±
const pdf = (lines) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj<<>>stream\n${lines.map((l) => `BT (${l}) Tj ET`).join('\n')}\nendstream\nendobj\n`,
    'latin1',
  );

test('cad rules draft --from writes 2.1 GPa as 2100 MPa and 190-230 °C with both ends', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.writeFileSync(path.join(ws, 'sheet.pdf'), pdf(['Tensile modulus 2.1 GPa', 'Printing temperature 190-230 °C']));
    assert.match(cad('rules', 'draft', 'sheet-draft', '--from', 'sheet.pdf'), /2 figures/);
    const rules = Object.values(JSON.parse(fs.readFileSync(path.join(ws, 'rules', 'sheet-draft.json'), 'utf8')).rules);
    assert.deepEqual(
      rules.map((r) => [r.value, r.unit, r.low, r.high]),
      [
        [2100, 'MPa', undefined, undefined],
        [210, '°C', 190, 230],
      ],
    );
    assert.match(rules[0].rule, /Tensile modulus 2\.1 GPa/, 'the line as the sheet has it');
    assert.match(rules[0].rule, /2\.1 GPa, written in MPa/, 'and what was converted');
  } finally {
    done();
  }
});
