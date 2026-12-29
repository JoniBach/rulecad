// Refusals carry a code (issue #1002): what every exported helper refuses has a `code`, one this package's codes.mjs
// lists, with the `field` refused and the value it `got`, so a program branches on the code and never on the words. One
// refusal of each kind is pinned, with its words as they were; then every exported function is handed inputs that are
// wrong, and whatever it throws must carry a listed code: a raw TypeError from reading into null fails it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as shapes from '@rulecad/shapes';
import { codes } from '@rulecad/shapes/codes';

const S = shapes;
const caught = async (f) => {
  try {
    await f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

const box = { width: 20, height: 20, depth: 5 },
  bearing = { bore: 5, outer_diameter: 10, width: 4 },
  printer = { hole_comp: 0.1, press: 0.05, slip: 0.1, fit: 0.2 },
  rail = { flange_diameter: 22, body_diameter: 10.2, length: 15, hole_circle: 30, hole_count: 4, hole_diameter: 3.5 };

const CASES = [
  // [the call, code, field, got, the whole message]
  // a size missing, below 0 or no number, a name that is not one, or the wrong kind of thing
  [() => S.slab({ ...box, width: '20' }), 'shapes.input', 'width', '20', 'slab: width is a size above 0 mm (got "20")'],
  [() => S.slab({ ...box, round: -1 }), 'shapes.input', 'round', -1, 'slab: round is 0 mm or more (got -1)'],
  [
    () => S.gabled([5, 0], [0, 3], [0, 4]),
    'shapes.input',
    'x',
    [5, 0],
    'gabled: x runs from 5 to 0: it needs a length, the lower end first',
  ],
  [() => S.diamond(3, 'z'), 'shapes.input', 'axis', 'z', "diamond: axis is 'x' or 'y' (got z)"],
  [() => S.rectOutline(0, 5), 'shapes.input', 'w', 0, 'rectOutline: 0 × 5 mm is not a shape'],
  [() => S.rectOutline(5, NaN), 'shapes.input', 'h', NaN, 'rectOutline: 5 × NaN mm is not a shape'],
  [
    () => S.countersinkCut({ hole: 3, head: 6, length: 8, into: 'down' }),
    'shapes.input',
    'into',
    'down',
    'into must be +x, -x, +y, -y, +z or -z (got down)',
  ],
  [
    () => S.shaftBore(5),
    'shapes.input',
    'printer',
    undefined,
    "shaftBore: give the printer's rules ({ printer: v.x1c }): the fit is theirs, so there are no numbers here",
  ],
  [
    () => S.seatSize({ ...bearing, bore: 0 }, { printer }),
    'shapes.input',
    'bore',
    0,
    'bearingSeat: bore is a size above 0 mm (got 0)',
  ],
  [
    () => S.shaftBore(5, { printer, fit: 'loose' }),
    'shapes.input',
    'fit',
    'loose',
    'shaftBore: fit is slide, press, run, or a gap each side in mm (got loose)',
  ],
  [() => S.text({ height: 3, stroke: 1 }), 'shapes.input', 'text', undefined, 'text: nothing to write'],
  [
    () => S.text({ text: 'A', height: 3 }),
    'shapes.input',
    'stroke',
    undefined,
    'text: height and stroke are sizes above 0 mm (got 3 and undefined)',
  ],
  [
    () => S.anchor(box, [2, 2], 'left'),
    'shapes.input',
    'at',
    'left',
    'anchor: one of tl, tc, tr, ml, mc, mr, bl, bc, br (got "left")',
  ],
  [
    () => S.anchor(box, NaN),
    'shapes.input',
    'size',
    NaN,
    'anchor: size is what goes on the face, [width, depth] in mm (got NaN)',
  ],
  [() => S.rectOutline('20', 10), 'shapes.input', 'w', '20', 'rectOutline: w is a size above 0 mm (got "20")'],
  [() => S.seal(5), 'shapes.input', 'solid', 5, 'seal: give a JSCAD solid (a geom3)'],
  [() => S.ops('cork'), 'shapes.input', 'engine', 'cork', 'no boolean engine "cork" (jscad or manifold)'],
  // sound sizes that do not go together
  [
    () => S.slab({ ...box, bottom: 3, top: 2 }),
    'shapes.fit',
    'bottom',
    3,
    'slab: slopes of 3 and 2 mm need more than 5 mm of depth',
  ],
  [
    () => S.slab({ ...box, bottom: 1, top: 40 }),
    'shapes.fit',
    'top',
    40,
    'slab: slopes of 1 and 40 mm need more than 5 mm of depth',
  ],
  [
    () => S.slab({ width: 3, height: 20, depth: 5, bottom: 2 }),
    'shapes.fit',
    'bottom',
    2,
    'slab: bottom is a slope of 2 mm, which leaves no face on 3 × 20 mm',
  ],
  [
    () => S.lid({ width: 20, height: 20, thick: 2, edge: 5 }),
    'shapes.fit',
    'edge',
    5,
    'lid: slopes of 5 and 0 mm need more than 2 mm of depth',
  ],
  [
    () => S.lid({ width: 6, height: 20, thick: 5, edge: 4 }),
    'shapes.fit',
    'edge',
    4,
    'lid: edge is a slope of 4 mm, which leaves no face on 6 × 20 mm',
  ],
  [
    () => S.shell({ ...box, wall: 11, floor: 1 }),
    'shapes.fit',
    'wall',
    11,
    'shell: walls 11 mm thick leave no room inside 20 × 20 mm',
  ],
  [
    () => S.countersinkCut({ hole: 6, head: 3, length: 8 }),
    'shapes.fit',
    'head',
    3,
    'countersinkCut: a head 3 mm across is no wider than its 6 mm hole',
  ],
  [
    () => S.seatSize(bearing, { printer, lip: 2 }),
    'shapes.fit',
    'lip',
    2,
    'bearingSeat: a lip of 2 mm reaches the inner race (the races are 2.5 mm deep together: 1.25 mm at most)',
  ],
  [
    () => S.nutTrapCut(rail, { printer }),
    'shapes.fit',
    'hole_circle',
    30,
    "nutTrapCut: holes on a 30 mm circle don't fall between the 10.2 mm body and the 22 mm flange",
  ],
  [
    () => S.clipGroove(5, { width: 1, depth: 2 }),
    'shapes.fit',
    'depth',
    2,
    'clipGroove: a groove 2 mm deep leaves too little of a 5 mm shaft (under 1.25 mm)',
  ],
  // the JSCAD engine has no gap
  [
    async () => (await S.ops()).gap(),
    'engine.gap',
    'engine',
    'jscad',
    "gap needs the manifold engine: ops('manifold'), with manifold-3d installed",
  ],
];

test('a refusal carries its code, the field, the value got and the words as they were', async () => {
  for (const [f, code, field, got, message] of CASES) {
    const e = await caught(f);
    assert.ok(e instanceof Error);
    assert.equal(e.message, message);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], message);
  }
});

