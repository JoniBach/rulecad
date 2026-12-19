// Issue #394: a flexure's material is checked once, by materialOf, in every model that judges a strain against its
// limit, and every strain verdict follows one rule (strainVerdict): a pass at a margin of 2 or more, a warning from
// there to the limit, a fail over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as f from '@rulecad/flexures';
import * as core from '../core.mjs'; // (materialOf and strainVerdict are internal: every model calls them)

const pla = f.flexureMaterial({ modulus: 2680, strength: 39, name: 'PLA', density: 1.24 });
const flex = { length: 6, thickness: 0.84, fillet: 0 };

// every model that judges a strain against the material's limit, each with a small design of its own
const two = {
  thickness: 1.2,
  panels: {
    a: [
      [-20, -6],
      [0, -6],
      [0, 6],
      [-20, 6],
    ],
    b: [
      [0, -6],
      [20, -6],
      [20, 6],
      [0, 6],
    ],
  },
  hinges: [
    {
      name: 'fold',
      from: 'a',
      to: 'b',
      at: [
        [0, -6],
        [0, 6],
      ],
      let: { width: 12, bar: 1, slot: 1, bridge: 1.5 },
    },
  ],
};
const xyt = { length: 30, thickness: 1.26, width: 8, gap: 10, pivot: { spoke: 10, thickness: 0.84 } };
const MODELS = {
  fourBarModel: (m) => f.fourBarModel({ ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex }, m),
  sliderCrankModel: (m) =>
    f.sliderCrankModel(
      { crank: 15, coupler: 35, angle: 100, width: 6, flex, guide: { length: 25, thickness: 0.84 } },
      m,
    ),
  bridgeAmplifierModel: (m) => f.bridgeAmplifierModel({ link: 20, angle: 10, width: 6, flex }, m, { input: 0.05 }),
  rhombusAmplifierModel: (m) => f.rhombusAmplifierModel({ link: 25, angle: 30, width: 6, flex }, m, { input: 0.2 }),
  leverAmplifierModel: (m) => f.leverAmplifierModel({ input: 10, output: 50, width: 6, flex }, m, { input: 0.2 }),
  tiltedBistableModel: (m) => f.tiltedBistableModel({ length: 30, angle: 8, thickness: 0.84, width: 6 }, m),
  buckledSwitchModel: (m) => f.buckledSwitchModel({ length: 50, thickness: 0.84, width: 6, squeeze: 0.4 }, m),
  tiltedTristableModel: (m) =>
    f.tiltedTristableModel(
      { outer: { length: 45, angle: 7 }, inner: { length: 32, angle: 7 }, thickness: 0.84, width: 6 },
      m,
    ),
  balancedStripModel: (m) =>
    f.balancedStripModel({ length: 90, thickness: 0.84, width: 6, squeeze: 0.28, base: 12 }, m, { steps: 10 }),
  forceGaugeModel: (m) => f.forceGaugeModel({ length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5 }, m),
  slipClutchModel: (m) => f.slipClutchModel({ radius: 15, thickness: 1.2, width: 6, depth: 1 }, m),
  youngBistableModel: (m) => f.youngBistableModel({ spacing: 46, thickness: 0.84, width: 6 }, m),
  tensuralBistableModel: (m) =>
    f.tensuralBistableModel({ length: 18, spacing: 12, angle: 7, thickness: 0.84, width: 6 }, m),
  splitToothGearModel: (m) => f.splitToothGearModel({ module: 2, teeth: 24, width: 6, bore: 5 }, m),
  gripperJawsModel: (m) =>
    f.gripperJawsModel(
      {
        width: 16,
        leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 0 },
        bar: { inner: 14, width: 5 },
        horn: { reach: 18, open: 65 },
        jaws: { from: 20, to: 30, gap: 1 },
      },
      m,
      { torque: 176.5 },
    ),
  kreslingTubeModel: (m) =>
    f.kreslingTubeModel(
      { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } },
      m,
    ),
  butterflyPivotModel: (m) => f.butterflyPivotModel({ length: 15, thickness: 0.84, width: 8 }, m),
  rollingJointModel: (m) => f.rollingJointModel({ radius: 12, width: 10 }, m),
  xyThetaStageModel: (m) => f.xyThetaStageModel(xyt, m),
  waterbombModel: (m) =>
    f.waterbombModel({ sides: 4, radius: 40, thickness: 1.6, hinge: { flex: 5.2, thickness: 0.4 } }, m),
  foldCheck: (m) => f.foldCheck(two, m, { poses: { up: { fold: 90 } } }),
  lamina: (m) => f.lamina({ height: 6, gap: 0.3, material: m, ground: { shape: [] }, joints: {} }),
};
// these give a strain verdict only when the material has a limit; the rest refuse a material without one
const OPTIONAL = new Set(['butterflyPivotModel', 'rollingJointModel', 'waterbombModel']);

