// A 40 x 40 mm slab 0.2 mm above two pads with a gap 5.5 mm wide between them. The slab's underside is two triangles,
// measured at steps of 6.7 mm across each, and the gap lies between two steps: no point in it was ever measured.
import { box, printer } from './_mesh.mjs';
export default {
  triangles: [
    ...box([-20, -20, 10], [20, 20, 12]),
    ...box([-20, -20, 0], [0.5, 20, 9.8]),
    ...box([6, -20, 0], [20, 20, 9.8]),
  ],
  printer,
};
