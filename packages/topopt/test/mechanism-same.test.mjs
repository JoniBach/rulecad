// A mechanism's run used to end somewhere else for a millionth more volume, or on another machine: the tests' PLA
// inverter moved its output 0.12, 0.35 and 0.70 mm at volumes of 0.29999, 0.3 and 0.300001, and optimised for the
// worst of its three copies 2.54, 2.53 and 4.84 mm, the copy that moved least 1.44, 1.49 and 1.72 mm (issue #651). Two
// things changed. A mechanism takes steps half as long (a move limit of 0.1 in place of 0.2, with the change that
// counts as still halved to match). And a robust run ends only once the travel of the copy that moves least has held
// within 0.1% at every one of its last 10 steps: it used to compare the first of them with the last, and so could stop
// part way up the climb that follows the last sharpening (on Windows, solved by multigrid, with its thin copy at
// 1.55 mm where the other runs brought it to 1.73 to 1.75 mm; on Linux at a volume of 0.300011, at 1.57 mm).
// What a robust run improves, the copy that moves least, agrees: this file holds it within a tenth from run to run, and
// of the figure recorded on Linux, on every machine CI runs. Its travel as made is at least that, and most often the
// same, but about one run in seventeen ends in a layout whose copy as made moves 2.7 to 3.1 mm (the README's "The same
// run on every machine"), so nothing more is held of it. The plain run improves its eroded copy alone, so that copy's
// travel is what agrees; its travel as made still varies, from 0.94 to 1.80 mm, and is held to a floor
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

// The inverter optimised at each of the runs ({ volume, method }), each with the largest change of its last step
// (lastChange). The travels are said too, and how far the run's figure ranged over its last 10 steps, so that a run's
// log shows what each machine gave
function optimised(t, extra, asked) {
  const runs = asked.map(({ volume, method }) => {
    let lastChange = NaN;
    const r = optimise(plaInverter({ ...extra, volume }), { method, onStep: (s) => (lastChange = s.change) });
    return { ...r, lastChange };
  });
  const said = runs
    .map((r, i) => {
      const { travel, copies } = r.mechanism,
        { volume, method } = asked[i];
      return `${travel.toFixed(3)} mm (made thin ${copies.eroded.toFixed(3)}, thick ${copies.dilated.toFixed(3)}) at ${volume}${method ? ` by ${method}` : ''}, ${r.steps} steps, the last 10 within ${(ranged(r) * 100).toFixed(3)}%`;
    })
    .join('; ');
  t.diagnostic(`${process.platform}, node ${process.versions.node}: ${said}`);
  for (const r of runs) assert.equal(r.mechanism.barelyMoves, false, said);
  return { runs, said };
}

// How far a run's figure (history: for a robust mechanism the travel of the copy that moves least) ranged over its
// last 10 steps (the step it ended on and the 10 before it), in mm and as a share of the last
const spread = (r) => {
  const last = r.history.slice(-11);
  return Math.max(...last) - Math.min(...last);
};
const ranged = (r) => spread(r) / Math.abs(r.history.at(-1));

// The figures (mm) held within a tenth of each other, and of the one recorded (the run at 0.3 on Linux)
function agree(figures, recorded, said) {
  assert.ok(Math.max(...figures) <= 1.1 * Math.min(...figures), `more than a tenth apart: ${said}`);
  for (const f of figures)
    assert.ok(Math.abs(f - recorded) <= 0.1 * recorded, `more than a tenth from the ${recorded} mm recorded: ${said}`);
}

// The robust inverter's runs, optimised once for the two tests that read them: at three volumes a hair apart, with its
// equations solved another way (by multigrid the last digits of its sums differ, as another machine's do), and at
// 0.300011, where on Linux the run used to stop part way up its last climb
let robustRuns = null;
const robust = (t) =>
  (robustRuns ??= optimised(t, { robust: true }, [
    { volume: 0.29999 },
    { volume: 0.3 },
    { volume: 0.300001 },
    { volume: 0.3, method: 'mg' },
    { volume: 0.300011 },
  ]));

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

test("a robust mechanism's run does not end part way up a climb: the copy that moves least has held within 0.1% at every one of its last 10 steps", (t) => {
  // That copy's travel falls to nothing when the edges are last sharpened and climbs back in fits and starts. The run
  // used to end when a step's figure matched the one 10 steps before it, whatever it did between: on Linux at 0.300011
  // it stopped at step 243, part way up the climb, the figure 0.85% apart over those steps, and at 0.29999 and by
  // multigrid 0.12% and 0.22% apart. A run can also end because its design has stopped moving (a largest change under
  // 0.005) or its steps have run out (400), and the figure need not have held then: none of these does either
  const { runs, said } = robust(t);
  for (const r of runs) {
    if (r.lastChange < 0.005 || r.steps === 400) continue;
    assert.equal(r.converged, true, said);
    // (summed as the run itself sums it, so that a figure right at 0.1% reads the same here)
    assert.ok(spread(r) <= 1e-3 * Math.abs(r.history.at(-1)), `a run ended with its figure still changing: ${said}`);
  }
  // (and at least one of them did end that way, so the rule above is held by a run)
  assert.ok(
    runs.some((r) => r.lastChange >= 0.005 && r.steps < 400),
    said,
  );
});

test('the robust PLA inverter, for a hair more or less volume or its sums done another way: the copy that moves least moves the same within a tenth', (t) => {
  // What it is optimised for, the worst of its three copies: 1.70, 1.74, 1.74, 1.73 and 1.75 mm on Linux (1.44, 1.49
  // and 1.72 at the first three before a mechanism's steps were halved). Stopped part way up, the last moved 1.57 mm
  // on Linux, more than a tenth from the rest, and on Windows the multigrid run's thin copy 1.55 mm against 1.73 to 1.75
  const { runs, said } = robust(t);
  agree(
    runs.map((r) => Math.min(r.mechanism.travel, r.mechanism.copies.eroded, r.mechanism.copies.dilated)),
    1.74,
    said,
  );
  // Its travel as made is not held to more than that, which the line above holds it to as well: here 1.73 to 1.75 mm,
  // but nothing in the run improves the copy as made once another moves less, and about one volume in seventeen near
  // 0.3 ends in a layout whose copy as made moves 2.7 to 3.1 mm (0.29995: 3.00 mm, its other copies 1.72 and 1.73)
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
