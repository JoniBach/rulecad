// Refusals carry a code (issue #1002): what every exported function refuses has a `code`, one this package's codes.mjs
// lists, with the `field` refused and the value it `got`, so a program branches on the code and never on the words.
// Refusals of each kind are pinned, with their words. Then every function is handed wrong arguments, and sound ones
// with each value in them given wrong in turn: whatever is thrown must carry a listed code, never a raw JavaScript error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import * as motors from '@rulecad/motors';
import { torqueCurve } from '@rulecad/motors/diagram';
import { codes } from '@rulecad/motors/codes';
import { codes as shapesCodes } from '@rulecad/shapes/codes';
import { codes as fixingsCodes } from '@rulecad/fixings/codes';

const { measureVolume } = jscad.measurements;
const M = motors;
await M.load();
const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

const nema = M.motorModel('nema17'),
  servo = M.motorModel('sg90'),
  a4988 = M.driver('a4988');
// a rule set of someone's own, with only what a mount needs, and what is given over it
const own = (more = {}) => ({
  name: 'own',
  rules: {
    type: { value: 'stepper' },
    body_shape: { value: 'square' },
    body_width: { value: 42 },
    shaft_diameter: { value: 5 },
    mount_pattern: { value: 'square' },
    mount_hole_spacing: { value: 31 },
    mount_hole_thread: { value: 'M3' },
    mount_hole_depth: { value: 4.5 },
    ...more,
  },
});
const NAMES = M.motors().join(', '),
  as = 'as motorModel gives it';

