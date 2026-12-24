// Issue #396: every printable check in @rulecad/flexures refuses a printer figure that is not a number worked out (the
// X1C's wall_min is the rule 'line * 2' in its rule set, which once came through as a warning on 0.71 lines, and an
// empty printer as 'NaN lines'); the kirigami neck's strain is the converged mesh's; and the sums the tests pin are
// pinned by a second method, not the code's own formula restated.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '@rulecad/flexures';
import { absClose, firstByCode } from '../../../test/assert.mjs';

const pla = f.flexureMaterial({ modulus: 2680, strength: 39, name: 'PLA', density: 1.24 });
const petg = f.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 });
const x1c = { line: 0.42, layer: 0.2, wall_min: 0.84 };
const ruled = { line: 0.42, layer: 0.2, wall_min: 'line * 2' };

const sheet = { pitch: 10, neck: 0.84, slot: 1.68, depth: 2, across: 6, rows: 6 };
const block = { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 };
const tube = { radius: 20, wall: 2.5, height: 20, joints: [210, 150, 30, -30], hinge: { flex: 8, thickness: 0.84 } };
const cone = {
  radius: 26,
  angle: 20,
  wall: 2.5,
  height: 20,
  joints: [200, 140, 60, -20],
  hinge: { flex: 7, thickness: 0.84 },
};
const gear = { module: 2, teeth: 24, width: 6, bore: 5 };

// each printable check, handed a printer; and the refusal code it gives
const CHECKS = {
  printable: [(p) => f.printable({ length: 40, thickness: 0.3, width: 8, travel: 5 }, p), 'flexure.printer'],
  kirigamiFindings: [(p) => f.kirigamiFindings(sheet, p), 'kirigami.printer'],
  latticeFindings: [(p) => f.latticeFindings(block, p), 'lattice.printer'],
  tubeFourBarFindings: [(p) => f.tubeFourBarFindings(tube, p), 'developable.printer'],
  coneFourBarFindings: [(p) => f.coneFourBarFindings(cone, p), 'developable.printer'],
  splitToothGearModel: [(p) => f.splitToothGearModel(gear, pla, { printer: p }), 'gear.printer'],
};

test("a flexure 0.3 mm thick with the X1C's wall_min still written as its rule is refused by name, where it once passed as a warning", () => {
  // the review's case: 0.71 lines warned; worked out (0.84 mm) it fails as too thin
  const refused = () => f.printable({ length: 40, thickness: 0.3, width: 8, travel: 5 }, ruled, pla);
  assert.throws(refused, (e) => e.code === 'flexure.printer' && /wall_min is a number in mm/.test(e.message));
  assert.throws(refused, /resolve the rule set first/);
  const worked = f.printable({ length: 40, thickness: 0.3, width: 8, travel: 5 }, x1c, pla);
  assert.equal(firstByCode(worked, 'flexure.thin').level, 'fail');
  assert.match(firstByCode(worked, 'flexure.thin').text, /under 2 lines of 0\.42 mm: too thin to print/);
  // with no wall_min, two lines: the same verdict
  assert.equal(
    firstByCode(f.printable({ thickness: 0.3, width: 8 }, { line: 0.42, layer: 0.2 }), 'flexure.thin').level,
    'fail',
  );
});

test('every printable check in flexures refuses a printer figure that is not a number, and an empty printer, by name', () => {
  for (const [name, [run, code]] of Object.entries(CHECKS)) {
    assert.throws(
      () => run(ruled),
      (e) => e.code === code && e.message.includes(name) && /wall_min is a number in mm/.test(e.message),
      `${name}: wall_min 'line * 2'`,
    );
    assert.throws(
      () => run({}),
      (e) => e.code === code && /line is a number in mm \(got nothing\)/.test(e.message),
      `${name}: an empty printer`,
    );
    assert.throws(
      () => run({ line: { value: 0.42 }, layer: 0.2 }),
      (e) => e.code === code && /hand in the rule's value, not the rule/.test(e.message),
      `${name}: a rule handed in whole`,
    );
    assert.throws(
      () => run({ line: 0.42, layer: 0 }),
      (e) => e.code === code,
      `${name}: a layer of 0`,
    );
    assert.throws(
      () => run({ ...x1c, wall_min: NaN }),
      (e) => e.code === code,
      `${name}: a wall_min of NaN`,
    );
    assert.doesNotThrow(() => run(x1c), `${name}: the X1C's values worked out`);
  }
  // the gear's own gap, and the cone's overhang, are numbers too where given
  assert.throws(() => CHECKS.splitToothGearModel[0]({ ...x1c, gap: 'fit' }), {
    code: 'gear.printer',
    message: /gap is a number in mm/,
  });
  assert.throws(() => CHECKS.coneFourBarFindings[0]({ ...x1c, overhang: '45' }), {
    code: 'developable.printer',
    message: /overhang is a number in degrees/,
  });
});

