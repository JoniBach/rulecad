// A 20 mm cube with one triangle of its top turned the wrong way round: that face points down, into the solid, and was
// read as an underside at the top of the cube, a ledge in the air.
import { box, printer } from './_mesh.mjs';
export default { triangles: box([0, 0, 0], [20, 20, 20]).map((t, i) => (i === 2 ? [t[0], t[2], t[1]] : t)), printer };
