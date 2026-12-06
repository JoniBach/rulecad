// A launcher whose pusher strikes a stop with a thin lip as it fires: shared by lamina-body-shot.test.mjs and the
// seeded defect in test/defects/lamina/.
//
// A pusher on a parallel guide (rooted in the frame's back block, the pusher moving along y) is drawn back 5 mm and let
// go; it throws a loose disc up a barrel. A lip stands out from the pusher's right side, and a stop hangs from the
// frame's top bar a millimetre in front of it: the spring throws the pusher past where it rests, and the lip strikes
// the stop (the barrel's walls stand clear of the pusher's way, so the lip meets the stop first). Nothing touches the lip at any planned step (drawing the pusher back takes the lip away from the stop), so
// only the shot loads it. `lip` is the lip's thickness (mm): 0.6 mm snaps on the stop, 2.5 mm holds.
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

/** The lamina spec. @param {{ lip?: number }} [o] */
export function shotStopLip({ lip = 0.6 } = {}) {
  const L = 30,
    t = 0.84,
    half = 4 + t + 1,
    g = 0.3,
    top = half + 22,
    face = 1 + lip + 0.5; // (the stop's face: half a millimetre in front of the lip)
  return {
    height: 6,
    gap: g,
    material: { ...petg, density: 1.27 },
    printer: fdm,
    check: { fe: false, across: false },
    ground: [
      rect(-8, -6, 0.5, 6), // the guide's root block, held in the hand (the frame's back quarter)
      rect(-8, -6, -5, top + 3), // the back column
      rect(-8, top, L + 18, top + 3), // the top bar
      rect(L + 1, half + 2, L + 3.3 - g, top + 0.1), // the barrel's left wall, clear of the pusher's way past rest
      rect(L + 7, 9, L + 8.2, top + 0.1), // its right wall
      rect(L + 11, face, L + 18, face + 3), // the stop, in front of the lip
      rect(L + 15, face, L + 18, top + 0.1), // and the column it hangs from
    ],
    bodies: {
      // the pusher, with the lip standing out from its right side
      pusher: [rect(L, -half, L + 10, half), rect(L + 9.9, 1, L + 14, 1 + lip)],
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
