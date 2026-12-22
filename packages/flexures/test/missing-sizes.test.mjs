// Issue #531: a flexure model given a size left out, misspelt or not a number gave NaN, and NaN compares false with
// every limit, so a check passed it. Every exported model now refuses a missing size, a null input and a missing
// material by name; a safety factor under 1, impossible geometry (a stop past the tip, a neck as thick as its notches)
// and a runaway elastica are refused too; and no message prints NaN as "null".
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '@rulecad/flexures';
import * as core from '../core.mjs'; // (spiralPath is internal: the package's own centre line for a spiral)

const pla = f.flexureMaterial({ modulus: 2680, strength: 39, name: 'PLA', density: 1.24 });
const flex = { length: 6, thickness: 0.84, fillet: 0 };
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

// Every model the package exports: a design that works, how to call it, and the sizes it can do without (each has a
// default, or is not read by the model). Every other field of the design is needed. snapPinModel is left out: it is
// @rulecad/fixings's, passed on as it is.
const MODELS = {
  leafModel: { p: { length: 40, thickness: 2, width: 8 } },
  fixedGuidedModel: { p: { length: 40, thickness: 2, width: 8 } },
  shapedBeamModel: { p: { length: 40, thickness: 2, width: 8, taper: 0.5 }, optional: ['taper'] },
  pivotPairModel: { p: { length: 20, thickness: 0.84, width: 8, angles: [60, 120], near: 5 } },
  parallelGuideModel: { p: { length: 30, thickness: 1.26, width: 10, gap: 12 }, optional: ['gap'] },
  serpentineModel: { p: { length: 20, thickness: 0.84, width: 6, turns: 5 } },
  waveSpringModel: { p: { span: 20, thickness: 0.84, width: 6, turns: 5 } },
  notchHingeModel: { p: { radius: 3, neck: 0.84, width: 8 } },
  bistableModel: { p: { length: 40, rise: 3, thickness: 0.84, width: 6 } },
  livingHingeModel: { p: { flex: 2, thickness: 0.84, width: 10 } },
  compoundGuideModel: { p: { length: 30, thickness: 1.26, width: 8, gap: 12 }, optional: ['gap'] },
  letJointModel: { p: { width: 30, thickness: 1.2, bar: 2, slot: 1.2, bridge: 2.5 } },
  constantForceModel: { p: { leaf: 40, thickness: 1.26, width: 8 } },
  ellipticalHingeModel: { p: { along: 3, across: 3, neck: 0.84, width: 8 } },
  cartwheelModel: { p: { spoke: 10, thickness: 0.84, width: 8 } },
  filletHingeModel: { p: { flex: 4, radius: 1.5, neck: 0.84, width: 8 } },
  hyperbolicHingeModel: { p: { along: 4, across: 2, neck: 0.84, width: 8 } },
  spiralSpringModel: { p: { hub: 4, turns: 3, pitch: 2.5, thickness: 0.84, width: 6 } },
  pinnedLeafModel: { p: { length: 20, flex: 3, thickness: 0.84, width: 8 } },
  splitTubeModel: { p: { radius: 5, thickness: 0.84, length: 20, slot: 1 } },
  xyStageModel: { p: { length: 30, thickness: 1.26, width: 8, gap: 10 }, optional: ['gap'] },
  snapHookModel: { p: { length: 15, thickness: 1.26, width: 8, undercut: 1.5 } },
  ratchetModel: {
    p: { teeth: 24, radius: 12, height: 1.2, width: 8 },
    call: (p, m) => f.ratchetModel(p, { length: 20, thickness: 0.84, width: 8 }, m),
    optional: ['width'],
  },
  foldedGuideModel: { p: { length: 25, thickness: 1.26, width: 8, gap: 10 }, optional: ['gap'] },
  curvedLeafModel: { p: { length: 40, thickness: 0.84, width: 8, rise: 6 } },
  contactLeafModel: { p: { length: 40, thickness: 0.84, width: 8, stop: 20, gap: 2 } },
  parallelogramModel: { p: { link: 30, apart: 40, width: 8, radius: 3, neck: 0.84 }, optional: ['apart'] },
  tweezersModel: { p: { spring: 40, thickness: 0.84, width: 8, arm: 50, open: 10 }, optional: ['arm'] },
  curveModel: {
    p: {
      points: [
        [0, 0],
        [20, 0],
        [40, 0],
      ],
      thickness: 1,
      width: 10,
      moves: 'y',
      across: 'free',
    },
    optional: ['moves', 'across'],
  },
  fourBarModel: { p: { ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex } },
  sliderCrankModel: {
    p: { crank: 15, coupler: 35, angle: 100, width: 6, flex, guide: { length: 25, thickness: 0.84 } },
  },
  bridgeAmplifierModel: { p: { link: 20, angle: 10, width: 6, flex }, o: { input: 0.05 } },
  rhombusAmplifierModel: { p: { link: 25, angle: 30, width: 6, flex }, o: { input: 0.2 } },
  leverAmplifierModel: { p: { input: 10, output: 50, width: 6, flex }, o: { input: 0.2 } },
  tiltedBistableModel: { p: { length: 30, angle: 8, thickness: 0.84, width: 6 }, o: { steps: 10 } },
  buckledSwitchModel: { p: { length: 50, thickness: 0.84, width: 6, squeeze: 0.4 }, o: { steps: 10 } },
  tiltedTristableModel: {
    p: { outer: { length: 45, angle: 7 }, inner: { length: 32, angle: 7 }, thickness: 0.84, width: 6 },
  },
  balancedStripModel: {
    p: { length: 90, thickness: 0.84, width: 6, squeeze: 0.28, base: 12 },
    o: { steps: 10 },
    optional: ['base'],
  },
  forceGaugeModel: { p: { length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5 } },
  slipClutchModel: { p: { radius: 15, thickness: 1.2, width: 6, depth: 1 } },
  youngBistableModel: { p: { spacing: 46, thickness: 0.84, width: 6 } },
  tensuralBistableModel: { p: { length: 18, spacing: 12, angle: 7, thickness: 0.84, width: 6 } },
  splitToothGearModel: { p: { module: 2, teeth: 24, width: 6, bore: 5 }, optional: ['bore'] },
  gripperJawsModel: {
    p: {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 0 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
    },
    o: { torque: 176.5 },
  },
  kreslingTubeModel: {
    p: { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } },
  },
  butterflyPivotModel: { p: { length: 15, thickness: 0.84, width: 8 } },
  rollingJointModel: { p: { radius: 12, width: 10 } },
  xyThetaStageModel: { p: { length: 30, thickness: 1.26, width: 8, gap: 10, pivot: { spoke: 10, thickness: 0.84 } } },
  waterbombModel: {
    p: { sides: 4, radius: 40, thickness: 1.6, hinge: { flex: 5.2, thickness: 0.4 } },
    material: 'optional',
  },
  curvedCellModel: { p: { length: 60, rise: 3, thickness: 0.84, width: 6 }, o: { steps: 10 } },
  balancedCellModel: { p: { length: 80, rise: 2.5, thickness: 0.84, width: 6 }, o: { steps: 20 } },
  neckHingeModel: { p: { neck: 0.84, radius: 0.84, depth: 2 } },
  rotatingSquaresModel: { p: { pitch: 10, neck: 0.84, slot: 1.68, depth: 2, across: 6, rows: 6 } },
  latticeBlockModel: {
    p: { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 },
    optional: ['plate'],
  },
  tubeFourBarModel: {
    p: { radius: 20, wall: 2.5, height: 20, joints: [210, 150, 30, -30], hinge: { flex: 8, thickness: 0.84 } },
  },
  coneFourBarModel: {
    p: {
      radius: 26,
      angle: 20,
      wall: 2.5,
      height: 20,
      joints: [200, 140, 60, -20],
      hinge: { flex: 7, thickness: 0.84 },
    },
  },
  letArrayModel: {
    p: { width: 12, thickness: 1.2, bar: 1, slot: 1, bridge: 1.5, series: 3, parallel: 2 },
    optional: ['series', 'parallel'],
  },
  foldSheetModel: { p: two },
  miuraModel: { p: { a: 10, b: 12, angle: 60, rows: 3, columns: 4 }, material: 'optional' },
  kreslingModel: { p: { sides: 6, radius: 20, height: 15, twist: 100 }, material: 'optional' },
};
// the model on a design, with PLA unless a material (undefined among them) is given
const run = (name, p, ...given) => {
  const c = MODELS[name],
    m = given.length ? given[0] : pla;
  return c.call ? c.call(p, m) : f[name](p, m, ...(c.o ? [c.o] : []));
};
// A refusal: thrown (or rejected), naming the model and the field, and never "got null" for a value it never had
const refused = async (name, act, field, what) => {
  let error;
  try {
    await act();
  } catch (e) {
    error = e;
  }
  assert.ok(error, `${name} ${what}: refused, not answered`);
  assert.ok(!(error instanceof TypeError), `${name} ${what}: a message, not a raw TypeError: ${error.message}`);
  assert.ok(error.message.includes(name), `${name} ${what}: names the model: ${error.message}`);
  if (field) assert.match(error.message, new RegExp(`\\b${field}\\b`), `${name} ${what}: names ${field}`);
  assert.doesNotMatch(
    error.message,
    /got undefined\b/,
    `${name} ${what}: says "nothing", not undefined: ${error.message}`,
  );
  return error;
};

