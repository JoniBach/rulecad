// Overhangs beside bridges, ring-shaped ceilings round holes, and ticks that a later finding contradicts (#382).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, islands } from '@rulecad/printcheck';

const { cuboid, cylinder } = jscad.primitives,
  { translate } = jscad.transforms,
  { union, subtract } = jscad.booleans,
  { hull } = jscad.hulls;
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [[...p.vertices[0]], [...p.vertices[i + 1]], [...p.vertices[i + 2]]]),
    );
const B = (lo, hi) =>
  translate(
    lo.map((l, k) => (l + hi[k]) / 2),
    cuboid({ size: lo.map((l, k) => hi[k] - l) }),
  );
const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const find = (found, code) => found.filter((x) => x.code === code);

// A wedge whose underside leans 60° from upright, and a block with fifteen 2 mm slots bridged at z 10
const wedge = hull(B([0, 0, 0], [10, 20, 0.01]), B([0, 0, 9.99], [10 + 10 * Math.tan((60 * Math.PI) / 180), 20, 10]));
const ribbed = subtract(
  B([38, 0, 0], [100, 40, 12]),
  ...Array.from({ length: 15 }, (_, i) => B([40 + i * 4, 2, -1], [42 + i * 4, 38, 10])),
);

test('a 60° overhang is reported however many bridges the part has elsewhere', () => {
  const alone = check(tris(wedge), printer),
    joined = check(tris(union(wedge, ribbed, B([0, 20, 0], [40, 24, 2]))), printer);
  assert.equal(find(alone, 'print.overhang.sliced')[0]?.level, 'warn', said(alone));
  const sliced = find(joined, 'print.overhang.sliced')[0];
  assert.equal(sliced?.level, 'warn', said(joined));
  // about the wedge's own area: the bridges add nothing to it, and take nothing from it
  assert.ok(Math.abs(sliced.values.area - find(alone, 'print.overhang.sliced')[0].values.area) < 60, said(joined));
  // the good twin: the slotted block alone, its bridges judged by the bridge check, has no sliced overhang
  const block = check(tris(ribbed), printer);
  assert.equal(find(block, 'print.overhang.sliced')[0]?.level, 'pass', said(block));
  assert.ok(
    find(block, 'print.bridge').length === 15 && find(block, 'print.bridge').every((x) => x.level === 'pass'),
    said(block),
  );
});

// A 30 × 30 × 12 mm plate with a through hole and a wider seat `deep` mm up from the bed; with `layer`, the hole starts
// that far above the seat's roof (a one-layer roof printed across the whole seat, drilled out after printing)
const plate = (hole, seat, { deep = 4, layer = 0, segments = 48 } = {}) =>
  tris(
    subtract(
      cuboid({ size: [30, 30, 12], center: [0, 0, 6] }),
      cylinder({ radius: hole / 2, height: 12 - deep - layer + 1, center: [0, 0, (deep + layer + 13) / 2], segments }),
      cylinder({ radius: seat / 2, height: 2 * deep, center: [0, 0, 0], segments }),
    ),
  );

test('a counterbore opening on the bed: the ring round the hole is a ledge as wide as the ring', () => {
  for (const [hole, seat] of [
    [3.5, 6.4],
    [5.6, 10.4],
    [9.1, 14.4],
  ]) {
    const found = check(plate(hole, seat), printer),
      ledge = find(found, 'print.ledge')[0],
      ring = (seat - hole) / 2;
    assert.equal(ledge?.level, 'warn', `seat ${seat} over ${hole}:\n${said(found)}`);
    assert.ok(
      Math.abs(ledge.values.reach - ring) < 0.2,
      `seat ${seat} over ${hole}: the ledge reaches ${ledge.values.reach} mm, the ring is ${ring} mm`,
    );
    // never a bridge measured across the hole (14.4 over 9.1 was a '5.3 mm bridge', twice the ring)
    assert.ok(!find(found, 'print.bridge').length, `seat ${seat} over ${hole}:\n${said(found)}`);
  }
  // the same at other numbers of sides: a boolean leaves sliver faces in the ring, and its outline round the hole in
  // pieces, which must not split the ring into ledges reaching further, nor bridges across the hole
  for (const segments of [32, 64])
    for (const [hole, seat] of [
      [3.5, 6],
      [3.5, 6.4],
    ]) {
      const found = check(plate(hole, seat, { segments }), printer, { slice: false }),
        ledges = find(found, 'print.ledge'),
        ring = (seat - hole) / 2;
      assert.ok(
        ledges.length === 1 && ledges[0].values.count === 1 && Math.abs(ledges[0].values.reach - ring) < 0.2,
        `seat ${seat} over ${hole}, ${segments} sides:\n${said(found)}`,
      );
      assert.ok(!find(found, 'print.bridge').length, `seat ${seat} over ${hole}, ${segments} sides:\n${said(found)}`);
    }
});

test('a counterbore on the bed no wider than the printer bridges is a bridge as wide as the seat', () => {
  // (the whole seat, hole filled in, is within the 5 mm bridge: lines run wall to wall across it, as across a nut
  // slot's roof with a screw hole up through it)
  for (const segments of [48, 64]) {
    const found = check(plate(2.5, 4.8, { segments }), printer, { slice: false }),
      bridge = find(found, 'print.bridge');
    assert.ok(
      bridge.length === 1 && bridge[0].level === 'pass' && Math.abs(bridge[0].values.span - 4.8) < 0.1,
      `${segments} sides:\n${said(found)}`,
    );
    assert.ok(!find(found, 'print.ledge').length, said(found));
  }
});

