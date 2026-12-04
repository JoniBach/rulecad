// Shared by the support-part cases: a block 40 x 20 x 12 mm with a slot 5 mm wide through it, open to the bed, and a
// boss 2 x 10 mm hanging from the slot's roof down to z = 6; and a pillar under the boss, up to a given height.
import jscad from '@jscad/modeling';
import { box, trianglesOf } from './_mesh.mjs';
const { cuboid } = jscad.primitives,
  { subtract, union } = jscad.booleans;
/** The block with its hanging boss, as triangles. */
export const hung = trianglesOf(
  union(
    subtract(cuboid({ size: [40, 20, 12], center: [20, 10, 6] }), cuboid({ size: [5, 30, 10], center: [30.5, 10, 5] })),
    cuboid({ size: [2, 10, 5], center: [30.5, 10, 8.5] }),
  ),
);
/** A pillar under the boss, from the bed up to `top` mm, as triangles. */
export const pillar = (top) => box([29.5, 5, 0], [31.5, 15, top]);
