// A lamina with a hook lip on a moving body that rides over a catch on the frame: shared by
// lamina-body-stress.test.mjs and the seeded defect in test/defects/lamina/.
//
// A slider on a parallel guide (along x, so the slider moves up, +y) carries a pawl: a short stiff leaf with a block
// on its tip, the catch, and from the block a lip reaches right to a pointed nose. The frame's right wall has a bump on
// its face. Going up, the nose rides over the bump, the pawl giving to let it by, and the bump pushes the nose aside
// with the pawl's force. The physics moves the catch as a rigid body; what that push does to the lip is the body
// check's to say. `lip` is the lip's thickness (mm): 0.6 mm snaps, 2 mm holds.
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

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
const poly = (points) => jscad.primitives.polygon({ points });

/**
 * The lamina spec. `large` adds a wide plate to the catch, up and to the left of the lip, joined on beside the lip's
 * block: the same lip on a body whose grid is many times coarser.
 * @param {{ lip?: number, large?: boolean }} [o]
 */
export function hookLipCatch({ lip = 0.6, large = false } = {}) {
  const x0 = 67.5; // the wall's face
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: fdm,
    check: { across: false, fe: false, frame: false },
    ground: [
      rect(-10, -25, 0.5, 50), // the back block: the guide's root, and where the frame is held (its back quarter)
      rect(-10, 45, 90, 50), // the top bar
      rect(x0, -25, 90, 45.5), // the right wall
      rect(-10, -25, 90, -20), // the bottom bar
      poly([
        [x0 + 0.01, 29],
        [x0 - 1, 30.5],
        [x0 + 0.01, 32],
      ]), // the catch on the wall: a bump 1 mm proud of its face
    ],
    bodies: {
      // the block on the guide, and a post beside the catch that stops the pawl giving too far
      slider: [rect(50, -7, 64, 7), rect(56, 6.9, 58.5, 24)],
      // the block on the pawl's tip, the lip standing up from its right-hand side, and the lip's nose
      catch: [
        rect(60, 18.16, 64.5, 21),
        rect(64.5 - lip, 20.9, 64.5, 28.9),
        poly([
          [64.5, 26.5],
          [x0 - 0.3, 27.7],
          [64.5, 28.9],
        ]),
        ...(large ? [rect(60, 20.9, 61, 31), rect(10, 31, 61, 40)] : []),
      ],
    },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: 50, thickness: 0.84, gap: 8, shuttle: 3, base: 3, fillet: 1.5, into: 0.84 },
        at: [0, 0],
        angle: 0,
        from: 'ground',
        to: 'slider',
      },
      pawl: {
        kind: 'leaf',
        params: { length: 12, thickness: 2.94, fillet: 1, into: 0.84 },
        at: [61.75, 7],
        angle: 90,
        from: 'slider',
        to: 'catch',
      },
    },
    follows: { pawl: { by: ['ground'], give: 1 } },
    states: { up: { guide: 4 }, back: { guide: 0 } },
    sequence: ['rest', 'up', 'back'],
  };
}
