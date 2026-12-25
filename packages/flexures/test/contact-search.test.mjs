// The lamina's physics asks at every step what touches what. It used to look at every point of every outline, and at
// every element of a flexure from every one of its nodes, working out each body's turn afresh for each point: most of
// the in-line launcher's cold build (#879). Now it passes over a run of points, or of elements, that is far off at one
// look, and works out each body's turn once a step. This holds the work to a count (the looks at a body's turn and at
// the distance grids), not to a time, and the figures it gives to those it gave before the change, to the last few
// digits: what is passed over is only what touches nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../physics.mjs';
import { beamSystem, equilibrium } from '../beams.mjs';
import { relClose } from '../../../test/assert.mjs';

const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const still = [1, 0, 0, 0, 1, 0];
// A leaf 30 mm long, rooted on the frame, its tip in a block the hand lifts on to a stop of the frame's, sliding along
// its face (friction); a long stretch of frame runs beside, never touched
const lifted = (started) => ({
  parts: {
    ground: {
      kind: 'ground',
      shape: [rect(-8, -8, 0, 8), rect(31.5, 2.6, 45, 8), rect(-8, -14, 60, -9)],
    },
    tip: { kind: 'body', shape: [rect(30, -2, 37, 2)] },
    leaf: { kind: 'flexure' },
  },
  joints: {
    leaf: {
      kind: 'leaf',
      params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
      place: still,
      from: 'ground',
      to: 'tip',
    },
  },
  material: { E: 2100 },
  height: 6,
  gap: 0.3,
  states: { up: { leaf: 0.65 } },
  sequence: ['rest', 'up', 'rest'],
  kinematic: (v) => {
    started(); // (the distance grids are made: from here on it is the solve that asks)
    return { ground: still, tip: [1, 0, 0, 0, 1, v.leaf ?? 0] };
  },
});

// Counts how often each of Math's functions named is asked, from start() on
function counter(names) {
  const real = Object.fromEntries(names.map((n) => [n, Math[n]])),
    asked = Object.fromEntries(names.map((n) => [n, 0]));
  let on = false;
  for (const n of names)
    Math[n] = (...a) => {
      if (on) asked[n]++;
      return real[n](...a);
    };
  return { asked, start: () => (on = true), stop: () => Object.assign(Math, real) };
}

test('the contact search passes over what is far off, and gives the same forces', () => {
  const count = counter(['cos', 'hypot']);
  let got;
  try {
    got = simulate(lifted(count.start), { steps: 6, friction: 0.3 });
  } finally {
    count.stop();
  }
  const [up] = got.transitions,
    [, most] = up.curve[0].points.at(-1),
    top = got.frames.find((x) => x.from === 'rest' && x.t === 1),
    stop = top.forces.find((x) => x.kind === 'contact');
  // The same as before the change (figures recorded on the code it changes)
  relClose(most, 47.5936, 1e-4, "the hand's force at the top (N)");
  relClose(stop.force[1], 24.247, 1e-4, "the stop's push on the tip (N)");
  relClose(got.strain.leaf, 0.0017366064, 1e-4, "the leaf's strain");
  relClose(up.end[1], 0.6024064044, 1e-4, 'how far the tip rose (mm)');
  assert.deepEqual(up.unsettled, [], 'every step settles');
  // The work: 23,000 distances and 62,000 turns now; 75,000 and 96,000 when every pair and every point was worked out
  assert.ok(count.asked.hypot < 40_000, `${count.asked.hypot} distances worked out`);
  assert.ok(count.asked.cos < 75_000, `${count.asked.cos} turns worked out`);
});

test("a step tried again with more damping reads the stiffness's entries once", () => {
  const sys = beamSystem({
    bodies: { base: { at: [0, 0], fixed: true } },
    beams: [
      {
        name: 'leaf',
        path: [
          [0, 0],
          [30, 0],
        ],
        thickness: 0.8,
        width: 6,
        E: 2100,
        from: 'base',
      },
    ],
    segments: 6,
  });
  // A push that grows as the tip moves, faster than the leaf resists: the stiffness isn't positive, so the first tries
  // of a step don't go downhill, and it is tried again with more damping
  const y = sys.nodes.at(-1).dof + 1;
  let made = 0,
    read = 0;
  const away = (q, g, H) => {
    const push = 5,
      x = q[y] + 0.1;
    g[y] -= push * x;
    if (H) {
      made++;
      H.add(y, y, -push);
      const forEach = H.forEach;
      H.forEach = (fn) => (read++, forEach(fn));
    }
    return -0.5 * push * x * x;
  };
  const r = equilibrium(sys, { extra: away, iterations: 3 });
  assert.equal(r.iterations, 3, 'it goes on for every step it is let take');
  // (read once a step: nine times, three to a step, when each try read it afresh)
  assert.equal(read, 3, `the entries read ${read} times in 3 steps`);
  assert.equal(made, 4, 'the stiffness made once a step, and once at the end');
});