const CASES = [
  // [the call, code, field, got, the whole message, or where it is long how it starts]
  // a figure missing, out of its range or not one of its words, named by its rule
  [
    () => M.motorModel('nema17', { body_length: -4 }),
    'motors.input',
    'body_length',
    -4,
    'motorModel: nema17: body_length is a number 0 or above mm (got -4)',
  ],
  [
    () => M.motorModel('nema17', { holding_torque: NaN }),
    'motors.input',
    'holding_torque',
    NaN,
    'motorModel: nema17: holding_torque is a number above 0 N m (got NaN)',
  ],
  [
    () => M.motorModel('nema17', { shaft_flats: 1.5 }),
    'motors.input',
    'shaft_flats',
    1.5,
    'motorModel: nema17: shaft_flats is a whole number, 0 or more (got 1.5)',
  ],
  [
    () => M.motorModel('nema17', { mount_pattern: 4 }),
    'motors.input',
    'mount_pattern',
    4,
    'motorModel: nema17: mount_pattern is a word (got 4)',
  ],
  [
    () => M.motorModel('nema17', { mount_pattern: 'ring' }),
    'motors.input',
    'mount_pattern',
    'ring',
    /^motorModel: nema17: mount_pattern is one of .*\(got "ring"\)$/,
  ],
  [
    () => M.motorModel('nema17', { mount_hole_thread: 'M99' }),
    'motors.input',
    'mount_hole_thread',
    'M99',
    /^motorModel: nema17: mount_hole_thread is a thread, one of .*\(got "M99"\)$/,
  ],
  [
    () => M.motorModel('nema17', { body_length: null }),
    'motors.input',
    'body_length',
    null,
    'motorModel: body_length needs a value (got null)',
  ],
  [
    () => M.motorModel('nema17', { type: 'hydraulic' }),
    'motors.input',
    'type',
    'hydraulic',
    'motorModel: nema17: type is stepper, dc, servo or brushless (got "hydraulic")',
  ],
  [
    () => M.motorModel(own({ body_width: { value: 0 } })),
    'motors.input',
    'body_width',
    0,
    "motorModel: own: the body's width is a number above 0 (got 0)",
  ],
  [
    () => M.motorModel(own({ body_shape: { value: 'round' } })),
    'motors.input',
    'body_diameter',
    undefined,
    "motorModel: own: the body's width is a number above 0 (got nothing)",
  ],
  [
    () => M.motorModel(own({ boss_height: { value: 'two' } })),
    'motors.input',
    'boss_height',
    'two',
    'motorModel: own: boss_height is a number, 0 or more (got "two")',
  ],
  [
    () => M.motorModel(5),
    'motors.input',
    'which',
    5,
    `motorModel: give a motor's name (${NAMES}) or a rule set, not 5`,
  ],
  [
    () => M.motorModel('nema17', null),
    'motors.input',
    'change',
    null,
    'motorModel: change is an object, { figure: value }, or left out (got null)',
  ],
  // the mount and the bore
  [() => M.mount('nema17', {}), 'motors.input', 'plate', undefined, 'mount: plate is a number above 0 (got nothing)'],
  [
    () => M.mount('nema17', 5),
    'motors.input',
    'p',
    5,
    "mount: give the part's { plate } (its thickness at the mount, mm), not 5",
  ],
  [
    () => M.mountModel('nema17', { plate: 5, pose: 'side' }),
    'motors.input',
    'pose',
    'side',
    /^mount: pose is the face the part prints on: .*\(got "side"\)$/,
  ],
  [
    () => M.mountModel('nema17', { plate: 5, screw: 3 }),
    'motors.input',
    'screw',
    3,
    "mount: screw is a screw's name ('M3', or 'M3x8 cap' with its length and head), not 3",
  ],
  [
    () => M.mountModel('nema17', { plate: 5, recess: 'deep' }),
    'motors.input',
    'recess',
    'deep',
    'mount: recess is how far the body goes into the part, 0 mm or more (got "deep")',
  ],
  [
    () => M.mount('nema17', { plate: 5, printer: { layer: 'fine' } }),
    'motors.input',
    'printer.layer',
    'fine',
    'mount: the printer\'s layer is a number, in mm (got "fine")',
  ],
  [
    () => M.mount('nema17', { plate: 5 }, {}),
    'motors.input',
    'ops',
    {},
    "mount: ops is the design's v.ops, with its union, or left out",
  ],
  [
    () => M.bore('nema17', undefined),
    'motors.input',
    'p',
    undefined,
    "bore: give the bore's { depth } in mm, not nothing",
  ],
  [
    () => M.bore('nema17', { depth: 10, fit: 'loose' }),
    'motors.input',
    'fit',
    'loose',
    'bore: fit is slide or press (got "loose")',
  ],
  [
    () => M.bore('nema17', { depth: 10, tip: -1 }),
    'motors.input',
    'tip',
    -1,
    "bore: tip is how far from the bore's mouth the shaft's tip sits, above 0 (got -1)",
  ],
  [
    () => M.printable('nema17', 0.4),
    'motors.input',
    'printer',
    0.4,
    'printable: the printer is its figures ({ line, layer, ... }) or nothing, not 0.4',
  ],
  // a value inside a model, named as the model names it
  [
    () => M.motor({ ...nema, body: { ...nema.body, length: undefined } }),
    'motors.input',
    'm.body.length',
    undefined,
    `motor: the model's body.length is a number, 0 or more, ${as} (got nothing)`,
  ],
  [
    () => M.motor({ kind: 'motor', name: 'mine' }),
    'motors.input',
    'm.body',
    undefined,
    `motor: the model's body is an object, ${as} (got nothing)`,
  ],
  [
    () => M.mount({ ...nema, mount: { ...nema.mount, holes: [[1, 2], 'here'] } }, { plate: 5 }),
    'motors.input',
    'm.mount.holes[1]',
    'here',
    `mount: the model's mount.holes[1] is a point, [x, y], ${as} (got "here")`,
  ],
  // what a motor does
  [
    () => M.performance('nema17', { speed: -5 }),
    'motors.input',
    'speed',
    -5,
    "performance: speed is the output's, in rpm, 0 or more (got -5)",
  ],
  [
    () => M.performance('nema17', { ratio: 0 }),
    'motors.input',
    'ratio',
    0,
    'performance: ratio is input turns per output turn, above 0 (got 0)',
  ],
  [
    () => M.performance('nema17', { efficiency: 90 }),
    'motors.input',
    'efficiency',
    90,
    'performance: efficiency is from 0 to 1 (got 90)',
  ],
  [
    () => M.performance('nema17', { volts: 'mains' }),
    'motors.input',
    'volts',
    'mains',
    'performance: supply is a number above 0 (got "mains")',
  ],
  [
    () => torqueCurve('nema17', null),
    'motors.input',
    'o',
    null,
    'torqueCurve: its options are an object, { ratio, at, ... }, or left out (got null)',
  ],
  [
    () => torqueCurve('nema17', { at: { speed: 5, load: -1 } }),
    'motors.input',
    'at.load',
    -1,
    'torqueCurve: at.load is a torque in N m, 0 or more (got -1)',
  ],
  [
    () => torqueCurve('nema17', { width: 0 }),
    'motors.input',
    'width',
    0,
    'torqueCurve: width is a number of pixels above 0 (got 0)',
  ],
  // drivers and the supply
  [
    () => M.setting(a4988, { rms: -1 }),
    'motors.input',
    'current.rms',
    -1,
    'setting: the current is above 0 A RMS (got -1)',
  ],
  [
    () => M.setting(a4988, { peak: 1, rms: 1 }),
    'motors.input',
    'current',
    { peak: 1, rms: 1 },
    'setting: give the current as peak or rms, not both ({ peak: 1.2 } or { rms: 0.85 })',
  ],
  [
    () => M.setting(a4988, {}),
    'motors.input',
    'current',
    {},
    'setting: give the current as a number (the peak), or as { peak } or { rms }',
  ],
  [
    () => M.powerBudget([{ name: 'a', watts: 5 }], {}),
    'motors.input',
    'supply.voltage',
    undefined,
    "powerBudget: give the supply's voltage (got undefined)",
  ],
  [
    () => M.powerBudget([], { voltage: 24 }),
    'motors.input',
    'parts',
    [],
    'powerBudget: give the parts that draw power',
  ],
  [
    () => M.powerBudget([{ name: 'a', watts: 5, duty: 2 }], { voltage: 24 }),
    'motors.input',
    'parts[0].duty',
    2,
    'powerBudget: a: duty is the share of the time it draws, from 0 to 1 (got 2)',
  ],
  [
    () => M.powerBudget([{ name: 'a', watts: 5 }, { name: 'fan' }], { voltage: 24 }),
    'motors.input',
    'parts[1]',
    { name: 'fan' },
    'powerBudget: fan: give watts, or a current with a resistance or a voltage',
  ],
  [
    () => M.powerBudget([null], { voltage: 24 }),
    'motors.input',
    'parts[0]',
    null,
    'powerBudget: part 1 is an object, { name, watts } (got null)',
  ],
  // a name there is none of
  [
    () => M.motorModel('nema71'),
    'motors.name',
    'which',
    'nema71',
    /^motorModel: no motor "nema71" \(did you mean nema17\?\)\. There are: /,
  ],
  [
    () => M.motorModel('nema17', { body_lenght: 40 }),
    'motors.name',
    'body_lenght',
    40,
    'motorModel: nema17 has no figure "body_lenght" (did you mean body_length?)',
  ],
  [() => M.driver('drv0000'), 'motors.name', 'name', 'drv0000', /^driver: no driver "drv0000" \(/],
  [
    () => M.driver('a4988', { variant: 'constructor' }),
    'motors.name',
    'variant',
    'constructor',
    /^driver: a4988 has no variant "constructor" \(/,
  ],
  [
    () => M.mountModel(own({ mount_hole_thread: { value: 'M99' } }), { plate: 5 }),
    'motors.kind',
    'm',
    own({ mount_hole_thread: { value: 'M99' } }),
    /^mount: give a motor's model \(motorModel\) or its name in the catalogue, not \{"name":"own"/,
  ],
  [
    () => M.mountModel(M.motorModel(own({ mount_hole_thread: { value: 'M99' } })), { plate: 5 }),
    'motors.name',
    'mount_hole_thread',
    'M99',
    /^mount: no screw "M99" \(/,
  ],
  // sound values that do not go together
  [
    () => M.mount('nema17', { plate: 5, screw: 'M4' }),
    'motors.fit',
    'screw',
    'M4',
    "mount: nema17's holes are tapped M3 (nema17.mount_hole_thread), so an M4 screw does not go in them: give M3, or leave screw out",
  ],
  [
    () => M.mount('nema17', { plate: 4, counterbore: true, pose: 'outside' }),
    'motors.fit',
    'plate',
    4,
    /^mount: drawn to print with its outer face on the bed .*Make the plate at least /,
  ],
  [
    () => M.motor(M.motorModel('nema17', { shaft_diameter: 4 })),
    'motors.fit',
    'm.shaft.across',
    4.5,
    "motor: nema17's shaft is 4 mm across (shaft_diameter), and 4.5 mm across its flat (shaft_flat_across), which is cut from it, so is no more than that: give both",
  ],
  // not a motor, a driver, or a motor of a type the function takes
  [
    () => M.motor({ kind: 'gear' }),
    'motors.kind',
    'm',
    { kind: 'gear' },
    'motor: give a motor\'s model (motorModel) or its name in the catalogue, not {"kind":"gear"}',
  ],
  [
    () => M.bore('sg90', { depth: 5 }),
    'motors.kind',
    'm',
    'sg90',
    "bore: a servo's output is a spline finer than a printer draws: drive it through its horn, not a bore",
  ],
  [
    () => M.performance({ ...nema, type: 'steam' }),
    'motors.kind',
    'm.type',
    'steam',
    'performance: nema17 is a "steam" motor, and there is no torque curve for one: give its type as stepper, dc, servo or brushless',
  ],
  [
    () => M.setting('a4988', 1),
    'motors.kind',
    'd',
    'a4988',
    'setting: give a driver, as driver(\'a4988\') gives it (got "a4988")',
  ],
  // a figure the sum needs, that the motor does not have
  [
    () => M.performance(own()),
    'motors.kind',
    'm',
    own(),
    /^performance: give a motor's model \(motorModel\) or its name in the catalogue, not \{"name":"own"/,
  ],
  [
    () => M.performance(M.motorModel(own())),
    'motors.figure',
    'holding_torque',
    undefined,
    'performance: own has no holding_torque: give it to motorModel',
  ],
];

test('a refusal carries its code, the field, the value got and its words', () => {
  for (const [f, code, field, got, message] of CASES) {
    const e = caught(f);
    assert.ok(e instanceof Error);
    if (typeof message === 'string') assert.equal(e.message, message);
    else assert.match(e.message, message);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], e.message);
  }
});

test('a thin plate and a shaft with no size are refused by the names they were given by', () => {
  for (const [f, code, field, got, words] of [
    // (it was `length`, with no value, in words about a counterbore's length)
    [
      () => M.mount(nema, { plate: 2, counterbore: true }),
      'motors.fit',
      'plate',
      2,
      /^mount: the plate is 2 mm thick, and its counterbores for an M3 screw's head go 3 mm deep: make the plate thicker/,
    ],
    // (it was `shaft`, the word of the library that draws the bore)
    [
      () => M.bore({ ...nema, shaft: { ...nema.shaft, diameter: -5 } }, { depth: 10 }),
      'motors.input',
      'm.shaft.diameter',
      -5,
      /^bore: shaft is a size above 0 mm \(got -5\)$/,
    ],
  ]) {
    const e = caught(f);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], e.message);
    assert.match(e.message, words);
  }
});

