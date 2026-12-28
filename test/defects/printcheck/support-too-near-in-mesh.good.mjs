// The pad half a gap under the slab, 0.1 mm: the nearest that still counts as a support to snip off.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-20, -20, 0], [20, 20, 9.9])], printer };