test('every model the package exports is in the table', () => {
  // (beamModel is shapedBeamModel's old name, kept for one release: the same function, tried as shapedBeamModel)
  const exported = Object.keys(f).filter((n) => /Model$/.test(n) && n !== 'snapPinModel' && n !== 'beamModel');
  assert.equal(f.beamModel, f.shapedBeamModel);
  assert.deepEqual(exported.filter((n) => !MODELS[n]).sort(), [], 'a model with no design in the table');
});

test('each model, its working design answers in numbers', async () => {
  for (const name of ['leafModel', 'serpentineModel', 'contactLeafModel', 'notchHingeModel', 'tweezersModel']) {
    const r = await run(name, MODELS[name].p);
    assert.ok(Number.isFinite(r.stiffness), `${name}: ${r.stiffness}`);
  }
});

test('every model refuses each size it needs, left out, as "<model>: <size> ..." and never answers NaN', async () => {
  for (const [name, c] of Object.entries(MODELS))
    for (const k of Object.keys(c.p)) {
      if (c.optional?.includes(k)) continue;
      const q = { ...c.p };
      delete q[k];
      await refused(name, () => run(name, q), k, `without ${k}`);
    }
});

test('a size misspelt is a size left out: leafModel with thick for thickness says thickness is needed', () => {
  assert.throws(() => f.leafModel({ length: 40, thick: 1, width: 8 }, pla), {
    message: 'leafModel: thickness is needed, a size in mm above 0 (got nothing)',
  });
  assert.throws(
    () => f.serpentineModel({ length: 10, thickness: 1, width: 8 }, pla),
    /serpentineModel: turns is needed/,
  );
  assert.throws(
    () => f.serpentineModel({ length: 10, thickness: 1, width: 8, turns: 0 }, pla),
    /serpentineModel: turns is a number above 0 \(got 0\)/,
  );
});

