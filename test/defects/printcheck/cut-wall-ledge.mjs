// A block whose upper half hangs 1 mm out past the wall under it, in a curve that tapers away at both ends of the 40 mm
// wall, the wall's top edge drawn in 24 pieces: it passed as a 2 mm bridge, and in one piece it warned (#1011).
import { printer } from './_mesh.mjs';
import { curvedLedge } from './_curved-ledge.mjs';
export default () => ({
  triangles: curvedLedge({ long: 40, pieces: 24, front: (x) => (x * (40 - x)) / 400 }),
  printer,
});
