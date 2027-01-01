// A 40 mm block with a 10 mm plate drawn one support gap over its top, joined to nothing. The block was taken for the
// plate's breakaway support, and the plate passed.
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 0], [20, 20, 10]), ...box([-5, -5, 10.2], [5, 5, 11.2])], printer };
