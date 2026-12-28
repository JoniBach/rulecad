// The numeric inverse kinematics finds the poses it can reach: targets made by fk from random poses inside the joints'
// limits, so every one can be reached, and none is missed (issue #548). Before, about one in 200 was called
// unreachable, stopped against a joint's limit with the target on the arm's other side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chain, fk, ik } from '../robots.mjs';

const TARGETS = 3000;

// mulberry32: the same numbers from the same seed on every machine
function randomFrom(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const turns = (name, origin, axis, limits) => ({ name, type: 'revolute', origin, axis, limits });
const Y = [0, 1, 0],
  Z = [0, 0, 1];

// A base that turns, then a shoulder and an elbow, 150 and 120 mm long: the review's arm, by the pose and the point it
// gave for one target missed
const upright = (shoulder, elbow) =>
  chain({
    joints: [
      turns('base', [0, 0, 0], Z, [-170, 170]),
      turns('shoulder', [0, 0, 60], Y, shoulder),
      turns('elbow', [150, 0, 0], Y, elbow),
    ],
    tool: [120, 0, 0],
  });
const reviewed = upright([-120, 100], [-150, 150]);
const ARMS = {
  'the arm of the review': reviewed,
  'an arm that bends mostly one way': upright([-30, 120], [-10, 150]),
  'an arm that bends both ways': chain({
    joints: [
      turns('base', [0, 0, 0], Z, [-170, 170]),
      turns('shoulder', [0, 0, 50], Y, [-90, 90]),
      turns('elbow', [120, 0, 0], Y, [-150, 150]),
    ],
    tool: [100, 0, 0],
  }),
  'an arm with a wrist, one joint more than it needs': chain({
    joints: [
      turns('base', [0, 0, 0], Z, [-180, 180]),
      turns('shoulder', [20, 0, 60], Y, [-90, 120]),
      turns('elbow', [150, 0, 0], Y, [-120, 120]),
      turns('wrist', [100, 0, 0], Y, [-90, 90]),
    ],
    tool: [40, 0, 0],
  }),
  'a turn, a slide and a wrist': chain({
    joints: [
      turns('waist', [0, 0, 80], Z, [-170, 170]),
      { name: 'slide', type: 'prismatic', origin: [0, 0, 0], axis: [1, 0, 0], limits: [0, 300] },
      turns('wrist', [40, 0, 0], Y, [-120, 120]),
    ],
    tool: [0, 0, 60],
  }),
};

const within = (arm, q) => arm.joints.every((j, k) => q[k] >= j.limits[0] - 1e-6 && q[k] <= j.limits[1] + 1e-6);

test('the target the review found called unreachable is reached', () => {
  const found = ik(reviewed, [-100.69, -5.93, -72.83]); // from the pose 3.4, 83.1, 104.6: "stopped at the limit of base"
  assert.equal(found.ok, true, found.reason);
  assert.ok(within(reviewed, found.q));
});

for (const [what, arm] of Object.entries(ARMS))
  test(`${TARGETS} reachable targets, none missed: ${what}`, () => {
    const random = randomFrom(1),
      missed = [];
    for (let i = 0; i < TARGETS; i++) {
      const pose = arm.joints.map((j) => j.limits[0] + random() * (j.limits[1] - j.limits[0]));
      const target = fk(arm, pose).position,
        found = ik(arm, target);
      const at = fk(arm, found.q).position,
        off = Math.hypot(...at.map((x, k) => x - target[k]));
      if (!found.ok || off > 1e-5 || !within(arm, found.q)) missed.push({ pose, reason: found.reason });
    }
    assert.deepEqual(missed, []);
  });

test('a target past the reach is still refused, with the distance it misses by', () => {
  const far = ik(reviewed, [500, 0, 60]); // the arm is 270 mm long, its shoulder at 60 mm
  assert.equal(far.ok, false);
  assert.ok(Math.abs(far.miss - 230) < 1e-3, `${far.miss}`);
});
