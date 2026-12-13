// A launcher whose disc strikes a stop on the frame between two of the shot's frames: shared by
// lamina-frame-shot-blows.test.mjs and the seeded defect in test/defects/lamina/.
//
// A pusher on a parallel guide (rooted in the frame's back block, the pusher moving along y) is drawn back 5 mm and let
// go; it throws a loose disc straight up, clear of everything, into the underside of a stop: an arm of the frame
// standing out from its right-hand column over the disc's way. A second disc, the next to be fired, waits on top of the
// arm, the print's gap above it. The disc is on the stop for about 0.02 ms, a tenth of the 0.3 ms between the frames
// the shot keeps, and none of them falls while it is: the frame check used to load the frame at those frames only, so
// it never saw the blow, and passed. The frame is held at its back block and at the column (grip), so only the arm
// bends. `arm` is the arm's thickness (mm): 2 mm bends into the waiting disc, 10 mm holds.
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

/** The lamina spec. @param {{ arm?: number }} [o] */
export function shotStopArm({ arm = 2 } = {}) {
  const L = 30,
    t = 0.84,
    half = 4 + t + 1,
    g = 0.3,
    y = 14, // the stop's underside
    top = y + arm + 8;
  return {
    height: 6,
    gap: g,
    material: { ...petg, density: 1.27 },
    printer: fdm,
    check: { fe: false, across: false, body: false },
    grip: [rect(-9, -15, 1, top + 4), rect(L + 11.9, -15, L + 16, top + 4)],
    ground: [
      rect(-8, -6, 0.5, 6), // the guide's root block
      rect(-8, -14, -5, top + 3), // the back column
      rect(-8, -14, L + 15, -11.5), // the bottom bar, under the pusher drawn back
      rect(-8, top, L + 15, top + 3), // the top bar
      rect(L + 12, -14, L + 15, top + 0.1), // the right-hand column
      rect(L + 2, y, L + 12.1, y + arm), // the stop: an arm from the column, over the disc's way
    ],
    bodies: { pusher: rect(L, -half, L + 10, half) },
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
    free: {
      disc: { shape: rect(L + 3.6, half + g, L + 6.4, half + g + 4), mass: 0.5 },
      next: { shape: rect(L + 2.5, y + arm + g, L + 5.5, y + arm + g + 3), mass: 0.5 },
    },
    states: { drawn: { spring: -5 } },
    sequence: ['rest', 'drawn'],
    fire: { from: 'drawn', disc: 'disc', duration: 0.006 },
  };
}
