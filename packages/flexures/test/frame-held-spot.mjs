// A frame pulled by a leaf, held where the test says: shared by lamina-frame-sag.test.mjs and the seeded defects in
// test/defects/lamina/ (frame-held-at-a-spot).
//
// The frame of lamina-frame-untied.test.mjs without its post: a back block, a bottom bar and a right-hand column, a
// leaf standing up from the bottom bar to a tip, bent 4 mm sideways. `grip` is where it is held (by default, its back
// quarter); `thickness` the leaf's (0.84 mm pulls 0.4 N bent; 3.5 mm, 28 N).
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2 };
/** A rectangle from its corners. @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
export const rect = (x0, y0, x1, y1) =>
  jscad.primitives.polygon({
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  });

/** The lamina spec. @param {{ grip?: object[], thickness?: number }} [o] */
export const leafFrame = ({ grip, thickness = 0.84 } = {}) => ({
  height: 8,
  gap: 0.3,
  material: petg,
  printer: fdm,
  check: { fe: false, across: false },
  ...(grip ? { grip } : {}),
  ground: [rect(-10, -20, 0.5, 30), rect(-10, -20, 55, -15), rect(50, -20, 55, 10)],
  bodies: { tip: rect(35, 22, 45, 26) },
  joints: {
    leaf: {
      kind: 'leaf',
      params: { length: 19, thickness, fillet: 1, into: 0.84 },
      at: [40, -15],
      angle: 90,
      from: 'ground',
      to: 'tip',
    },
  },
  states: { bent: { leaf: 4 } },
  sequence: ['rest', 'bent', 'rest'],
});

/** The spot the defect holds it by: a 0.3 mm square at its back corner. */
export const spot = () => [rect(-10, -20, -9.7, -19.7)];