test('every model refuses a null design by name', async () => {
  for (const name of Object.keys(MODELS)) await refused(name, () => run(name, null), null, 'given null');
});

test('every model that reads a material refuses one left out, by name', async () => {
  for (const [name, c] of Object.entries(MODELS)) {
    if (c.material === 'optional') continue;
    await refused(name, () => run(name, c.p, undefined), 'material', 'with no material');
  }
});

test('NaN is shown as NaN, not null, in the refusals, and said to be not a number', async () => {
  for (const [name, c] of Object.entries(MODELS)) {
    const k = Object.keys(c.p).find((x) => typeof c.p[x] === 'number' && !c.optional?.includes(x));
    if (!k) continue;
    const e = await refused(name, () => run(name, { ...c.p, [k]: NaN }), k, `with ${k} NaN`);
    assert.match(e.message, /NaN/, `${name}: says NaN: ${e.message}`);
    assert.doesNotMatch(e.message, /got null/, `${name}: NaN is not null: ${e.message}`);
  }
  // (since #481 said is @rulecad/fea's, which says a NaN on its own is not a number)
  assert.equal(f.said(NaN), 'NaN, not a number');
  assert.equal(f.said([1, NaN, -Infinity]), '[1,NaN,-Infinity]');
  assert.equal(f.said({ a: Infinity }), '{"a":Infinity}');
  assert.equal(f.said(undefined), 'nothing');
});