test('the codes pinned are the ones listed, but the one for an engine not installed', () => {
  const pinned = [...new Set(CASES.map((c) => c[1]))].sort();
  assert.deepEqual(['engine.missing', ...pinned].sort(), Object.keys(codes).sort());
  for (const c of pinned) assert.ok(codes[c].levels.includes('refused'), c);
});

// Wrong inputs: nothing, null, a word or a number where an object goes, an empty object or list, and options of null
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [NaN],
  [[]],
  [[null]],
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
  [5, 5, {}],
  [{}, 5],
];

test('everything shapes exports refuses wrong input with a listed code, null included, never a raw TypeError', async () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries(shapes)) {
    if (typeof f !== 'function' || name === 'scale') continue; // (scale is JSCAD's own, passed on)
    for (const args of WRONG)
      try {
        await f(...args);
      } catch (e) {
        refusals++;
        const listed = codes[e?.code]?.levels.includes('refused') && typeof e.field === 'string' && 'got' in e;
        if (!listed) uncoded.push(`${name}(${args.map((a) => JSON.stringify(a)).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 400, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

// A sound call of each helper that takes options: [the helper, its arguments, which argument is varied]
const at = [0, 0, 0],
  rounded = { ...box, round: 2, bevel: 0, bottom: 1, top: 1, segments: 16 },
  flat = {
    plug_width: 8,
    plug_height: 3,
    plug_length: 6,
    overmould_width: 12,
    overmould_height: 6,
    overmould_length: 9,
  },
  linear = { outer_diameter: 15, length: 24, bore: 8 },
  nut = { ...rail, flange_thickness: 3.5, hole_circle: 16 },
  belt = { pitch: 2, width: 6 };
const SOUND = [
  ['rectOutline', [20, 10, { round: 2, bevel: 0, segments: 16 }], 2],
  ['slab', [rounded], 0],
  ['shell', [{ ...rounded, wall: 2, floor: 2 }], 0],
  ['lid', [{ ...rounded, thick: 3, edge: 1, wall: 2, fit: 0.2, lip: 2, ring: 2 }], 0],
  ['dovetail', [{ base: 5, height: 3, gap: 0.2 }], 0],
  ['vents', [{ count: 3, width: 2, pitch: 4, length: 10, depth: 3 }], 0],
  ['text', [{ text: 'A.', height: 5, stroke: 1, segments: 8 }], 0],
  ['text', [{ text: '↑', height: 5, stroke: 1, segments: 8 }], 0],
  ['countersinkCut', [{ hole: 3, head: 6, length: 8, at, into: '-z', teardrop: false }], 0],
  ['teardropHole', [{ d: 3, length: 5, at, into: '+x', through: true }], 0],
  ['nutPocketCut', [{ flats: 5.5, height: 3, hole: 3, at, into: '+x', bridge: 2 }], 0],
  ['crushRibs', [{ at: [[5, 0]], into: [[1, 0]], z: [0, 5], radius: 1, protrude: 0.5 }], 0],
  ['wallOpening', [{ width: 9, height: 4, depth: 3, at, into: '-y', bridge: 4 }], 0],
  ['plug', [flat, { at, into: '+y', length: 10 }], 1],
  ['plug', [flat], 0],
  ['seatSize', [bearing, { fit: 'press', lip: 0.5, printer }], 1],
  [
    'bearingSeat',
    [bearing, { fit: 'slip', lip: 0.5, relief: 1, through: true, thickness: 8, lead: 0.4, printer, at, into: '-z' }],
    1,
  ],
  ['shaftBore', [5, { fit: 'slide', across: 4.5, printer }], 1],
  ['plainBearing', [5, { fit: 'run', length: 8, wall: 2, through: false, printer, at, into: '-z' }], 1],
  ['plainBearing', [5, { clearance: 0.2, length: 8, printer, at, into: '+x' }], 1],
  ['shaftShoulder', [5, { shoulder: 8, height: 4, at }], 1],
  ['clipGroove', [5, { width: 1, depth: 0.5, at }], 1],
  ['lm8uuPocket', [linear, { clearance: 1, through: true, thickness: 40, printer, at, into: '-z' }], 1],
  ['nutTrapCut', [nut, { fit: 0.4, hole: 3.6, printer, at, depth: 20 }], 1],
  ['nutTrapCut', [nut, { printer }], 0],
  ['pulleyBore', [{ bore: 5 }, { length: 8, fit: 'slide', printer, at, into: '-z', through: true }], 1],
  ['beltComb', [belt, { length: 20, height: 3, wall: 1, at }], 1],
];

test('one option given wrong in a sound call is refused with a code and a name the call has, or drawn', () => {
  const wrong = [];
  let refusals = 0;
  for (const [name, args, i] of SOUND) {
    S[name](...args); // (sound: it draws)
    for (const k of Object.keys(args[i]))
      for (const bad of [null, NaN, 5, 'x', [5, 0], 2])
        try {
          S[name](...args.map((a, j) => (j === i ? { ...a, [k]: bad } : a)));
        } catch (e) {
          refusals++;
          // (or by the name of the other size it does not go with: a thickness needs through, a nut's hole one of two)
          const given = [k, ...args.flatMap((a) => Object.keys(a))],
            named = given.some((g) => e.field?.startsWith(g) || g.startsWith(e.field));
          if (!codes[e.code] || !named) wrong.push(`${name}, ${k} ${String(bad)}: ${e.code} ${e.field}: ${e.message}`);
        }
  }
  assert.ok(refusals > 400, `the wrong options are refused (${refusals})`);
  assert.deepEqual(wrong, []);
});
