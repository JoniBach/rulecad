// Three small laminas for the frame check's loads (#806): shared by lamina-frame-push-loads.test.mjs and the seeded
// defect in test/defects/lamina/.
//
// fixtureStop: shot-stop-arm.mjs's launcher, its pusher throwing a disc up into a stop, but the stop is another layer's
// (a fixture: in the physics, not in this print), with an arm of the printed frame 1 mm over it, so the face the disc
// strikes is 2 mm from the frame. The frame check used to put the disc's blow on that arm.
// wedged: a wedge on a parallel guide, pressed down into a 4 mm slot between two prongs of the frame. It bears on both
// prongs, pushing them apart; the frame check used to load the frame with the two pushes summed (all but cancelling
// across) at their middle, in the slot, where there is no frame. `beside`: a loose block 0.3 mm beside the right prong,
// which the prong is pushed onto; `prong`: the prongs' width (3 mm bends 0.16 mm onto the block, 6 mm holds).
// tapered: a parallel guide whose leaves taper from 3 mm at their ends to 1.2 mm in the middle, pressed onto a bar of
// the frame under its thin middle. The physics measures the leaf's push at its middle, half the thin beam's thickness
// off the bar; the frame check took off half the thickest beam's (1.5 mm), so a push that far off the frame was never
// counted as moved.
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2 },
  poly = (points) => jscad.primitives.polygon({ points }),
  rect = (x0, y0, x1, y1) =>
    poly([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]);

/** The lamina spec. @param {{ fixture?: boolean }} [o] fixture: false prints the stop as frame */
export function fixtureStop({ fixture = true } = {}) {
  const L = 30,
    t = 0.84,
    half = 4 + t + 1,
    g = 0.3,
    y = 14, // the stop's underside, where the disc strikes it
    top = y + 1 + 1 + 2 + 8;
  const stop = rect(L + 2, y, L + 12.1, y + 1);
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
      rect(-8, -14, L + 15, -11.5), // the bottom bar
      rect(-8, top, L + 15, top + 3), // the top bar
      rect(L + 12, -14, L + 15, top + 0.1), // the right-hand column
      rect(L + 2, y + 2, L + 12.1, y + 4), // an arm of the frame, 1 mm over the stop
      ...(fixture ? [] : [stop]),
    ],
    ...(fixture ? { fixtures: [stop] } : {}),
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
    free: { disc: { shape: rect(L + 3.6, half + g, L + 6.4, half + g + 4), mass: 0.5 } },
    states: { drawn: { spring: -5 } },
    sequence: ['rest', 'drawn'],
    fire: { from: 'drawn', disc: 'disc', duration: 0.006 },
  };
}

/** The lamina spec. @param {{ prong?: number, beside?: boolean }} [o] */
export function wedged({ prong = 3, beside = false } = {}) {
  const L = 35,
    half = 2, // the slot's half width
    s = L + 3, // the wedge's tip, at rest
    c = s - (3 * 2 * 2) / (5 * L); // the slot's middle: under the tip where it meets the prongs (the leaves draw it back as they bend)
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: fdm,
    check: { across: false, fe: false },
    kinematic: false,
    physics: { steps: 10 },
    grip: [rect(-11, -31, 0.5, 7), rect(-11, -31, c + 11, -26)],
    ground: [
      rect(-10, -30, 0.5, 6), // the guide's root block
      rect(-10, -30, c + 10, -26), // the bottom bar
      rect(c - half - prong, -26, c - half, -12), // the left prong
      rect(c + half, -26, c + half + prong, -12), // the right prong
    ],
    bodies: {
      wedge: [
        poly([
          [s - 3, 0.5],
          [s - 3, -8.5],
          [s, -13],
          [s + 3, -8.5],
          [s + 3, 0.5],
        ]),
      ],
    },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: L, thickness: 0.84, gap: 6, shuttle: 3, base: 3, into: 0.84 },
        at: [0, -4],
        from: 'ground',
        to: 'wedge',
      },
    },
    ...(beside
      ? { free: { block: { shape: rect(c + half + prong + 0.3, -24, c + half + prong + 4.3, -16), mass: 0.5 } } }
      : {}),
    states: { pressed: { guide: -2.1 } },
    sequence: ['rest', 'pressed', 'rest'],
  };
}

/** The lamina spec. */
export function tapered() {
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: fdm,
    check: { across: false, fe: false },
    kinematic: false,
    ground: [
      rect(-10, -14, 0.5, 14), // the guide's root block
      rect(-10, -14, 45, -12), // the bottom bar
      rect(12, -12, 18, -6.7), // the bar under the leaves' thin middle
    ],
    bodies: { stem: [rect(30, -8, 36, 8)] },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: 30, thickness: 3, gap: 8, shuttle: 3, base: 3, into: 0.84, taper: 1, least: 1.2 },
        at: [0, 0],
        from: 'ground',
        to: 'stem',
      },
    },
    states: { pressed: { guide: -1.5 } },
    sequence: ['rest', 'pressed', 'rest'],
  };
}
