// A mechanism's run used to end somewhere else for a millionth more volume, or on another machine: the tests' PLA
// inverter moved its output 0.12, 0.35 and 0.70 mm at volumes of 0.29999, 0.3 and 0.300001, and optimised for the
// worst of its three copies 2.54, 2.53 and 4.84 mm (issue #651). A mechanism now takes steps half as long (a move
// limit of 0.1 in place of 0.2, with the change that counts as still halved to match). The robust runs agree, and this
// file holds them within a tenth of each other and of the figure recorded on Linux, on every machine CI runs. The plain
// run improves its eroded copy alone, so that copy's travel is what agrees; its travel as made still varies, from 0.94
// to 1.80 mm (the README's "The same run on every machine" says why), and is held to a floor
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

// The inverter optimised at each of the runs ({ volume, method }). The travels as made are said too, so that a run's log
// shows what each machine gave
function optimised(t, extra, asked) {
  const runs = asked.map(({ volume, method }) => optimise(plaInverter({ ...extra, volume }), { method }));
  const said = runs
    .map((r, i) => {
      const { travel, copies } = r.mechanism,
        { volume, method } = asked[i];
      return `${travel.toFixed(3)} mm (made thin ${copies.eroded.toFixed(3)}) at ${volume}${method ? ` by ${method}` : ''}, ${r.steps} steps`;
    })
    .join('; ');
  t.diagnostic(`${process.platform}, node ${process.versions.node}: ${said}`);
  for (const r of runs) assert.equal(r.mechanism.barelyMoves, false, said);
  return { runs, said };
}

// The figures (mm) held within a tenth of each other, and of the one recorded (the run at 0.3 on Linux)
function agree(figures, recorded, said) {
  assert.ok(Math.max(...figures) <= 1.1 * Math.min(...figures), `more than a tenth apart: ${said}`);
  for (const f of figures)
    assert.ok(Math.abs(f - recorded) <= 0.1 * recorded, `more than a tenth from the ${recorded} mm recorded: ${said}`);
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

test('the robust PLA inverter moves its output the same for a hair more or less volume, or its sums done another way: within a tenth, on every machine', (t) => {
  // Optimised for the worst of its three copies: 1.73, 1.74 and 1.74 mm as made (2.54, 2.53 and 4.84 before). Solved by
  // multigrid, the last digits of its sums differ, as another machine's do: 1.73 mm
  const { runs, said } = optimised(t, { robust: true }, [
    { volume: 0.29999 },
    { volume: 0.3 },
    { volume: 0.300001 },
    { volume: 0.3, method: 'mg' },
  ]);
  agree(
    runs.map((r) => r.mechanism.travel),
    1.74,
    said,
  );
  // (what it is optimised for, the copy that moves least, agrees as closely: each of the three moves about 1.74 mm)
  agree(
    runs.map((r) => Math.min(r.mechanism.travel, r.mechanism.copies.eroded, r.mechanism.copies.dilated)),
    1.74,
    said,
  );
});

test('the plain PLA inverter, for a hair more or less volume: the copy it improves moves the same within a tenth, and as made it moves at least 0.8 mm', (t) => {
  // As made: 1.61, 1.54, 1.63 and 1.02 mm (0.12, 0.35 and 0.70 at the first three before). Its eroded copy, the one it
  // improves, 16.5 mm in each
  const { runs, said } = optimised(t, {}, [
    { volume: 0.29999 },
    { volume: 0.3 },
    { volume: 0.300001 },
    { volume: 0.300002 },
  ]);
  agree(
    runs.map((r) => r.mechanism.copies.eroded),
    16.5,
    said,
  );
  for (const r of runs) assert.ok(r.mechanism.travel >= 0.8, `as made it moves less than 0.8 mm: ${said}`);
});
