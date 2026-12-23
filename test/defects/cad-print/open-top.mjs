// A 20 mm cube with one triangle of its surface missing: a hole, which cad check fails (printcheck only warns).
import { box, printer } from '../printcheck/_mesh.mjs';
export default { triangles: box([0, 0, 0], [20, 20, 20]).slice(1), printer };