test('a seat roofed over by one layer is a bridge as wide as the seat; a counterbore opening upwards passes', () => {
  const roofed = check(plate(5.6, 10.4, { layer: 0.2 }), printer),
    bridge = find(roofed, 'print.bridge')[0];
  assert.equal(bridge?.level, 'warn', said(roofed));
  assert.ok(Math.abs(bridge.values.span - 10.4) < 0.3, `the roof spans the seat: ${bridge.values.span} mm`);
  assert.ok(!find(roofed, 'print.ledge').length, said(roofed));
  const small = check(plate(1.5, 4.4, { layer: 0.2 }), printer);
  assert.equal(find(small, 'print.bridge')[0]?.level, 'pass', said(small));
  assert.ok(!find(small, 'print.ledge').length, said(small));
  const upwards = check(
    tris(
      subtract(
        cuboid({ size: [30, 30, 12], center: [0, 0, 6] }),
        cylinder({ radius: 1.75, height: 20, center: [0, 0, 6], segments: 48 }),
        cylinder({ radius: 3.2, height: 4, center: [0, 0, 12], segments: 48 }),
      ),
    ),
    printer,
  );
  assert.ok(
    upwards.every((x) => x.level === 'pass'),
    said(upwards),
  );
});

test('no overhang tick sits above a ledge warning that contradicts it', () => {
  // a mushroom: a 5 mm stem 70 mm tall under a disc 96 mm across, its flat underside a 43 mm ledge all round
  const mushroom = union(
    cylinder({ radius: 5, height: 70, center: [0, 0, 35], segments: 48 }),
    cylinder({ radius: 48, height: 4, center: [0, 0, 72], segments: 96 }),
  );
  const found = check(tris(mushroom), printer);
  assert.equal(find(found, 'print.ledge')[0]?.level, 'warn', said(found));
  for (const code of ['print.overhang', 'print.overhang.sliced']) {
    const x = find(found, code)[0];
    assert.ok(x && x.level !== 'pass', `${code} is no tick when a ledge droops:\n${said(found)}`);
  }
  // a staircase of treads each narrower than a line has no sloped face, but its layers lean past 45°: the faces'
  // "no sloped overhangs" is no tick beside that
  const stairs = union(
    B([0, 0, 0], [5, 10, 8]),
    ...Array.from({ length: 30 }, (_, i) => B([0, 0, i * 0.2], [5 + i * 0.3, 10, i * 0.2 + 0.2001])),
  );
  const climbed = check(tris(stairs), printer);
  assert.equal(find(climbed, 'print.overhang.sliced')[0]?.level, 'warn', said(climbed));
  assert.notEqual(find(climbed, 'print.overhang')[0]?.level, 'pass', said(climbed));
  // a plain block still ticks both, and the words say what they measure
  const block = check(tris(B([0, 0, 0], [10, 10, 10])), printer);
  assert.equal(find(block, 'print.overhang')[0]?.level, 'pass');
  assert.match(
    find(block, 'print.overhang')[0].text,
    /no sloped overhangs past 45°; flat undersides are checked on their own/,
  );
  assert.equal(find(block, 'print.overhang.sliced')[0]?.level, 'pass');
});

test('a screw hole up through a bridged roof leaves it a bridge as wide as the roof', () => {
  // a 4 mm slot open to the bed, roofed at z 6, with a 3 mm hole up through the roof (a nut slot's, say): lines run
  // across the slot wall to wall, past the hole, so it is a 4 mm bridge, as it was with no hole
  const roof = check(
    tris(
      subtract(
        cuboid({ size: [30, 30, 12], center: [0, 0, 6] }),
        B([-2, -10, -1], [2, 10, 6]),
        cylinder({ radius: 1.5, height: 8, center: [0, 0, 9], segments: 48 }),
      ),
    ),
    printer,
  );
  assert.ok(!find(roof, 'print.ledge').length, said(roof));
  const bridge = find(roof, 'print.bridge');
  assert.ok(bridge.length === 1 && bridge[0].level === 'pass' && Math.abs(bridge[0].values.span - 4) < 0.1, said(roof));
});

test("a hole that ends right at a layer's middle is still a hole in that layer", () => {
  // a hole up from the bed to z 9.1, then a 45° cone: at 0.2 mm layers, 9.1 is a layer's middle, and the layer there
  // was drawn with the hole filled in, a 12.8 mm² overhang that the old sum of flat undersides hid
  const { cylinderElliptic } = jscad.primitives;
  const part = subtract(
    cuboid({ size: [20, 20, 14], center: [0, 0, 7] }),
    cylinder({ radius: 2.85, height: 9.1, center: [0, 0, 4.55], segments: 48 }),
    cylinderElliptic({
      startRadius: [2.85, 2.85],
      endRadius: [0.01, 0.01],
      height: 2.85,
      center: [0, 0, 9.1 + 1.425],
      segments: 48,
    }),
  );
  const sliced = islands(tris(part), { layer: 0.2, overhang: 45, line: 0.42 });
  assert.ok(sliced.overhang < 1, `${sliced.overhang} mm² of layers out past 45°`);
});
