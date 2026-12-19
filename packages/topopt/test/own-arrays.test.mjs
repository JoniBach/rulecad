// Every array the model and the optimiser hand out is the caller's to keep (issue #495): no later call changes it.
// Before, physical() gave the model's own array, which the next call overwrote, and each step's densities given to
// onStep were that same array, so a caller that kept them without copying saw every step as the last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, model, optimise, virtualTemperature } from '@rulecad/topopt';

// A short cantilever with a kept pad under its load and a build direction, so every layer of the model is used
const problem = {
  space: { at: [12, 0, 3], size: [24, 6, 6] },
  supports: [{ at: [0.5, 0, 3], size: [1, 6, 6] }],
  keep: [{ at: [22, 0, 5.5], size: [4, 6, 1] }],
  loads: [{ at: [22, 0, 5.5], size: [4, 6, 1], force: [0, 0, -1] }],
  material: { E: 1000, nu: 0.3 },
  cell: 1,
  volume: 0.3,
  overhang: '+z',
  steps: 6,
};

// A design that is neither even nor solid, cell by cell
const design = (spec, cells, seed = 0) =>
  Float64Array.from({ length: cells }, (_, e) =>
    spec.passive[e] ? (spec.passive[e] === 1 ? 1 : 0) : 0.2 + (0.6 * (((e + seed) * 7919) % 97)) / 97,
  );

test('an array the model gave keeps its values through every later call', () => {
  const spec = discretise(problem),
    m = model(spec),
    x = design(spec, m.cells),
    y = design(spec, m.cells, 13);
  const phys = m.physical(x, 2),
    physCopy = Float64Array.from(phys),
    ev = m.evaluate(x, 2),
    kept = { dc: Float64Array.from(ev.dc), dv: Float64Array.from(ev.dv), dpenalty: Float64Array.from(ev.dpenalty) },
    dv = m.volumeGradient(x, 2, 0.3),
    dvCopy = Float64Array.from(dv);
  // Other designs, sharpnesses and thresholds analysed after
  m.physical(y, 8, 0.7);
  m.evaluate(y, 4, { eta: 0.3 });
  m.volumeGradient(y, 1, 0.7);
  assert.deepEqual(phys, physCopy, "physical()'s densities changed under a later call");
  assert.notEqual(m.physical(x, 2), phys, 'each call gives a new array');
  for (const k of Object.keys(kept)) assert.deepEqual(ev[k], kept[k], `evaluate()'s ${k} changed under a later call`);
  assert.deepEqual(dv, dvCopy, "volumeGradient()'s gradient changed under a later call");
});

test("the virtual temperature's temperatures are the caller's: the next call does not change them", () => {
  const size = { nx: 6, ny: 6, nz: 6 },
    vt = virtualTemperature(size),
    a = vt.evaluate(new Float64Array(216).fill(0.3)),
    T = Float64Array.from(a.T);
  vt.evaluate(new Float64Array(216).fill(0.9));
  assert.deepEqual(a.T, T);
});

test("each step's densities given to onStep are the caller's to keep, without copying", () => {
  const spec = discretise(problem),
    kept = [],
    copied = [];
  optimise(spec, {
    onStep: (s) => {
      kept.push(s.density);
      copied.push(Float64Array.from(s.density));
    },
  });
  assert.equal(kept.length, problem.steps);
  kept.forEach((d, k) => assert.deepEqual(d, copied[k], `step ${k + 1}'s densities changed after onStep`));
  assert.notDeepEqual(copied[0], copied.at(-1), 'the steps differ, so the check means something');
});
