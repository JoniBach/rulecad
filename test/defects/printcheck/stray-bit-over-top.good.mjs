// The same plate one support gap over a pad its own size, which is a support to snip off.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-5, -5, 0], [5, 5, 10]), ...box([-5, -5, 10.2], [5, 5, 11.2])], printer };
