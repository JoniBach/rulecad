// Shared by the overhang-beside-bridges, counterbore-on-bed and ledge-tick cases (#382): the shapes they are made of.
import jscad from '@jscad/modeling';
import { trianglesOf } from './_mesh.mjs';
const { cuboid, cylinder } = jscad.primitives,
  { translate } = jscad.transforms,
  { subtract } = jscad.booleans,
  { hull } = jscad.hulls;
/** A box from corner lo to corner hi. */
export const block = (lo, hi) =>
  translate(
    lo.map((l, k) => (l + hi[k]) / 2),
    cuboid({ size: lo.map((l, k) => hi[k] - l) }),
  );
/** A wedge 20 mm long whose underside leans 60° from upright over 10 mm. */
export const wedge = () =>
  hull(block([0, 0, 0], [10, 20, 0.01]), block([0, 0, 9.99], [10 + 10 * Math.tan((60 * Math.PI) / 180), 20, 10]));
/** A block with fifteen 2 mm slots open to the bed, each bridged at z 10. */
export const ribbed = () =>
  subtract(
    block([38, 0, 0], [100, 40, 12]),
    ...Array.from({ length: 15 }, (_, i) => block([40 + i * 4, 2, -1], [42 + i * 4, 38, 10])),
  );
/** A 30 mm plate 12 mm thick with a 3.5 mm hole and a 6.4 mm seat 4 mm deep, on the bed (onBed) or on top. */
export const counterbored = (onBed) =>
  trianglesOf(
    subtract(
      cuboid({ size: [30, 30, 12], center: [0, 0, 6] }),
      cylinder({ radius: 1.75, height: 20, center: [0, 0, 6], segments: 48 }),
      cylinder({ radius: 3.2, height: 8, center: [0, 0, onBed ? 0 : 12], segments: 48 }),
    ),
  );
