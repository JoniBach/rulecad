// What the motor and belt checks count (issue #642): a motor whose rule set gives no rotor inertia is said to be
// missing it, not taken to have none (motor.accel gave an absurd acceleration for an N20 turning a light reel); a
// belt's carriage carries the same mass the motor checks count (a mass declared at the tool and the task's payload are
// one mass, counted once, the larger); and with one motor turning two joints in series, the far link's inertia is
// counted about both joints it swings round. Built as test/motor-accel-train.test.mjs builds its motions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { motorModel } from '@rulecad/motors';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { carriedMasses } from '../lib/motors.mjs';
import { accelChecks, beyond } from '../lib/loads.mjs';
import { beltLoads } from '../lib/belts.mjs';

const AXIS = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0]; // z along the world's y: a horizontal axis
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const trianglesOf = (g) =>
  jscad.geometries.geom3.toPolygons(g).flatMap((p) => {
    const v = p.vertices;
    return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
  });
const helpers = { placeItems, jointValues, mul };

// One motor m on joint j turning an arm (a box of PLA) directly, on a horizontal axis
function armOn(model, size) {
  const arm = jscad.primitives.cuboid({ size, center: [size[0] / 2 + 5, 0, 0] });
  const motion = {
    items: [['m', ...AXIS], ['arm']],
    joints: [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-180, 180, 0]] }],
    drives: [{ item: 0, id: 'm', model: motorModel(model), spec: { model, drives: 'j' }, joint: 'j' }],
    loads: [],
    gravity: [0, 0, -1],
    meshes: [],
  };
  return {
    motion,
    a: { gravity: [0, 0, -1] },
    parts: [{ item: 'arm', triangles: trianglesOf(arm) }],
    objects: [],
    fits: [],
    fastened: [],
    project: null,
  };
}
const accelOf = (s) => {
  const found = [],
    f = (level, text, card, extra = {}) => found.push({ level, text, ...extra });
  const plan = accelChecks(s, f, helpers);
  return { accel: found.filter((x) => x.code === 'motor.accel'), limits: plan.joints.map((x) => x.alpha), plan };
};

test('a motor with no rotor inertia in its rule set is said to be missing it: an upper bound where the load has inertia', () => {
  // nema14's rule set gives no rotor_inertia; a 150 mm arm has plenty of its own, so the figure is a ceiling
  const { accel, limits, plan } = accelOf(armOn('nema14', [150, 20, 20]));
  assert.equal(accel.length, 1, JSON.stringify(accel));
  const a = accel[0];
  assert.equal(a.level, 'warn', a.text);
  assert.match(a.text, /m \(nema14\)/, 'names the motor');
  assert.match(a.text, /rotor_inertia/, 'names the missing figure');
  assert.match(a.text, /at most [\d.]+ °\/s²/, 'the figure is an upper bound');
  assert.equal(a.values.alpha, null, 'no acceleration figure');
  assert.ok(a.values.atMost > 0, JSON.stringify(a.values));
  assert.equal(a.values.missing, 'rotor_inertia');
  assert.equal(a.values.rotor, null);
  assert.deepEqual(limits, [null], 'nothing downstream plans on it');
  assert.equal(plan.planned, null, 'no planned acceleration');
});

test('a motor with no rotor inertia turning next to nothing gives no figure at all', () => {
  // the winder's case: an N20 turning a tiny load, where the rotor would be most of what it turns
  const { accel } = accelOf(armOn('n20', [4, 2, 2]));
  const a = accel[0];
  assert.equal(a.level, 'warn', a.text);
  assert.match(a.text, /m \(n20\)/);
  assert.match(a.text, /rotor_inertia/);
  assert.doesNotMatch(a.text, /°\/s²/, 'no acceleration given');
  assert.equal(a.values.alpha, null);
  assert.equal(a.values.atMost, null);
});

test('a motor whose rule set gives its rotor inertia still gives a figure', () => {
  const { accel } = accelOf(armOn('nema17', [150, 20, 20]));
  assert.equal(accel[0].level, 'info', accel[0].text);
  assert.ok(accel[0].values.alpha > 0);
  assert.ok(Math.abs(accel[0].values.rotor - 8.2) < 1e-9, 'its 82 g cm², in kg mm²');
});

