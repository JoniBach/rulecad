// A wheel whose 5.5 mm bore has a film across it, on the 5 mm shaft the bore is for: nothing of the wheel is in the
// shaft's way, and the film has no thickness. JSCAD's intersection of the two is the film cut to the shaft, a flat
// disc, which measured 234 mm³ counted from the world's origin, 36 mm below it.
import { wheel, shaft } from './_wheel.mjs';
export default { a: wheel(), b: shaft(5) };