const refused = async (name, m, pattern) => {
  await assert.rejects(
    async () => MODELS[name](m),
    (e) => {
      assert.match(e.message, pattern, `${name}: ${e.message}`);
      assert.ok(e.message.includes(name), `${name} names itself: ${e.message}`);
      return true;
    },
    `${name} refuses ${JSON.stringify(m)}`,
  );
};

test('a strain limit given as a percent is refused by name in every model', async () => {
  for (const name of Object.keys(MODELS))
    await refused(name, { E: 2680, strainLimit: 2 }, /strainLimit is a fraction: 0\.02 for 2%/);
});

test('a modulus given in GPa is refused by name in every model', async () => {
  for (const name of Object.keys(MODELS))
    await refused(name, { E: 2.68, strainLimit: pla.strainLimit }, /E is in MPa: 2680 for PLA, not 2\.68/);
  // and one far out of range, either way
  await refused('fourBarModel', { E: 0.5, strainLimit: 0.3 }, /E is in MPa/);
  await refused('fourBarModel', { E: 2.68e6, strainLimit: 0.01 }, /E is in MPa/);
});

test('a material with no strain limit is refused where the strain would go unchecked, foldCheck and the xy-theta stage among them', async () => {
  for (const name of Object.keys(MODELS)) {
    if (OPTIONAL.has(name) || name === 'lamina') continue;
    await refused(name, { E: 1810, nu: 0.38 }, /needs a strainLimit/);
  }
  // foldCheck says so with a code of its own
  await assert.rejects(f.foldCheck(two, { E: 1810, nu: 0.38 }, { poses: { up: { fold: 90 } } }), {
    code: 'fold.material',
  });
});

test("the kit's own materials pass: PLA, PETG and TPU from their rule sets, and the rubber's flex_strain up to the same cap", () => {
  const rules = (n) => JSON.parse(fs.readFileSync(new URL(`../../rules/${n}.json`, import.meta.url), 'utf8')).rules;
  for (const n of ['pla', 'petg', 'abs', 'asa', 'pa_cf', 'tpu', 'ss304', 'ti64', 'al6061']) {
    const r = rules(n);
    const m = f.flexureMaterial({
      modulus: r.modulus.value,
      strength: r.strength.value,
      ...(r.flex_strain ? { flex_strain: r.flex_strain.value } : {}),
    });
    // (given back as the models read it: the same values, the modulus spelt both ways, issue #493)
    assert.deepEqual(core.materialOf(n, m), { ...m, modulus: m.E }, `${n} passes`);
  }
  // flexureMaterial and materialOf agree on the cap: what one makes the other takes, and both refuse past it
  assert.ok(core.materialOf('tpu', f.flexureMaterial({ modulus: 9.2, strength: 29.6, flex_strain: 0.49 })));
  assert.throws(() => f.flexureMaterial({ modulus: 9.2, strength: 29.6, flex_strain: 0.5 }), /under 0\.5/);
  assert.throws(() => core.materialOf('x', { E: 9.2, strainLimit: 0.5 }), /strainLimit is a fraction/);
  // TPU through the models that take a rubber
  const tpuR = rules('tpu'),
    tpu = f.flexureMaterial({
      modulus: tpuR.modulus.value,
      strength: tpuR.strength.value,
      flex_strain: tpuR.flex_strain.value,
    });
  assert.ok(MODELS.kreslingTubeModel(tpu).findings.length);
  assert.ok(MODELS.waterbombModel(tpu).findings.length);
});

