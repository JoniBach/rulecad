// Refusals carry a code (issue #1002): what every exported function refuses has a `code`, one this package's codes.mjs
// lists, with the `field` refused and the value it `got`, so a program branches on the code and never on the words. One
// refusal of each kind is pinned, with its words as they were; then every exported function is handed inputs that are
// wrong, and whatever it throws must carry a listed code: a raw TypeError from reading into null fails it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as gears from '@rulecad/gears';
import { diagram } from '@rulecad/gears/diagram';
import { codes } from '@rulecad/gears/codes';
import { codes as feaCodes } from '@rulecad/fea/codes';

const G = gears;
const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

const pinion = { module: 1, teeth: 20 },
  model = G.gearModel(pinion),
  ring = G.internalModel({ module: 1, teeth: 60 }),
  rack = G.rackModel({ module: 1, teeth: 10 }),
  petg = { strength: 40, E: 2000, nu: 0.38 };

const CASES = [
  // [the call, code, field, got, the whole message, or where it is long how it starts]
  // a parameter missing, out of its range or not one of its names
  [
    () => G.gearModel({ module: 0, teeth: 20 }),
    'gears.input',
    'module',
    0,
    'gearModel: module is a size above 0 (got 0)',
  ],
  [
    () => G.gearModel({ module: 1, teeth: 5 }),
    'gears.input',
    'teeth',
    5,
    'gearModel: teeth is a whole number of 6 or more (got 5)',
  ],
  [
    () => G.gearModel({ ...pinion, pressureAngle: 40 }),
    'gears.input',
    'pressureAngle',
    40,
    'gearModel: pressureAngle is a number from 10 to 35° (got 40)',
  ],
  [
    () => G.gearModel({ ...pinion, hand: 'both' }),
    'gears.input',
    'hand',
    'both',
    'gearModel: hand is "right" or "left" (got "both")',
  ],
  [
    () => G.gearModel(5),
    'gears.input',
    'p',
    5,
    "gearModel: give the gear's parameters as an object ({ module, teeth, … }), not 5",
  ],
  [
    () => G.mesh(model, model, { centre: 'near' }),
    'gears.input',
    'centre',
    'near',
    'mesh: centre is a distance in mm (got "near")',
  ],
  [
    () => G.planetary({ module: 1, ratio: 4, held: 'planet' }),
    'gears.input',
    'held',
    'planet',
    'planetary: held is one of sun, carrier, ring (got "planet")',
  ],
  [
    () => G.strength(model, { width: 8, material: {} }),
    'gears.input',
    'material',
    {},
    'strength: the material needs a strength above 0 MPa (got nothing)',
  ],
  [
    () => G.strength(model, { width: 8, material: petg, torque: 0.2 }),
    'gears.input',
    'torque',
    0.2,
    /^strength: torque is in N·mm \(newton millimetres\): 0\.2 N·mm is 0\.0002 N·m/,
  ],
  // the parameter at fault is named, and not one worked out from it that nobody gave
  [() => G.spur({ teeth: 20, width: 5 }), 'gears.input', 'module', undefined, /^spur: module is a size above 0/],
  [() => G.rack({ teeth: 20, width: 5 }), 'gears.input', 'module', undefined, /^rack: module is a size above 0/],
  [
    () => G.spur({ module: -1, teeth: 20, width: 5, chamfer: 0.1 }),
    'gears.input',
    'module',
    -1,
    'spur: module is a size above 0 (got -1)',
  ],
  [
    () => G.spur({ ...pinion, width: 5, chamfer: NaN }),
    'gears.input',
    'chamfer',
    NaN,
    'spur: chamfer is a size in mm (0 or more), or [bed face, top face] (got NaN)',
  ],
  [
    () => G.bevelMesh(pinion, { module: 1 }),
    'gears.input',
    'teeth',
    undefined,
    'bevelModel: teeth is a whole number of 6 or more (got nothing)',
  ],
  [
    () => G.compoundPlanetary({ module: 0.3, ratio: 40, printInPlace: true }),
    'gears.input',
    'gap',
    undefined,
    /^compoundPlanetary: gap is the print gap each side.*\(got nothing\)$/,
  ],
  // sound parameters that make no gear, or no pair, together
  [
    () => G.gearModel({ module: 1, teeth: 8 }),
    'gears.fit',
    'shift',
    0,
    /^gearModel: 8 teeth at 20° are undercut .*: give a profile shift of at least 0\.54/,
  ],
  [
    () => G.gearModel({ ...pinion, backlash: 4 }),
    'gears.fit',
    'backlash',
    4,
    'gearModel: a backlash of 4 mm leaves no tooth (at most 3.14 mm)',
  ],
  [
    () => G.spur({ ...pinion, width: 5, bore: 16 }),
    'gears.fit',
    'bore',
    16,
    'spur: a bore of 16 mm leaves under two modules of web under the teeth (at most 13.50 mm)',
  ],
  [
    () => G.mesh(G.gearModel({ module: 1, teeth: 70 }), ring),
    'gears.fit',
    'b.teeth',
    60,
    "mesh: a ring of 60 teeth can't hold a pinion of 70",
  ],
  // not a gear of a kind the function takes
  [
    () => G.mesh(ring, rack),
    'gears.kind',
    'b',
    rack,
    "mesh: a internal and a rack don't mesh: one of them is an outer gear",
  ],
  [
    () => G.mesh(model, {}),
    'gears.kind',
    'b',
    {},
    "mesh: b is a gear's model (gearModel, internalModel or rackModel), not {}",
  ],
  [
    () => G.strength(rack, { width: 8, material: petg, torque: 50 }),
    'gears.kind',
    'torque',
    50,
    "strength: a rack takes a force, not a torque (the torque is its pinion's)",
  ],
  [
    () => G.stageEfficiency('belt'),
    'gears.kind',
    'kind',
    'belt',
    'stageEfficiency: no kind of stage "belt" (spur, helical, herringbone, rack, internal, bevel, planetary or worm)',
  ],
  // too coarse a grid to load the tooth
  [
    () => G.toothStress(pinion, { width: 8, torque: 100, material: petg, cells: 2 }),
    'gears.grid',
    'cells',
    2,
    'toothStress: no node near the load: more cells',
  ],
];

