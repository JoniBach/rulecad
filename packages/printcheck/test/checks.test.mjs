// Each print check run alone, on the smallest model that gives its finding (#487): check() is a loop over
// PRINT_CHECKS (and, part by part, PART_CHECKS), each a function of the context printContext makes. Where one check
// leaves something to another, the hand-over is tested here too: an island on a support's top is the breakaway's,
// and a tick another finding contradicts becomes a note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, printContext, notedTicks, PRINT_CHECKS, PART_CHECKS } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';
import { tri, union, translate, cuboid } from '../../../test/jscad.mjs';
import jscad from '@jscad/modeling';

const { rotateY } = jscad.transforms;

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5 };
const named = Object.fromEntries([...PRINT_CHECKS, ...PART_CHECKS].map((f) => [f.name, f]));
const alone = (name, polys, p = printer, options) => named[name](printContext(polys, p, options));
const codes = (found) => found.map((f) => `${f.level} ${f.code}`);
const cube = box([-5, -5, 0], [5, 5, 10]);

test('the lists hold the checks in the order check() runs them', () => {
  assert.deepEqual(
    PRINT_CHECKS.map((f) => f.name),
    [
      'fitsBed',
      'insideOut',
      'sitsOnBed',
      'slopedOverhang',
      'onBreakaway',
      'nearTheBed',
      'bridgesAndLedges',
      'partByPart',
      'closed',
    ],
  );
  assert.deepEqual(
    PART_CHECKS.map((f) => f.name),
    ['onePiece', 'tipsInAir', 'unsliced', 'firstLayerSprawl', 'firstLayerApart', 'slicedOverhang', 'slicedIslands'],
  );
  // a cube: every check's finding, in the lists' order
  assert.deepEqual(codes(check(cube, printer)), [
    'pass print.bed',
    'pass print.base',
    'pass print.overhang',
    'pass print.pieces',
    'pass print.island',
    'pass print.overhang.sliced',
    'pass print.islands',
    'pass print.closed',
  ]);
});

test('fitsBed: a part longer than the bed fails; one that fits turned a quarter says so', () => {
  assert.deepEqual(codes(alone('fitsBed', box([0, 0, 0], [300, 10, 10]))), ['fail print.bed']);
  const [turned] = alone('fitsBed', box([0, 0, 0], [240, 10, 10]), { ...printer, bed: [200, 250, 200] });
  assert.equal(turned.values.turned, true);
  assert.match(turned.text, /turned a quarter turn on the bed, it fits/);
});

test('insideOut: a solid with every face reversed is inside out, and check() stops there', () => {
  const reversed = cube.map((f) => [...f].reverse());
  assert.deepEqual(codes(alone('insideOut', reversed)), ['fail print.inside-out']);
  assert.deepEqual(alone('insideOut', cube), []);
  assert.equal(named.insideOut.ends, true);
  assert.deepEqual(codes(check(reversed, printer)), ['pass print.bed', 'fail print.inside-out']);
});

test('sitsOnBed: a part raised off the bed fails; one on it passes with its area', () => {
  // (off the bed, its flat underside isn't on it: no tick for it)
  assert.deepEqual(codes(alone('sitsOnBed', box([-5, -5, 3], [5, 5, 13]))), ['fail print.off-bed']);
  const [onBed] = alone('sitsOnBed', cube);
  assert.equal(onBed.code, 'print.base');
  assert.ok(Math.abs(onBed.values.area - 100) < 1e-9);
});

test('slopedOverhang: faces past the limit warn, or are a note when the layers are sliced', () => {
  // a 6 mm cube stood on an edge: its two lower faces lean 45° out, past a 30° printer's limit
  const steep = { ...printer, overhang: 30 },
    { layer, ...unsliced } = steep;
  const onEdge = tri(translate([0, 0, 3 * Math.SQRT2], rotateY(Math.PI / 4, cuboid({ size: [6, 6, 6] }))));
  assert.equal(layer, 0.2);
  assert.deepEqual(codes(alone('slopedOverhang', onEdge, unsliced)), ['warn print.overhang']);
  assert.deepEqual(codes(alone('slopedOverhang', onEdge, steep)), ['info print.overhang']);
  assert.deepEqual(codes(alone('slopedOverhang', cube)), ['pass print.overhang']);
});

