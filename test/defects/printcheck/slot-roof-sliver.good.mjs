// The same slot truly wrong: the 0.1 mm strip at the top of the +y side ends on a flat shelf 1.5 mm wide, not on a
// slope down to the bed, so nothing holds the roof's edge on that side and it hangs from the other: a ledge.
import { printer } from './_mesh.mjs';
import { slot } from './_slot.mjs';
export default () => ({
  triangles: slot([
    [-6, 0],
    [-3.6, 0],
    [-3.6, 8.4],
    [-2, 10],
    [2, 10],
    [2.1, 9.9],
    [3.6, 9.9],
    [3.6, 0],
    [6, 0],
    [6, 12],
    [-6, 12],
  ]),
  printer,
  options: { slice: false },
});