test('foldCheck gives a strain verdict: a LET hinge folded 90° in PETG fails fold.strain', async () => {
  const petg = { ...f.flexureMaterial({ modulus: 1810, strength: 34 }), nu: 0.38 };
  const c = await MODELS.foldCheck(petg);
  const st = c.findings.find((x) => x.code === 'fold.strain');
  assert.equal(st.level, 'fail');
  assert.ok(!c.ok);
});

test("the xy-theta stage: a travel past its limit fails flexure.strain, one well within passes, and none given warns that it isn't checked", () => {
  const free = f.xyThetaStageModel(xyt, pla);
  const tr = free.travel(pla.strainLimit),
    at = (k) =>
      f.xyThetaStageModel(xyt, pla, { travel: [k * tr.x, 0, 0] }).findings.find((x) => x.code === 'flexure.strain');
  assert.equal(at(1.2).level, 'fail');
  assert.equal(at(0.7).level, 'warn');
  assert.equal(at(0.4).level, 'pass');
  const turned = f.xyThetaStageModel(xyt, pla, { travel: [0, 0, (1.2 * tr.angle * 180) / Math.PI] });
  assert.equal(turned.findings.find((x) => x.code === 'flexure.strain').level, 'fail', 'turned past its limit');
  assert.equal(free.findings.find((x) => x.code === 'flexure.strain').level, 'warn');
  assert.throws(() => f.xyThetaStageModel(xyt, pla, { travel: [1, 2] }), /travel is how far the hub goes/);
});

test('one margin rule: at margins 2.5, 1.5 and 0.9 every model passes, warns and fails its strain', async () => {
  // Each model's strain at its design does not hang on the limit (the travel and input given, where the default would
  // follow the limit), so the limit is set to the strain times the margin. The force gauge is left out for its time
  // (it solves its whole scale): its verdict is the same strainVerdict
  const fixed = {
    fourBarModel: (m) =>
      f.fourBarModel({ ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex }, m, { travel: 5 }),
    sliderCrankModel: (m) =>
      f.sliderCrankModel(
        { crank: 15, coupler: 35, angle: 100, width: 6, flex, guide: { length: 25, thickness: 0.84 } },
        m,
        { travel: 5 },
      ),
    bridgeAmplifierModel: MODELS.bridgeAmplifierModel,
    leverAmplifierModel: MODELS.leverAmplifierModel,
    tiltedBistableModel: (m) =>
      f.tiltedBistableModel({ length: 30, angle: 8, thickness: 0.84, width: 6 }, m, { steps: 10 }),
    slipClutchModel: MODELS.slipClutchModel,
    splitToothGearModel: MODELS.splitToothGearModel,
    butterflyPivotModel: MODELS.butterflyPivotModel,
    rollingJointModel: MODELS.rollingJointModel,
    xyThetaStageModel: (m) => f.xyThetaStageModel(xyt, m, { travel: [2, 1, 3] }),
    kreslingTubeModel: (m) =>
      f.kreslingTubeModel(
        { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } },
        { ...m, E: 9.2 },
      ),
  };
  const strainOf = (r) => r.findings.find((x) => x.code === 'flexure.strain');
  const levels = {};
  for (const [name, run] of Object.entries(fixed)) {
    const base = name === 'kreslingTubeModel' ? { E: 9.2, strainLimit: 0.25 } : pla;
    const e = strainOf(run(base)).values?.strain ?? strainOf(run(base)).strain;
    assert.ok(e > 0, `${name}: a strain to judge`);
    levels[name] = [2.5, 1.5, 0.9].map((k) => strainOf(run({ ...base, strainLimit: e * k })).level);
  }
  for (const [name, got] of Object.entries(levels)) assert.deepEqual(got, ['pass', 'warn', 'fail'], name);
});

test('strainVerdict: pass at a margin of 2 or more, warn from 1 to 2, fail over the limit', () => {
  assert.equal(core.strainVerdict(0.005, 0.01).level, 'pass');
  assert.equal(core.strainVerdict(0.0051, 0.01).level, 'warn');
  assert.equal(core.strainVerdict(0.01, 0.01).level, 'warn');
  assert.equal(core.strainVerdict(0.0101, 0.01).level, 'fail');
  assert.equal(core.strainVerdict(0, 0.01).level, 'pass');
  assert.match(core.strainVerdict(0.004, 0.01).says, /within the limit of 1% \(2\.5 times\)/);
});

