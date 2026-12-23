// motor.accel reads the whole train a motor turns, as motor.torque does (issue #366): a motor driving an arm through a
// 4:1 pair of gears, with no task, gives one motor.accel finding, for the arm, holding the same weight motor.torque
// needs, and the arm's inertia reflected through the ratio squared. Before, only the motor's own joint (the pinion,
// carrying nothing) was read, and the arm's weight and inertia were left out. Built as test/defects/checks/motor-loads.mjs
// builds its motion: a box of PLA on a horizontal axis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { motorModel } from '@rulecad/motors';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { motorChecks, carriedMasses, trainFrom } from '../lib/motors.mjs';
import { accelChecks } from '../lib/loads.mjs';

const AXIS = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0]; // z along the world's y: a horizontal axis
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const trianglesOf = (g) =>
  jscad.geometries.geom3.toPolygons(g).flatMap((p) => {
    const v = p.vertices;
    return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
  });

test('motor.accel through a pair of gears: the arm the gears turn, its weight and inertia, as motor.torque reads them', () => {
  const arm = jscad.primitives.cuboid({ size: [200, 20, 20], center: [112, 0, 0] });
  const motion = {
    items: [['m', ...AXIS], ['pinion'], ['arm']],
    joints: [
      { id: 'p', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-720, 720, 0]] },
      {
        id: 'j',
        type: 'revolute',
        parent: -1,
        child: 2,
        a: AXIS,
        b: I,
        dofs: [[-180, 180, 0]],
        follow: ['p', 0.25, 0],
      },
    ],
    drives: [{ item: 0, id: 'm', model: motorModel('nema17'), spec: { model: 'nema17', drives: 'p' }, joint: 'p' }],
    loads: [],
    gravity: [0, 0, -1],
    meshes: [],
  };
  const s = {
      motion,
      a: { gravity: [0, 0, -1] },
      parts: [{ item: 'arm', triangles: trianglesOf(arm) }],
      objects: [],
      fits: [],
      fastened: [],
      project: null,
    },
    helpers = { placeItems, jointValues, mul },
    found = [],
    f = (level, text, card, extra = {}) => found.push({ level, text, ...extra });
  motorChecks(s, f, helpers, 'pla');
  accelChecks(s, f, helpers, carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla'));
  const torque = found.find((x) => x.code === 'motor.torque'),
    accel = found.filter((x) => x.code === 'motor.accel');
  assert.equal(accel.length, 1, JSON.stringify(accel));
  assert.equal(accel[0].refs.joint, 'j', accel[0].text);
  assert.equal(torque.refs.joint, 'j', torque.text);
  // the same weight about the arm's axis: m g r, 200 x 20 x 20 mm of PLA with its centre 112 mm out
  assert.ok(torque.values.needed > 0.08, torque.text);
  assert.ok(Math.abs(accel[0].values.gravity - torque.values.needed) < 1e-9 * torque.values.needed, accel[0].text);
  // the arm's inertia at the motor: through 4:1 and a spur pair's efficiency, plus the rotor
  const t = accel[0].values;
  assert.ok(t.load > 1000, `the arm about its axis: ${t.load} kg mm²`);
  assert.ok(Math.abs(t.inertia - (t.load / (16 * 0.95) + t.rotor)) < 0.02 * t.inertia, JSON.stringify(t));
});

test("motor.accel through a train with one joint beyond another: the far link's weight loads both, as motor.torque counts it", () => {
  // one motor turns a shoulder j and, through the same train, an elbow k on the arm: the forearm's weight bears on the
  // shoulder as well as the elbow. motor.accel's weight at the motor must match motor.torque's need (shaft / margin)
  const ELBOW = [1, 0, 0, 100, 0, 1, 0, 0, 0, 0, 1, 0]; // 100 mm out along the upper arm, on an axis parallel to j
  const upper = jscad.primitives.cuboid({ size: [100, 10, 10], center: [50, 0, 0] }),
    fore = jscad.primitives.cuboid({ size: [100, 10, 10], center: [150, 0, 0] });
  const motion = {
    items: [['m', ...AXIS], ['pinion'], ['upper'], ['fore']],
    joints: [
      { id: 'p', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-720, 720, 0]] },
      {
        id: 'j',
        type: 'revolute',
        parent: -1,
        child: 2,
        a: AXIS,
        b: I,
        dofs: [[-180, 180, 0]],
        follow: ['p', 0.25, 0],
      },
      {
        id: 'k',
        type: 'revolute',
        parent: 2,
        child: 3,
        a: ELBOW,
        b: I,
        dofs: [[-180, 180, 0]],
        follow: ['p', 0.25, 0],
      },
    ],
    drives: [{ item: 0, id: 'm', model: motorModel('nema17'), spec: { model: 'nema17', drives: 'p' }, joint: 'p' }],
    loads: [],
    gravity: [0, 0, -1],
    meshes: [],
  };
  const s = {
      motion,
      a: { gravity: [0, 0, -1] },
      parts: [
        { item: 'upper', triangles: trianglesOf(upper) },
        { item: 'fore', triangles: trianglesOf(fore) },
      ],
      objects: [],
      fits: [],
      fastened: [],
      project: null,
    },
    helpers = { placeItems, jointValues, mul },
    found = [],
    f = (level, text, card, extra = {}) => found.push({ level, text, ...extra });
  motorChecks(s, f, helpers, 'pla');
  accelChecks(s, f, helpers, carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla'));
  const torque = found.find((x) => x.code === 'motor.torque'),
    accel = found.find((x) => x.code === 'motor.accel');
  assert.equal(accel?.level, 'info', accel?.text);
  // values.gravity is at the joint motor.accel names, so through that joint's ratio and efficiency to the motor's shaft
  const t = trainFrom(motion, accel.refs.joint),
    need = torque.values.shaft / torque.values.margin, // N m at the motor, every joint of the train
    held = accel.values.gravity / (t.ratio * t.efficiency); // N m at the motor that the weight takes
  assert.ok(need > 0.007, torque.text);
  assert.ok(Math.abs(held - need) < 1e-6 * need, `motor.accel holds ${held} N m, motor.torque needs ${need}`);
});
