// A maker with another printer than the X1C (issue #445): the kit ships more printers, cad rules draft printer writes
// one to edit, a design names whichever printer its project prints on as "printer", and a project naming a printer
// with no rule set is told how to make one. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';
import { refusePrinterAsSetName } from '../lib/workspace.mjs';

const kit = (name) => JSON.parse(fs.readFileSync(new URL(`../../rules/${name}.json`, import.meta.url), 'utf8'));
const own = (ws, name) => JSON.parse(fs.readFileSync(path.join(ws, 'rules', `${name}.json`), 'utf8'));
const valueOf = (cad, ref, name) => cad.json('values', ref, '--json').values.find((e) => e.name === name)?.value;
// A variable added to an object's file (as cad set --new would, without its checks)
const addVariable = (ws, ref, name, def, uses) => {
  const [project, object] = ref.split('/'),
    file = path.join(ws, 'projects', project, 'objects', `${object}.json`),
    json = JSON.parse(fs.readFileSync(file, 'utf8'));
  json.variables[name] = def;
  if (uses) json.uses = uses;
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
};

test('cad rules draft printer writes the X1C shape, every figure an estimate to measure', () => {
  const { ws, cad, done } = workspace();
  try {
    const said = cad('rules', 'draft', 'printer', 'mk3s');
    assert.match(said, /rules[\\/]mk3s\.json/);
    assert.match(said, /cad set <project> printer=mk3s/);
    const set = own(ws, 'mk3s'),
      x1c = kit('x1c');
    assert.equal(set.name, 'mk3s');
    assert.deepEqual(
      Object.keys(set.rules),
      Object.keys(x1c.rules),
      'every rule the X1C has, so every check reads one',
    );
    for (const [k, r] of Object.entries(set.rules)) {
      if (typeof x1c.rules[k].value !== 'number') {
        assert.equal(r.value, x1c.rules[k].value, `${k} keeps its expression`);
        continue;
      }
      assert.equal(r.kind, 'estimate', `${k} is an estimate`);
      assert.match(r.source, /^DRAFT\b.*measure it/, `${k} says to measure it`);
      assert.equal(r.value, x1c.rules[k].value, `${k} starts at the X1C's figure`);
    }
    // it checks, saying the figures still the draft's (a warning, as the expressions are not)
    const [r] = JSON.parse(cad.run('rules', 'check', 'mk3s', '--json').stdout);
    assert.deepEqual(
      r.findings.map((x) => `${x.level} ${x.code}`),
      ['warn rules.draft'],
    );
    // not over a set that is there, nor over the kit's own printers, nor as "printer" itself
    cad.refused(/already exists/, 'rules', 'draft', 'printer', 'mk3s');
    cad.refused(/the kit has a rule set "mk4" already/, 'rules', 'draft', 'printer', 'mk4');
    cad.refused(/names whichever printer/, 'rules', 'draft', 'printer', 'printer');
    cad.refused(/usage: cad rules draft printer <name>/, 'rules', 'draft', 'printer');
    cad.refused(/rule set name/, 'rules', 'draft', 'printer', '../out');
    assert.match(cad.run('rules', 'draft').out, /\|printer <name>/);
  } finally {
    done();
  }
});

test('cad new on an MK4 makes a project that checks, and a new object reads the MK4 as printer', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'other', '--printer', 'mk4');
    cad('new', 'other/part');
    const findings = cad.findings('check', 'other/part', '--json');
    assert.equal(
      findings.filter((x) => x.level === 'fail').length,
      0,
      findings.map((x) => `${x.level} ${x.text}`).join('\n'),
    );
    assert.equal(findings.find((x) => x.code === 'print.bed')?.values.bed, kit('mk4').rules.bed.value, "the MK4's bed");
    // the template's height is printer.layer * 50: the MK4's layer
    assert.equal(valueOf(cad, 'other/part', 'height'), kit('mk4').rules.layer.value * 50);
    addVariable(ws, 'other/part', 'room', { value: 'printer.bed - 10', unit: 'mm', rule: 'The bed, less 10' });
    assert.equal(valueOf(cad, 'other/part', 'room'), kit('mk4').rules.bed.value - 10);
    // on another printer, the same design reads that one's
    cad('set', 'other', 'printer=ender3-v3');
    assert.equal(valueOf(cad, 'other/part', 'room'), kit('ender3-v3').rules.bed.value - 10);
  } finally {
    done();
  }
});

