// The bicycle frame example hands its joints on as it says (issue #543): `node bicycle.mjs --write <folder>` writes
// each joint as a problem file, <folder>/problems/<joint>.json, and `cad optimise <project>/<joint>` reads each from a
// project of a workspace and shapes it. Before, the README said each joint was "saved as problems/seat.json" and the
// script only printed their counts. The script also takes steel's figures from the kit's rule set s275, none typed in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, runNode } from '../packages/cad/test/helpers.mjs';
import { schema, validate } from '../packages/cad/lib/schema.mjs';
import { problem } from '../examples/bicycle-frame/bicycle.mjs';

const BICYCLE = fileURLToPath(new URL('../examples/bicycle-frame/bicycle.mjs', import.meta.url));
const s275 = JSON.parse(fs.readFileSync(new URL('../packages/rules/s275.json', import.meta.url), 'utf8')).rules;

test('node bicycle.mjs --write <project> writes each joint as a problem, and cad optimise shapes each', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'bike', '--title', 'A bicycle frame');
    const project = path.join(ws, 'projects', 'bike');
    const said = runNode('the bicycle example, writing its joints', [BICYCLE, '--write', project], { cwd: ws });
    assert.match(said, /Sized: \d+ g of tube, limits met/, 'it prints what it printed before');
    assert.match(said, /npx cad optimise bike\/seat/, 'and says what to run next');
    assert.deepEqual(fs.readdirSync(path.join(project, 'problems')).sort(), ['bb.json', 'head.json', 'seat.json']);
    for (const joint of ['bb', 'seat', 'head']) {
      assert.match(said, new RegExp(`wrote .*problems[\\\\/]${joint}\\.json`), `it says it wrote ${joint}.json`);
      const written = JSON.parse(fs.readFileSync(path.join(project, 'problems', `${joint}.json`), 'utf8'));
      assert.deepEqual(validate(written, schema('problem')), [], `${joint}.json reads as a problem file`);
      assert.equal(written.material, 's275');
      // cad's own reader takes it, and the optimiser shapes the joint for the frame's three cases
      const shaped = cad.json('optimise', `bike/${joint}`, '--json');
      assert.equal(shaped.problem, joint);
      assert.equal(shaped.material, 's275');
      assert.deepEqual([shaped.grid.nx, shaped.grid.ny], [24, 24], 'a flat 24 x 24 cell problem, as the README says');
      assert.ok(shaped.outlines.length > 0, `${joint} has a shape`);
    }
  } finally {
    done();
  }
});

test('a --write with no folder is refused, saying how to run it, before anything is worked out', () => {
  const { ws, done } = workspace();
  try {
    assert.throws(
      () => runNode('a --write with no folder', [BICYCLE, '--write'], { cwd: ws }),
      /usage: node bicycle\.mjs \[--write <folder>\]/,
    );
    assert.deepEqual(fs.readdirSync(ws).sort(), ['node_modules', 'package.json'], 'nothing written where it ran');
  } finally {
    done();
  }
});

test("the script reads steel's strength, density and stiffness from the rule set s275, with none typed in", () => {
  const margin = 2;
  assert.equal(problem.strength, s275.strength.value / margin, 'the yield over the margin of 2');
  assert.equal(problem.density, s275.density.value);
  // none of the set's three figures is written as a number in the script (s275, the set's name, is no figure): a
  // change to the rule set reaches the frame
  const code = fs.readFileSync(BICYCLE, 'utf8');
  assert.match(code, /from '@rulecad\/rules\/s275\.json'/);
  for (const name of ['strength', 'density', 'modulus']) {
    const figure = String(s275[name].value).replace('.', '\\.');
    assert.doesNotMatch(code, new RegExp(`(?<![\\w.])${figure}(?![\\w.])`), `s275's ${name} is not typed in`);
  }
});
