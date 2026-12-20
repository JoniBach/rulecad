// cad's tests of what the screw check reads a part's own material name as (issue #857): the whole name, not its first
// word alone, so a base of 'mild steel' is held to the engagement rule for steel and one of 'aluminium 6061' to the
// rule for aluminium; and a name it cannot read is said, as fasten.material, rather than judged as plastic without a
// word. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';

// A base 20 mm tall with two M3 holes to tap, 9 mm deep, drawn by v.fixings, made of `material`; a bracket 4 mm thick
// on top with clearance holes, of the project's PLA; two M3 cap screws through the bracket into the base
function joint(ws, cad, material) {
  object(
    ws,
    'mn/base',
    { uses: ['x1c'], material },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [40, 20, 20], center: [0, 0, 10] })
  return v.ops.subtract(block, ...[-12, 12].map((x) => v.fixings.hole('M3', { kind: 'tap', depth: 9, at: [x, 0, 20] })))
}
`,
  );
  object(
    ws,
    'mn/bracket',
    { uses: ['x1c'], anchors: { h1: { at: [-12, 0, 4], axis: [0, 0, 1] }, h2: { at: [12, 0, 4], axis: [0, 0, 1] } } },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return v.ops.subtract(cuboid({ size: [40, 20, 4], center: [0, 0, 2] }), ...[-12, 12].map((x) => v.fixings.hole('M3', { depth: 4, at: [x, 0, 4] }))) }
`,
  );
  fs.writeFileSync(
    path.join(ws, 'projects/mn/project.json'),
    JSON.stringify({ name: 'mn', material: 'PLA', objects: ['base', 'bracket'] }),
  );
  const file = path.join(ws, 'projects/mn/assemblies/joint.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({
      title: 'A bracket screwed to a base',
      kind: 'fit',
      items: [
        { id: 'base', object: 'base' },
        { id: 'bracket', object: 'bracket', at: [0, 0, 20] },
      ],
      fasten: [{ screw: 'M3 cap', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'] }],
    }),
  );
  const f = cad.findings('check', 'mn/joint', '--json');
  return {
    engagement: f.filter((x) => x.code === 'fasten.engagement'),
    material: f.filter((x) => x.code === 'fasten.material'),
  };
}

test("fasten: a part's whole material name is read, so mild steel is judged as steel and aluminium 6061 as aluminium", () => {
  const { ws, cad, done } = workspace();
  try {
    // Before, only the first word was read: 'mild' is no material, so the base was judged as plastic (2.5 diameters
    // of thread asked) and nothing said so
    for (const [material, cls, says] of [
      ['mild steel', 'steel', /in mild steel \(a steel\)/],
      ['aluminium 6061', 'aluminium', /in al6061 \(an aluminium\)/],
      ['Stainless steel 304', 'steel', /in ss304 \(a steel\)/],
      ['aluminium-6061', 'aluminium', /in al6061 \(an aluminium\)/],
    ]) {
      const { engagement, material: unknown } = joint(ws, cad, material);
      assert.equal(unknown.length, 0, `${material}: ${unknown.map((x) => x.text).join('; ')}`);
      assert.ok(engagement.length, material);
      for (const e of engagement) {
        assert.match(e.text, new RegExp(`engagement\\.${cls} asks`), `${material}: ${e.text}`);
        assert.match(e.text, says, `${material}: ${e.text}`);
      }
    }
  } finally {
    done();
  }
});

test('fasten: a material name the screw check cannot read is said as unknown, not judged as plastic silently', () => {
  const { ws, cad, done } = workspace();
  try {
    // a name nothing in reads, and one whose words read as two classes (not guessed between)
    for (const material of ['unobtainium', 'aluminium on steel']) {
      const { material: unknown } = joint(ws, cad, material);
      assert.equal(unknown.length, 1, `${material}: said once for the base, whatever its screws`);
      assert.equal(unknown[0].level, 'warn');
      assert.match(unknown[0].text, new RegExp(`base is said to be made of "${material}", which is no material`));
      assert.match(unknown[0].text, /judged as plastic: name a material the kit has \(pla, /);
    }
  } finally {
    done();
  }
});