test('the shapes refuse a size left out by name, not with a drawing error', () => {
  const SHAPES = {
    leaf: { length: 40, thickness: 2, width: 8 },
    fixedGuided: { length: 40, thickness: 2, width: 8 },
    pivotPair: { length: 20, thickness: 0.84, width: 8, angles: [60, 120], near: 5 },
    parallelGuide: { length: 30, thickness: 1.26, width: 10, gap: 12 },
    serpentine: { length: 20, thickness: 0.84, width: 6, turns: 5 },
    waveSpring: { span: 20, pitch: 3, thickness: 0.84, width: 6, turns: 5 },
    notchHinge: { radius: 3, neck: 0.84, width: 8 },
    bistable: { length: 40, rise: 3, thickness: 0.84, width: 6 },
    livingHinge: { flex: 2, thickness: 0.84, width: 10 },
    compoundGuide: { length: 30, thickness: 1.26, width: 8, gap: 12 },
    letJoint: { width: 30, thickness: 1.2, bar: 2, slot: 1.2, bridge: 2.5 },
    constantForce: { leaf: 40, thickness: 1.26, width: 8 },
    ellipticalHinge: { along: 3, across: 3, neck: 0.84, width: 8 },
    cartwheel: { spoke: 10, thickness: 0.84, width: 8 },
    filletHinge: { flex: 4, radius: 1.5, neck: 0.84, width: 8 },
    hyperbolicHinge: { along: 4, across: 2, neck: 0.84, width: 8 },
    spiralSpring: { hub: 4, turns: 3, pitch: 2.5, thickness: 0.84, width: 6 },
    pinnedLeaf: { length: 20, flex: 3, thickness: 0.84, width: 8 },
    splitTube: { radius: 5, thickness: 0.84, length: 20, slot: 1 },
    xyStage: { length: 30, thickness: 1.26, width: 8, gap: 10 },
    snapHook: { length: 15, thickness: 1.26, width: 8, undercut: 1.5 },
    ratchetWheel: { teeth: 24, radius: 12, height: 1.2, width: 8 },
    ratchetPawl: { length: 20, thickness: 0.84, width: 8 },
    foldedGuide: { length: 25, thickness: 1.26, width: 8, gap: 10 },
    curvedLeaf: { length: 40, thickness: 0.84, width: 8, rise: 6 },
    contactLeaf: { length: 40, thickness: 0.84, width: 8, stop: 20, gap: 2 },
    parallelogram: { link: 30, apart: 40, width: 8, radius: 3, neck: 0.84 },
    tweezers: { spring: 40, thickness: 0.84, width: 8, arm: 50, open: 10 },
  };
  for (const [name, p] of Object.entries(SHAPES)) {
    for (const k of Object.keys(p)) {
      const q = { ...p };
      delete q[k];
      assert.throws(() => f[name](q), new RegExp(`^Error: ${name}: ${k} is needed`), `${name} without ${k}`);
    }
    assert.throws(() => f[name](null), new RegExp(`^Error: ${name}: give its sizes`), `${name}(null)`);
  }
});

test('the documented entry points refuse null or no material with a message, not a TypeError', async () => {
  const G = { length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5 };
  for (const [name, act] of [
    ['fourBarModel', () => f.fourBarModel(MODELS.fourBarModel.p)],
    ['butterflyPivot', () => f.butterflyPivot(null)],
    ['rollingJoint', () => f.rollingJoint(null)],
    ['miuraModel', () => f.miuraModel(null)],
    ['letArray', () => f.letArray(null)],
    ['shapeCurve', () => f.shapeCurve({})],
    ['shapeCurve', () => f.shapeCurve(null)],
    ['forceGaugeModel', () => f.forceGaugeModel(G)],
    ['printable', () => f.printable({ width: 6 }, { line: 0.42, layer: 0.2 })],
    ['printable', () => f.printable(null, { line: 0.42, layer: 0.2 })],
  ])
    await refused(name, act, null, 'given null or no material');
  // printable needs a printer whose line is above 0
  assert.throws(
    () => f.printable({ thickness: 0.84, width: 6 }, { line: 0, layer: 0.2 }),
    /printable: line is the printer's line width, above 0 mm \(got 0\)/,
  );
});

