// cad's tests of frame.solve's words (issue #470; in @rulecad/frames/check since issue #507): each clause builder
// alone, on plain data, then the sentence they make together. Nothing here builds a design.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  n3,
  andList,
  solvedAs,
  itemsClause,
  loadsClause,
  jointLoadsClause,
  stallsClause,
  posesClause,
  joinsClause,
  ridingClause,
  websClause,
  laidClause,
  freeClause,
  leftOutClause,
  guessClause,
  solveText,
} from '@rulecad/frames/check';

const beam = (id) => ({ beam: { id } });

test('n3 and andList: a figure to three places with no trailing zeros, and a list in words', () => {
  assert.equal(n3(1.5), '1.5');
  assert.equal(n3(2.00049), '2');
  assert.equal(n3(12.345, 1), '12.3');
  assert.equal(andList([]), '');
  assert.equal(andList(['z1.a']), 'z1.a');
  assert.equal(andList(['z1.a', 'z2.a', 'z3.a']), 'z1.a, z2.a and z3.a');
});

test('solvedAs: the beams, the nodes and each support, how it holds and why', () => {
  assert.equal(
    solvedAs({ beams: 1, nodes: 2, supports: [{ where: 'x1.a', how: 'pinned', why: 'frame.supports' }] }),
    'the frame is solved as 1 beam on 2 nodes, held at x1.a (pinned, frame.supports), under its own weight',
  );
  assert.match(
    solvedAs({
      beams: 12,
      nodes: 34,
      supports: [
        { where: 'z1.a', how: 'pinned', why: 'foot-z1, a levelling-foot' },
        { where: 'z2.a', how: 'fixed', why: 'frame.supports' },
      ],
    }),
    /^the frame is solved as 12 beams on 34 nodes, held at z1\.a \(pinned, foot-z1, a levelling-foot\), z2\.a \(fixed/,
  );
});

test('itemsClause and loadsClause: items counted once however many places carry them, and the loads', () => {
  assert.equal(itemsClause([]), '');
  assert.equal(itemsClause([{ id: 'psu' }]), ', 1 item mounted on it');
  assert.equal(itemsClause([{ id: 'beam' }, { id: 'beam' }, { id: 'psu' }]), ', 2 items mounted on it');
  assert.equal(loadsClause(0), '');
  assert.equal(loadsClause(1), ' and 1 load');
  assert.equal(loadsClause(3), ' and 3 loads');
});

test("jointLoadsClause: each joint's load and the beams it is carried into, one way and then the other", () => {
  assert.equal(jointLoadsClause([]), '');
  const slide = { value: 12.3456, unit: 'N', joint: { id: 'g1' }, note: 'a belt', belt: {}, mount: { ...beam('x1') } };
  assert.equal(
    jointLoadsClause([slide]),
    ', with 12.346 N on g1 (a belt) carried into x1 through its joint, one way and then the other',
  );
  const hinge = { value: 2, unit: 'N m', joint: { id: 'h1' }, note: 'unsaid', belt: null, mount: beam('x1') };
  assert.equal(
    jointLoadsClause([slide, hinge]),
    ', with 12.346 N on g1 (a belt), 2 N m on h1 carried into x1 through their joints, each one way and then the other',
  );
});

test('stallsClause: each motor stalled against its joint, said once for both ends of the travel', () => {
  assert.equal(stallsClause([]), '');
  const x = { motor: 'm1', joint: { id: 'h1' }, value: 4, unit: 'N m', hold: 0.5, motorMount: beam('z1') };
  assert.equal(
    stallsClause([x, { ...x, sign: -1 }]),
    ", and m1 stalled against h1's stop at each end of its travel (4 N m from its 0.5 N m holding torque, on the stop " +
      'and back on its mount on z1)',
  );
});

test('posesClause: the poses, the joints swept together, and the cases where joint loads make them', () => {
  const none = { joints: [], how: null };
  assert.equal(posesClause({ poses: 1, cases: 1, together: none, both: false }), ', in 1 pose');
  assert.equal(
    posesClause({ poses: 9, cases: 18, together: { joints: ['g1', 'g2'], how: 'every way' }, both: true }),
    ', in 9 poses (g1, g2 each swept and then together: every way) (18 cases)',
  );
});

test("joinsClause: what the joins' springs rest on, and how many are an estimate", () => {
  assert.equal(joinsClause('no joins', 0), '; no joins');
  assert.equal(
    joinsClause("16 joins' springs (16 blind: an estimate)", 16),
    "; 16 joins' springs (16 blind: an estimate), 16 of them an estimate until the joint rig (issue 264) measures it, " +
      'so each figure is given with the joins rigid too',
  );
});

test('ridingClause, websClause and laidClause: a beam riding a joint, a panel as a web, a panel lying on beams', () => {
  assert.equal(ridingClause([]), '');
  assert.equal(
    ridingClause([
      { id: 'x5', joint: 'g1', kg: 0.25, on: [{ beam: 'y1', share: 1 }] },
      {
        id: 'x6',
        joint: 'g2',
        kg: 0.5,
        on: [
          { beam: 'y1', share: 0.6 },
          { beam: 'y2', share: 0.4 },
        ],
      },
    ]),
    '. x5 rides on g1, its 0.25 kg weighed on the frame, all of it on y1, the beam its joint is on; ' +
      'x6 rides on g2, its 0.5 kg weighed on the frame, shared as it lies: 60% on y1, 40% on y2',
  );
  assert.equal(websClause([]), '');
  assert.equal(
    websClause([{ id: 'front', k: 1234.5, clips: 8 }]),
    '. front is a shear web on its bay, 1235 N/mm along its diagonal (8 clips, their grip an estimate)',
  );
  assert.equal(laidClause([]), '');
  assert.equal(
    laidClause([{ id: 'shelf', beams: ['x1', 'x2'], kg: 0.3 }]),
    '. shelf lies on x1, x2, which are not joined round it as a bay: its 0.3 kg is spread along them, and it is no ' +
      'shear web',
  );
});

test('freeClause: a way nothing holds, held for the solve, and how to hold it', () => {
  assert.equal(freeClause(false, 'x'), '');
  const t = freeClause(true, 'x1 spins on its own axis (free at x1.b: rx)');
  assert.match(
    t,
    /^\. Nothing holds it one way: x1 spins on its own axis \(free at x1\.b: rx\), with nothing resisting\./,
  );
  assert.match(t, /Hold it with "frame": \{ "supports" \} fixed or resting, or join it into a box$/);
});

test('leftOutClause: beams left out, what they carry, what is on no beam and what has no mass, in that order', () => {
  const none = { left: [], off: [], loose: [], unknown: [] };
  assert.equal(leftOutClause(none), '');
  assert.equal(
    leftOutClause({ left: ['y1'], off: [{ id: 'psu', on: 'y1' }], loose: ['load 2 (z9.a)'], unknown: ['box'] }),
    '. Left out: y1 (not held by a support through joins). Not weighed on the frame, as the beam carrying it is ' +
      'left out: psu (on y1). Not on a beam, so not weighed on the frame: load 2 (z9.a). No mass known for box',
  );
});

test('guessClause: supports guessed and changed from pinned, or left pinned, or nothing to say', () => {
  const base = { guessSaid: 'x1 spins', guessHeld: 'x1.a and x1.b resting', pinnedGuess: [], guessedOnly: true };
  assert.equal(guessClause({ ...base, guess: false, guessedOnly: false }), '');
  const changed = guessClause({ ...base, guess: true, pinnedGuess: ['y1.a'] });
  assert.match(changed, /^\. Its supports are guessed: nothing says where it is held \(no feet, no "frame"/);
  assert.match(
    changed,
    /nothing would hold it: x1 spins\. So it is solved with x1\.a and x1\.b resting \(y1\.a pinned, a guess too\),/,
  );
  assert.match(changed, /Give it feet, or say how it is held in "frame": \{ "supports" \}$/);
  assert.equal(
    guessClause({ ...base, guess: false, pinnedGuess: ['x1.a', 'x1.b'] }),
    '. Its supports are guessed: nothing says where it is held (no feet, no "frame": { "supports" }), so it stands ' +
      'on its lowest ends, x1.a and x1.b, pinned, as feet stand on a floor, and every figure rests on that. Give it ' +
      'feet, or say how it is held in "frame": { "supports" }',
  );
});

test('solveText: the clauses joined in order into one sentence', () => {
  const fm = {
    beams: new Map([['x1', {}]]),
    nodes: { 'x1.a': 0, 'x1.b': 0, 'x1@300': 0 },
    supports: [
      { where: 'x1.a', how: 'pinned', why: 'frame.supports' },
      { where: 'x1.b', how: 'resting', why: 'frame.supports' },
    ],
    carried: [],
    loads: [{}],
    onJoints: [],
    stalls: [],
    poses: [{}],
    cases: [{}],
    together: { joints: [], how: null },
    riding: [],
    webs: [],
    laid: [],
    left: ['y1'],
    off: [],
    loose: [],
    unknown: [],
  };
  const said = { restsJoins: 'no joins', estimates: 0, held: false, heldSaid: '', guess: false, guessedOnly: false };
  assert.equal(
    solveText(fm, { ...said, guessSaid: '', guessHeld: '', pinnedGuess: [] }),
    'the frame is solved as 1 beam on 3 nodes, held at x1.a (pinned, frame.supports), x1.b (resting, ' +
      'frame.supports), under its own weight and 1 load, in 1 pose; no joins. Left out: y1 (not held by a support ' +
      'through joins)',
  );
});
