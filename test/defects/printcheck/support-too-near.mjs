// A 40 mm slab over a support that is a part of its own, drawn 0.05 mm under it: no printer leaves that gap, and the two
// print joined. It passed as a support to snip off, 0.2 mm under (#1009).
import { box, printer } from './_mesh.mjs';
const slab = box([-20, -20, 10], [20, 20, 12]),
  pad = box([-20, -20, 0], [20, 20, 9.95]);
export default {
  triangles: [...slab, ...pad],
  printer,
  options: { parts: [{ triangles: slab }, { triangles: pad, role: 'support' }] },
};
