// The same slab and pad with a 2 mm cube beside them, joined to nothing: truly loose.
import { box, printer } from './_mesh.mjs';
export default {
  triangles: [
    ...box([-20, -20, 10], [20, 20, 12]),
    ...box([-20, -20, 0], [20, 20, 9.8]),
    ...box([40, 0, 0], [42, 2, 2]),
  ],
  printer,
};