test('a lamina refuses a printer figure still written as a rule before it builds anything', async () => {
  const spec = { height: 6, gap: 0.3, material: petg, printer: ruled };
  await assert.rejects(
    async () => f.lamina(spec),
    (e) => e.code === 'lamina.printer' && /wall_min is a number in mm/.test(e.message),
  );
  await assert.rejects(
    async () => f.lamina({ ...spec, printer: { ...x1c, fit: '0.2' } }),
    (e) => e.code === 'lamina.printer' && /fit is a number in mm/.test(e.message),
  );
});

test("the kirigami neck's peak strain is the converged mesh's: the table matches a fresh solve at h 0.025 within 0.5%", () => {
  // The finite elements at rho 1: 0.2747, 0.2881, 0.2967 and 0.2991 a radian on cells of 0.1, 0.05, 0.04 and 0.025 of
  // the neck, so a table made at 0.04 read about 1% low. Re-solved here at 0.025 (the quickest row, rho 0.5, where the
  // coarser grid read lowest)
  const fresh = f.neckFE(0.5, 0.025),
    m = f.neckHingeModel({ neck: 1, radius: 0.5, depth: 1 }, { E: 1 });
  absClose(m.strain(1) / fresh.strain, 1, 0.005, 'strain a radian, the table against a fresh solve');
  // the stiffness had already converged at 0.04: within 1% of the finer grid
  absClose(m.stiffness / fresh.stiffness, 1, 0.012, 'stiffness over E b w²');
});

test("rotating squares: the sheet's modulus and stiffness are pinned by the squares' energy, worked numerically, not by the code's closed forms", () => {
  // The bench sheet: pitch 10, necks 0.84 (r 0.84), 2 thick, 6 by 6, in PETG. A second method: each neck turns twice as
  // far as its squares, so a cell (one square, two necks) stores 2 × ½ K (2 Δα)² as the squares turn Δα from α0, while
  // its side grows from s (cos α0 + sin α0) to s (cos α + sin α). The modulus is the second derivative of that energy
  // over the cell's volume against the strain, read here by finite differences rather than from Grima and Evans' formula
  const m = f.rotatingSquaresModel(sheet, petg),
    K = f.neckHingeModel({ neck: 0.84, radius: 0.84, depth: 2 }, petg).stiffness,
    s = m.side,
    a0 = (m.rest * Math.PI) / 180,
    b = sheet.depth,
    side = (a) => s * (Math.cos(a) + Math.sin(a)),
    L0 = side(a0);
  absClose(L0, sheet.pitch, 1e-9, 'the cell is the pitch at rest');
  const cell = (da) => 2 * 0.5 * K * (2 * da) ** 2; // N·mm
  const E = [1e-4, 2e-4].map((da) => {
    const e = side(a0 + da) / L0 - 1;
    return (2 * cell(da)) / (e * e * L0 * L0 * b); // U = ½ E ε² V
  });
  absClose(E[0] / E[1], 1, 1e-3, 'the finite differences have settled');
  absClose(m.E / E[0], 1, 1e-3, "the model's modulus against the energy's");
  // The sheet as drawn, pulled by its sides: 60 necks each turning 2 Δα, its width 6 s (cos α + sin α). Its stiffness
  // is d²U / dX² at rest, here by a central difference on the energy against the width
  const U = (da) => 60 * 0.5 * K * (2 * da) ** 2,
    X = (da) => 6 * side(a0 + da),
    h = 1e-4,
    dX = (X(h) - X(-h)) / 2,
    k = (U(h) - 2 * U(0) + U(-h)) / (dX * dX);
  absClose(m.stiffness / k, 1, 1e-3, "the model's stiffness against the energy's");
  // and the model's own force curve, read near rest, is the same
  absClose(m.at(1e-4).force / 1e-4 / k, 1, 2e-3, 'the force curve near rest');
});

test('a guided leaf: the beam solver it is shaped by agrees with the published guided-beam stiffness, 12 E I / L³', () => {
  // A second method for the curve solver behind shapeCurve: a straight leaf 40 long, 1 thick, 10 wide, its tip held
  // square and moved 1 mm across (Roark, a beam fixed at one end and guided at the other): F = 12 E I δ / L³ with
  // I = w t³ / 12, so 1810 × 10 / 64000 = 0.28281 N, and its peak strain 3 t δ / L² = 0.001875
  const leaf = {
    points: [
      [0, 0],
      [10, 0],
      [20, 0],
      [30, 0],
      [40, 0],
    ],
    thickness: [1, 1, 1, 1, 1],
    start: 0,
    end: 0,
    smooth: 3,
    width: 10,
    moves: 'y',
  };
  const r = f.curveSolver(leaf, { E: 1810, strainLimit: 0.0125 }).solve(1, 0.25, 1e-9);
  assert.ok(r.converged);
  absClose(r.force / ((1810 * 10) / 40 ** 3), 1, 0.005, 'the force against 12 E I δ / L³');
  absClose(r.strain / 0.001875, 1, 0.005, 'the peak strain against 3 t δ / L²');
});

