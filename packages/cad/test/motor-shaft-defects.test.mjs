// Seeded defects for the motor and shaft checks (issue #390), held at lib/motors.mjs as an assembly's check calls them
// (as test/defects/checks/motor-loads.mjs does): loads with no motor to carry them, a motor asked to turn faster than
// it can, and a shaft fit that names no motor, a part that is not there, a hub off the shaft, a bore too slack or with
// nothing round the shaft, and too little shaft in the bore. Each gives its code at fail or warn; the same assembly
// made right passes. scripts/check-codes.mjs lists every finding code cad gives that still has no such case. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { motorModel } from '@rulecad/motors';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { motorChecks, shaftFit } from '../lib/motors.mjs';
import { momentChecks } from '../lib/loads.mjs';
import { runningChecks } from '../lib/seats.mjs';
import { kitPrinter } from '../lib/printer.mjs';
import { firstByCode, relClose } from '../../../test/assert.mjs';

const helpers = { placeItems, jointValues, mul };
// the axis along +y: a frame whose z is the world's y; and the identity
const AXIS = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const trianglesOf = (g) =>
  jscad.geometries.geom3.toPolygons(g).flatMap((p) => {
    const v = p.vertices;
    return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
  });
// The findings f(level, text, card, extra) gathers, as an assembly's check makes them
const gather = () => {
  const found = [];
  return { found, f: (level, text, card, extra = {}) => found.push({ level, text, ...extra }) };
};
// A project's printer as an assembly carries it, giving these figures and the X1C's for the rest (its name: mine)
const printerWith = (figures) => ({
  ...kitPrinter(),
  name: 'mine',
  figure: (k) => (k in figures ? { value: figures[k], rule: `mine.${k}` } : kitPrinter().figure(k)),
});
const levelsOf = (found, code) => found.filter((x) => x.code === code).map((x) => x.level);

// A motor (its model by name) on a horizontal axis turning a PLA arm 100 × 20 × 10 mm; spec: the motor item's own
// fields (speed in rpm); drives: false for an assembly with the arm's load and no motor
function arm(motor, { spec = {}, drives = true } = {}) {
  const model = motorModel(motor),
    motion = {
      items: [['m', ...AXIS], ['arm']],
      joints: [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-180, 180, 0]] }],
      drives: drives ? [{ item: 0, id: 'm', model, spec: { model: motor, drives: 'j', ...spec }, joint: 'j' }] : [],
      loads: [{ mass: 0.01, item: 1, frame: [1, 0, 0, 100, 0, 1, 0, 0, 0, 0, 1, 0] }],
      gravity: [0, 0, -1],
      meshes: [],
    };
  const box = jscad.primitives.cuboid({ size: [100, 20, 10], center: [62, 0, 0] });
  return { motion, a: {}, parts: [{ item: 'arm', triangles: trianglesOf(box) }], objects: [], fits: [], project: null };
}

test('loads with no motor to carry them warn; with a motor they are checked against it', () => {
  let g = gather();
  motorChecks(arm('nema17', { drives: false }), g.f, helpers, 'pla');
  assert.deepEqual(levelsOf(g.found, 'motor.loads'), ['warn'], JSON.stringify(g.found));
  g = gather();
  motorChecks(arm('nema17'), g.f, helpers, 'pla');
  assert.deepEqual(levelsOf(g.found, 'motor.loads'), []);
  assert.deepEqual(levelsOf(g.found, 'motor.model'), ['info'], 'the motor is named');
  assert.ok(levelsOf(g.found, 'motor.torque').length, JSON.stringify(g.found));
});

test('a motor asked to turn faster than it can fails motor.speed; at a speed it can, it says how fast the joint moves', () => {
  let g = gather();
  motorChecks(arm('nema17', { spec: { speed: 5000 } }), g.f, helpers, 'pla');
  assert.deepEqual(levelsOf(g.found, 'motor.speed'), ['fail'], JSON.stringify(g.found));
  g = gather();
  motorChecks(arm('nema17', { spec: { speed: 60 } }), g.f, helpers, 'pla');
  assert.deepEqual(levelsOf(g.found, 'motor.speed'), ['info'], JSON.stringify(g.found));
});

