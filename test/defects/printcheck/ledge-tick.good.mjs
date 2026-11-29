// A plain cylinder 40 mm across and 23 mm tall: no overhang anywhere, and the overhang checks tick.
import jscad from '@jscad/modeling';
import { printer, trianglesOf } from './_mesh.mjs';
export default () => ({
  triangles: trianglesOf(jscad.primitives.cylinder({ radius: 20, height: 23, center: [0, 0, 11.5], segments: 96 })),
  printer,
});
