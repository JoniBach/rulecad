// Every solid @rulecad/shapes draws is closed: each edge of each face has exactly one edge running back along it, so
// Manifold reads it without falling back to JSCAD, printcheck sees no holes that are not there, and slicers need not
// repair it (issue #410). Checked two ways: by the edges themselves (test/closed.mjs, no Manifold), and by unioning
// the shape in the manifold engine, which counts a fallback for any solid it cannot read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import * as S from '@rulecad/shapes';
import { assertClosed, edgeCheck } from '../../../test/closed.mjs';

const printer = { hole_comp: 0.1, fit: 0.2, press: 0.05, slip: 0.1, layer: 0.2, line: 0.42, overhang: 45, bridge: 5 };
const DIRECTIONS = ['+x', '-x', '+y', '-y', '+z', '-z'];
// A flat-head screw's hole and head (ISO 10642, the hole a clearance one), M2 to M8
const SCREWS = {
  M2: [2.4, 4.4],
  M2_5: [2.9, 5.5],
  M3: [3.4, 6.72],
  M4: [4.5, 8.96],
  M5: [5.5, 11.2],
  M6: [6.6, 13.44],
  M8: [9, 17.92],
};
const b608 = { bore: 8, outer_diameter: 22, width: 7 },
  b625 = { bore: 5, outer_diameter: 16, width: 5 },
  lm8 = { bore: 8, outer_diameter: 15, length: 24 },
  t8nut = {
    flange_diameter: 22,
    flange_thickness: 3.5,
    body_diameter: 10.2,
    length: 15,
    hole_circle: 16,
    hole_count: 4,
    hole_diameter: 3.5,
  };

// Every solid the package draws, at a few sizes and every way it can face
const cases = [];
const add = (name, make) => cases.push([name, make]);
for (const [m, [hole, head]] of Object.entries(SCREWS))
  for (const into of DIRECTIONS)
    add(`countersink ${m} ${into}`, () => S.countersinkCut({ hole, head, length: 20, into }));
add('countersink shorter than its cone', () => S.countersinkCut({ hole: 3.4, head: 6.72, length: 1, into: '+x' }));
add('countersink across, no teardrop', () =>
  S.countersinkCut({ hole: 3.4, head: 6.72, length: 9, into: '+y', teardrop: false }),
);
for (const into of ['+x', '-y']) {
  add(`teardropHole ${into}`, () => S.teardropHole({ d: 3.4, length: 12, into }));
  add(`teardropHole ${into} through`, () => S.teardropHole({ d: 8, length: 5, into, through: true }));
}
for (const into of DIRECTIONS) {
  add(`nutPocket ${into}`, () => S.nutPocketCut({ flats: 5.5, height: 2.4, hole: 3.4, into }));
  add(`wallOpening ${into}`, () =>
    S.wallOpening({ width: 12, height: 6, depth: 3, into: into.endsWith('z') ? '+x' : into, bridge: 5 }),
  );
  for (const [name, b] of [
    ['608', b608],
    ['625', b625],
  ]) {
    add(`bearingSeat ${name} ${into}`, () => S.bearingSeat(b, { printer, into }));
    add(`bearingSeat ${name} ${into} slip through`, () =>
      S.bearingSeat(b, { printer, into, fit: 'slip', through: true, relief: 4 }),
    );
  }
  add(`bearingSeat 608 ${into} with a lead`, () => S.bearingSeat(b608, { printer, into, lead: 0.6 }));
  add(`lm8uuPocket ${into}`, () => S.lm8uuPocket(lm8, { printer, into }));
  add(`lm8uuPocket ${into} through`, () => S.lm8uuPocket(lm8, { printer, into, through: true, fit: 'slip' }));
  add(`plainBearing ${into}`, () => S.plainBearing(8, { printer, length: 10, into }));
  add(`pulleyBore ${into}`, () => S.pulleyBore({ bore: 5 }, { printer, length: 8, into, through: true }));
}
add('plainBearing bush', () => S.plainBearing(8, { printer, length: 10, wall: 3 }));
add('crushRibs', () =>
  S.crushRibs({
    at: [
      [-5, 0],
      [5, 0],
      [0, 5],
    ],
    into: [
      [1, 0],
      [-1, 0],
      [0, -1],
    ],
    z: [0, 4],
    radius: 0.8,
    protrude: 0.3,
  }),
);
add('crushRibs that cross', () =>
  S.crushRibs({
    at: [
      [0, 0],
      [0.5, 0],
    ],
    into: [[1, 0]],
    z: [0, 4],
    radius: 0.8,
    protrude: 0.3,
  }),
);
// A cable's plug and overmould (plug(): a reference solid, one closed piece), flat and round, every way in
const usbc = { plug_width: 8.25, plug_height: 2.4, plug_length: 6.65, overmould_width: 12.35, overmould_height: 6.5 },
  barrel = { plug_diameter: 5.5, plug_length: 9.5, overmould_diameter: 10, overmould_length: 20 };
