// Shared by the slot-roof cases: a block 12 mm wide, 12 high and 10 long (along x) with a slot open to the bed under
// it, its section seen along x given as [y, z] corners, drawn as triangles.
import jscad from '@jscad/modeling';
import { trianglesOf } from './_mesh.mjs';
const { polygon } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions,
  { rotateY } = jscad.transforms;
/** @param {number[][]} section the corners [y, z], anticlockwise */
export const slot = (section) =>
  trianglesOf(
    rotateY(Math.PI / 2, extrudeLinear({ height: 10 }, polygon({ points: section.map(([y, z]) => [-z, y]) }))),
  );