test('a refusal carries its code, the field, the value got and the words as they were', () => {
  for (const [f, code, field, got, message] of CASES) {
    const e = caught(f);
    assert.ok(e instanceof Error);
    if (typeof message === 'string') assert.equal(e.message, message);
    else assert.match(e.message, message);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], e.message);
  }
});

test('the refusal codes listed are the ones pinned', () => {
  const listed = Object.keys(codes).filter((c) => codes[c].levels.includes('refused'));
  assert.deepEqual([...new Set(CASES.map((c) => c[1]))].sort(), listed.sort());
});

// Wrong inputs: nothing, null, a word or a number where an object goes, an empty object or list, sound first
// parameters with nothing after them, and options of null
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [NaN],
  [[]],
  [true],
  [null, null],
  [{}, {}],
  [{}, null],
  ['nonsense', null],
  ['nonsense', {}],
  [5, null],
  [5, {}],
  [5, 5],
  [5, 5, null],
  [pinion],
  [pinion, null],
  [pinion, {}],
  [pinion, pinion, null],
  [model],
  [model, null],
  [model, {}],
  [model, model, null],
];

test('everything gears exports refuses wrong input with a listed code, null included, never a raw TypeError', () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries({ ...gears, diagram })) {
    if (typeof f !== 'function') continue;
    for (const args of WRONG)
      try {
        f(...args);
      } catch (e) {
        refusals++;
        // (a tooth's material is read by @rulecad/fea, whose refusal comes through as it is)
        const listed = (codes[e?.code] ?? feaCodes[e?.code])?.levels.includes('refused');
        if (!listed || typeof e.field !== 'string' || !('got' in e))
          uncoded.push(`${name}(${args.map((a) => JSON.stringify(a)?.slice(0, 40)).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 350, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});