for (const into of DIRECTIONS) {
  add(`plug usb-c ${into}`, () => S.plug(usbc, { into, length: 20, at: [1, 2, 3] }));
  add(`plug barrel ${into}`, () => S.plug(barrel, { into }));
}
add('nutTrap T8', () => S.nutTrapCut(t8nut, { printer }));
add('nutTrap T8, shallow, screws given', () => S.nutTrapCut(t8nut, { printer, hole: 3.2, depth: 8, at: [1, 2, 20] }));
add('nutTrap, six screws', () => S.nutTrapCut({ ...t8nut, hole_count: 6, hole_circle: 17 }, { printer }));
add('shaftShoulder', () => S.shaftShoulder(8, { shoulder: 12, height: 3 }));
add('clipGroove', () => S.clipGroove(8, { width: 1, depth: 0.5 }));
add('beltClamp', () => S.beltComb({ pitch: 2, width: 6 }, { length: 20, height: 4, wall: 2 }));
add('beltClamp, odd length', () =>
  S.beltComb({ pitch: 2, width: 9 }, { length: 15.3, height: 3, wall: 1.5, at: [1, 2, 3] }),
);
for (const corner of [{ round: 6 }, { bevel: 4 }, {}, { round: 1 }]) {
  const o = { width: 72, height: 40, ...corner },
    tag = JSON.stringify(corner);
  add(`slab ${tag}`, () => S.slab({ ...o, depth: 20, bottom: 0.4, top: 2 }));
  add(`slab ${tag} square`, () => S.slab({ ...o, depth: 20 }));
  add(`shell ${tag}`, () => S.shell({ ...o, depth: 20, wall: 2, floor: 1.6, bottom: 0.4 }));
  add(`shell ${tag} upright edges`, () => S.shell({ ...o, depth: 30, wall: 2.1, floor: 2 }));
  add(`lid ${tag}`, () => S.lid({ ...o, thick: 2.4, edge: 1.2, wall: 2, fit: 0.2, lip: 2, ring: 1.2 }));
  add(`lid ${tag} plate only`, () => S.lid({ ...o, thick: 2, edge: 0.4 }));
}
add('gabled', () => S.gabled([0, 10], [0, 3], [0, 4]));
add('gabled along x', () => S.gabled([0, 3], [0, 10], [0, 4], 'x'));
add('diamond', () => S.diamond(2));
add('diamond along x', () => S.diamond(3, 'x', 6));
add('vents', () => S.vents({ count: 5, width: 2, pitch: 4, length: 10, depth: 2 }));
add('vents that cross', () => S.vents({ count: 3, width: 3, pitch: 2, length: 10, depth: 2 }));
for (const axis of ['x', 'y', 'z'])
  for (const teardrop of [undefined, axis === 'z' ? '+x' : '+z'])
    add(`solidRegion ${axis} ${teardrop ?? 'round'}`, () =>
      S.solidRegion({ at: [1, 2, 3], r: 2, length: 6, axis, teardrop }),
    );
add('solidRegion box', () => S.solidRegion({ at: [1, 2, 3], size: [4, 5, 6] }));

test('every solid shapes draws is closed: each edge has one edge running back along it', () => {
  const faults = [];
  for (const [name, make] of cases) {
    try {
      assertClosed(make(), name);
    } catch (e) {
      faults.push(e.message.slice(0, 160));
    }
  }
  assert.deepEqual(faults, [], `${faults.length} of ${cases.length} are not closed`);
});

test('Manifold reads every one without falling back to JSCAD', async () => {
  const o = await S.ops('manifold');
  const touch = jscad.primitives.cuboid({ size: [0.5, 0.5, 0.5], center: [100, 100, 100] });
  const fell = [];
  for (const [name, make] of cases) {
    const before = o.stats.fallbacks;
    o.union(make(), touch);
    if (o.stats.fallbacks > before) fell.push(name);
  }
  assert.deepEqual(fell, [], 'these fell back to JSCAD');
});

test('seal: joins the seams a JSCAD union leaves, and moves nothing', () => {
  const { cuboid } = jscad.primitives,
    { union } = jscad.booleans,
    { measureVolume, measureBoundingBox } = jscad.measurements;
  // two blocks side by side, one taller: the shorter one's top edge meets the taller one's side part way along it
  const raw = union(
    cuboid({ size: [10, 10, 10], center: [0, 0, 5] }),
    cuboid({ size: [10, 6, 4], center: [10, 0, 2] }),
  );
  assert.ok(edgeCheck(raw).open > 0, 'JSCAD leaves seams here');
  const sealed = S.seal(raw);
  assertClosed(sealed, 'the sealed union');
  assert.ok(Math.abs(measureVolume(sealed) - measureVolume(raw)) < 1e-6);
  assert.deepEqual(measureBoundingBox(sealed), measureBoundingBox(raw));
  // a closed solid comes back as it was
  const box = cuboid({ size: [3, 4, 5] });
  assert.equal(S.seal(box), box);
  // a solid whose only fault is a corner a hair (5 millionths of a mm) from where its neighbours have it: the corners
  // joined, so it comes back closed, not as it was
  const { geom3, poly3 } = jscad.geometries;
  const nudged = geom3.create(
    geom3
      .toPolygons(box)
      .map((p, n) => poly3.create(p.vertices.map((v, i) => (n === 0 && i === 0 ? [v[0] + 5e-6, v[1], v[2]] : [...v])))),
  );
  assert.ok(edgeCheck(nudged).open > 0, 'the nudged corner leaves edges open');
  assertClosed(S.seal(nudged), 'the sealed, nudged box');
  assert.throws(() => S.seal(jscad.primitives.square({ size: 2 })), /JSCAD solid/);
  assert.throws(() => S.seal(box, { within: 0 }), /within is a distance above 0/);
  // a distance with no end would join every corner into one
  assert.throws(() => S.seal(box, { within: Infinity }), /within is a distance above 0/);
  assert.throws(() => S.seal(box, { within: NaN }), /within is a distance above 0/);
});

