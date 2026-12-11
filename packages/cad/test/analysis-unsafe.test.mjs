// An analysed part whose safety factor is under 1 (its peak stress over its plastic's strength, or its fatigue
// strength) is predicted to break, and cad check warns of it even when the object asks for no least factor
// (min_safety), or for one under 1 that lets it pass; with a factor of 1 or more and no min_safety, fea.strength stays
// information (issue #750). The seeded defect is test/defects/fea-strength. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

// A PLA plate 100 × 10 × 4 mm (its depth 10 mm in the problem's plane), held along its whole root and pushed across
// its tip. Beam theory: F L (h / 2) / (t h³ / 12) = F × 100 × 5 / 333.3 = 1.5 F MPa at the root's surface, against
// PLA's 35 MPa across its layers (pla.strength_z).
function plate(
  ws,
  force,
  supports = [{ at: [0, 0], size: [1, 12] }],
  analysis = { problem: 'beam' },
  material = 'pla',
) {
  write(ws, 'projects/opt/problems/beam.json', {
    title: 'Plate',
    material,
    thickness: 4,
    cell: 1,
    volume: 0.9,
    space: { at: [50, 0], size: [100, 10] },
    supports,
    loads: [{ at: [100, 0], size: [2, 12], force: [0, -force], case: 'down' }],
  });
  object(
    ws,
    'opt/bar',
    {
      variables: {
        long: { value: 100, unit: 'mm', rule: 'Length' },
        deep: { value: 10, unit: 'mm', rule: 'Depth' },
        thick: { value: 4, unit: 'mm', rule: 'Thickness' },
      },
      analysis: [analysis],
    },
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, v.deep, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }\n",
  );
  write(ws, 'projects/opt/project.json', { name: 'opt', material: 'PLA', objects: ['bar'] });
}

const strengthOf = (cad) => cad.findings('check', 'opt/bar', '--json').find((x) => x.code === 'fea.strength');

test('a plate with no min_safety whose peak stress is over its strength warns that it is predicted to break', () => {
  const { ws, cad, done } = workspace();
  try {
    // 30 N: about 45 MPa at the root by beam theory, 0.78 times PLA's 35
    plate(ws, 30);
    const strength = strengthOf(cad);
    assert.ok(strength, 'a strength finding');
    assert.ok(strength.values.safety < 1, `safety ${strength.values.safety}`);
    assert.equal(strength.level, 'warn', strength.text);
    assert.match(strength.text, /predicted to break/i);
    assert.match(strength.text, /min_safety/);
  } finally {
    done();
  }
});

test('the same plate at 1.5 times under its strength, with no min_safety, stays information', () => {
  const { ws, cad, done } = workspace();
  try {
    // the force that puts its peak at 35 / 1.5 MPa: read off the 30 N run, as stress grows with the force
    plate(ws, 30);
    const first = strengthOf(cad).values.stress;
    plate(ws, (30 * 35) / 1.5 / first);
    const strength = strengthOf(cad);
    assert.ok(Math.abs(strength.values.safety - 1.5) < 0.02, `safety ${strength.values.safety}`);
    assert.equal(strength.level, 'info', strength.text);
    assert.doesNotMatch(strength.text, /predicted to break/i);
  } finally {
    done();
  }
});

test('a peak over the strength beside a support held at a few points warns on the peak beside it, saying so', () => {
  const { ws, cad, done } = workspace();
  try {
    // held at three points at its root: the cells beside them read well over beam theory, the peak away from them near
    // it. 20 N: away from them about 30 MPa, under the 35, but beside them over it
    plate(ws, 20, [
      { at: [0, -5], r: 0.5 },
      { at: [0, 5], r: 0.5 },
      { at: [0, 0], r: 0.5 },
    ]);
    const strength = strengthOf(cad);
    assert.equal(strength.values.beside, 'support', strength.text);
    assert.ok(strength.values.safety < 1, `safety ${strength.values.safety}`);
    assert.ok(strength.values.away.stress < 35, `away ${JSON.stringify(strength.values.away)}`);
    assert.equal(strength.level, 'warn', strength.text);
    assert.match(strength.text, /judged on the peak beside it/);
  } finally {
    done();
  }
});

test('with min_safety given, a factor under 1 still fails, as before', () => {
  const { ws, cad, done } = workspace();
  try {
    plate(ws, 30, undefined, { problem: 'beam', min_safety: 1.5 });
    const strength = strengthOf(cad);
    assert.equal(strength.level, 'fail', strength.text);
  } finally {
    done();
  }
});

test('a min_safety under 1 that lets a part that breaks pass still warns that it is predicted to break', () => {
  const { ws, cad, done } = workspace();
  try {
    // 30 N: about 0.78 times PLA's strength, over a min_safety of 0.5
    plate(ws, 30, undefined, { problem: 'beam', min_safety: 0.5 });
    const strength = strengthOf(cad);
    assert.ok(strength.values.safety < 1 && strength.values.safety >= 0.5, `safety ${strength.values.safety}`);
    assert.equal(strength.level, 'warn', strength.text);
    assert.match(strength.text, /predicted to break/i);
    assert.match(strength.text, /min_safety of 1 or more/);
  } finally {
    done();
  }
});

test('a part under its strength but over its fatigue strength, with no min_safety, warns that it breaks in time', () => {
  const { ws, cad, done } = workspace();
  try {
    // aluminium 6061: strength 276 MPa, fatigue strength 96.5. 100 N: about 150 MPa at the root, under the one, over
    // the other
    plate(ws, 100, undefined, { problem: 'beam' }, 'al6061');
    const strength = strengthOf(cad);
    assert.ok(strength.values.safety >= 1, `safety ${strength.values.safety}`);
    assert.ok(strength.values.fatigue < 1, `fatigue ${strength.values.fatigue}`);
    assert.equal(strength.level, 'warn', strength.text);
    assert.match(strength.text, /over its fatigue strength/);
  } finally {
    done();
  }
});
