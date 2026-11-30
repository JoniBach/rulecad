// The frame check (lamina.frame) leaves out a spring rooted on a piece of the frame the plate doesn't join to where
// it is held (a post standing apart in the plane, held by straps over and under it), as it already left out what
// pushes on such a piece: the plate would carry the post off on nothing, and report a bend that cannot happen (#583).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2 };
const rect = (x0, y0, x1, y1) =>
  jscad.primitives.polygon({
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  });

test('a spring rooted on a post the straps hold, apart from the rest of the frame, does not bend the plate, and is named as left out', async () => {
  // The frame: a back block (held in the hand), a bottom bar and a right block; a post stands apart in the middle,
  // held by straps over and under it to the right block. A leaf rises from the post to a tip, bent 4 mm sideways
  const strap = rect(38, -1.5, 51, 1.5);
  const m = await lamina({
    height: 8,
    gap: 0.3,
    material: petg,
    printer: { ...fdm, bridge: 15 },
    check: { fe: false, across: false },
    ground: [rect(-10, -20, 0.5, 30), rect(-10, -20, 55, -15), rect(50, -20, 55, 10), rect(36, -3, 42, 3)],
    bodies: { tip: rect(35, 22, 45, 26) },
    joints: {
      leaf: {
        kind: 'leaf',
        params: { length: 19, thickness: 0.84, fillet: 1, into: 0.84 },
        at: [40, 3],
        angle: 90,
        from: 'ground',
        to: 'tip',
      },
    },
    bridges: [
      { strap: true, shape: strap },
      { strap: true, shape: strap, side: 'bottom' },
    ],
    states: { bent: { leaf: 4 } },
    sequence: ['rest', 'bent', 'rest'],
  });
  const frame = m.findings.filter((f) => f.code === 'lamina.frame');
  assert.ok(frame.length, 'a lamina.frame finding, naming the spring left out');
  for (const f of frame) {
    assert.equal(f.level, 'pass', f.text);
    assert.ok(f.most < 0.01, `the plate doesn't bend: ${f.text}`);
  }
  assert.ok(
    frame.some((f) => f.untied?.includes('leaf') && /left out: the leaf flexure/.test(f.text)),
    frame.map((f) => f.text).join('; '),
  );
});
