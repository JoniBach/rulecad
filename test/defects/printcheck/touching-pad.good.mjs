// The same slab on a pad that touches it under one half only: the other half hangs 20 mm out.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-20, -20, 0], [0, 20, 10])], printer };
