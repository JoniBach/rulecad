// The same slab and pad 0.05 mm apart in one mesh: the pad passed as a support, and the slab was called loose, and
// neither is what happens: the two print joined (#1009).
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-20, -20, 0], [20, 20, 9.95])], printer };
