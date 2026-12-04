// A 40 x 40 mm slab 0.2 mm above two pads that lie over each other (two solids, not joined into one) and reach 30 mm
// across it between them. Each pad's share of the underside was added up, so the two came to more than all of it.
import { box, printer } from './_mesh.mjs';
export default {
  triangles: [
    ...box([-20, -20, 10], [20, 20, 12]),
    ...box([-20, -20, 0], [10, 20, 9.8]),
    ...box([-15, -20, 0], [10, 20, 9.8]),
  ],
  printer,
};
