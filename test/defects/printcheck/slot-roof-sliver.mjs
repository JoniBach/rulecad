// A slot's roof, flat and 4 mm wide at z 10, held along both long sides by 45° slopes; the top of one slope is a strip
// 0.1 mm deep (as a boolean leaves where a screw's hole cuts it), so that slope's top dips less than half a layer
// under the roof. printcheck held the roof's edge only by a face reaching more than half a layer down, so it called
// the roof a ledge (the M5 nut trap's roof, #393).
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
    [3.6, 8.4],
    [3.6, 0],
    [6, 0],
    [6, 12],
    [-6, 12],
  ]),
  printer,
  options: { slice: false },
});