test("a belt's carriage carries what the motor checks count: a mass at the tool and the task's payload once, the larger", () => {
  // a carriage riding a level slide s, 0.2 kg declared at the tool and a 0.2 kg payload there: one 0.2 kg mass
  const cart = jscad.primitives.cuboid({ size: [40, 40, 10], center: [0, 0, 5] });
  const motion = {
    items: [['rail', ...I], ['cart']],
    joints: [
      {
        id: 's',
        type: 'prismatic',
        parent: -1,
        child: 1,
        a: [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0], // along the world's y: level
        b: I,
        dofs: [[0, 200, 0]],
      },
    ],
    drives: [],
    loads: [{ mass: 0.2, item: 'cart', frame: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 20] }],
    gravity: [0, 0, -1],
    meshes: [],
  };
  const s = {
    motion,
    a: { gravity: [0, 0, -1] },
    parts: [{ item: 'cart', triangles: trianglesOf(cart) }],
    objects: [],
    fits: [],
    fastened: [],
    project: null,
    task: { item: 'cart', point: [0, 0, 20], payload: 0.2, accel: 1000 },
    guides: [{ kind: 'belt', id: 'g1', joints: ['s'], carriage: 'cart', items: { belt: 'none' } }],
  };
  const belts = beltLoads(s, helpers);
  const counted = carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla')
    .filter((m) => beyond(motion, motion.joints[0], m.item))
    .reduce((t, m) => t + m.kg, 0);
  const g = belts.guides.get('g1');
  assert.ok(counted > 0.2, `the cart's own and the 0.2 kg: ${counted}`);
  assert.ok(Math.abs(g.carried - counted) < 1e-9, `the belt carries ${g.carried} kg, the motor checks ${counted} kg`);
  const push = belts.loads.find((l) => l.belt === 'g1');
  assert.ok(Math.abs(push.value - (counted * 1000) / 1000) < 1e-9, `pushed at 1000 mm/s²: ${push.value} N`);
});

test('one motor turning two joints in series: the far link is counted about both joints it swings round', () => {
  // as test/motor-accel-train.test.mjs's second case: a 4:1 pair turns the shoulder j, and the same train turns the
  // elbow k on the upper arm, 100 mm out, the same way. At the pose drawn (both at 0) the arm lies straight along x
  const ELBOW = [1, 0, 0, 100, 0, 1, 0, 0, 0, 0, 1, 0];
  const upper = jscad.primitives.cuboid({ size: [100, 10, 10], center: [50, 0, 0] }),
    fore = jscad.primitives.cuboid({ size: [100, 10, 10], center: [150, 0, 0] });
  const follow = ['p', 0.25, 0];
  const motion = {
    items: [['m', ...AXIS], ['pinion'], ['upper'], ['fore']],
    joints: [
      { id: 'p', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-720, 720, 0]] },
      { id: 'j', type: 'revolute', parent: -1, child: 2, a: AXIS, b: I, dofs: [[-180, 180, 0]], follow },
      { id: 'k', type: 'revolute', parent: 2, child: 3, a: ELBOW, b: I, dofs: [[-180, 180, 0]], follow },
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
  };
  const masses = carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla'),
    kg = (item) => masses.find((m) => m.item === item).kg;
  const { accel } = accelOf(s);
  const a = accel[0].values;
  // by hand, per radian of the motor: the upper arm's centre moves 0.25 × 50 mm; the forearm's 0.25 × 150 mm about j
  // and 0.25 × 50 mm about k, the same way, so 50 mm. Each through one spur pair, 0.95 of the power. (The boxes' own
  // spin is left out, as the kit counts each part at its centre.)
  const want = (kg(2) * 12.5 ** 2 + kg(3) * 50 ** 2) / 0.95;
  assert.ok(Math.abs(a.inertia - a.rotor - want) < 1e-6 * want, `${a.inertia - a.rotor} kg mm² against ${want}`);
});

test('one motor turning two joints in series the opposite ways: their speeds take from each other', () => {
  // the same arm, the elbow k turned back the other way by the same train (a reversing pair): per radian of the motor
  // the forearm's centre moves 0.25 × 150 mm round j and 0.25 × 50 mm back round k, so 25 mm, not 50 or 37.5
  const ELBOW = [1, 0, 0, 100, 0, 1, 0, 0, 0, 0, 1, 0];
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
        follow: ['p', -0.25, 0],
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
  };
  const masses = carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla'),
    kg = (item) => masses.find((m) => m.item === item).kg;
  const { accel } = accelOf(s);
  const a = accel[0].values;
  const want = (kg(2) * 12.5 ** 2 + kg(3) * 25 ** 2) / 0.95;
  assert.ok(Math.abs(a.inertia - a.rotor - want) < 1e-6 * want, `${a.inertia - a.rotor} kg mm² against ${want}`);
});
