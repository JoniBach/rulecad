// The joint types' table (motion.mjs JOINTS): what a type means is said there once, and the link's field table, its
// motion and the page all read it. These tests hold every type to opening from a link as it was written and moving as
// its table entry says, a type added to the table to working with no other edit, and a link's type, which is
// untrusted text from the address bar, to naming a type only by the table's own entries: never "__proto__",
// "constructor" or another name every object answers to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOFS,
  JOINTS,
  jointType,
  jointMatrix,
  jointValues,
  placeItems,
  encode,
  decode,
  check,
  fromTriangles,
} from '@rulecad/model-link';
import { token } from './token.mjs';

const tris = [
  [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ],
  [
    [0, 0, 0],
    [0, 10, 0],
    [0, 0, 10],
  ],
  [
    [0, 0, 0],
    [0, 0, 10],
    [10, 0, 0],
  ],
  [
    [10, 0, 0],
    [0, 0, 10],
    [0, 10, 0],
  ],
];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const PATH = [
  [0, 0, 0],
  [0, 0, 40],
  [30, 0, 40],
];

// A model of two parts, the second on a joint of this type to the first, with the fields the type needs
const jointOf = (type) => ({
  id: 'j',
  type,
  parent: 0,
  child: 1,
  a: I,
  b: I,
  dofs: (JOINTS[type]?.dofs ?? ['angle']).map(() => [-10, 10, 0]),
  ...(type === 'path' ? { path: PATH } : {}),
  ...(type === 'ball' ? { cone: 30 } : {}),
});
const modelWith = (joint) => ({
  title: 'two parts',
  ...fromTriangles(tris),
  parts: [
    ['base', 'part', 'base', 0, 4],
    ['arm', 'part', 'arm', 0, 4],
  ],
  motion: { items: [['base', ...I], ['arm']], joints: [joint], poses: {}, part: [0, 1] },
});

test('every joint type in the table goes into a link and comes back out as it went in', async () => {
  assert.deepEqual(Object.keys(JOINTS), ['fixed', 'revolute', 'prismatic', 'cylindrical', 'ball', 'path']);
  for (const type of Object.keys(JOINTS)) {
    const model = modelWith(jointOf(type));
    assert.deepEqual(check(model), [], type);
    const back = await decode(await encode(model));
    assert.deepEqual(back.motion.joints, model.motion.joints, type);
    // and it moves as its entry says: its values, placed
    const values = jointValues(back.motion);
    assert.equal(values.j.length, JOINTS[type].dofs.length, type);
    const placed = placeItems(back.motion, values)[1],
      own = jointMatrix(back.motion.joints[0], values.j);
    assert.ok(
      placed.every((x, i) => Math.abs(x - own[i]) < 1e-9),
      type,
    );
  }
});

test('DOFS, the name links and the page have always read, is the table read by kind', () => {
  assert.deepEqual(DOFS, {
    fixed: [],
    revolute: ['angle'],
    prismatic: ['distance'],
    cylindrical: ['angle', 'distance'],
    ball: ['angle', 'angle', 'angle'],
    path: ['distance'],
  });
  for (const [type, t] of Object.entries(JOINTS)) assert.equal(DOFS[type], t.dofs, type);
});

test("each type moves its child as it always has: about and along the anchor's z", () => {
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  assert.ok(near(jointMatrix({ id: 'f', type: 'fixed' }, []), I));
  assert.ok(near(jointMatrix({ id: 'r', type: 'revolute' }, [90]), [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]));
  assert.ok(near(jointMatrix({ id: 'p', type: 'prismatic' }, [7]), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 7]));
  assert.ok(near(jointMatrix({ id: 'c', type: 'cylindrical' }, [90, 7]), [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 7]));
  assert.ok(near(jointMatrix({ id: 'b', type: 'ball' }, [0, 0, 90]), [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]));
  // along the path: 40 mm up its first leg and 10 along its second, z along that leg
  const m = jointMatrix({ id: 'w', type: 'path', path: PATH }, [50]);
  assert.ok(near([m[3], m[7], m[11]], [10, 0, 40]));
  assert.ok(near([m[2], m[6], m[10]], [1, 0, 0]));
  assert.deepEqual(JOINTS.path.range({ path: PATH }), [0, 70]);
  // what a drive works through: a turn on a revolute, a slide on a prismatic, none where there is more than one way
  assert.deepEqual(Object.fromEntries(Object.entries(JOINTS).map(([type, t]) => [type, t.drive ?? null])), {
    fixed: null,
    revolute: 'turn',
    prismatic: 'slide',
    cylindrical: null,
    ball: null,
    path: null,
  });
});

// Names every object answers to, and names that are not text: none is a joint type
const NOT_TYPES = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', '', 'Fixed'];

test("jointType names a type by the table's own entries alone: never a name off its prototype, nor one not text", () => {
  for (const type of Object.keys(JOINTS)) assert.equal(jointType(type), JOINTS[type]);
  for (const type of NOT_TYPES) assert.equal(jointType(type), undefined, type);
  // a list of one name, a number or nothing would be read as the name by a plain lookup: not here
  for (const type of [['fixed'], 1, null, undefined, { toString: () => 'fixed' }])
    assert.equal(jointType(type), undefined, String(type));
  assert.throws(() => jointMatrix({ id: 'x', type: '__proto__' }, []), /no joint type "__proto__" \(fixed, revolute/);
  assert.throws(() => jointMatrix({ id: 'x', type: 'constructor' }, []), /no joint type "constructor"/);
});

test("a link whose joint type is a name off the table's prototype is refused, in plain words, as the page reads it", async () => {
  for (const type of NOT_TYPES) {
    const model = modelWith({ ...jointOf('revolute'), type });
    // decode() is what the page runs on the link in its address bar
    await assert.rejects(decode(token(model)), (e) => {
      assert.match(e.message, /must be one of the joint types: fixed, revolute, prismatic, cylindrical, ball, path/);
      assert.doesNotMatch(e.message, /TypeError|undefined|Cannot read/);
      return true;
    });
    await assert.rejects(encode(model), /must be one of the joint types/);
  }
  // and a path joint without its path, as the type's entry says it needs
  const pathless = jointOf('path');
  delete pathless.path;
  await assert.rejects(decode(token(modelWith(pathless))), /is missing: a path joint needs its path/);
});

test('a joint type added to the table works with no other edit: its link opens, and it moves as its entry says', async () => {
  // a screw: turns and moves along z together, 2 mm a turn, one value
  JOINTS.screw = {
    dofs: ['angle'],
    matrix: (j, v) => {
      const [a] = v,
        c = Math.cos((a * Math.PI) / 180),
        s = Math.sin((a * Math.PI) / 180);
      return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, (a / 360) * 2];
    },
  };
  try {
    assert.equal(jointType('screw'), JOINTS.screw);
    const model = modelWith(jointOf('screw'));
    assert.deepEqual(check(model), []);
    const back = await decode(await encode(model));
    const placed = placeItems(back.motion, jointValues(back.motion, { j: 180 }));
    assert.deepEqual(
      placed[1].slice(3).filter((_, i) => i % 4 === 0),
      [0, 0, 1],
    ); // half a turn: 1 mm up
  } finally {
    delete JOINTS.screw;
  }
  assert.equal(jointType('screw'), undefined);
});
