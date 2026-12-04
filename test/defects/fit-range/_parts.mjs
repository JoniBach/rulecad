// A 10 mm knob whose foot is `z` above the top of a 30 × 30 × 20 mm block (negative: pressed into it)
import jscad from '@jscad/modeling';
const { cuboid } = jscad.primitives;
export const knobOn = (z) => ({
  a: cuboid({ size: [10, 10, 10], center: [0, 0, 20 + z + 5] }),
  b: cuboid({ size: [30, 30, 20], center: [0, 0, 10] }),
});