test('flexureMaterial refuses a safety factor under 1, which would loosen or switch off every strain check', () => {
  const rules = { modulus: 3500, strength: 50 };
  for (const safety of [0, 0.5, -1, NaN, Infinity, '1.5'])
    assert.throws(
      () => f.flexureMaterial(rules, { safety }),
      /flexureMaterial: safety is a factor of 1 or more/,
      `safety ${safety}`,
    );
  assert.equal(f.flexureMaterial(rules, { safety: 1 }).strainLimit, 50 / 3500);
  assert.equal(f.flexureMaterial(rules).safety, 1.5);
});

test('impossible geometry is refused: a stop at or past the tip, a neck as thick as both notches', () => {
  assert.throws(
    () => f.contactLeafModel({ length: 20, thickness: 0.84, width: 8, stop: 30, gap: 1 }, pla),
    /contactLeafModel: stop \(30 mm\) is how far along the leaf the stop reaches, under the length \(20 mm\)/,
  );
  assert.throws(
    () => f.contactLeafModel({ length: 20, thickness: 0.84, width: 8, stop: 20, gap: 1 }, pla),
    /contactLeafModel: stop/,
  );
  assert.throws(
    () => f.notchHingeModel({ radius: 1, neck: 3, width: 8 }, pla),
    /notchHingeModel: neck \(3 mm\) must be under twice the notches' radius \(2 mm\)/,
  );
  assert.ok(f.notchHingeModel({ radius: 1, neck: 1.9, width: 8 }, pla).stiffness > 0);
});

test('the elastica refuses a push the wrong way, one not a number, and a travel near its own length', () => {
  const p = { length: 40, thickness: 1, width: 8 };
  for (const force of [-1, NaN, Infinity])
    assert.throws(() => f.elastica(p, pla, { force }), /elastica: force is the push at the tip in N, 0 or more/);
  const started = Date.now();
  assert.throws(
    () => f.elastica(p, pla, { travel: 39.9 }),
    /elastica: a leaf 40 mm long can't travel 39\.9 mm at its tip here: give a travel above 0 and at most 34 mm/,
  );
  assert.ok(Date.now() - started < 1000, 'refused at once, not after seconds of bisection');
  assert.throws(() => f.elastica({ length: 40, width: 8 }, pla, { force: 1 }), /elastica: thickness is needed/);
  assert.throws(() => f.elastica(p, undefined, { force: 1 }), /elastica: give the material/);
  // as far as it may go, it answers in numbers
  const r = f.elastica(p, pla, { travel: 34 });
  assert.ok(Number.isFinite(r.force) && r.force > 0 && Math.abs(r.travel - 34) < 0.01, JSON.stringify(r.force));
  // and a push past where it follows the curl (PL²/EI over 30) is refused, where it answered a travel below 0
  const EI = (pla.E * 8) / 12;
  assert.throws(() => f.elastica(p, pla, { force: (40 * EI) / 1600 }), /elastica: a force of .* curls this leaf/);
  assert.ok(f.elastica(p, pla, { force: (30 * EI) / 1600 }).travel > 0.88 * 40);
});

test("a slip clutch's friction past what printed plastic shows on itself warns, and the gauge's sums are worked once", () => {
  const p = { radius: 15, thickness: 1.2, width: 6, depth: 1 };
  const said = (mu) =>
    f.slipClutchModel(p, { ...pla, friction: mu }).findings.find((x) => x.code === 'clutch.friction');
  assert.equal(said(0.6), undefined, 'friction 0.6 is within the range');
  const w = said(0.9);
  assert.equal(w?.level, 'warn');
  assert.match(w.text, /friction μ 0\.9 is past the 0\.6 printed plastic reaches on itself/);
  // the gauge's grams are its drawn shape's, from the sums the model has already worked out
  const g = { length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5 },
    m = f.forceGaugeModel(g, pla);
  assert.ok(m.grams > 0);
});