test('onBreakaway: an underside one support gap over a top rests on a breakaway support', () => {
  const pillar = box([-3, -3, 0], [3, 3, 0.8]);
  assert.deepEqual(codes(alone('onBreakaway', [...pillar, ...box([-2, -2, 1], [2, 2, 5])])), ['pass print.breakaway']);
  assert.deepEqual(alone('onBreakaway', cube), []);
});

test('nearTheBed: an underside within a breakaway gap of the bed is laid down with the first layers', () => {
  const found = alone('nearTheBed', [...cube, ...box([20, 0, 0.2], [30, 10, 2])]);
  assert.deepEqual(codes(found), ['pass print.bed-near']);
  assert.ok(Math.abs(found[0].values.area - 100) < 1e-9);
});

test('bridgesAndLedges: a bridge past the limit, an underside in mid-air and a ledge, each at its height', () => {
  const bridge = tri(
    union(
      translate([-5, 0, 5], cuboid({ size: [2, 4, 10] })),
      translate([5, 0, 5], cuboid({ size: [2, 4, 10] })),
      translate([0, 0, 11], cuboid({ size: [12, 4, 2] })),
    ),
  );
  assert.deepEqual(codes(alone('bridgesAndLedges', bridge)), ['warn print.bridge']);
  const pillar = box([-3, -3, 0], [3, 3, 0.8]);
  assert.deepEqual(codes(alone('bridgesAndLedges', [...pillar, ...box([-2, -2, 4], [2, 2, 8])])), [
    'warn print.mid-air',
  ]);
  const tee = tri(
    union(translate([0, 0, 5], cuboid({ size: [4, 4, 10] })), translate([0, 0, 11], cuboid({ size: [20, 4, 2] }))),
  );
  assert.deepEqual(codes(alone('bridgesAndLedges', tee)), ['warn print.ledge']);
});

test('partByPart: each part printed through PART_CHECKS in turn', () => {
  const two = [...box([0, 0, 0], [5, 5, 5]), ...box([20, 0, 0], [25, 5, 5])];
  const parts = [{ triangles: box([0, 0, 0], [5, 5, 5]) }, { triangles: box([20, 0, 0], [25, 5, 5]) }];
  assert.deepEqual(codes(alone('partByPart', two, printer, { parts, slice: false })), [
    'pass print.pieces',
    'pass print.island',
    'info print.unsliced',
    'pass print.pieces',
    'pass print.island',
    'info print.unsliced',
  ]);
});

test('closed: a box with a face missing has holes in its surface', () => {
  assert.deepEqual(codes(alone('closed', cube.slice(2))), ['warn print.closed']);
  assert.deepEqual(codes(alone('closed', cube)), ['pass print.closed']);
});

// The part checks, each alone: the context, and one part as printContext's prints gives it
const part = (polys, p = printer, options) => {
  const ctx = printContext(polys, p, options);
  return [ctx, ctx.prints[0]];
};

test('onePiece: two boxes apart are two pieces, one loose', () => {
  const [ctx, one] = part([...cube, ...box([20, 0, 0], [22, 2, 2])]);
  assert.deepEqual(codes(named.onePiece(ctx, one)), ['warn print.pieces']);
});

test('tipsInAir: a tip hanging down with nothing under it starts in mid-air', () => {
  // a tip's lowest point 4 mm up, nothing under it
  const [ctx, one] = part(cube);
  const tip = { ...one, shape: { tips: [[0, 0, 4]] } };
  assert.deepEqual(codes(named.tipsInAir(ctx, tip)), ['warn print.island']);
  assert.deepEqual(codes(named.tipsInAir(ctx, one)), ['pass print.island']);
});

test('unsliced: slice: false says the layers are left out, and the sliced checks find nothing', () => {
  const [ctx, one] = part(cube, printer, { slice: false });
  assert.deepEqual(codes(named.unsliced(ctx, one)), ['info print.unsliced']);
  for (const name of ['firstLayerSprawl', 'firstLayerApart', 'slicedOverhang', 'slicedIslands'])
    assert.deepEqual(named[name](ctx, one), [], name);
  assert.deepEqual(named.unsliced(...part(cube)), []);
});

