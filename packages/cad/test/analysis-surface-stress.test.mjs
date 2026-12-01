// cad's analysis reads a part's strength from the stress at its surface (@rulecad/fea's analyse().surface), not at its
// cells' centres, half a cell inside, which read a bending part's stress 10 to 30% low (issue #369). The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

// A PLA cantilever 100 × 10 × 4 mm (its depth 10 mm in the problem's plane), held at its root, 10 N across its tip.
// Beam theory: M c / I = F L (h / 2) / (t h³ / 12) = 10 × 100 × 5 / 333.3 = 15.0 MPa at the root's surface, so against
// PLA's 35 MPa across its layers (pla.strength_z, the weaker of its two) its safety factor is 2.33, under the 3 asked.
// (Before PLA's set gave its strength across the layers it was read at 39 MPa, 2.6.)
const L = 100,
  F = 10,
  BEAM = (F * L * 5) / ((4 * 10 ** 3) / 12);
function cantilever(ws, analysis) {
  write(ws, 'projects/opt/problems/beam.json', {
    title: 'Cantilever',
    material: 'pla',
    thickness: 4,
    cell: 1,
    volume: 0.9,
    space: { at: [L / 2, 0], size: [L, 10] },
    supports: [
      { at: [0, -5], r: 0.5 },
      { at: [0, 5], r: 0.5 },
      { at: [0, 0], r: 0.5 },
    ],
    loads: [{ at: [L, 0], r: 1, force: [0, -F], case: 'down' }],
  });
  object(
    ws,
    'opt/bar',
    {
      variables: {
        long: { value: L, unit: 'mm', rule: 'Length' },
        deep: { value: 10, unit: 'mm', rule: 'Depth' },
        thick: { value: 4, unit: 'mm', rule: 'Thickness' },
      },
      analysis: [analysis],
    },
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, v.deep, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }\n",
  );
  write(ws, 'projects/opt/project.json', { name: 'opt', material: 'PLA', objects: ['bar'] });
}

test('a PLA cantilever beam theory puts at 2.33 times under its strength fails min_safety 3 on 2 mm cells, five through its depth', () => {
  const { ws, cad, done } = workspace();
  try {
    cantilever(ws, { problem: 'beam', cell: 2, min_safety: 3 });
    const found = cad.findings('check', 'opt/bar', '--json'),
      strength = found.find((x) => x.code === 'fea.strength');
    // (the cells' centres read 12.7 MPa here, 3.08 times under, and passed)
    assert.equal(strength.level, 'fail', strength.text);
    assert.ok(
      strength.values.stress >= BEAM * 0.95,
      `the peak stress ${strength.values.stress} MPa is at least beam theory's ${BEAM} MPa, less 5%`,
    );
    assert.ok(strength.values.safety < 3, `safety ${strength.values.safety}`);
    // read against PLA's strength across its layers, 35 MPa (issue #386), not the 39 along them
    assert.ok(
      Math.abs(strength.values.safety - 35 / strength.values.stress) < 0.01,
      `safety ${strength.values.safety}`,
    );
    assert.match(strength.text, /under pla's strength across its layers/);
    // the check of the check: on cells a quarter bigger, the stiffness and the peak stress both settle
    const settled = found.find((x) => x.code === 'fea.settled');
    assert.equal(typeof settled.values.stress, 'number');
    assert.match(settled.text, /peak stress [+-][\d.]+%/);
  } finally {
    done();
  }
});

test('fea.settled judges the peak stress as well as the stiffness when min_safety is given', async () => {
  const { settledFinding } = await import('../lib/optimise.mjs');
  const change = (stiffness, stress) => ({ stiffness, stress, cell: 2.5 });
  // the stiffness settled, the stress not: with no min_safety only the stiffness is judged, as before
  assert.equal(settledFinding('beam', 'down', change(0.01, 0.12), false).level, 'pass');
  const loose = settledFinding('beam', 'down', change(0.01, 0.12), true);
  assert.equal(loose.level, 'warn', 'a peak stress that moves 12% has not settled');
  assert.match(loose.text, /peak stress \+12%.*not settled/);
  assert.equal(settledFinding('beam', 'down', change(0.01, -0.03), true).level, 'pass');
  assert.equal(
    settledFinding('beam', 'down', change(0.08, 0.01), true).level,
    'warn',
    'nor has a stiffness that moves 8%',
  );
  assert.deepEqual(Object.keys(loose.values).sort(), ['cell', 'stiffness', 'stress']);
});
