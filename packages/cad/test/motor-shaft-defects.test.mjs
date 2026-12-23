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

// A motor standing on the world's origin, its shaft up +z, and a hub on it: a ring outside 8 mm across, from z0 to z1,
// around a bore of `bore` mm (a D where `flat` gives the flat's distance from the axis), or no bore at all (0)
function hub(motor, { bore = 0, flat = null, z0, z1, fit = {} }) {
  const { cylinder, cuboid } = jscad.primitives,
    { subtract, intersect } = jscad.booleans,
    h = z1 - z0,
    mid = (z0 + z1) / 2;
  let ring = cylinder({ radius: 8, height: h, center: [0, 0, mid], segments: 72 });
  if (bore) {
    let hole = cylinder({ radius: bore / 2, height: h + 2, center: [0, 0, mid], segments: 72 });
    if (flat != null)
      hole = intersect(hole, cuboid({ size: [20, 10 + flat, h + 2], center: [0, flat - (10 + flat) / 2, mid] }));
    ring = subtract(ring, hole);
  }
  const model = motorModel(motor),
    motion = {
      items: [
        ['m', ...I],
        ['hub', ...I],
      ],
      joints: [],
      drives: [{ item: 0, id: 'm', model, spec: { model: motor }, joint: null }],
      loads: [],
      meshes: [],
    };
  const s = { motion, a: {}, parts: [{ item: 'hub', triangles: trianglesOf(ring) }], objects: [], fits: [] };
  const x = { a: 'hub', b: 'm', shaft: 'slide', note: 'The hub on the shaft', ...fit },
    g = gather();
  shaftFit(x, s, g.f, { ...helpers, materialName: 'pla', holeComp: 0.1 });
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
    shaftFit({ a: 'hub', b: 'm', shaft: 'slide' }, s, g.f, { ...helpers, materialName: 'pla', holeComp: 0.1 });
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