test('the refusal codes listed are the ones pinned', () => {
  const listed = Object.keys(codes).filter((c) => codes[c].levels.includes('refused'));
  assert.deepEqual([...new Set(CASES.map((c) => c[1]))].sort(), listed.sort());
});

test("a refusal's stack starts at the function that refused, not at the helper that throws", () => {
  for (const [f] of CASES) assert.doesNotMatch(caught(f).stack.split('\n    at ')[1], /^refuse /);
});

// Whether an error is a refusal: a listed code (a printer's clearance or a screw's name is refused by shapes and
// fixings, whose refusal comes through as it is; a rule set by the kit's `rules.` codes), a field and the value got
const refused = (e) =>
  !!(codes[e?.code] ?? shapesCodes[e?.code] ?? fixingsCodes[e?.code])?.levels.includes('refused') &&
  typeof e.field === 'string' &&
  'got' in e;
const said = (v) =>
  String(JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x))).slice(0, 50);

// Wrong arguments: nothing, null, a word or a number where an object goes, an empty object or list, sound first
// arguments with nothing after them, and options of null
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [[]],
  [true],
  [null, null],
  [{}, {}],
  ['nonsense', {}],
  [5, 5, null],
  ['nema17', null],
  ['nema17', {}],
  ['nema17', 5],
  [nema, null],
  [nema, {}],
  [nema, { plate: 5 }, null],
  [nema, { plate: 5 }, {}],
  [servo, { plate: 5, depth: 5 }],
  [{ kind: 'motor' }],
  [{ kind: 'motor' }, { plate: 5, depth: 5 }],
  [a4988],
  [a4988, null],
  [a4988, 1, null],
  [[null], { voltage: 5 }],
  [[], null],
];