// Review: the sheet, cell, lattice and developable models, their findings, printable and the models that check their
// material through need() refuse the same wrong units, and their strain verdicts follow the same rule
const petg = f.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' });
const printer = { line: 0.42, layer: 0.2, wall_min: 0.84 };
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
const MORE = {
  curvedCellModel: (m) => f.curvedCellModel({ length: 60, rise: 3, thickness: 0.84, width: 6 }, m, { steps: 10 }),
  neckHingeModel: (m) => f.neckHingeModel({ neck: 0.84, radius: 0.84, depth: 2 }, m),
  rotatingSquaresModel: (m) => f.rotatingSquaresModel(sheet, m),
  latticeBlockModel: (m) => f.latticeBlockModel(block, m),
  tubeFourBarModel: (m) => f.tubeFourBarModel(tube, m),
  coneFourBarModel: (m) => f.coneFourBarModel(cone, m),
  xyStageModel: (m) => f.xyStageModel({ length: 30, thickness: 1.26, width: 8, gap: 10 }, m),
  kirigamiFindings: (m) =>
    f.kirigamiFindings({ ...sheet, stretch: 0.4 }, printer, m, f.rotatingSquaresModel(sheet, petg)),
  latticeFindings: (m) => f.latticeFindings({ ...block, travel: 1 }, printer, m, f.latticeBlockModel(block, petg)),
  tubeFourBarFindings: (m) => f.tubeFourBarFindings({ ...tube, turn: 5 }, printer, m, f.tubeFourBarModel(tube, petg)),
  printable: (m) =>
    f.printable({ thickness: 0.84, width: 6, travel: 1 }, printer, m, f.leafModel({ ...flex, width: 6 }, petg)),
};

test('the sheet, cell, lattice and developable models, their findings and printable refuse the same wrong units', () => {
  for (const [name, run] of Object.entries(MORE)) {
    assert.throws(() => run({ E: 1810, strainLimit: 2 }), /strainLimit is a fraction: 0\.02 for 2%/, name);
    assert.throws(() => run({ E: 1.81, strainLimit: petg.strainLimit }), /E is in MPa: 2680 for PLA, not 2\.68/, name);
    assert.doesNotThrow(() => run(petg), name);
  }
  // the findings read only the limit: a material given without E is still taken
  assert.doesNotThrow(() => MORE.latticeFindings({ strainLimit: 0.0125, name: 'PETG' }));
});

test('a soft plastic in MPa is taken, a metal or a plastic in GPa refused, and a strain not worked out fails', () => {
  // a polythene: 200 MPa, its limit 3.3%; steel in GPa: 210 with 0.3%; PLA in GPa: 2.68 with 0.97%
  const pe = f.flexureMaterial({ modulus: 200, strength: 10, name: 'LDPE' });
  assert.deepEqual(core.materialOf('pe', pe), { ...pe, modulus: pe.E });
  assert.throws(
    () => core.materialOf('steel', { E: 210, strainLimit: 0.003 }),
    /E is in MPa.*a metal's modulus in GPa/,
  );
  assert.throws(() => core.materialOf('pla', { E: 2.68, strainLimit: 0.0097 }), /a plastic's modulus in GPa/);
  assert.equal(core.strainVerdict(NaN, 0.01).level, 'fail');
  assert.equal(core.strainVerdict(Infinity, 0.01).level, 'fail');
});

test('the one margin rule reaches the curved cell; the checks of a given travel keep pass or fail at the limit', async () => {
  const run = (lim) =>
    f
      .curvedCellModel({ length: 60, rise: 3, thickness: 0.84, width: 6 }, { ...petg, strainLimit: lim }, { steps: 10 })
      .findings.find((x) => x.code === 'flexure.strain');
  const e = run(0.4).values.strain;
  assert.ok(e > 0, 'a strain to judge');
  assert.deepEqual(
    [2.5, 1.5, 0.9].map((k) => run(e * k).level),
    ['pass', 'warn', 'fail'],
  );
  // a lattice pressed to two thirds of its limit: the check of a travel the design gives passes, as printable's does
  const m = f.latticeBlockModel(block, petg),
    at = m.travel(petg.strainLimit / 1.5),
    lat = f.latticeFindings({ ...block, travel: at }, printer, petg, m).find((x) => x.code === 'lattice.strain');
  assert.equal(lat.level, 'pass');
});
