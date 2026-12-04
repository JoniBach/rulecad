// The same slab on two pads that meet: between them they hold all of it.
import { box, printer } from './_mesh.mjs';
export default {
  triangles: [
    ...box([-20, -20, 10], [20, 20, 12]),
    ...box([-20, -20, 0], [3, 20, 9.8]),
    ...box([3, -20, 0], [20, 20, 9.8]),
  ],
  printer,
};