test('everything motors exports refuses wrong arguments with a listed code, never a raw JavaScript error', async () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries({ ...motors, torqueCurve })) {
    if (typeof f !== 'function') continue;
    for (const args of WRONG)
      try {
        await f(...args);
      } catch (e) {
        refusals++;
        if (!refused(e)) uncoded.push(`${name}(${args.map(said).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 180, `the wrong arguments are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

// Sound calls: every value in their arguments, however deep, is given wrong in turn
const printer = { fit: 0.1, hole_comp: 0.1, layer: 0.2, line: 0.42 },
  plate = { plate: 12, printer, screw: 'M3x16 cap', counterbore: true, recess: 2, pose: 'motor' },
  parts = [
    { name: 'motor', current: 1, resistance: 2, duty: 0.5 },
    { name: 'fan', watts: 2 },
  ];
// (a model without what no call here reads, so the changes tried stay few)
const lean = ({ anchors, figures, ...m }) => m;
const SOUND = [
  ['motorModel', [own({ boss_height: { value: 2 } }), {}]],
  ['motorModel', ['nema17', { body_length: { value: 40, kind: 'given', source: 'me' }, mount_hole_thread: 'M3' }]],
  ['motorParts', [lean(nema)]],
  ['motorParts', [lean(servo)]],
  ['mountModel', [lean(nema), plate]],
  ['mount', [lean(servo), { plate: 5, printer }]],
  // (its boss and shaft alone, as a mount is slow to draw)
  ['mount', [nema, { plate: 8 }], ['boss', 'shaft']],
  ['boreModel', [lean(nema), { depth: 10, tip: 12, fit: 'slide', printer }]],
  ['performance', ['nema17', { speed: 100, ratio: 3, efficiency: 0.9, supply: 24 }]],
  ['torqueCurve', ['sg90', { supply: 5, at: { speed: 5, load: 1 }, width: 640, height: 380 }]],
  ['driver', ['a4988', { variant: 'pre-2017-green' }]],
  ['setting', [a4988, 1, { cooled: true, supply: 24, microsteps: 16 }]],
  ['powerBudget', [parts, { voltage: 24, current: 5, margin: 1.25, duty: 1 }]],
];
// (and two numbers sound in themselves, one tiny and one far too large for the rest)
const BAD = [null, undefined, NaN, -1, 'nonsense', {}, [null], 7n, 0.001, 1000];
// Every place in a value, itself and what it holds, as the keys that lead to it
const places = (v, at = []) => [
  at,
  ...(v && typeof v === 'object' ? Object.keys(v).flatMap((k) => places(v[k], [...at, k])) : []),
];
const put = (v, [k, ...rest], bad) =>
  k === undefined ? bad : Object.assign(Array.isArray(v) ? [...v] : { ...v }, { [k]: put(v[k], rest, bad) });

test('a sound call with one value in it given wrong is answered, or refused with a listed code', () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, args, only] of SOUND) {
    const f = name === 'torqueCurve' ? torqueCurve : motors[name];
    f(...args); // sound as it stands
    for (const at of places(args).filter((at) => at.length && (!only || only.includes(at[1]))))
      for (const bad of BAD)
        try {
          f(...put(args, at, bad));
        } catch (e) {
          refusals++;
          if (!refused(e))
            uncoded.push(`${name}, ${at.join('.')} = ${typeof bad === 'bigint' ? bad : said(bad)}: ${e}`);
        }
  }
  assert.ok(refusals > 700, `the wrong values are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test('a rule set that gives the mounting alone still makes a mount, and the motor is drawn without a shaft', () => {
  const m = M.motorModel(own({ body_length: { value: 40 } }));
  assert.equal(M.mountModel(m, { plate: 5 }).holes.length, 4);
  assert.equal(M.motorParts(m).shaft, null);
});

test("a boss no wider than the shaft's hole needs no roof over its pocket, and the mount is drawn", () => {
  // (the roof was a cone of no height, which the library that draws it refused; the other pose always drew)
  for (const change of [{ boss_diameter: 5 }, { shaft_diameter: 40 }]) {
    const m = M.motorModel('nema17', change),
      g = M.mountModel(m, { plate: 12 }),
      drawn = (pose) => measureVolume(M.mount(m, { plate: 12, pose }));
    assert.equal(g.roof, null);
    const prints = g.findings.find((f) => f.code === 'mount.printable');
    assert.equal(prints.level, 'pass');
    assert.match(prints.text, /the shaft's hole is as wide as the boss's pocket/);
    assert.ok(Math.abs(drawn('motor') - drawn('outside')) < 1e-6 * drawn('outside'));
  }
  assert.ok(M.mountModel('nema17', { plate: 12 }).roof.rise > 0, 'the motor as it is keeps its roof');
});
