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
  } finally {
    done();
  }
});

test('a check of one part (--part) is kept apart from the whole object', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'demo/pair');
    // two parts side by side: the object's check slices both, a check of one part slices that one alone
    const js = path.join(ws, 'projects/demo/objects/pair.js');
    fs.writeFileSync(
      js,
      fs
        .readFileSync(js, 'utf8')
        .replace(
          /return translate\(([^\n]*)\)\)\s*$/m,
          (m, inner) =>
            `return { left: translate(${inner})), right: translate([v.width * 2, 0, v.height / 2], cuboid({ size: [v.width, v.depth, v.height] })) }`,
        ),
    );
    const whole = JSON.parse(cad('check', 'demo/pair', '--json'));
    assert.deepEqual(
      whole.parts.map((p) => p.name),
      ['left', 'right'],
    );
    assert.equal(printOf(whole), 'print checks: sliced');
    assert.equal(printOf(JSON.parse(cad('check', 'demo/pair', '--json'))), 'print checks: cached');
    const right = JSON.parse(cad('check', 'demo/pair', '--part', 'right', '--json'));
    assert.equal(printOf(right), 'print checks: sliced', "one part's check is not read from the whole object's");
    assert.equal(printOf(JSON.parse(cad('check', 'demo/pair', '--part', 'right', '--json'))), 'print checks: cached');
  } finally {
    done();
  }
});

test('a kept file whose findings are spoiled is checked again, not trusted', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'demo/block');
    const first = JSON.parse(cad('check', 'demo/block', '--json'));
    const dir = path.join(ws, '.cache/print'),
      kept = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    assert.equal(kept.length, 1);
    fs.writeFileSync(path.join(dir, kept[0]), JSON.stringify({ findings: [null, { level: 'pass' }] }));
    const again = JSON.parse(cad('check', 'demo/block', '--json'));
    assert.equal(printOf(again), 'print checks: sliced');
    assert.equal(same(again), same(first));
    assert.equal(printOf(JSON.parse(cad('check', 'demo/block', '--json'))), 'print checks: cached');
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
