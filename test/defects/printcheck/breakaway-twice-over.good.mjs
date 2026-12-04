// The same slab on two pads lying over each other that reach right across it between them.
import { box, printer } from './_mesh.mjs';
export default {
  triangles: [
    ...box([-20, -20, 10], [20, 20, 12]),
    ...box([-20, -20, 0], [5, 20, 9.8]),
    ...box([-5, -20, 0], [20, 20, 9.8]),
  ],
  printer,
};
