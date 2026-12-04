// A lamina for the checks of #397, shared by lamina-thin-and-unsettled.test.mjs and the seeded defects in
// test/defects/lamina/: a 30 mm leaf from a block of the frame to a tip body, bent up at its tip, with a stop above the
// tip (or, with stop false, one out of its way). Extra pieces of frame (`ground`) and of the tip body (`tip`) are
// added as given; physics is off unless asked for.
import jscad from '@jscad/modeling';
import { flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 2100, strength: 50 }),
  fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };
export const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
// a point 6 mm tall under the tip body, `angle` degrees at its apex (up to 60°: wider, it overhangs the body's ends)
export const point = (angle) => {
  const half = 6 * Math.tan((angle * Math.PI) / 360);
  return jscad.primitives.polygon({
    points: [
      [33.5 - half, -2],
      [33.5, -8],
      [33.5 + half, -2],
    ],
  });
};
export const leafSpec = ({ ground = [], tip = [], physics = false, travel = 1.5, check = {}, stop = true } = {}) => ({
  height: 6,
  gap: 0.3,
  material: petg,
  printer: fdm,
  physics,
  check: { fe: false, frame: false, across: false, ...check },
  ground: [rect(-8, -8, 0, 8), ...(stop ? [rect(31.5, 4.2, 37, 8)] : [rect(45, 30, 50, 35)]), ...ground],
  bodies: { tip: [rect(30, -2, 37, 2), ...tip] },
  joints: {
    leaf: {
      kind: 'leaf',
      params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
      at: [0, 0],
      from: 'ground',
      to: 'tip',
    },
  },
  states: { bent: { leaf: travel } },
  sequence: ['rest', 'bent', 'rest'],
});
