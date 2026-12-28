// A half-moon cut 1 mm into a wall, 4 mm from tip to tip and its edge in 24 pieces: the roof over it is held on both sides.
import { printer } from './_mesh.mjs';
import { curvedLedge } from './_curved-ledge.mjs';
export default () => ({
  triangles: curvedLedge({ long: 4, pieces: 24, frontPieces: 1, wall: (x) => (-x * (4 - x)) / 4, front: () => 0 }),
  printer,
});