test('firstLayerSprawl: a big part whose first layer is all edge warns', () => {
  const [ctx] = part(cube),
    wide = { tris: box([0, 0, 0], [100, 10, 1]), sliced: { firstSprawl: 9 } };
  assert.deepEqual(codes(named.firstLayerSprawl(ctx, wide)), ['warn print.first-layer.sprawl']);
  assert.deepEqual(named.firstLayerSprawl(ctx, { ...wide, sliced: { firstSprawl: 1 } }), []);
});

test('firstLayerApart: two bodies printed in place too near on the first layer print as one', () => {
  const p = { ...printer, foot: 0.2, print_gap: 0.3 },
    near = printContext([...box([0, 0, 0], [5, 5, 5]), ...box([5.4, 0, 0], [10, 5, 5])], p);
  assert.equal(near.firstGap, 0.7);
  assert.deepEqual(codes(named.firstLayerApart(near, near.prints[0])), ['warn print.first-layer']);
  const far = printContext([...box([0, 0, 0], [5, 5, 5]), ...box([10, 0, 0], [15, 5, 5])], p);
  assert.deepEqual(codes(named.firstLayerApart(far, far.prints[0])), ['pass print.first-layer']);
});

test('slicedOverhang: layers lying out past the one below warn', () => {
  const [ctx, one] = part(cube);
  assert.deepEqual(codes(named.slicedOverhang(ctx, { ...one, sliced: { overhang: 10 } })), [
    'warn print.overhang.sliced',
  ]);
  assert.deepEqual(codes(named.slicedOverhang(ctx, one)), ['pass print.overhang.sliced']);
});

test('slicedIslands: a region with nothing under it is an island, unless it starts on a breakaway support', () => {
  const [ctx, one] = part(cube);
  const island = { area: 4, z: 5, at: [0, 0, 5], cells: [[0, 0]] };
  assert.deepEqual(codes(named.slicedIslands(ctx, { ...one, sliced: { islands: [island], layers: 50 } })), [
    'warn print.islands',
  ]);
  // the hand-over: an underside the breakaway finding counts as resting on a top, just under the island, over the top
  const square = [
    [-1, -1, 4.9],
    [1, -1, 4.9],
    [1, 1, 4.9],
    [-1, 1, 4.9],
  ];
  const resting = { ...ctx, undersides: { resting: [{ z: 4.9, p: square, tops: [square] }] } };
  assert.deepEqual(codes(named.slicedIslands(resting, { ...one, sliced: { islands: [island], layers: 50 } })), [
    'pass print.islands',
  ]);
});

test("notedTicks: a tick another finding contradicts becomes a note, and the findings given aren't changed", () => {
  const found = [
    {
      level: 'pass',
      text: 'no sloped overhangs past 45°; flat undersides are checked on their own',
      code: 'print.overhang',
    },
    { level: 'warn', text: 'a ledge', code: 'print.ledge' },
  ];
  const noted = notedTicks(found);
  assert.equal(noted[0].level, 'info');
  assert.equal(noted[0].text, 'no sloped overhangs past 45°, but another finding here says part of it needs support');
  assert.equal(found[0].level, 'pass');
  assert.deepEqual(notedTicks([found[0]]), [found[0]]);
});

test("printContext refuses a printer it can't read, as check() does, so a check run alone can't pass what it can't measure", () => {
  // (with no overhang, the sloped-overhang check alone said "no sloped overhangs past undefined°", a tick)
  assert.throws(() => alone('slopedOverhang', cube, { bed: 256 }), /the printer's "overhang" is needed/);
  assert.throws(() => printContext(cube, { overhang: 45 }), /the printer's "bed" is needed/);
  assert.throws(() => printContext(cube, { ...printer, layer: 0 }), /the printer's "layer" must be a number above 0/);
});

test("the lists can't be changed: check() runs them for everything that imports printcheck", () => {
  assert.ok(Object.isFrozen(PRINT_CHECKS) && Object.isFrozen(PART_CHECKS));
  assert.throws(() => PRINT_CHECKS.push(() => []), TypeError);
});
