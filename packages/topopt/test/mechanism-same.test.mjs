// A mechanism's run used to end somewhere else for a millionth more volume, or on another machine: the tests' PLA
// inverter moved its output 0.12, 0.35 and 0.70 mm at volumes of 0.29999, 0.3 and 0.300001, and optimised for the
// worst of its three copies 2.54, 2.53 and 4.84 mm, the copy that moved least 1.44, 1.49 and 1.72 mm (issue #651). Two
// things changed. A mechanism takes steps half as long (a move limit of 0.1 in place of 0.2, with the change that
// counts as still halved to match). And a robust run ends only once the travel of the copy that moves least has held
// within 0.1% at every one of its last 10 steps: it used to compare the first of them with the last, and so could stop
// part way up the climb that follows the last sharpening (on Windows, solved by multigrid, with its thin copy at
// 1.55 mm where the other runs brought it to 1.73 to 1.75 mm; on Linux at a volume of 0.300011, at 1.57 mm).
// What a robust run improves, the copy that moves least, agrees: this file holds it within a tenth from run to run, and
// of the figure recorded on Linux, on every machine CI runs (it has passed on Linux and Windows; on macOS it had not
// yet run when this was written). Its travel as made is at least that, and most often the
// same, but about one run in seventeen ends in a layout whose copy as made moves 2.7 to 3.1 mm (the README's "The same
// run on every machine"), so nothing more is held of it. The plain run improves its eroded copy alone, so that copy's
// travel is what agrees; its travel as made still varies, from 0.94 to 1.80 mm, and is held to a floor
// A robust run that ends by that rule takes more steps than it did, 241 to 303 over 121 volumes a hair apart, so a
// robust mechanism is given 700 where none are asked for, in place of a flat part's 300: the last two tests here
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise } from '@rulecad/topopt';

// The change in a step under which a mechanism's design counts as still, and the steps each run here is allowed
const STILL = 0.005,
  STEPS = 400;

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
    steps: STEPS,
    ...extra,
  });

// The inverter optimised at each of the runs ({ volume, method }), each with the largest change of its last step
// (lastChange) and the sharpness of the edges at each step (sharpness[k] for step k + 1). The travels are said too,
// how far the run's figure ranged over its last 10 steps and why the run ended, with the machine's system, processor
// and version of Node, so that a run's log shows what each machine gave
function optimised(t, extra, asked) {
  const runs = asked.map(({ volume, method }) => {
    const sharpness = [];
    let lastChange = NaN;
    const r = optimise(plaInverter({ ...extra, volume }), {
      method,
      onStep: (s) => {
        lastChange = s.change;
        sharpness[s.step - 1] = s.beta;
      },
    });
    return { ...r, lastChange, sharpness };
  });
  const said = runs
    .map((r, i) => {
      const { travel, copies } = r.mechanism,
        { volume, method } = asked[i];
      return `${travel.toFixed(3)} mm (made thin ${copies.eroded.toFixed(3)}, thick ${copies.dilated.toFixed(3)}) at ${volume}${method ? ` by ${method}` : ''}, ${r.steps} steps, the last 10 within ${(ranged(r) * 100).toFixed(3)}%, ended ${ENDED[ended(r)]}`;
    })
    .join('; ');
  t.diagnostic(`${process.platform} ${process.arch}, node ${process.versions.node}: ${said}`);
  for (const r of runs) assert.equal(r.mechanism.barelyMoves, false, said);
  return { runs, said };
}

// Why a run ended: its steps ran out, its design stopped moving (a largest change under STILL), or by its figure (for
// a robust run, held over its last 10 steps; for a plain one, matching what it was 10 steps before)
const ENDED = { steps: 'when its steps ran out', still: 'when its design stopped moving', figure: 'by its figure' };
const ended = (r) => (!r.converged ? 'steps' : r.lastChange < STILL ? 'still' : 'figure');

// How far a run's figure (history: for a robust mechanism the travel of the copy that moves least) ranged over the 10
// steps that end at step k (that step and the 10 before it: 11 figures), in mm, and over its last 10 as a share of
// the last
const spreadAt = (r, k) => {
  const those = r.history.slice(k - 11, k);
  return Math.max(...those) - Math.min(...those);
};
const spread = (r) => spreadAt(r, r.history.length);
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
  const { runs, said } = robust(t),
    held = runs.filter((r) => ended(r) === 'figure');
  for (const r of held) {
    // (summed as the run itself sums it, so that a figure right at 0.1% reads the same here)
    assert.ok(spread(r) <= 1e-3 * Math.abs(r.history.at(-1)), `a run ended with its figure still changing: ${said}`);
    // And the run ended at the first step it could: at no earlier step had the figure held so, with the edges at
    // their sharpest for that step and the 10 before it (a rule that asked for 11 steps, or 12, would run on past it)
    const sharpest = Math.max(...r.sharpness);
    for (let k = 11; k < r.steps; k++)
      if (r.sharpness[k - 11] === sharpest)
        assert.ok(
          spreadAt(r, k) > 1e-3 * Math.abs(r.history[k - 1]),
          `a run of ${r.steps} steps went on past step ${k}, where its figure had held: ${said}`,
        );
  }
  // (and at least one of them did end that way, so the rule above is held by a run)
  assert.ok(held.length > 0, said);
});

