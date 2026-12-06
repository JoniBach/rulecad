// Seeded defects for cad measured (issue #390): each figure given back wrong in one way (an assembly that is not there,
// a name with no set, a rule the set lacks, the wrong unit, no number, nothing at all, a row to strike that is not in
// the ledger) is refused by its code and writes nothing; the right figure beside them is written. scripts/check-codes.mjs
// lists every finding code cad gives that still has no such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

// A run that must be refused, and its error as --json prints it ({ code, message })
const refused = (r) => {
  assert.notEqual(r.status, 0, `a figure that should be refused was written:\n${r.out}`);
  assert.ok(r.json?.error, `the refusal printed no error:\n${r.out}`);
  return r.json.error;
};

test('cad measured refuses a figure given wrong by its code and writes nothing; the right figure is written and struck', () => {
  const { ws, cad, done } = workspace();
  const ledger = path.join(ws, 'ledger.jsonl'),
    rules = path.join(ws, 'rules');
  try {
    cad('new', 'home/tray');
    cad('new', 'home/pair', '--assembly');
    const before = fs.existsSync(rules) ? fs.readdirSync(rules) : [];
    let e = refused(cad.run('measured', 'home/nope', 'x1c.pilot_m3=2.9', '--json'));
    assert.equal(e.code, 'measured.assembly');
    e = refused(cad.run('measured', 'pilot=2.9', '--json'));
    assert.equal(e.code, 'measured.name');
    e = refused(cad.run('measured', 'x1c.nonesuch=2.9', '--json'));
    assert.equal(e.code, 'measured.rule');
    e = refused(cad.run('measured', 'x1c.pilot_m3=2.9', '--unit', 'in', '--json'));
    assert.equal(e.code, 'measured.unit');
    e = refused(cad.run('measured', 'x1c.pilot_m3=abc', '--json'));
    assert.equal(e.code, 'measured.value');
    e = refused(cad.run('measured', '--json'));
    assert.equal(e.code, 'measured.usage');
    assert.equal(fs.existsSync(ledger), false, 'no row written');
    assert.deepEqual(fs.existsSync(rules) ? fs.readdirSync(rules) : [], before, 'no rule set written');

    // the right figure is written, then a row that is not in the ledger, or a date that is no date, is not struck
    const row = cad.json('measured', 'x1c.pilot_m3=2.9', '--json').entries[0];
    assert.equal(row.name, 'x1c.pilot_m3');
    const rows = fs.readFileSync(ledger, 'utf8');
    e = refused(cad.run('measured', '--strike', '2020-01-01', 'x1c.pilot_m3', '--json'));
    assert.equal(e.code, 'measured.strike');
    e = refused(cad.run('measured', '--strike', 'yesterday', 'x1c.pilot_m3', '--json'));
    assert.equal(e.code, 'measured.usage');
    assert.equal(fs.readFileSync(ledger, 'utf8'), rows, 'the ledger is as it was');
    cad('measured', '--strike', row.date, 'x1c.pilot_m3');
  } finally {
    done();
  }
});
