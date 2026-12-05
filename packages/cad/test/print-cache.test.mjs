// printcheck's findings are kept by the build and the printer (issue #514): a second check of a part that has not
// changed reads them back instead of slicing it again, and a changed printer value slices it again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const printOf = (j) => j.refs?.print;
// the findings as a reader sees them (without the run's own timing, should a finding carry one)
const same = (j) => JSON.stringify(j.findings);

test('a second check of an unchanged part reads its print findings back; a changed printer value slices again', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'demo/block');
    const first = JSON.parse(cad('check', 'demo/block', '--json'));
    assert.equal(printOf(first), 'print checks: sliced');
    const second = JSON.parse(cad('check', 'demo/block', '--json'));
    assert.equal(printOf(second), 'print checks: cached', 'the slicer is not run again for an unchanged part');
    assert.equal(same(second), same(first), 'the kept findings are the findings');
    assert.ok(second.findings.some((f) => f.code === 'print.islands'));

    // the printer's overhang limit changed in the workspace's own copy of its rule set: sliced again
    const rules = path.join(ws, 'rules'),
      printer = fs.readdirSync(rules).find((f) => f === 'x1c.json');
    assert.ok(printer, `the workspace has its printer's rule set (rules/: ${fs.readdirSync(rules).join(', ')})`);
    const file = path.join(rules, printer),
      set = JSON.parse(fs.readFileSync(file, 'utf8'));
    set.rules.overhang.value = set.rules.overhang.value - 5;
    fs.writeFileSync(file, `${JSON.stringify(set, null, 2)}\n`);
    const third = JSON.parse(cad('check', 'demo/block', '--json'));
    assert.equal(printOf(third), 'print checks: sliced', 'a changed printer value runs the slicer');
    assert.equal(printOf(JSON.parse(cad('check', 'demo/block', '--json'))), 'print checks: cached');

    // a check of one part (--part) is kept apart from the whole part's
    const parted = JSON.parse(cad('check', 'demo/block', '--part', first.parts[0].name, '--json'));
    assert.ok(['print checks: sliced', 'print checks: cached'].includes(printOf(parted)));
  } finally {
    done();
  }
});

test('CAD_NO_CACHE slices every time', () => {
  const { cad, done } = workspace();
  try {
    cad('new', 'demo/block');
    const fresh = cad.with({ env: { CAD_NO_CACHE: '1' } });
    assert.equal(printOf(JSON.parse(fresh('check', 'demo/block', '--json'))), 'print checks: sliced');
    assert.equal(printOf(JSON.parse(fresh('check', 'demo/block', '--json'))), 'print checks: sliced');
  } finally {
    done();
  }
});