// The hub's parts and a motor standing on the world's origin, its shaft up +z, as a built assembly
const onShaft = (parts, motor = 'sg90') => ({
  motion: {
    items: [
      ['m', ...I],
      ['hub', ...I],
    ],
    joints: [],
    drives: [{ item: 0, id: 'm', model: motorModel(motor), spec: { model: motor }, joint: null }],
    loads: [],
    meshes: [],
  },
  a: {},
  parts,
  objects: [],
  fits: [],
});

const textsOf = (found, code) => found.filter((x) => x.code === code).map((x) => [x.level, x.text]);

// A motor standing on the world's origin, its shaft up +z, and a hub on it: a ring outside 8 mm across, from z0 to z1,
// around a bore of `bore` mm (a D where `flat` gives the flat's distance from the axis), or no bore at all (0). turn: the
// hub turned about the shaft, degrees; outside: its radius; sides: how many facets it and its bore are drawn with;
// holeComp: how much smaller across a printed hole comes out; square: the bore square, not round; cut: a slot [width, from,
// to, way] along the whole hub, from and to in mm out from the axis, way the side it is on, degrees round
function hub(
  motor,
  { bore = 0, flat, z0, z1, fit = {}, turn = 0, outside = 8, sides = 72, holeComp = 0.1, square = false, cut },
) {
  const { cylinder, cuboid } = jscad.primitives,
    { subtract, intersect } = jscad.booleans,
    h = z1 - z0,
    mid = (z0 + z1) / 2;
  let ring = cylinder({ radius: outside, height: h, center: [0, 0, mid], segments: sides });
  if (bore) {
    let hole = square
      ? cuboid({ size: [bore, bore, h + 2], center: [0, 0, mid] })
      : cylinder({ radius: bore / 2, height: h + 2, center: [0, 0, mid], segments: sides });
    if (flat != null)
      hole = intersect(hole, cuboid({ size: [20, 10 + flat, h + 2], center: [0, flat - (10 + flat) / 2, mid] }));
    ring = subtract(ring, hole);
  }
  if (cut) {
    const [wide, from, to, way] = cut,
      slot = cuboid({ size: [to - from, wide, h + 2], center: [(from + to) / 2, 0, mid] });
    ring = subtract(ring, jscad.transforms.rotateZ((way * Math.PI) / 180, slot));
  }
  if (turn) ring = jscad.transforms.rotateZ((turn * Math.PI) / 180, ring);
  const s = onShaft([{ item: 'hub', triangles: trianglesOf(ring) }], motor);
  const x = { a: 'hub', b: 'm', shaft: 'slide', note: 'The hub on the shaft', ...fit },
    g = gather();
  shaftFit(x, { ...s, printer: printerWith({ hole_comp: holeComp }) }, g.f, { ...helpers, materialName: 'pla' });
  return g.found;
}

test('a shaft fit that names no motor, or a part that is not there, fails by name', () => {
  // (an SG90's round shaft runs 13.3 to 16.6 mm up)
  let found = hub('sg90', { bore: 4.9, z0: 13, z1: 17, fit: { a: 'hub', b: 'hub' } });
  assert.deepEqual(levelsOf(found, 'shaft.motor'), ['fail'], JSON.stringify(found));
  found = hub('sg90', { bore: 4.9, z0: 13, z1: 17, fit: { a: 'lid', b: 'm' } });
  assert.deepEqual(levelsOf(found, 'shaft.part'), ['fail'], JSON.stringify(found));
  found = hub('sg90', { bore: 4.9, z0: 13, z1: 17 });
  assert.deepEqual([...levelsOf(found, 'shaft.motor'), ...levelsOf(found, 'shaft.part')], []);
});

