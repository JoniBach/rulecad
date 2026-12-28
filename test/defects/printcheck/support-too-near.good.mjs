// The same slab with its support the full 0.2 mm under it, to be snipped off.
import { box, printer } from './_mesh.mjs';
const slab = box([-20, -20, 10], [20, 20, 12]),
  pad = box([-20, -20, 0], [20, 20, 9.8]);
export default {
  triangles: [...slab, ...pad],
  printer,
  options: { parts: [{ triangles: slab }, { triangles: pad, role: 'support' }] },
};
