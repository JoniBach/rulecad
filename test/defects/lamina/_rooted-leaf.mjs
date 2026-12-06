// A leaf 30 mm long rooted on the frame, its tip in a body the hand lifts 1.5 mm, a force asked of it at most 0.2 N
// (it takes 0.09 N bent freely), and `more` frame added (#398)
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({ size: [Math.abs(x1 - x0), Math.abs(y1 - y0)], center: [(x0 + x1) / 2, (y0 + y1) / 2] });

export const rootedLeaf = (more = []) => ({
  height: 6,
  gap: 0.3,
  material: flexureMaterial({ modulus: 2100, strength: 50 }),
  printer: { line: 0.42, layer: 0.2, wall_min: 0.84 },
  check: { fe: false, frame: false, across: false },
  ground: [rect(-8, -8, 0, 8), rect(31.5, 4.2, 37, 8), ...more.map(([x0, y0, x1, y1]) => rect(x0, y0, x1, y1))],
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
  requires: [{ step: 'rest>bent', joint: 'leaf', peak: [0, 0.2] }],
});
