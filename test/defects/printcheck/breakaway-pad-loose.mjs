// A 40 mm slab on a breakaway pad as big as itself, in one mesh: two pieces that are apart on purpose. The pad was
// passed as a support and called a loose piece in the same report.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-20, -20, 0], [20, 20, 9.8])], printer };