test('the redrawn cutters keep their sizes', () => {
  const { measureBoundingBox } = jscad.measurements;
  // each corner of the box within 0.01 mm of the one given (a circle of flat faces falls a hair short of its radius)
  const near = (g, want, what) => {
    const got = measureBoundingBox(g);
    assert.ok(
      got.every((p, i) => p.every((x, k) => Math.abs(x - want[i][k]) <= 0.01)),
      `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`,
    );
  };
  // a countersink across: its head 6.72 wide, the teardrop's point r√2 up, from 0.1 outside the face to 20 in
  near(
    S.countersinkCut({ hole: 3.4, head: 6.72, length: 20, into: '+x' }),
    [
      [-0.1, -3.36, -3.36],
      [20, 3.36, 3.36 * Math.SQRT2],
    ],
    'countersink',
  );
  // a bearing seat across: the pocket 22.05 across (22 + 0.1 hole_comp - 0.05 press), 7 deep, relief 1 past it
  const seat = S.bearingSeat(b608, { printer, into: '+y' });
  assert.equal(seat.seat.pocket, 22.05);
  near(
    seat,
    [
      [-11.025, -0.1, -11.025],
      [11.025, 8, 11.025 * Math.SQRT2],
    ],
    'bearing seat',
  );
  // an LM8UU's pocket down from a top face: the pocket 15.05 across, 24 deep, the rod's way on 2 more
  near(
    S.lm8uuPocket(lm8, { printer }),
    [
      [-7.525, -7.525, -26],
      [7.525, 7.525, 0.1],
    ],
    'LM8UU pocket',
  );
  // a countersink shorter than its cone (1 mm, the cone 1.66 deep) keeps the whole cone, so the head still sits flush,
  // going down and across alike
  near(
    S.countersinkCut({ hole: 3.4, head: 6.72, length: 1 }),
    [
      [-3.36, -3.36, -1.66],
      [3.36, 3.36, 0.1],
    ],
    'short countersink',
  );
  near(
    S.countersinkCut({ hole: 3.4, head: 6.72, length: 1, into: '+x' }),
    [
      [-0.1, -3.36, -3.36],
      [1.66, 3.36, 3.36 * Math.SQRT2],
    ],
    'short countersink across',
  );
  // a belt clamp: the block 20 long and 10 across, 4 high, its teeth 0.75 more
  near(
    S.beltComb({ pitch: 2, width: 6 }, { length: 20, height: 4, wall: 2 }),
    [
      [-10, -5, 0],
      [10, 5, 4.75],
    ],
    'belt clamp',
  );
});

test('cut from a block with JSCAD, a bearing seat and countersinks across leave no phantom holes or points in mid-air', async () => {
  const { check } = await import('@rulecad/printcheck');
  const { cuboid } = jscad.primitives,
    { subtract } = jscad.booleans;
  const PRINTER = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42, print_gap: 0.3 };
  const findings = (g) =>
    check(
      jscad.geometries.geom3.toPolygons(g).map((p) => p.vertices),
      PRINTER,
    )
      .filter((f) => f.level !== 'pass' && f.level !== 'info')
      .map((f) => `${f.code}: ${f.text.slice(0, 80)}`);
  // the review's case: a 608's seat across a 50 mm block gave print.closed, two edges with nothing on the other side
  const block = cuboid({ size: [50, 50, 30], center: [0, 0, 15] });
  assert.deepEqual(findings(subtract(block, S.bearingSeat(b608, { printer, into: '+x', at: [-25, 0, 15] }))), []);
  // and countersinks across a 40 mm block, M4 to M8, gave print.island, a point starting in mid-air
  const small = cuboid({ size: [40, 40, 24], center: [0, 0, 12] });
  for (const m of ['M4', 'M5', 'M6', 'M8']) {
    const [hole, head] = SCREWS[m];
    assert.deepEqual(
      findings(subtract(small, S.countersinkCut({ hole, head, length: 40, into: '+x', at: [-20, 0, 12] }))),
      [],
      m,
    );
  }
});
