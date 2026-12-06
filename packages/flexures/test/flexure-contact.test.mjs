// In the lamina's physics a flexure touches what it meets: the body it is rooted on, past its root, and the other
// flexures (#398). It used to be tested only against bodies other than its own two, and never against another
// flexure, so frame placed in a spring's bending path near its root, or a second spring in the first one's way,
// changed neither the force curve nor the strain. The body at a flexure's far end is not yet a contact: see the
// change note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
const petg = flexureMaterial({ modulus: 2100, strength: 50 });
const fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };
const base = {
  height: 6,
  gap: 0.3,
  material: petg,
  printer: fdm,
  physics: {},
  check: { fe: false, frame: false, across: false },
};

// The most force the hand needs on a joint, over the sequence
const peak = (m, joint) =>
  Math.max(0, ...m.findings.filter((f) => f.code === 'lamina.force' && f.joint === joint).map((f) => f.peak));
// The largest contact force between two parts, over the physics' frames
const contact = (m, a, b) =>
  Math.max(
    0,
    ...m.frames.flatMap((fr) =>
      (fr.forces || [])
        .filter((x) => x.kind === 'contact' && ((x.on === a && x.by === b) || (x.on === b && x.by === a)))
        .map((x) => Math.hypot(...x.force)),
    ),
  );

// A leaf 30 mm long rooted on the ground (the frame), its tip in a body the hand lifts; `more` is frame added
const rootedLeaf = (more) => ({
  ...base,
  ground: [rect(-8, -8, 0, 8), rect(31.5, 4.2, 37, 8), ...more],
  bodies: { tip: rect(30, -2, 37, 2) },
  joints: {
    leaf: {
      kind: 'leaf',
      params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
      at: [0, 0],
      from: 'ground',
      to: 'tip',
    },
  },
  states: { bent: { leaf: 1.5 } },
  sequence: ['rest', 'bent', 'rest'],
});

test('frame in the bending path of a leaf rooted on it takes load: the force rises and the contact is reported', async () => {
  const clear = await lamina(rootedLeaf([]));
  // a block of the frame 0.33 mm above the leaf's face, over its middle: the leaf, bending up, meets it
  const blocked = await lamina(rootedLeaf([rect(12, 0.75, 20, 3.9)]));
  assert.equal(contact(clear, 'leaf', 'ground'), 0, 'with nothing in its way the leaf touches nothing past its root');
  assert.ok(
    contact(blocked, 'leaf', 'ground') > 0.01,
    `the leaf presses on the block: ${contact(blocked, 'leaf', 'ground')} N`,
  );
  assert.ok(
    peak(blocked, 'leaf') > 1.5 * peak(clear, 'leaf'),
    `bending it against the block takes more: ${peak(blocked, 'leaf')} N against ${peak(clear, 'leaf')} N clear`,
  );
});

// A leaf rooted on the frame and lifted at its tip, and above it a curved spring, rooted on the same frame, that runs
// out over the leaf, dips towards it short of the leaf's tip and turns back up to a block of its own: lifting the leaf
// brings it up into the dip, where neither the spring's root nor its block is in the way
const crossing = (withCurve) => ({
  ...base,
  ground: [rect(-8, -8, 0, 12)],
  bodies: {
    tip: rect(30, -2, 37, 2),
    ...(withCurve ? { cap: rect(16, 8, 24, 11) } : {}),
  },
  joints: {
    low: {
      kind: 'leaf',
      params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
      at: [0, 0],
      from: 'ground',
      to: 'tip',
    },
    ...(withCurve
      ? {
          high: {
            kind: 'curve',
            params: {
              points: [
                [0, 3.5],
                [14, 2.2],
                [24, 1.6],
                [27, 4],
                [20, 8],
              ],
              thickness: 0.84,
              width: 6,
              start: 0,
              end: 90,
              into: 0.84,
            },
            from: 'ground',
            to: 'cap',
          },
        }
      : {}),
  },
  states: { up: { low: 2 } },
  sequence: ['rest', 'up', 'rest'],
});

test('two flexures that cross in travel touch: the one pushed aside adds to the force', async () => {
  const alone = await lamina(crossing(false));
  const both = await lamina(crossing(true));
  assert.ok(
    contact(both, 'low', 'high') > 0.01,
    `the lower leaf presses on the upper one: ${contact(both, 'low', 'high')} N`,
  );
  assert.ok(
    peak(both, 'low') > 1.2 * peak(alone, 'low'),
    `lifting it into the other leaf takes more: ${peak(both, 'low')} N against ${peak(alone, 'low')} N alone`,
  );
});