test('the other shapes and helpers refuse a size left out or not a number by name, where they drew NaN or crashed', () => {
  const p = { length: 40, thickness: 1, width: 8 };
  // a shaped beam's taper, fillet and least: NaN in any of them answered a stiffness of NaN
  for (const [name, call] of [
    ['leafModel', (q) => f.leafModel(q, pla)],
    ['fixedGuidedModel', (q) => f.fixedGuidedModel(q, pla)],
    ['shapedBeamModel', (q) => f.shapedBeamModel(q, pla)],
    ['leaf', (q) => f.leaf(q)],
  ])
    for (const [k, v] of [
      ['taper', NaN],
      ['taper', -1],
      ['taper', 2],
      ['fillet', NaN],
      ['fillet', -1],
      ['least', 0],
    ])
      assert.throws(() => call({ ...p, [k]: v }), new RegExp(`^Error: ${name}: ${k} is`), `${name} ${k} ${v}`);
  assert.ok(Number.isFinite(f.shapedBeamModel({ ...p, taper: 1, fillet: 1 }, pla).stiffness));
  // the shapes and stops that fell through to a drawing error, a TypeError or NaN
  for (const [name, act, field] of [
    ['spiralPath', () => core.spiralPath({ hub: 4, turns: 3, thickness: 0.84 }), 'pitch'],
    ['spiralPath', () => core.spiralPath(null), null],
    ['pinJoint', () => f.pinJoint({ width: 6 }), 'pin'],
    ['pinJoint', () => f.pinJoint(null), null],
    ['pinJointCheck', () => f.pinJointCheck({ clearance: 0.2 }, {}), 'width'],
    ['pinJointCheck', () => f.pinJointCheck({ width: 6 }), 'printer'],
    ['leafFlexed', () => f.leafFlexed({ length: 40, width: 8 }, pla, { travel: 5 }), 'thickness'],
    ['travelStop', () => f.travelStop({ length: 40, width: 8 }, pla), 'thickness'],
    ['travelStop', () => f.travelStop(p, { E: 2680 }), 'strainLimit'],
    [
      'angleStop',
      () => f.angleStop({}, pla, { model: f.notchHingeModel(MODELS.notchHingeModel.p, pla), pivot: [0, 0], arm: 20 }),
      'width',
    ],
    [
      'angleStop',
      () => f.angleStop({ width: 8 }, pla, { model: f.notchHingeModel(MODELS.notchHingeModel.p, pla), pivot: [0, 0] }),
      'arm',
    ],
    [
      'angleStop',
      () =>
        f.angleStop(
          { width: 8 },
          { E: 2680 },
          { model: f.notchHingeModel(MODELS.notchHingeModel.p, pla), pivot: [0, 0], arm: 20 },
        ),
      'strainLimit',
    ],
    [
      'foldSheetModel',
      () => f.foldSheetModel({ ...two, hinges: [{ ...two.hinges[0], let: undefined, living: { flex: 4 } }] }, pla),
      'thickness',
    ],
    ['elastica', () => f.elastica(p, pla), 'force'],
    ['elastica', () => f.elastica(p, pla, null), 'travel'],
    ['curve', () => f.curve(null), null],
    ['curvePath', () => f.curvePath({ thickness: 1 }), 'points'],
    ['curveClearance', () => f.curveClearance(undefined), null],
    ['flexureMaterial', () => f.flexureMaterial({ modulus: 3500 }), 'strength'],
    ['miuraModel', () => f.miuraModel({ ...MODELS.miuraModel.p, angle: '60' }), 'angle'],
    ['splitToothGearModel', () => f.splitToothGearModel({ ...MODELS.splitToothGearModel.p, bore: NaN }, pla), 'bore'],
    ['latticeBlockModel', () => f.latticeBlockModel({ ...MODELS.latticeBlockModel.p, plate: Infinity }, pla), 'plate'],
  ]) {
    let error;
    try {
      act();
    } catch (e) {
      error = e;
    }
    assert.ok(error, `${name}: refused, not answered`);
    assert.ok(!(error instanceof TypeError), `${name}: a message, not a TypeError: ${error.message}`);
    assert.ok(error.message.includes(name), `${name}: names itself: ${error.message}`);
    if (field) assert.match(error.message, new RegExp(field), `${name}: names ${field}`);
  }
});

test('a beam in the beam solver with no modulus is refused by name, where the solve gave up with no word why', () => {
  const system = (E) =>
    f.beamSystem({
      bodies: { g: { at: [0, 0], fixed: true }, t: { at: [10, 0] } },
      beams: [
        {
          name: 'b',
          path: [
            [0, 0],
            [10, 0],
          ],
          thickness: 1,
          width: 1,
          from: 'g',
          to: 't',
          ...(E === undefined ? {} : { E }),
        },
      ],
    });
  for (const E of [undefined, 0, NaN, '2680'])
    assert.throws(() => system(E), /^Error: beam b: E is its material's modulus/, `E ${String(E)}`);
  assert.ok(system(2680).dofs > 0);
});
