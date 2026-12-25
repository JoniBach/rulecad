// cad check says how many of a design's variables are bare numbers, typed in with a sentence at most, out of all of
// them (vars.literal, a note, issue #544), so the share can be seen to grow or fall. A variable worked out from a rule
// set or from other variables is not bare, nor is a number that gives its own source. And the example projects whose
// shared figures were moved into rule sets (the arm, the benchmark prints, the mechanisms) stay under half.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace } from './helpers.mjs';
import { literalShare } from '../lib/check.mjs';

const BENCH = fileURLToPath(new URL('../../../examples/bench/projects/', import.meta.url));

test('cad check of a design with two bare numbers and one variable on a rule set says 2 of 3', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'bits', '--title', 'Bits');
    cad('new', 'bits/plate');
    const objects = path.join(ws, 'projects', 'bits', 'objects'),
      file = path.join(objects, 'plate.json'),
      design = JSON.parse(fs.readFileSync(file, 'utf8'));
    design.uses = ['x1c'];
    design.variables = {
      width: { value: 30, unit: 'mm', rule: 'Wide enough to hold' },
      depth: { value: 20, unit: 'mm', rule: 'Deep enough to hold' },
      thick: { value: 'x1c.layer * 15', unit: 'mm', rule: 'Fifteen layers' },
    };
    fs.writeFileSync(file, JSON.stringify(design, null, 2));
    fs.writeFileSync(
      path.join(objects, 'plate.js'),
      "import jscad from '@jscad/modeling'\n" +
        'export const main = (v) => jscad.primitives.cuboid({ size: [v.width, v.depth, v.thick], center: [0, 0, v.thick / 2] })\n',
    );
    const found = cad.json('check', 'bits/plate', '--json').findings.filter((x) => x.code === 'vars.literal');
    assert.equal(found.length, 1);
    assert.equal(found[0].level, 'info', 'a note, never a fault');
    assert.deepEqual(found[0].values, { literal: 2, total: 3 });
    assert.match(found[0].text, /^2 of 3 variables are bare numbers/);
    assert.match(cad('check', 'bits/plate'), /2 of 3 variables are bare numbers/, 'and it is printed');
  } finally {
    done();
  }
});

test('a number with a source of its own, an expression and a name are not bare; no variables, nothing said', () => {
  const [found] = literalShare({
    variables: {
      reach: { value: 18, unit: 'mm', rule: 'As sold', kind: 'spec', source: 'A datasheet' },
      half: { value: 'reach / 2', unit: 'mm', rule: 'Half of it' },
      style: { value: 'plain', choice: ['plain', 'ribbed'], rule: 'Which' },
      wide: { value: 5, unit: 'mm', rule: "The arm's width" },
    },
  });
  assert.deepEqual(found.values, { literal: 1, total: 4 });
  assert.match(found.text, /^1 of 4 variables is a bare number,/);
  assert.equal(
    literalShare({ variables: { half: { value: 'x1c.line / 2' } } })[0].text,
    '0 of 1 variable is a bare number',
  );
  assert.deepEqual(literalShare({ variables: {} }), []);
  assert.deepEqual(literalShare({}), []);
});

test('a sum of numbers alone is still bare: it names no rule set and no other variable', () => {
  const share = (value, more = {}) => literalShare({ variables: { a: { value, ...more } } })[0].values.literal;
  for (const sum of ['1 / 3', '5', ' -(2 + 3) * 4 ', 'max(3, 4)', 'sind(30)']) assert.equal(share(sum), 1, sum);
  for (const worked of ['wide / 3', 'x1c.layer * 15', 'max(wide, 4)', 'pla-prusament.strength_z / 2'])
    assert.equal(share(worked), 0, worked);
  // a name or text that happens to look like a number is no measurement, and a sum with a source says where it is from
  assert.equal(share('20 21 22', { type: 'text' }), 0);
  assert.equal(share('5', { type: 'text' }), 0);
  assert.equal(share('60', { choice: ['60', '65'] }), 0);
  assert.equal(share('25.4 / 2', { source: 'Half an inch' }), 0);
});

test("the arm's, the benchmark prints' and the mechanisms' designs are under half bare numbers", () => {
  for (const project of ['arm', 'benchmarks', 'mechanisms']) {
    const objects = path.join(BENCH, project, 'objects'),
      shares = fs
        .readdirSync(objects)
        .filter((f) => f.endsWith('.json'))
        .flatMap((f) => literalShare(JSON.parse(fs.readFileSync(path.join(objects, f), 'utf8'))))
        .map((x) => x.values);
    const sum = (key) => shares.reduce((t, x) => t + x[key], 0),
      said = `${project}: ${sum('literal')} of ${sum('total')} variables are bare numbers`;
    assert.ok(
      sum('literal') < sum('total') / 2,
      `${said}: put a figure two designs share in examples/bench/rules/, with its kind and source`,
    );
  }
});
