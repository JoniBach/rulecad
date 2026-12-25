// A mechanism's run used to end somewhere else for a millionth more volume, or on another machine: the tests' PLA
// inverter moved its output 0.12, 0.35 and 0.70 mm at volumes of 0.29999, 0.3 and 0.300001, and optimised for the
// worst of its three copies 2.54, 2.53 and 4.84 mm (issue #651). A mechanism now takes steps half as long (a move
// limit of 0.1 in place of 0.2, with the change that counts as still halved to match), and the same runs agree: this
// file holds them within a tenth of each other, and of the figures recorded on Linux, on every machine CI runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise } from '@rulecad/topopt';

// The force inverter in PLA (as in test.mjs): a 40 × 20 mm block 4 mm thick, held at its left corners, pushed to the
// right with 10 N at the middle of its left edge against a spring of 0.268 N/mm; the output, the middle of its right
// edge, should move to the left against a spring as stiff
const plaInverter = (extra = {}) =>
  discretise({
    space: { at: [20, 10], size: [40, 20] },
    cell: 1,
    volume: 0.3,
    filter: 1.5,
    material: { E: 2680, nu: 0.36 },
    thickness: 4,
    supports: [
      { at: [0.5, 0.5], size: [1, 1] },
      { at: [0.5, 19.5], size: [1, 1] },
    ],
    loads: [{ at: [0.5, 10], size: [1, 2], force: [10, 0] }],
    input_spring: 0.268,
    output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 0.268 },
    steps: 400,
    ...extra,
  });

// A volume of 0.3, and a hair either side of it
const VOLUMES = [0.29999, 0.3, 0.300001];

// The output's travel as made at each of the volumes, held within a tenth of each other and of the figure recorded
// (mm, the run at 0.3 on Linux). The figures are said as well, so that a run's log shows what each machine gave
function same(t, extra, recorded) {
  const runs = VOLUMES.map((volume) => optimise(plaInverter({ ...extra, volume }))),
    travels = runs.map((r) => r.mechanism.travel),
    said = VOLUMES.map((v, i) => `${travels[i].toFixed(3)} mm at ${v} (${runs[i].steps} steps)`).join(', ');
  t.diagnostic(`${process.platform}, node ${process.versions.node}: ${said}`);
  for (const r of runs) assert.equal(r.mechanism.barelyMoves, false, said);
  const least = Math.min(...travels),
    most = Math.max(...travels);
  assert.ok(most <= 1.1 * least, `a hair's change in the volume moves the output more than a tenth: ${said}`);
  for (const travel of travels)
    assert.ok(
      Math.abs(travel - recorded) <= 0.1 * recorded,
      `more than a tenth from the ${recorded} mm recorded: ${said}`,
    );
  return runs;
}

test("a mechanism takes steps half as long as the other layouts': a move limit of 0.1, still at a change of 0.005", () => {
  // The first steps of a run go as far as they may: the largest change in a cell's density is the move limit
  // (within a ten-thousandth: the method of moving asymptotes comes up to a bound without quite touching it)
  const changes = (extra, options = {}) => {
    const seen = [];
    const r = optimise(plaInverter({ steps: 6, ...extra }), { ...options, onStep: (s) => seen.push(s.change) });
    return { seen, density: Array.from(r.density) };
  };
  for (const extra of [{}, { robust: true }]) {
    const asIs = changes(extra),
      halved = changes(extra, { move: 0.1, tol: 0.005 }),
      asBefore = changes(extra, { move: 0.2, tol: 0.01 });
    assert.ok(Math.abs(asIs.seen[0] - 0.1) < 1e-4, `the first step moves a cell ${asIs.seen[0]}`);
    assert.deepEqual(asIs.density, halved.density, 'the same run as with 0.1 and 0.005 asked for');
    assert.ok(Math.abs(asBefore.seen[0] - 0.2) < 1e-4, `a move limit asked for is kept: ${asBefore.seen[0]}`);
  }
  // The stiffest layout of the same block (no output) is stepped as before: 0.2
  const stiff = { output: undefined, input_spring: undefined, steps: 3 },
    seen = [];
  optimise(plaInverter(stiff), { onStep: (s) => seen.push(s.change) });
  assert.ok(Math.abs(seen[0] - 0.2) < 1e-4, `the stiffest layout's first step moves a cell ${seen[0]}`);
});

test('the robust PLA inverter moves its output the same for a hair more or less volume: within a tenth, on every machine', (t) => {
  // Optimised for the worst of its three copies: 1.73, 1.74 and 1.74 mm as made (2.54, 2.53 and 4.84 before)
  const runs = same(t, { robust: true }, 1.74);
  // (what it is optimised for, the copy that moves least, agrees as closely: each of the three moves about 1.74 mm)
  const worst = runs.map((r) => Math.min(r.mechanism.travel, r.mechanism.copies.eroded, r.mechanism.copies.dilated));
  assert.ok(Math.max(...worst) <= 1.1 * Math.min(...worst), `the copy that moves least: ${worst.join(', ')} mm`);
});

test('the plain PLA inverter moves its output the same for a hair more or less volume: within a tenth, on every machine', (t) => {
  // Optimised on its eroded copy alone (the default): 1.61, 1.54 and 1.63 mm as made (0.12, 0.35 and 0.70 before)
  same(t, {}, 1.59);
});
