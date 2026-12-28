// The same 20 mm cube whole: a closed surface, which passes.
import { box, printer } from '../printcheck/_mesh.mjs';
export default { triangles: box([0, 0, 0], [20, 20, 20]), printer };
