// A launcher whose disc presses open the wall of its barrel as it fires: shared by lamina-frame-shot.test.mjs and the
// seeded defect in test/defects/lamina/.
//
// A pusher on a parallel guide (rooted in the frame's back block, the pusher moving along y) is drawn back 5 mm and let
// go; it throws a loose disc up a barrel between two walls of the frame, hung from its top bar. The right wall is a
// thin arm with a bump on its inner face, half a millimetre into the disc's way: the disc presses the arm outwards as
// it passes. Beyond the arm, the print's gap and a little more away, an arm of the pusher runs up beside it. Nothing
// touches the barrel's walls until the shot, so the frame is only pushed onto the pusher during it. `bump: false`
// gives the barrel made right: straight walls, the disc running clear of them.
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

/** The lamina spec. @param {{ bump?: boolean }} [o] */
export function barrelWallShot({ bump = true } = {}) {
  const L = 30,
    t = 0.84,
    half = 4 + t + 1,
    g = 0.3,
    top = half + 22;
  return {
    height: 6,
    gap: g,
    material: { ...petg, density: 1.27 },
    printer: fdm,
    check: { fe: false, across: false },
    ground: [
      rect(-8, -6, 0.5, 6), // the guide's root block, held in the hand (the frame's back quarter)
      // a stout frame closed round it (#859: an open frame of 3 mm bars, struck by the pusher, bends its walls onto the
      // disc within the energy the shot stores, straight walls or not)
      rect(-8, -14, -5, top + 10), // the back column
      rect(-8, top, L + 18, top + 10), // the top bar
      rect(-8, -14, L + 18, -11.5), // the bottom bar, under the pusher drawn back
      rect(L + 12, -14, L + 18, top + 10), // the front column
      rect(L + 1, half + g, L + 3.3 - g, top + 0.1), // the barrel's left wall, the pusher's stop
      rect(L + 7, 9, L + 8.2, top + 0.1), // its right wall, a thin arm hanging from the top bar
      ...(bump
        ? [
            poly([
              [L + 7.01, 14],
              [L + 5.9, 15.5],
              [L + 7.01, 17],
            ]),
          ]
        : []), // the bump, 0.5 mm into the disc's way
    ],
    bodies: {
      // the pusher, and its arm beside the right wall (0.6 mm from it)
      pusher: [rect(L, -half, L + 10, half), rect(L + 8.8, half - 0.1, L + 10.5, 22)],
    },
    joints: {
      spring: {
        kind: 'parallelGuide',
        params: { length: L, thickness: t, gap: 8, shuttle: 3, base: 3, fillet: 1, into: t },
        at: [0, 0],
        angle: 0,
        from: 'ground',
        to: 'pusher',
      },
    },
    free: { disc: { shape: rect(L + 3.6, half + g, L + 6.4, half + g + 4), mass: 0.5 } },
    states: { drawn: { spring: -5 } },
    sequence: ['rest', 'drawn'],
    fire: { from: 'drawn', disc: 'disc', duration: 0.01 },
  };
}
