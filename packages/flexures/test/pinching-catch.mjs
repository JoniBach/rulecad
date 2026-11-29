// A lamina with a catch on its frame that pushes the frame shut part-way through a stroke: shared by
// lamina-frame-contact.test.mjs and the seeded defect in test/defects/lamina/.
//
// A slider on a parallel guide (along x, so the slider moves up, +y) carries a tooth on a leaf (the pawl). The frame
// has a thin arm (the tine) hanging from its top bar, with a bump on its left face: the catch. Going up, the tooth
// rides over the bump half-way, the pawl giving to let it by, and pushes the tine right. Right of the tine, an arm
// of the slider runs up beside it, the print's gap and a little more away: the channel. At the end of the stroke the
// tooth is past the bump and nothing bears on the tine; part-way, the tooth's push bends it onto the slider's arm.
// `tine` is the tine's width (mm) and `closed` ties the frame round (a bottom bar and a side): 1.5 mm and open
// pinches; 2 mm and tied round holds the channel open.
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

/** The lamina spec. @param {{ tine?: number, closed?: boolean }} [o] */
export function pinchingCatch({ tine = 1.5, closed = false } = {}) {
  const x0 = 67.5,
    x1 = x0 + tine; // the tine's faces
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: fdm,
    check: { across: false, fe: false },
    ground: [
      rect(-10, -25, 0.5, 50), // the back block: the guide's root, and where the frame is held (its back quarter)
      rect(-10, 45, 90, 50), // the top bar
      rect(x0, 15, x1, 45.5), // the tine, hanging from the top bar
      poly([
        [x0 + 0.01, 24.5],
        [x0 - 1, 25.5],
        [x0 + 0.01, 26.5],
      ]), // the catch: a bump 1 mm proud of the tine's face
      ...(closed ? [rect(-10, -25, 90, -20), rect(85, -25, 90, 50)] : []), // tied round: a bottom bar and a side
    ],
    bodies: {
      // the block on the guide, a post that stops the pawl, and the arm right of the tine (the guide's travel draws
      // the slider back 0.2 mm over the stroke, so it starts 0.5 mm from the tine)
      slider: [rect(50, -7, 64, 7), rect(56, 6.9, 58.5, 25), rect(63.9, -7, 72, 0), rect(x1 + 0.5, -7, 72, 36)],
      tooth: poly([
        [60, 19.5],
        [66, 19.5],
        [66, 22],
        [x0 - 0.3, 23.5],
        [66, 25],
        [60, 25],
      ]),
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
        params: { length: 15, thickness: 0.84, fillet: 1, into: 0.84 },
        at: [62, 7],
        angle: 90,
        from: 'slider',
        to: 'tooth',
      },
    },
    follows: { pawl: { by: ['ground'], give: 1 } },
    states: { up: { guide: 4 } },
    sequence: ['rest', 'up', 'rest'],
  };
}