test('the robust PLA inverter, for a hair more or less volume or its sums done another way: the copy that moves least moves the same within a tenth', (t) => {
  // What it is optimised for, the worst of its three copies: 1.70, 1.74, 1.74, 1.73 and 1.75 mm on Linux (1.44, 1.49
  // and 1.72 at the first three before a mechanism's steps were halved). Stopped part way up, the last moved 1.57 mm
  // on Linux, more than a tenth from the rest, and on Windows the multigrid run's thin copy 1.55 mm against 1.73 to 1.75.
  // A tenth is of the least of the five (the most may be 1.1 times it), and of 1.74 mm (1.57 to 1.91 mm): with the most
  // at 1.75 mm, a run under 1.59 mm fails. How much there is to spare: these five were 2.6% apart at most on the three
  // machines measured (Linux with Node 22 and 24, Windows with Node 24; macOS not yet). Over the 121 volumes from
  // 0.29994 to 0.30006 on Linux the least was 1.635 mm (at 0.29996, one of the layouts whose copy as made moves
  // further) and the next 1.68 mm, 7.3% apart at the widest, 8.9% with the 1.78 mm that conjugate gradients gave. So a
  // machine that gives one of these five the least seen anywhere passes with 3% to spare, and no more than that is
  // known. If this fails on a machine where the test above passes, its runs ended as they should and reached
  // layouts further apart than any seen: read the figures it prints, and say so in issue #651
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

// The steps a problem is given where it asks for none
const given = (problem) => discretise({ ...problem, steps: undefined }).steps;
// The inverter as a slab three cells deep, for a solid's steps (never optimised here: the one run of it took 469 steps)
const slab = {
  space: { at: [20, 10, 3], size: [40, 20, 6] },
  cell: 2,
  volume: 0.3,
  filter: 3,
  material: { E: 2680, nu: 0.36 },
  supports: [
    { at: [1, 1, 3], size: [2, 2, 6] },
    { at: [1, 19, 3], size: [2, 2, 6] },
  ],
  loads: [{ at: [1, 10, 3], size: [2, 4, 6], force: [10, 0, 0] }],
  input_spring: 0.268,
  output: { at: [39, 10, 3], size: [2, 4, 6], direction: [-1, 0, 0], spring: 0.268 },
};

test('a robust mechanism is given 700 steps where none are asked for; every other problem keeps what it had', () => {
  const flat = (extra = {}) => plaInverter({ steps: undefined, ...extra }).steps,
    stiffest = { output: undefined, input_spring: undefined };
  // A robust mechanism: flat or solid, with a stress or strain limit or without (300, and 500 for the solid, before)
  assert.equal(flat({ robust: true }), 700);
  assert.equal(flat({ robust: true, strain: 0.0015 }), 700);
  assert.equal(flat({ robust: true, stress: 4 }), 700);
  assert.equal(given({ ...slab, robust: true }), 700);
  // A mechanism that is not robust, checked against a limit or not, and the stiffest part: as before
  assert.equal(flat(), 300);
  assert.equal(flat({ strain: 0.003 }), 300);
  assert.equal(given(slab), 500);
  assert.equal(flat(stiffest), 300);
  assert.equal(given({ ...slab, ...stiffest }), 500);
  // The lightest layout under a stress limit, robust or not: as before
  assert.equal(flat({ ...stiffest, volume: undefined, stress: 20 }), 1000);
  assert.equal(flat({ ...stiffest, volume: undefined, stress: 20, robust: true }), 1000);
  // Steps asked for are kept, fewer or more
  assert.equal(plaInverter({ robust: true, steps: 250 }).steps, 250);
  assert.equal(plaInverter({ robust: true, steps: 1200 }).steps, 1200);
});

test('a robust mechanism that takes more than 300 steps to settle settles, with no steps asked for', (t) => {
  // The robust inverter at a volume of 0.30003: 303 steps on Linux with Node 24, the most of the 121 volumes from
  // 0.29994 to 0.30006. Given a flat part's 300 its steps ran out three short, with `converged` false; given 700 it
  // ends by its figure. (Another machine's sums may settle it sooner, as Node 22's do, in 298 steps: there this run
  // settled before as well)
  const {
    runs: [r],
    said,
  } = optimised(t, { robust: true, steps: undefined }, [{ volume: 0.30003 }]);
  assert.ok(r.converged, `its steps ran out: ${said}`);
});
