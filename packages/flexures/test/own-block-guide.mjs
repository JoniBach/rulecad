// A stem on a parallel guide whose base block sits on a post of the frame, or stands in the air beside it: shared by
// lamina-frame-own-block.test.mjs and the seeded defect in test/defects/lamina/ (#802).
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  rect = (x0, y0, x1, y1) =>
    jscad.primitives.polygon({
      points: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
    });

// A stem on a parallel guide (along x; the stem moves in y). The guide's base block runs from x = -3 to 0, its leaves
// from x = 0. The frame is a post at the back: `post` 'into' reaches 0.84 mm into the base block (the block stands
// 2.16 mm out of it, as the key's does); 'apart' stops 0.6 mm short of the block, so the block stands in the air;
// 'whole' takes in the whole block. `floor`: a bar of the frame under the lower leaf near its far end, 0.5 mm below
// it, that the leaf is pressed onto. `t`: the leaves' thickness
/** The lamina spec. @param {{ post?: 'into' | 'apart' | 'whole', floor?: boolean, t?: number }} [o] */
export function guided({ post = 'into', floor = false, t = 0.84 } = {}) {
  const back = { into: -3 + 0.84, apart: -3 - 0.6, whole: 0.5 }[post],
    lower = -(6 / 2 + t); // the lower leaf's underside
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: { line: 0.42, layer: 0.2 },
    check: { across: false, fe: false },
    kinematic: false,
    ground: [rect(-10, -10, back, 10), ...(floor ? [rect(-10, -10, 40, -8), rect(20, -8.5, 26, lower - 0.5)] : [])],
    bodies: { stem: [rect(30, -6, 36, 6)] },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: 30, thickness: t, gap: 6, shuttle: 3, base: 3, into: 0.84 },
        at: [0, 0],
        from: 'ground',
        to: 'stem',
      },
    },
    states: { pressed: { guide: floor ? -1.5 : -2 } },
    sequence: ['rest', 'pressed', 'rest'],
  };
}
