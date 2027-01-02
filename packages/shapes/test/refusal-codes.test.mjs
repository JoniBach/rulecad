// Refusals carry a code (issue #1002): what every exported helper refuses has a `code`, one this package's codes.mjs
// lists, with the `field` refused and the value it `got`, so a program branches on the code and never on the words. One
// refusal of each kind is pinned, with its words as they were; then every exported function is handed inputs that are
// wrong, and whatever it throws must carry a listed code: a raw TypeError from reading into null fails it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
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
  // a place, a fit or a clearance that is no number (issue #1129)
  [
    () => S.teardropHole({ d: 3, length: 5, at: [0, NaN, 0] }),
    'shapes.input',
    'at',
    [0, NaN, 0],
    'at is a point in numbers, [x, y, z] in mm (got [0,NaN,0])',
  ],
  [
    () => S.shaftShoulder(5, { shoulder: 8, height: 4, at: [0, 0, '2'] }),
    'shapes.input',
    'at',
    [0, 0, '2'],
    'at is a point in numbers, [x, y, z] in mm (got [0,0,"2"])',
  ],
  [
    () => S.beltComb({ pitch: 2, width: 6 }, { length: 20, height: 3, wall: 1, at: [1, 2] }),
    'shapes.input',
    'at',
    [1, 2],
    'beltComb: at is a point, [x, y, z] in mm (got [1,2])',
  ],
  [
    () => S.bearingSeat(bearing, { printer, fit: NaN }),
    'shapes.input',
    'fit',
    NaN,
    'bearingSeat: fit is press or slip, or a clearance in mm (got NaN)',
  ],
  [
    () => S.lm8uuPocket({ outer_diameter: 15, length: 24, bore: 8 }, { printer, fit: NaN }),
    'shapes.input',
    'fit',
    NaN,
    'bearingSeat: fit is press or slip, or a clearance in mm (got NaN)',
  ],
  [
    () => S.lm8uuPocket({ outer_diameter: 15, length: 24, bore: 8 }, { printer, clearance: NaN }),
    'shapes.input',
    'clearance',
    NaN,
    'lm8uuPocket: clearance is a size of 0 mm or more (got NaN)',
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

// Every number in a sound call, however deep, given wrong in turn (issue #1129): refused with a code, or what is drawn
// has no corner that is no number
const ring = [[-5, -5], [5, -5], [5, 5], [-5, 5]], // prettier-ignore
  cube = jscad.primitives.cuboid({ size: [10, 10, 10] }),
  mesh = {
    vertices: [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]], // prettier-ignore
    faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]], // prettier-ignore
  },
  regions = { keep: [{ at: [1, 1], r: 1 }], avoid: [{ at: [0, 0], size: [2, 2] }] },
  bodies = { keep: [{ at: [1, 1, 1], r: 1 }], avoid: [{ at: [0, 0, 0], size: [2, 2, 2] }] };
const CALLS = [
  ...SOUND.filter(([name, args]) => name !== 'nutTrapCut' || args[1].hole).map(([name, args]) => [name, args]), // (the slow one, once)
  ['bearingSeat', [bearing, { fit: 0.1, through: true, lead: 0.4, printer, at, into: '+z' }]],
  ['bearingSeat', [bearing, { fit: 0.1, lead: 0.2, printer, at, into: '+x' }]],
  ['lm8uuPocket', [linear, { fit: 0.1, clearance: 1, printer, at, into: '+z' }]],
  ['lm8uuPocket', [linear, { fit: 0.1, clearance: 1, through: true, printer, at, into: '+y' }]],
  ['plainBearing', [5, { fit: 0.1, length: 8, printer, at, into: '+z' }]],
  ['pulleyBore', [{ bore: 5 }, { length: 8, fit: 0.1, printer, at, into: '+x' }]],
  ['gabled', [[0, 5], [0, 3], [0, 4], 'x']], // prettier-ignore
  ['diamond', [3, 'x', 10]],
  ['anchor', [box, [2, 2], 'tl']],
  ['cut', [cube, jscad.transforms.translate([4, 0, 0], cube), 0.05]],
  ['seal', [cube, { within: 1e-5 }]],
  ['fromOutlines', [[ring]]],
  ['regionShape', [{ at: [1, 1], r: 2 }, 16]],
  ['regionShape', [{ at: [1, 1], size: [2, 2] }]],
  ['regionShape', [{ points: ring }]],
  ['regionShape', [{ rings: [ring] }]],
  ['solidRegion', [{ at, r: 2 }, 16]],
  ['solidRegion', [{ at, size: [2, 2, 2] }]],
  ['solidRegion', [{ at, r: 2, length: 5, axis: 'x', teardrop: '+z' }, 16]],
  ['optimisedOutline', [{ outlines: [ring], regions }, { segments: 16 }]],
  ['optimisedSolid', [{ mesh, regions: bodies }, { segments: 16 }]],
];
// Each number in a value, as the keys that lead to it (the sides a JSCAD solid is made of are not the caller's)
const numbers = (v, to = []) =>
  typeof v === 'number'
    ? [to]
    : v && typeof v === 'object' && !v.polygons
      ? Object.keys(v).flatMap((k) => numbers(v[k], [...to, k]))
      : [];
