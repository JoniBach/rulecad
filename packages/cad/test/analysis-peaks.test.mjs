// cad's analysis says when a load case's peak stress sits in the cells beside a support or load held at a few points,
// where stress rises without limit as the cells shrink, and gives the peak away from those cells too; and it passes
// on @rulecad/fea's warning (fea.coarse-stress) that the peak is in a member too few cells thick to read stress
// closely (issue #643). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

// A PLA cantilever 100 × 10 × 4 mm (its depth 10 mm in the problem's plane), held at three points at its root, 10 N
// across its tip. Beam theory: F L (h / 2) / (t h³ / 12) = 10 × 100 × 5 / 333.3 = 15.0 MPa at the root's surface.
// Held at three points, the cells beside them read far more (about 27 MPa on 2 mm cells).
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

test('the cantilever held at three points says its peak stress is beside a support, and gives the peak away from it', () => {
  const { ws, cad, done } = workspace();
  try {
    cantilever(ws, { problem: 'beam', cell: 2, min_safety: 3 });
    const found = cad.findings('check', 'opt/bar', '--json'),
      strength = found.find((x) => x.code === 'fea.strength');
    assert.ok(strength, JSON.stringify(found));
    // the cautious peak, the one judged against min_safety, is the one beside the support
    assert.equal(strength.values.beside, 'support', strength.text);
    assert.ok(strength.values.stress > BEAM * 1.3, `the peak beside the support, ${strength.values.stress} MPa`);
    assert.ok(
      Math.abs(strength.values.safety - 35 / strength.values.stress) < 0.01,
      `safety ${strength.values.safety}`,
    );
    assert.equal(strength.level, 'fail', strength.text);
    // away from the cells beside the supports and the load, the peak is within 10% of beam theory's
    const away = strength.values.away;
    assert.ok(away && Math.abs(away.stress / BEAM - 1) <= 0.1, `away from them: ${JSON.stringify(away)}, beam ${BEAM}`);
    assert.equal(away.at.length, 2);
    assert.match(strength.text, /beside a support/);
    assert.match(strength.text, /away from supports and loads: [\d.]+ MPa at \(/);
    assert.match(strength.text, /judged on the peak beside it: [\d.]+× under/);
  } finally {
    done();
  }
});

test('the peak away from the supports and load holds near beam theory as the cells shrink, while the one beside them rises', () => {
  const { ws, cad, done } = workspace();
  try {
    let last = 0;
    for (const cell of [1, 0.5]) {
      cantilever(ws, { problem: 'beam', cell });
      const strength = cad.findings('check', 'opt/bar', '--json').find((x) => x.code === 'fea.strength');
      assert.equal(strength.values.beside, 'support', strength.text);
      assert.ok(strength.values.stress > last, `${cell} mm cells: the peak beside the support rises, ${strength.text}`);
      last = strength.values.stress;
      const away = strength.values.away;
      assert.ok(Math.abs(away.stress / BEAM - 1) <= 0.1, `${cell} mm cells: away ${away.stress} MPa, beam ${BEAM}`);
    }
  } finally {
    done();
  }
});

test("a part whose peak stress is in a member under eight cells through passes on fea's coarse-stress warning, naming the problem and case", () => {
  const { ws, cad, done } = workspace();
  try {
    // 2 mm cells: five through the beam's 10 mm depth
    cantilever(ws, { problem: 'beam', cell: 2 });
    const found = cad.findings('check', 'opt/bar', '--json'),
      coarse = found.filter((x) => x.code === 'fea.coarse-stress');
    assert.equal(coarse.length, 1, JSON.stringify(found.map((x) => x.code)));
    const [w] = coarse;
    assert.equal(w.level, 'warn');
    assert.match(w.text, /^beam down: /);
    assert.equal(w.values.cells, 5);
    assert.deepEqual(w.refs, { problem: 'beam', part: w.refs.part, case: 'down' });
    // where it is, in the problem's own frame: at the root, in its bottom or top row of cells
    assert.ok(w.at[0] < 4 && Math.abs(Math.abs(w.at[1]) - 4) < 0.01, `at ${w.at}`);
  } finally {
    done();
  }
});

test('a beam clamped at both ends and pushed at one point of its top says its peak stress is beside the load', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/opt/problems/beam.json', {
      title: 'Clamped both ends',
      material: 'pla',
      thickness: 4,
      cell: 1,
      volume: 0.9,
      space: { at: [20, 0], size: [40, 10] },
      supports: [
        { at: [0, 0], size: [1, 12] },
        { at: [40, 0], size: [1, 12] },
      ],
      loads: [{ at: [20, 5], r: 0.5, force: [0, -50], case: 'down' }],
    });
    object(
      ws,
      'opt/bar',
      { variables: { long: { value: 40, unit: 'mm', rule: 'Length' } }, analysis: [{ problem: 'beam' }] },
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, 10, 4], center: [v.long / 2, 0, 2] }) }\n",
    );
    write(ws, 'projects/opt/project.json', { name: 'opt', material: 'PLA', objects: ['bar'] });
    const strength = cad.findings('check', 'opt/bar', '--json').find((x) => x.code === 'fea.strength');
    assert.equal(strength.values.beside, 'load', strength.text);
    assert.match(strength.text, /beside the load/);
    // the peak away from the load: on the beam's underside, below it, and lower than the one beside it
    const { away } = strength.values;
    assert.ok(away.stress < strength.values.stress && away.at[1] < 0, JSON.stringify(away));
    assert.match(strength.text, /the safety factor is for the peak beside it: [\d.]+× under/);
  } finally {
    done();
  }
});