test('a hub off the shaft, a bore too slack, and a hub with nothing round the shaft each fail; a bore that fits passes', () => {
  let found = hub('sg90', { bore: 4.9, z0: 30, z1: 34 });
  assert.deepEqual(levelsOf(found, 'shaft.seat'), ['fail'], JSON.stringify(found));
  found = hub('sg90', { bore: 7, z0: 13, z1: 17 }); // 1.15 mm clear of the shaft
  assert.deepEqual(levelsOf(found, 'shaft.bore'), ['fail'], JSON.stringify(found));
  // a part on the shaft's line that does not go round it: half a ring
  const { cylinder, cuboid } = jscad.primitives;
  {
    const half = jscad.booleans.intersect(
      jscad.booleans.subtract(
        cylinder({ radius: 8, height: 4, center: [0, 0, 15], segments: 72 }),
        cylinder({ radius: 2.45, height: 6, center: [0, 0, 15], segments: 72 }),
      ),
      cuboid({ size: [20, 10, 6], center: [0, 5, 15] }),
    );
    const s = {
      motion: {
        items: [
          ['m', ...I],
          ['hub', ...I],
        ],
        joints: [],
        drives: [{ item: 0, id: 'm', model: motorModel('sg90'), spec: { model: 'sg90' }, joint: null }],
        loads: [],
        meshes: [],
      },
      a: {},
      parts: [{ item: 'hub', triangles: trianglesOf(half) }],
      objects: [],
      fits: [],
    };
    const g = gather();
    shaftFit({ a: 'hub', b: 'm', shaft: 'slide' }, s, g.f, { ...helpers, materialName: 'pla' });
    assert.deepEqual(levelsOf(g.found, 'shaft.bore'), ['fail'], JSON.stringify(g.found));
    assert.match(g.found.find((x) => x.code === 'shaft.bore').text, /doesn't go round it/);
  }
  found = hub('sg90', { bore: 4.9, z0: 13, z1: 17 }); // 0.1 mm a side
  assert.deepEqual([...levelsOf(found, 'shaft.seat'), ...levelsOf(found, 'shaft.bore')], [], JSON.stringify(found));
});

test('too little shaft in the bore warns shaft.grip; a hub along the whole flat passes', () => {
  // an SG90's spline is 3.3 mm long, under the 7 mm (1.5 diameters) a bore should grip
  let found = hub('sg90', { bore: 4.9, z0: 13, z1: 17 });
  assert.deepEqual(levelsOf(found, 'shaft.grip'), ['warn'], JSON.stringify(found));
  // a NEMA 17's 5 mm D shaft, its flat 2 mm from the axis along its top 15 mm, in a D bore 5.2 mm across along 20 mm
  found = hub('nema17', { bore: 5.2, flat: 2.1, z0: 4, z1: 24 });
  assert.deepEqual(levelsOf(found, 'shaft.grip'), ['pass'], JSON.stringify(found));
});

// ---------- a figure that is not a number never passes (issue #1080) ----------
// The check of a press looks along a ray every 5 degrees. A round hub here has a corner every 10 or every 5 degrees, so as
// drawn rays run through corners of its bore, and turned by a degree none did. A flat in the bore faced one of the
// check's own directions as drawn, and none turned by 2.5 degrees
test('a hub pressed on a shaft gives the same finding, wall and stress however it is turned', () => {
  const round = { motor: 'sg90', bore: 4.72, z0: 13, z1: 17 },
    flatted = { motor: 'nema17', z0: 4, z1: 24 };
  for (const [level, wall, { motor, ...drawn }] of [
    ['fail', 0.54, { ...round, outside: 2.9 }],
    ['fail', 0.54, { ...round, outside: 2.9, sides: 36, bore: 4.73 }],
    // (0.17 mm of press: PLA takes 35 MPa, and the 0.18 mm of the first would stretch even this wall to 35.6)
    ['pass', 5.64, { ...round, bore: 4.73 }],
    ['pass', 5.47, { ...flatted, bore: 5.06, flat: 2.03 }],
    ['fail', 1.01, { ...flatted, bore: 4.98, flat: 1.99, outside: 3.5 }],
  ]) {
    const found = [1, 0, 5, 2.5, 47, 90].map((turn) =>
      firstByCode(hub(motor, { ...drawn, turn, fit: { shaft: 'press' } }), 'shaft.hoop'),
    );
    for (const x of found) assert.equal(x.level, level, x.text);
    for (const x of found) {
      relClose(x.values.wall, wall, 0.02, x.text);
      relClose(x.values.stress, found[0].values.stress, 1e-6, x.text);
    }
  }
});

// A bore of 32 sides has facets of 11.25 degrees, no multiple of the 5 degrees between the check's rays: so which facet
// the rays were counted from moved them about on the hub, and a narrow cut was met on some turns and missed on others
const TURNS = Array.from({ length: 24 }, (_, k) => k * 1.87);
test('a narrow groove, slit or slot in a hub is found however it is turned', () => {
  const press = { bore: 4.74, z0: 13, z1: 17, sides: 32, fit: { shaft: 'press' } },
    each = (motor, drawn, code) =>
      TURNS.map((turn) => {
        const found = hub(motor, { ...drawn, turn });
        return firstByCode(found, code) ?? assert.fail(`turned ${turn}: no ${code} in ${JSON.stringify(found)}`);
      });
  // a groove 0.15 mm wide from the outside in, to 0.3 mm from the bore
  for (const x of each('sg90', { ...press, cut: [0.15, 2.67, 9, 33] }, 'shaft.hoop')) {
    assert.equal(x.level, 'fail', x.text);
    relClose(x.values.wall, 0.3, 0.02, x.text);
  }
  // the same groove right through the wall: nothing goes round the shaft to hold it
  for (const wide of [0.1, 0.2])
    for (const x of each('sg90', { ...press, cut: [wide, 1, 9, 33] }, 'shaft.bore'))
      assert.match(x.text, /doesn't go round it/);
  // a slot in a round bore on a shaft with a flat: the bore is still round to it
  for (const way of [30, 35])
    for (const x of each('nema17', { bore: 5, z0: 4, z1: 24, sides: 32, cut: [0.15, 0, 4, way] }, 'shaft.flat'))
      assert.equal(x.level, 'fail', x.text);
});

test("a square bore a flatted shaft can spin in fails shaft.flat; the bore with the shaft's flat does not", () => {
  const on = { z0: 4, z1: 24 },
    [found, ...more] = textsOf(hub('nema17', { ...on, bore: 5.1, square: true }), 'shaft.flat');
  assert.equal(found?.[0], 'fail');
  assert.match(found[1], /meets no flat in the bore/);
  assert.deepEqual(more, []);
  assert.deepEqual(textsOf(hub('nema17', { ...on, bore: 5.1, flat: 2.05 }), 'shaft.flat'), []);
});

test('a gap between two walls of a hub is still a gap: the wall held is the one round the shaft', () => {
  // a sleeve 0.6 mm thick, and 0.01 mm outside it a ring 5 mm thick that does nothing for it, both with corners on rays
  const { cylinder } = jscad.primitives,
    ring = (from, to) =>
      jscad.booleans.subtract(
        cylinder({ radius: to, height: 4, center: [0, 0, 15], segments: 36 }),
        cylinder({ radius: from, height: 6, center: [0, 0, 15], segments: 36 }),
      ),
    parts = [ring(2.38, 2.98), ring(2.99, 8)].map((g) => ({ item: 'hub', triangles: trianglesOf(g) })),
    g = gather();
  shaftFit({ a: 'hub', b: 'm', shaft: 'press' }, onShaft(parts), g.f, { ...helpers, materialName: 'pla' });
  const found = firstByCode(g.found, 'shaft.hoop');
  assert.doesNotMatch(found.text, /NaN/);
  relClose(found.values.wall, 0.6, 0.02, found.text);
});

// What the press check says of a hub drawn as these solids, standing 13 to 17 mm up an SG90's shaft, turned by `turn` degrees
const pressOn = (solids, turn = 0) => {
  const g = gather(),
    parts = solids.map((x) => ({
      item: 'hub',
      triangles: trianglesOf(jscad.transforms.translateZ(15, jscad.transforms.rotateZ((turn * Math.PI) / 180, x))),
    }));
  shaftFit({ a: 'hub', b: 'm', shaft: 'press' }, onShaft(parts), g.f, { ...helpers, materialName: 'pla' });
  return firstByCode(g.found, 'shaft.hoop') ?? assert.fail(JSON.stringify(g.found));
};
const ringOf = (from, to, sides = 72) => {
  const { cylinder } = jscad.primitives;
  return jscad.booleans.subtract(
    cylinder({ radius: to, height: 4, segments: sides }),
    cylinder({ radius: from, height: 6, segments: sides }),
  );
};

test('a hub drawn as several bodies gives the finding of the one hub (issue #1097)', () => {
  const { cuboid } = jscad.primitives,
    { intersect } = jscad.booleans;
  for (const [level, ring] of [
    ['pass', ringOf(2.38, 8)],
    ['fail', ringOf(2.355, 2.9)],
  ]) {
    const one = pressOn([ring]);
    assert.equal(one.level, level, one.text);
    // two halves that overlap by 0.02 mm, that meet, and that lie a rounding apart, each drawn with its own facets
    const other = jscad.transforms.rotateZ((2 * Math.PI) / 180, ring);
    for (const over of [0.02, 0, -1e-7])
      for (const turn of TURNS) {
        const half = (g, way) => intersect(g, cuboid({ size: [40, 20, 10], center: [0, way * (10 - over / 2), 0] })),
          x = pressOn([half(ring, 1), half(other, -1)], turn);
        assert.equal(x.level, level, `${over} mm over each other, turned ${turn}: ${x.text}`);
        relClose(x.values.wall, one.values.wall, 0.01, x.text);
        relClose(x.values.stress, one.values.stress, 0.05, x.text);
      }
  }
});

test('a springy tongue in the bore is not read as the wall of the hub (issue #1097)', () => {
  const { polygon } = jscad.primitives,
    { subtract, union } = jscad.booleans,
    // the piece of a ring from a to b degrees round
    arc = (from, to, a, b) => {
      const at = (r, k) => [r * Math.cos(k), r * Math.sin(k)],
        ways = Array.from({ length: 25 }, (_, k) => ((a + ((b - a) * k) / 24) * Math.PI) / 180);
      const points = [...ways.map((k) => at(to, k)), ...ways.map((k) => at(from, k)).reverse()];
      return jscad.extrusions.extrudeLinear({ height: 8 }, polygon({ points }));
    },
    down = (g) => jscad.transforms.translateZ(-4, g),
    within = (g) => jscad.booleans.intersect(g, jscad.primitives.cuboid({ size: [40, 40, 4] }));
  // a pocket in the bore's wall, 3.6 mm out from the axis, and in it a tongue 0.3 mm thick with a nub that bears on the
  // shaft, held at one end or at both
  const pocket = subtract(ringOf(2.385, 8), down(arc(1, 3.6, 0, 100))),
    hubWith = (end) => union(pocket, within(down(arc(2.385, 2.685, -4, end))), within(down(arc(2.3, 2.6, 60, 78))));
  for (const turn of TURNS) {
    const x = pressOn([hubWith(80)], turn);
    assert.equal(x.level, 'pass', x.text);
    relClose(x.values.wall, 4.4, 0.01, x.text);
    assert.match(x.text, /tongue in its bore springs aside/);
  }
  // held at both ends it is no tongue: it is stretched with the rest, and it is what splits
  const held = pressOn([hubWith(104)]);
  assert.equal(held.level, 'fail', held.text);
  relClose(held.values.wall, 0.3, 0.03, held.text);
  assert.doesNotMatch(held.text, /tongue/);
  assert.doesNotMatch(pressOn([pocket]).text, /tongue/);
});

test('the press check of a hub drawn in 8,000 pieces is quick (issue #1097)', () => {
  // (drawn face by face: JSCAD's own subtract would take a minute over it)
  const N = 4000,
    at = (r, k, z) => [r * Math.cos((2 * Math.PI * k) / N), r * Math.sin((2 * Math.PI * k) / N), z],
    quad = (a, b, c, d) => [
      [a, b, c],
      [a, c, d],
    ],
    fine = Array.from({ length: N }, (_, k) => [
      ...quad(at(8, k, 13), at(8, k + 1, 13), at(8, k + 1, 17), at(8, k, 17)),
      ...quad(at(2.38, k + 1, 13), at(2.38, k, 13), at(2.38, k, 17), at(2.38, k + 1, 17)),
    ]).flat(),
    s = onShaft([{ item: 'hub', triangles: fine }]),
    look = () => {
      const g = gather(),
        from = process.cpuUsage();
      shaftFit({ a: 'hub', b: 'm', shaft: 'press' }, s, g.f, { ...helpers, materialName: 'pla' });
      const { user } = process.cpuUsage(from);
      relClose(firstByCode(g.found, 'shaft.hoop').values.wall, 5.62, 0.001);
      return user / 1000;
    };
  // (the best of three, as the machine may be busy with other work: 30 ms of it, where it was 600)
  const least = Math.min(look(), look(), look());
  assert.ok(least < 250, `${Math.round(least)} ms`);
});

test('a press and a slide are not passed on a hole_comp that is not a number', () => {
  // (a name the printer's rules do not have is left as it is written)
  for (const holeComp of [NaN, 'lines / 4']) {
    const press = firstByCode(
        hub('sg90', { bore: 4.76, z0: 13, z1: 17, fit: { shaft: 'press' }, holeComp }),
        'shaft.hoop',
      ),
      slide = firstByCode(hub('sg90', { bore: 4.9, z0: 13, z1: 17, holeComp }), 'shaft.slide');
    for (const found of [press, slide]) {
      assert.equal(found?.level, 'warn', JSON.stringify(found));
      assert.match(found.text, /hole_comp/);
    }
  }
});

// A pin 5 mm across on the ground, and a ring round it that turns on it with 0.02 mm each side: too tight to turn
test('a joint is not passed as running freely where the printer gives no number to hold its gap against', () => {
  const { cylinder } = jscad.primitives,
    pin = cylinder({ radius: 2.5, height: 10, segments: 72 }),
    ring = jscad.booleans.subtract(
      cylinder({ radius: 8, height: 6, segments: 72 }),
      cylinder({ radius: 2.52, height: 8, segments: 72 }),
    ),
    running = (figures) => {
      const g = gather();
      runningChecks(
        {
          motion: {
            items: [
              ['pin', ...I],
              ['ring', ...I],
            ],
            joints: [{ id: 'j', type: 'revolute', parent: 0, child: 1, a: I, b: I, dofs: [[-180, 180, 0]] }],
          },
          printer: printerWith(figures),
          objects: [],
          parts: [
            { item: 'pin', triangles: trianglesOf(pin) },
            { item: 'ring', triangles: trianglesOf(ring) },
          ],
        },
        g.f,
        { ...helpers, axisOf: () => ({ O: [0, 0, 0], Z: [0, 0, 1] }) },
      );
      return firstByCode(g.found, 'joint.running');
    };
  assert.equal(running({}).level, 'fail');
  for (const figures of [{ hole_comp: 'lines / 4' }, { fit: 'lines / 2' }]) {
    const found = running(figures);
    assert.notEqual(found.level, 'pass', found.text);
  }
  assert.match(running({ hole_comp: 'lines / 4' }).text, /hole_comp/);
});

// A weight right over an upright joint tips nothing, and its two bearings are named at one place (issue #1080: 0 N m over
// 0 mm of spacing is no number, and passed at any rating)
test('two bearings at one place under a weight that tips nothing are held to their rating', () => {
  const on = (rating) => {
    const s = arm('nema17'),
      g = gather();
    s.motion.items = [['m', ...I], ['arm'], ['b1', ...I], ['b2', ...I]];
    s.motion.joints = [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: I, b: I, dofs: [[-180, 180, 0]] }];
    s.a.joints = [{ id: 'j', support: { bearings: ['b1', 'b2'] } }];
    const values = { bore: 5, outer_diameter: 16, static_rating: rating };
    s.objects = ['b1', 'b2'].map((id) => ({ id, bought: { part: 'bearing' }, built: { values } }));
    momentChecks(s, g.f, helpers, [{ item: 1, kg: 0.2, point: [0, 0, 40], kind: 'load' }]);
    return firstByCode(g.found, 'joint.moment');
  };
  // 0.2 kg is 1.96 N down the axis: 0.5 of it, shared by two, is 0.49 N equivalent on each
  assert.equal(on(0.2).level, 'fail', on(0.2).text);
  assert.equal(on(1140).level, 'pass', on(1140).text);
  relClose(on(1140).values.equivalent, 0.49, 0.01);
});