const job = {
  root: [0, 0],
  tip: [40, 0],
  start: 0,
  end: 0,
  guess: [
    [10, 0],
    [20, 0],
    [30, 0],
  ],
  region: { lo: [-1, -0.8], hi: [41, 0.8] },
  thickness: [1, 1],
  moves: 'y',
  travel: 1,
  energy: 1,
  width: [1, 80],
  material: { E: 1810, strainLimit: 0.0125 },
  starts: 2,
  runs: 1,
  smooth: 3,
};

test('shapeCurve refuses a job it cannot search, by name, before any search', () => {
  const bad = [
    [{ ...job, root: [0] }, /root is a point \[x, y\]/],
    [{ ...job, tip: [40, NaN] }, /tip is a point \[x, y\]/],
    [{ ...job, region: undefined }, /region is the room it stays in/],
    [{ ...job, region: { lo: [41, -0.8], hi: [-1, 0.8] } }, /region's hi is above its lo/],
    [{ ...job, gap: 1 }, /room for the gap of 1 mm/],
    [{ ...job, gap: -1 }, /gap is 0 mm or more/],
    [{ ...job, thickness: [2, 1] }, /thickness is \[least, most\]/],
    [{ ...job, thickness: 1 }, /thickness is \[least, most\]/],
    [{ ...job, travel: 0 }, /travel is how far the tip moves/],
    [{ ...job, travel: '1' }, /travel is how far the tip moves/],
    [{ ...job, energy: -1 }, /energy is what it stores/],
    [{ ...job, width: [20, 4] }, /width is the print's height/],
    [{ ...job, width: 0 }, /width is the print's height/],
    [{ ...job, moves: 'z' }, /moves is 'x', 'y' or 'turn'/],
    [{ ...job, moves: 'turn' }, /needs about/],
    [{ ...job, start: 'up' }, /start is an angle/],
    [{ ...job, margin: 1.5 }, /margin is the share of the strain limit/],
    [{ ...job, guess: [[10]] }, /guess is the points between the ends/],
    [{ ...job, evaluations: 2.5 }, /evaluations is a whole number, 1 or more/],
    [{ ...job, runs: 0 }, /runs is a whole number, 1 or more/],
    [{ ...job, material: { E: 1810 } }, /needs a strainLimit/],
    [{ ...job, material: { E: 1810, strainLimit: 1.25 } }, /strainLimit is a fraction/],
  ];
  for (const [input, words] of bad)
    assert.throws(
      () => f.shapeCurve({ evaluations: 10, ...input }),
      (e) => e.code === 'curve.job' && words.test(e.message),
      JSON.stringify(input?.material ?? input),
    );
  assert.throws(
    () => f.shapeCurve(null),
    (e) => e.code === 'curve.job' && /a job is \{ root, tip/.test(e.message),
  );
});

test('shapeCurve converges on a known curve: a straight guided leaf, sized to the published 12 E I / L³', () => {
  // Kept to a room 1.6 mm tall, the only leaf that fits is straight: 40 long and 1 thick, its tip guided 1 mm across.
  // Per mm of width it stores ½ (E t³ / L³) δ² = ½ × 1810 / 64000 = 0.0141406 mJ, so the 1 mJ asked takes a width of
  // 70.718 mm, at a strain of 3 t δ / L² = 0.001875
  const hand = 1 / (0.5 * (1810 / 40 ** 3));
  absClose(hand, 70.718, 1e-3, 'the width by hand');
  const few = f.shapeCurve({ ...job, evaluations: 40 }),
    more = f.shapeCurve({ ...job, evaluations: 120 });
  for (const r of [few, more]) {
    assert.ok(r.ok, r.why.join('; '));
    absClose(r.width / hand, 1, 0.005, `width after ${r.evaluations} evaluations`);
    absClose(r.strain / 0.001875, 1, 0.005, `strain after ${r.evaluations} evaluations`);
    absClose(r.energy, 1, 1e-6, 'it stores what was asked');
    for (const [, y] of r.params.points) assert.ok(Math.abs(y) < 0.3, `it stays straight (a point at y ${y})`);
  }
  assert.ok(more.score <= few.score + 1e-9, `more evaluations do no worse: ${more.score} against ${few.score}`);
});