test('a design naming x1c keeps reading the X1C, whatever the project prints on', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'other', '--printer', 'mk4');
    cad('new', 'other/part');
    addVariable(ws, 'other/part', 'old', { value: 'x1c.bed - 10', unit: 'mm', rule: 'The X1C bed, less 10' }, [
      'x1c',
      'printer',
    ]);
    addVariable(ws, 'other/part', 'room', { value: 'printer.bed - 10', unit: 'mm', rule: 'The bed, less 10' });
    assert.equal(valueOf(cad, 'other/part', 'old'), kit('x1c').rules.bed.value - 10);
    assert.equal(valueOf(cad, 'other/part', 'room'), kit('mk4').rules.bed.value - 10);
  } finally {
    done();
  }
});

test('a printer with no rule set is refused naming cad rules draft printer, and a draft is then taken', () => {
  const { ws, cad, done } = workspace();
  try {
    cad.refused(/cad rules draft printer mk3s writes one to edit/, 'new', 'other', '--printer', 'mk3s');
    cad('rules', 'draft', 'printer', 'mk3s');
    const set = own(ws, 'mk3s');
    set.rules.bed.value = 250;
    fs.writeFileSync(path.join(ws, 'rules', 'mk3s.json'), JSON.stringify(set, null, 2));
    cad('new', 'other', '--printer', 'mk3s');
    cad('new', 'other/part');
    addVariable(ws, 'other/part', 'room', { value: 'printer.bed - 10', unit: 'mm', rule: 'The bed, less 10' });
    assert.equal(valueOf(cad, 'other/part', 'room'), 240);
  } finally {
    done();
  }
});

test('cad measured printer.<rule> writes into the printer the workspace names', () => {
  const { ws, cad, done } = workspace({ printer: 'mk4' });
  try {
    const row = cad.json('measured', 'printer.fit=0.25', '--source', 'fit test plate, PLA', '--json').entries[0];
    assert.equal(row.name, 'mk4.fit', "the ledger names the printer's own set");
    const fit = own(ws, 'mk4').rules.fit;
    assert.equal(fit.value, 0.25);
    assert.equal(fit.kind, 'measured');
    assert.equal(fs.existsSync(path.join(ws, 'rules', 'printer.json')), false);
    // and a row struck by the same name
    assert.match(cad('measured', '--strike', row.date, 'printer.fit'), /struck a row/);
  } finally {
    done();
  }
});

test("a rule set of the workspace called printer, made before printer named the project's, is still the one read", () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'other', '--printer', 'mk4');
    cad('new', 'other/part');
    const old = { ...kit('x1c'), name: 'printer' };
    old.rules = { ...old.rules, bed: { ...old.rules.bed, value: 123 } };
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'rules', 'printer.json'), JSON.stringify(old, null, 2));
    addVariable(ws, 'other/part', 'room', { value: 'printer.bed - 10', unit: 'mm', rule: 'The bed, less 10' });
    assert.equal(valueOf(cad, 'other/part', 'room'), 113, "its own printer.json's bed, as before");
  } finally {
    done();
  }
});

test('no command writes a rule set called printer', () => {
  const { ws, cad, done } = workspace();
  try {
    cad.refused(/"printer" names whichever printer/, 'rules', 'draft', 'printer', '--from', 'no-such-sheet.pdf');
    cad.refused(/"printer" names whichever printer/, 'rules', 'draft', 'profile', 'printer');
    assert.equal(fs.existsSync(path.join(ws, 'rules', 'printer.json')), false);
  } finally {
    done();
  }
});

test("cad check reads the project's printer set against its schema, as it reads any set a design names", () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'other', '--printer', 'mk4');
    cad('new', 'other/part');
    cad.findings('check', 'other/part', '--json'); // (copies rules/mk4.json into the workspace)
    const set = own(ws, 'mk4');
    set.rules.fit.kind = 'a guess';
    fs.writeFileSync(path.join(ws, 'rules', 'mk4.json'), JSON.stringify(set, null, 2));
    const findings = cad.findings('check', 'other/part', '--json');
    assert.ok(
      findings.some((x) => x.code === 'schema' && /rules[\\/]mk4\.json/.test(x.text)),
      findings.map((x) => `${x.level} ${x.code} ${x.text}`).join('\n'),
    );
  } finally {
    done();
  }
});

test('refusePrinterAsSetName refuses "printer" as a rule set name with the code rules.name, and lets any other name by', () => {
  assert.throws(() => refusePrinterAsSetName('printer'), { code: 'rules.name' });
  assert.doesNotThrow(() => refusePrinterAsSetName('mk3s'));
});
