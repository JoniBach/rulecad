// A 100 x 100 x 30 mm housing closed round an 80 x 80 x 20 mm hollow, and a block 1 mm taller than the hollow inside
// it: the block runs 1 mm into the housing's roof.
import { box } from '../../box.mjs';
const inward = (s) => s.map((t) => [t[0], t[2], t[1]]); // a hollow's walls face into it
export default {
  a: box([10, 10, 5], [90, 90, 26]),
  b: [...box([0, 0, 0], [100, 100, 30]), ...inward(box([10, 10, 5], [90, 90, 25]))],
};
