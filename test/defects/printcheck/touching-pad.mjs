// A 40 mm slab on a pad as big as itself, a solid of its own that touches it. The two print as one, and the slab was
// called a 40 mm bridge.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-20, -20, 0], [20, 20, 10])], printer };
