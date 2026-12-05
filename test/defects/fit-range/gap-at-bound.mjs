// A knob 3 mm above a block, against a fit of 0 to 0.1 mm: out of range, which once only warned. (Its twin is a gap
// 0.5 µm short of its min, which passes within the 1 µm a bound is held to.)
import { knobOn } from './_parts.mjs';
export default { ...knobOn(3), min: 0, max: 0.1 };
