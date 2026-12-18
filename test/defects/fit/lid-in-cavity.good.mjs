// The same housing with a block exactly the size of its hollow: every corner of the block lies on the hollow's walls,
// and they touch without sharing any volume.
import { box } from '../../box.mjs';
const inward = (s) => s.map((t) => [t[0], t[2], t[1]]); // a hollow's walls face into it
export default {
  a: box([10, 10, 5], [90, 90, 25]),
  b: [...box([0, 0, 0], [100, 100, 30]), ...inward(box([10, 10, 5], [90, 90, 25]))],
};