const put = (v, [k, ...rest], bad) =>
  k === undefined ? bad : Object.assign(Array.isArray(v) ? [...v] : { ...v }, { [k]: put(v[k], rest, bad) });
const { geom2, geom3 } = jscad.geometries;
const corners = (g) =>
  geom3.isA(g)
    ? geom3.toPolygons(g).flatMap((p) => p.vertices.map((v) => [...v]))
    : geom2.isA(g)
      ? geom2.toSides(g).flat()
      : numbers(g).map((to) => to.reduce((o, k) => o[k], g));
const sound = (g) => corners(g).flat().every((x) => typeof x === 'number' && Number.isFinite(x)); // prettier-ignore

test('one number given wrong in a sound call is refused with a code, or what is drawn has corners that are numbers', () => {
  const wrong = [];
  let refusals = 0;
  for (const [name, args] of CALLS) {
    assert.ok(sound(S[name](...args)), `${name} draws as it stands`);
    for (const to of numbers(args))
      for (const bad of [NaN, Infinity, 1e7, 1e-9, -1, 'x', null]) {
        const said = `${name}, ${to.join('.')} = ${typeof bad === 'string' ? `'${bad}'` : bad}`;
        try {
          if (!sound(S[name](...put(args, to, bad)))) wrong.push(`${said}: a corner that is no number`);
        } catch (e) {
          refusals++;
          if (!codes[e.code] || typeof e.field !== 'string' || !('got' in e)) wrong.push(`${said}: ${e}`);
        }
      }
  }
  assert.ok(refusals > 900, `the wrong numbers are refused (${refusals})`);
  assert.deepEqual(wrong, []);
});

test('an endless or huge number of things to draw is refused, not drawn until the memory is gone (issue #1129)', async () => {
  const comb = (pitch) => S.beltComb({ pitch, width: 6 }, { length: 20, height: 3, wall: 1 });
  for (const [f, field, got] of [
    [() => comb(1e-7), 'pitch', 1e-7],
    [() => S.vents({ count: 1e8, width: 2, pitch: 4, length: 10, depth: 3 }), 'count', 1e8],
    [() => S.nutTrapCut({ ...nut, hole_count: 1e8 }, { printer }), 'hole_count', 1e8],
    [() => S.text({ text: 'A', height: 5, stroke: 1, segments: Infinity }), 'segments', Infinity],
    [() => S.slab({ ...box, round: 2, segments: Infinity }), 'segments', Infinity],
    [() => S.solidRegion({ at, r: 2 }, 1e8), 'segments', 1e8],
  ]) {
    const e = await caught(f);
    assert.deepEqual([e.code, e.field, e.got], ['shapes.input', field, got], e.message);
  }
  assert.ok(sound(comb(0.1)), 'a fine pitch is still drawn');
  assert.ok(sound(S.slab({ ...box, round: 2, segments: 1000 })), 'and a very round corner');
});
