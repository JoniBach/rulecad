// A mushroom: a 10 mm stem 20 mm tall under a disc 40 mm across, whose flat underside is a 15 mm ledge all round.
// The overhang checks leave flat undersides to the ledge check, and ticked "no overhangs" above its warning.
import jscad from '@jscad/modeling';
import { printer, trianglesOf } from './_mesh.mjs';
const { cylinder } = jscad.primitives;
export default () => ({
  triangles: trianglesOf(
    jscad.booleans.union(
      cylinder({ radius: 5, height: 20, center: [0, 0, 10], segments: 48 }),
      cylinder({ radius: 20, height: 3, center: [0, 0, 21.5], segments: 96 }),
    ),
  ),
  printer,
});
