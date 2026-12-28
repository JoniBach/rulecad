// A joint that follows another (a pair of gears, a parallelogram) has limits of its own, and the pose found keeps
// inside them (issue #1005). The solver looked for a pose inside the driven joints' limits alone and stopped at the
// first that landed on the target: where that one took the follower past its stop, the target was called out of reach,
// about 4 in 10 on the arm below, though the elbow bent the other way reaches it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chain, checkChain, fk, ik, planToolpath, reach } from '../robots.mjs';

const TARGETS = 2000;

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

const Z = [0, 0, 1];
// Three 100 mm links, the wrist following the elbow, which its own limits leave free over 150° either way
const armWith = (follow, limits, elbow = [-150, 150]) =>
  chain({
    joints: [
      { name: 'shoulder', type: 'revolute', origin: [0, 0, 0], axis: Z, limits: [-180, 180] },
      { name: 'elbow', type: 'revolute', origin: [100, 0, 0], axis: Z, limits: elbow },
      { name: 'wrist', type: 'revolute', origin: [100, 0, 0], axis: Z, follow: { joint: 'elbow', ...follow }, limits },
    ],
    tool: [100, 0, 0],
  });
const limited = armWith({ ratio: 1 }, [-10, 90]);

// Targets made by fk from random poses, the elbow's within [lo, hi]: those ik refuses, and any pose it gives that is
// off its target or takes the wrist past [least, most]
function missed(arm, [lo, hi], wristAt, [least, most], seed = 1) {
  const random = randomFrom(seed),
    out = [];
  for (let i = 0; i < TARGETS; i++) {
    const pose = [-180 + 360 * random(), lo + (hi - lo) * random()],
      target = fk(arm, pose).position,
      found = ik(arm, target),
      off = Math.hypot(...fk(arm, found.q).position.map((x, k) => x - target[k])),
      wrist = wristAt(found.q[1]);
    if (!found.ok || off > 1e-5 || wrist < least - 1e-6 || wrist > most + 1e-6)
      out.push({ pose, reason: found.reason });
  }
  return out;
}

test(`${TARGETS} reachable targets, none refused, on an arm whose wrist follows its elbow within limits of its own`, () => {
  for (const seed of [1, 2, 3])
    assert.deepEqual(
      missed(limited, [-10, 90], (elbow) => elbow, [-10, 90], seed),
      [],
    );
});

test('nor where the wrist is geared the other way, two to one and set over by some degrees', () => {
  // (the wrist at -2 x elbow + 20, within [-100, 60]: the elbow from -20 to 60)
  const geared = armWith({ ratio: -2, offset: 20 }, [-100, 60]);
  assert.deepEqual(
    missed(geared, [-20, 60], (elbow) => -2 * elbow + 20, [-100, 60]),
    [],
  );
});

test('the target of the issue is reached with the elbow bent the way the wrist allows', () => {
  const found = ik(limited, [-31.615, 173.105, 0]);
  assert.equal(found.ok, true, found.reason);
  assert.ok(Math.abs(found.q[0] - 32.67) < 0.01 && Math.abs(found.q[1] - 67.68) < 0.01, `${found.q}`);
});

test('a stroke between two poses the arm can take is drawn', () => {
  const points = [
    [32.67, 67.68],
    [35, 60],
  ].map((q) => fk(limited, q).position);
  const plan = planToolpath(limited, [{ name: 'line', points }]);
  assert.deepEqual(
    plan.findings.filter((x) => x.level === 'fail').map((x) => x.text),
    [],
  );
  assert.equal(plan.ok, true);
});

test('a target only the wrist past its limits would reach is refused, naming the wrist', () => {
  const target = fk(limited, [0, 120]).position; // (the wrist at 120, 30 past its stop)
  const found = ik(limited, target);
  assert.equal(found.ok, false);
  assert.equal(found.code, 'limits');
  assert.equal(found.blocked, 'wrist');
  assert.ok(found.q[1] <= 90 + 1e-6 && found.miss > 1, `${found.q} misses by ${found.miss}`);
  assert.match(found.reason, /"wrist", which follows "elbow"/);
});

test('the margin a reach gives is to the end the wrist allows, not the elbow', () => {
  const [x, y] = fk(limited, [0, 89]).position;
  const { samples } = reach(limited, { region: { x: [x, x + 1e-3], y: [y, y + 1e-3] }, step: 1 });
  assert.equal(samples[0].reachable, true);
  assert.ok(Math.abs(samples[0].q[1] - 89) < 1e-3, `${samples[0].q}`);
  // (1 degree of elbow, to where the wrist stops, is under 5 mm at the tool; the elbow's own limit is 61 degrees off)
  assert.ok(samples[0].margin < 5, `margin ${samples[0].margin}`);
});

test('a turning joint that follows another has no limits but those written, as a sliding one has none', () => {
  // (geared two to one under an elbow free over 150 degrees either way, it turns 300: 76 of 2,000 were refused when it
  // was held to a half turn nobody had written)
  const free = armWith({ ratio: 2 }, undefined);
  assert.equal(free.joints[2].limits, null);
  assert.deepEqual(chain(JSON.parse(JSON.stringify(free))).joints[2].limits, null);
  // (the one or two still missed are the solver's own, stopped at the shoulder's limit: packages/robots/README.md)
  const refused = missed(free, [-150, 150], (elbow) => 2 * elbow, [-300, 300]);
  assert.ok(refused.length <= 4 && !refused.some((x) => /wrist/.test(x.reason)), JSON.stringify(refused));
  // written, they are kept
  assert.deepEqual(armWith({ ratio: 2 }, [-180, 180]).joints[2].limits, [-180, 180]);
});

test('a chain whose follower can go nowhere its leader does is refused by name', () => {
  for (const [follow, limits] of [
    [{ ratio: 1 }, [160, 170]],
    [{ ratio: 0, offset: 20 }, [-10, 10]],
  ]) {
    const [found] = checkChain({
      joints: armWith(follow, undefined).joints.map((j, i) => (i === 2 ? { ...j, limits } : j)),
    });
    assert.equal(found.level, 'fail');
    assert.equal(found.code, 'chain.limits');
    assert.match(found.text, /"wrist" follows "elbow"/);
  }
  // meeting at one pose is enough
  assert.equal(ik(armWith({ ratio: 1 }, [150, 170]), fk(limited, [10, 150]).position).ok, true);
});

test('a joint that follows a follower limits the one that drives them both', () => {
  const arm = chain({
    joints: [
      ...armWith({ ratio: 1 }, undefined).joints,
      {
        name: 'tip',
        type: 'revolute',
        origin: [50, 0, 0],
        axis: Z,
        follow: { joint: 'wrist', ratio: 2 },
        limits: [0, 60],
      },
    ],
    tool: [50, 0, 0],
  });
  assert.deepEqual(
    missed(arm, [0, 30], (elbow) => elbow, [0, 30]),
    [],
  );
});
